-- Șterge un cont DE TEST de dirijor, ca să-l poți crea din nou de la zero.
-- Se rulează manual în Supabase → SQL Editor. NU face parte din migrări.
--
-- 1) Înlocuiește adresa de mai jos cu adresa contului de test (între ghilimele simple).
-- 2) Apasă Run.
-- Scriptul REFUZĂ să șteargă conturi de admin sau de reprezentant zonal.
-- Se șterg și corurile unde contul este dirijor principal (cu coriștii lor).
-- Instituțiile adăugate de acel cont rămân în listă (dar nu mai sunt legate de cineva).

do $$
declare
  adresa text := 'adresa-de-test@exemplu.ro';   -- <== schimbă aici
  id_cont uuid;
  rol_cont text;
begin
  select id, rol into id_cont, rol_cont from public.profile where lower(email) = lower(adresa);
  if id_cont is null then
    raise exception 'Nu există niciun cont cu adresa %.', adresa;
  end if;
  if rol_cont <> 'dirijor' then
    raise exception 'Contul % are rolul %. Se pot șterge doar conturi de dirijor.', adresa, rol_cont;
  end if;
  delete from public.coruri where id in (
    select cor_id from public.coruri_dirijori where profil_id = id_cont and principal);
  -- profile.id face referire la auth.users cu ștergere în cascadă: dispare și profilul.
  delete from auth.users where id = id_cont;
  raise notice 'Contul % a fost șters.', adresa;
end $$;
