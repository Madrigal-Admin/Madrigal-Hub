-- =====================================================================================================
-- HUB — Migrarea 35 (globală 40): securitate — activarea conturilor prin link personal + corecturile
-- din auditul de securitate din 20 dec 2026 (claude/audit-securitate-hub-dec-2026.md, S1–S12)
-- =====================================================================================================
-- CE FACE
--   1. Conturi (S1, S12): tabela hub_linkuri_cont (linkuri personale de activare / parolă nouă, păstrate
--      doar ca amprentă), coloana angajati.cont_blocat, funcțiile pentru admin și pentru server.
--      current_angajat_id() ignoră angajații inactivi sau blocați: plecarea = acces oprit automat.
--   2. Regulile de acces (S2, S5, S9, S11): fără „oricine logat vede tot”; doar angajații activi văd listele
--      comune; angajatul nu își mai poate modifica singur fișa; tabelele vechi employees/admins ascunse;
--      bucket-ul afise nu mai poate fi listat.
--   3. Funcțiile (S3, S6, S7): niciuna nu mai poate fi rulată fără cont, în afară de paginile publice
--      (RSVP, formularul extern Rapoarte, sincronizarea Cantus); fin_numar_urmator și trecerea automată
--      a soldurilor nu mai pot fi rulate de utilizatori; search_path fix peste tot; hub_stare_email și
--      hr_email_in_lista șterse (nu mai sunt folosite).
--   4. Notificările pentru cererile de concediu / adeverință folosesc angajat_id (nu tabela veche).
--   5. Trecerea soldurilor HR în anul nou (job „rollover-hr-an-nou”) mută și contractele.
--   6. retrimite_cantus (S4) și rap_extern_depune (S10): întărite (vezi secțiunea 5).
--
-- IMPACT ASUPRA DATELOR
--   - Nu se șterge niciun rând. Tabelele employees și admins rămân cu datele lor, doar inaccesibile din aplicații.
--   - Se adaugă o coloană (angajati.cont_blocat, implicit false) și o tabelă nouă, goală.
--   - Cei 13 angajați cu cont își păstrează contul și parola.
--   - Se rulează ÎNAINTE de urcarea codului, după backup. Se poate rula de mai multe ori.
-- =====================================================================================================

begin;

-- 1. Conturi ------------------------------------------------------------------------------------------
alter table public.angajati add column if not exists cont_blocat boolean not null default false;

create table if not exists public.hub_linkuri_cont (
  id uuid primary key default gen_random_uuid(),
  angajat_id uuid not null references public.angajati(id) on delete cascade,
  scop text not null check (scop in ('activare', 'parola')),
  token_hash text not null unique,            -- sha256 al codului; codul întreg nu se păstrează
  creat_de uuid references public.angajati(id) on delete set null,
  creat_la timestamptz not null default now(),
  expira_la timestamptz not null,
  folosit_la timestamptz,
  anulat_la timestamptz
);
alter table public.hub_linkuri_cont enable row level security;
-- fără politici: tabela se citește și se scrie doar prin funcțiile de mai jos
revoke all on public.hub_linkuri_cont from anon, authenticated;
grant select, insert, update, delete on public.hub_linkuri_cont to service_role;
create index if not exists hub_linkuri_cont_angajat_idx on public.hub_linkuri_cont (angajat_id, creat_la desc);

-- jurnalul de activitate nu păstrează rândurile acestei tabele (amprente de coduri)
insert into public.jurnal_tabele_excluse (tabel, motiv)
values ('hub_linkuri_cont', 'linkuri de activare: amprente de coduri, nu se păstrează în jurnal')
on conflict (tabel) do nothing;
drop trigger if exists zz_jurnal_trg on public.hub_linkuri_cont;

-- Identitatea angajatului logat: doar dacă e activ și contul nu e blocat (S12)
create or replace function public.current_angajat_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.angajati
  where user_id = auth.uid() and coalesce(activ, true) and not cont_blocat
$$;

create or replace function public.is_hub_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.acces_tooluri
    where angajat_id = public.current_angajat_id() and tool = 'hub' and rol = 'admin'
  )
$$;

-- Cod nou: 32 de octeți aleatori, scris pentru adrese (fără + / =)
create or replace function public.hub_cod_nou() returns text
language sql volatile set search_path = public as $$
  select translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_')
