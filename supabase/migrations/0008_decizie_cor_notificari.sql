-- 0008: Decizia reprezentantului asupra corului, verificări automate și notificări (Lotul 3).
-- Se rulează o singură dată, în Supabase > SQL Editor, după 0007.
--
-- Pe scurt:
--  * reprezentantul regiunii corului (sau Admin General, pentru orice regiune) confirmă corul sau cere clarificări;
--  * nu există „respins”: un cor rămâne mereu corectabil de dirijor până la confirmare;
--  * reprezentanții pot citi dirijorii din toată țara (coriștii rămân vizibili doar în regiunea proprie);
--  * fiecare își poate marca notificările ca citite.

-- ============ 1. Fără stare „respins” ============
-- Siguranță: dacă totuși există vreun cor respins, revine la „clarificări cerute”.
update public.coruri set status = 'clarificari' where status = 'respins';
update public.istoric_cor set tip = 'clarificari' where tip = 'respins';

alter table public.coruri drop constraint if exists coruri_status_check;
alter table public.coruri add constraint coruri_status_check
  check (status in ('ciorna','in_asteptare','clarificari','confirmat'));
alter table public.istoric_cor drop constraint if exists istoric_cor_tip_check;
alter table public.istoric_cor add constraint istoric_cor_tip_check
  check (tip in ('creat','trimis','retrimis','retras','clarificari','confirmat','mesaj'));

-- ============ 2. Reprezentanții văd dirijorii din toată țara (citire) ============
-- Înainte: doar dirijorii din județele lor. Modificările de status rămân limitate la regiunea proprie (seteaza_status).
drop policy if exists "citire proprie sau permisa" on public.profile;
create policy "citire proprie sau permisa" on public.profile for select to authenticated
  using (
    id = auth.uid()
    or public.este_admin()
    or (rol = 'dirijor' and public.rol_curent() = 'reprezentant_zonal')
  );

-- ============ 3. Decizia asupra unei cereri ============
-- p_decizie: 'confirmat' sau 'clarificari'. Mesajul este obligatoriu la clarificări.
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
    update public.coristi set stare = 'confirmat', confirmat_la = now() where cor_id = p_id and stare = 'propus';
    -- Instituția adăugată de dirijor („Altă instituție”) se validează odată cu corul.
    update public.institutii set validata = true where id = c.institutie_id and not validata;
    -- Cârligul GDPR (coada „de trimis”) vine în Lotul 4.
  end if;

  -- Alertele de cerere nouă pentru acest cor nu mai sunt de actualitate.
  update public.notificari set citita = true where cor_id = p_id and tip = 'cor_trimis' and not citita;
  -- Dirijorii corului află decizia.
  insert into public.notificari (destinatar, tip, cor_id, text)
    select cd.profil_id, 'cor_' || p_decizie, p_id,
           case when p_decizie = 'confirmat' then 'Corul „' || c.denumire || '” a fost confirmat'
                else 'Clarificări cerute pentru corul „' || c.denumire || '”' end
    from public.coruri_dirijori cd where cd.cor_id = p_id;
end;
$$;

-- ============ 4. Verificări automate afișate reprezentantului ============
-- Întoarce câte un rând per verificare: cod, ok (true = în regulă), titlu, detaliu.
-- Coriștii apăruți în alte coruri se verifică doar pentru cine are voie să vadă coriștii acestui cor.
create or replace function public.verificari_cor(p_id uuid)
returns table (cod text, ok boolean, titlu text, detaliu text)
language plpgsql stable security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_inst_validata boolean;
  v_domeniu text;
  v_judet_dirijor int;
  v_nr int;
  v_dubluri text;
