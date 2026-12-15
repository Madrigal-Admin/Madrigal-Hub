-- =====================================================================================================
-- Reset test Invitații — PASUL 1 din 2: doar CITEȘTE. Nu modifică nimic.
-- Arată câte invitații și cereri ale angajaților ar dispărea la evenimentele alese mai jos.
-- Alege evenimentele schimbând modelele din lista `modele` (se potrivește începutul numelui, fără să conteze literele mari/mici).
-- =====================================================================================================
with modele(m) as (
  values ('Ziua Mondial%'), ('Vernisaj ASSMB%'), ('Recital Mita Biciclista%')
)
select e.nume, e.data,
  e.necesita_rsvp as in_rsvp,
  count(i.id) filter (where i.sursa = 'trimitere') as invitati_lista,
  count(i.id) filter (where i.sursa = 'trimitere' and i.trimis_la is not null) as trimise,
  count(i.id) filter (where i.sursa = 'solicitare') as aprobati_angajati,
  count(i.id) filter (where i.prezent) as prezenti,
  (select count(*) from public.cereri_invitati c where c.eveniment_id = e.id) as cereri_angajati,
  (p.inchis_la is not null) as inchis
from public.evenimente e
left join public.invitatii i on i.eveniment_id = e.id
left join public.invitatii_profil_eveniment p on p.eveniment_id = e.id
where exists (select 1 from modele where e.nume ilike modele.m)
group by e.id, p.inchis_la
order by e.data desc;
