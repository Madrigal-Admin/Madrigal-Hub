-- 0009: Modificări la corurile confirmate, dirijor secundar și coada „GDPR de trimis” (Lotul 4).
-- Se rulează o singură dată, în Supabase > SQL Editor, după 0008. Doar adaugă și înlocuiește funcții;
-- datele existente rămân. Singura scriere în date: corurile deja confirmate intră în coada GDPR (secțiunea 8).
--
-- Pe scurt:
--  * la un cor confirmat, dirijorul propune coriști noi („propus”); reprezentantul îi confirmă sau cere corecturi;
--  * dirijorul scoate un corist confirmat imediat (stare „scos”, rămâne în istoric); reprezentantul primește notificare;
--  * dirijorul principal adaugă până la 2 dirijori secundari (cont de dirijor existent, cu datele completate);
--  * la confirmare (cor sau coriști noi) se pune o intrare în „GDPR de trimis”; nu se trimite nimic.
--  * în cronologia corului (vizibilă tuturor adminilor) nu apar nume de coriști, doar numere.

-- ============ 1. Coloane și valori noi ============
alter table public.coristi
  add column if not exists mesaj_corectare text,          -- ce a cerut reprezentantul pentru un corist propus
  add column if not exists motiv_scoatere text,
  add column if not exists scos_de uuid references public.profile(id) on delete set null;

alter table public.istoric_cor drop constraint if exists istoric_cor_tip_check;
alter table public.istoric_cor add constraint istoric_cor_tip_check
  check (tip in ('creat','trimis','retrimis','retras','clarificari','confirmat','mesaj',
                 'coristi_propusi','coristi_confirmati','coristi_corectare','corist_retras','corist_scos',
                 'dirijor_adaugat','dirijor_scos'));

-- ============ 2. Coada „GDPR de trimis” (doar cârligul; trimiterea vine în etapa GDPR) ============
create table if not exists public.gdpr_de_trimis (
  id bigint generated always as identity primary key,
  cor_id uuid not null references public.coruri(id) on delete cascade,
  corist_id uuid references public.coristi(id) on delete cascade,
  profil_id uuid references public.profile(id) on delete cascade,   -- dirijorul
  destinatar text not null check (destinatar in ('dirijor','corist','parinte')),
  nume text,
  email text,
  stare text not null default 'de_trimis' check (stare in ('de_trimis','trimis','anulat')),
  creat_la timestamptz not null default now(),
  actualizat_la timestamptz not null default now(),
  check ((corist_id is null) <> (profil_id is null))
);
-- Un corist intră o singură dată pe cor; un dirijor o singură dată în total (acordul e al persoanei).
create unique index if not exists gdpr_corist_unic on public.gdpr_de_trimis (corist_id) where corist_id is not null and stare <> 'anulat';
create unique index if not exists gdpr_dirijor_unic on public.gdpr_de_trimis (profil_id) where profil_id is not null and stare <> 'anulat';
create index if not exists gdpr_stare on public.gdpr_de_trimis (stare);

