-- 0007: Coruri și coriști (Lotul 2, partea dirijorului).
-- Doar ADAUGĂ: tabele noi, funcții noi și valori noi în liste_valori. Nu schimbă datele existente.
-- Se rulează o singură dată, în Supabase > SQL Editor, după 0006.
--
-- Pe scurt:
--  * dirijorul creează un cor (ciornă), îi adaugă coriștii și îl trimite la confirmare;
--  * ciornele le vede doar dirijorul; corurile trimise le citesc adminii din toată țara;
--  * datele coriștilor le văd doar dirijorul, reprezentantul regiunii corului și Admin General;
--  * toate scrierile trec prin funcții verificate (salveaza_cor, trimite_cor, retrage_cor, sterge_cor).

-- ============ 1. Liste de valori noi ============
insert into public.liste_valori (lista, valoare, ordine) values
  ('tip_formatie','Cor',1),
  ('tip_formatie','Ansamblu coral',2),
  ('tip_formatie','Grup vocal',3),
  ('tip_formatie','Altă formație',4),
  ('structura_vocala','Cor mixt',1),
  ('structura_vocala','Cor de fete / femei',2),
  ('structura_vocala','Cor de băieți / bărbați',3),
  ('structura_vocala','Cor pe voci egale',4),
  ('structura_vocala','Cor pe voci divizate',5),
  ('nivel','Începător',1),
  ('nivel','Mediu',2),
  ('nivel','Avansat',3),
  ('repetitii','O dată pe săptămână',1),
  ('repetitii','De 2 ori pe săptămână',2),
  ('repetitii','De 3 ori pe săptămână sau mai des',3),
  ('repetitii','Ocazional, înainte de evenimente',4),
  ('categorie_varsta','Preșcolar',1),
  ('categorie_varsta','Primar',2),
  ('categorie_varsta','Gimnazial',3),
  ('categorie_varsta','Liceal',4),
  ('categorie_varsta','Adulți',5),
  ('categorie_varsta','Mixt',6),
  ('repertoriu','Muzică sacră',1),
  ('repertoriu','Corală clasică',2),
  ('repertoriu','Modernă',3),
  ('repertoriu','Folclor',4),
  ('repertoriu','Folk',5),
  ('repertoriu','Internațional',6),
  ('repertoriu','Altele',7)
on conflict do nothing;

-- ============ 2. Tabele ============
create table if not exists public.coruri (
  id uuid primary key default gen_random_uuid(),
  tip_formatie text,
  denumire text not null check (length(denumire) between 2 and 150),
  judet_id int references public.judete(id),
  localitate_siruta int references public.localitati(siruta),
  localitate_text text,                         -- doar pentru județe fără listă (Internațional)
  mediu text check (mediu in ('urban','rural')), -- dedus automat din localitate
  structura_vocala text,
  nivel text,
  repetitii text,
  categorii_varsta text[] not null default '{}',
  repertoriu text[] not null default '{}',
  institutie_id uuid references public.institutii(id) on delete set null,
  email_institutie text,
  descriere text check (length(descriere) <= 1000),
  status text not null default 'ciorna'
    check (status in ('ciorna','in_asteptare','clarificari','confirmat','respins')),
  trimis_la timestamptz,
  decis_la timestamptz,
  decis_de uuid references public.profile(id) on delete set null,
  mesaj_decizie text,
  sursa text not null default 'platforma',     -- pentru importul bazei vechi
  id_extern text,
  creat_de uuid references public.profile(id) on delete set null,
  creat_la timestamptz not null default now(),
  actualizat_la timestamptz not null default now()
);
create unique index if not exists coruri_import_unic on public.coruri (sursa, id_extern) where id_extern is not null;
create index if not exists coruri_judet on public.coruri (judet_id);
create index if not exists coruri_status on public.coruri (status);

-- Cine conduce corul: un singur dirijor principal; secundarii vin într-un lot următor.
create table if not exists public.coruri_dirijori (
  cor_id uuid not null references public.coruri(id) on delete cascade,
  profil_id uuid not null references public.profile(id) on delete cascade,
  principal boolean not null default false,
  adaugat_la timestamptz not null default now(),
  primary key (cor_id, profil_id)
);
create unique index if not exists coruri_un_principal on public.coruri_dirijori (cor_id) where principal;
create index if not exists coruri_dirijori_profil on public.coruri_dirijori (profil_id);

