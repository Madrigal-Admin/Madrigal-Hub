-- =====================================================================================================
-- HR — Anularea cererilor de concediu aprobate
-- Adaugă statusul „cancelled" (Anulată) pentru cererile de concediu, plus data și motivul anulării.
-- O cerere anulată rămâne în istoric, dar toate calculele de sold, vechime și listele de concedii
-- aprobate citesc doar cererile cu status „approved", deci zilele revin automat în sold.
-- Impact asupra datelor: NICIUN rând nu se modifică. Se schimbă doar regula de status (se adaugă o valoare
-- permisă) și se adaugă două coloane goale. Se poate rula de mai multe ori.
-- =====================================================================================================
alter table public.leave_requests
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text;

do $$
declare r record;
begin
  -- scoate regula veche de status (orice CHECK care se referă la coloana status), apoi o pune pe cea nouă
  for r in
    select conname from pg_constraint
    where conrelid = 'public.leave_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.leave_requests drop constraint %I', r.conname);
  end loop;
  alter table public.leave_requests
    add constraint leave_requests_status_check
    check (status in ('submitted', 'pending', 'approved', 'rejected', 'cancelled'));
end $$;

-- Verificare (opțional): ar trebui să apară leave_requests_status_check cu 'cancelled' în definiție
-- select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.leave_requests'::regclass and contype = 'c';
