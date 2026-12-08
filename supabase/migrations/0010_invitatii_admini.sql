-- 0010: invitații pentru conturile de Admin General și Reprezentant Zonal (înlocuiesc complet „Numește admin”)
-- Rulează o singură dată în Supabase > SQL Editor (după 0001–0009), DUPĂ ce ai făcut backup.
--
-- Ce face: Adminul General introduce numele și e-mailul persoanei, primește un cod de invitație
-- (îl vede o singură dată) și i-l dă persoanei. Persoana intră pe /cont/invitatie, scrie e-mailul,
-- codul și parola, iar contul se creează direct cu rolul și regiunile stabilite, fără aprobare.
-- Codul se păstrează în baza de date doar sub formă criptată (hash), nu poate fi citit de nimeni.

-- ============ 1. Tabelul invitațiilor ============
create table if not exists public.invitatii_admini (
  id uuid primary key default gen_random_uuid(),
  email text not null,                       -- mereu litere mici
  nume text not null,
  rol text not null check (rol in ('admin_general','reprezentant_zonal')),
  regiuni uuid[] not null default '{}',      -- doar pentru reprezentanți
  functie text,                              -- funcția în instituție (util mai târziu la adeverințe și diplome)
  cod_hash text not null,
  incercari int not null default 0,          -- coduri greșite; la 5 invitația se blochează până la un cod nou
  stare text not null default 'in_asteptare' check (stare in ('in_asteptare','folosita','anulata')),
  creat_de uuid references public.profile(id) on delete set null,
  creat_la timestamptz not null default now(),
  expira_la timestamptz not null default now() + interval '7 days',
  folosita_la timestamptz,
  profil_id uuid references public.profile(id) on delete set null
);
-- O singură invitație activă pe e-mail
create unique index if not exists invitatii_admini_activa on public.invitatii_admini (email) where stare = 'in_asteptare';

