-- =========================================================================
-- Migrarea 26 — Notificări (clopoțelul din antet)
--  • Tabel nou „notificari": fiecare angajat își vede doar notificările lui.
--  • Notificările se creează AUTOMAT, prin triggere, când:
--      - ți se atribuie un task (sau ești adăugat colaborator);
--      - un task deschis de tine se modifică (status, termen, responsabil, titlu, descriere, prioritate, link),
--        sau primește un comentariu; ești menționat într-un comentariu;
--      - apare un eveniment nou în calendar (doar evenimente de azi încolo; importul istoric nu face zgomot);
--      - ești desemnat PM la un eveniment;
--      - o cerere / un raport / un referat / un decont al tău își schimbă statusul
--        (concediu, adeverință, cerere de eliberare, raport de activitate, raport post-eveniment,
--         referat, decont, solicitare de invitații);
--      - (admini HR) o cerere nouă de concediu sau de adeverință așteaptă să fie tratată.
--  • Remindere PM (7 / 3 / 1 zi înainte de eveniment): se generează când PM-ul deschide Hub-ul
--    (funcția notificari_genereaza_remindere), o singură dată pentru fiecare prag.
--  • Nu atinge și nu modifică niciun rând existent. Se poate rula de mai multe ori.
--  • Triggerele NU pot bloca operațiunea originală: orice eroare de notificare e prinsă și doar avertizată.
-- Rulează DUPĂ migrarea 25.
-- =========================================================================

-- 1. Tabelul -------------------------------------------------------------------------------------------------
create table if not exists public.notificari (
  id uuid primary key default gen_random_uuid(),
  angajat_id uuid not null references public.angajati(id) on delete cascade,
  tip text not null default 'info',          -- task | task_modificat | comentariu | eveniment | reminder | status | hr | info
  titlu text not null,
  mesaj text,
  link text,                                  -- ex. /?task=<id>, /?view=calendar, /HR/
  cheie text,                                 -- anti-dublură (ex. rem:<eveniment>:<prag>)
  citit boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notificari_angajat_idx on public.notificari (angajat_id, created_at desc);
create unique index if not exists notificari_cheie_unica on public.notificari (angajat_id, cheie) where cheie is not null;

alter table public.notificari enable row level security;
drop policy if exists notificari_select on public.notificari;
create policy notificari_select on public.notificari for select using (angajat_id = public.current_angajat_id());
drop policy if exists notificari_update on public.notificari;
create policy notificari_update on public.notificari for update
  using (angajat_id = public.current_angajat_id()) with check (angajat_id = public.current_angajat_id());
drop policy if exists notificari_delete on public.notificari;
create policy notificari_delete on public.notificari for delete using (angajat_id = public.current_angajat_id());

revoke all on public.notificari from anon, authenticated;
grant select, delete on public.notificari to authenticated;
grant update (citit) on public.notificari to authenticated;   -- poți doar marca „citit"; textul nu se modifică
grant select, insert, update, delete on public.notificari to service_role;

-- 2. Funcții ajutătoare ----------------------------------------------------------------------------------------
create or replace function public.notif_nume(p_angajat uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nume_complet from public.angajati where id = p_angajat), 'Cineva');
$$;

