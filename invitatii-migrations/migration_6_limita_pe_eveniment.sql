-- =========================================================================
-- Invitații — Migrare 6: limita de invitații pe eveniment
-- Rulează o singură dată, în SQL Editor al proiectului Supabase unic (după migrarea 5, sau independent de ea).
-- Aditivă și idempotentă: adaugă o coloană goală și înlocuiește funcții; nu șterge și nu modifică date.
--
-- Regula nouă: limita de invitații a unui angajat la un eveniment este
--   - limita setată pe eveniment, dacă există (aceeași pentru toți angajații la acel eveniment);
--     dacă angajatul are și o excepție personală mai mare, rămâne cea mai mare dintre cele două;
--   - altfel, excepția personală a angajatului, dacă există;
--   - altfel, limita standard din Setări (implicit 2).
-- =========================================================================

alter table public.invitatii_profil_eveniment
  add column if not exists limita_per_angajat integer check (limita_per_angajat is null or limita_per_angajat >= 0);

create or replace function public._invitatii_limita(p_angajat uuid, p_eveniment uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case
    when ev.l is not null then greatest(ev.l, coalesce(ex.l, ev.l))
    else coalesce(ex.l, st.l, 2)
  end
  from (select (select limita_per_angajat from public.invitatii_profil_eveniment where eveniment_id = p_eveniment) as l) ev,
       (select (select limita from public.invitatii_limite_exceptii where angajat_id = p_angajat) as l) ex,
       (select (select limita_standard from public.invitatii_setari limit 1) as l) st;
$$;

revoke all on function public._invitatii_limita(uuid, uuid) from public, anon, authenticated;

-- Funcțiile care foloseau limita, acum cu evenimentul (restul corpului e neschimbat față de migrarea 4)
create or replace function public.solicitari_admin(p_eveniment_id uuid)
returns table (
  cerere_id uuid, solicitant text, conducere boolean, status text, data_cerere timestamptz,
  invitati jsonb, folosite integer, limita integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_invitatii_admin() then raise exception 'acces_interzis'; end if;
  return query
  select c.id, coalesce(a.nume_complet, c.solicitant_nume),
    exists (select 1 from public.invitatii_limite_exceptii x where x.angajat_id = c.angajat_id),
    c.status, c.data_cerere, c.invitati,
    case when c.angajat_id is null then 0 else public._invitatii_folosite(c.angajat_id, c.eveniment_id) end,
    case when c.angajat_id is null then 0 else public._invitatii_limita(c.angajat_id, c.eveniment_id) end
  from public.cereri_invitati c
  left join public.angajati a on a.id = c.angajat_id
  where c.eveniment_id = p_eveniment_id
  order by c.data_cerere desc;
end $$;

create or replace function public.solicitari_evenimente_disponibile()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ang uuid := public.current_angajat_id();
begin
  if v_ang is null then raise exception 'neautentificat'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'nume', e.nume, 'data', e.data, 'ora_inceput', e.ora_inceput,
      'ora_sfarsit', e.ora_sfarsit, 'locatie', e.locatie,
      'folosite', public._invitatii_folosite(v_ang, e.id),
      'limita', public._invitatii_limita(v_ang, e.id),
      'plafon_atins', coalesce(
        (l->>'plafon') is not null
        and ((l->>'confirmati')::int + (l->>'aprobati')::int + (l->>'in_asteptare')::int) >= (l->>'plafon')::int, false)
    ) order by e.data)
    from public.evenimente e
    join public.invitatii_profil_eveniment p on p.eveniment_id = e.id
    left join public.statusuri_eveniment s on s.cod = e.status
    cross join lateral (select public._invitatii_locuri(e.id) as l) loc
    where e.necesita_rsvp and p.solicitari_deschise and p.inchis_la is null
      and coalesce(s.comportament, '') <> 'anulat'
      and (e.data is null or e.data >= current_date)
  ), '[]'::jsonb);
end $$;

create or replace function public.solicitare_creeaza(p_eveniment_id uuid, p_invitati jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ang uuid := public.current_angajat_id();
  v_nume text;
  v_lista jsonb;
  v_n int;
  v_loc jsonb;
begin
  if v_ang is null then raise exception 'neautentificat'; end if;
  perform pg_advisory_xact_lock(hashtext(p_eveniment_id::text));

  select nume_complet into v_nume from public.angajati where id = v_ang;

  if not exists (
    select 1 from public.evenimente e
    join public.invitatii_profil_eveniment p on p.eveniment_id = e.id
    left join public.statusuri_eveniment s on s.cod = e.status
    where e.id = p_eveniment_id and e.necesita_rsvp and p.solicitari_deschise and p.inchis_la is null
      and coalesce(s.comportament, '') <> 'anulat' and (e.data is null or e.data >= current_date)
  ) then raise exception 'eveniment_indisponibil'; end if;

  if jsonb_typeof(coalesce(p_invitati, 'null'::jsonb)) <> 'array' then raise exception 'fara_invitati'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'nume', regexp_replace(trim(x->>'nume'), '\s+', ' ', 'g'),
           'email', lower(trim(x->>'email')))), '[]'::jsonb)
    into v_lista
    from jsonb_array_elements(p_invitati) as t(x)
   where trim(coalesce(x->>'nume', '')) <> '' or trim(coalesce(x->>'email', '')) <> '';

  v_n := jsonb_array_length(v_lista);
  if v_n = 0 then raise exception 'fara_invitati'; end if;
  if exists (
    select 1 from jsonb_array_elements(v_lista) as t(x)
    where (x->>'nume') = '' or length(x->>'nume') > 120
       or (x->>'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(x->>'email') > 200
  ) then raise exception 'date_invalide'; end if;

  if public._invitatii_folosite(v_ang, p_eveniment_id) + v_n > public._invitatii_limita(v_ang, p_eveniment_id) then
    raise exception 'limita_depasita';
  end if;

  v_loc := public._invitatii_locuri(p_eveniment_id);
  if (v_loc->>'plafon') is not null
     and (v_loc->>'confirmati')::int + (v_loc->>'aprobati')::int + (v_loc->>'in_asteptare')::int + v_n > (v_loc->>'plafon')::int then
    raise exception 'plafon_atins';
  end if;

  insert into public.cereri_invitati (eveniment_id, solicitant_nume, angajat_id, invitati)
  values (p_eveniment_id, coalesce(v_nume, 'Angajat'), v_ang, v_lista);
end $$;

-- Vechea variantă, fără eveniment, nu mai e folosită nicăieri
drop function if exists public._invitatii_limita(uuid);