begin
  if not public.poate_vedea_cor(p_id) then raise exception 'Cererea nu există'; end if;
  select * into c from public.coruri where id = p_id;

  select validata into v_inst_validata from public.institutii where id = c.institutie_id;
  return query select 'institutie', coalesce(v_inst_validata, false),
    case when v_inst_validata then 'Instituția e în lista unităților de învățământ'
         when c.institutie_id is null then 'Instituția lipsește'
         else 'Instituție adăugată de dirijor' end,
    case when v_inst_validata is false then 'Verifică denumirea; la confirmare intră în listă.' end;

  v_domeniu := lower(split_part(coalesce(c.email_institutie, ''), '@', 2));
  return query select 'email', v_domeniu <> '' and v_domeniu !~ '^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mail|gmx|aol|proton|protonmail|yandex|zoho)\.',
    case when v_domeniu = '' then 'E-mailul instituției lipsește'
         when v_domeniu ~ '^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mail|gmx|aol|proton|protonmail|yandex|zoho)\.'
           then 'E-mailul instituției e pe un serviciu public' else 'E-mail instituție pe domeniu propriu' end,
    case when v_domeniu <> '' then c.email_institutie end;

  select p.judet_id into v_judet_dirijor from public.coruri_dirijori cd join public.profile p on p.id = cd.profil_id
    where cd.cor_id = p_id and cd.principal;
  return query select 'judet', v_judet_dirijor is not distinct from c.judet_id,
    case when v_judet_dirijor is not distinct from c.judet_id then 'Județul corului coincide cu cel al dirijorului'
         else 'Județul corului diferă de cel al dirijorului' end,
    case when v_judet_dirijor is distinct from c.judet_id then
      'Dirijor: ' || coalesce((select nume from public.judete where id = v_judet_dirijor), '—') ||
      ' · cor: ' || coalesce((select nume from public.judete where id = c.judet_id), '—') end;

  select count(*) into v_nr from public.coristi where cor_id = p_id and stare <> 'scos';
  return query select 'coristi', v_nr > 0, 'Corul are cel puțin 1 corist (' || v_nr || ')', null::text;

  if public.vede_coristii(p_id) then
    select string_agg(x, '; ') into v_dubluri from (
      select distinct concat_ws(' ', k.nume, k.prenume) || ' · „' || o.denumire || '”' as x
      from public.coristi k
      join public.coristi a on a.cor_id <> k.cor_id and a.stare <> 'scos'
        and lower(a.nume) = lower(k.nume) and lower(a.prenume) = lower(k.prenume) and a.data_nasterii = k.data_nasterii
      join public.coruri o on o.id = a.cor_id and o.status <> 'ciorna'
      where k.cor_id = p_id and k.stare <> 'scos'
      order by 1 limit 5) t;
    return query select 'corist_dublu', v_dubluri is null,
      case when v_dubluri is null then 'Niciun corist nu apare în alt cor' else 'Unii coriști apar și în alt cor' end,
      case when v_dubluri is not null then v_dubluri || ' · e permis, doar de știut' end;
  end if;

  select string_agg('„' || o.denumire || '”', ', ') into v_dubluri from public.coruri o
    where o.id <> p_id and o.status <> 'ciorna' and o.institutie_id = c.institutie_id and lower(o.denumire) = lower(c.denumire);
  return query select 'cor_dublu', v_dubluri is null,
    case when v_dubluri is null then 'Nu există un cor cu același nume la aceeași instituție'
         else 'Există deja un cor cu același nume la aceeași instituție' end,
    v_dubluri;
end;
$$;

-- ============ 5. Notificări citite ============
-- p_ids null = toate notificările mele.
create or replace function public.marcheaza_notificari(p_ids bigint[] default null) returns void
language sql security definer set search_path = public as
$$
  update public.notificari set citita = true
  where destinatar = auth.uid() and not citita and (p_ids is null or id = any(p_ids))
$$;

-- ============ 6. Drepturi explicite ============
revoke all on function public.decide_cor(uuid, text, text), public.verificari_cor(uuid), public.marcheaza_notificari(bigint[])
  from public, anon, authenticated;
grant execute on function public.decide_cor(uuid, text, text), public.verificari_cor(uuid), public.marcheaza_notificari(bigint[])
  to authenticated;