-- Creează o notificare. Nu notifică persoana care a făcut ea însăși acțiunea.
create or replace function public.notifica(p_angajat uuid, p_tip text, p_titlu text, p_mesaj text, p_link text, p_cheie text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_angajat is null then return; end if;
  if p_angajat is not distinct from public.current_angajat_id() then return; end if;
  insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
  values (p_angajat, coalesce(p_tip, 'info'), p_titlu, p_mesaj, p_link, p_cheie)
  on conflict (angajat_id, cheie) where cheie is not null do nothing;
end $$;
revoke all on function public.notifica(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.notif_nume(uuid) from public, anon, authenticated;

create or replace function public.notif_eticheta_task(s text) returns text language sql immutable as $$
  select case s when 'de_facut' then 'De făcut' when 'in_lucru' then 'În lucru' when 'terminat' then 'Terminat' when 'anulat' then 'Anulat' else coalesce(s, '—') end;
$$;
create or replace function public.notif_data(d date) returns text language sql immutable as $$
  select coalesce(to_char(d, 'DD.MM.YYYY'), 'fără termen');
$$;

-- 3. Taskuri ------------------------------------------------------------------------------------------------------
create or replace function public.notif_tsk_taskuri() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cine uuid := public.current_angajat_id();
  nume text := public.notif_nume(cine);
  ch text[] := '{}';
  prio text[] := array['mare','medie','mica'];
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
      if new.status is distinct from old.status then
        ch := ch || ('status: ' || public.notif_eticheta_task(old.status) || ' → ' || public.notif_eticheta_task(new.status));
      end if;
      if new.termen is distinct from old.termen then
        ch := ch || ('termen: ' || public.notif_data(old.termen) || ' → ' || public.notif_data(new.termen));
        -- responsabilul află și el că i s-a mutat termenul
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
drop trigger if exists notif_tsk_taskuri_trg on public.tsk_taskuri;
create trigger notif_tsk_taskuri_trg after insert or update on public.tsk_taskuri
  for each row execute function public.notif_tsk_taskuri();

create or replace function public.notif_tsk_comentarii() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t record;
  nume text := public.notif_nume(new.autor_id);
  m uuid;
  deja uuid[] := '{}';
begin
  begin
    select titlu, creat_de, responsabil_id into t from public.tsk_taskuri where id = new.task_id;
    if not found then return null; end if;
    -- mai întâi cei menționați
    for m in select jsonb_array_elements_text(coalesce(to_jsonb(new) -> 'mentiuni', '[]'::jsonb))::uuid loop
      if m is distinct from new.autor_id and not (m = any(deja)) then
        perform public.notifica(m, 'comentariu', 'Ai fost menționat într-un comentariu',
          nume || ' te-a menționat la taskul „' || t.titlu || '"', '/?task=' || new.task_id);
        deja := deja || m;
      end if;
    end loop;
    foreach m in array array[t.creat_de, t.responsabil_id] loop
      if m is not null and m is distinct from new.autor_id and not (m = any(deja)) then
        perform public.notifica(m, 'comentariu', 'Comentariu nou',
          nume || ' a comentat la „' || t.titlu || '": ' || left(new.text, 120), '/?task=' || new.task_id);
        deja := deja || m;
      end if;
    end loop;
  exception when others then
    raise warning 'notificari (comentarii): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists notif_tsk_comentarii_trg on public.tsk_comentarii;
create trigger notif_tsk_comentarii_trg after insert on public.tsk_comentarii
  for each row execute function public.notif_tsk_comentarii();

create or replace function public.notif_tsk_colaboratori() returns trigger
language plpgsql security definer set search_path = public as $$
declare titlu text;
begin
  begin
    select t.titlu into titlu from public.tsk_taskuri t where t.id = new.task_id;
    perform public.notifica(new.angajat_id, 'task', 'Ai fost adăugat la un task',
      public.notif_nume(public.current_angajat_id()) || ' te-a adăugat ca colaborator la „' || coalesce(titlu, 'task') || '"', '/?task=' || new.task_id);
  exception when others then
    raise warning 'notificari (colaboratori): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists notif_tsk_colaboratori_trg on public.tsk_colaboratori;
create trigger notif_tsk_colaboratori_trg after insert on public.tsk_colaboratori
  for each row execute function public.notif_tsk_colaboratori();

-- 4. Evenimente ------------------------------------------------------------------------------------------------
create or replace function public.notif_evenimente() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  begin
    if new.data >= (now() at time zone 'Europe/Bucharest')::date then
      for a in select id from public.angajati where activ and user_id is not null loop
        perform public.notifica(a.id, 'eveniment', 'Eveniment nou în calendar',
          new.nume || ' · ' || to_char(new.data, 'DD.MM.YYYY') || coalesce(' · ' || nullif(btrim(new.localitate), ''), ''),
          '/?view=calendar', 'ev:' || new.id);
      end loop;
    end if;
  exception when others then
    raise warning 'notificari (evenimente): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists notif_evenimente_trg on public.evenimente;
create trigger notif_evenimente_trg after insert on public.evenimente
  for each row execute function public.notif_evenimente();

create or replace function public.notif_eveniment_pm() returns trigger
language plpgsql security definer set search_path = public as $$
declare ev record;
begin
  begin
    select nume, data into ev from public.evenimente where id = new.eveniment_id;
    perform public.notifica(new.angajat_id, 'eveniment', 'Ești PM la un eveniment',
      public.notif_nume(public.current_angajat_id()) || ' te-a desemnat PM la „' || coalesce(ev.nume, 'eveniment') || '"' || coalesce(' (' || to_char(ev.data, 'DD.MM.YYYY') || ')', ''),
      '/?view=calendar', 'pm:' || new.eveniment_id || ':' || new.angajat_id);
  exception when others then
    raise warning 'notificari (pm): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists notif_eveniment_pm_trg on public.eveniment_pm;
create trigger notif_eveniment_pm_trg after insert on public.eveniment_pm
  for each row execute function public.notif_eveniment_pm();

-- 5. Remindere PM: 7 / 3 / 1 zi înainte (pentru utilizatorul curent, o singură dată pe prag) --------------------
create or replace function public.notificari_genereaza_remindere() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_angajat_id();
begin
  if me is null then return; end if;
  delete from public.notificari where angajat_id = me and created_at < now() - interval '90 days';
  insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
  select me, 'reminder', 'Evenimentul se apropie',
         x.nume || ' are loc ' || case when x.zile = 1 then 'mâine' else 'în ' || x.zile || ' zile' end
           || ' (' || to_char(x.data, 'DD.MM.YYYY') || ')',
         '/?view=calendar',
         'rem:' || x.id || ':' || case when x.zile <= 1 then 1 when x.zile <= 3 then 3 else 7 end
  from (
    select e.id, e.nume, e.data, (e.data - (now() at time zone 'Europe/Bucharest')::date) as zile
    from public.evenimente e
    join public.eveniment_pm p on p.eveniment_id = e.id and p.angajat_id = me
    left join public.statusuri_eveniment s on s.cod = e.status
    where coalesce(s.comportament, 'deschis') in ('deschis', 'organizare')
  ) x
  where x.zile between 1 and 7
  on conflict (angajat_id, cheie) where cheie is not null do nothing;
end $$;
revoke all on function public.notificari_genereaza_remindere() from public, anon;
grant execute on function public.notificari_genereaza_remindere() to authenticated;

-- 6. Cereri și rapoarte: schimbare de status către autor ---------------------------------------------------------
-- Un singur trigger generic; fiecare tabel îi dă parametrii: câmpul de status, ce statusuri anunță, eticheta, cine e autorul, linkul.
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

    if tabel = 'leave_requests' then
      select a.id into autor from public.angajati a join public.employees e on lower(a.email) = lower(e.email) where e.id = (j ->> 'employee_id')::uuid limit 1;
      nume_cerere := 'Cererea ta de concediu (' || to_char((j ->> 'start_date')::date, 'DD.MM') || ' – ' || to_char((j ->> 'end_date')::date, 'DD.MM.YYYY') || ')';
      eticheta := case nou when 'approved' then 'aprobată' when 'rejected' then 'respinsă' when 'submitted' then 'trimisă' when 'pending' then 'în așteptare' else nou end;
      if nou not in ('approved', 'rejected', 'pending') then return null; end if;
    elsif tabel = 'certificate_requests' then
      select a.id into autor from public.angajati a join public.employees e on lower(a.email) = lower(e.email) where e.id = (j ->> 'employee_id')::uuid limit 1;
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

-- Creăm triggerul doar pentru tabelele care există (ca migrarea să nu eșueze dacă un tool nu e instalat)
do $$
declare r record;
begin
  for r in select * from (values
    ('leave_requests', 'status', '/HR/'),
    ('certificate_requests', 'status', '/HR/'),
    ('rap_activitate', 'stare', '/rapoarte/'),
    ('rap_postev', 'stare', '/rapoarte/'),
    ('fin_referate', 'stare', '/financiar/'),
    ('fin_deconturi', 'stare', '/financiar/'),
    ('cereri_eliberare', 'status', '/administrativ/'),
    ('cereri_invitati', 'status', '/invitatii/')
  ) as t(tabel, camp, link) loop
    if to_regclass('public.' || r.tabel) is not null then
      execute format('drop trigger if exists notif_status_trg on public.%I', r.tabel);
      execute format('create trigger notif_status_trg after update on public.%I for each row execute function public.notif_status_generic(%L, %L, %L)', r.tabel, r.tabel, r.camp, r.link);
    end if;
  end loop;
end $$;

-- 7. Admini HR: cerere nouă de concediu / adeverință -------------------------------------------------------------
create or replace function public.notif_hr_cereri() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; j jsonb := to_jsonb(new); mesaj text; titlu text;
begin
  begin
    if tg_table_name = 'leave_requests' then
      if not (coalesce(j ->> 'status', '') in ('submitted', 'pending')) then return null; end if;
      if tg_op = 'UPDATE' and (to_jsonb(old) ->> 'status') is not distinct from (j ->> 'status') then return null; end if;
      titlu := 'Cerere nouă de concediu';
      mesaj := (j ->> 'employee_name') || ' · ' || (j ->> 'leave_type') || ' · ' || to_char((j ->> 'start_date')::date, 'DD.MM') || ' – ' || to_char((j ->> 'end_date')::date, 'DD.MM.YYYY');
    else
      if tg_op = 'UPDATE' then return null; end if;
      titlu := 'Cerere nouă de adeverință';
      mesaj := (j ->> 'employee_name') || ' · ' || (j ->> 'certificate_type');
    end if;
    for a in select angajat_id from public.acces_tooluri where tool = 'hr' and rol in ('full', 'operational') loop
      perform public.notifica(a.angajat_id, 'hr', titlu, mesaj, '/HR/');
    end loop;
  exception when others then
    raise warning 'notificari (hr): %', sqlerrm;
  end;
  return null;
end $$;
do $$
begin
  if to_regclass('public.leave_requests') is not null then
    drop trigger if exists notif_hr_cereri_trg on public.leave_requests;
    create trigger notif_hr_cereri_trg after insert or update on public.leave_requests for each row execute function public.notif_hr_cereri();
  end if;
  if to_regclass('public.certificate_requests') is not null then
    drop trigger if exists notif_hr_cereri_trg on public.certificate_requests;
    create trigger notif_hr_cereri_trg after insert on public.certificate_requests for each row execute function public.notif_hr_cereri();
  end if;
end $$;
