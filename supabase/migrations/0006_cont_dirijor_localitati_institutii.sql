-- 0006: cont de dirijor fără aprobare, „Datele proprii”, localități (SIRUTA) și instituții (rețeaua școlară)
-- Rulează o singură dată în Supabase > SQL Editor (după 0001–0005). Fă backup înainte (vezi README).
-- După rulare, listele se încarcă din fișierele CSV (README, secțiunea „Liste oficiale”).

-- ============ 0. Verificare: județele trebuie să fie în ordinea așteptată ============
-- Fișierele CSV folosesc id-urile județelor din migrarea 0004 (Alba = 1, Arad = 2 ... Vrancea = 42).
-- Dacă ordinea din baza de date diferă, migrarea se oprește aici, fără să schimbe nimic.
do $$
declare
  asteptat text[] := array['Alba','Arad','Argeș','Bacău','Bihor','Bistrița-Năsăud','Botoșani','Brașov','Brăila','București',
    'Buzău','Caraș-Severin','Călărași','Cluj','Constanța','Covasna','Dâmbovița','Dolj','Galați','Giurgiu','Gorj','Harghita',
    'Hunedoara','Ialomița','Iași','Ilfov','Maramureș','Mehedinți','Mureș','Neamț','Olt','Prahova','Satu Mare','Sălaj','Sibiu',
    'Suceava','Teleorman','Timiș','Tulcea','Vaslui','Vâlcea','Vrancea'];
  i int;
begin
  for i in 1..42 loop
    if not exists (select 1 from public.judete where id = i and nume = asteptat[i]) then
      raise exception 'Județul cu id % nu este "%". Oprește-te și cere ajutor înainte să continui.', i, asteptat[i];
    end if;
  end loop;
end $$;

-- ============ 1. Abrevierea oficială a județelor ============
alter table public.judete add column if not exists abreviere text unique;

update public.judete j set abreviere = v.abr
from (values
  ('Alba','AB'),('Arad','AR'),('Argeș','AG'),('Bacău','BC'),('Bihor','BH'),('Bistrița-Năsăud','BN'),('Botoșani','BT'),
  ('Brașov','BV'),('Brăila','BR'),('București','B'),('Buzău','BZ'),('Caraș-Severin','CS'),('Călărași','CL'),('Cluj','CJ'),
  ('Constanța','CT'),('Covasna','CV'),('Dâmbovița','DB'),('Dolj','DJ'),('Galați','GL'),('Giurgiu','GR'),('Gorj','GJ'),
  ('Harghita','HR'),('Hunedoara','HD'),('Ialomița','IL'),('Iași','IS'),('Ilfov','IF'),('Maramureș','MM'),('Mehedinți','MH'),
  ('Mureș','MS'),('Neamț','NT'),('Olt','OT'),('Prahova','PH'),('Satu Mare','SM'),('Sălaj','SJ'),('Sibiu','SB'),
  ('Suceava','SV'),('Teleorman','TR'),('Timiș','TM'),('Tulcea','TL'),('Vaslui','VS'),('Vâlcea','VL'),('Vrancea','VN')
) as v(nume, abr)
where j.nume = v.nume;

-- ============ 2. Liste de valori (funcții, studii, surse, tipuri de instituție) ============
-- Admin General le poate modifica (deocamdată din Supabase > Table Editor; ecran în aplicație mai târziu).
create table if not exists public.liste_valori (
  lista text not null,
  valoare text not null,
  ordine int not null default 0,
  activ boolean not null default true,
  primary key (lista, valoare)
);

insert into public.liste_valori (lista, valoare, ordine) values
  ('functie','Profesor de muzică',1),
  ('functie','Învățător / profesor pentru învățământul primar',2),
  ('functie','Educatoare',3),
  ('functie','Preot sau cantor',4),
  ('functie','Dirijor liber-profesionist',5),
  ('functie','Altă funcție',6),
  ('studii','Studii superioare de muzică',1),
  ('studii','Colegiu pedagogic',2),
  ('studii','Liceu de muzică sau de artă',3),
  ('studii','Școală populară de artă',4),
  ('studii','Studii muzicale private',5),
  ('studii','Fără studii muzicale de specialitate',6),
  ('sursa','Colegi',1),
  ('sursa','Inspectoratul școlar',2),
  ('sursa','Eveniment Cantus Mundi',3),
  ('sursa','Site-ul Madrigal',4),
  ('sursa','Rețele sociale',5),
  ('sursa','Căutare pe internet',6),
  ('sursa','Altă sursă',7),
  ('tip_institutie','Parohie',1),
  ('tip_institutie','Asociație sau fundație',2),
  ('tip_institutie','Casă de cultură',3),
  ('tip_institutie','Club sau palat al copiilor',4),
  ('tip_institutie','Școală sau grădiniță (negăsită în listă)',5),
  ('tip_institutie','Altă instituție',6)
