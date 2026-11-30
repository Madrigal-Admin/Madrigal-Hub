-- =========================================================================
-- MIGRAREA 27 — Notificări push (telefon / calculator) peste clopoțelul din migrarea 26
-- =========================================================================
--  • push_abonari     : câte un rând pentru fiecare dispozitiv care a acceptat notificările (un om poate avea mai multe).
--  • push_preferinte  : ce tipuri de notificări NU vrea ca push (clopoțelul le arată oricum pe toate).
--  • push_config      : adresa funcției de trimitere, parola ei și cheia publică VAPID (un singur rând; îl completezi tu,
--                       vezi fișierul de configurare — NU se pune în repo).
--  • trigger pe notificari: la fiecare notificare nouă, dacă omul are un dispozitiv abonat, anunță funcția de trimitere
--                       (prin extensia pg_net). Orice eroare e doar avertizată: nu blochează niciodată operațiunea originală.
--  • remindere PM pe server: funcție + job zilnic (pg_cron), ca reminderele de 7/3/1 zile să apară fără ca omul să deschidă Hub-ul.
-- Nu modifică și nu șterge niciun rând existent. Se poate rula de mai multe ori. Rulează DUPĂ migrarea 26.
-- =========================================================================

-- 0. Extensii (pe Supabase se pot porni și din Dashboard → Database → Extensions) -----------------------------------
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net nu a putut fi pornită automat: %. Pornește-o din Dashboard → Database → Extensions.', sqlerrm; end $$;
do $$ begin create extension if not exists pg_cron; exception when others then raise notice 'pg_cron nu a putut fi pornită automat: %. Pornește-o din Dashboard → Database → Extensions, apoi rulează din nou această migrare.', sqlerrm; end $$;

-- 1. Dispozitive abonate -----------------------------------------------------------------------------------------
create table if not exists public.push_abonari (
  id uuid primary key default gen_random_uuid(),
  angajat_id uuid not null references public.angajati(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dispozitiv text,
  created_at timestamptz not null default now(),
  actualizat_la timestamptz not null default now()
);
create index if not exists push_abonari_angajat_idx on public.push_abonari (angajat_id);

alter table public.push_abonari enable row level security;
drop policy if exists push_abonari_select on public.push_abonari;
create policy push_abonari_select on public.push_abonari for select using (angajat_id = public.current_angajat_id());
drop policy if exists push_abonari_delete on public.push_abonari;
create policy push_abonari_delete on public.push_abonari for delete using (angajat_id = public.current_angajat_id());

revoke all on public.push_abonari from anon, authenticated;
grant select, delete on public.push_abonari to authenticated;   -- scrierea se face doar prin funcția push_inregistreaza
grant select, insert, update, delete on public.push_abonari to service_role;

-- 2. Preferințe ------------------------------------------------------------------------------------------------------
create table if not exists public.push_preferinte (
  angajat_id uuid primary key references public.angajati(id) on delete cascade,
  tipuri_oprite text[] not null default '{}',     -- tipuri de notificare (vezi notificari.tip) care NU se trimit ca push
  actualizat_la timestamptz not null default now()
);

alter table public.push_preferinte enable row level security;
drop policy if exists push_pref_select on public.push_preferinte;
create policy push_pref_select on public.push_preferinte for select using (angajat_id = public.current_angajat_id());
-- scrierea trece doar prin funcția push_seteaza_preferinte (validează tipurile)
drop policy if exists push_pref_insert on public.push_preferinte;
drop policy if exists push_pref_update on public.push_preferinte;

revoke all on public.push_preferinte from anon, authenticated;
grant select on public.push_preferinte to authenticated;
grant select, insert, update, delete on public.push_preferinte to service_role;

create or replace function public.push_seteaza_preferinte(p_oprite text[])
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_angajat_id();
begin
  if me is null then raise exception 'Nu ești autentificat.'; end if;
  if exists (select 1 from unnest(coalesce(p_oprite, '{}')) t where t not in ('task','task_modificat','comentariu','eveniment','reminder','status','hr','info')) then
    raise exception 'Tip de notificare necunoscut.';
  end if;
  insert into public.push_preferinte (angajat_id, tipuri_oprite) values (me, coalesce(p_oprite, '{}'))
  on conflict (angajat_id) do update set tipuri_oprite = excluded.tipuri_oprite, actualizat_la = now();
end $$;
revoke all on function public.push_seteaza_preferinte(text[]) from public, anon;
grant execute on function public.push_seteaza_preferinte(text[]) to authenticated;

-- 3. Configurare (un singur rând, invizibil pentru aplicație) --------------------------------------------------------
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  url text,            -- adresa funcției Netlify de trimitere
  secret text,         -- parola cu care baza de date se identifică la funcție
  vapid_public text    -- cheia publică VAPID (o primesc browserele la abonare)
);
alter table public.push_config enable row level security;          -- fără politici: nimeni din aplicație nu o citește direct
revoke all on public.push_config from anon, authenticated;
grant select, insert, update, delete on public.push_config to service_role;

