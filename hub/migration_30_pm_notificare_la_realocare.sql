-- =====================================================================================================
-- Migrarea 30 — notificare PM și la RE-alocare (scos din PM, apoi adăugat din nou)
-- Problemă: cheia notificării era 'pm:<eveniment>:<angajat>', identică la a doua alocare; indexul unic
--           notificari_cheie_unica + „on conflict do nothing" înghițeau a doua notificare.
-- Rezolvare: cheia include acum un identificator unic pe fiecare alocare. Nimic altceva nu se schimbă.
-- Impact asupra datelor: NICIUNUL (se înlocuiește doar o funcție). Rulează sigur de mai multe ori.
-- =====================================================================================================
create or replace function public.notif_eveniment_pm() returns trigger
language plpgsql security definer set search_path = public as $$
declare ev record;
begin
  begin
    select nume, data into ev from public.evenimente where id = new.eveniment_id;
    perform public.notifica(new.angajat_id, 'eveniment', 'Ești PM la un eveniment',
      public.notif_nume(public.current_angajat_id()) || ' te-a desemnat PM la „' || coalesce(ev.nume, 'eveniment') || '"' || coalesce(' (' || to_char(ev.data, 'DD.MM.YYYY') || ')', ''),
      '/?view=calendar', 'pm:' || new.eveniment_id || ':' || new.angajat_id || ':' || gen_random_uuid()::text);
  exception when others then
    raise warning 'notificari (pm): %', sqlerrm;
  end;
  return null;
end $$;

-- Verificare (opțional): ar trebui să întoarcă o linie cu „gen_random_uuid" în text
-- select position('gen_random_uuid' in pg_get_functiondef('public.notif_eveniment_pm()'::regprocedure)) > 0 as ok;