-- ============ 3. Funcții ajutătoare ============
create or replace function public.e_dirijor_principal(p_cor uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.rol_curent() = 'dirijor' and exists (
    select 1 from public.coruri_dirijori where cor_id = p_cor and profil_id = auth.uid() and principal)
$$;

-- Cine primește alertele despre un cor: reprezentanții regiunii; dacă nu există, Admin General.
create or replace function public.destinatari_cor(p_cor uuid) returns uuid[]
language plpgsql stable security definer set search_path = public as
$$
declare v uuid[];
begin
  v := array(
    select rr.profil_id from public.coruri c
    join public.judete j on j.id = c.judet_id
    join public.reprezentanti_regiuni rr on rr.regiune_id = j.regiune_id
    join public.profile p on p.id = rr.profil_id and p.rol = 'reprezentant_zonal' and p.status = 'aprobat'
    where c.id = p_cor);
  if cardinality(v) = 0 then
    v := array(select id from public.profile where rol = 'admin_general' and status = 'aprobat');
  end if;
  return v;
end;
$$;

-- Verifică datele unui corist (aceleași reguli ca la trimiterea corului). Folosită doar din alte funcții.
create or replace function public.verifica_corist(c jsonb) returns date
language plpgsql security definer set search_path = public as
$$
declare
  v_nasc date;
  v_nume text := concat_ws(' ', nullif(trim(c->>'nume'), ''), nullif(trim(c->>'prenume'), ''));
begin
  if nullif(trim(coalesce(c->>'nume', '')), '') is null or nullif(trim(coalesce(c->>'prenume', '')), '') is null then
    raise exception 'Completează numele și prenumele fiecărui corist';
  end if;
  if length(c->>'nume') > 100 or length(c->>'prenume') > 100
     or length(coalesce(c->>'nume_parinte', '')) > 200 or length(coalesce(c->>'clasa', '')) > 30 then
    raise exception 'Un câmp din lista de coriști este prea lung';
  end if;
  begin
    v_nasc := nullif(c->>'data_nasterii', '')::date;
  exception when others then
    raise exception 'Data nașterii nu este validă pentru %', v_nume;
  end;
  if v_nasc is null then raise exception 'Completează data nașterii pentru %', v_nume; end if;
  if v_nasc > current_date or v_nasc < date '1920-01-01' then raise exception 'Data nașterii nu este validă pentru %', v_nume; end if;
  if nullif(trim(coalesce(c->>'email_contact', '')), '') is null then raise exception 'Completează e-mailul pentru %', v_nume; end if;
  if trim(c->>'email_contact') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mailul pentru % nu pare valid', v_nume; end if;
  if v_nasc > (current_date - interval '16 years')::date and nullif(trim(coalesce(c->>'nume_parinte', '')), '') is null then
    raise exception 'Coristul % are sub 16 ani: completează numele părintelui', v_nume;
  end if;
  return v_nasc;
end;
$$;

-- Pune în coada GDPR coriștii confirmați ai corului (p_ids null = toți) și dirijorii lui.
create or replace function public.pune_gdpr(p_cor uuid, p_ids uuid[] default null) returns void
language sql security definer set search_path = public as
$$
  insert into public.gdpr_de_trimis (cor_id, corist_id, destinatar, nume, email)
    select k.cor_id, k.id,
           case when k.data_nasterii > (current_date - interval '16 years')::date then 'parinte' else 'corist' end,
           case when k.data_nasterii > (current_date - interval '16 years')::date then k.nume_parinte else concat_ws(' ', k.nume, k.prenume) end,
           k.email_contact
    from public.coristi k
    where k.cor_id = p_cor and k.stare = 'confirmat' and (p_ids is null or k.id = any(p_ids))
      and not exists (select 1 from public.gdpr_de_trimis g where g.corist_id = k.id and g.stare <> 'anulat');
  insert into public.gdpr_de_trimis (cor_id, profil_id, destinatar, nume, email)
    select cd.cor_id, p.id, 'dirijor', concat_ws(' ', p.prenume, p.nume), p.email
    from public.coruri_dirijori cd join public.profile p on p.id = cd.profil_id
    join public.coruri c on c.id = cd.cor_id and c.status = 'confirmat'
    where cd.cor_id = p_cor
      and not exists (select 1 from public.gdpr_de_trimis g where g.profil_id = p.id and g.stare <> 'anulat');
$$;

-- ============ 4. Decizia asupra corului: aceeași ca în 0008, plus cârligul GDPR ============
create or replace function public.decide_cor(p_id uuid, p_decizie text, p_mesaj text default null) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_mesaj text := nullif(trim(coalesce(p_mesaj, '')), '');
begin
  select * into c from public.coruri where id = p_id for update;
  if not found or c.status = 'ciorna' then raise exception 'Cererea nu există'; end if;
  if not public.gestioneaza_judet(c.judet_id) then
    raise exception 'Doar reprezentantul regiunii corului sau Admin General poate decide';
  end if;
  if c.status <> 'in_asteptare' then raise exception 'Cererea nu mai este în așteptare'; end if;
  if p_decizie not in ('confirmat','clarificari') then raise exception 'Decizie necunoscută'; end if;
  if p_decizie = 'clarificari' and (v_mesaj is null or length(v_mesaj) < 5) then
    raise exception 'Scrie dirijorului ce trebuie clarificat';
  end if;
  if length(v_mesaj) > 2000 then raise exception 'Mesajul poate avea cel mult 2000 de caractere'; end if;

  update public.coruri set
    status = p_decizie, decis_la = now(), decis_de = auth.uid(), mesaj_decizie = v_mesaj, actualizat_la = now()
  where id = p_id;
  insert into public.istoric_cor (cor_id, autor, tip, text) values (p_id, auth.uid(), p_decizie, v_mesaj);

  if p_decizie = 'confirmat' then
    update public.coristi set stare = 'confirmat', confirmat_la = now(), mesaj_corectare = null where cor_id = p_id and stare = 'propus';
    update public.institutii set validata = true where id = c.institutie_id and not validata;
    perform public.pune_gdpr(p_id);
  end if;

  update public.notificari set citita = true where cor_id = p_id and tip = 'cor_trimis' and not citita;
  insert into public.notificari (destinatar, tip, cor_id, text)
    select cd.profil_id, 'cor_' || p_decizie, p_id,
           case when p_decizie = 'confirmat' then 'Corul „' || c.denumire || '” a fost confirmat'
                else 'Clarificări cerute pentru corul „' || c.denumire || '”' end
    from public.coruri_dirijori cd where cd.cor_id = p_id;
end;
$$;

-- ============ 5. Coriști noi la un cor confirmat ============
-- p_coristi: listă JSON. Cu „id” = corectarea unui corist încă propus; fără „id” = corist nou.
create or replace function public.propune_coristi(p_cor uuid, p_coristi jsonb) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  k jsonb;
  v_nasc date;
  v_noi int := 0;
  v_corectati int := 0;
  v_asteapta int;
begin
  if not public.e_dirijorul_corului(p_cor) then raise exception 'Corul nu există sau nu este al tău'; end if;
  select * into c from public.coruri where id = p_cor for update;
  if c.status <> 'confirmat' then raise exception 'Coriștii noi se propun doar la un cor confirmat'; end if;
  if jsonb_typeof(coalesce(p_coristi, 'null')) <> 'array' or jsonb_array_length(p_coristi) = 0 then
    raise exception 'Adaugă cel puțin un corist';
  end if;
  if (select count(*) from public.coristi where cor_id = p_cor and stare <> 'scos')
     + (select count(*) from jsonb_array_elements(p_coristi) x where nullif(x->>'id', '') is null) > 200 then
    raise exception 'Cel mult 200 de coriști într-un cor';
  end if;

  for k in select * from jsonb_array_elements(p_coristi) loop
    v_nasc := public.verifica_corist(k);
    if nullif(k->>'id', '') is not null then
      update public.coristi set
        nume = trim(k->>'nume'), prenume = trim(k->>'prenume'), data_nasterii = v_nasc,
        email_contact = lower(trim(k->>'email_contact')), nume_parinte = nullif(trim(k->>'nume_parinte'), ''),
        clasa = nullif(trim(k->>'clasa'), ''), mesaj_corectare = null
      where id = (k->>'id')::uuid and cor_id = p_cor and stare = 'propus';
      if not found then raise exception 'Doar coriștii care așteaptă confirmarea se pot corecta'; end if;
      v_corectati := v_corectati + 1;
    else
      insert into public.coristi (cor_id, nume, prenume, data_nasterii, email_contact, nume_parinte, clasa, stare)
      values (p_cor, trim(k->>'nume'), trim(k->>'prenume'), v_nasc, lower(trim(k->>'email_contact')),
              nullif(trim(k->>'nume_parinte'), ''), nullif(trim(k->>'clasa'), ''), 'propus');
      v_noi := v_noi + 1;
    end if;
  end loop;

  insert into public.istoric_cor (cor_id, autor, tip, text) values (p_cor, auth.uid(), 'coristi_propusi',
    concat_ws(', ', case when v_noi > 0 then v_noi || case when v_noi = 1 then ' corist nou' else ' coriști noi' end end,
                    case when v_corectati > 0 then v_corectati || case when v_corectati = 1 then ' corist corectat' else ' coriști corectați' end end));

  -- O singură alertă necitită per cor, cu totalul de confirmat.
  select count(*) into v_asteapta from public.coristi where cor_id = p_cor and stare = 'propus';
  delete from public.notificari where cor_id = p_cor and tip = 'coristi_propusi' and not citita;
  insert into public.notificari (destinatar, tip, cor_id, text)
    select d, 'coristi_propusi', p_cor,
           'Coriști noi de confirmat la „' || c.denumire || '”: ' || v_asteapta
    from unnest(public.destinatari_cor(p_cor)) d;
end;
$$;

-- Dirijorul retrage un corist propus, încă neconfirmat (se șterge; nu a fost niciodată în cor).
create or replace function public.retrage_corist(p_corist uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare v_cor uuid;
begin
  select cor_id into v_cor from public.coristi where id = p_corist and stare = 'propus';
  if v_cor is null or not public.e_dirijorul_corului(v_cor) then raise exception 'Coristul nu există sau nu mai așteaptă confirmarea'; end if;
  if (select status from public.coruri where id = v_cor) <> 'confirmat' then raise exception 'Coristul nu mai așteaptă confirmarea'; end if;
  delete from public.coristi where id = p_corist;
  insert into public.istoric_cor (cor_id, autor, tip, text) values (v_cor, auth.uid(), 'corist_retras', '1 corist propus retras');
  if not exists (select 1 from public.coristi where cor_id = v_cor and stare = 'propus') then
    update public.notificari set citita = true where cor_id = v_cor and tip = 'coristi_propusi' and not citita;
  end if;
end;
$$;

-- Reprezentantul (sau Admin General) decide asupra coriștilor propuși: 'confirmat' sau 'corectare' (cu mesaj).
create or replace function public.decide_coristi(p_cor uuid, p_ids uuid[], p_decizie text, p_mesaj text default null) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_mesaj text := nullif(trim(coalesce(p_mesaj, '')), '');
  v_nr int;
begin
  select * into c from public.coruri where id = p_cor for update;
  if not found or c.status = 'ciorna' then raise exception 'Corul nu există'; end if;
  if not public.gestioneaza_judet(c.judet_id) then
    raise exception 'Doar reprezentantul regiunii corului sau Admin General poate decide';
  end if;
  if c.status <> 'confirmat' then raise exception 'Corul nu este confirmat'; end if;
  if p_decizie not in ('confirmat','corectare') then raise exception 'Decizie necunoscută'; end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Alege cel puțin un corist'; end if;
  if exists (select 1 from unnest(p_ids) x where not exists (
      select 1 from public.coristi where id = x and cor_id = p_cor and stare = 'propus')) then
    raise exception 'Unii coriști nu mai așteaptă confirmarea. Reîncarcă pagina.';
  end if;
  if p_decizie = 'corectare' and (v_mesaj is null or length(v_mesaj) < 5) then
    raise exception 'Scrie dirijorului ce trebuie corectat';
  end if;
  if length(v_mesaj) > 2000 then raise exception 'Mesajul poate avea cel mult 2000 de caractere'; end if;
  v_nr := cardinality(array(select distinct unnest(p_ids)));

  if p_decizie = 'confirmat' then
    update public.coristi set stare = 'confirmat', confirmat_la = now(), mesaj_corectare = null where id = any(p_ids);
    perform public.pune_gdpr(p_cor, p_ids);
    insert into public.istoric_cor (cor_id, autor, tip, text) values (p_cor, auth.uid(), 'coristi_confirmati',
      v_nr || case when v_nr = 1 then ' corist nou confirmat' else ' coriști noi confirmați' end || coalesce(' · ' || v_mesaj, ''));
  else
    update public.coristi set mesaj_corectare = v_mesaj where id = any(p_ids);
    insert into public.istoric_cor (cor_id, autor, tip, text) values (p_cor, auth.uid(), 'coristi_corectare', v_mesaj);
  end if;

  if not exists (select 1 from public.coristi where cor_id = p_cor and stare = 'propus' and mesaj_corectare is null) then
    update public.notificari set citita = true where cor_id = p_cor and tip = 'coristi_propusi' and not citita;
  end if;
  insert into public.notificari (destinatar, tip, cor_id, text)
    select cd.profil_id, 'coristi_' || p_decizie, p_cor,
           case when p_decizie = 'confirmat'
                then 'Coriști noi confirmați la „' || c.denumire || '”: ' || v_nr
                else 'Corecturi cerute pentru coriștii noi de la „' || c.denumire || '”' end
    from public.coruri_dirijori cd where cd.cor_id = p_cor;
end;
$$;

-- ============ 6. Scoaterea unui corist confirmat (imediat, doar cu notificare) ============
create or replace function public.scoate_corist(p_corist uuid, p_motiv text default null) returns void
language plpgsql security definer set search_path = public as
$$
declare
  k public.coristi%rowtype;
  v_den text;
  v_motiv text := nullif(trim(coalesce(p_motiv, '')), '');
begin
  select * into k from public.coristi where id = p_corist;
  if not found or not public.e_dirijorul_corului(k.cor_id) then raise exception 'Coristul nu există sau corul nu este al tău'; end if;
  select denumire into v_den from public.coruri where id = k.cor_id and status = 'confirmat' for update;
  if v_den is null then raise exception 'Coriștii se scot doar dintr-un cor confirmat'; end if;
  if k.stare <> 'confirmat' then raise exception 'Doar un corist confirmat se poate scoate'; end if;
  if length(v_motiv) > 500 then raise exception 'Motivul poate avea cel mult 500 de caractere'; end if;
  if (select count(*) from public.coristi where cor_id = k.cor_id and stare = 'confirmat') <= 1 then
    raise exception 'Corul trebuie să rămână cu cel puțin un corist confirmat';
  end if;

  update public.coristi set stare = 'scos', scos_la = now(), scos_de = auth.uid(), motiv_scoatere = v_motiv where id = p_corist;
  update public.gdpr_de_trimis set stare = 'anulat', actualizat_la = now() where corist_id = p_corist and stare = 'de_trimis';
  insert into public.istoric_cor (cor_id, autor, tip, text) values (k.cor_id, auth.uid(), 'corist_scos', '1 corist scos din cor');
  insert into public.notificari (destinatar, tip, cor_id, text)
    select d, 'corist_scos', k.cor_id,
           'Corist scos din „' || v_den || '”: ' || concat_ws(' ', k.nume, k.prenume) || coalesce(' · motiv: ' || v_motiv, '')
    from unnest(public.destinatari_cor(k.cor_id)) d;
end;
$$;

-- ============ 7. Dirijori secundari ============
-- Lista dirijorilor unui cor, pentru cine vede corul (dirijorii nu pot citi direct profilul altui dirijor).
create or replace function public.dirijorii_corului(p_cor uuid)
returns table (profil_id uuid, nume text, prenume text, email text, principal boolean, adaugat_la timestamptz)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not public.poate_vedea_cor(p_cor) then raise exception 'Corul nu există'; end if;
  return query
    select p.id, p.nume, p.prenume, p.email, cd.principal, cd.adaugat_la
    from public.coruri_dirijori cd join public.profile p on p.id = cd.profil_id
    where cd.cor_id = p_cor
    order by cd.principal desc, cd.adaugat_la;
end;
$$;

create or replace function public.adauga_dirijor_secundar(p_cor uuid, p_email text) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  p public.profile%rowtype;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.e_dirijor_principal(p_cor) then raise exception 'Doar dirijorul principal poate adăuga dirijori'; end if;
  select * into c from public.coruri where id = p_cor for update;
  if v_email = '' then raise exception 'Scrie e-mailul dirijorului'; end if;
  select * into p from public.profile
    where lower(email) = v_email and rol = 'dirijor' and status = 'aprobat' and date_complete;
  if not found then
    raise exception 'Nu există un cont de dirijor activ, cu datele completate, pentru acest e-mail. Roagă-l să-și facă întâi cont.';
  end if;
  if exists (select 1 from public.coruri_dirijori where cor_id = p_cor and profil_id = p.id) then
    raise exception 'Este deja dirijor al acestui cor';
  end if;
  if (select count(*) from public.coruri_dirijori where cor_id = p_cor and not principal) >= 2 then
    raise exception 'Un cor poate avea cel mult 2 dirijori secundari';
  end if;

  insert into public.coruri_dirijori (cor_id, profil_id, principal) values (p_cor, p.id, false);
  insert into public.istoric_cor (cor_id, autor, tip, text)
    values (p_cor, auth.uid(), 'dirijor_adaugat', concat_ws(' ', p.prenume, p.nume) || ' (dirijor secundar)');
  perform public.pune_gdpr(p_cor, array[]::uuid[]);   -- doar dirijorii, dacă corul e confirmat
  insert into public.notificari (destinatar, tip, cor_id, text)
    values (p.id, 'dirijor_adaugat', p_cor, 'Ai fost adăugat ca dirijor secundar la corul „' || c.denumire || '”');
  if c.status <> 'ciorna' then
    insert into public.notificari (destinatar, tip, cor_id, text)
      select d, 'dirijor_adaugat', p_cor,
             'Dirijor secundar nou la „' || c.denumire || '”: ' || concat_ws(' ', p.prenume, p.nume)
      from unnest(public.destinatari_cor(p_cor)) d;
  end if;
end;
$$;

-- Principalul scoate un secundar, sau secundarul pleacă singur (p_profil = el însuși).
create or replace function public.scoate_dirijor_secundar(p_cor uuid, p_profil uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_nume text;
  v_singur boolean := p_profil = auth.uid();
begin
  if not (public.e_dirijor_principal(p_cor) or (v_singur and public.e_dirijorul_corului(p_cor))) then
    raise exception 'Doar dirijorul principal poate scoate dirijori';
  end if;
  select * into c from public.coruri where id = p_cor for update;
  select concat_ws(' ', p.prenume, p.nume) into v_nume from public.coruri_dirijori cd join public.profile p on p.id = cd.profil_id
    where cd.cor_id = p_cor and cd.profil_id = p_profil and not cd.principal;
  if v_nume is null then raise exception 'Dirijorul principal nu poate fi scos'; end if;

  delete from public.coruri_dirijori where cor_id = p_cor and profil_id = p_profil;
  insert into public.istoric_cor (cor_id, autor, tip, text)
    values (p_cor, auth.uid(), 'dirijor_scos', v_nume || case when v_singur then ' a renunțat' else ' (dirijor secundar)' end);
  insert into public.notificari (destinatar, tip, cor_id, text)
    select case when v_singur then cd.profil_id else p_profil end, 'dirijor_scos', p_cor,
           case when v_singur then v_nume || ' nu mai este dirijor secundar la „' || c.denumire || '”'
                else 'Nu mai ești dirijor secundar la corul „' || c.denumire || '”' end
    from public.coruri_dirijori cd where cd.cor_id = p_cor and cd.principal;
  if c.status <> 'ciorna' then
    insert into public.notificari (destinatar, tip, cor_id, text)
      select d, 'dirijor_scos', p_cor, v_nume || ' nu mai este dirijor secundar la „' || c.denumire || '”'
      from unnest(public.destinatari_cor(p_cor)) d;
  end if;
end;
$$;

-- ============ 8. Corurile deja confirmate intră în coada GDPR ============
do $$
declare r record;
begin
  for r in select id from public.coruri where status = 'confirmat' loop
    perform public.pune_gdpr(r.id);
  end loop;
end $$;

-- ============ 9. Securitate (RLS) și drepturi explicite ============
alter table public.gdpr_de_trimis enable row level security;
drop policy if exists "citire admin" on public.gdpr_de_trimis;
create policy "citire admin" on public.gdpr_de_trimis for select to authenticated using (public.este_admin());

revoke all on public.gdpr_de_trimis from anon, authenticated;
grant select on public.gdpr_de_trimis to authenticated;
grant all on public.gdpr_de_trimis to service_role;

-- Funcții interne: nu se apelează din aplicație.
revoke all on function public.destinatari_cor(uuid), public.verifica_corist(jsonb), public.pune_gdpr(uuid, uuid[])
  from public, anon, authenticated;

revoke all on function public.e_dirijor_principal(uuid), public.decide_cor(uuid, text, text),
  public.propune_coristi(uuid, jsonb), public.retrage_corist(uuid), public.decide_coristi(uuid, uuid[], text, text),
  public.scoate_corist(uuid, text), public.dirijorii_corului(uuid), public.adauga_dirijor_secundar(uuid, text),
  public.scoate_dirijor_secundar(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.e_dirijor_principal(uuid), public.decide_cor(uuid, text, text),
  public.propune_coristi(uuid, jsonb), public.retrage_corist(uuid), public.decide_coristi(uuid, uuid[], text, text),
  public.scoate_corist(uuid, text), public.dirijorii_corului(uuid), public.adauga_dirijor_secundar(uuid, text),
  public.scoate_dirijor_secundar(uuid, uuid)
  to authenticated;
