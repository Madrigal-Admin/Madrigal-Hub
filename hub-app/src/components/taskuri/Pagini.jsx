import { useState } from 'react'
import { useTaskuri } from './TaskuriContext'
import Evenimente from './Evenimente'
import TaskLista from './TaskLista'
import TaguriAdmin from './TaguriAdmin'
import GrupuriAdmin from './GrupuriAdmin'
import ChecklistAdmin from './ChecklistAdmin'
import StructuraTask from './StructuraTask'
import DashboardEchipa from './DashboardEchipa'
import DashboardEvenimente from './DashboardTaskuri'
import SelectorEvenimente from './SelectorEvenimente'
import { Gol } from './Mici'
import { Plus } from 'lucide-react'
import BandaKpi, { TaburiAcasa } from './BandaKpi'
import { esteIntarziat } from '../../lib/taskuri/ui'
import { raportLipsa, useRaportate } from '../../lib/taskuri/raportLipsa'

const Cadru = ({ titlu, descriere, actiune, children }) => (
  <main className="w-full flex-1 px-4 pb-10 pt-6 sm:px-8">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">{titlu}</h1>
        {descriere && <p className="mt-1 text-[13px] text-[#6B6E75]">{descriere}</p>}
      </div>
      {actiune}
    </div>
    {children}
  </main>
)

const Incarca = () => <p className="px-8 py-6 text-sm text-slate-500">Se încarcă…</p>

export function PaginaEvenimente({ onNavigate }) {
  const { ctx, acte, areRapoarte } = useTaskuri()
  const [tab, setTab] = useState('lista') // se deschide pe lista de evenimente, nu pe dashboard
  const [selectate, setSelectate] = useState(() => new Set()) // gol = toate
  const [kpi, setKpi] = useState(null) // filtru din banda de cifre: deschis | organizare | intarziate | raport
  const raportate = useRaportate(!!areRapoarte)
  if (!ctx) return <Incarca />

  // Doar evenimentele la care sunt PM (secțiune operativă), cele mai apropiate ca dată primele.
  const mele = [...ctx.evenimenteMele].sort((a, b) => (a.data || '').localeCompare(b.data || ''))
  const alese = mele.filter((e) => selectate.has(e.id))
  const filtrat = selectate.size > 0 && alese.length > 0
  // Banda de cifre (aceeași poziție și mărime ca la „Taskurile mele" și „Echipa mea"); fiecare cifră filtrează lista
  const taskuriMele = ctx.taskuri.filter((t) => t.tip !== 'solicitare' && mele.some((e) => e.id === t.eveniment_id))
  const cuIntarzieri = new Set(taskuriMele.filter(esteIntarziat).map((t) => t.eveniment_id))
  const faraRaport = mele.filter((e) => raportLipsa(e, ctx, raportate))
  const nrDeschise = mele.filter((e) => ctx.comportament(e.id) === 'deschis').length
  const nrOrganizare = mele.filter((e) => ctx.comportament(e.id) === 'organizare').length
  const nrIntarziate = taskuriMele.filter(esteIntarziat).length
  const dupaKpi = {
    deschis: (e) => ctx.comportament(e.id) === 'deschis',
    organizare: (e) => ctx.comportament(e.id) === 'organizare',
    intarziate: (e) => cuIntarzieri.has(e.id),
    raport: (e) => faraRaport.some((x) => x.id === e.id),
  }
  const casete = [
    { cod: 'deschis', eticheta: 'Deschise', n: nrDeschise, subtitlu: 'organizarea nu a început' },
    { cod: 'organizare', eticheta: 'În organizare', n: nrOrganizare, subtitlu: 'cu checklist pornit' },
    { cod: 'intarziate', eticheta: 'Taskuri întârziate', n: nrIntarziate, subtitlu: 'în evenimentele tale', culoare: nrIntarziate ? 'text-[#C4352B]' : '' },
    { cod: 'raport', eticheta: 'Rapoarte lipsă', n: faraRaport.length, subtitlu: 'de completat', culoare: faraRaport.length ? 'text-[#C4352B]' : '' },
  ]
  const dinSelectie = filtrat ? alese : mele
  const pentruLista = kpi ? dinSelectie.filter(dupaKpi[kpi]) : dinSelectie
  const pentruDashboard = filtrat ? alese : mele.filter((e) => ['deschis', 'organizare'].includes(ctx.comportament(e.id)))
  const idsDashboard = new Set(pentruDashboard.map((e) => e.id))
  const taskuriDashboard = ctx.taskuri.filter((t) => t.tip !== 'solicitare' && idsDashboard.has(t.eveniment_id))

  const taburi = [['lista', `Evenimente · ${pentruLista.length}`], ['dashboard', 'Dashboard']]
  return (
    <Cadru titlu="Evenimentele mele" descriere="Evenimentele la care ești PM: progresul, checklistul și taskurile lor.">
      {mele.length === 0 ? (
        <Gol>Nu ești PM la niciun eveniment.</Gol>
      ) : (
        <>
          <div className="mb-5 space-y-5">
            <BandaKpi elemente={casete} activ={kpi} onClick={(cod) => { setKpi((c) => (c === cod ? null : cod)); setTab('lista') }} />
            {onNavigate && (
              <TaburiAcasa activ="evenimente" onNavigate={onNavigate} arataEchipa={(ctx.grupuri || []).some((g) => g.activ && (ctx.admin || ctx.grupuriCoordonate.has(g.id)))} arataEvenimente nrEvenimente={mele.length} />
            )}
          </div>
          <div role="tablist" aria-label="Evenimentele mele" className="mb-5 flex gap-1 border-b border-[#E5E6E8]">
            {taburi.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px min-h-[36px] border-b-2 px-5 text-[13px] font-extrabold ${tab === k ? 'border-[#876B44] text-[#26282D]' : 'border-transparent text-[#6B6E75] hover:text-[#26282D]'}`}>
                {l}
              </button>
            ))}
          </div>
          <div className="mb-5">
            <SelectorEvenimente evenimente={mele} selectate={selectate} onChange={setSelectate} />
          </div>
          {tab === 'dashboard' ? (
            <DashboardEvenimente taskuri={taskuriDashboard} ctx={ctx} evenimente={pentruDashboard} onOpen={(t) => acte.deschideTask(t.id)} />
          ) : (
            <Evenimente ctx={ctx} evenimente={pentruLista} onOpen={(t) => acte.deschideTask(t.id)} onTaskNou={(evId) => acte.taskNou(evId)} onChecklist={(mod, e) => acte.checklist(mod, e)} />
          )}
        </>
      )}
    </Cadru>
  )
}

export function PaginaDepartament({ onNavigate }) {
  const { ctx, acte } = useTaskuri()
  const [grup, setGrup] = useState('') // '' = toate departamentele mele
  if (!ctx) return <Incarca />
  const grupuri = ctx.grupuri.filter((g) => g.activ && (ctx.admin || ctx.grupuriCoordonate.has(g.id)))
  const grupAles = grupuri.some((g) => g.id === grup) ? grup : ''
  const idsGrupuri = new Set(grupAles ? [grupAles] : grupuri.map((g) => g.id))
  const idsMembri = new Set(ctx.membri.filter((m) => idsGrupuri.has(m.grup_id)).map((m) => m.angajat_id))
  // Un task aparține doar departamentului din câmpul „grup": fiecare task apare o singură dată
  const taskuri = ctx.taskuri.filter((t) => t.grup_id && idsGrupuri.has(t.grup_id))
  // „în afara departamentului": cifre doar când e ales un singur departament (altfel s-ar număra de două ori)
  const afara = grupAles ? Object.fromEntries([...idsMembri].map((id) => [id, ctx.inAfara(grupAles, id)])) : {}

  const dupaKpi = (
    <>
      <TaburiAcasa activ="echipa" onNavigate={onNavigate || (() => {})} arataEchipa={!!onNavigate} arataEvenimente={!!onNavigate && (ctx.evenimenteMele?.length || 0) > 0} nrEvenimente={ctx.evenimenteMele?.length || 0} />
      {grupuri.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Departament">
          {[['', 'Toate departamentele'], ...grupuri.map((g) => [g.id, g.nume])].map(([id, nume]) => (
            <button key={id || 'toate'} type="button" aria-pressed={grupAles === id} onClick={() => setGrup(id)} className={`min-h-[32px] rounded-[6px] border px-3 text-[13px] ${grupAles === id ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F8F8F9]'}`}>
              {nume}
            </button>
          ))}
        </div>
      )}
    </>
  )
  return (
    <Cadru
      titlu="Echipa mea"
      descriere="Încărcarea echipei și taskurile departamentelor pe care le coordonezi."
      actiune={
        ctx.poateOperational && (
          <button type="button" onClick={() => acte.taskNou()} className="inline-flex h-[34px] items-center gap-2 rounded-[7px] bg-accent px-3.5 text-[13px] font-medium text-white hover:bg-accent-hover">
            <Plus size={15} strokeWidth={2.2} aria-hidden="true" /> Task nou
          </button>
        )
      }
    >
      <DashboardEchipa dupaKpi={dupaKpi} taskuri={taskuri} membri={[...idsMembri]} afara={afara} ctx={ctx} onOpen={(t) => acte.deschideTask(t.id)} />
    </Cadru>
  )
}

