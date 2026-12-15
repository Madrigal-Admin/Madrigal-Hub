-- =====================================================================================================
-- Migrarea 36 (Invitații 9) — mesaj personalizat pentru o singură persoană, la un eveniment
-- 1) Două coloane noi, opționale, pe `invitatii` (o invitație = o persoană la un eveniment):
--    `subiect_personalizat` și `mesaj_personalizat`. Când sunt completate, persoana primește ACEL text în loc de șablonul
--    comun al evenimentului. Goale = persoana primește șablonul (comportamentul de până acum).
-- 2) Limite de lungime (subiect 300, mesaj 5000 de caractere), ca să nu intre texte uriașe.
-- 3) `rsvp_get_info` (pagina publică de răspuns) întoarce mesajul personalizat, dacă există, în locul șablonului comun.
-- Impact asupra datelor: NICIUN rând nu se modifică sau se șterge; coloanele noi rămân goale până folosești funcția.
-- Se poate rula de mai multe ori. Rulează ÎNAINTE de a urca codul. Backup înainte (date reale din 27 oct 2026).
-- Revenire: alter table public.invitatii drop constraint invitatii_subiect_personalizat_lungime;
--           alter table public.invitatii drop constraint invitatii_mesaj_personalizat_lungime;
--           alter table public.invitatii drop column subiect_personalizat, drop column mesaj_personalizat;
--           (și rulezi din nou migrarea 8, secțiunea rsvp_get_info)
-- =====================================================================================================
alter table public.invitatii add column if not exists subiect_personalizat text;
alter table public.invitatii add column if not exists mesaj_personalizat text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invitatii_subiect_personalizat_lungime') then
    alter table public.invitatii
      add constraint invitatii_subiect_personalizat_lungime
      check (subiect_personalizat is null or char_length(subiect_personalizat) <= 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'invitatii_mesaj_personalizat_lungime') then
    alter table public.invitatii
      add constraint invitatii_mesaj_personalizat_lungime
      check (mesaj_personalizat is null or char_length(mesaj_personalizat) <= 5000);
  end if;
end $$;

-- Pagina publică RSVP: aceeași formă de rezultat ca în migrarea 8; doar `mesaj_intro` ține cont de mesajul personalizat
create or replace function public.rsvp_get_info(p_token uuid)
returns table(nume_eveniment text, data date, locatie text, nume_invitat text, status_rsvp text,
              afis_url text, mesaj_intro text, anulat boolean, inchis boolean,
              prenume text, nume_familie text, institutie text, functie text, titlu text)
language sql stable security definer set search_path = public
as $$
  select
    e.nume, e.data, e.locatie,
    coalesce(p.prenume || ' ' || p.nume, i.nume_complet_invitat),
    i.status_rsvp, ipe.afis_url, coalesce(nullif(btrim(i.mesaj_personalizat), ''), ipe.mesaj_intro),
    coalesce(s.comportament = 'anulat', false),
    (ipe.inchis_la is not null),
    p.prenume, p.nume, p.institutie, p.functie, p.titlu
  from public.invitatii i
  join public.evenimente e on e.id = i.eveniment_id
  left join public.statusuri_eveniment s on s.cod = e.status
  left join public.persoane p on p.id = i.persoana_id
  left join public.invitatii_profil_eveniment ipe on ipe.eveniment_id = e.id
  where i.token = p_token and i.sursa = 'trimitere';
$$;
revoke all on function public.rsvp_get_info(uuid) from public;
grant execute on function public.rsvp_get_info(uuid) to anon, authenticated;

-- Verificare (opțional): ar trebui să apară cele două coloane
-- select column_name from information_schema.columns where table_name = 'invitatii' and column_name in ('subiect_personalizat', 'mesaj_personalizat');
