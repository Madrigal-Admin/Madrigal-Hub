-- =========================================================================
-- MIGRAREA 28 — Notificare zilnică pentru taskurile întârziate
-- =========================================================================
--  • În fiecare zi lucrătoare (luni–vineri), dimineața, fiecare responsabil care are taskuri întârziate primește O notificare
--    cu lista lor („Ai 3 taskuri întârziate: …”). Dacă nu are niciunul, nu primește nimic.
--  • „Întârziat” = status „de făcut” sau „în lucru” și termenul a trecut (ca eticheta „Întârziat” din liste).
--  • Tip nou de notificare: 'intarziat' (poate fi oprit din setările de push, ca celelalte tipuri).
--  • Jobul rulează pe server (pg_cron), la 06:05 UTC = 08:05 iarna / 09:05 vara, ora României.
-- Nu modifică și nu șterge niciun rând existent. Se poate rula de mai multe ori. Rulează DUPĂ migrarea 27.
-- =========================================================================

-- 1. Funcția care creează notificările ---------------------------------------------------------------------------------
create or replace function public.notificari_intarziate_toti(p_data date default (now() at time zone 'Europe/Bucharest')::date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if extract(isodow from p_data) > 5 then return; end if;   -- sâmbătă și duminică nu trimitem nimic
  insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
  select x.angajat_id, 'intarziat',
         case when x.nr = 1 then 'Ai un task întârziat' else 'Ai ' || x.nr || ' taskuri întârziate' end,
         (select string_agg(t, ', ') from unnest(x.titluri[1:3]) t)
           || case when x.nr > 3 then ' și încă ' || (x.nr - 3) else '' end,
         '/?view=dashboard',
         'intarziat:' || p_data
  from (
    select t.responsabil_id as angajat_id, count(*)::int as nr,
           array_agg(t.titlu order by t.termen, t.titlu) as titluri
    from public.tsk_taskuri t
    join public.angajati a on a.id = t.responsabil_id and coalesce(a.activ, true) and a.user_id is not null
    where t.status in ('de_facut', 'in_lucru') and t.termen is not null and t.termen < p_data
    group by t.responsabil_id
  ) x
  on conflict (angajat_id, cheie) where cheie is not null do nothing;
end $$;
revoke all on function public.notificari_intarziate_toti(date) from public, anon, authenticated;

-- 2. Tipul nou în lista de preferințe push ---------------------------------------------------------------------------
create or replace function public.push_seteaza_preferinte(p_oprite text[])
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_angajat_id();
begin
  if me is null then raise exception 'Nu ești autentificat.'; end if;
  if exists (select 1 from unnest(coalesce(p_oprite, '{}')) t where t not in ('task','task_modificat','comentariu','eveniment','reminder','intarziat','status','hr','info')) then
    raise exception 'Tip de notificare necunoscut.';
  end if;
  insert into public.push_preferinte (angajat_id, tipuri_oprite) values (me, coalesce(p_oprite, '{}'))
  on conflict (angajat_id) do update set tipuri_oprite = excluded.tipuri_oprite, actualizat_la = now();
end $$;
revoke all on function public.push_seteaza_preferinte(text[]) from public, anon;
grant execute on function public.push_seteaza_preferinte(text[]) to authenticated;

-- 3. Jobul zilnic (luni–vineri, 06:05 UTC). Se creează doar dacă pg_cron e pornită. -------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'notificari-intarziate-zilnic';
    perform cron.schedule('notificari-intarziate-zilnic', '5 6 * * 1-5', 'select public.notificari_intarziate_toti()');
  else
    raise notice 'pg_cron nu e pornită: notificările zilnice pentru taskuri întârziate nu se vor genera. Pornește pg_cron (Database → Extensions) și rulează din nou migrarea.';
  end if;
exception when others then
  raise notice 'Jobul zilnic nu a putut fi creat: %', sqlerrm;
end $$;