// Setări Taskuri (doar admin taskuri): toate taskurile, departamente, checklist
export function PaginaSetari() {
  const { ctx, acte } = useTaskuri()
  const [tab, setTab] = useState('toate')
  if (!ctx) return <Incarca />
  if (!ctx.admin) return <Cadru titlu="Setări Taskuri"><p className="text-sm text-slate-500">Nu ai acces la această pagină.</p></Cadru>
  const taburi = [['toate', 'Toate taskurile'], ['grupuri', 'Departamente'], ['checklist', 'Checklist'], ['taguri', 'Taguri'], ['structura', 'Structură task']]
  return (
    <Cadru titlu="Setări Taskuri" descriere="Departamente, checklistul de organizare și vedere de ansamblu asupra taskurilor.">
      <div className="mb-5 flex flex-wrap gap-1 self-start rounded-lg bg-slate-100 p-1 text-sm">
        {taburi.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 font-medium transition ${tab === k ? 'bg-white text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'toate' && <TaskLista taskuri={ctx.taskuri} ctx={ctx} onOpen={(t) => acte.deschideTask(t.id)} stareImplicita="toate" />}
      {tab === 'grupuri' && <GrupuriAdmin ctx={ctx} />}
      {tab === 'checklist' && <ChecklistAdmin ctx={ctx} />}
      {tab === 'structura' && <StructuraTask ctx={ctx} />}
      {tab === 'taguri' && <TaguriAdmin ctx={ctx} onChecklist={() => setTab('checklist')} />}
    </Cadru>
  )
}
