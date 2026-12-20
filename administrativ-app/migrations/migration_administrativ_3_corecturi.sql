-- =====================================================================================================
-- Migrarea 39 (Administrativ 3): corecturile din sesiunea de feedback (17–19 dec 2026)
-- =====================================================================================================
-- CE FACE
--   1. Grupele: categoriile sunt fixe (Mărfuri / Consumabile / Obiecte de inventar), deci grupele preluate din
--      gestiunea veche care poartă chiar numele categoriei dispar:
--        „MARFURI" (în Mărfuri)            → devine grupa „Merch" (produsele rămân în ea)
--        „CONSUMABILE" (în Consumabile)    → se șterge; produsele rămân, fără grupă
--        „OBIECTE DE INVENTAR" (în Obiecte) → se șterge; produsele rămân, fără grupă
--      Celelalte grupe rămân neatinse. Pasul rulează o singură dată.
--   2. Funcții noi pentru produse: adm_articol_se_poate_sterge, adm_sterge_articol
--      (ștergere completă doar pentru produsele fără alte mișcări decât inventarul inițial și fără cereri).
--   3. Funcție nouă pentru registru: adm_reg_schimba_tip (mută un element în alt tip: câmpurile noului tip,
--      obligațiile tipului, ce se face cu obligațiile vechi; intervențiile și defecțiunile rămân).
--
-- IMPACT ASUPRA DATELOR
--   - Pasul 1 schimbă grupele (vezi mai sus). Niciun produs, document sau cantitate nu se schimbă.
--   - Funcțiile nu schimbă nimic la rulare; lucrează doar când le folosești din aplicație (doar adminul
--     Administrativ), iar ce șterg sau mută apare în jurnalul de activitate (produsele, elementele, obligațiile).
--   - Nicio tabelă nouă, nicio regulă de acces (RLS) schimbată. Nimic pentru anon.
--   - Se rulează ÎNAINTE de urcarea codului nou. Se poate rula de mai multe ori.
-- =====================================================================================================

begin;

-- 1. Grupele cu numele categoriei (o singură dată) -------------------------------------------------------
do $$
declare
  v_merch uuid;
  v_norm text := 'ăâîșşțţĂÂÎȘŞȚŢ';
  v_fara text := 'aaissttAAISSTT';
begin
  if exists (select 1 from public.adm_setari where cheie = 'corecturi_39_grupe') then
    raise notice 'Grupele au fost deja curățate; pasul se sare.';
    return;
  end if;

  -- Mărfuri: grupa „MARFURI" devine „Merch"
  select id into v_merch from public.adm_grupe where categorie = 'merch' and lower(nume) = 'merch';
  if v_merch is null then
    select id into v_merch from public.adm_grupe
    where categorie = 'merch' and upper(btrim(translate(nume, v_norm, v_fara))) in ('MARFURI', 'MARFA', 'MARFURI MERCH')
    order by created_at limit 1;
    if v_merch is not null then update public.adm_grupe set nume = 'Merch' where id = v_merch; end if;
  end if;
  if v_merch is not null then
    update public.adm_articole set grupa_id = v_merch
    where grupa_id in (select id from public.adm_grupe where categorie = 'merch' and id <> v_merch
                         and upper(btrim(translate(nume, v_norm, v_fara))) in ('MARFURI', 'MARFA', 'MARFURI MERCH'));
    delete from public.adm_grupe where categorie = 'merch' and id <> v_merch
      and upper(btrim(translate(nume, v_norm, v_fara))) in ('MARFURI', 'MARFA', 'MARFURI MERCH');
  else
    insert into public.adm_grupe (categorie, nume) values ('merch', 'Merch') on conflict (categorie, nume) do nothing;
  end if;

  -- Consumabile și Obiecte de inventar: grupa cu numele categoriei se șterge (produsele rămân, fără grupă)
  delete from public.adm_grupe where categorie = 'consumabile'
    and upper(btrim(translate(nume, v_norm, v_fara))) in ('CONSUMABILE', 'MATERIALE CONSUMABILE');
  delete from public.adm_grupe where categorie = 'obiecte'
    and upper(btrim(translate(nume, v_norm, v_fara))) in ('OBIECTE DE INVENTAR', 'OBIECTE INVENTAR', 'OBIECTE');

  insert into public.adm_setari (cheie, valoare) values ('corecturi_39_grupe', jsonb_build_object('la', now()));
end $$;