on conflict do nothing;

-- ============ 3. Localități (SIRUTA) ============
create table if not exists public.localitati (
  siruta int primary key,                              -- cod SIRUTA oficial
  nume text not null,
  judet_id int not null references public.judete(id),
  nume_parinte text,                                    -- comuna / orașul / municipiul de care ține
  tip_parinte text,                                     -- 'comună' | 'oraș' | 'municipiu'
  mediu text not null check (mediu in ('urban','rural')),
  activ boolean not null default true                   -- false = dispărută din lista oficială; nu se șterge, ca să nu strice legăturile
);
create index if not exists localitati_judet_idx on public.localitati (judet_id);

-- ============ 4. Instituții (rețeaua școlară + cele adăugate de dirijori) ============
create table if not exists public.institutii (
  id uuid primary key default gen_random_uuid(),
  cod_siiir text unique,                                -- gol la instituțiile adăugate de dirijori
  denumire text not null,
  denumire_scurta text,
  tip text not null,
  statut text check (statut in ('PJ','AR')),            -- PJ = persoană juridică, AR = structură arondată
  cod_siiir_pj text,
  denumire_pj text,                                     -- doar la structuri arondate: instituția de care ține
  cod_fiscal text,
  judet_id int not null references public.judete(id),
  siruta int references public.localitati(siruta),      -- gol doar pentru instituții din afara țării
  localitate_text text,                                 -- localitatea scrisă liber, doar când siruta este gol
  telefon text,
  email text,
  an_retea text,
  activa boolean not null default true,
  validata boolean not null default true,               -- false = adăugată de un dirijor, de verificat de reprezentant
  creata_de uuid references public.profile(id) on delete set null,
  creat_la timestamptz not null default now(),
  constraint institutii_localitate check (siruta is not null or localitate_text is not null)
);
create index if not exists institutii_judet_idx on public.institutii (judet_id);
create index if not exists institutii_siruta_idx on public.institutii (siruta);

-- ============ 5. Profil: coloane noi, fără județ/telefon obligatorii la creare ============
alter table public.profile
  add column if not exists prenume text,
  add column if not exists functie text,
  add column if not exists studii text,
  add column if not exists sursa text,
  add column if not exists localitate_siruta int references public.localitati(siruta),
  add column if not exists institutie_id uuid references public.institutii(id) on delete set null,
  add column if not exists date_complete boolean not null default false,
  add column if not exists acord_termeni_la timestamptz,
  add column if not exists acord_date_la timestamptz,
  add column if not exists acord_date_versiune text;

-- Instituția se alege acum din listă; textul liber vechi nu mai are rost.
alter table public.profile drop column if exists institutie;

-- Conturile care nu sunt de dirijor (admini) nu trec prin formularul „Datele proprii”.
update public.profile set date_complete = true where rol <> 'dirijor';

