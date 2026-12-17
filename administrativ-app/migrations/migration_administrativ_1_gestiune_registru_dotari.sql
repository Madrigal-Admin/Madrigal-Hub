-- =====================================================================================================
-- Migrarea 37 (Administrativ 1): gestiune pe documente, puncte de vânzare, registru configurabil, dotări
-- =====================================================================================================
-- CE FACE
--   1. Tabele noi (prefix adm_): produse cu variante, locuri, documente cu rânduri (stocul = suma documentelor),
--      puncte de vânzare (magazine la evenimente + site), registru configurabil (categorii, tipuri cu câmpuri,
--      obligații, intervenții, defecțiuni, conturi, firme), dotări angajați (primire / lichidare), fișiere atașate.
--   2. Preia datele existente:
--        stoc_gestiuni      → grupe (Merch / Consumabile / Obiecte de inventar, după nume)
--        stoc_obiecte       → produse + un document „Inventar inițial" cu cantitățile de azi
--                              (Merch → „De localizat", restul → „Magazie")
--        cereri_eliberare_linii → primesc legătura către produsele noi (cererile rămân neschimbate)
--        registru_mentenanta → elemente în registrul nou, cu obligația „Verificare" și datele de azi
--   3. Înlocuiește funcția veche aproba_cerere_eliberare (care scădea din stoc_obiecte) cu adm_aproba_cerere.
--   4. Alerte zilnice (clopoțel + push) pentru termenele din registru și dotările de pregătit, doar la Administrativ.
--
-- IMPACT ASUPRA DATELOR
--   - Nu șterge și nu modifică niciun rând existent. Tabelele vechi rămân pe loc (necitite de aplicație);
--     se șterg separat, cu migration_administrativ_2_curatenie.sql, după ce verifici că totul e corect.
--   - Face copii de siguranță: backup_stoc_obiecte_pre_adm, backup_stoc_gestiuni_pre_adm,
--     backup_cereri_eliberare_pre_adm, backup_cereri_eliberare_linii_pre_adm, backup_registru_mentenanta_pre_adm.
--   - Regulile de acces (RLS) de pe cereri_eliberare și cereri_eliberare_linii se rescriu (aceleași drepturi:
--     angajatul își vede și creează cererile, adminul Administrativ le vede și le procesează pe toate).
--   - Se rulează ÎNAINTE de urcarea codului nou. Se poate rula de mai multe ori (a doua oară nu mai preia datele).
-- =====================================================================================================

begin;

-- 0. Verificare: schema veche are coloanele pe care le preia migrarea ---------------------------------------
do $$
declare lipsa text := '';
  r record;
begin
  for r in select * from (values
    ('stoc_gestiuni', 'id'), ('stoc_gestiuni', 'name'),
    ('stoc_obiecte', 'id'), ('stoc_obiecte', 'gestiune_id'), ('stoc_obiecte', 'cod_inventar'),
    ('stoc_obiecte', 'denumire'), ('stoc_obiecte', 'cantitate'), ('stoc_obiecte', 'um'),
    ('cereri_eliberare', 'id'), ('cereri_eliberare', 'angajat_id'), ('cereri_eliberare', 'status'), ('cereri_eliberare', 'motiv'),
    ('cereri_eliberare_linii', 'id'), ('cereri_eliberare_linii', 'cerere_id'), ('cereri_eliberare_linii', 'obiect_id'),
    ('cereri_eliberare_linii', 'denumire_obiect'), ('cereri_eliberare_linii', 'cantitate'),
    ('registru_mentenanta', 'id'), ('registru_mentenanta', 'categorie_id'), ('registru_mentenanta', 'locatie_id'),
    ('registru_mentenanta', 'denumire'), ('registru_mentenanta', 'data_ultima_verificare'), ('registru_mentenanta', 'data_urmatoarea_verificare'),
    ('registru_mentenanta_categorii', 'name'), ('registru_mentenanta_locatii', 'name')
  ) as t(tabel, coloana) loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.tabel and column_name = r.coloana) then
      lipsa := lipsa || r.tabel || '.' || r.coloana || ' ';
    end if;
  end loop;
  if lipsa <> '' then
    raise exception 'Migrarea s-a oprit fără să schimbe nimic: lipsesc coloanele %. Trimite acest mesaj în chat.', lipsa;
  end if;
end $$;

-- 1. Copii de siguranță (o singură dată) --------------------------------------------------------------------
do $$ begin
  if to_regclass('public.backup_stoc_obiecte_pre_adm') is null then
    create table public.backup_stoc_obiecte_pre_adm as select * from public.stoc_obiecte;
    create table public.backup_stoc_gestiuni_pre_adm as select * from public.stoc_gestiuni;
    create table public.backup_cereri_eliberare_pre_adm as select * from public.cereri_eliberare;
    create table public.backup_cereri_eliberare_linii_pre_adm as select * from public.cereri_eliberare_linii;
    create table public.backup_registru_mentenanta_pre_adm as select * from public.registru_mentenanta;
    alter table public.backup_stoc_obiecte_pre_adm enable row level security;
    alter table public.backup_stoc_gestiuni_pre_adm enable row level security;
    alter table public.backup_cereri_eliberare_pre_adm enable row level security;
    alter table public.backup_cereri_eliberare_linii_pre_adm enable row level security;
    alter table public.backup_registru_mentenanta_pre_adm enable row level security;
  end if;
end $$;

-- 2. Cine are drepturi ---------------------------------------------------------------------------------------
create or replace function public.adm_e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_hub_admin() or exists (
    select 1 from public.acces_tooluri a
    where a.angajat_id = public.current_angajat_id() and a.tool = 'administrativ' and a.rol = 'full');
$$;
create or replace function public.adm_are_acces() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_hub_admin() or exists (
    select 1 from public.acces_tooluri a where a.angajat_id = public.current_angajat_id() and a.tool = 'administrativ');
$$;
revoke all on function public.adm_e_admin() from public, anon;
revoke all on function public.adm_are_acces() from public, anon;
grant execute on function public.adm_e_admin() to authenticated;
grant execute on function public.adm_are_acces() to authenticated;