$$;

create or replace function public.hub_amprenta(p_cod text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(coalesce(p_cod, ''), 'UTF8')), 'hex')
$$;

-- Admin: starea contului fiecărui angajat
create or replace function public.hub_stare_conturi()
returns table (angajat_id uuid, are_cont boolean, cont_creat timestamptz, ultima_conectare timestamptz, blocat boolean,
               link_scop text, link_creat timestamptz, link_expira timestamptz, link_expirat boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_hub_admin() then raise exception 'Doar administratorul Hub vede starea conturilor.'; end if;
  return query
  select a.id, a.user_id is not null, u.created_at, u.last_sign_in_at, a.cont_blocat,
         l.scop, l.creat_la, l.expira_la, l.expira_la <= now()
  from public.angajati a
  left join auth.users u on u.id = a.user_id
  left join lateral (
    select x.scop, x.creat_la, x.expira_la from public.hub_linkuri_cont x
    where x.angajat_id = a.id and x.folosit_la is null and x.anulat_la is null
    order by x.creat_la desc limit 1
  ) l on true;
end $$;

-- Admin: generează linkuri (unul sau mai mulți angajați). Linkul vechi al omului nu mai merge.
-- Întoarce codurile întregi O SINGURĂ DATĂ; în baza de date rămâne doar amprenta lor.
create or replace function public.hub_link_genereaza(p_angajati uuid[], p_scop text)
returns table (angajat_id uuid, cod text, expira_la timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare
  a record; v_cod text; v_exp timestamptz; v_eu uuid := public.current_angajat_id();
begin
  if not public.is_hub_admin() then raise exception 'Doar administratorul Hub poate genera linkuri.'; end if;
  if p_scop not in ('activare', 'parola') then raise exception 'Fel de link necunoscut.'; end if;
  if coalesce(array_length(p_angajati, 1), 0) > 500 then raise exception 'Prea mulți angajați deodată.'; end if;
  v_exp := now() + case when p_scop = 'activare' then interval '14 days' else interval '3 days' end;
  for a in
    select x.id from public.angajati x
    where x.id = any(p_angajati) and coalesce(x.activ, true) and nullif(trim(x.email), '') is not null
      and ((p_scop = 'activare' and x.user_id is null) or (p_scop = 'parola' and x.user_id is not null))
  loop
    update public.hub_linkuri_cont set anulat_la = now()
    where hub_linkuri_cont.angajat_id = a.id and folosit_la is null and anulat_la is null;
    v_cod := public.hub_cod_nou();
    insert into public.hub_linkuri_cont (angajat_id, scop, token_hash, creat_de, expira_la)
    values (a.id, p_scop, public.hub_amprenta(v_cod), v_eu, v_exp);
    angajat_id := a.id; cod := v_cod; expira_la := v_exp;
    return next;
  end loop;
end $$;

-- Admin: anulează linkul încă nefolosit al unui angajat
create or replace function public.hub_link_anuleaza(p_angajat uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_hub_admin() then raise exception 'Doar administratorul Hub poate anula linkuri.'; end if;
  update public.hub_linkuri_cont set anulat_la = now()
  where angajat_id = p_angajat and folosit_la is null and anulat_la is null;
end $$;

-- Server (funcția Netlify cont-link): ce link e acesta? Nu schimbă nimic.
create or replace function public.hub_link_info(p_cod text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l record;
begin
  select x.id, x.scop, x.expira_la, x.folosit_la, x.anulat_la, a.id as angajat_id, a.nume_complet, a.email, a.user_id,
         coalesce(a.activ, true) as activ
  into l
  from public.hub_linkuri_cont x join public.angajati a on a.id = x.angajat_id
  where x.token_hash = public.hub_amprenta(p_cod);
  if l.id is null then return jsonb_build_object('stare', 'necunoscut'); end if;
  if l.folosit_la is not null then return jsonb_build_object('stare', 'folosit'); end if;
  if l.anulat_la is not null then return jsonb_build_object('stare', 'anulat'); end if;
  if l.expira_la <= now() then return jsonb_build_object('stare', 'expirat'); end if;
  if not l.activ then return jsonb_build_object('stare', 'anulat'); end if;
  if l.scop = 'activare' and l.user_id is not null then return jsonb_build_object('stare', 'folosit'); end if;
  return jsonb_build_object('stare', 'ok', 'link_id', l.id, 'scop', l.scop, 'angajat_id', l.angajat_id,
    'nume', l.nume_complet, 'email', lower(trim(l.email)), 'user_id', l.user_id, 'expira_la', l.expira_la);
end $$;

-- Server: rezervă linkul (o singură folosire, chiar la două cereri simultane)
create or replace function public.hub_link_rezerva(p_link uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.hub_linkuri_cont set folosit_la = now()
  where id = p_link and folosit_la is null and anulat_la is null and expira_la > now();
  return found;
end $$;

-- Server: dacă crearea contului a eșuat, linkul redevine folosibil
create or replace function public.hub_link_elibereaza(p_link uuid) returns void
language sql security definer set search_path = public as $$
  update public.hub_linkuri_cont set folosit_la = null where id = p_link and expira_la > now()
$$;

-- Server: leagă contul nou de fișă (activare) sau deblochează contul (parolă nouă)
create or replace function public.hub_link_leaga(p_link uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from public.hub_linkuri_cont where id = p_link and folosit_la is not null;
  if l.id is null then return false; end if;
  if l.scop = 'activare' then
    update public.angajati set user_id = p_user, cont_blocat = false where id = l.angajat_id and user_id is null;
  else
    update public.angajati set cont_blocat = false where id = l.angajat_id and user_id = p_user;
  end if;
  return found;
end $$;

-- Server: blochează contul unui angajat (acces oprit imediat; revine doar cu un link de parolă nouă)
create or replace function public.hub_cont_blocheaza(p_angajat uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  update public.angajati set cont_blocat = true where id = p_angajat returning user_id into v_user;
  update public.hub_linkuri_cont set anulat_la = now() where angajat_id = p_angajat and folosit_la is null and anulat_la is null;
  return v_user;
end $$;

-- 2. Regulile de acces ------------------------------------------------------------------------------------
-- S1 / S5: angajatul nu mai poate lega și nici modifica singur fișa
drop policy if exists angajati_link_own_account on public.angajati;

-- S2: listele comune se văd doar de angajații activi logați (nu de orice cont)
do $$
declare t text; p text;
begin
  for t, p in values
    ('angajati', 'angajati_select_all'), ('acces_tooluri', 'acces_tooluri_select_all'),
    ('departments', 'departments_select_all'), ('positions', 'positions_select_all'),
    ('attributions', 'attributions_select_all'), ('ghid_despre', 'ghid_despre_select_all'),
    ('ghid_echipa_persoane', 'ghid_echipa_persoane_select_all'), ('ghid_info_resurse_umane', 'ghid_info_ru_select_all'),
    ('ghid_intrebari', 'ghid_intrebari_select_all'),
    ('evenimente', 'evenimente_select_all'), ('eveniment_pm', 'eveniment_pm_select'),
    ('eveniment_tipuri', 'eveniment_tipuri_select'), ('tipuri_eveniment', 'tipuri_eveniment_select'),
    ('statusuri_eveniment', 'statusuri_eveniment_select'), ('legal_holidays', 'legal_holidays_select_all')
  loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists %I on public.%I', p, t);
    execute format('create policy %I on public.%I for select to authenticated using (public.current_angajat_id() is not null)', p, t);
  end loop;
end $$;

-- year_allocations (solduri vechi, nefolosite de aplicații): doar adminul HR
drop policy if exists year_allocations_select_all on public.year_allocations;
create policy year_allocations_select_all on public.year_allocations for select to authenticated using (public.is_admin());

-- S11: tabelele vechi employees și admins rămân cu datele lor, dar fără niciun acces din aplicații
drop policy if exists employees_link_own_account on public.employees;
drop policy if exists employees_select_all on public.employees;
drop policy if exists employees_write_admin on public.employees;
drop policy if exists admins_select_self on public.admins;
drop policy if exists admins_write_full_admin on public.admins;
revoke all on public.employees from anon, authenticated;
revoke all on public.admins from anon, authenticated;

-- S9: afișele se deschid prin link (bucket public), dar nu se mai pot lista
drop policy if exists afise_public_read on storage.objects;

-- 3. Funcțiile ------------------------------------------------------------------------------------------------
-- S7: nu mai sunt folosite (înscrierea liberă dispare)
drop function if exists public.hub_stare_email(text);
drop function if exists public.hr_email_in_lista(text);

-- Notificările pentru cererile de concediu / adeverință: omul se ia din angajat_id
-- (tabela veche employees rămâne doar pentru cererile foarte vechi, fără angajat_id)
create or replace function public.notif_status_generic() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tabel text := tg_argv[0];
  camp text := tg_argv[1];
  link text := tg_argv[2];
  vechi text := to_jsonb(old) ->> camp;
  nou text := to_jsonb(new) ->> camp;
  j jsonb := to_jsonb(new);
  autor uuid;
  nume_cerere text;
  eticheta text;
  motiv text := coalesce(j ->> 'motiv_stare', '');
begin
  begin
    if nou is not distinct from vechi then return null; end if;

    if tabel in ('leave_requests', 'certificate_requests') then
      autor := (j ->> 'angajat_id')::uuid;
      if autor is null and (j ->> 'employee_id') is not null then
        select a.id into autor from public.angajati a join public.employees e on lower(a.email) = lower(e.email)
        where e.id = (j ->> 'employee_id')::uuid limit 1;
      end if;
    end if;

    if tabel = 'leave_requests' then
      nume_cerere := 'Cererea ta de concediu (' || to_char((j ->> 'start_date')::date, 'DD.MM') || ' – ' || to_char((j ->> 'end_date')::date, 'DD.MM.YYYY') || ')';
      eticheta := case nou when 'approved' then 'aprobată' when 'rejected' then 'respinsă' when 'submitted' then 'trimisă' when 'pending' then 'în așteptare' else nou end;
      if nou not in ('approved', 'rejected', 'pending') then return null; end if;
    elsif tabel = 'certificate_requests' then
      nume_cerere := 'Cererea ta de adeverință (' || (j ->> 'certificate_type') || ')';
      eticheta := case nou when 'issued' then 'eliberată' else nou end;
    elsif tabel = 'rap_activitate' then
      select p.angajat_id into autor from public.rap_contracte c join public.rap_persoane p on p.id = c.persoana_id where c.id = (j ->> 'contract_id')::uuid;
      if autor is null and (j ->> 'autor_user_id') is not null then select id into autor from public.angajati where user_id = (j ->> 'autor_user_id')::uuid; end if;
      nume_cerere := 'Raportul tău de activitate (' || lpad(j ->> 'luna', 2, '0') || '.' || (j ->> 'an') || ')';
      eticheta := case nou when 'in_verificare' then 'în verificare' when 'aprobat' then 'aprobat' when 'respins' then 'respins' when 'trimis' then 'trimis' else nou end;
    elsif tabel = 'rap_postev' then
      autor := (j ->> 'responsabil_angajat_id')::uuid;
      nume_cerere := 'Raportul post-eveniment „' || coalesce(j ->> 'eveniment_nume', 'eveniment') || '"';
      eticheta := case nou when 'in_verificare' then 'în verificare' when 'aprobat' then 'aprobat' when 'respins' then 'respins' when 'trimis' then 'trimis' else nou end;
    elsif tabel = 'fin_referate' then
      autor := (j ->> 'autor_angajat_id')::uuid;
      nume_cerere := 'Referatul ' || coalesce(j ->> 'cod', '');
      eticheta := case nou when 'aprobat' then 'aprobat' when 'respins' then 'respins' when 'anulat' then 'anulat' else null end;
      if eticheta is null then return null; end if;
    elsif tabel = 'fin_deconturi' then
      autor := (j ->> 'autor_angajat_id')::uuid;
      nume_cerere := 'Decontul ' || coalesce(j ->> 'cod', '');
      eticheta := case nou when 'verificat' then 'verificat' when 'anulat' then 'anulat' else null end;
      if eticheta is null then return null; end if;
    elsif tabel = 'cereri_eliberare' then
      autor := (j ->> 'angajat_id')::uuid;
      nume_cerere := 'Cererea ta de eliberare din gestiune';
      eticheta := case nou when 'aprobata' then 'aprobată' when 'respinsa' then 'respinsă' else null end;
      if eticheta is null then return null; end if;
    elsif tabel = 'cereri_invitati' then
      autor := (j ->> 'angajat_id')::uuid;
      nume_cerere := 'Solicitarea ta de invitații';
      eticheta := case nou when 'aprobata' then 'aprobată' when 'refuzata' then 'refuzată' else null end;
      if eticheta is null then return null; end if;
    end if;

    perform public.notifica(autor, 'status', nume_cerere || ': ' || eticheta,
      nume_cerere || ' a fost marcat(ă) „' || eticheta || '".' || case when motiv <> '' then ' Motiv: ' || motiv else '' end, link);
  exception when others then
    raise warning 'notificari (status %): %', tabel, sqlerrm;
  end;
  return null;
end $$;

-- S6: search_path fix pe toate funcțiile din public care nu îl au (fără cele ale extensiilor)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('alter function %s set search_path = public', f.sig);
  end loop;
end $$;

-- S3 / S6: nicio funcție nu mai rulează fără cont, în afară de lista publică.
-- Cine putea o rula logat o păstrează (grant explicit), ca aplicațiile să meargă ca înainte.
do $$
declare f record;
begin
  for f in
    select p.oid, p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if has_function_privilege('authenticated', f.oid, 'execute') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

-- Funcțiile noi de mai sus: cine are voie
revoke all on function public.hub_cod_nou() from public, anon, authenticated;
revoke all on function public.hub_amprenta(text) from public, anon, authenticated;
revoke all on function public.hub_link_info(text) from public, anon, authenticated;
revoke all on function public.hub_link_rezerva(uuid) from public, anon, authenticated;
revoke all on function public.hub_link_elibereaza(uuid) from public, anon, authenticated;
revoke all on function public.hub_link_leaga(uuid, uuid) from public, anon, authenticated;
revoke all on function public.hub_cont_blocheaza(uuid) from public, anon, authenticated;
grant execute on function public.hub_link_info(text) to service_role;
grant execute on function public.hub_link_rezerva(uuid) to service_role;
grant execute on function public.hub_link_elibereaza(uuid) to service_role;
grant execute on function public.hub_link_leaga(uuid, uuid) to service_role;
grant execute on function public.hub_cont_blocheaza(uuid) to service_role;
grant execute on function public.hub_stare_conturi() to authenticated;
grant execute on function public.hub_link_genereaza(uuid[], text) to authenticated;
grant execute on function public.hub_link_anuleaza(uuid) to authenticated;
grant execute on function public.current_angajat_id() to authenticated;
grant execute on function public.is_hub_admin() to authenticated;

-- Nu mai pot fi rulate de utilizatori (le rulează doar triggerele și joburile automate)
revoke execute on function public.fin_numar_urmator(text, text) from authenticated;
revoke execute on function public.rollover_hr_profil_angajat_auto() from authenticated;

-- Paginile publice (fără cont)
grant execute on function public.rsvp_get_info(uuid) to anon;
grant execute on function public.rsvp_raspunde(uuid, text) to anon;
grant execute on function public.rsvp_dezabonare(uuid) to anon;
grant execute on function public.rap_extern_lista() to anon;
grant execute on function public.rap_extern_campuri() to anon;
grant execute on function public.rap_extern_perioade(uuid) to anon;
grant execute on function public.rap_extern_depune(uuid, integer, integer, text, jsonb, integer, integer, integer, text) to anon;
grant execute on function public.retrimite_cantus(text) to anon;

-- Funcțiile create de acum înainte nu mai pornesc deschise pentru public / anon
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges for role postgres in schema public revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

-- 4. Trecerea soldurilor HR în anul nou: jobul mută și contractele (decizia din 20 dec 2026) --------------
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.schedule('rollover-hr-an-nou', '0 1 * * *',
      'select public.rollover_hr_profil_angajat_auto(); select public.rollover_hr_contracte();');
  end if;
end $$;

-- 5. S4: retrimite_cantus (butonul „Sincronizează acum” din Cantus Mundi) rămâne deschisă, dar:
--    parola se compară prin amprentă (timp constant), iar după 10 încercări greșite într-o oră se oprește o oră.
--    Încercările greșite nu mai aruncă eroare (ca să rămână numărate), doar răspund „Neautorizat”.
alter table public.cantus_legatura add column if not exists esecuri integer not null default 0;
alter table public.cantus_legatura add column if not exists esec_de_la timestamptz;

create or replace function public.retrimite_cantus(p_secret text) returns text
language plpgsql security definer set search_path = public as $$
declare l record; v_recent boolean;
begin
  select secret, esecuri, esec_de_la into l from public.cantus_legatura where id = 1 for update;
  if l.secret is null then return 'Neautorizat'; end if;
  v_recent := l.esec_de_la is not null and l.esec_de_la > now() - interval '1 hour';
  if v_recent and l.esecuri >= 10 then return 'Prea multe încercări greșite. Încearcă peste o oră.'; end if;
  if public.hub_amprenta(p_secret) <> public.hub_amprenta(l.secret) then
    update public.cantus_legatura
    set esecuri = case when v_recent then esecuri + 1 else 1 end,
        esec_de_la = case when v_recent then esec_de_la else now() end
    where id = 1;
    return 'Neautorizat';
  end if;
  update public.cantus_legatura set esecuri = 0, esec_de_la = null where id = 1;
  return public.trimite_cantus_complet();
end $$;
revoke all on function public.retrimite_cantus(text) from public;
grant execute on function public.retrimite_cantus(text) to anon, authenticated, service_role;

-- S10: formularul extern Rapoarte: adresa reală a vizitatorului (cf-connecting-ip, pusă de rețeaua Supabase,
--      nu de vizitator) și o limită totală de 30 de depuneri pe oră, care nu se poate ocoli schimbând adresa.
create or replace function public.rap_extern_depune(p_contract uuid, p_an integer, p_luna integer, p_activitati text,
  p_extra jsonb, p_a integer, p_b integer, p_raspuns integer, p_capcana text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_antete json := current_setting('request.headers', true)::json;
  v_ip text := coalesce(nullif(btrim(v_antete ->> 'cf-connecting-ip'), ''),
                        nullif(btrim(split_part(coalesce(v_antete ->> 'x-forwarded-for', ''), ',', 1)), ''), 'necunoscut');
  v_extra jsonb := coalesce(p_extra, '{}'::jsonb);
  cmp record;
begin
  -- capcană pentru roboți: câmpul ascuns trebuie să fie gol
  if coalesce(p_capcana, '') <> '' then
    raise exception 'respins';
  end if;
  -- întrebarea matematică
  if p_a is null or p_b is null or p_raspuns is null
     or p_a not between 1 and 20 or p_b not between 1 and 20 or p_a + p_b <> p_raspuns then
    raise exception 'raspuns_gresit';
  end if;
  -- doar contracte ale persoanelor externe active
  if not exists (
    select 1 from public.rap_contracte c join public.rap_persoane p on p.id = c.persoana_id
    where c.id = p_contract and c.activ and p.activ and p.tip = 'extern'
  ) then
    raise exception 'contract_invalid';
  end if;
  -- limite de depuneri: pe adresă, pe contract și în total
  if (select count(*) from public.rap_extern_log where ip = v_ip and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.rap_extern_log where contract_id = p_contract and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.rap_extern_log where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'prea_multe';
  end if;
  insert into public.rap_extern_log (ip, contract_id) values (v_ip, p_contract);

  if length(btrim(coalesce(p_activitati, ''))) = 0 then
    raise exception 'activitati_lipsa';
  end if;
  if length(p_activitati) > 20000 or length(v_extra::text) > 20000 then
    raise exception 'prea_lung';
  end if;
  for cmp in select cod, eticheta from public.rap_campuri where modul = 'activitate' and activ and obligatoriu loop
    if btrim(coalesce(v_extra ->> cmp.cod, '')) = '' then
      raise exception 'camp_obligatoriu: %', cmp.eticheta;
    end if;
  end loop;

  -- reguli de lună/valabilitate/dublură sunt verificate de trigger și de cheia unică
  insert into public.rap_activitate (contract_id, an, luna, activitati, extra)
  values (p_contract, p_an, p_luna, btrim(p_activitati), v_extra);
end $$;
revoke all on function public.rap_extern_depune(uuid, integer, integer, text, jsonb, integer, integer, integer, text) from public;
grant execute on function public.rap_extern_depune(uuid, integer, integer, text, jsonb, integer, integer, integer, text) to anon, authenticated, service_role;

commit;
