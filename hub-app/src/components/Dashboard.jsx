import { useMemo, useState } from 'react'
import { Eye, Plus, Settings } from 'lucide-react'
import TaskuriMele from './home/TaskuriMele'
import BandaKpi, { TaburiAcasa } from './taskuri/BandaKpi'
import { azi, dataAzi, esteDeschis, grupa, plusZile, prenume } from './home/date'
import FaraTaskuri from './home/FaraTaskuri'
import { useTaskuri } from './taskuri/TaskuriContext'
import PrivireGenerala from './taskuri/PrivireGenerala'

// Homepage orientat pe taskuri. Task nou / detaliu task / checklist se deschid ca ferestre deasupra paginii.
export default function Dashboard({ angajat, tooluri = [], onNavigate, onOpenCalendar }) {
  const { ctx, acte, eroare: eroareIncarcare, areTaskuri } = useTaskuri()
  const [filtru, setFiltru] = useState('active') // starea listei (aceeași cu dropdown-ul „Stare")
  const [privire, setPrivire] = useState(false)
  const [vedere, setVedere] = useState('atribuite') // 'atribuite' = ale mele | 'deschise' = deschise de mine, atribuite altora

  // Nu mai ascundem nimic aici: lista își alege singură vederea (implicit „Active"), iar „Terminate" arată TOATE taskurile terminate.
  const { taskuriAtribuite, taskuriDeschise } = useMemo(() => {
    if (!ctx) return { taskuriAtribuite: [], taskuriDeschise: [] }
    return {
      taskuriAtribuite: ctx.taskuri.filter((t) => t.responsabil_id === angajat.id || (ctx.colabDupaTask[t.id] || []).includes(angajat.id)),
      // taskurile deschise de mine pentru altcineva (sau încă nealocate)
      taskuriDeschise: ctx.taskuri.filter((t) => t.creat_de === angajat.id && t.responsabil_id !== angajat.id),
    }
  }, [ctx, angajat.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const taskuri = vedere === 'deschise' ? taskuriDeschise : taskuriAtribuite
  const nrDeschiseAtribuite = taskuriAtribuite.filter(esteDeschis).length
  const nrDeschiseDeMine = taskuriDeschise.filter(esteDeschis).length
  // comutatorul apare doar dacă ai deschis taskuri pentru alții (sau poți deschide)
  const areVedereDeschise = taskuriDeschise.length > 0 || (!!ctx && (ctx.poateEveniment || ctx.poateOperational))

  const evenimente = ctx?.evenimente || []
  const departamente = useMemo(() => {
    if (!ctx) return []
    // Fiecare task se numără o singură dată, la departamentul din câmpul „grup"
    const numara = {}
    for (const t of ctx.taskuri) if (esteDeschis(t) && t.responsabil_id && t.grup_id) numara[`${t.grup_id}:${t.responsabil_id}`] = (numara[`${t.grup_id}:${t.responsabil_id}`] || 0) + 1
    return ctx.grupuri
      .filter((g) => g.activ && (ctx.admin || ctx.grupuriCoordonate.has(g.id)))
      .map((g) => ({
        id: g.id,
        nume: g.nume,
        membri: ctx.membri
          .filter((m) => m.grup_id === g.id)
          .map((m) => ({ id: m.angajat_id, nume: ctx.nume(m.angajat_id), nr: numara[`${g.id}:${m.angajat_id}`] || 0, afara: ctx.inAfara(g.id, m.angajat_id) }))
          .sort((a, b) => b.nr - a.nr),
      }))
  }, [ctx])

  const urmatoareToate = ctx
    ? evenimente.filter((e) => ctx.comportament(e.id) !== 'anulat' && (e.data_sfarsit || e.data) >= azi()).sort((x, y) => (x.data || '').localeCompare(y.data || ''))
    : []

  // fără acces la Taskuri nu se arată butonul de creare, chiar dacă ești PM la un eveniment
  const poateCrea = areTaskuri && !!ctx && (ctx.poateEveniment || ctx.poateOperational)
  const esteAdminTaskuri = !!ctx?.admin

  const deschise = taskuri.filter(esteDeschis)
  const nrIntarziate = deschise.filter((t) => grupa(t) === 'Întârziate').length
  const nrAzi = deschise.filter((t) => grupa(t) === 'Azi').length
  const nr7 = deschise.filter((t) => grupa(t) === 'Următoarele 7 zile').length
  const nrTerminate = taskuri.filter((t) => t.status === 'terminat').length

  const proprii = taskuriAtribuite.filter(esteDeschis)
  const propriiIntarziate = proprii.filter((t) => grupa(t) === 'Întârziate').length
  const propriiAzi = proprii.filter((t) => grupa(t) === 'Azi').length
  const rezumat = areTaskuri
    ? `${propriiIntarziate ? `${propriiIntarziate} ${propriiIntarziate === 1 ? 'task întârziat' : 'taskuri întârziate'}` : 'niciun task întârziat'} · ${propriiAzi ? `${propriiAzi} ${propriiAzi === 1 ? 'scadent azi' : 'scadente azi'}` : 'nimic scadent azi'}`
    : urmatoareToate.length
      ? (() => {
          const n = urmatoareToate.filter((e) => e.data <= plusZile(7)).length
          return n === 0 ? 'Niciun eveniment în următoarele 7 zile' : `${n} ${n === 1 ? 'eveniment' : 'evenimente'} în următoarele 7 zile`
        })()
      : 'Niciun eveniment programat în curând'

  // Banda de cifre e și filtru: click = filtrează lista de mai jos, click din nou = înapoi la „Toate"
  const casete = [
    { cod: 'intarziate', eticheta: 'Întârziate', n: ctx ? nrIntarziate : '–', subtitlu: vedere === 'deschise' ? 'taskuri date de tine, în întârziere' : 'au nevoie de atenție', culoare: nrIntarziate ? 'text-[#C4352B]' : '' },
    { cod: 'azi', eticheta: 'Scadente azi', scurt: 'Azi', n: ctx ? nrAzi : '–', subtitlu: 'de făcut sau în lucru' },
    { cod: 'sapte', eticheta: 'Următoarele 7 zile', scurt: '7 zile', n: ctx ? nr7 : '–', subtitlu: 'încă deschise' },
    { cod: 'terminat', eticheta: 'Terminate', n: ctx ? nrTerminate : '–', subtitlu: 'finalizate, toate', culoare: 'text-[#1F8A5B]' },
  ]
  const comutaFiltru = (f) => setFiltru((cur) => (cur === f ? 'active' : f))

  const butonTaskNou = (clase) => (
    <button type="button" onClick={() => acte.taskNou()} className={clase}>
      <Plus size={15} strokeWidth={2.2} aria-hidden="true" /> Task nou
    </button>
  )

  return (
    <main className="flex w-full flex-1 flex-col gap-5 px-4 pb-10 pt-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Bună, {prenume(angajat.nume_complet)}</h1>
          <p className="mt-1 text-[13px] text-[#6B6E75]">{dataAzi()} · {rezumat}</p>
        </div>
        <div className="hidden items-center gap-3 sm:flex">
          {esteAdminTaskuri && (
            <button type="button" onClick={() => onNavigate('setari')} className="inline-flex h-[34px] items-center gap-2 rounded-[7px] border border-[#DFE0E3] bg-white px-3.5 text-[13px] font-medium text-[#44464B] hover:bg-[#F4F4F5]">
              <Settings size={15} aria-hidden="true" /> Setări
            </button>
          )}
          {esteAdminTaskuri && (
            <button type="button" onClick={() => setPrivire(true)} className="inline-flex h-[34px] items-center gap-2 rounded-[7px] border border-[#DFE0E3] bg-white px-3.5 text-[13px] font-medium text-[#44464B] hover:bg-[#F4F4F5]">
              <Eye size={15} aria-hidden="true" /> Privire Generală
            </button>
          )}
          {poateCrea && butonTaskNou('inline-flex h-[34px] items-center gap-2 rounded-[7px] bg-accent px-3.5 text-[13px] font-medium text-white hover:bg-accent-hover')}
        </div>
      </div>

      {eroareIncarcare && <p className="text-sm text-rose-600">{eroareIncarcare}</p>}

      {!areTaskuri ? (
        ctx ? (
          <FaraTaskuri
            angajat={angajat}
            evenimente={urmatoareToate.slice(0, 5)}
            toateEvenimentele={evenimente.filter((e) => ctx.comportament(e.id) !== 'anulat')}
            tooluri={tooluri}
            onOpenCalendar={onOpenCalendar}
            onNavigate={onNavigate}
          />
        ) : (
          <p className="text-sm text-[#6B6E75]">Se încarcă…</p>
        )
      ) : (
        <>
          <BandaKpi elemente={casete} activ={filtru} onClick={comutaFiltru} />
          <TaburiAcasa activ="mele" onNavigate={onNavigate} arataEchipa={departamente.length > 0} arataEvenimente={(ctx?.evenimenteMele?.length || 0) > 0} nrEvenimente={ctx?.evenimenteMele?.length || 0} />
          <div className="min-w-0">
            {ctx ? (
              <TaskuriMele taskuri={taskuri} stare={filtru} setStare={setFiltru} vedere={vedere} setVedere={(v) => { setVedere(v); setFiltru('active') }} comutator={areVedereDeschise ? [nrDeschiseAtribuite, nrDeschiseDeMine] : null} ctx={ctx} onOpen={(t) => acte.deschideTask(t.id)} />
            ) : (
              <p className="text-sm text-[#6B6E75]">Se încarcă taskurile…</p>
            )}
          </div>
        </>
      )}

      {privire && ctx && <PrivireGenerala ctx={ctx} onClose={() => setPrivire(false)} />}

      {poateCrea && (
        <button type="button" onClick={() => acte.taskNou()} aria-label="Task nou" title="Task nou" className="fixed bottom-[84px] right-4 z-20 inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-[0_6px_16px_rgba(23,32,54,0.28)] sm:hidden">
          <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
    </main>
  )
}
