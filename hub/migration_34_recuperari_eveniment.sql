-- =========================================================================
-- Migrarea 34 — Recuperări: legătura opțională cu un eveniment din calendar
--  • Coloană nouă public.overtime_recoveries.eveniment_id: evenimentul pentru care s-a lucrat peste program.
--    Este OPȚIONALĂ (nu orice recuperare are un eveniment). Dacă un eveniment se șterge din calendar, recuperarea
--    rămâne, doar fără legătură (on delete set null).
-- NU modifică și NU șterge date existente: toate recuperările de acum rămân la fel, cu eveniment gol.
-- Regulile de acces nu se schimbă (citire pentru toți, scriere doar admin HR, prin politicile existente).
-- Se poate rula de mai multe ori. Rulează DUPĂ migrarea 33.
-- Revenire: vezi la final („PLAN DE REVENIRE").
-- =========================================================================
begin;

alter table public.overtime_recoveries
  add column if not exists eveniment_id uuid references public.evenimente(id) on delete set null;

create index if not exists overtime_recoveries_eveniment_idx
  on public.overtime_recoveries (eveniment_id) where eveniment_id is not null;

-- Rămâne activat (era deja); repetat aici ca să fie vizibil lângă tabelul modificat.
alter table public.overtime_recoveries enable row level security;

commit;

-- =========================================================================
-- VERIFICARE (opțional, după rulare):
--   1) coloana există:
--      select column_name, data_type, is_nullable from information_schema.columns
--      where table_schema = 'public' and table_name = 'overtime_recoveries' and column_name = 'eveniment_id';
--   2) cine poate scrie (trebuie să existe o regulă de scriere pentru admin la AMBELE tabele):
--      select tablename, policyname, cmd from pg_policies
--      where tablename in ('overtime_recoveries', 'hr_vechime_anterioara') order by 1, 2;
-- =========================================================================
-- PLAN DE REVENIRE (șterge doar legăturile făcute după migrare, nu recuperările):
--   begin;
--   drop index if exists public.overtime_recoveries_eveniment_idx;
--   alter table public.overtime_recoveries drop column if exists eveniment_id;
--   commit;
-- =========================================================================
