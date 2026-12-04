-- =========================================================================
-- Invitații — Migrare 5: „Domnul / Doamna" la persoane
-- Rulează o singură dată, în SQL Editor al proiectului Supabase unic.
-- Aditivă și idempotentă: adaugă o coloană nouă, goală; nu șterge și nu modifică date existente.
-- Persoanele existente rămân fără valoare (null) până sunt completate din aplicație.
-- Valori permise: 'domnul' sau 'doamna' (sau null = necompletat).
-- Folosită pentru formula de adresare din emailuri (ex. „Stimate domn" / „Stimată doamnă").
-- =========================================================================

alter table public.persoane add column if not exists titlu text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'persoane_titlu_check') then
    alter table public.persoane
      add constraint persoane_titlu_check check (titlu is null or titlu in ('domnul', 'doamna'));
  end if;
end $$;
