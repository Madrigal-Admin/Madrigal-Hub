-- =========================================================================
-- Migrarea 33 — Taskuri: câmpurile de bază și statusurile, configurabile pe tip de task
--  • Tabel nou public.tsk_campuri_baza: pentru fiecare tip de task (Eveniment, Operațional, fiecare categorie Media),
--    eticheta, „Obligatoriu", „În formular" și opțiunile Priorității pentru câmpurile de bază (Titlu, Responsabil,
--    Termen, Prioritate, Descriere, Tag, Link, Colaboratori, Checklist, Eveniment). Un rând lipsă = valorile de acum.
--  • Tabel nou public.tsk_statusuri: statusurile fiecărui tip de task. Cele 4 de bază (De făcut, În lucru, Terminat,
--    Anulat) se creează automat pentru fiecare tip și se pot redenumi / recolora. Adminul poate adăuga statusuri noi,
--    fiecare „se comportă ca" unul din cele 4 de bază.
--  • Coloană nouă tsk_taskuri.status_id: statusul ales din listă. Coloana veche `status` rămâne și ține mereu
--    comportamentul (de_facut / in_lucru / terminat / anulat), deci toate regulile de acum (drepturi, întârzieri,
--    notificări, anularea evenimentului, rapoarte) funcționează la fel.
--  • Funcție nouă tsk_alege_status(task, status): schimbarea statusului din listă, cu aceleași drepturi ca acum.
-- NU modifică și NU șterge date existente: taskurile vechi rămân cu status_id gol (= statusul de bază).
-- Se poate rula de mai multe ori. Rulează DUPĂ migrarea 32.
-- Revenire: vezi la final („PLAN DE REVENIRE").
-- =========================================================================
begin;

-- 1. Câmpurile de bază (suprascrieri pe tip de task) ---------------------------------------------------------------
create table if not exists public.tsk_campuri_baza (
  categorie_id uuid not null references public.tsk_categorii(id) on delete cascade,
  cheie text not null,
  eticheta text,
  obligatoriu boolean,
  vizibil boolean,
  optiuni jsonb,
  updated_at timestamptz not null default now(),
  primary key (categorie_id, cheie)
);
alter table public.tsk_campuri_baza drop constraint if exists tsk_campuri_baza_cheie_check;
alter table public.tsk_campuri_baza add constraint tsk_campuri_baza_cheie_check
  check (cheie in ('titlu', 'responsabil', 'termen', 'prioritate', 'descriere', 'tag', 'link_document', 'colaboratori', 'checklist', 'eveniment'));
alter table public.tsk_campuri_baza drop constraint if exists tsk_campuri_baza_eticheta_check;
alter table public.tsk_campuri_baza add constraint tsk_campuri_baza_eticheta_check
  check (eticheta is null or char_length(btrim(eticheta)) between 1 and 60);
alter table public.tsk_campuri_baza drop constraint if exists tsk_campuri_baza_optiuni_check;
alter table public.tsk_campuri_baza add constraint tsk_campuri_baza_optiuni_check
  check (optiuni is null or jsonb_typeof(optiuni) = 'array');

-- 2. Statusurile -------------------------------------------------------------------------------------------------------
create table if not exists public.tsk_statusuri (
  id uuid primary key default gen_random_uuid(),
  categorie_id uuid not null references public.tsk_categorii(id) on delete cascade,
  nume text not null,
  culoare text not null default 'gri',
  comportament text not null,
  baza boolean not null default false,
  initial boolean not null default false,
  activ boolean not null default true,
  ordine integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.tsk_statusuri drop constraint if exists tsk_statusuri_nume_check;
alter table public.tsk_statusuri add constraint tsk_statusuri_nume_check check (char_length(btrim(nume)) between 1 and 40);
alter table public.tsk_statusuri drop constraint if exists tsk_statusuri_culoare_check;
alter table public.tsk_statusuri add constraint tsk_statusuri_culoare_check
  check (culoare in ('gri', 'galben', 'verde', 'rosu', 'albastru', 'mov', 'turcoaz', 'roz', 'portocaliu', 'ardezie'));
alter table public.tsk_statusuri drop constraint if exists tsk_statusuri_comportament_check;
alter table public.tsk_statusuri add constraint tsk_statusuri_comportament_check
  check (comportament in ('de_facut', 'in_lucru', 'terminat', 'anulat'));
-- statusul inițial al unui task nou se comportă ca „De făcut" și e activ
alter table public.tsk_statusuri drop constraint if exists tsk_statusuri_initial_check;
alter table public.tsk_statusuri add constraint tsk_statusuri_initial_check check (not initial or (comportament = 'de_facut' and activ));
create unique index if not exists tsk_statusuri_baza_unic on public.tsk_statusuri (categorie_id, comportament) where baza;
create unique index if not exists tsk_statusuri_initial_unic on public.tsk_statusuri (categorie_id) where initial;
create unique index if not exists tsk_statusuri_nume_unic on public.tsk_statusuri (categorie_id, lower(btrim(nume)));
create index if not exists tsk_statusuri_categorie_idx on public.tsk_statusuri (categorie_id, ordine);

-- cele 4 statusuri de bază, pentru fiecare tip de task (și pentru tipurile Media adăugate de acum înainte)
create or replace function public.tsk_statusuri_baza_pentru(p_categorie uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('tsk.creeaza_baza', '1', true);
  insert into public.tsk_statusuri (categorie_id, nume, culoare, comportament, baza, initial, ordine)
  select p_categorie, v.nume, v.culoare, v.comp, true,
         v.comp = 'de_facut' and not exists (select 1 from public.tsk_statusuri i where i.categorie_id = p_categorie and i.initial),
         v.ordine
  from (values ('De făcut', 'gri', 'de_facut', 1), ('În lucru', 'galben', 'in_lucru', 2),
               ('Terminat', 'verde', 'terminat', 3), ('Anulat', 'rosu', 'anulat', 4)) as v(nume, culoare, comp, ordine)
  where not exists (select 1 from public.tsk_statusuri s where s.categorie_id = p_categorie and s.baza and s.comportament = v.comp);
  perform set_config('tsk.creeaza_baza', '', true);
end $$;
revoke all on function public.tsk_statusuri_baza_pentru(uuid) from public, anon, authenticated;

do $$
declare c uuid;
begin
  for c in select id from public.tsk_categorii loop
    perform public.tsk_statusuri_baza_pentru(c);
  end loop;
end $$;

create or replace function public.tsk_categorii_statusuri_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.tsk_statusuri_baza_pentru(new.id);
  return null;
end $$;
drop trigger if exists tsk_categorii_statusuri_trg on public.tsk_categorii;
create trigger tsk_categorii_statusuri_trg after insert on public.tsk_categorii
  for each row execute function public.tsk_categorii_statusuri_trg();

-- statusurile de bază: nu se șterg, nu își schimbă comportamentul, „De făcut" și „În lucru" nu se dezactivează
-- (fără ele, taskurile noi și cele în lucru nu ar avea status); „Terminat" și „Anulat" nu se dezactivează nici ele.
-- Un status nou își poate schimba comportamentul doar cât timp niciun task nu îl folosește.
create or replace function public.tsk_statusuri_valideaza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.baza then raise exception 'Statusurile de bază nu se șterg.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if new.categorie_id <> old.categorie_id then raise exception 'Statusul nu se poate muta la alt tip de task.'; end if;
    if old.baza and (new.comportament <> old.comportament or not new.baza) then
      raise exception 'Un status de bază își păstrează comportamentul.';
    end if;
    if not old.baza and new.baza then raise exception 'Un status nou nu poate deveni status de bază.'; end if;
    if new.comportament <> old.comportament and exists (select 1 from public.tsk_taskuri t where t.status_id = old.id) then
      raise exception 'Comportamentul nu se mai poate schimba: statusul e folosit deja de taskuri.';
    end if;
  elsif new.baza and coalesce(current_setting('tsk.creeaza_baza', true), '') <> '1' then
    raise exception 'Statusurile de bază se creează automat.';
  end if;
  if new.baza and not new.activ then raise exception 'Statusurile de bază nu se dezactivează.'; end if;
  new.nume := btrim(new.nume);
  return new;
end $$;
drop trigger if exists tsk_statusuri_valideaza_trg on public.tsk_statusuri;
create trigger tsk_statusuri_valideaza_trg before insert or update or delete on public.tsk_statusuri
  for each row execute function public.tsk_statusuri_valideaza();

-- Alegerea statusului inițial: când un status devine inițial, celelalte ale tipului nu mai sunt.
create or replace function public.tsk_statusuri_initial_unic() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.initial and (tg_op = 'INSERT' or not old.initial) then
    update public.tsk_statusuri set initial = false where categorie_id = new.categorie_id and id <> new.id and initial;
  end if;
  return new;
end $$;
drop trigger if exists tsk_statusuri_initial_trg on public.tsk_statusuri;
create trigger tsk_statusuri_initial_trg before insert or update of initial on public.tsk_statusuri
  for each row execute function public.tsk_statusuri_initial_unic();

-- 3. Legătura task → status ---------------------------------------------------------------------------------------------
alter table public.tsk_taskuri add column if not exists status_id uuid references public.tsk_statusuri(id) on delete restrict;
create index if not exists tsk_taskuri_status_id_idx on public.tsk_taskuri (status_id);

-- tipul de task (categoria) al unui task: Media = categoria lui; Eveniment / Operațional = categoria cu același cod
create or replace function public.tsk_categorie_task(p_tip text, p_categorie uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when p_tip = 'solicitare' then p_categorie
              else (select c.id from public.tsk_categorii c where c.cod = p_tip) end;
$$;

-- (a) ÎNAINTE de validarea existentă: status_id ales → status = comportamentul lui; taskul nou primește statusul inițial.
create or replace function public.tsk_taskuri_status_din_lista() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.tsk_statusuri; categ uuid;
begin
  categ := public.tsk_categorie_task(new.tip, new.categorie_id);
  if tg_op = 'INSERT' and new.status_id is null and new.status = 'de_facut' then
    select id into new.status_id from public.tsk_statusuri where categorie_id = categ and initial and activ limit 1;
  end if;
  if new.status_id is not null and (tg_op = 'INSERT' or new.status_id is distinct from old.status_id) then
    select * into s from public.tsk_statusuri where id = new.status_id;
    if not found or s.categorie_id is distinct from categ then
      raise exception 'Statusul ales nu aparține acestui tip de task.';
    end if;
    if not s.activ and (tg_op = 'INSERT' or new.status_id is distinct from old.status_id) then
      raise exception 'Statusul ales nu mai este activ.';
    end if;
    -- taskurile Media: după trimitere, statusul îl schimbă doar responsabilul, coordonatorul departamentului sau adminul
    -- (anularea rămâne posibilă pentru cine a creat taskul; o verifică validarea existentă)
    if tg_op = 'UPDATE' and new.tip = 'solicitare' and s.comportament = old.status and public.current_angajat_id() is not null
       and not (public.tsk_e_admin() or old.responsabil_id = public.current_angajat_id()
                or (old.grup_id is not null and public.tsk_coordoneaza_grup(old.grup_id))) then
      raise exception 'Poți doar să anulezi un task Media care nu este încă terminat.';
    end if;
    new.status := s.comportament;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    -- statusul s-a schimbat pe calea veche (de ex. la anularea evenimentului): revine la statusul de bază
    new.status_id := null;
  end if;
  return new;
end $$;
drop trigger if exists tsk_taskuri_a_status_trg on public.tsk_taskuri;
create trigger tsk_taskuri_a_status_trg before insert or update on public.tsk_taskuri
  for each row execute function public.tsk_taskuri_status_din_lista();

-- (b) DUPĂ validarea existentă: dacă validarea a schimbat statusul (de ex. taskul Media pornește mereu „De făcut"),
-- status_id trebuie să se potrivească; altfel revine la statusul de bază.
create or replace function public.tsk_taskuri_status_potrivire() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status_id is not null and not exists (
       select 1 from public.tsk_statusuri s where s.id = new.status_id and s.comportament = new.status) then
    new.status_id := null;
  end if;
  return new;
end $$;
drop trigger if exists tsk_taskuri_zz_status_trg on public.tsk_taskuri;
create trigger tsk_taskuri_zz_status_trg before insert or update on public.tsk_taskuri
  for each row execute function public.tsk_taskuri_status_potrivire();

-- (c) Istoric: o schimbare între două statusuri cu același comportament (ex. În lucru → De verificat) se notează
-- separat; restul schimbărilor le notează istoricul existent.
create or replace function public.tsk_nume_status(p_status text, p_status_id uuid, p_categorie uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.nume from public.tsk_statusuri s where s.id = p_status_id),
    (select s.nume from public.tsk_statusuri s where s.categorie_id = p_categorie and s.baza and s.comportament = p_status),
    public.notif_eticheta_task(p_status));
$$;

create or replace function public.tsk_taskuri_status_istoric() returns trigger
language plpgsql security definer set search_path = public as $$
declare categ uuid;
begin
  if new.status_id is distinct from old.status_id and new.status is not distinct from old.status then
    categ := public.tsk_categorie_task(new.tip, new.categorie_id);
    begin
      insert into public.tsk_istoric (task_id, angajat_id, camp, valoare_veche, valoare_noua)
      values (new.id, public.current_angajat_id(), 'status',
              public.tsk_nume_status(old.status, old.status_id, categ), public.tsk_nume_status(new.status, new.status_id, categ));
    exception when others then
      raise warning 'istoric status: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
drop trigger if exists tsk_taskuri_status_istoric_trg on public.tsk_taskuri;
create trigger tsk_taskuri_status_istoric_trg after update of status_id on public.tsk_taskuri
  for each row execute function public.tsk_taskuri_status_istoric();

-- 4. Schimbarea statusului din listă (aceleași drepturi ca tsk_schimba_status) --------------------------------------------
create or replace function public.tsk_alege_status(p_task uuid, p_status_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tsk_taskuri; s public.tsk_statusuri;
begin
  select * into t from public.tsk_taskuri where id = p_task;
  if not found or not public.tsk_are_acces() then
    raise exception 'Taskul nu există sau nu ai acces la el.';
  end if;
  select * into s from public.tsk_statusuri where id = p_status_id;
  if not found or s.categorie_id is distinct from public.tsk_categorie_task(t.tip, t.categorie_id) then
    raise exception 'Statusul ales nu aparține acestui tip de task.';
  end if;
  if not s.activ then raise exception 'Statusul ales nu mai este activ.'; end if;
  if t.tip = 'solicitare' then
    -- taskurile Media: aceleași reguli ca până acum (le verifică validarea taskului, la update)
    if not (public.tsk_gestioneaza(t.tip, t.eveniment_id, t.grup_id, t.creat_de) or t.responsabil_id = public.current_angajat_id()) then
      raise exception 'Nu poți schimba statusul acestui task.';
    end if;
  else
    if not (public.tsk_gestioneaza(t.tip, t.eveniment_id, t.grup_id, t.creat_de)
            or t.responsabil_id = public.current_angajat_id()
            or public.tsk_e_colaborator(t.id)) then
      raise exception 'Nu poți schimba statusul acestui task.';
    end if;
    if s.comportament = 'anulat' and t.status <> 'anulat' and not public.tsk_gestioneaza(t.tip, t.eveniment_id, t.grup_id, t.creat_de) then
      raise exception 'Doar cine a creat taskul sau coordonatorul lui îl poate anula.';
    end if;
  end if;
  update public.tsk_taskuri set status_id = s.id, status = s.comportament where id = p_task;
end $$;
revoke all on function public.tsk_alege_status(uuid, uuid) from public, anon;
grant execute on function public.tsk_alege_status(uuid, uuid) to authenticated;

-- 5. Notificări: eticheta statusului folosește numele din listă -----------------------------------------------------------
-- (aceeași funcție ca în migrarea 26; diferă doar rândul despre status)
create or replace function public.notif_tsk_taskuri() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cine uuid := public.current_angajat_id();
  nume text := public.notif_nume(cine);
  ch text[] := '{}';
  categ uuid;
begin
  begin
    if tg_op = 'INSERT' then
      perform public.notifica(new.responsabil_id, 'task', 'Ai primit un task',
        nume || ' ți-a atribuit taskul „' || new.titlu || '"', '/?task=' || new.id);
    else
      if new.responsabil_id is distinct from old.responsabil_id then
        perform public.notifica(new.responsabil_id, 'task', 'Ai primit un task',
          nume || ' ți-a atribuit taskul „' || new.titlu || '"', '/?task=' || new.id);
        ch := ch || ('responsabil: ' || public.notif_nume(new.responsabil_id));
      end if;
      if new.status is distinct from old.status or new.status_id is distinct from old.status_id then
        categ := public.tsk_categorie_task(new.tip, new.categorie_id);
        ch := ch || ('status: ' || public.tsk_nume_status(old.status, old.status_id, categ) || ' → ' || public.tsk_nume_status(new.status, new.status_id, categ));
      end if;
      if new.termen is distinct from old.termen then
        ch := ch || ('termen: ' || public.notif_data(old.termen) || ' → ' || public.notif_data(new.termen));
        if new.responsabil_id is distinct from new.creat_de then
          perform public.notifica(new.responsabil_id, 'task_modificat', 'Termen schimbat',
            nume || ' a mutat termenul taskului „' || new.titlu || '" la ' || public.notif_data(new.termen), '/?task=' || new.id);
        end if;
      end if;
      if new.titlu is distinct from old.titlu then ch := ch || 'titlu modificat'; end if;
      if new.descriere is distinct from old.descriere then ch := ch || 'descriere modificată'; end if;
      if new.prioritate is distinct from old.prioritate then ch := ch || ('prioritate: ' || new.prioritate); end if;
      if new.link_document is distinct from old.link_document then ch := ch || 'link document actualizat'; end if;
      if to_jsonb(new) ->> 'link_livrare' is distinct from to_jsonb(old) ->> 'link_livrare' then ch := ch || 'link de livrare actualizat'; end if;
      if coalesce(array_length(ch, 1), 0) > 0 then
        perform public.notifica(new.creat_de, 'task_modificat', 'Taskul tău a fost modificat',
          case when cine is null then '' else nume || ' · ' end || '„' || new.titlu || '": ' || array_to_string(ch, '; '), '/?task=' || new.id);
      end if;
    end if;
  exception when others then
    raise warning 'notificari (taskuri): %', sqlerrm;
  end;
  return null;
end $$;

-- 6. Drepturi (RLS + grant-uri explicite) -----------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tsk_campuri_baza', 'tsk_statusuri'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (public.tsk_are_acces())', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all using (public.tsk_e_admin()) with check (public.tsk_e_admin())', t || '_write', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
revoke all on function public.tsk_categorie_task(text, uuid) from public, anon;
grant execute on function public.tsk_categorie_task(text, uuid) to authenticated;
revoke all on function public.tsk_nume_status(text, uuid, uuid) from public, anon;
grant execute on function public.tsk_nume_status(text, uuid, uuid) to authenticated;

commit;

-- =========================================================================
-- VERIFICARE (opțional, după rulare): fiecare tip de task trebuie să aibă 4 statusuri de bază.
--   select c.nume, count(*) from public.tsk_statusuri s join public.tsk_categorii c on c.id = s.categorie_id
--   where s.baza group by c.nume;
-- =========================================================================
-- PLAN DE REVENIRE (doar dacă e nevoie; șterge configurările făcute după migrare):
--   begin;
--   drop trigger if exists tsk_taskuri_status_istoric_trg on public.tsk_taskuri;
--   drop trigger if exists tsk_taskuri_zz_status_trg on public.tsk_taskuri;
--   drop trigger if exists tsk_taskuri_a_status_trg on public.tsk_taskuri;
--   drop trigger if exists tsk_categorii_statusuri_trg on public.tsk_categorii;
--   drop function if exists public.tsk_alege_status(uuid, uuid);
--   alter table public.tsk_taskuri drop column if exists status_id;
--   drop table if exists public.tsk_statusuri;
--   drop table if exists public.tsk_campuri_baza;
--   -- apoi rulează din nou secțiunea „notif_tsk_taskuri" din migrarea 26
--   commit;
-- =========================================================================
