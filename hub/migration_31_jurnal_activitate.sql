-- =====================================================================================================
-- Hub — migrarea 31: JURNAL DE ACTIVITATE (cine a făcut ce), vizibil doar pentru adminul Hub
--
-- Ce face:
--   1. Tabelul public.jurnal_activitate: un rând pentru fiecare adăugare / modificare / ștergere
--      din tabelele aplicațiilor (cine, când, ce tabel/tool, ce element, ce s-a schimbat).
--   2. Un trigger pus automat pe TOATE tabelele din schema public, cu excepția celor din lista de
--      excluderi (notificări, abonări push, contoare, backup-uri, alte jurnale existente).
--   3. Citire: doar adminul Hub (acces_tooluri: tool = 'hub', rol = 'admin').
--      Scriere: doar triggerul. Nimeni (nici adminul) nu poate modifica sau șterge rândurile din aplicație.
--   4. Păstrare 12 luni: rândurile mai vechi se șterg singure, din când în când, la scrieri noi.
--   5. ANULARE (revert): adminul Hub poate anula orice operațiune din jurnal (funcția jurnal_anuleaza).
--      O operațiune = tot ce s-a schimbat dintr-o singură apăsare (ex. ștergerea unui task + comentariile lui).
--      Dacă elementul a fost schimbat între timp de altcineva, anularea se oprește și spune de ce
--      (se poate forța conștient). Anularea însăși apare în jurnal și poate fi și ea anulată.
--
-- Ce NU se jurnalizează: modificările care nu schimbă nimic (ex. sincronizări care rescriu aceleași valori)
-- și câmpurile tehnice de tip updated_at.
--
-- Tabele create mai târziu: rulează din nou   select public.jurnal_activeaza();   (o singură linie).
--
-- Impact asupra datelor: NICIUN rând existent nu se modifică. Se creează 2 tabele noi și triggere.
-- Se poate rula de mai multe ori.
-- =====================================================================================================

-- 1. Tabelul jurnalului ---------------------------------------------------------------------------------
create table if not exists public.jurnal_activitate (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid,                    -- contul care a făcut acțiunea (null = sistem / pagină publică)
  angajat_id uuid,                 -- fișa de angajat a contului (dacă există)
  actor_nume text not null,        -- numele, păstrat chiar dacă angajatul e șters ulterior
  tool text not null,              -- Taskuri, Evenimente, HR, Secretariat, Invitații, ...
  tabel text not null,
  actiune text not null check (actiune in ('adaugare', 'modificare', 'stergere')),
  rand_id text,                    -- id-ul elementului (dacă tabelul are coloana id)
  eticheta text,                   -- ce element: titlu / nume / angajat
  vechi jsonb,                     -- modificare: valorile vechi ale câmpurilor schimbate; ștergere: rândul întreg
  nou jsonb                        -- adăugare: rândul întreg; modificare: valorile noi ale câmpurilor schimbate
);
alter table public.jurnal_activitate add column if not exists tx bigint;              -- operațiunea (tranzacția) din care face parte
alter table public.jurnal_activitate add column if not exists cheie jsonb;            -- cheia rândului (pentru anulare)
alter table public.jurnal_activitate add column if not exists anulat_la timestamptz;  -- operațiunea a fost anulată
alter table public.jurnal_activitate add column if not exists anulat_de text;
alter table public.jurnal_activitate add column if not exists anulare_pentru bigint;  -- acest rând e o anulare a operațiunii tx X
create index if not exists jurnal_activitate_tx_idx on public.jurnal_activitate (tx);
create index if not exists jurnal_activitate_rand_idx on public.jurnal_activitate (tabel, rand_id);
create index if not exists jurnal_activitate_data_idx on public.jurnal_activitate (created_at desc);
create index if not exists jurnal_activitate_angajat_idx on public.jurnal_activitate (angajat_id, created_at desc);
create index if not exists jurnal_activitate_tool_idx on public.jurnal_activitate (tool, created_at desc);