-- ============ 6. Profil creat automat la înregistrare ============
-- Dirijorul intră imediat (fără aprobare). Rolul NU se ia din formular.
create or replace function public.profil_nou() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  insert into public.profile (id, email, nume, status, acord_termeni_la)
  values (
    new.id,
    new.email,
    left(trim(coalesce(new.raw_user_meta_data->>'nume', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), 200),
    'aprobat',
    case when new.raw_user_meta_data->>'acord_termeni' = 'true' then now() end
  );
  return new;
end;
$$;

-- ============ 7. Funcții apelate din aplicație ============
-- Salvează „Datele proprii”. Singurul mod prin care se scriu datele personale și se marchează contul ca fiind complet.
create or replace function public.salveaza_date_proprii(
  p_nume text, p_prenume text, p_telefon text,
  p_judet_id int default null, p_localitate_siruta int default null, p_localitate text default null,
  p_institutie_id uuid default null, p_institutie_denumire text default null, p_institutie_tip text default null,
  p_functie text default null, p_studii text default null, p_sursa text default null,
  p_acord_termeni boolean default false, p_acord_date boolean default false
) returns void
language plpgsql security definer set search_path = public as
$$
declare
  me public.profile%rowtype;
  v_nume text := nullif(trim(coalesce(p_nume, '')), '');
  v_prenume text := nullif(trim(coalesce(p_prenume, '')), '');
  v_telefon text := nullif(trim(coalesce(p_telefon, '')), '');
  v_loc_nume text;
  v_loc_text text := nullif(trim(coalesce(p_localitate, '')), '');
  v_inst uuid;
  v_inst_den text := nullif(trim(coalesce(p_institutie_denumire, '')), '');
begin
  select * into me from public.profile where id = auth.uid();
  if not found then raise exception 'Profilul nu există'; end if;

  if v_nume is null or v_prenume is null then raise exception 'Completează numele și prenumele'; end if;
  if length(v_nume) > 100 or length(v_prenume) > 100 then raise exception 'Numele este prea lung'; end if;
  if v_telefon is not null and v_telefon !~ '^[0-9 +().-]{7,20}$' then raise exception 'Numărul de telefon nu pare valid'; end if;

  -- Adminii: doar numele și telefonul (le văd dirijorii la „Reprezentantul tău zonal”).
  if me.rol <> 'dirijor' then
    update public.profile set nume = v_nume, prenume = v_prenume, telefon = v_telefon where id = me.id;
    return;
  end if;

  if v_telefon is null then raise exception 'Completează numărul de telefon'; end if;
  if me.acord_termeni_la is null and p_acord_termeni is not true then
    raise exception 'Trebuie să accepți Termenii de utilizare și Nota de informare';
  end if;
  if me.acord_date_la is null and p_acord_date is not true then
    raise exception 'Trebuie să fii de acord cu prelucrarea datelor tale personale';
  end if;

  -- Județ și localitate
  if p_judet_id is null or not exists (select 1 from public.judete where id = p_judet_id) then
    raise exception 'Alege județul';
  end if;
  if exists (select 1 from public.localitati where judet_id = p_judet_id) then
    select nume into v_loc_nume from public.localitati
      where siruta = p_localitate_siruta and judet_id = p_judet_id and activ;
    if v_loc_nume is null then raise exception 'Alege localitatea din listă'; end if;
  else
    -- județ fără listă de localități (de exemplu Internațional): localitatea se scrie liber
    if v_loc_text is null or length(v_loc_text) > 100 then raise exception 'Scrie localitatea (oraș, țară)'; end if;
    v_loc_nume := v_loc_text;
  end if;

  -- Instituție: din listă sau adăugată acum
  if p_institutie_id is not null then
    select id into v_inst from public.institutii
      where id = p_institutie_id and activa and (validata or creata_de = me.id);
    if v_inst is null then raise exception 'Instituția aleasă nu este disponibilă'; end if;
  elsif v_inst_den is not null then
    if length(v_inst_den) < 3 or length(v_inst_den) > 200 then raise exception 'Denumirea instituției trebuie să aibă între 3 și 200 de caractere'; end if;
    if not exists (select 1 from public.liste_valori where lista = 'tip_institutie' and valoare = p_institutie_tip and activ) then
      raise exception 'Alege tipul instituției';
    end if;
    select id into v_inst from public.institutii
      where judet_id = p_judet_id and lower(denumire) = lower(v_inst_den) and activa
        and (validata or creata_de = me.id)
      limit 1;
    if v_inst is null then
      if (select count(*) from public.institutii where creata_de = me.id) >= 10 then
        raise exception 'Ai adăugat deja prea multe instituții. Contactează reprezentantul zonal.';
      end if;
      insert into public.institutii (denumire, tip, judet_id, siruta, localitate_text, validata, creata_de)
      values (v_inst_den, p_institutie_tip, p_judet_id, p_localitate_siruta,
              case when p_localitate_siruta is null then v_loc_nume end, false, me.id)
      returning id into v_inst;
    end if;
  else
    raise exception 'Alege instituția sau adaug-o ca „Altă instituție”';
  end if;

  -- Funcție, studii, sursă: doar valori din liste
  if not exists (select 1 from public.liste_valori where lista = 'functie' and valoare = p_functie and activ) then
    raise exception 'Alege funcția';
  end if;
  if nullif(p_studii, '') is not null
     and not exists (select 1 from public.liste_valori where lista = 'studii' and valoare = p_studii and activ) then
    raise exception 'Studiile alese nu sunt în listă';
  end if;
  if nullif(p_sursa, '') is not null
     and not exists (select 1 from public.liste_valori where lista = 'sursa' and valoare = p_sursa and activ) then
    raise exception 'Sursa aleasă nu este în listă';
  end if;

  update public.profile set
    nume = v_nume,
    prenume = v_prenume,
    telefon = v_telefon,
    judet_id = p_judet_id,
    localitate_siruta = p_localitate_siruta,
    localitate = v_loc_nume,
    institutie_id = v_inst,
    functie = p_functie,
    studii = nullif(p_studii, ''),
    sursa = nullif(p_sursa, ''),
    date_complete = true,
    acord_termeni_la = coalesce(acord_termeni_la, case when p_acord_termeni then now() end),
    acord_date_la = coalesce(acord_date_la, now()),
    acord_date_versiune = coalesce(acord_date_versiune, 'provizoriu-1')
  where id = me.id;
end;
$$;

-- Reprezentanții zonali ai județului meu (nume, regiune, contact). Dirijorul nu poate citi direct profilele altora.
-- Întoarce un rând fără nume dacă regiunea nu are încă reprezentant; niciun rând dacă județul nu are regiune.
create or replace function public.reprezentanti_zonali_ai_mei()
returns table (judet text, regiune text, nume text, telefon text, email text)
language sql stable security definer set search_path = public as
$$
  select j.nume, r.nume,
         nullif(trim(concat_ws(' ', p.prenume, p.nume)), ''),
         p.telefon, p.email
  from public.profile me
  join public.judete j on j.id = me.judet_id
  join public.regiuni r on r.id = j.regiune_id
  left join public.reprezentanti_regiuni rr on rr.regiune_id = r.id
  left join public.profile p on p.id = rr.profil_id and p.rol = 'reprezentant_zonal' and p.status = 'aprobat'
  where me.id = auth.uid()
  order by 3
$$;

-- ============ 8. Securitate (RLS) și drepturi explicite ============
alter table public.liste_valori enable row level security;
alter table public.localitati enable row level security;
alter table public.institutii enable row level security;

drop policy if exists "citire" on public.liste_valori;
drop policy if exists "scriere admin" on public.liste_valori;
drop policy if exists "citire" on public.localitati;
drop policy if exists "citire" on public.institutii;

create policy "citire" on public.liste_valori for select to authenticated using (activ or public.este_admin());
create policy "scriere admin" on public.liste_valori for all to authenticated
  using (public.este_admin()) with check (public.este_admin());
create policy "citire" on public.localitati for select to authenticated using (true);
-- Instituțiile oficiale le vede oricine are cont; cele adăugate de dirijori doar autorul și adminii.
create policy "citire" on public.institutii for select to authenticated
  using (validata or creata_de = auth.uid() or public.rol_curent() in ('admin_general','reprezentant_zonal'));

-- Datele personale se scriu doar prin salveaza_date_proprii (nu mai există scriere directă pe profil).
drop policy if exists "actualizare proprie" on public.profile;
revoke update on public.profile from authenticated;

revoke all on public.liste_valori, public.localitati, public.institutii from anon, authenticated;
grant select on public.localitati, public.institutii to authenticated;
grant select, insert, update, delete on public.liste_valori to authenticated;
grant all on public.liste_valori, public.localitati, public.institutii to service_role;

revoke all on function public.salveaza_date_proprii(text, text, text, int, int, text, uuid, text, text, text, text, text, boolean, boolean),
  public.reprezentanti_zonali_ai_mei() from public, anon;
grant execute on function public.salveaza_date_proprii(text, text, text, int, int, text, uuid, text, text, text, text, text, boolean, boolean),
  public.reprezentanti_zonali_ai_mei() to authenticated;