-- ============ 2. Funcții interne (nu se apelează din aplicație) ============
create or replace function public.hash_cod_invitatie(p_id uuid, p_cod text) returns text
language sql immutable set search_path = public as
$$ select encode(sha256(convert_to(p_id::text || ':' || upper(regexp_replace(coalesce(p_cod,''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex') $$;

-- Cod de 10 caractere (fără O, 0, I, 1, L), afișat ca XXXXX-XXXXX
create or replace function public.genereaza_cod_invitatie() returns text
language plpgsql volatile set search_path = public as
$$
declare
  alfabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- 31 de caractere
  hex text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  cod text := '';
  i int;
begin
  for i in 0..9 loop
    cod := cod || substr(alfabet, (get_byte(decode(substr(hex, i * 2 + 1, 2), 'hex'), 0) % 31) + 1, 1);
  end loop;
  return substr(cod, 1, 5) || '-' || substr(cod, 6, 5);
end;
$$;

-- ============ 3. Funcții pentru Adminul General ============
create or replace function public.invita_admin(
  p_nume text, p_email text, p_rol text, p_regiuni uuid[] default '{}', p_functie text default null
) returns text
language plpgsql security definer set search_path = public as
$$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nume text := trim(regexp_replace(coalesce(p_nume, ''), '\s+', ' ', 'g'));
  v_id uuid := gen_random_uuid();
  v_cod text;
  v_regiuni uuid[];
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate invita admini'; end if;
  if p_rol not in ('admin_general','reprezentant_zonal') then raise exception 'Tip de admin invalid'; end if;
  if v_nume = '' or position(' ' in v_nume) = 0 then raise exception 'Scrie numele și prenumele persoanei'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresa de e-mail nu este validă'; end if;
  if exists (select 1 from public.profile where lower(email) = v_email) then
    raise exception 'Există deja un cont cu această adresă. Folosește „Numește admin”.';
  end if;
  -- Invitațiile expirate de pe același e-mail se închid automat
  update public.invitatii_admini set stare = 'anulata'
    where email = v_email and stare = 'in_asteptare' and expira_la <= now();
  if exists (select 1 from public.invitatii_admini where email = v_email and stare = 'in_asteptare') then
    raise exception 'Există deja o invitație activă pentru această adresă. Poți genera un cod nou din listă.';
  end if;
  select coalesce(array_agg(r.id), '{}') into v_regiuni from public.regiuni r where r.id = any(coalesce(p_regiuni, '{}'));
  if p_rol = 'admin_general' then v_regiuni := '{}'; end if;
  v_cod := public.genereaza_cod_invitatie();
  insert into public.invitatii_admini (id, email, nume, rol, regiuni, functie, cod_hash, creat_de)
  values (v_id, v_email, left(v_nume, 200), p_rol, v_regiuni, nullif(left(trim(coalesce(p_functie, '')), 200), ''),
          public.hash_cod_invitatie(v_id, v_cod), auth.uid());
  return v_cod;
end;
$$;

create or replace function public.regenereaza_cod_invitatie(p_id uuid) returns text
language plpgsql security definer set search_path = public as
$$
declare v_cod text;
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate regenera codul'; end if;
  if not exists (select 1 from public.invitatii_admini where id = p_id and stare = 'in_asteptare') then
    raise exception 'Invitația nu mai este activă';
  end if;
  v_cod := public.genereaza_cod_invitatie();
  update public.invitatii_admini
    set cod_hash = public.hash_cod_invitatie(id, v_cod), incercari = 0, expira_la = now() + interval '7 days'
    where id = p_id;
  return v_cod;
end;
$$;

create or replace function public.anuleaza_invitatie(p_id uuid) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate anula invitații'; end if;
  update public.invitatii_admini set stare = 'anulata' where id = p_id and stare = 'in_asteptare';
  if not found then raise exception 'Invitația nu mai este activă'; end if;
end;
$$;

-- ============ 4. Verificarea înainte de crearea contului (apelabilă și fără cont) ============
-- Răspunde la fel (ok = false) pentru e-mail negăsit, cod greșit, invitație expirată sau blocată,
-- ca să nu se poată afla ce adrese sunt invitate. Codurile greșite se numără (maximum 5).
create or replace function public.verifica_invitatie(p_email text, p_cod text) returns jsonb
language plpgsql security definer set search_path = public as
$$
declare inv public.invitatii_admini%rowtype;
begin
  select * into inv from public.invitatii_admini
    where email = lower(trim(coalesce(p_email, ''))) and stare = 'in_asteptare' and expira_la > now() for update;
  if not found or inv.incercari >= 5 then return jsonb_build_object('ok', false); end if;
  if inv.cod_hash <> public.hash_cod_invitatie(inv.id, p_cod) then
    update public.invitatii_admini set incercari = incercari + 1 where id = inv.id;
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'nume', inv.nume, 'rol', inv.rol);
end;
$$;

-- ============ 5. Crearea profilului la înregistrare (înlocuiește funcția din 0006) ============
create or replace function public.profil_nou() returns trigger
language plpgsql security definer set search_path = public as
$$
declare
  inv public.invitatii_admini%rowtype;
  v_cod text := nullif(trim(coalesce(new.raw_user_meta_data->>'cod_invitatie', '')), '');
  v_nume text;
  v_acord timestamptz := case when new.raw_user_meta_data->>'acord_termeni' = 'true' then now() end;
  v_parti text[];
begin
  select * into inv from public.invitatii_admini
    where email = lower(trim(new.email)) and stare = 'in_asteptare' and expira_la > now() for update;

  if found then
    -- Adresa e rezervată unei invitații: se poate înregistra doar cu codul corect.
    -- (Altfel cineva care știe adresa ar putea să-și facă primul cont cu ea.)
    if v_cod is null then
      raise exception 'Această adresă are o invitație. Folosește pagina de invitație și codul primit.';
    end if;
    if inv.incercari >= 5 or inv.cod_hash <> public.hash_cod_invitatie(inv.id, v_cod) then
      raise exception 'Cod de invitație greșit sau invitație blocată.';
    end if;
    v_parti := regexp_split_to_array(inv.nume, '\s+');
    insert into public.profile (id, email, nume, prenume, rol, status, functie, acord_termeni_la)
    values (new.id, new.email, v_parti[array_length(v_parti, 1)],
            nullif(array_to_string(v_parti[1:array_length(v_parti, 1) - 1], ' '), ''),
            inv.rol, 'aprobat', inv.functie, v_acord);
    if inv.rol = 'reprezentant_zonal' then
      insert into public.reprezentanti_regiuni (profil_id, regiune_id)
        select new.id, r.id from public.regiuni r where r.id = any(inv.regiuni) on conflict do nothing;
    end if;
    update public.invitatii_admini set stare = 'folosita', folosita_la = now(), profil_id = new.id where id = inv.id;
    if inv.creat_de is not null then
      insert into public.notificari (destinatar, tip, text)
      values (inv.creat_de, 'invitatie_folosita', inv.nume || ' și-a creat contul de ' ||
              case inv.rol when 'admin_general' then 'Admin General' else 'Reprezentant Zonal' end || '.');
    end if;
    return new;
  end if;

  -- Fără invitație: dirijor, ca până acum. Codul trimis degeaba este ignorat.
  v_nume := left(trim(coalesce(new.raw_user_meta_data->>'nume', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), 200);
  insert into public.profile (id, email, nume, status, acord_termeni_la)
  values (new.id, new.email, v_nume, 'aprobat', v_acord);
  return new;
end;
$$;

-- ============ 6. Metoda veche dispare: adminii se creează DOAR prin invitație ============
-- „Numește admin după e-mail” (0005) nu se mai folosește nicăieri, deci se șterge.
drop function if exists public.numeste_admin(text, text);

-- Schimbarea tipului unui admin DEJA existent (Admin General <-> Reprezentant Zonal). Nu promovează dirijori.
create or replace function public.schimba_tip_admin(p_profil uuid, p_rol text) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate schimba tipul unui admin'; end if;
  if p_rol not in ('admin_general','reprezentant_zonal') then raise exception 'Tip de admin invalid'; end if;
  if p_profil = auth.uid() then raise exception 'Nu îți poți schimba singur tipul de admin'; end if;
  update public.profile set rol = p_rol
    where id = p_profil and status = 'aprobat' and rol in ('admin_general','reprezentant_zonal');
  if not found then raise exception 'Persoana nu este un admin activ'; end if;
  if p_rol = 'admin_general' then
    delete from public.reprezentanti_regiuni where profil_id = p_profil;  -- Admin General vede tot, nu are regiuni
  end if;
end;
$$;

-- Nu se poate rămâne fără Admin General: retragerea refuză dacă ar dispărea ultimul.
create or replace function public.retrage_admin(p_profil uuid) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate retrage drepturi'; end if;
  if p_profil = auth.uid() then raise exception 'Nu îți poți retrage singur drepturile'; end if;
  if (select rol from public.profile where id = p_profil) = 'admin_general'
     and not exists (select 1 from public.profile where rol = 'admin_general' and status = 'aprobat' and id <> p_profil) then
    raise exception 'Nu poți retrage ultimul Admin General';
  end if;
  update public.profile set rol = 'dirijor', status = 'inactiv'
    where id = p_profil and rol in ('admin_general','reprezentant_zonal');
  delete from public.reprezentanti_regiuni where profil_id = p_profil;
end;
$$;

-- Statusul adminilor nu se mai poate schimba pe calea conturilor obișnuite (ca să nu poată fi dezactivat un Admin General pe ocolite).
create or replace function public.seteaza_status(p_profil uuid, p_status text) returns void
language plpgsql security definer set search_path = public as
$$
declare v_judet int; v_rol text;
begin
  if p_status not in ('aprobat','respins','inactiv','in_asteptare') then raise exception 'Status invalid'; end if;
  select judet_id, rol into v_judet, v_rol from public.profile where id = p_profil;
  if not found then raise exception 'Utilizator inexistent'; end if;
  if v_rol in ('admin_general','reprezentant_zonal') then
    raise exception 'Adminii se gestionează din secțiunea Admini';
  end if;
  if not (public.este_admin() or (v_rol = 'dirijor' and public.gestioneaza_judet(v_judet))) then
    raise exception 'Nu ai dreptul să faci această modificare';
  end if;
  update public.profile set status = p_status where id = p_profil;
end;
$$;

-- ============ 7. Drepturi ============
alter table public.invitatii_admini enable row level security;
drop policy if exists "citire admin" on public.invitatii_admini;
create policy "citire admin" on public.invitatii_admini for select to authenticated using (public.este_admin());

revoke all on public.invitatii_admini from anon, authenticated;
-- Adminul General vede lista, dar NU coloanele cod_hash și incercari
grant select (id, email, nume, rol, regiuni, functie, stare, creat_de, creat_la, expira_la, folosita_la, profil_id, incercari)
  on public.invitatii_admini to authenticated;
grant all on public.invitatii_admini to service_role;

revoke all on function public.hash_cod_invitatie(uuid, text), public.genereaza_cod_invitatie() from public, anon, authenticated;
revoke all on function public.invita_admin(text, text, text, uuid[], text), public.regenereaza_cod_invitatie(uuid),
  public.anuleaza_invitatie(uuid), public.verifica_invitatie(text, text), public.schimba_tip_admin(uuid, text),
  public.retrage_admin(uuid), public.seteaza_status(uuid, text) from public, anon, authenticated;
grant execute on function public.invita_admin(text, text, text, uuid[], text), public.regenereaza_cod_invitatie(uuid),
  public.anuleaza_invitatie(uuid), public.schimba_tip_admin(uuid, text), public.retrage_admin(uuid), public.seteaza_status(uuid, text) to authenticated;
grant execute on function public.verifica_invitatie(text, text) to anon, authenticated;
