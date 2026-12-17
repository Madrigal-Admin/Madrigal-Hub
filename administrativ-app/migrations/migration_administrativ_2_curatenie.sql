-- =====================================================================================================
-- Migrarea 38 (Administrativ 2): curățenie după trecerea pe gestiunea nouă
-- =====================================================================================================
-- SE RULEAZĂ MAI TÂRZIU, NU ACUM: abia după ce ai verificat în aplicație că produsele, cererile și registrul
-- au fost preluate corect de migrarea 37.
--
-- CE FACE
--   Șterge tabelele vechi, pe care aplicația nu le mai citește: stoc_obiecte, stoc_gestiuni,
--   registru_mentenanta, registru_mentenanta_categorii, registru_mentenanta_locatii,
--   și coloana cereri_eliberare_linii.obiect_id (legătura veche).
--
-- IMPACT ASUPRA DATELOR
--   Datele lor au fost copiate de migrarea 37 în tabelele noi și în copiile de siguranță backup_*_pre_adm,
--   care NU se șterg aici (se șterg la o curățenie ulterioară, când decizi).
-- =====================================================================================================

begin;

do $$ begin
  if not exists (select 1 from public.adm_setari where cheie = 'preluat_din_vechi') then
    raise exception 'Migrarea 37 nu a preluat încă datele vechi. Nu se șterge nimic.';
  end if;
  if to_regclass('public.backup_stoc_obiecte_pre_adm') is null or to_regclass('public.backup_registru_mentenanta_pre_adm') is null then
    raise exception 'Lipsesc copiile de siguranță backup_*_pre_adm. Nu se șterge nimic.';
  end if;
end $$;

alter table public.cereri_eliberare_linii drop column if exists obiect_id;
drop table if exists public.stoc_obiecte;
drop table if exists public.stoc_gestiuni;
drop table if exists public.registru_mentenanta;
drop table if exists public.registru_mentenanta_categorii;
drop table if exists public.registru_mentenanta_locatii;
alter table public.adm_articole drop column if exists vechi_obiect_id;
alter table public.adm_reg_elemente drop column if exists vechi_id;

commit;
