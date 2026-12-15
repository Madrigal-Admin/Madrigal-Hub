-- =====================================================================================================
-- Migrarea 35 (Invitații 8) — e-mail secundar la persoane + „Domnul/Doamna" pe pagina de răspuns
-- 1) Coloana nouă `persoane.email_secundar` (opțională). Invitația pleacă într-un singur mesaj către ambele adrese
--    și are un singur link: răspunsul se numără o singură dată.
-- 2) Regulă: adresa secundară nu poate fi identică cu cea principală a aceleiași persoane.
-- 3) `rsvp_get_info` întoarce și „titlu" (Domnul/Doamna), ca pagina de răspuns să poată completa {{salut}}.
-- Impact asupra datelor: NICIUN rând nu se modifică sau se șterge; coloana nouă rămâne goală până o completezi.
-- Se poate rula de mai multe ori. Rulează ÎNAINTE de a urca codul. Backup înainte (date reale din 27 oct 2026).
-- Revenire: alter table public.persoane drop constraint persoane_email_secundar_check;
--           alter table public.persoane drop column email_secundar;  (și rulezi din nou migrarea 4, secțiunea rsvp_get_info)
-- =====================================================================================================
alter table public.persoane add column if not exists email_secundar text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'persoane_email_secundar_check') then
    alter table public.persoane
      add constraint persoane_email_secundar_check
      check (email_secundar is null or lower(btrim(email_secundar)) <> lower(btrim(email)));
  end if;
end $$;

-- Pagina publică RSVP: o coloană nouă (titlu) la sfârșitul rezultatului, deci funcția se recreează
drop function if exists public.rsvp_get_info(uuid);
create function public.rsvp_get_info(p_token uuid)
returns table(nume_eveniment text, data date, locatie text, nume_invitat text, status_rsvp text,
              afis_url text, mesaj_intro text, anulat boolean, inchis boolean,
              prenume text, nume_familie text, institutie text, functie text, titlu text)
language sql stable security definer set search_path = public
as $$
  select
    e.nume, e.data, e.locatie,
    coalesce(p.prenume || ' ' || p.nume, i.nume_complet_invitat),
    i.status_rsvp, ipe.afis_url, ipe.mesaj_intro,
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

-- Verificare (opțional): ar trebui să apară coloana și regula
-- select column_name from information_schema.columns where table_name = 'persoane' and column_name = 'email_secundar';
-- select conname from pg_constraint where conname = 'persoane_email_secundar_check';
