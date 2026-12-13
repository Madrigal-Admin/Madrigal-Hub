-- =========================================================================
-- Migrarea 32 — Taskuri: checklist (pași) în interiorul unui task
--  • Tabel nou public.tsk_task_pasi: pași mici într-un task (ex. cerere ofertă → contract → confirmare).
--  • Cine VEDE pașii: cine vede taskul (aceeași regulă ca la taskuri, moștenită prin RLS).
--  • Cine BIFEAZĂ / debifează: cine poate schimba statusul taskului (responsabil, colaboratori, creator,
--    PM-ul evenimentului, coordonatorul departamentului, admin) — prin funcția tsk_bifeaza_pas.
--  • Cine ADAUGĂ / redenumește / reordonează / șterge pași: cine poate modifica taskul (creator, PM,
--    coordonatorul departamentului, admin).
--  • Taskurile Media nu au checklist. Taskurile unui eveniment anulat sunt înghețate (și pașii lor).
--  • Bifarea NU termină automat taskul.
-- NU modifică și NU șterge date existente. Se poate rula de mai multe ori. Rulează DUPĂ migrarea 31.
-- Revenire: vezi la final („PLAN DE REVENIRE").
-- =========================================================================
begin;

-- 1. Tabelul ------------------------------------------------------------------------------------------------------------
create table if not exists public.tsk_task_pasi (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tsk_taskuri(id) on delete cascade,
  text text not null,
  bifat boolean not null default false,
  bifat_de uuid references public.angajati(id) on delete set null,
  bifat_la timestamptz,
  ordine integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.angajati(id) on delete set null
);
alter table public.tsk_task_pasi drop constraint if exists tsk_task_pasi_text_check;
alter table public.tsk_task_pasi add constraint tsk_task_pasi_text_check check (char_length(btrim(text)) between 1 and 300);
create index if not exists tsk_task_pasi_task_idx on public.tsk_task_pasi (task_id, ordine);

-- 2. Cine poate modifica structura pașilor unui task (adaugă / redenumește / reordonează / șterge) -------------------
create or replace function public.tsk_poate_edita_pasi(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tsk_taskuri t
    where t.id = p_task and t.tip <> 'solicitare'
      and public.tsk_gestioneaza(t.tip, t.eveniment_id, t.grup_id, t.creat_de)
  );
$$;

-- cine poate bifa: cine poate schimba statusul (aceeași regulă ca tsk_schimba_status, fără taskurile Media)
create or replace function public.tsk_poate_bifa_pasi(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tsk_taskuri t
    where t.id = p_task and t.tip <> 'solicitare' and public.tsk_are_acces()
      and (public.tsk_gestioneaza(t.tip, t.eveniment_id, t.grup_id, t.creat_de)
           or t.responsabil_id = public.current_angajat_id()
           or public.tsk_e_colaborator(t.id))
  );
$$;

-- 3. Validări (trigger) ---------------------------------------------------------------------------------------------------
create or replace function public.tsk_task_pasi_valideaza() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tsk_taskuri; comp text; nr int;
begin
  select * into t from public.tsk_taskuri where id = coalesce(new.task_id, old.task_id);
  if not found then
    if tg_op = 'DELETE' then return old; end if;  -- ștergere în cascadă a taskului
    raise exception 'Taskul nu există.';
  end if;
  if t.tip = 'solicitare' then
    raise exception 'Taskurile Media nu au checklist.';
  end if;
  if t.tip = 'eveniment' then
    select s.comportament into comp from public.evenimente e
      join public.statusuri_eveniment s on s.cod = e.status where e.id = t.eveniment_id;
    if comp = 'anulat' then
      raise exception 'Evenimentul este anulat; taskurile lui nu se mai pot modifica.';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  new.text := btrim(new.text);
  if tg_op = 'INSERT' then
    select count(*) into nr from public.tsk_task_pasi where task_id = new.task_id;
    if nr >= 100 then
      raise exception 'Un task poate avea cel mult 100 de pași.';
    end if;
    new.created_by := coalesce(public.current_angajat_id(), new.created_by);
    new.created_at := now();
    if new.bifat then
      new.bifat_de := public.current_angajat_id();
      new.bifat_la := now();
    else
      new.bifat_de := null;
      new.bifat_la := null;
    end if;
  else
    if new.task_id <> old.task_id or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
      raise exception 'Pasul nu se poate muta în alt task.';
    end if;
    if new.bifat is distinct from old.bifat then
      new.bifat_de := case when new.bifat then public.current_angajat_id() else null end;
      new.bifat_la := case when new.bifat then now() else null end;
    else
      new.bifat_de := old.bifat_de;
      new.bifat_la := old.bifat_la;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.tsk_task_pasi_valideaza() from public, anon, authenticated;
drop trigger if exists tsk_task_pasi_valideaza_trg on public.tsk_task_pasi;
create trigger tsk_task_pasi_valideaza_trg before insert or update or delete on public.tsk_task_pasi
  for each row execute function public.tsk_task_pasi_valideaza();

-- 4. RLS ------------------------------------------------------------------------------------------------------------------
alter table public.tsk_task_pasi enable row level security;
revoke all on public.tsk_task_pasi from anon;
grant select, insert, update, delete on public.tsk_task_pasi to authenticated, service_role;

drop policy if exists tsk_task_pasi_select on public.tsk_task_pasi;
create policy tsk_task_pasi_select on public.tsk_task_pasi for select
  using (public.tsk_are_acces() and exists (select 1 from public.tsk_taskuri t where t.id = task_id));  -- RLS-ul taskului decide

drop policy if exists tsk_task_pasi_insert on public.tsk_task_pasi;
create policy tsk_task_pasi_insert on public.tsk_task_pasi for insert
  with check (public.tsk_poate_edita_pasi(task_id));

drop policy if exists tsk_task_pasi_update on public.tsk_task_pasi;
create policy tsk_task_pasi_update on public.tsk_task_pasi for update
  using (public.tsk_poate_edita_pasi(task_id))
  with check (public.tsk_poate_edita_pasi(task_id));

drop policy if exists tsk_task_pasi_delete on public.tsk_task_pasi;
create policy tsk_task_pasi_delete on public.tsk_task_pasi for delete
  using (public.tsk_poate_edita_pasi(task_id));

-- 5. Bifare (responsabil, colaboratori și cine poate modifica taskul) ------------------------------------------------------
create or replace function public.tsk_bifeaza_pas(p_pas uuid, p_bifat boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_task uuid;
begin
  select task_id into v_task from public.tsk_task_pasi where id = p_pas;
  if v_task is null or not public.tsk_poate_bifa_pasi(v_task) then
    raise exception 'Nu poți bifa pașii acestui task.';
  end if;
  update public.tsk_task_pasi set bifat = coalesce(p_bifat, false) where id = p_pas;
end $$;

-- 6. Reordonare (o singură operațiune pentru toată lista) -------------------------------------------------------------------
create or replace function public.tsk_reordoneaza_pasi(p_task uuid, p_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.tsk_poate_edita_pasi(p_task) then
    raise exception 'Nu poți modifica pașii acestui task.';
  end if;
  update public.tsk_task_pasi p set ordine = x.poz
    from unnest(p_ids) with ordinality as x(id, poz)
    where p.id = x.id and p.task_id = p_task and p.ordine is distinct from x.poz::int;
end $$;

-- 7. Grant-uri pe funcții ---------------------------------------------------------------------------------------------------
revoke all on function public.tsk_poate_edita_pasi(uuid) from public, anon;
grant execute on function public.tsk_poate_edita_pasi(uuid) to authenticated;
revoke all on function public.tsk_poate_bifa_pasi(uuid) from public, anon;
grant execute on function public.tsk_poate_bifa_pasi(uuid) to authenticated;
revoke all on function public.tsk_bifeaza_pas(uuid, boolean) from public, anon;
grant execute on function public.tsk_bifeaza_pas(uuid, boolean) to authenticated;
revoke all on function public.tsk_reordoneaza_pasi(uuid, uuid[]) from public, anon;
grant execute on function public.tsk_reordoneaza_pasi(uuid, uuid[]) to authenticated;

-- 8. Jurnalul de activitate (migrarea 31) pune triggerul și pe tabelul nou -------------------------------------------------
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'jurnal_activeaza') then
    perform public.jurnal_activeaza();
  end if;
end $$;

commit;

-- Verificare (rezultat așteptat: o linie cu rls = true și 4 politici):
-- select c.relrowsecurity as rls, (select count(*) from pg_policies where tablename = 'tsk_task_pasi') as politici
--   from pg_class c where c.relname = 'tsk_task_pasi';

-- =========================================================================
-- PLAN DE REVENIRE (doar dacă e nevoie; șterge pașii introduși între timp):
-- begin;
--   drop function if exists public.tsk_reordoneaza_pasi(uuid, uuid[]);
--   drop function if exists public.tsk_bifeaza_pas(uuid, boolean);
--   drop table if exists public.tsk_task_pasi;
--   drop function if exists public.tsk_task_pasi_valideaza();
--   drop function if exists public.tsk_poate_bifa_pasi(uuid);
--   drop function if exists public.tsk_poate_edita_pasi(uuid);
-- commit;
-- =========================================================================