-- 2. Produse: se poate șterge complet? / ștergere completă ----------------------------------------------
-- Se poate șterge doar un produs care apare numai în inventarul inițial (preluare sau intrare inițială)
-- și în nicio cerere din magazie. Altfel se arhivează (cu stoc 0), ca documentele vechi să rămână întregi.
create or replace function public.adm_articol_se_poate_sterge(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.adm_e_admin()
    and exists (select 1 from public.adm_articole where id = p_id)
    and not exists (
      select 1 from public.adm_linii l join public.adm_documente d on d.id = l.document_id
      where l.articol_id = p_id and not (d.subtip = 'initial' and d.tip in ('inventar', 'intrare')))
    and not exists (select 1 from public.cereri_eliberare_linii c where c.articol_id = p_id);
$$;

create or replace function public.adm_sterge_articol(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_docs uuid[];
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să ștergi produse.'; end if;
  perform 1 from public.adm_articole where id = p_id for update;
  if not found then raise exception 'Produsul nu mai există.'; end if;
  if not public.adm_articol_se_poate_sterge(p_id) then
    raise exception 'Produsul are mișcări (vânzări, transferuri, ieșiri) sau cereri: nu se poate șterge, doar arhiva.';
  end if;
  select array_agg(distinct document_id) into v_docs from public.adm_linii where articol_id = p_id;
  delete from public.adm_linii where articol_id = p_id;
  -- documentele de inventar inițial rămase fără niciun rând (de ex. un produs de test adăugat singur) se șterg
  if v_docs is not null then
    delete from public.adm_documente d
    where d.id = any(v_docs) and d.subtip = 'initial'
      and not exists (select 1 from public.adm_linii l where l.document_id = d.id);
  end if;
  delete from public.adm_articole where id = p_id;
end $$;

revoke all on function public.adm_articol_se_poate_sterge(uuid) from public, anon;
revoke all on function public.adm_sterge_articol(uuid) from public, anon;
grant execute on function public.adm_articol_se_poate_sterge(uuid) to authenticated;
grant execute on function public.adm_sterge_articol(uuid) to authenticated;

-- 3. Registru: mută un element în alt tip -----------------------------------------------------------------
-- p_valori: câmpurile noului tip, ex. {"nr_inmatriculare": "B-00-XXX"} (se adaugă peste cele existente)
-- p_ultime: ultima dată pentru obligațiile noului tip, ex. {"<id obligație tip>": "2025-12-02"}
-- p_vechi:  ce se face cu obligațiile existente ale elementului, ex. {"<id obligație>": "<id obligație tip>"}
--           (preia data și intervențiile în obligația nouă), "sterge", sau lipsă = rămâne cum e.
-- Obligațiile noului tip pe care elementul le are deja (același nume) nu se dublează.
create or replace function public.adm_reg_schimba_tip(p_element uuid, p_tip uuid, p_valori jsonb default null,
  p_ultime jsonb default null, p_vechi jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_el record; o record; v_veche record; v_nou uuid; v_ce text; v_data date;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să modifici registrul.'; end if;
  select * into v_el from public.adm_reg_elemente where id = p_element for update;
  if v_el.id is null then raise exception 'Elementul nu mai există.'; end if;
  if not exists (select 1 from public.adm_reg_tipuri where id = p_tip) then raise exception 'Tipul ales nu mai există.'; end if;
  if p_valori is not null and jsonb_typeof(p_valori) <> 'object' then raise exception 'Datele elementului nu sunt valide.'; end if;

  update public.adm_reg_elemente
  set tip_id = p_tip, valori = valori || coalesce(p_valori, '{}'::jsonb)
  where id = p_element;

  -- obligațiile noului tip
  for o in select * from public.adm_reg_oblig_tip where tip_id = p_tip order by ordine loop
    continue when exists (select 1 from public.adm_reg_obligatii x where x.element_id = p_element and lower(x.nume) = lower(o.nume));
    v_data := nullif(coalesce(p_ultime, '{}'::jsonb) ->> o.id::text, '')::date;
    if v_data is null and p_vechi is not null then
      select x.data_ultima into v_data from public.adm_reg_obligatii x
      where x.element_id = p_element and p_vechi ->> x.id::text = o.id::text and x.data_ultima is not null
      order by x.data_ultima desc limit 1;
    end if;
    insert into public.adm_reg_obligatii (element_id, nume, per_fel, per_valoare, per_luni_alt, per_camp, alerta1, alerta2, ordine, data_ultima)
    values (p_element, o.nume, o.per_fel, o.per_valoare, o.per_luni_alt, o.per_camp, o.alerta1, o.alerta2, o.ordine, v_data)
    returning id into v_nou;
    -- obligațiile vechi alese să devină aceasta: intervențiile lor trec la obligația nouă, apoi se șterg
    if p_vechi is not null then
      for v_veche in select x.id from public.adm_reg_obligatii x
                     where x.element_id = p_element and x.id <> v_nou and p_vechi ->> x.id::text = o.id::text loop
        update public.adm_reg_interventii set obligatie_id = v_nou where obligatie_id = v_veche.id;
        delete from public.adm_reg_obligatii where id = v_veche.id;
      end loop;
    end if;
  end loop;

  -- obligațiile vechi marcate „sterge"
  if p_vechi is not null then
    for v_veche in select x.id from public.adm_reg_obligatii x where x.element_id = p_element loop
      v_ce := p_vechi ->> v_veche.id::text;
      if v_ce = 'sterge' then delete from public.adm_reg_obligatii where id = v_veche.id; end if;
    end loop;
  end if;
end $$;

revoke all on function public.adm_reg_schimba_tip(uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.adm_reg_schimba_tip(uuid, uuid, jsonb, jsonb, jsonb) to authenticated;

commit;

-- Verificare (opțional, după rulare):
--   select categorie, nume, (select count(*) from adm_articole a where a.grupa_id = g.id) as produse from adm_grupe g order by 1, 2;