-- 2. Tabelele care NU se jurnalizează (editabil din SQL Editor) -----------------------------------------
create table if not exists public.jurnal_tabele_excluse (
  tabel text primary key,
  motiv text
);
insert into public.jurnal_tabele_excluse (tabel, motiv) values
  ('jurnal_activitate', 'jurnalul însuși'),
  ('jurnal_tabele_excluse', 'setarea jurnalului'),
  ('notificari', 'notificări automate, foarte multe'),
  ('tsk_necitite', 'marcaj citit/necitit, automat'),
  ('push_abonari', 'abonări telefon, tehnic'),
  ('push_config', 'tehnic'),
  ('push_preferinte', 'tehnic'),
  ('sec_jurnal', 'Secretariat are deja jurnalul lui'),
  ('sec_sters_jurnal', 'Secretariat are deja jurnalul lui'),
  ('sec_contoare', 'contor de numere, automat'),
  ('fin_contoare', 'contor de numere, automat'),
  ('fin_istoric', 'Financiar are deja istoricul lui'),
  ('rap_istoric', 'Rapoarte are deja istoricul lui'),
  ('rap_postev_istoric', 'Rapoarte are deja istoricul lui'),
  ('rap_extern_log', 'jurnal tehnic al linkurilor externe')
on conflict (tabel) do nothing;

-- 3. Cine e admin Hub ------------------------------------------------------------------------------------
create or replace function public.jurnal_e_admin_hub() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.acces_tooluri a
    join public.angajati g on g.id = a.angajat_id
    where g.user_id = auth.uid() and a.tool = 'hub' and a.rol = 'admin'
  );
$$;

-- 4. RLS + grant-uri -------------------------------------------------------------------------------------
alter table public.jurnal_activitate enable row level security;
alter table public.jurnal_tabele_excluse enable row level security;
drop policy if exists jurnal_activitate_select on public.jurnal_activitate;
create policy jurnal_activitate_select on public.jurnal_activitate for select using (public.jurnal_e_admin_hub());
drop policy if exists jurnal_tabele_excluse_select on public.jurnal_tabele_excluse;
create policy jurnal_tabele_excluse_select on public.jurnal_tabele_excluse for select using (public.jurnal_e_admin_hub());
revoke all on public.jurnal_activitate from anon, authenticated;
revoke all on public.jurnal_tabele_excluse from anon, authenticated;
grant select on public.jurnal_activitate to authenticated;          -- doar citire; scrie numai triggerul
grant select on public.jurnal_tabele_excluse to authenticated;
grant select, insert, update, delete on public.jurnal_activitate to service_role;
grant select, insert, update, delete on public.jurnal_tabele_excluse to service_role;
revoke all on function public.jurnal_e_admin_hub() from public, anon;
grant execute on function public.jurnal_e_admin_hub() to authenticated;