-- 4. Funcții apelate din aplicație -------------------------------------------------------------------------------------
create or replace function public.push_inregistreaza(p_endpoint text, p_p256dh text, p_auth text, p_dispozitiv text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_angajat_id();
begin
  if me is null then raise exception 'Nu ești autentificat.'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2000 then raise exception 'Adresă de abonare invalidă.'; end if;
  if coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then raise exception 'Chei de abonare lipsă.'; end if;
  -- dacă același browser a fost folosit de altcineva, abonarea trece la omul autentificat acum
  insert into public.push_abonari (angajat_id, endpoint, p256dh, auth, dispozitiv)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_dispozitiv, 200))
  on conflict (endpoint) do update
    set angajat_id = excluded.angajat_id, p256dh = excluded.p256dh, auth = excluded.auth,
        dispozitiv = excluded.dispozitiv, actualizat_la = now();
end $$;
revoke all on function public.push_inregistreaza(text, text, text, text) from public, anon;
grant execute on function public.push_inregistreaza(text, text, text, text) to authenticated;

create or replace function public.push_dezabonare(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_abonari where endpoint = p_endpoint and angajat_id = public.current_angajat_id();
$$;
revoke all on function public.push_dezabonare(text) from public, anon;
grant execute on function public.push_dezabonare(text) to authenticated;

create or replace function public.push_cheie_publica()
returns text language sql stable security definer set search_path = public as $$
  select vapid_public from public.push_config where id = 1;
$$;
revoke all on function public.push_cheie_publica() from public, anon;
grant execute on function public.push_cheie_publica() to authenticated;

-- 5. Trimiterea: după fiecare notificare nouă -------------------------------------------------------------------------
create or replace function public.push_dupa_notificare() returns trigger
language plpgsql security definer set search_path = public as $$
declare cfg record;
begin
  select url, secret into cfg from public.push_config where id = 1;
  if cfg.url is null or cfg.secret is null then return new; end if;                                   -- push neconfigurat
  if not exists (select 1 from public.push_abonari where angajat_id = new.angajat_id) then return new; end if; -- niciun dispozitiv abonat
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return new; end if;        -- pg_net nepornită
  perform net.http_post(
    url := cfg.url,
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret)
  );
  return new;
exception when others then
  raise warning 'push_dupa_notificare: %', sqlerrm;
  return new;
end $$;
revoke all on function public.push_dupa_notificare() from public, anon, authenticated;

drop trigger if exists push_dupa_notificare_trg on public.notificari;
create trigger push_dupa_notificare_trg after insert on public.notificari
  for each row execute function public.push_dupa_notificare();

-- 6. Remindere PM generate pe server (pentru toți PM-ii, fără ca ei să deschidă Hub-ul) ---------------------------------
create or replace function public.notificari_remindere_toti() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.notificari where created_at < now() - interval '90 days';
  insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
  select x.angajat_id, 'reminder', 'Evenimentul se apropie',
         x.nume || ' are loc ' || case when x.zile = 1 then 'mâine' else 'în ' || x.zile || ' zile' end
           || ' (' || to_char(x.data, 'DD.MM.YYYY') || ')',
         '/?view=calendar',
         'rem:' || x.id || ':' || case when x.zile <= 1 then 1 when x.zile <= 3 then 3 else 7 end
  from (
    select e.id, e.nume, e.data, p.angajat_id, (e.data - (now() at time zone 'Europe/Bucharest')::date) as zile
    from public.evenimente e
    join public.eveniment_pm p on p.eveniment_id = e.id
    left join public.statusuri_eveniment s on s.cod = e.status
    where coalesce(s.comportament, 'deschis') in ('deschis', 'organizare')
  ) x
  where x.zile between 1 and 7
  on conflict (angajat_id, cheie) where cheie is not null do nothing;
end $$;
revoke all on function public.notificari_remindere_toti() from public, anon, authenticated;

-- Job zilnic la 06:00 UTC (08:00 iarna / 09:00 vara, ora României). Se creează doar dacă pg_cron e pornită.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'notificari-remindere-zilnic';
    perform cron.schedule('notificari-remindere-zilnic', '0 6 * * *', 'select public.notificari_remindere_toti()');
  else
    raise notice 'pg_cron nu e pornită: reminderele PM se vor genera doar când PM-ul deschide Hub-ul. Pornește pg_cron și rulează din nou migrarea.';
  end if;
exception when others then
  raise notice 'Jobul zilnic nu a putut fi creat: %', sqlerrm;
end $$;
