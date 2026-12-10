-- =====================================================================================================
-- Migrarea 31 — Invitații: mai multe persoane cu același e-mail + prenume opțional
-- 1) Scoate regula „e-mail unic" de pe tabelul `persoane` (mai multe persoane pot avea aceeași adresă
--    instituțională; fiecare primește propria invitație, cu propriul link RSVP).
-- 2) Pune în loc o regulă mai fină: aceeași persoană (e-mail + nume + prenume) nu poate apărea de două ori.
-- 3) Scoate eventualele reguli CHECK care cer prenume completat. Prenumele gol se salvează ca text gol ('').
-- Impact asupra datelor: NICIUN rând nu se modifică sau se șterge; se schimbă doar regulile tabelului.
-- Se poate rula de mai multe ori. Dacă există deja dubluri (aceeași persoană scrisă de două ori, doar cu
-- litere mari/mici diferite), migrarea se oprește fără să schimbe nimic și arată care sunt.
-- =====================================================================================================
do $$
declare
  r record;
  dubluri text;
begin
  -- 0) Verificare: noua regulă nu trebuie să fie încălcată de datele existente
  select string_agg(format('%s %s <%s> (×%s)', coalesce(prenume, ''), nume, email, n), '; ')
    into dubluri
  from (
    select min(prenume) as prenume, min(nume) as nume, min(email) as email, count(*) as n
    from public.persoane
    group by lower(btrim(email)), lower(btrim(nume)), lower(btrim(coalesce(prenume, '')))
    having count(*) > 1
  ) d;
  if dubluri is not null then
    raise exception 'Există persoane scrise de două ori (același e-mail + nume + prenume): %. Șterge dublurile din Invitații → Persoane și rulează din nou.', dubluri;
  end if;

  -- 1) Scoate orice regulă UNIQUE / index unic pe coloana `email` singură
  for r in
    select i.indexrelid::regclass::text as idx, c.conname
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    left join pg_constraint c on c.conindid = i.indexrelid and c.contype = 'u'
    where i.indrelid = 'public.persoane'::regclass
      and i.indisunique and not i.indisprimary
      and i.indnatts = 1 and a.attname = 'email'
  loop
    if r.conname is not null then
      execute format('alter table public.persoane drop constraint %I', r.conname);
    else
      execute format('drop index %s', r.idx);
    end if;
  end loop;

  -- 3) Scoate regulile CHECK care se referă la prenume
  for r in
    select conname from pg_constraint
    where conrelid = 'public.persoane'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%prenume%'
  loop
    execute format('alter table public.persoane drop constraint %I', r.conname);
  end loop;
end $$;

-- 2) Regula nouă: aceeași persoană (e-mail + nume + prenume, fără diferențe de litere) o singură dată
create unique index if not exists persoane_email_nume_prenume_uq
  on public.persoane (lower(btrim(email)), lower(btrim(nume)), lower(btrim(coalesce(prenume, ''))));

-- Verificare (opțional): ar trebui să apară persoane_email_nume_prenume_uq și NICIUN index unic doar pe email
-- select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'persoane';