-- Coriștii. Fără CNP. E-mailul este al coristului (16+) sau al părintelui (sub 16 ani).
create table if not exists public.coristi (
  id uuid primary key default gen_random_uuid(),
  cor_id uuid not null references public.coruri(id) on delete cascade,
  nume text,
  prenume text,
  data_nasterii date,
  email_contact text,
  nume_parinte text,
  clasa text,
  stare text not null default 'propus' check (stare in ('propus','confirmat','scos')),
  adaugat_la timestamptz not null default clock_timestamp(),  -- păstrează ordinea din formular
  confirmat_la timestamptz,
  scos_la timestamptz,
  sursa text not null default 'platforma',
  id_extern text
);
create index if not exists coristi_cor on public.coristi (cor_id);

-- Cronologia unui cor (creat, trimis, retras; în Lotul 3: clarificări, decizii, mesaje).
create table if not exists public.istoric_cor (
  id bigint generated always as identity primary key,
  cor_id uuid not null references public.coruri(id) on delete cascade,
  autor uuid references public.profile(id) on delete set null,
  tip text not null check (tip in ('creat','trimis','retrimis','retras','clarificari','confirmat','respins','mesaj')),
  text text,
  creat_la timestamptz not null default now()
);
create index if not exists istoric_cor_cor on public.istoric_cor (cor_id);

-- Alerte în aplicație (clopoțelul vine în Lotul 3; e-mailul în Lotul 5).
create table if not exists public.notificari (
  id bigint generated always as identity primary key,
  destinatar uuid not null references public.profile(id) on delete cascade,
  tip text not null,
  cor_id uuid references public.coruri(id) on delete cascade,
  text text,
  citita boolean not null default false,
  creat_la timestamptz not null default now()
);
create index if not exists notificari_destinatar on public.notificari (destinatar, citita);