-- 5. Funcții ajutătoare ---------------------------------------------------------------------------------
-- În ce tool apare un tabel (după nume)
create or replace function public.jurnal_tool(p_tabel text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_tabel like 'tsk\_%' then 'Taskuri'
    when p_tabel in ('evenimente', 'eveniment_pm', 'eveniment_tipuri', 'tipuri_eveniment', 'statusuri_eveniment', 'evenimente_tag_culori')
      or p_tabel like 'eveniment%' then 'Evenimente'
    when p_tabel in ('leave_requests', 'overtime_recoveries', 'legal_holidays', 'certificate_requests', 'year_allocations',
                     'employees', 'departments', 'positions') or p_tabel like 'hr\_%' then 'HR'
    when p_tabel = 'angajati' then 'Angajați'
    when p_tabel in ('acces_tooluri', 'admins') then 'Acces'
    when p_tabel like 'sec\_%' then 'Secretariat'
    when p_tabel like 'invitatii%' or p_tabel in ('persoane', 'cereri_invitati') then 'Invitații'
    when p_tabel like 'fin\_%' then 'Financiar'
    when p_tabel like 'rap\_%' then 'Rapoarte'
    when p_tabel like 'ghid\_%' then 'Ghid'
    when p_tabel like 'adm\_%' or p_tabel like 'cereri\_%' then 'Administrativ'
    else 'Altele'
  end;
$$;

drop function if exists public.jurnal_scurteaza(jsonb);

-- 6. Triggerul -------------------------------------------------------------------------------------------
create or replace function public.jurnal_inregistreaza() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_vechi jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_nou   jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_rand  jsonb := coalesce(v_nou, v_vechi);
  v_dif_vechi jsonb := '{}'::jsonb;
  v_dif_nou   jsonb := '{}'::jsonb;
  v_k text;
  v_uid uuid;
  v_rol text;
  v_angajat uuid;
  v_actor text;
  v_eticheta text;
  v_persoana text;
  v_pk text[];
  v_cheie jsonb;
  -- câmpuri tehnice care nu contează ca „modificare”
  c_ignorate constant text[] := array['updated_at', 'modified_at', 'actualizat_la', 'modificat_la', 'last_sync', 'last_synced_at',
                                      'sincronizat_la', 'synced_at', 'ultima_sincronizare'];
begin
  begin
    if tg_op = 'UPDATE' then
      for v_k in select jsonb_object_keys(v_nou) loop
        if not (v_k = any(c_ignorate)) and (v_vechi -> v_k) is distinct from (v_nou -> v_k) then
          v_dif_vechi := v_dif_vechi || jsonb_build_object(v_k, v_vechi -> v_k);
          v_dif_nou := v_dif_nou || jsonb_build_object(v_k, v_nou -> v_k);
        end if;
      end loop;
      if v_dif_nou = '{}'::jsonb then
        return null;  -- nu s-a schimbat nimic real
      end if;
    end if;

    -- cine
    v_uid := auth.uid();
    v_rol := coalesce(auth.role(), current_setting('request.jwt.claim.role', true));
    if v_uid is not null then
      select g.id, g.nume_complet into v_angajat, v_actor from public.angajati g where g.user_id = v_uid limit 1;
      if v_actor is null then
        select coalesce(u.email, 'Cont fără fișă') into v_actor from auth.users u where u.id = v_uid;
        v_actor := coalesce(v_actor, 'Cont fără fișă');
      end if;
    elsif v_rol = 'anon' then
      v_actor := 'Pagină publică (RSVP / link extern)';
    else
      v_actor := 'Sistem (automat / sincronizare)';
    end if;

    -- ce element
    v_eticheta := coalesce(
      v_rand ->> 'titlu', v_rand ->> 'nume_complet', v_rand ->> 'employee_name', v_rand ->> 'denumire',
      v_rand ->> 'subiect', v_rand ->> 'nume', v_rand ->> 'label', v_rand ->> 'numar', v_rand ->> 'email',
      left(v_rand ->> 'text', 80), left(v_rand ->> 'continut', 80));
    if v_rand ? 'angajat_id' and tg_table_name <> 'angajati' and (v_rand ->> 'employee_name') is null then
      select g.nume_complet into v_persoana from public.angajati g where g.id::text = v_rand ->> 'angajat_id';
    elsif v_rand ? 'responsabil_id' then
      select '→ ' || g.nume_complet into v_persoana from public.angajati g where g.id::text = v_rand ->> 'responsabil_id';
    end if;
    if v_persoana is not null then
      v_eticheta := concat_ws(' · ', v_eticheta, v_persoana);
    end if;
    if v_rand ? 'tool' and v_rand ? 'rol' then
      v_eticheta := concat_ws(' · ', v_eticheta, (v_rand ->> 'tool') || ': ' || coalesce(v_rand ->> 'rol', '—'));
    end if;

    -- cheia primară a rândului (pentru anulare); fără cheie primară: rândul întreg
    select array_agg(a.attname::text) into v_pk
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = tg_relid and i.indisprimary;
    if v_pk is not null then
      select jsonb_object_agg(k, v_rand -> k) into v_cheie from unnest(v_pk) as k;
    else
      v_cheie := coalesce(v_vechi, v_nou);
    end if;

    insert into public.jurnal_activitate (user_id, angajat_id, actor_nume, tool, tabel, actiune, rand_id, eticheta, vechi, nou,
                                          tx, cheie, anulare_pentru)
    values (
      v_uid, v_angajat, v_actor, public.jurnal_tool(tg_table_name), tg_table_name,
      case tg_op when 'INSERT' then 'adaugare' when 'UPDATE' then 'modificare' else 'stergere' end,
      v_rand ->> 'id',
      left(v_eticheta, 300),
      case tg_op when 'UPDATE' then v_dif_vechi when 'DELETE' then v_vechi end,
      case tg_op when 'UPDATE' then v_dif_nou when 'INSERT' then v_nou end,
      txid_current(),
      v_cheie,
      nullif(current_setting('jurnal.anulare', true), '')::bigint
    );

    -- păstrare 12 luni: curățenie ocazională (cam o dată la 500 de scrieri)
    if random() < 0.002 then
      delete from public.jurnal_activitate where created_at < now() - interval '12 months';
    end if;
  exception when others then
    -- jurnalul nu are voie să blocheze niciodată lucrul în aplicații
    raise warning 'jurnal_activitate: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.jurnal_inregistreaza() from public, anon, authenticated;

-- 7. Pune triggerul pe toate tabelele (re-rulabil; folosește-l și după ce apar tabele noi) ----------------
create or replace function public.jurnal_activeaza() returns text
language plpgsql security definer set search_path = public as $$
declare
  t record;
  n_pus int := 0;
  n_scos int := 0;
begin
  for t in
    select c.relname as tabel
    from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    if t.tabel like 'backup\_%' or t.tabel like 'jurnal\_%' or exists (select 1 from public.jurnal_tabele_excluse x where x.tabel = t.tabel) then
      if exists (select 1 from pg_trigger where tgname = 'zz_jurnal_trg' and tgrelid = format('public.%I', t.tabel)::regclass) then
        execute format('drop trigger zz_jurnal_trg on public.%I', t.tabel);
        n_scos := n_scos + 1;
      end if;
    else
      execute format('drop trigger if exists zz_jurnal_trg on public.%I', t.tabel);
      execute format('create trigger zz_jurnal_trg after insert or update or delete on public.%I
                      for each row execute function public.jurnal_inregistreaza()', t.tabel);
      n_pus := n_pus + 1;
    end if;
  end loop;
  return format('Jurnal activ pe %s tabele (scos de pe %s excluse).', n_pus, n_scos);
end;
$$;
revoke all on function public.jurnal_activeaza() from public, anon, authenticated;

-- 8. ANULARE (revert) a unei operațiuni -----------------------------------------------------------------
-- p_tx = operațiunea (coloana tx). p_forteaza = anulează chiar dacă elementele au fost schimbate ulterior.
create or replace function public.jurnal_anuleaza(p_tx bigint, p_forteaza boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_actor text;
  v_conflict record;
  v_rel regclass;
  v_cols text;
  v_where text;
  v_n int;
  v_ramase bigint[];
  v_urm bigint[];
  v_ultima_eroare text;
  v_facute int := 0;
  v_max_id bigint;
begin
  if not public.jurnal_e_admin_hub() then
    raise exception 'Doar adminul Hub poate anula acțiuni din jurnal.';
  end if;
  if not exists (select 1 from public.jurnal_activitate where tx = p_tx) then
    raise exception 'Operațiunea nu mai există în jurnal.';
  end if;
  if exists (select 1 from public.jurnal_activitate where tx = p_tx and anulat_la is not null) then
    raise exception 'Operațiunea a fost deja anulată.';
  end if;
  select max(id) into v_max_id from public.jurnal_activitate where tx = p_tx;

  -- schimbat ulterior? (o operațiune mai nouă, neanulată, pe aceleași elemente)
  if not p_forteaza then
    select j2.actor_nume, j2.created_at, j2.eticheta into v_conflict
    from public.jurnal_activitate j1
    join public.jurnal_activitate j2
      on j2.tabel = j1.tabel and j2.cheie = j1.cheie and j2.id > v_max_id and j2.tx <> p_tx and j2.anulat_la is null
    where j1.tx = p_tx
    order by j2.id desc limit 1;
    if found then
      raise exception 'CONFLICT: % a modificat din nou „%” pe %, după această acțiune. Anulează întâi acțiunea mai nouă sau forțează anularea.',
        v_conflict.actor_nume, coalesce(v_conflict.eticheta, 'elementul'), to_char(v_conflict.created_at at time zone 'Europe/Bucharest', 'DD.MM.YYYY HH24:MI');
    end if;
  end if;

  perform set_config('jurnal.anulare', p_tx::text, true);

  -- se refac în ordine inversă; ce nu merge din cauza legăturilor (ex. comentariu înaintea taskului) se reîncearcă
  select array_agg(id order by id desc) into v_ramase from public.jurnal_activitate where tx = p_tx;
  loop
    v_urm := '{}';
    for r in select * from public.jurnal_activitate j where j.id = any(v_ramase) order by j.id desc loop
      v_rel := to_regclass(format('public.%I', r.tabel));
      if v_rel is null then
        raise exception 'Tabelul % nu mai există, operațiunea nu poate fi anulată.', r.tabel;
      end if;
      select string_agg(format('to_jsonb(t.*) -> %L = %L::jsonb', k, r.cheie -> k), ' and ') into v_where
      from jsonb_object_keys(r.cheie) as k;
      begin
        if r.actiune = 'adaugare' then
          execute format('delete from public.%I t where %s', r.tabel, v_where);
        elsif r.actiune = 'stergere' then
          select string_agg(format('%I', a.attname), ', ') into v_cols
          from pg_attribute a
          where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
            and r.vechi ? a.attname;
          execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_record(null::public.%I, $1)',
                         r.tabel, v_cols, v_cols, r.tabel) using r.vechi;
        else
          select string_agg(format('%I', a.attname), ', ') into v_cols
          from pg_attribute a
          where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
            and r.vechi ? a.attname;
          if v_cols is not null then
            execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %s',
                           r.tabel, v_cols, v_cols, r.tabel, v_where) using r.vechi;
            get diagnostics v_n = row_count;
            if v_n = 0 and not p_forteaza then
              raise exception 'CONFLICT: elementul „%” nu mai există (a fost șters ulterior).', coalesce(r.eticheta, r.tabel);
            end if;
          end if;
        end if;
        v_facute := v_facute + 1;
      exception
        when foreign_key_violation then
          v_urm := v_urm || r.id;
          v_ultima_eroare := sqlerrm;
        when unique_violation then
          raise exception 'Elementul „%” există deja (a fost refăcut sau readăugat între timp).', coalesce(r.eticheta, r.tabel);
      end;
    end loop;
    exit when cardinality(v_urm) = 0;
    if cardinality(v_urm) = cardinality(v_ramase) then
      raise exception 'Nu pot reface legăturile dintre elemente: %', v_ultima_eroare;
    end if;
    v_ramase := v_urm;
  end loop;

  select coalesce(g.nume_complet, 'admin') into v_actor from public.angajati g where g.user_id = auth.uid() limit 1;
  update public.jurnal_activitate set anulat_la = now(), anulat_de = coalesce(v_actor, 'admin') where tx = p_tx;
  perform set_config('jurnal.anulare', '', true);
  return format('Am anulat operațiunea (%s %s).', v_facute, case when v_facute = 1 then 'schimbare' else 'schimbări' end);
end;
$$;
revoke all on function public.jurnal_anuleaza(bigint, boolean) from public, anon;
grant execute on function public.jurnal_anuleaza(bigint, boolean) to authenticated;

select public.jurnal_activeaza();

-- Verificare (opțional): pe ce tabele e activ jurnalul
-- select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'zz_jurnal_trg' order by 1;