-- 3. Setări generale (instituția, semnatarii documentelor) ---------------------------------------------------
create table if not exists public.adm_setari (
  cheie text primary key,
  valoare jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.adm_setari enable row level security;
drop policy if exists adm_setari_admin on public.adm_setari;
create policy adm_setari_admin on public.adm_setari for all using (public.adm_e_admin()) with check (public.adm_e_admin());
grant select, insert, update, delete on public.adm_setari to authenticated, service_role;
insert into public.adm_setari (cheie, valoare) values
  ('institutie', '{"nume": "Corul Național de Cameră „Madrigal – Marin Constantin”", "cui": "", "adresa": ""}'),
  ('semnatari', '{"gestionar": "", "aprobat_nume": "", "aprobat_functie": "Manager", "comisie": []}')
on conflict (cheie) do nothing;

-- 4. Gestiune: grupe, produse, variante, locuri -------------------------------------------------------------
create table if not exists public.adm_grupe (
  id uuid primary key default gen_random_uuid(),
  categorie text not null check (categorie in ('merch', 'consumabile', 'obiecte')),
  nume text not null,
  ordine int not null default 0,
  created_at timestamptz not null default now(),
  unique (categorie, nume)
);
alter table public.adm_grupe enable row level security;

create table if not exists public.adm_articole (
  id uuid primary key default gen_random_uuid(),
  categorie text not null check (categorie in ('merch', 'consumabile', 'obiecte')),
  grupa_id uuid references public.adm_grupe(id) on delete set null,
  denumire text not null check (length(btrim(denumire)) > 0),
  cod_inventar text,
  um text not null default 'BUC',
  pret numeric(12, 2) check (pret is null or pret >= 0),
  pret_decizie text,
  stoc_minim numeric(12, 2) check (stoc_minim is null or stoc_minim >= 0),
  note text,
  activ boolean not null default true,
  vechi_obiect_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.adm_articole enable row level security;
create index if not exists adm_articole_categorie_idx on public.adm_articole (categorie);

create table if not exists public.adm_variante (
  id uuid primary key default gen_random_uuid(),
  articol_id uuid not null references public.adm_articole(id) on delete cascade,
  nume text not null default '',
  ordine int not null default 0,
  activ boolean not null default true,
  unique (articol_id, nume)
);
alter table public.adm_variante enable row level security;

create table if not exists public.adm_locuri (
  id uuid primary key default gen_random_uuid(),
  nume text not null,
  tip text not null check (tip in ('depozit', 'magazin', 'persoana', 'spatiu', 'nelocalizat')),
  angajat_id uuid references public.angajati(id) on delete restrict,
  principal boolean not null default false,
  activ boolean not null default true,
  ordine int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.adm_locuri enable row level security;
create unique index if not exists adm_locuri_principal_uq on public.adm_locuri (principal) where principal;
create unique index if not exists adm_locuri_persoana_uq on public.adm_locuri (angajat_id) where tip = 'persoana';
create unique index if not exists adm_locuri_nelocalizat_uq on public.adm_locuri (tip) where tip = 'nelocalizat';

insert into public.adm_locuri (nume, tip, principal, ordine)
select 'Magazie', 'depozit', true, 0 where not exists (select 1 from public.adm_locuri where principal);
insert into public.adm_locuri (nume, tip, ordine)
select 'De localizat', 'nelocalizat', 99 where not exists (select 1 from public.adm_locuri where tip = 'nelocalizat');

-- 5. Puncte de vânzare -------------------------------------------------------------------------------------
create table if not exists public.adm_puncte (
  id uuid primary key default gen_random_uuid(),
  tip text not null check (tip in ('magazin', 'site')),
  nume text not null,
  eveniment_id uuid references public.evenimente(id) on delete set null,
  data date,
  oras text,
  responsabil_angajat_id uuid references public.angajati(id) on delete set null,
  loc_id uuid references public.adm_locuri(id) on delete restrict,
  stare text not null default 'deschis' check (stare in ('deschis', 'inchis')),
  incasat_numerar numeric(12, 2),
  incasat_card numeric(12, 2),
  observatii text,
  inchis_la timestamptz,
  inchis_de uuid references public.angajati(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.adm_puncte enable row level security;
create unique index if not exists adm_puncte_site_uq on public.adm_puncte (tip) where tip = 'site';
insert into public.adm_puncte (tip, nume) select 'site', 'Site' where not exists (select 1 from public.adm_puncte where tip = 'site');

-- 6. Documente și rânduri (fiecare rând = o mișcare: de unde → unde) ----------------------------------------
create table if not exists public.adm_documente (
  id uuid primary key default gen_random_uuid(),
  tip text not null check (tip in ('intrare', 'iesire', 'transfer', 'folosinta', 'retur', 'inventar', 'vanzare', 'inchidere')),
  subtip text,
  serie text not null,
  numar int not null,
  an int not null,
  cod text not null,
  data date not null default (now() at time zone 'Europe/Bucharest')::date,
  din_loc_id uuid references public.adm_locuri(id) on delete restrict,
  in_loc_id uuid references public.adm_locuri(id) on delete restrict,
  punct_id uuid references public.adm_puncte(id) on delete restrict,
  cerere_id uuid references public.cereri_eliberare(id) on delete set null,
  angajat_id uuid references public.angajati(id) on delete set null,
  furnizor text,
  factura text,
  referinta text,
  motiv text,
  incasat numeric(12, 2),
  creat_de uuid references public.angajati(id) on delete set null,
  created_at timestamptz not null default now(),
  anulat boolean not null default false,
  anulat_motiv text,
  anulat_la timestamptz,
  anulat_de uuid references public.angajati(id) on delete set null,
  unique (serie, an, numar)
);
alter table public.adm_documente enable row level security;
create index if not exists adm_documente_data_idx on public.adm_documente (data desc);
create index if not exists adm_documente_punct_idx on public.adm_documente (punct_id);

create table if not exists public.adm_linii (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.adm_documente(id) on delete cascade,
  articol_id uuid not null references public.adm_articole(id) on delete restrict,
  varianta_id uuid not null references public.adm_variante(id) on delete restrict,
  cantitate numeric(12, 2) not null check (cantitate > 0),
  din_loc_id uuid references public.adm_locuri(id) on delete restrict,
  in_loc_id uuid references public.adm_locuri(id) on delete restrict,
  fel text check (fel is null or fel in ('vandut', 'gratuit', 'retur')),
  pret numeric(12, 2),
  check (din_loc_id is not null or in_loc_id is not null),
  check (din_loc_id is distinct from in_loc_id)
);
alter table public.adm_linii enable row level security;
create index if not exists adm_linii_doc_idx on public.adm_linii (document_id);
create index if not exists adm_linii_var_idx on public.adm_linii (varianta_id);

-- Stocul: pentru fiecare variantă și loc, suma intrărilor minus ieșirile, din documentele neanulate.
create or replace view public.adm_stoc with (security_invoker = on) as
select l.varianta_id, l.articol_id, x.loc_id, sum(x.q) as cantitate
from public.adm_linii l
join public.adm_documente d on d.id = l.document_id and not d.anulat
cross join lateral (values (l.in_loc_id, l.cantitate), (l.din_loc_id, -l.cantitate)) as x(loc_id, q)
where x.loc_id is not null
group by l.varianta_id, l.articol_id, x.loc_id
having sum(x.q) <> 0;

-- 7. Fișiere atașate (scanuri semnate, buletine, facturi) ---------------------------------------------------
create table if not exists public.adm_fisiere (
  id uuid primary key default gen_random_uuid(),
  entitate text not null check (entitate in ('document', 'interventie', 'element')),
  entitate_id uuid not null,
  cale text not null unique,
  nume text not null,
  marime int,
  creat_de uuid references public.angajati(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.adm_fisiere enable row level security;
create index if not exists adm_fisiere_ent_idx on public.adm_fisiere (entitate, entitate_id);

-- 8. Registru configurabil ----------------------------------------------------------------------------------
create table if not exists public.adm_reg_categorii (
  id uuid primary key default gen_random_uuid(),
  nume text not null unique,
  ordine int not null default 0
);
alter table public.adm_reg_categorii enable row level security;

create table if not exists public.adm_reg_tipuri (
  id uuid primary key default gen_random_uuid(),
  categorie_id uuid not null references public.adm_reg_categorii(id) on delete restrict,
  nume text not null unique,
  fel text not null default 'echipament' check (fel in ('echipament', 'contract')),
  -- [{"cheie": "nr_inmatriculare", "eticheta": "Nr. de înmatriculare", "fel": "text|data|numar|suma|dadu|lista|persoana|firma", "obligatoriu": true, "optiuni": []}]
  campuri jsonb not null default '[]'::jsonb check (jsonb_typeof(campuri) = 'array'),
  are_conturi boolean not null default false,
  ordine int not null default 0
);
alter table public.adm_reg_tipuri enable row level security;

create table if not exists public.adm_reg_oblig_tip (
  id uuid primary key default gen_random_uuid(),
  tip_id uuid not null references public.adm_reg_tipuri(id) on delete cascade,
  nume text not null,
  per_fel text not null check (per_fel in ('zile', 'luni', 'ani', 'km', 'camp', 'manual', 'fara')),
  per_valoare int check (per_valoare is null or per_valoare > 0),
  per_luni_alt int check (per_luni_alt is null or per_luni_alt > 0),
  per_camp text,
  alerta1 int not null default 30,
  alerta2 int not null default 7,
  ordine int not null default 0
);
alter table public.adm_reg_oblig_tip enable row level security;

create table if not exists public.adm_reg_locatii (id uuid primary key default gen_random_uuid(), nume text not null unique);
alter table public.adm_reg_locatii enable row level security;
create table if not exists public.adm_reg_responsabili (id uuid primary key default gen_random_uuid(), nume text not null unique, ordine int not null default 0);
alter table public.adm_reg_responsabili enable row level security;
create table if not exists public.adm_reg_firme (
  id uuid primary key default gen_random_uuid(),
  nume text not null unique,
  contact text, telefon text, email text, note text
);
alter table public.adm_reg_firme enable row level security;

create table if not exists public.adm_reg_elemente (
  id uuid primary key default gen_random_uuid(),
  tip_id uuid not null references public.adm_reg_tipuri(id) on delete restrict,
  nume text not null check (length(btrim(nume)) > 0),
  locatie_id uuid references public.adm_reg_locatii(id) on delete set null,
  responsabil_id uuid references public.adm_reg_responsabili(id) on delete set null,
  firma_id uuid references public.adm_reg_firme(id) on delete set null,
  articol_id uuid references public.adm_articole(id) on delete set null,
  angajat_id uuid references public.angajati(id) on delete set null,
  valori jsonb not null default '{}'::jsonb check (jsonb_typeof(valori) = 'object'),
  km_actual int,
  km_actualizat date,
  note text,
  activ boolean not null default true,
  vechi_id uuid unique,
  created_at timestamptz not null default now()
);
alter table public.adm_reg_elemente enable row level security;

create table if not exists public.adm_reg_obligatii (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references public.adm_reg_elemente(id) on delete cascade,
  nume text not null,
  per_fel text not null check (per_fel in ('zile', 'luni', 'ani', 'km', 'camp', 'manual', 'fara')),
  per_valoare int check (per_valoare is null or per_valoare > 0),
  per_luni_alt int check (per_luni_alt is null or per_luni_alt > 0),
  per_camp text,
  alerta1 int not null default 30,
  alerta2 int not null default 7,
  data_ultima date,
  km_ultim int,
  data_urmatoare date,
  km_urmator int,
  activ boolean not null default true,
  ordine int not null default 0
);
alter table public.adm_reg_obligatii enable row level security;
create index if not exists adm_reg_obligatii_el_idx on public.adm_reg_obligatii (element_id);

create table if not exists public.adm_reg_defectiuni (
  id uuid primary key default gen_random_uuid(),
  element_id uuid references public.adm_reg_elemente(id) on delete set null,
  unde text,
  descriere text not null check (length(btrim(descriere)) > 0),
  raportat_de uuid default public.current_angajat_id() references public.angajati(id) on delete set null,
  raportat_la timestamptz not null default now(),
  stare text not null default 'nou' check (stare in ('nou', 'in_lucru', 'rezolvat')),
  interventie_id uuid,
  rezolvat_la timestamptz
);
alter table public.adm_reg_defectiuni enable row level security;

create table if not exists public.adm_reg_interventii (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references public.adm_reg_elemente(id) on delete cascade,
  obligatie_id uuid references public.adm_reg_obligatii(id) on delete set null,
  defectiune_id uuid references public.adm_reg_defectiuni(id) on delete set null,
  data date not null,
  descriere text,
  firma_id uuid references public.adm_reg_firme(id) on delete set null,
  cost numeric(12, 2) check (cost is null or cost >= 0),
  rezultat text not null default 'conform' check (rezultat in ('conform', 'observatii', 'neconform')),
  km int,
  creat_de uuid default public.current_angajat_id() references public.angajati(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.adm_reg_interventii enable row level security;
create index if not exists adm_reg_interventii_el_idx on public.adm_reg_interventii (element_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'adm_reg_defectiuni_interventie_fk') then
    alter table public.adm_reg_defectiuni add constraint adm_reg_defectiuni_interventie_fk
      foreign key (interventie_id) references public.adm_reg_interventii(id) on delete set null;
  end if;
end $$;

-- Conturi instituționale (e-mail, platforme): cine are cont la un serviciu din registru
create table if not exists public.adm_reg_conturi (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references public.adm_reg_elemente(id) on delete cascade,
  angajat_id uuid not null references public.angajati(id) on delete cascade,
  cont text,
  de_la date,
  inchis_la date,
  note text,
  created_at timestamptz not null default now()
);
alter table public.adm_reg_conturi enable row level security;
create index if not exists adm_reg_conturi_ang_idx on public.adm_reg_conturi (angajat_id);

-- 9. Dotări angajați -----------------------------------------------------------------------------------------
create table if not exists public.adm_dot_sabloane (
  id uuid primary key default gen_random_uuid(),
  nume text not null unique,
  fel text not null default 'primire' check (fel in ('primire', 'lichidare')),
  pasi jsonb not null default '[]'::jsonb check (jsonb_typeof(pasi) = 'array'),
  ordine int not null default 0
);
alter table public.adm_dot_sabloane enable row level security;

create table if not exists public.adm_dot_procese (
  id uuid primary key default gen_random_uuid(),
  angajat_id uuid not null references public.angajati(id) on delete cascade,
  fel text not null check (fel in ('primire', 'lichidare')),
  data_tinta date,
  stare text not null default 'deschis' check (stare in ('deschis', 'finalizat', 'anulat')),
  note text,
  creat_de uuid references public.angajati(id) on delete set null,
  created_at timestamptz not null default now(),
  finalizat_la timestamptz
);
alter table public.adm_dot_procese enable row level security;
create unique index if not exists adm_dot_procese_deschis_uq on public.adm_dot_procese (angajat_id, fel) where stare = 'deschis';

create table if not exists public.adm_dot_pasi (
  id uuid primary key default gen_random_uuid(),
  proces_id uuid not null references public.adm_dot_procese(id) on delete cascade,
  text text not null,
  fel text not null default 'altul' check (fel in ('obiect', 'cont', 'altul')),
  varianta_id uuid references public.adm_variante(id) on delete set null,
  cantitate numeric(12, 2),
  cont_id uuid references public.adm_reg_conturi(id) on delete set null,
  document_id uuid references public.adm_documente(id) on delete set null,
  facut boolean not null default false,
  facut_la timestamptz,
  facut_de uuid references public.angajati(id) on delete set null,
  ordine int not null default 0
);
alter table public.adm_dot_pasi enable row level security;

-- 10. Cererile existente: legătura către produsele noi ------------------------------------------------------
alter table public.cereri_eliberare_linii add column if not exists articol_id uuid references public.adm_articole(id) on delete set null;
alter table public.cereri_eliberare_linii add column if not exists varianta_id uuid references public.adm_variante(id) on delete set null;
alter table public.cereri_eliberare_linii alter column obiect_id drop not null;

-- 11. Politici de acces (RLS) -------------------------------------------------------------------------------
-- Configurări și date de gestiune: adminul Administrativ scrie; cine are acces la tool citește catalogul.
do $$
declare t text;
begin
  foreach t in array array['adm_grupe', 'adm_articole', 'adm_variante'] loop
    execute format('drop policy if exists %I on public.%I', t || '_citire', t);
    execute format('create policy %I on public.%I for select using (public.adm_are_acces())', t || '_citire', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.adm_e_admin()) with check (public.adm_e_admin())', t || '_admin', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
  foreach t in array array['adm_locuri', 'adm_puncte', 'adm_fisiere', 'adm_reg_categorii', 'adm_reg_tipuri', 'adm_reg_oblig_tip',
                           'adm_reg_locatii', 'adm_reg_responsabili', 'adm_reg_firme', 'adm_reg_elemente', 'adm_reg_obligatii',
                           'adm_reg_interventii', 'adm_reg_conturi', 'adm_dot_sabloane'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.adm_e_admin()) with check (public.adm_e_admin())', t || '_admin', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
  -- documentele, rândurile și dotările se scriu doar prin funcții (numerotare, verificarea stocului)
  foreach t in array array['adm_documente', 'adm_linii', 'adm_dot_procese', 'adm_dot_pasi'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for select using (public.adm_e_admin())', t || '_admin', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.adm_stoc to authenticated, service_role;

-- Defecțiuni: orice angajat cu acces raportează și își vede raportările; adminul vede și rezolvă tot.
drop policy if exists adm_reg_defectiuni_citire on public.adm_reg_defectiuni;
create policy adm_reg_defectiuni_citire on public.adm_reg_defectiuni for select
  using (public.adm_e_admin() or raportat_de = public.current_angajat_id());
drop policy if exists adm_reg_defectiuni_raportare on public.adm_reg_defectiuni;
create policy adm_reg_defectiuni_raportare on public.adm_reg_defectiuni for insert
  with check (public.adm_are_acces() and raportat_de = public.current_angajat_id() and stare = 'nou' and interventie_id is null);
drop policy if exists adm_reg_defectiuni_admin on public.adm_reg_defectiuni;
create policy adm_reg_defectiuni_admin on public.adm_reg_defectiuni for update using (public.adm_e_admin()) with check (public.adm_e_admin());
drop policy if exists adm_reg_defectiuni_sterge on public.adm_reg_defectiuni;
create policy adm_reg_defectiuni_sterge on public.adm_reg_defectiuni for delete using (public.adm_e_admin());
grant select, insert, update, delete on public.adm_reg_defectiuni to authenticated, service_role;

-- Cererile din magazie: se rescriu politicile (aceleași drepturi ca până acum, scrise explicit)
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('cereri_eliberare', 'cereri_eliberare_linii') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
alter table public.cereri_eliberare enable row level security;
alter table public.cereri_eliberare_linii enable row level security;
create policy cereri_eliberare_citire on public.cereri_eliberare for select
  using (public.adm_e_admin() or angajat_id = public.current_angajat_id());
create policy cereri_eliberare_creare on public.cereri_eliberare for insert
  with check (public.adm_are_acces() and angajat_id = public.current_angajat_id() and status = 'in_asteptare');
create policy cereri_eliberare_admin on public.cereri_eliberare for update using (public.adm_e_admin()) with check (public.adm_e_admin());
create policy cereri_eliberare_sterge on public.cereri_eliberare for delete using (public.adm_e_admin());
create policy cereri_eliberare_linii_citire on public.cereri_eliberare_linii for select
  using (exists (select 1 from public.cereri_eliberare c where c.id = cerere_id and (public.adm_e_admin() or c.angajat_id = public.current_angajat_id())));
create policy cereri_eliberare_linii_creare on public.cereri_eliberare_linii for insert
  with check (exists (select 1 from public.cereri_eliberare c where c.id = cerere_id and c.angajat_id = public.current_angajat_id() and c.status = 'in_asteptare'));
create policy cereri_eliberare_linii_admin on public.cereri_eliberare_linii for update using (public.adm_e_admin()) with check (public.adm_e_admin());
create policy cereri_eliberare_linii_sterge on public.cereri_eliberare_linii for delete using (public.adm_e_admin());
grant select, insert, update, delete on public.cereri_eliberare, public.cereri_eliberare_linii to authenticated, service_role;

-- 12. Funcții de gestiune ----------------------------------------------------------------------------------
create or replace function public.adm_azi() returns date language sql stable as $$
  select (now() at time zone 'Europe/Bucharest')::date;
$$;

create or replace function public.adm_loc_principal() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.adm_locuri where principal limit 1;
$$;

-- Locul „persoană" al unui angajat (obiectele lui în folosință); îl creează la nevoie.
create or replace function public.adm_loc_persoana(p_angajat uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from public.adm_locuri where tip = 'persoana' and angajat_id = p_angajat;
  if v is null then
    insert into public.adm_locuri (nume, tip, angajat_id)
    select nume_complet, 'persoana', id from public.angajati where id = p_angajat
    returning id into v;
    if v is null then raise exception 'Angajatul nu există.'; end if;
  end if;
  return v;
end $$;

create or replace function public.adm_stoc_la(p_varianta uuid, p_loc uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when l.in_loc_id = p_loc then l.cantitate else 0 end)
                - sum(case when l.din_loc_id = p_loc then l.cantitate else 0 end), 0)
  from public.adm_linii l join public.adm_documente d on d.id = l.document_id and not d.anulat
  where l.varianta_id = p_varianta and (l.in_loc_id = p_loc or l.din_loc_id = p_loc);
$$;

create or replace function public.adm_serie(p_tip text, p_subtip text) returns text language sql immutable as $$
  select case p_tip
    when 'intrare' then 'NIR'
    when 'iesire' then case when p_subtip in ('casare', 'pierdere') then 'PV' else 'BC' end
    when 'transfer' then 'BT'
    when 'folosinta' then 'PP'
    when 'retur' then 'BR'
    when 'inventar' then 'LI'
    when 'vanzare' then 'VS'
    when 'inchidere' then 'RM'
  end;
$$;

-- Verifică, după scriere, că niciun loc atins de document nu a rămas cu stoc negativ.
create or replace function public.adm_verifica_stoc(p_document uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select distinct l.varianta_id, x.loc_id
    from public.adm_linii l
    cross join lateral (values (l.din_loc_id), (l.in_loc_id)) as x(loc_id)
    where l.document_id = p_document and x.loc_id is not null
  loop
    if public.adm_stoc_la(r.varianta_id, r.loc_id) < 0 then
      raise exception 'Stoc insuficient: % la „%" (disponibil: %).',
        (select a.denumire || case when v.nume <> '' then ' · ' || v.nume else '' end
           from public.adm_variante v join public.adm_articole a on a.id = v.articol_id where v.id = r.varianta_id),
        (select nume from public.adm_locuri where id = r.loc_id),
        trim(to_char(public.adm_stoc_la(r.varianta_id, r.loc_id) + coalesce((
          select sum(l.cantitate) from public.adm_linii l where l.document_id = p_document and l.varianta_id = r.varianta_id and l.din_loc_id = r.loc_id), 0)
        - coalesce((select sum(l.cantitate) from public.adm_linii l where l.document_id = p_document and l.varianta_id = r.varianta_id and l.in_loc_id = r.loc_id), 0), 'FM999999990.##'));
    end if;
  end loop;
end $$;

-- Salvează un document cu rânduri, îi dă număr (pe serie și an) și verifică stocul.
-- p: {tip, subtip, data, din_loc_id, in_loc_id, angajat_id, punct_id, cerere_id, furnizor, factura, referinta, motiv, incasat,
--     linii: [{varianta_id, cantitate, pret, numarat}]}
create or replace function public.adm_salveaza_document(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tip text := p ->> 'tip';
  v_subtip text := nullif(p ->> 'subtip', '');
  v_data date := coalesce(nullif(p ->> 'data', '')::date, public.adm_azi());
  v_din uuid := nullif(p ->> 'din_loc_id', '')::uuid;
  v_in uuid := nullif(p ->> 'in_loc_id', '')::uuid;
  v_ang uuid := nullif(p ->> 'angajat_id', '')::uuid;
  v_punct uuid := nullif(p ->> 'punct_id', '')::uuid;
  v_motiv text := nullif(btrim(coalesce(p ->> 'motiv', '')), '');
  v_serie text; v_an int; v_numar int; v_id uuid; v_cod text;
  v_loc_tip text;
  r jsonb; v_var record; v_q numeric; v_dif numeric; v_n int := 0;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să creezi documente de gestiune.'; end if;
  if v_tip not in ('intrare', 'iesire', 'transfer', 'folosinta', 'retur', 'inventar', 'vanzare') then
    raise exception 'Tip de document necunoscut.';
  end if;
  if jsonb_typeof(p -> 'linii') is distinct from 'array' or jsonb_array_length(p -> 'linii') = 0 then
    raise exception 'Adaugă cel puțin un produs.';
  end if;

  if v_tip = 'intrare' then
    v_din := null; v_in := coalesce(v_in, public.adm_loc_principal());
    v_subtip := coalesce(v_subtip, 'achizitie');
    if v_subtip not in ('achizitie', 'donatie', 'productie', 'initial', 'gasit') then raise exception 'Felul intrării nu e valid.'; end if;
  elsif v_tip = 'iesire' then
    v_in := null; v_din := coalesce(v_din, public.adm_loc_principal());
    if v_subtip is null or v_subtip not in ('consum', 'protocol', 'casare', 'pierdere') then raise exception 'Alege felul ieșirii (consum, protocol, casare sau pierdere).'; end if;
    if v_motiv is null then raise exception 'Scrie motivul ieșirii.'; end if;
  elsif v_tip = 'transfer' then
    v_din := coalesce(v_din, public.adm_loc_principal());
    if v_in is null then raise exception 'Alege unde se mută produsele.'; end if;
  elsif v_tip = 'folosinta' then
    v_din := coalesce(v_din, public.adm_loc_principal());
    if v_ang is not null then v_in := public.adm_loc_persoana(v_ang); end if;
    if v_in is null then raise exception 'Alege angajatul sau locul care primește în folosință.'; end if;
    select tip into v_loc_tip from public.adm_locuri where id = v_in;
    if v_loc_tip not in ('persoana', 'spatiu') then raise exception 'În folosință se dă unui angajat sau unui spațiu.'; end if;
  elsif v_tip = 'retur' then
    if v_din is null then raise exception 'Alege de unde se întorc produsele.'; end if;
    v_in := coalesce(v_in, public.adm_loc_principal());
  elsif v_tip = 'inventar' then
    v_din := coalesce(v_in, v_din); v_in := v_din;
    if v_din is null then raise exception 'Alege locul inventariat.'; end if;
  elsif v_tip = 'vanzare' then
    v_in := null; v_din := coalesce(v_din, public.adm_loc_principal());
    v_punct := coalesce(v_punct, (select id from public.adm_puncte where tip = 'site'));
  end if;
  if v_din is not null and v_din = v_in and v_tip <> 'inventar' then raise exception 'Locul de plecare și cel de sosire nu pot fi același.'; end if;

  v_serie := public.adm_serie(v_tip, v_subtip);
  v_an := extract(year from v_data)::int;
  perform pg_advisory_xact_lock(hashtext('adm_doc:' || v_serie || ':' || v_an));
  select coalesce(max(numar), 0) + 1 into v_numar from public.adm_documente where serie = v_serie and an = v_an;
  v_cod := v_serie || ' ' || v_numar || '/' || v_an;

  insert into public.adm_documente (tip, subtip, serie, numar, an, cod, data, din_loc_id, in_loc_id, punct_id, cerere_id, angajat_id,
    furnizor, factura, referinta, motiv, incasat, creat_de)
  values (v_tip, v_subtip, v_serie, v_numar, v_an, v_cod, v_data,
    case when v_tip = 'inventar' then null else v_din end, case when v_tip = 'inventar' then v_in else v_in end,
    v_punct, nullif(p ->> 'cerere_id', '')::uuid, v_ang,
    nullif(btrim(coalesce(p ->> 'furnizor', '')), ''), nullif(btrim(coalesce(p ->> 'factura', '')), ''),
    nullif(btrim(coalesce(p ->> 'referinta', '')), ''), v_motiv, nullif(p ->> 'incasat', '')::numeric, public.current_angajat_id())
  returning id into v_id;

  for r in select * from jsonb_array_elements(p -> 'linii') loop
    select v.id, v.articol_id, a.pret, a.activ into v_var
      from public.adm_variante v join public.adm_articole a on a.id = v.articol_id
      where v.id = nullif(r ->> 'varianta_id', '')::uuid;
    if v_var.id is null then raise exception 'Un produs din listă nu mai există.'; end if;
    if v_tip = 'inventar' then
      v_q := nullif(r ->> 'numarat', '')::numeric;
      if v_q is null or v_q < 0 then raise exception 'Cantitatea numărată trebuie să fie 0 sau mai mare.'; end if;
      v_dif := v_q - public.adm_stoc_la(v_var.id, v_din);
      if v_dif > 0 then
        insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, in_loc_id) values (v_id, v_var.articol_id, v_var.id, v_dif, v_din);
        v_n := v_n + 1;
      elsif v_dif < 0 then
        insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, din_loc_id) values (v_id, v_var.articol_id, v_var.id, -v_dif, v_din);
        v_n := v_n + 1;
      end if;
    else
      v_q := nullif(r ->> 'cantitate', '')::numeric;
      if v_q is null or v_q <= 0 then continue; end if;
      insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, din_loc_id, in_loc_id, fel, pret)
      values (v_id, v_var.articol_id, v_var.id, v_q, v_din, v_in,
        case when v_tip = 'vanzare' then 'vandut' end,
        case when v_tip in ('vanzare', 'intrare') then coalesce(nullif(r ->> 'pret', '')::numeric, v_var.pret) else v_var.pret end);
      v_n := v_n + 1;
    end if;
  end loop;

  if v_n = 0 then
    if v_tip = 'inventar' then raise exception 'Cantitățile numărate sunt aceleași cu stocul: nu e nevoie de document.'; end if;
    raise exception 'Adaugă cel puțin un produs cu o cantitate mai mare decât 0.';
  end if;
  perform public.adm_verifica_stoc(v_id);
  return jsonb_build_object('id', v_id, 'cod', v_cod);
end $$;

-- Anulează un document (rămâne în listă, cu motiv). Anularea închiderii redeschide magazinul.
create or replace function public.adm_anuleaza_document(p_id uuid, p_motiv text) returns void
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să anulezi documente.'; end if;
  if nullif(btrim(coalesce(p_motiv, '')), '') is null then raise exception 'Scrie motivul anulării.'; end if;
  select * into d from public.adm_documente where id = p_id for update;
  if d.id is null then raise exception 'Documentul nu există.'; end if;
  if d.anulat then raise exception 'Documentul e deja anulat.'; end if;
  update public.adm_documente set anulat = true, anulat_motiv = btrim(p_motiv), anulat_la = now(), anulat_de = public.current_angajat_id() where id = p_id;
  perform public.adm_verifica_stoc(p_id);
  if d.tip = 'inchidere' and d.punct_id is not null then
    update public.adm_puncte set stare = 'deschis', inchis_la = null, inchis_de = null where id = d.punct_id;
  end if;
  if d.cerere_id is not null then
    update public.cereri_eliberare set status = 'in_asteptare', procesata_la = null
    where id = d.cerere_id and not exists (select 1 from public.adm_documente x where x.cerere_id = d.cerere_id and not x.anulat);
  end if;
end $$;

-- Magazin nou pentru un eveniment din calendar (cu locul lui de stoc).
create or replace function public.adm_magazin_creeaza(p_eveniment uuid, p_responsabil uuid, p_oras text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare ev record; v_loc uuid; v_id uuid; v_nume text;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să creezi magazine.'; end if;
  select id, nume, data, coalesce(localitate, locatie) as oras into ev from public.evenimente where id = p_eveniment;
  if ev.id is null then raise exception 'Alege un eveniment din calendar.'; end if;
  v_nume := 'Magazin · ' || ev.nume;
  insert into public.adm_locuri (nume, tip) values (v_nume, 'magazin') returning id into v_loc;
  insert into public.adm_puncte (tip, nume, eveniment_id, data, oras, responsabil_angajat_id, loc_id)
  values ('magazin', v_nume, ev.id, ev.data, coalesce(nullif(btrim(coalesce(p_oras, '')), ''), ev.oras), p_responsabil, v_loc)
  returning id into v_id;
  return v_id;
end $$;

-- Închiderea magazinului: ce s-a întors, ce s-a dat gratuit, restul e vândut. Compară cu încasările.
-- p: {linii: [{varianta_id, intors, gratuit}], numerar, card, observatii, motiv_gratuit}
create or replace function public.adm_inchide_magazin(p_punct uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m record; s record; r jsonb;
  v_intors numeric; v_gratuit numeric; v_vandut numeric; v_valoare numeric := 0; v_gratuite numeric := 0;
  v_numerar numeric := coalesce(nullif(p ->> 'numerar', '')::numeric, 0);
  v_card numeric := coalesce(nullif(p ->> 'card', '')::numeric, 0);
  v_obs text := nullif(btrim(coalesce(p ->> 'observatii', '')), '');
  v_motiv_gr text := nullif(btrim(coalesce(p ->> 'motiv_gratuit', '')), '');
  v_serie text := 'RM'; v_an int; v_numar int; v_id uuid; v_cod text; v_principal uuid := public.adm_loc_principal();
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să închizi magazine.'; end if;
  select * into m from public.adm_puncte where id = p_punct and tip = 'magazin' for update;
  if m.id is null then raise exception 'Magazinul nu există.'; end if;
  if m.stare <> 'deschis' then raise exception 'Magazinul e deja închis.'; end if;
  if not exists (select 1 from public.adm_stoc where loc_id = m.loc_id and cantitate > 0) then
    raise exception 'La acest magazin nu a plecat nimic încă.';
  end if;

  v_an := extract(year from public.adm_azi())::int;
  perform pg_advisory_xact_lock(hashtext('adm_doc:' || v_serie || ':' || v_an));
  select coalesce(max(numar), 0) + 1 into v_numar from public.adm_documente where serie = v_serie and an = v_an;
  v_cod := v_serie || ' ' || v_numar || '/' || v_an;
  insert into public.adm_documente (tip, serie, numar, an, cod, data, din_loc_id, in_loc_id, punct_id, motiv, incasat, creat_de)
  values ('inchidere', v_serie, v_numar, v_an, v_cod, public.adm_azi(), m.loc_id, v_principal, m.id, v_motiv_gr, v_numerar + v_card, public.current_angajat_id())
  returning id into v_id;

  for s in select st.varianta_id, st.articol_id, st.cantitate, a.pret from public.adm_stoc st join public.adm_articole a on a.id = st.articol_id
           where st.loc_id = m.loc_id and st.cantitate > 0 loop
    select x into r from jsonb_array_elements(coalesce(p -> 'linii', '[]'::jsonb)) x where x ->> 'varianta_id' = s.varianta_id::text limit 1;
    if r is null then raise exception 'Completează ce s-a întors pentru toate produsele de la magazin.'; end if;
    v_intors := coalesce(nullif(r ->> 'intors', '')::numeric, 0);
    v_gratuit := coalesce(nullif(r ->> 'gratuit', '')::numeric, 0);
    if v_intors < 0 or v_gratuit < 0 then raise exception 'Cantitățile nu pot fi negative.'; end if;
    v_vandut := s.cantitate - v_intors - v_gratuit;
    if v_vandut < 0 then raise exception 'La un produs, ce s-a întors și ce s-a dat gratuit depășesc ce a plecat.'; end if;
    if v_intors > 0 then
      insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, din_loc_id, in_loc_id, fel, pret)
      values (v_id, s.articol_id, s.varianta_id, v_intors, m.loc_id, v_principal, 'retur', s.pret);
    end if;
    if v_gratuit > 0 then
      insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, din_loc_id, fel, pret)
      values (v_id, s.articol_id, s.varianta_id, v_gratuit, m.loc_id, 'gratuit', s.pret);
      v_gratuite := v_gratuite + v_gratuit;
    end if;
    if v_vandut > 0 then
      insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, din_loc_id, fel, pret)
      values (v_id, s.articol_id, s.varianta_id, v_vandut, m.loc_id, 'vandut', s.pret);
      v_valoare := v_valoare + v_vandut * coalesce(s.pret, 0);
    end if;
  end loop;

  if v_gratuite > 0 and v_motiv_gr is null then raise exception 'Scrie motivul pentru ce s-a dat gratuit.'; end if;
  if abs(v_valoare - (v_numerar + v_card)) >= 0.01 and v_obs is null then
    raise exception 'Încasările (% lei) diferă de valoarea vândută (% lei). Scrie o observație despre diferență.',
      to_char(v_numerar + v_card, 'FM999999990.00'), to_char(v_valoare, 'FM999999990.00');
  end if;

  update public.adm_puncte set stare = 'inchis', incasat_numerar = v_numerar, incasat_card = v_card, observatii = v_obs,
    inchis_la = now(), inchis_de = public.current_angajat_id() where id = m.id;
  perform public.adm_verifica_stoc(v_id);
  return jsonb_build_object('id', v_id, 'cod', v_cod, 'valoare', round(v_valoare, 2));
end $$;

-- Aprobarea unei cereri din magazie: consumabilele și merch-ul ies pe bon de consum,
-- obiectele de inventar se dau în folosință angajatului. Stocul se verifică.
create or replace function public.adm_aproba_cerere(p_cerere uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; v_consum jsonb; v_obiecte jsonb; v_docs jsonb := '[]'::jsonb; v_rez jsonb;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să aprobi cereri.'; end if;
  select * into c from public.cereri_eliberare where id = p_cerere for update;
  if c.id is null then raise exception 'Cererea nu există.'; end if;
  if c.status <> 'in_asteptare' then raise exception 'Cererea a fost deja procesată.'; end if;
  if exists (select 1 from public.cereri_eliberare_linii where cerere_id = c.id and varianta_id is null) then
    raise exception 'Un produs din cerere nu mai e în catalog. Respinge cererea și roagă angajatul să facă una nouă.';
  end if;
  select jsonb_agg(jsonb_build_object('varianta_id', l.varianta_id, 'cantitate', l.cantitate)) filter (where a.categorie <> 'obiecte'),
         jsonb_agg(jsonb_build_object('varianta_id', l.varianta_id, 'cantitate', l.cantitate)) filter (where a.categorie = 'obiecte')
    into v_consum, v_obiecte
  from public.cereri_eliberare_linii l join public.adm_variante v on v.id = l.varianta_id join public.adm_articole a on a.id = v.articol_id
  where l.cerere_id = c.id;
  if v_consum is not null then
    v_rez := public.adm_salveaza_document(jsonb_build_object('tip', 'iesire', 'subtip', 'consum', 'cerere_id', c.id, 'angajat_id', c.angajat_id,
      'motiv', 'Cerere de eliberare: ' || coalesce(nullif(btrim(c.motiv), ''), '—'), 'linii', v_consum));
    v_docs := v_docs || jsonb_build_array(v_rez);
  end if;
  if v_obiecte is not null then
    v_rez := public.adm_salveaza_document(jsonb_build_object('tip', 'folosinta', 'cerere_id', c.id, 'angajat_id', c.angajat_id,
      'motiv', 'Cerere de eliberare: ' || coalesce(nullif(btrim(c.motiv), ''), '—'), 'linii', v_obiecte));
    v_docs := v_docs || jsonb_build_array(v_rez);
  end if;
  update public.cereri_eliberare set status = 'aprobata', procesata_la = now() where id = c.id;
  return v_docs;
end $$;

-- Catalogul pentru cereri (orice angajat cu acces): produsele active și cât e în magazie.
create or replace function public.adm_catalog_cereri()
returns table (articol_id uuid, varianta_id uuid, categorie text, denumire text, varianta text, um text, disponibil numeric)
language sql stable security definer set search_path = public as $$
  select a.id, v.id, a.categorie, a.denumire, v.nume, a.um, public.adm_stoc_la(v.id, public.adm_loc_principal())
  from public.adm_articole a join public.adm_variante v on v.articol_id = a.id and v.activ
  where a.activ and public.adm_are_acces()
  order by a.denumire, v.ordine, v.nume;
$$;

-- Spectatorii evenimentelor (din rapoartele post-eveniment aprobate), pentru statisticile magazinelor.
create or replace function public.adm_spectatori(p_evenimente uuid[])
returns table (eveniment_id uuid, spectatori numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.adm_e_admin() then return; end if;
  if to_regclass('public.rap_postev') is null then return; end if;
  return query execute
    'select r.eveniment_id, max(case when (r.valori ->> ''spectatori'') ~ ''^[0-9]+([.,][0-9]+)?$''
                                 then replace(r.valori ->> ''spectatori'', '','', ''.'')::numeric end)
     from public.rap_postev r where r.stare = ''aprobat'' and r.eveniment_id = any($1) group by r.eveniment_id'
    using p_evenimente;
end $$;

-- 13. Registru: calculul termenului următor ------------------------------------------------------------------
create or replace function public.adm_reg_calc_obligatie() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_camp text;
begin
  if new.per_fel = 'manual' then
    return new;
  elsif new.per_fel = 'fara' then
    new.data_urmatoare := null; new.km_urmator := null;
  elsif new.per_fel = 'camp' then
    select valori ->> new.per_camp into v_camp from public.adm_reg_elemente where id = new.element_id;
    new.data_urmatoare := case when v_camp ~ '^\d{4}-\d{2}-\d{2}$' then v_camp::date end;
    new.km_urmator := null;
  elsif new.per_fel = 'km' then
    new.km_urmator := case when new.km_ultim is not null and new.per_valoare is not null then new.km_ultim + new.per_valoare end;
    new.data_urmatoare := case when new.data_ultima is not null and new.per_luni_alt is not null
                               then (new.data_ultima + make_interval(months => new.per_luni_alt))::date end;
  else
    new.km_urmator := null;
    new.data_urmatoare := case when new.data_ultima is null or new.per_valoare is null then null
      when new.per_fel = 'zile' then new.data_ultima + new.per_valoare
      when new.per_fel = 'luni' then (new.data_ultima + make_interval(months => new.per_valoare))::date
      when new.per_fel = 'ani' then (new.data_ultima + make_interval(years => new.per_valoare))::date end;
  end if;
  return new;
end $$;
drop trigger if exists adm_reg_calc_obligatie_trg on public.adm_reg_obligatii;
create trigger adm_reg_calc_obligatie_trg before insert or update on public.adm_reg_obligatii
  for each row execute function public.adm_reg_calc_obligatie();

-- Element nou: primește obligațiile tipului său. Câmp de dată schimbat: termenele „la data din câmp" se recalculează.
create or replace function public.adm_reg_element_dupa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.adm_reg_obligatii (element_id, nume, per_fel, per_valoare, per_luni_alt, per_camp, alerta1, alerta2, ordine)
    select new.id, o.nume, o.per_fel, o.per_valoare, o.per_luni_alt, o.per_camp, o.alerta1, o.alerta2, o.ordine
    from public.adm_reg_oblig_tip o where o.tip_id = new.tip_id;
  elsif new.valori is distinct from old.valori then
    update public.adm_reg_obligatii set per_camp = per_camp where element_id = new.id and per_fel = 'camp';
  end if;
  return null;
end $$;
drop trigger if exists adm_reg_element_dupa_trg on public.adm_reg_elemente;
create trigger adm_reg_element_dupa_trg after insert or update on public.adm_reg_elemente
  for each row execute function public.adm_reg_element_dupa();

-- Intervenție înregistrată: actualizează ultima dată/km a obligației, kilometrajul și defecțiunea rezolvată.
create or replace function public.adm_reg_interventie_dupa() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_obl uuid;
begin
  for v_obl in select unnest(array[case when tg_op <> 'INSERT' then old.obligatie_id end, case when tg_op <> 'DELETE' then new.obligatie_id end]) loop
    continue when v_obl is null;
    update public.adm_reg_obligatii o set
      data_ultima = coalesce((select max(i.data) from public.adm_reg_interventii i where i.obligatie_id = o.id), case when o.per_fel = 'manual' then o.data_ultima end),
      km_ultim = (select max(i.km) from public.adm_reg_interventii i where i.obligatie_id = o.id)
    where o.id = v_obl and o.per_fel <> 'manual';
  end loop;
  if tg_op <> 'DELETE' then
    if new.km is not null then
      update public.adm_reg_elemente set km_actual = new.km, km_actualizat = new.data
      where id = new.element_id and (km_actual is null or km_actual <= new.km);
    end if;
    if new.defectiune_id is not null then
      update public.adm_reg_defectiuni set stare = 'rezolvat', interventie_id = new.id, rezolvat_la = coalesce(rezolvat_la, now())
      where id = new.defectiune_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists adm_reg_interventie_dupa_trg on public.adm_reg_interventii;
create trigger adm_reg_interventie_dupa_trg after insert or update or delete on public.adm_reg_interventii
  for each row execute function public.adm_reg_interventie_dupa();

-- Lista de elemente pentru „Raportează o defecțiune" (orice angajat cu acces).
create or replace function public.adm_elemente_pentru_defectiuni()
returns table (id uuid, nume text, categorie text)
language sql stable security definer set search_path = public as $$
  select e.id, e.nume, c.nume from public.adm_reg_elemente e
  join public.adm_reg_tipuri t on t.id = e.tip_id join public.adm_reg_categorii c on c.id = t.categorie_id
  where e.activ and t.fel = 'echipament' and public.adm_are_acces()
  order by c.ordine, c.nume, e.nume;
$$;

-- Defecțiune nouă: anunță adminii Administrativ.
create or replace function public.adm_reg_defectiune_noua() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; v_el text;
begin
  begin
    select nume into v_el from public.adm_reg_elemente where id = new.element_id;
    for a in select x.angajat_id from public.acces_tooluri x join public.angajati g on g.id = x.angajat_id and g.activ
             where x.tool = 'administrativ' and x.rol = 'full' loop
      perform public.notifica(a.angajat_id, 'info', 'Defecțiune raportată',
        public.notif_nume(new.raportat_de) || ': ' || coalesce(v_el || ' · ', '') || left(new.descriere, 140),
        '/administrativ/?view=registru', 'adm-def:' || new.id);
    end loop;
  exception when others then
    raise warning 'notificare defecțiune: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists adm_reg_defectiune_noua_trg on public.adm_reg_defectiuni;
create trigger adm_reg_defectiune_noua_trg after insert on public.adm_reg_defectiuni
  for each row execute function public.adm_reg_defectiune_noua();

-- 14. Dotări: primire și lichidare ---------------------------------------------------------------------------
-- Cine are nevoie de o primire sau o lichidare (din contractele din HR), fără a expune alte date HR.
create or replace function public.adm_dot_de_pregatit()
returns table (angajat_id uuid, nume text, fel text, data date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.adm_e_admin() then return; end if;
  if to_regclass('public.hr_contracte') is null then return; end if;
  return query execute $q$
    select a.id, a.nume_complet, 'lichidare'::text, c.data_final_contract
    from public.hr_contracte c join public.angajati a on a.id = c.angajat_id
    where c.este_principal and c.data_final_contract between public.adm_azi() - 30 and public.adm_azi() + 45
      and not exists (select 1 from public.adm_dot_procese p where p.angajat_id = a.id and p.fel = 'lichidare'
                      and p.stare <> 'anulat' and p.created_at >= (c.data_final_contract - 180))
    union all
    select a.id, a.nume_complet, 'primire'::text, c.data_inceput_contract
    from public.hr_contracte c join public.angajati a on a.id = c.angajat_id
    where c.este_principal and c.data_inceput_contract between public.adm_azi() - 30 and public.adm_azi() + 30
      and not exists (select 1 from public.adm_dot_procese p where p.angajat_id = a.id and p.fel = 'primire' and p.stare <> 'anulat')
    order by 4 $q$;
end $$;

create or replace function public.adm_dot_creeaza(p_angajat uuid, p_fel text, p_data date, p_sablon uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_loc uuid; s record; t text; n int := 0;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul să creezi primiri sau lichidări.'; end if;
  if p_fel not in ('primire', 'lichidare') then raise exception 'Alege primire sau lichidare.'; end if;
  if exists (select 1 from public.adm_dot_procese where angajat_id = p_angajat and fel = p_fel and stare = 'deschis') then
    raise exception 'Angajatul are deja o % deschisă.', p_fel;
  end if;
  insert into public.adm_dot_procese (angajat_id, fel, data_tinta, creat_de) values (p_angajat, p_fel, p_data, public.current_angajat_id())
  returning id into v_id;
  if p_fel = 'lichidare' then
    select id into v_loc from public.adm_locuri where tip = 'persoana' and angajat_id = p_angajat;
    if v_loc is not null then
      for s in select st.varianta_id, st.cantitate, a.denumire, v.nume as var, a.cod_inventar
               from public.adm_stoc st join public.adm_variante v on v.id = st.varianta_id join public.adm_articole a on a.id = st.articol_id
               where st.loc_id = v_loc and st.cantitate > 0 order by a.denumire loop
        n := n + 1;
        insert into public.adm_dot_pasi (proces_id, text, fel, varianta_id, cantitate, ordine)
        values (v_id, 'Returnează ' || s.denumire || case when s.var <> '' then ' · ' || s.var else '' end
                 || coalesce(' (' || s.cod_inventar || ')', '') || case when s.cantitate <> 1 then ' × ' || trim(to_char(s.cantitate, 'FM999999990.##')) else '' end,
                'obiect', s.varianta_id, s.cantitate, n);
      end loop;
    end if;
    for s in select c.id, e.nume, c.cont from public.adm_reg_conturi c join public.adm_reg_elemente e on e.id = c.element_id
             where c.angajat_id = p_angajat and c.inchis_la is null order by e.nume loop
      n := n + 1;
      insert into public.adm_dot_pasi (proces_id, text, fel, cont_id, ordine)
      values (v_id, 'Închide contul: ' || s.nume || coalesce(' · ' || nullif(s.cont, ''), ''), 'cont', s.id, n);
    end loop;
  end if;
  if p_sablon is not null then
    for t in select jsonb_array_elements_text(pasi) from public.adm_dot_sabloane where id = p_sablon loop
      n := n + 1;
      insert into public.adm_dot_pasi (proces_id, text, fel, ordine) values (v_id, t, 'altul', n);
    end loop;
  end if;
  return v_id;
end $$;

create or replace function public.adm_dot_adauga_pas(p_proces uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul.'; end if;
  if nullif(btrim(coalesce(p_text, '')), '') is null then raise exception 'Scrie pasul.'; end if;
  insert into public.adm_dot_pasi (proces_id, text, fel, ordine)
  select p_proces, btrim(p_text), 'altul', coalesce(max(ordine), 0) + 1 from public.adm_dot_pasi where proces_id = p_proces;
end $$;

-- Bifează un pas. Obiect → se face documentul de retur (BR) în magazie. Cont → contul se închide azi.
create or replace function public.adm_dot_bifeaza(p_pas uuid, p_facut boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s record; v_loc uuid; v_rez jsonb;
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul.'; end if;
  select x.*, p.angajat_id, p.stare as stare_proces into s
    from public.adm_dot_pasi x join public.adm_dot_procese p on p.id = x.proces_id where x.id = p_pas for update of x;
  if s.id is null then raise exception 'Pasul nu există.'; end if;
  if s.stare_proces <> 'deschis' then raise exception 'Procesul e închis.'; end if;
  if s.facut = p_facut then return; end if;
  if s.fel = 'obiect' then
    if not p_facut then
      raise exception 'Returnarea s-a făcut cu un document. Dacă a fost o greșeală, anulează documentul din Gestiune › Documente.';
    end if;
    select id into v_loc from public.adm_locuri where tip = 'persoana' and angajat_id = s.angajat_id;
    v_rez := public.adm_salveaza_document(jsonb_build_object('tip', 'retur', 'din_loc_id', v_loc, 'angajat_id', s.angajat_id,
      'motiv', 'Lichidare', 'linii', jsonb_build_array(jsonb_build_object('varianta_id', s.varianta_id, 'cantitate', s.cantitate))));
    update public.adm_dot_pasi set facut = true, facut_la = now(), facut_de = public.current_angajat_id(), document_id = (v_rez ->> 'id')::uuid where id = p_pas;
  else
    if s.fel = 'cont' and s.cont_id is not null then
      update public.adm_reg_conturi set inchis_la = case when p_facut then public.adm_azi() end where id = s.cont_id;
    end if;
    update public.adm_dot_pasi set facut = p_facut, facut_la = case when p_facut then now() end,
      facut_de = case when p_facut then public.current_angajat_id() end where id = p_pas;
  end if;
end $$;

create or replace function public.adm_dot_inchide(p_proces uuid, p_stare text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.adm_e_admin() then raise exception 'Nu ai dreptul.'; end if;
  if p_stare not in ('finalizat', 'anulat') then raise exception 'Stare necunoscută.'; end if;
  if p_stare = 'finalizat' and exists (select 1 from public.adm_dot_pasi where proces_id = p_proces and not facut) then
    raise exception 'Mai sunt pași nebifați.';
  end if;
  update public.adm_dot_procese set stare = p_stare, finalizat_la = now() where id = p_proces and stare = 'deschis';
end $$;

-- 15. Alerte zilnice pentru Administrativ ---------------------------------------------------------------------
create or replace function public.adm_alerte_zilnice() returns void
language plpgsql security definer set search_path = public as $$
declare azi date := public.adm_azi();
begin
  insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
  select a.angajat_id, 'reminder',
    case when x.zile < 0 then 'Termen depășit' else 'Termen în registru' end,
    x.element || ' · ' || x.obligatie || ': ' ||
      case when x.zile < 0 then 'depășit din ' || to_char(x.data_urmatoare, 'DD.MM.YYYY')
           when x.zile = 0 then 'azi' when x.zile = 1 then 'mâine'
           else 'în ' || x.zile || ' zile (' || to_char(x.data_urmatoare, 'DD.MM.YYYY') || ')' end,
    '/administrativ/?view=registru',
    'adm-obl:' || x.id || ':' || x.data_urmatoare || ':' || x.prag
  from (
    select o.id, o.nume as obligatie, e.nume as element, o.data_urmatoare, (o.data_urmatoare - azi) as zile,
      case when o.data_urmatoare < azi then 'depasit'
           when o.data_urmatoare - azi <= o.alerta2 then 'a2'
           when o.data_urmatoare - azi <= o.alerta1 then 'a1' end as prag
    from public.adm_reg_obligatii o join public.adm_reg_elemente e on e.id = o.element_id and e.activ
    where o.activ and o.data_urmatoare is not null
  ) x
  cross join (select t.angajat_id from public.acces_tooluri t join public.angajati g on g.id = t.angajat_id and g.activ
              where t.tool = 'administrativ' and t.rol = 'full') a
  where x.prag is not null
  on conflict (angajat_id, cheie) where cheie is not null do nothing;

  if to_regclass('public.hr_contracte') is not null then
    execute $q$
      insert into public.notificari (angajat_id, tip, titlu, mesaj, link, cheie)
      select a.angajat_id, 'reminder',
        case when d.fel = 'lichidare' then 'Lichidare de pregătit' else 'Primire de pregătit' end,
        d.nume || case when d.fel = 'lichidare' then ': contractul se încheie pe ' else ': începe pe ' end || to_char(d.data, 'DD.MM.YYYY'),
        '/administrativ/?view=dotari', 'adm-dot:' || d.angajat_id || ':' || d.fel || ':' || d.data
      from (
        select c.angajat_id, g.nume_complet as nume, 'lichidare' as fel, c.data_final_contract as data
        from public.hr_contracte c join public.angajati g on g.id = c.angajat_id
        where c.este_principal and c.data_final_contract between public.adm_azi() and public.adm_azi() + 30
        union all
        select c.angajat_id, g.nume_complet, 'primire', c.data_inceput_contract
        from public.hr_contracte c join public.angajati g on g.id = c.angajat_id
        where c.este_principal and c.data_inceput_contract between public.adm_azi() and public.adm_azi() + 14
      ) d
      cross join (select t.angajat_id from public.acces_tooluri t join public.angajati g on g.id = t.angajat_id and g.activ
                  where t.tool = 'administrativ' and t.rol = 'full') a
      where not exists (select 1 from public.adm_dot_procese p where p.angajat_id = d.angajat_id and p.fel = d.fel and p.stare <> 'anulat'
                        and p.created_at >= d.data - 180)
      on conflict (angajat_id, cheie) where cheie is not null do nothing $q$;
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'administrativ-alerte-zilnic';
    perform cron.schedule('administrativ-alerte-zilnic', '20 6 * * *', 'select public.adm_alerte_zilnice()');
  else
    raise notice 'pg_cron nu e pornită: alertele zilnice din Administrativ nu se vor trimite automat.';
  end if;
exception when others then
  raise notice 'Jobul zilnic nu a putut fi creat: %', sqlerrm;
end $$;

-- Drepturi pe funcții
do $$
declare f text;
begin
  foreach f in array array[
    'adm_azi()', 'adm_loc_principal()', 'adm_loc_persoana(uuid)', 'adm_stoc_la(uuid, uuid)', 'adm_serie(text, text)',
    'adm_verifica_stoc(uuid)', 'adm_salveaza_document(jsonb)', 'adm_anuleaza_document(uuid, text)',
    'adm_magazin_creeaza(uuid, uuid, text)', 'adm_inchide_magazin(uuid, jsonb)', 'adm_aproba_cerere(uuid)',
    'adm_catalog_cereri()', 'adm_spectatori(uuid[])', 'adm_reg_calc_obligatie()', 'adm_reg_element_dupa()',
    'adm_reg_interventie_dupa()', 'adm_elemente_pentru_defectiuni()', 'adm_reg_defectiune_noua()', 'adm_dot_de_pregatit()',
    'adm_dot_creeaza(uuid, text, date, uuid)', 'adm_dot_adauga_pas(uuid, text)', 'adm_dot_bifeaza(uuid, boolean)',
    'adm_dot_inchide(uuid, text)', 'adm_alerte_zilnice()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
  end loop;
  foreach f in array array[
    'adm_salveaza_document(jsonb)', 'adm_anuleaza_document(uuid, text)', 'adm_magazin_creeaza(uuid, uuid, text)',
    'adm_inchide_magazin(uuid, jsonb)', 'adm_aproba_cerere(uuid)', 'adm_catalog_cereri()', 'adm_spectatori(uuid[])',
    'adm_elemente_pentru_defectiuni()', 'adm_dot_de_pregatit()', 'adm_dot_creeaza(uuid, text, date, uuid)',
    'adm_dot_adauga_pas(uuid, text)', 'adm_dot_bifeaza(uuid, boolean)', 'adm_dot_inchide(uuid, text)', 'adm_azi()', 'adm_loc_principal()'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.adm_alerte_zilnice() from authenticated;
end $$;

-- Funcția veche de aprobare (scădea din stoc_obiecte) nu mai e folosită
drop function if exists public.aproba_cerere_eliberare(uuid);

-- 16. Spațiu pentru fișiere (bucket privat, doar adminii Administrativ) -------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('administrativ', 'administrativ', false, 10485760)
    on conflict (id) do nothing;
    execute 'drop policy if exists adm_fisiere_citire on storage.objects';
    execute $p$create policy adm_fisiere_citire on storage.objects for select to authenticated
      using (bucket_id = 'administrativ' and public.adm_e_admin())$p$;
    execute 'drop policy if exists adm_fisiere_incarcare on storage.objects';
    execute $p$create policy adm_fisiere_incarcare on storage.objects for insert to authenticated
      with check (bucket_id = 'administrativ' and public.adm_e_admin())$p$;
    execute 'drop policy if exists adm_fisiere_stergere on storage.objects';
    execute $p$create policy adm_fisiere_stergere on storage.objects for delete to authenticated
      using (bucket_id = 'administrativ' and public.adm_e_admin())$p$;
  end if;
end $$;

-- 17. Liste de pornire pentru registru și dotări (doar dacă nu există deja) ---------------------------------
insert into public.adm_reg_responsabili (nume, ordine) values ('Madrigal', 0), ('Proprietarul clădirii', 1) on conflict (nume) do nothing;
insert into public.adm_reg_categorii (nume, ordine) values
  ('Vehicule', 1), ('Clădire și incendiu', 2), ('Termic și gaz', 3), ('Electric', 4), ('Instrumente și scenă', 5), ('IT', 6), ('Contracte', 7)
on conflict (nume) do nothing;

insert into public.adm_reg_tipuri (categorie_id, nume, fel, campuri, are_conturi, ordine)
select c.id, t.nume, t.fel, t.campuri::jsonb, t.are_conturi, t.ordine
from (values
  ('Vehicule', 'Autoturism / dubiță', 'echipament', '[{"cheie":"nr_inmatriculare","eticheta":"Nr. de înmatriculare","fel":"text","obligatoriu":true},{"cheie":"an_fabricatie","eticheta":"An de fabricație","fel":"numar","obligatoriu":false},{"cheie":"serie_sasiu","eticheta":"Serie șasiu","fel":"text","obligatoriu":false}]', false, 1),
  ('Termic și gaz', 'Centrală termică', 'echipament', '[{"cheie":"model","eticheta":"Model","fel":"text","obligatoriu":false},{"cheie":"serie","eticheta":"Serie","fel":"text","obligatoriu":false}]', false, 1),
  ('Clădire și incendiu', 'Stingătoare', 'echipament', '[{"cheie":"bucati","eticheta":"Număr de bucăți","fel":"numar","obligatoriu":false},{"cheie":"tip_stingator","eticheta":"Tip","fel":"text","obligatoriu":false}]', false, 1),
  ('Electric', 'Instalație electrică (PRAM)', 'echipament', '[]', false, 1),
  ('Instrumente și scenă', 'Pian / instrument cu acordaj', 'echipament', '[{"cheie":"marca","eticheta":"Marcă și model","fel":"text","obligatoriu":false}]', false, 1),
  ('IT', 'Domeniu web', 'contract', '[{"cheie":"data_expirarii","eticheta":"Data expirării","fel":"data","obligatoriu":true},{"cheie":"registrar","eticheta":"Registrar (la cine e înregistrat)","fel":"firma","obligatoriu":false},{"cheie":"reinnoire_automata","eticheta":"Reînnoire automată","fel":"dadu","obligatoriu":false},{"cheie":"cost_an","eticheta":"Cost pe an","fel":"suma","obligatoriu":false},{"cheie":"cont_administrare","eticheta":"Contul de administrare (fără parolă)","fel":"text","obligatoriu":false}]', false, 1),
  ('IT', 'Abonament / licență', 'contract', '[{"cheie":"data_expirarii","eticheta":"Data reînnoirii","fel":"data","obligatoriu":true},{"cheie":"cost_an","eticheta":"Cost pe an","fel":"suma","obligatoriu":false},{"cheie":"furnizor","eticheta":"Furnizor","fel":"firma","obligatoriu":false},{"cheie":"reinnoire_automata","eticheta":"Reînnoire automată","fel":"dadu","obligatoriu":false}]', false, 2),
  ('IT', 'Serviciu cu conturi (e-mail, platforme)', 'contract', '[{"cheie":"adresa","eticheta":"Adresa / link","fel":"text","obligatoriu":false},{"cheie":"cost_an","eticheta":"Cost pe an","fel":"suma","obligatoriu":false}]', true, 3),
  ('IT', 'Echipament IT (laptop, imprimantă)', 'echipament', '[{"cheie":"serie","eticheta":"Serie","fel":"text","obligatoriu":false},{"cheie":"garantie_pana","eticheta":"Garanție până la","fel":"data","obligatoriu":false}]', false, 4)
) as t(categorie, nume, fel, campuri, are_conturi, ordine)
join public.adm_reg_categorii c on c.nume = t.categorie
on conflict (nume) do nothing;

insert into public.adm_reg_oblig_tip (tip_id, nume, per_fel, per_valoare, per_luni_alt, per_camp, alerta1, alerta2, ordine)
select t.id, o.nume, o.per_fel, o.per_valoare, o.per_luni_alt, o.per_camp, o.a1, o.a2, o.ordine
from (values
  ('Autoturism / dubiță', 'ITP', 'ani', 1, null, null, 30, 7, 1),
  ('Autoturism / dubiță', 'RCA', 'ani', 1, null, null, 30, 7, 2),
  ('Autoturism / dubiță', 'Rovinietă', 'luni', 12, null, null, 14, 3, 3),
  ('Autoturism / dubiță', 'Revizie service', 'km', 15000, 12, null, 30, 7, 4),
  ('Centrală termică', 'Verificare tehnică periodică (ISCIR)', 'ani', 2, null, null, 30, 7, 1),
  ('Centrală termică', 'Revizie anuală', 'ani', 1, null, null, 30, 7, 2),
  ('Stingătoare', 'Verificare anuală', 'ani', 1, null, null, 30, 7, 1),
  ('Instalație electrică (PRAM)', 'Buletin PRAM', 'ani', 1, null, null, 30, 7, 1),
  ('Pian / instrument cu acordaj', 'Acordaj', 'luni', 6, null, null, 21, 7, 1),
  ('Domeniu web', 'Reînnoire', 'camp', null, null, 'data_expirarii', 30, 7, 1),
  ('Abonament / licență', 'Reînnoire', 'camp', null, null, 'data_expirarii', 30, 7, 1),
  ('Echipament IT (laptop, imprimantă)', 'Sfârșitul garanției', 'camp', null, null, 'garantie_pana', 30, 7, 1)
) as o(tip, nume, per_fel, per_valoare, per_luni_alt, per_camp, a1, a2, ordine)
join public.adm_reg_tipuri t on t.nume = o.tip
where not exists (select 1 from public.adm_reg_oblig_tip x where x.tip_id = t.id and x.nume = o.nume);

insert into public.adm_dot_sabloane (nume, fel, pasi, ordine) values
  ('Primire standard', 'primire', '["Cont de e-mail instituțional", "Cont Madrigal Hub", "Laptop / echipament IT (Gestiune › Dat în folosință)", "Chei și card de acces", "Instructaj SSM și PSI"]', 1),
  ('Lichidare standard', 'lichidare', '["Chei și card de acces predate", "Fișierele de lucru predate colegului", "Fișa de lichidare semnată de departamente"]', 2)
on conflict (nume) do nothing;

-- 18. Preluarea datelor existente (doar la prima rulare) ----------------------------------------------------
do $$
declare
  v_principal uuid := public.adm_loc_principal();
  v_nelocalizat uuid := (select id from public.adm_locuri where tip = 'nelocalizat');
  v_doc uuid; v_n int := 0; r record; v_cat uuid; v_tip uuid; v_loc uuid; v_resp uuid := (select id from public.adm_reg_responsabili where nume = 'Madrigal');
begin
  if exists (select 1 from public.adm_setari where cheie = 'preluat_din_vechi') then
    raise notice 'Datele vechi au fost deja preluate; pasul se sare.';
    return;
  end if;

  -- grupe
  insert into public.adm_grupe (categorie, nume)
  select case when upper(g.name) like '%MARF%' then 'merch'
              when upper(g.name) like '%CONSUM%' then 'consumabile'
              else 'obiecte' end, g.name
  from public.stoc_gestiuni g
  on conflict (categorie, nume) do nothing;

  -- produse (o variantă implicită fiecare)
  insert into public.adm_articole (categorie, grupa_id, denumire, cod_inventar, um, vechi_obiect_id, created_at)
  select coalesce(gr.categorie, 'consumabile'), gr.id, o.denumire, nullif(btrim(o.cod_inventar), ''), coalesce(nullif(btrim(o.um), ''), 'BUC'), o.id, now()
  from public.stoc_obiecte o
  left join public.stoc_gestiuni g on g.id = o.gestiune_id
  left join public.adm_grupe gr on gr.nume = g.name
  on conflict (vechi_obiect_id) do nothing;
  insert into public.adm_variante (articol_id, nume) select id, '' from public.adm_articole
  where not exists (select 1 from public.adm_variante v where v.articol_id = adm_articole.id);

  -- „Inventar inițial": cantitățile de azi (Merch la „De localizat", restul în Magazie)
  if exists (select 1 from public.stoc_obiecte where cantitate > 0) then
    insert into public.adm_documente (tip, subtip, serie, numar, an, cod, data, in_loc_id, motiv, creat_de)
    values ('inventar', 'initial', 'LI', 1, extract(year from public.adm_azi())::int, 'LI 1/' || extract(year from public.adm_azi())::int,
            public.adm_azi(), v_principal, 'Preluare din catalogul vechi (cantitățile din evidența de până acum)', public.current_angajat_id())
    on conflict (serie, an, numar) do nothing
    returning id into v_doc;
    if v_doc is null then raise exception 'Există deja documentul LI 1 pe anul acesta; preluarea s-a oprit.'; end if;
    insert into public.adm_linii (document_id, articol_id, varianta_id, cantitate, in_loc_id)
    select v_doc, a.id, v.id, o.cantitate, case when a.categorie = 'merch' then v_nelocalizat else v_principal end
    from public.stoc_obiecte o join public.adm_articole a on a.vechi_obiect_id = o.id join public.adm_variante v on v.articol_id = a.id
    where o.cantitate > 0;
  end if;

  -- cererile existente: legătura către produsele noi
  update public.cereri_eliberare_linii l set articol_id = a.id, varianta_id = v.id
  from public.adm_articole a join public.adm_variante v on v.articol_id = a.id
  where a.vechi_obiect_id = l.obiect_id and l.articol_id is null;

  -- registrul vechi
  insert into public.adm_reg_locatii (nume) select name from public.registru_mentenanta_locatii on conflict (nume) do nothing;
  insert into public.adm_reg_categorii (nume, ordine) select name, 50 from public.registru_mentenanta_categorii on conflict (nume) do nothing;
  insert into public.adm_reg_categorii (nume, ordine) select 'Altele', 90
    where exists (select 1 from public.registru_mentenanta where categorie_id is null) on conflict (nume) do nothing;
  for r in select m.*, c.name as cat, l.name as loc from public.registru_mentenanta m
           left join public.registru_mentenanta_categorii c on c.id = m.categorie_id
           left join public.registru_mentenanta_locatii l on l.id = m.locatie_id loop
    select id into v_cat from public.adm_reg_categorii where nume = coalesce(r.cat, 'Altele');
    select id into v_tip from public.adm_reg_tipuri where nume = coalesce(r.cat, 'Altele') || ' (din registrul vechi)';
    if v_tip is null then
      insert into public.adm_reg_tipuri (categorie_id, nume, fel, ordine) values (v_cat, coalesce(r.cat, 'Altele') || ' (din registrul vechi)', 'echipament', 90)
      returning id into v_tip;
    end if;
    select id into v_loc from public.adm_reg_locatii where nume = r.loc;
    insert into public.adm_reg_elemente (tip_id, nume, locatie_id, responsabil_id, vechi_id) values (v_tip, r.denumire, v_loc, v_resp, r.id)
    returning id into v_doc;
    insert into public.adm_reg_obligatii (element_id, nume, per_fel, data_ultima, data_urmatoare, ordine)
    values (v_doc, 'Verificare', 'manual', r.data_ultima_verificare, r.data_urmatoarea_verificare, 1);
    v_n := v_n + 1;
  end loop;

  insert into public.adm_setari (cheie, valoare) values ('preluat_din_vechi', jsonb_build_object('la', now(), 'elemente_registru', v_n));
end $$;

-- 19. Jurnalul de activitate pentru tabelele noi -------------------------------------------------------------
-- Documentele de gestiune nu intră în jurnal: au deja autor, dată și anulare proprie, iar o „anulare din jurnal"
-- a unui singur rând ar strica stocul. Restul tabelelor noi intră în jurnal.
do $$ begin
  if to_regclass('public.jurnal_tabele_excluse') is not null then
    insert into public.jurnal_tabele_excluse (tabel, motiv) values
      ('adm_documente', 'gestiune: documentele au anulare proprie'),
      ('adm_linii', 'gestiune: rândurile documentelor')
    on conflict (tabel) do nothing;
  end if;
  if to_regprocedure('public.jurnal_activeaza()') is not null then perform public.jurnal_activeaza(); end if;
end $$;

commit;

-- Verificare (opțional, după rulare):
--   select categorie, count(*) from adm_articole group by 1;
--   select cod, (select count(*) from adm_linii l where l.document_id = d.id) as randuri from adm_documente d;
--   select count(*) from adm_reg_elemente;