-- ============ 3. Funcții ajutătoare (folosite în reguli) ============
-- Sunt dirijor (principal sau secundar) al acestui cor?
create or replace function public.e_dirijorul_corului(p_cor uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.rol_curent() = 'dirijor' and exists (
    select 1 from public.coruri_dirijori where cor_id = p_cor and profil_id = auth.uid())
$$;

-- Pot vedea corul? Dirijorul lui; adminii doar corurile trimise (nu ciornele), din toată țara.
create or replace function public.poate_vedea_cor(p_cor uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.e_dirijorul_corului(p_cor) or (
    public.rol_curent() in ('admin_general','reprezentant_zonal')
    and exists (select 1 from public.coruri where id = p_cor and status <> 'ciorna'))
$$;

-- Pot vedea datele coriștilor? Dirijorul; Admin General și reprezentantul regiunii corului (nu ciornele).
create or replace function public.vede_coristii(p_cor uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.e_dirijorul_corului(p_cor) or exists (
    select 1 from public.coruri c
    where c.id = p_cor and c.status <> 'ciorna' and public.gestioneaza_judet(c.judet_id))
$$;

-- Instituția aleasă din listă sau adăugată acum („Altă instituție”). Folosită doar din alte funcții.
create or replace function public.institutie_aleasa(
  p_id uuid, p_denumire text, p_tip text, p_judet int, p_siruta int, p_loc_text text
) returns uuid
language plpgsql security definer set search_path = public as
$$
declare
  v_id uuid;
  v_den text := nullif(trim(coalesce(p_denumire, '')), '');
begin
  if p_id is not null then
    select id into v_id from public.institutii
      where id = p_id and activa and (validata or creata_de = auth.uid());
    if v_id is null then raise exception 'Instituția aleasă nu este disponibilă'; end if;
    return v_id;
  end if;
  if v_den is null then return null; end if;
  if length(v_den) < 3 or length(v_den) > 200 then raise exception 'Denumirea instituției trebuie să aibă între 3 și 200 de caractere'; end if;
  if not exists (select 1 from public.liste_valori where lista = 'tip_institutie' and valoare = p_tip and activ) then
    raise exception 'Alege tipul instituției';
  end if;
  if p_judet is null then raise exception 'Alege județul înainte de instituție'; end if;
  select id into v_id from public.institutii
    where judet_id = p_judet and lower(denumire) = lower(v_den) and activa and (validata or creata_de = auth.uid())
    limit 1;
  if v_id is null then
    if (select count(*) from public.institutii where creata_de = auth.uid()) >= 10 then
      raise exception 'Ai adăugat deja prea multe instituții. Contactează reprezentantul zonal.';
    end if;
    insert into public.institutii (denumire, tip, judet_id, siruta, localitate_text, validata, creata_de)
    values (v_den, p_tip, p_judet, p_siruta, case when p_siruta is null then nullif(trim(p_loc_text), '') end, false, auth.uid())
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- O valoare este în lista ei (null = necompletat, acceptat).
create or replace function public.in_lista(p_lista text, p_valoare text) returns boolean
language sql stable security definer set search_path = public as
$$ select p_valoare is null or exists (select 1 from public.liste_valori where lista = p_lista and valoare = p_valoare and activ) $$;

-- ============ 4. Funcții apelate din aplicație ============
-- Salvează corul și lista de coriști (ciornă sau corectare la clarificări). Întoarce id-ul corului.
-- p_cor: obiect JSON cu câmpurile corului; p_coristi: listă JSON de coriști (cu „id” pentru cei deja salvați).
create or replace function public.salveaza_cor(p_id uuid, p_cor jsonb, p_coristi jsonb) returns uuid
language plpgsql security definer set search_path = public as
$$
declare
  v_cor uuid := p_id;
  v_status text;
  v_den text := nullif(trim(coalesce(p_cor->>'denumire', '')), '');
  v_judet int := nullif(p_cor->>'judet_id', '')::int;
  v_siruta int := nullif(p_cor->>'localitate_siruta', '')::int;
  v_loc_text text := nullif(trim(coalesce(p_cor->>'localitate_text', '')), '');
  v_mediu text;
  v_cat text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p_cor->'categorii_varsta', '[]'))), '{}');
  v_rep text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p_cor->'repertoriu', '[]'))), '{}');
  v_email text := nullif(lower(trim(coalesce(p_cor->>'email_institutie', ''))), '');
  v_descr text := nullif(trim(coalesce(p_cor->>'descriere', '')), '');
  v_inst uuid;
  v_ids uuid[];
  c jsonb;
  v_nasc date;
