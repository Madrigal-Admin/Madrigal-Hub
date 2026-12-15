-- =====================================================================================================
-- Reset test Invitații — PASUL 2 din 2: ȘTERGE invitațiile și cererile angajaților de la evenimentele alese.
-- Rulează-l DOAR după ce ai văzut rezultatul din reset_1_previzualizare.sql și ai pus ACELEAȘI modele în lista de mai jos.
-- NU atinge: persoanele, categoriile, setările, limitele, conținutul e-mailului (subiect, mesaj, afiș) și calendarul.
-- Face: (1) copie de siguranță în două tabele backup_*; (2) șterge invitațiile și cererile; (3) redeschide evenimentele închise.
-- Se poate rula o singură dată pe fiecare set; a doua oară nu mai găsește nimic de șters.
-- Revenire: rândurile șterse se pot readuce din tabelele backup_invitatii_reset_15dec / backup_cereri_reset_15dec.
-- =====================================================================================================
create table if not exists public.backup_invitatii_reset_15dec as select * from public.invitatii where false;
create table if not exists public.backup_cereri_reset_15dec as select * from public.cereri_invitati where false;
alter table public.backup_invitatii_reset_15dec enable row level security;
alter table public.backup_cereri_reset_15dec enable row level security;
revoke all on public.backup_invitatii_reset_15dec, public.backup_cereri_reset_15dec from anon, authenticated;

do $$
declare
  ev uuid[];
  n_inv integer;
  n_cer integer;
begin
  select coalesce(array_agg(e.id), '{}') into ev
  from public.evenimente e
  where e.nume ilike any (array['Ziua Mondial%', 'Vernisaj ASSMB%', 'Recital Mita Biciclista%']);

  insert into public.backup_invitatii_reset_15dec select * from public.invitatii where eveniment_id = any (ev);
  insert into public.backup_cereri_reset_15dec select * from public.cereri_invitati where eveniment_id = any (ev);

  delete from public.invitatii where eveniment_id = any (ev);
  get diagnostics n_inv = row_count;
  delete from public.cereri_invitati where eveniment_id = any (ev);
  get diagnostics n_cer = row_count;

  update public.invitatii_profil_eveniment set inchis_la = null where eveniment_id = any (ev) and inchis_la is not null;

  raise notice 'Evenimente: %, invitații șterse: %, cereri șterse: %', coalesce(array_length(ev, 1), 0), n_inv, n_cer;
end $$;