begin
  if public.rol_curent() <> 'dirijor' or public.rol_curent() is null then raise exception 'Doar dirijorii pot adăuga coruri'; end if;
  if not (select date_complete from public.profile where id = auth.uid()) then raise exception 'Completează întâi datele tale'; end if;
  if jsonb_typeof(coalesce(p_coristi, '[]')) <> 'array' then raise exception 'Lista de coriști nu este validă'; end if;

  if v_cor is not null then
    if not public.e_dirijorul_corului(v_cor) then raise exception 'Corul nu există sau nu este al tău'; end if;
    select status into v_status from public.coruri where id = v_cor for update;
    if v_status not in ('ciorna','clarificari') then
      raise exception 'Corul nu se mai poate modifica în această stare';
    end if;
  elsif (select count(*) from public.coruri where creat_de = auth.uid() and status = 'ciorna') >= 10 then
    raise exception 'Ai deja 10 ciorne. Trimite sau șterge una dintre ele.';
  end if;

  -- Câmpurile corului: pentru ciornă se verifică doar ce e completat.
  if v_den is null or length(v_den) < 2 or length(v_den) > 150 then raise exception 'Scrie denumirea corului (2–150 de caractere)'; end if;
  if not public.in_lista('tip_formatie', nullif(p_cor->>'tip_formatie', '')) then raise exception 'Tipul formației nu este în listă'; end if;
  if not public.in_lista('structura_vocala', nullif(p_cor->>'structura_vocala', '')) then raise exception 'Structura vocală nu este în listă'; end if;
  if not public.in_lista('nivel', nullif(p_cor->>'nivel', '')) then raise exception 'Nivelul nu este în listă'; end if;
  if not public.in_lista('repetitii', nullif(p_cor->>'repetitii', '')) then raise exception 'Frecvența repetițiilor nu este în listă'; end if;
  if exists (select 1 from unnest(v_cat) x where not public.in_lista('categorie_varsta', x)) then raise exception 'Categoria de vârstă nu este în listă'; end if;
  if exists (select 1 from unnest(v_rep) x where not public.in_lista('repertoriu', x)) then raise exception 'Repertoriul nu este în listă'; end if;
  if v_email is not null and (length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'E-mailul instituției nu pare valid'; end if;
  if length(v_descr) > 1000 then raise exception 'Descrierea poate avea cel mult 1000 de caractere'; end if;

  if v_judet is not null and not exists (select 1 from public.judete where id = v_judet) then raise exception 'Județul nu există'; end if;
  if v_siruta is not null then
    select mediu into v_mediu from public.localitati where siruta = v_siruta and judet_id = v_judet and activ;
    if v_mediu is null then raise exception 'Localitatea nu este în județul ales'; end if;
    v_loc_text := null;
  elsif v_loc_text is not null and length(v_loc_text) > 100 then
    raise exception 'Localitatea este prea lungă';
  end if;

  v_inst := public.institutie_aleasa(nullif(p_cor->>'institutie_id', '')::uuid, p_cor->>'institutie_denumire',
                                     p_cor->>'institutie_tip', v_judet, v_siruta, v_loc_text);

  if v_cor is null then
    insert into public.coruri (denumire, creat_de) values (v_den, auth.uid()) returning id into v_cor;
    insert into public.coruri_dirijori (cor_id, profil_id, principal) values (v_cor, auth.uid(), true);
    insert into public.istoric_cor (cor_id, autor, tip) values (v_cor, auth.uid(), 'creat');
  end if;

  update public.coruri set
    tip_formatie = nullif(p_cor->>'tip_formatie', ''),
    denumire = v_den,
    judet_id = v_judet,
    localitate_siruta = v_siruta,
    localitate_text = v_loc_text,
    mediu = v_mediu,
    structura_vocala = nullif(p_cor->>'structura_vocala', ''),
    nivel = nullif(p_cor->>'nivel', ''),
    repetitii = nullif(p_cor->>'repetitii', ''),
    categorii_varsta = v_cat,
    repertoriu = v_rep,
    institutie_id = v_inst,
    email_institutie = v_email,
    descriere = v_descr,
    actualizat_la = now()
  where id = v_cor;

  -- Coriștii: lista trimisă înlocuiește lista salvată (cei lipsă se șterg; corul nu e încă confirmat).
  if jsonb_array_length(coalesce(p_coristi, '[]')) > 200 then raise exception 'Cel mult 200 de coriști într-un cor'; end if;
  v_ids := array(select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_coristi, '[]')) x where nullif(x->>'id', '') is not null);
  if exists (select 1 from public.coristi where id = any(v_ids) and cor_id <> v_cor) then
    raise exception 'Lista de coriști nu este validă';
  end if;
  delete from public.coristi where cor_id = v_cor and not (id = any(v_ids));

  for c in select * from jsonb_array_elements(coalesce(p_coristi, '[]')) loop
    if length(coalesce(c->>'nume', '')) > 100 or length(coalesce(c->>'prenume', '')) > 100
       or length(coalesce(c->>'nume_parinte', '')) > 200 or length(coalesce(c->>'clasa', '')) > 30 then
      raise exception 'Un câmp din lista de coriști este prea lung';
    end if;
    if nullif(c->>'email_contact', '') is not null and (c->>'email_contact') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'E-mailul coristului % % nu pare valid', coalesce(c->>'nume', ''), coalesce(c->>'prenume', '');
    end if;
    begin
      v_nasc := nullif(c->>'data_nasterii', '')::date;
    exception when others then
      raise exception 'Data nașterii nu este validă pentru % %', coalesce(c->>'nume', ''), coalesce(c->>'prenume', '');
    end;
    if v_nasc is not null and (v_nasc > current_date or v_nasc < date '1920-01-01') then
      raise exception 'Data nașterii nu este validă pentru % %', coalesce(c->>'nume', ''), coalesce(c->>'prenume', '');
    end if;

    if nullif(c->>'id', '') is not null then
      update public.coristi set
        nume = nullif(trim(c->>'nume'), ''), prenume = nullif(trim(c->>'prenume'), ''), data_nasterii = v_nasc,
        email_contact = nullif(lower(trim(c->>'email_contact')), ''), nume_parinte = nullif(trim(c->>'nume_parinte'), ''),
        clasa = nullif(trim(c->>'clasa'), '')
      where id = (c->>'id')::uuid and cor_id = v_cor;
    else
      insert into public.coristi (cor_id, nume, prenume, data_nasterii, email_contact, nume_parinte, clasa)
      values (v_cor, nullif(trim(c->>'nume'), ''), nullif(trim(c->>'prenume'), ''), v_nasc,
              nullif(lower(trim(c->>'email_contact')), ''), nullif(trim(c->>'nume_parinte'), ''), nullif(trim(c->>'clasa'), ''));
    end if;
  end loop;

  return v_cor;
end;
$$;

-- Trimite corul la confirmare: verifică toate câmpurile obligatorii și cel puțin un corist complet.
create or replace function public.trimite_cor(p_id uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_are_localitati boolean;
  v_lipsa text;
  v_dest uuid[];
begin
  if not public.e_dirijorul_corului(p_id) then raise exception 'Corul nu există sau nu este al tău'; end if;
  select * into c from public.coruri where id = p_id for update;
  if c.status not in ('ciorna','clarificari') then raise exception 'Corul a fost deja trimis'; end if;

  if c.tip_formatie is null then raise exception 'Alege tipul formației'; end if;
  if c.judet_id is null then raise exception 'Alege județul corului'; end if;
  v_are_localitati := exists (select 1 from public.localitati where judet_id = c.judet_id);
  if (v_are_localitati and c.localitate_siruta is null) or (not v_are_localitati and c.localitate_text is null) then
    raise exception 'Alege localitatea corului';
  end if;
  if c.structura_vocala is null then raise exception 'Alege structura vocală'; end if;
  if cardinality(c.categorii_varsta) = 0 then raise exception 'Alege cel puțin o categorie de vârstă'; end if;
  if cardinality(c.repertoriu) = 0 then raise exception 'Alege cel puțin un tip de repertoriu'; end if;
  if c.institutie_id is null then raise exception 'Alege instituția corului'; end if;
  if c.email_institutie is null then raise exception 'Completează e-mailul instituției'; end if;

  if not exists (select 1 from public.coristi where cor_id = p_id and stare <> 'scos') then
    raise exception 'Adaugă cel puțin un corist înainte de trimitere';
  end if;
  select concat_ws(' ', coalesce(nume, '(fără nume)'), prenume) into v_lipsa from public.coristi
    where cor_id = p_id and stare <> 'scos'
      and (nume is null or prenume is null or data_nasterii is null or email_contact is null)
    limit 1;
  if v_lipsa is not null then raise exception 'Completează toate datele coristului %', v_lipsa; end if;
  select concat_ws(' ', nume, prenume) into v_lipsa from public.coristi
    where cor_id = p_id and stare <> 'scos' and nume_parinte is null
      and data_nasterii > (current_date - interval '16 years')::date
    limit 1;
  if v_lipsa is not null then raise exception 'Coristul % are sub 16 ani: completează numele părintelui', v_lipsa; end if;

  update public.coruri set status = 'in_asteptare', trimis_la = now(), actualizat_la = now() where id = p_id;
  insert into public.istoric_cor (cor_id, autor, tip)
    values (p_id, auth.uid(), case when c.status = 'clarificari' then 'retrimis' else 'trimis' end);

  -- Alertă pentru reprezentanții regiunii corului; dacă regiunea nu are reprezentant, pentru Admin General.
  v_dest := array(
    select rr.profil_id from public.judete j
    join public.reprezentanti_regiuni rr on rr.regiune_id = j.regiune_id
    join public.profile p on p.id = rr.profil_id and p.rol = 'reprezentant_zonal' and p.status = 'aprobat'
    where j.id = c.judet_id);
  if cardinality(v_dest) = 0 then
    v_dest := array(select id from public.profile where rol = 'admin_general' and status = 'aprobat');
  end if;
  insert into public.notificari (destinatar, tip, cor_id, text)
    select d, 'cor_trimis', p_id, 'Cerere nouă de confirmare: ' || c.denumire from unnest(v_dest) d;
end;
$$;

-- Retrage o cerere „în așteptare” înapoi în ciornă, ca să fie corectată.
create or replace function public.retrage_cor(p_id uuid) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.e_dirijorul_corului(p_id) then raise exception 'Corul nu există sau nu este al tău'; end if;
  update public.coruri set status = 'ciorna', trimis_la = null, actualizat_la = now()
    where id = p_id and status = 'in_asteptare';
  if not found then raise exception 'Doar o cerere în așteptare se poate retrage'; end if;
  insert into public.istoric_cor (cor_id, autor, tip) values (p_id, auth.uid(), 'retras');
  delete from public.notificari where cor_id = p_id and tip = 'cor_trimis' and not citita;
end;
$$;

-- Șterge o ciornă (cu tot cu coriștii ei).
create or replace function public.sterge_cor(p_id uuid) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.e_dirijorul_corului(p_id)
     or not exists (select 1 from public.coruri_dirijori where cor_id = p_id and profil_id = auth.uid() and principal) then
    raise exception 'Doar dirijorul principal poate șterge corul';
  end if;
  delete from public.coruri where id = p_id and status = 'ciorna';
  if not found then raise exception 'Se pot șterge doar ciornele'; end if;
end;
$$;

-- ============ 5. Securitate (RLS) și drepturi explicite ============
alter table public.coruri enable row level security;
alter table public.coruri_dirijori enable row level security;
alter table public.coristi enable row level security;
alter table public.istoric_cor enable row level security;
alter table public.notificari enable row level security;

drop policy if exists "citire" on public.coruri;
drop policy if exists "citire" on public.coruri_dirijori;
drop policy if exists "citire" on public.coristi;
drop policy if exists "citire" on public.istoric_cor;
drop policy if exists "citire proprie" on public.notificari;

create policy "citire" on public.coruri for select to authenticated using (public.poate_vedea_cor(id));
create policy "citire" on public.coruri_dirijori for select to authenticated using (public.poate_vedea_cor(cor_id));
create policy "citire" on public.coristi for select to authenticated using (public.vede_coristii(cor_id));
create policy "citire" on public.istoric_cor for select to authenticated using (public.poate_vedea_cor(cor_id));
create policy "citire proprie" on public.notificari for select to authenticated using (destinatar = auth.uid());

-- Nicio scriere directă: doar citire; scrierile trec prin funcțiile de mai sus.
revoke all on public.coruri, public.coruri_dirijori, public.coristi, public.istoric_cor, public.notificari from anon, authenticated;
grant select on public.coruri, public.coruri_dirijori, public.coristi, public.istoric_cor, public.notificari to authenticated;
grant all on public.coruri, public.coruri_dirijori, public.coristi, public.istoric_cor, public.notificari to service_role;

revoke all on function public.e_dirijorul_corului(uuid), public.poate_vedea_cor(uuid), public.vede_coristii(uuid),
  public.in_lista(text, text), public.institutie_aleasa(uuid, text, text, int, int, text),
  public.salveaza_cor(uuid, jsonb, jsonb), public.trimite_cor(uuid), public.retrage_cor(uuid), public.sterge_cor(uuid)
  from public, anon, authenticated;
grant execute on function public.e_dirijorul_corului(uuid), public.poate_vedea_cor(uuid), public.vede_coristii(uuid),
  public.salveaza_cor(uuid, jsonb, jsonb), public.trimite_cor(uuid), public.retrage_cor(uuid), public.sterge_cor(uuid)
  to authenticated;
