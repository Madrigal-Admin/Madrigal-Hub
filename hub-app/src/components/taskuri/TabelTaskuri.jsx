import { EtichetaNou } from './EtichetaNou'
import { ProgresPasi } from './Checklist'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, ChevronsUpDown, Columns3, MoreHorizontal } from 'lucide-react'
import { esteIntarziat, formatData, formatTermen, mesajEroare, sorteaza } from '../../lib/taskuri/ui'
import { COLOANE_OPTIONALE, ORDINE_PRIORITATE, ORDINE_STATUS, poateEditaInLista, poateSterge, stergeTaskuri, useColoane } from '../../lib/taskuri/editare'
import StatusDropdown from './StatusDropdown'
import { schimbaStatusTask } from '../../lib/taskuri/statusuri'
import CelulaEditabila from './CelulaEditabila'
import BaraEditareMasa from './BaraEditareMasa'
import { numeAfisat } from '../../lib/taskuri/persoane'
import { propune, useAscunse } from '../../lib/taskuri/undo'

const CHEI_SORTARE = {
  status: (t) => ORDINE_STATUS[t.status],
  titlu: (t) => t.titlu.toLowerCase(),
  deadline: (t) => t.termen || '9999-99-99',
  responsabil: (t, ctx) => (t.responsabil_id ? ctx.nume(t.responsabil_id).toLowerCase() : '~'),
  tag: (t) => (t.tag || '~').toLowerCase(),
  grup: (t, ctx) => numeDepartament(t, ctx).toLowerCase() || '~',
  deschis: (t, ctx) => (t.creat_de ? ctx.nume(t.creat_de).toLowerCase() : '~'),
  prioritate: (t) => ORDINE_PRIORITATE[t.prioritate],
  tip: (t) => (t.tip === 'eveniment' ? 'Task de eveniment' : t.tip === 'solicitare' ? 'Solicitare Media' : 'Task operațional').toLowerCase(),
  creat: (t) => t.created_at || '',
}
// Coloana „Departament": departamentul real; taskurile de eveniment scriu „Eveniment", cele Media eticheta lor. Tagul nu se folosește aici.
export const numeDepartament = (t, ctx) => (t.tip === 'solicitare' ? ctx.eticheta(t) : t.tip === 'eveniment' ? 'Eveniment' : ctx.grupMap?.[t.grup_id]?.nume || '')
const LATIMI = { deadline: '92px', responsabil: '120px', tag: '100px', grup: '120px', deschis: '104px', prioritate: '84px', tip: '124px', creat: '92px' }
const ETICHETE = { status: 'Status', titlu: 'Titlu', deadline: 'Deadline', responsabil: 'Responsabil', tag: 'Tag', grup: 'Departament', deschis: 'Deschis de', prioritate: 'Prioritate', tip: 'Tip task', creat: 'Creat la' }

function Eticheta({ t, ctx, arataEveniment, arataTag }) {
  return (
    <>
      {arataEveniment && t.tip === 'eveniment' && ctx.evMap?.[t.eveniment_id] && (
        <span className="max-w-[200px] shrink-0 truncate rounded-[4px] bg-[#EEEFF1] px-1.5 py-0.5 text-[11px] text-[#3A3D44]" title={ctx.evMap[t.eveniment_id].nume}>{ctx.evMap[t.eveniment_id].nume}</span>
      )}
      {t.tip === 'solicitare' && (
        <span className="shrink-0 rounded-[4px] bg-[#EEEFF1] px-1.5 py-0.5 text-[11px] text-[#3A3D44]">{ctx.eticheta(t)}</span>
      )}
      {arataEveniment && t.tip === 'solicitare' && ctx.evMap?.[t.eveniment_id] && (
        <span className="max-w-[200px] shrink-0 truncate rounded-[4px] bg-[#EEEFF1] px-1.5 py-0.5 text-[11px] text-[#3A3D44]" title={ctx.evMap[t.eveniment_id].nume}>{ctx.evMap[t.eveniment_id].nume}</span>
      )}
      {arataTag && t.tag && <span className="shrink-0 rounded-[4px] bg-[#F0F0F2] px-1.5 py-0.5 text-[11px] text-[#44464B]">{t.tag}</span>}
    </>
  )
}

export function SelectorColoane({ coloane, schimba, compact = false }) {
  const [deschis, setDeschis] = useState(false)
  const radacina = useRef(null)
  const panou = useRef(null)
  const [poz, setPoz] = useState(null)
  // useLayoutEffect rulează înainte ca browserul să deseneze: poziția se calculează cu înălțimea REALĂ a panoului,
  // deci nu mai apare „săritura" de sus în jos la prima deschidere.
  useLayoutEffect(() => {
    if (!deschis) { setPoz(null); return }
    const r = radacina.current.getBoundingClientRect()
    const h = panou.current ? panou.current.offsetHeight : 280
    const jos = window.innerHeight - r.bottom - 8
    const sus = r.top - 8
    const peDeasupra = jos < h && sus > jos
    setPoz(peDeasupra ? { bottom: window.innerHeight - r.top + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, right: window.innerWidth - r.right })
  }, [deschis])
  useEffect(() => {
    if (!deschis) return
    const inchide = () => setDeschis(false)
    window.addEventListener('scroll', inchide, true)
    window.addEventListener('resize', inchide)
    const afara = (e) => { if (radacina.current && !radacina.current.contains(e.target)) setDeschis(false) }
    const tasta = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', tasta)
    return () => { document.removeEventListener('mousedown', afara); document.removeEventListener('keydown', tasta); window.removeEventListener('scroll', inchide, true); window.removeEventListener('resize', inchide) }
  }, [deschis])
  return (
    <div className="relative" ref={radacina}>
      <button type="button" aria-expanded={deschis} onClick={() => setDeschis((d) => !d)} className={compact ? 'inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#DFE0E3] bg-white px-2.5 text-[13px] text-[#26282D] hover:bg-[#F8F8F9]' : 'inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-[#44464B] hover:bg-[#EEEFF1]'}>
        <Columns3 size={14} aria-hidden="true" /> Coloane
      </button>
      {deschis && (
        <div ref={panou} style={poz ? { position: 'fixed', ...poz } : { position: 'fixed', top: 0, right: 0, visibility: 'hidden' }} className="z-50 w-52 rounded-xl border border-[#E5E6E8] bg-white p-2 shadow-lg">
          {COLOANE_OPTIONALE.map(([k, e]) => (
            <label key={k} className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-[#26282D] hover:bg-[#F8F8F9]">
              <input type="checkbox" className="h-4 w-4 accent-[#26282D]" checked={coloane[k]} onChange={(e2) => schimba(k, e2.target.checked)} /> {e}
            </label>
          ))}
          <p className="px-2 pt-1 text-[11px] text-[#767A82]">Titlul și statusul sunt mereu afișate. Alegerea rămâne pe acest calculator.</p>
        </div>
      )}
    </div>
  )
}

// Meniul „⋯" de pe fiecare rând: Deschide / Șterge (doar cine are dreptul).
function MeniuRand({ titlu, poateSterge: arataSterge, onDeschide, onSterge }) {
  const [deschis, setDeschis] = useState(false)
  const [poz, setPoz] = useState(null)
  const buton = useRef(null)
  const panou = useRef(null)
  useLayoutEffect(() => {
    if (!deschis) { setPoz(null); return }
    const r = buton.current.getBoundingClientRect()
    const h = panou.current ? panou.current.offsetHeight : 90
    const peDeasupra = window.innerHeight - r.bottom < h + 12 && r.top > h + 12
    setPoz(peDeasupra ? { bottom: window.innerHeight - r.top + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, right: window.innerWidth - r.right })
  }, [deschis])
  useEffect(() => {
    if (!deschis) return undefined
    const inchide = () => setDeschis(false)
    const afara = (e) => { if (!buton.current?.contains(e.target) && !panou.current?.contains(e.target)) setDeschis(false) }
    const tasta = (e) => e.key === 'Escape' && setDeschis(false)
    window.addEventListener('scroll', inchide, true)
    window.addEventListener('resize', inchide)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', tasta)
    return () => { window.removeEventListener('scroll', inchide, true); window.removeEventListener('resize', inchide); document.removeEventListener('mousedown', afara); document.removeEventListener('keydown', tasta) }
  }, [deschis])
  const optiune = 'flex min-h-[36px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] hover:bg-[#F4F4F5]'
  return (
    <>
      <button ref={buton} type="button" aria-haspopup="menu" aria-expanded={deschis} onClick={() => setDeschis((d) => !d)} className="flex h-8 w-8 items-center justify-center rounded-md text-[#767A82] hover:bg-[#EEEFF1] hover:text-[#26282D]" title="Mai multe acțiuni" aria-label={`Acțiuni pentru „${titlu}"`}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {deschis && (
        <div ref={panou} role="menu" style={{ width: 160, ...(poz ? { position: 'fixed', ...poz } : { position: 'fixed', top: 0, right: 0, visibility: 'hidden' }) }} className="z-50 rounded-xl border border-[#E5E6E8] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.12)]">
          <button type="button" role="menuitem" onClick={() => { setDeschis(false); onDeschide() }} className={optiune}>Deschide</button>
          {arataSterge && <button type="button" role="menuitem" onClick={() => { setDeschis(false); onSterge() }} className={`${optiune} text-[#C4352B]`}>Șterge</button>}
        </div>
      )}
    </>
  )
}

// Rândul „+ Adaugă un task…": Enter creează taskul (responsabil = tu, prioritate Medie, fără termen).
function RandAdaugare({ adauga, onEroare }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  async function trimite() {
    const titlu = text.trim()
    if (!titlu || busy) return
    setBusy(true)
    onEroare?.('')
    const err = await adauga(titlu)
    setBusy(false)
    if (err) return onEroare?.(err)
    setText('')
    ref.current?.focus()
  }
  return (
    <div className="border-t border-[#ECEDEF] px-4 py-1.5 sm:px-[18px]">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="w-5 text-center text-[15px] text-[#767A82]">+</span>
        <input
          ref={ref}
          value={text}
          disabled={busy}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); trimite() } else if (e.key === 'Escape') { setText(''); e.target.blur() } }}
          placeholder="Adaugă un task…  scrie titlul și apasă Enter"
          aria-label="Adaugă un task nou, scrie titlul și apasă Enter"
          className="min-h-[34px] w-full rounded-md bg-transparent px-1 text-[13px] text-[#26282D] placeholder:text-[#767A82] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#26282D]"
        />
      </div>
    </div>
  )
}

// coloaneFixe: lista exactă de coloane afișate (fără selectorul „Coloane").
// doarCitire: fără status, editare, selecție, ștergere si fără deschiderea taskului (vederi doar pentru citire).
// Tabel de taskuri folosit peste tot: sortare pe coloane, coloane la alegere, selecție multiplă cu
// editare în masă și editare directă (doar la taskurile deschise de tine).
// `grupare` (opțional): { ordine: [eticheta...], fn: (task) => eticheta } pentru secțiuni.
export default function TabelTaskuri({ taskuri, ctx, onOpen, onEroare, arataEveniment = false, bara = true, grupare = null, doarCitire = false, coloaneFixe = null, sortare: sortareExterna, onSortare, coloaneStare = null, adaugaRapid = null }) {
  const [suprascrieri, setSuprascrieri] = useState({})
  const [sortareInt, setSortareInt] = useState(null) // { cheie, dir }
  // sortarea poate fi comandată din dropdown-ul „Sortare” al listei (atunci o primim de-afară)
  const sortare = onSortare ? sortareExterna : sortareInt
  const setSortare = onSortare || setSortareInt
  const [selectate, setSelectate] = useState(() => new Set())
  const coloaneInterne = useColoane()
  const [coloane, schimbaColoana] = coloaneStare || coloaneInterne
  const ascunse = useAscunse() // taskuri șterse, cu „Anulează" încă posibil

  const lista = useMemo(() => {
    const cuStatus = taskuri.filter((t) => !ascunse.has(t.id)).map((t) => (suprascrieri[t.id] ? { ...t, status: suprascrieri[t.id].comportament, status_id: suprascrieri[t.id].id } : t))
    if (sortare) {
      const f = CHEI_SORTARE[sortare.cheie]
      return [...cuStatus].sort((a, b) => {
        const x = f(a, ctx)
        const y = f(b, ctx)
        const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'ro')
        return c * sortare.dir
      })
    }
    const deschise = sorteaza(cuStatus.filter((t) => t.status === 'de_facut' || t.status === 'in_lucru'))
    const restul = sorteaza(cuStatus.filter((t) => t.status === 'terminat' || t.status === 'anulat'))
    return [...deschise, ...restul]
  }, [taskuri, suprascrieri, sortare, ctx, ascunse])

  const sectiuni = useMemo(() => {
    if (!grupare) return [{ eticheta: null, taskuri: lista }]
    return grupare.ordine.map((e) => ({ eticheta: e, taskuri: lista.filter((t) => grupare.fn(t) === e) })).filter((s) => s.taskuri.length)
  }, [lista, grupare])

  const idVizibile = useMemo(() => new Set(lista.map((t) => t.id)), [lista])
  const alese = lista.filter((t) => selectate.has(t.id) && idVizibile.has(t.id))
  const toateAlese = lista.length > 0 && alese.length === lista.length

  // nou = statusul ales din listă (Setări taskuri › Statusuri)
  async function seteaza(t, nou) {
    onEroare?.('')
    setSuprascrieri((s) => ({ ...s, [t.id]: nou }))
    const vechi = ctx.statusTask(t)
    const { error } = await schimbaStatusTask(t.id, nou)
    if (error) onEroare?.(mesajEroare(error, 'Nu am putut schimba statusul.'))
    else {
      propune({
        mesaj: `Status schimbat: ${vechi.nume} → ${nou.nume}`,
        anuleaza: async () => {
          const { error: e2 } = await schimbaStatusTask(t.id, vechi)
          await ctx.reload()
          return e2 ? mesajEroare(e2, 'Nu am putut reveni la statusul vechi.') : ''
        },
      })
    }
    await ctx.reload()
    setSuprascrieri((s) => { const n = { ...s }; delete n[t.id]; return n })
  }

  // Ștergerea se amână câteva secunde ca să existe „Anulează"; abia apoi se șterge de-adevăratelea.
  function sterge(t) {
    onEroare?.('')
    setSelectate((s) => { const n = new Set(s); n.delete(t.id); return n })
    propune({
      mesaj: `Taskul „${t.titlu.length > 40 ? `${t.titlu.slice(0, 40)}…` : t.titlu}" a fost șters`,
      ids: [t.id],
      comite: async () => {
        const err = await stergeTaskuri([t.id])
        if (err) onEroare?.(err)
        await ctx.reload()
      },
    })
  }

  function comuta(id) {
    setSelectate((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }
  function sorteazaDupa(cheie) {
    setSortare((s) => (!s || s.cheie !== cheie ? { cheie, dir: 1 } : s.dir === 1 ? { cheie, dir: -1 } : null))
  }

  if (taskuri.length === 0 && !adaugaRapid) return null

  const vizibile = coloaneFixe || ['tip', 'deadline', 'responsabil', 'grup', 'tag', 'deschis', 'creat', 'prioritate'].filter((k) => coloane[k])
  const areStergere = !doarCitire // coloana cu meniul „⋯"
  const sablon = [...(doarCitire ? [] : ['20px']), '120px', 'minmax(0,1fr)', ...vizibile.map((k) => LATIMI[k]), ...(areStergere ? ['32px'] : [])].join(' ')
  const stilGrid = { gridTemplateColumns: sablon }
  const clasaRand = 'grid items-center gap-x-3'
  const stare = (cheie) => (sortare?.cheie === cheie ? (sortare.dir === 1 ? 'ascending' : 'descending') : 'none')
  const Sageata = ({ cheie }) => (sortare?.cheie === cheie ? (sortare.dir === 1 ? <ChevronUp size={12} /> : <ChevronDown size={12} />) : <ChevronsUpDown size={12} className="opacity-40" />)
  const antet = (cheie) => (
    <span key={cheie} role="columnheader" aria-sort={stare(cheie)}>
      <button type="button" onClick={() => sorteazaDupa(cheie)} className="inline-flex items-center gap-1 hover:text-[#26282D]">{ETICHETE[cheie]} <Sageata cheie={cheie} /></button>
    </span>
  )

  const rand = (t) => {
    const inchis = t.status === 'terminat' || t.status === 'anulat'
    const editabil = !doarCitire && poateEditaInLista(ctx, t)
    const butonSterge = !doarCitire && <MeniuRand titlu={t.titlu} poateSterge={poateSterge(ctx, t)} onDeschide={() => onOpen(t)} onSterge={() => sterge(t)} />
    const aleasa = selectate.has(t.id)
    const dd = (
      <StatusDropdown compact task={t} ctx={ctx} poate={!doarCitire && ctx.poateSchimbaStatus(t) && !ctx.inghetat(t) && !ctx.evenimentAnulat(t.eveniment_id)} poateAnula={!doarCitire && ctx.poateAnula(t)} onChange={(s) => seteaza(t, s)} />
    )
    const celula = (tip) => <CelulaEditabila tip={tip} task={t} ctx={ctx} poate={editabil} onEroare={onEroare} />
    return (
      <div key={t.id}>
        {/* telefon: titlul pe un rând, dedesubt statusul (etichetă care deschide un meniu lipit) + termen · tag · checklist · prioritate */}
        <div className="border-t border-[#F0F0F2] px-4 py-3 sm:hidden">
          <button type="button" disabled={doarCitire} onClick={() => onOpen(t)} className={`block w-full text-left text-[15px] font-medium leading-snug ${doarCitire ? 'cursor-default' : ''} ${inchis ? 'text-[#767A82] line-through' : 'text-[#26282D]'}`}><EtichetaNou ctx={ctx} t={t} />{t.titlu}</button>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-[#6B6E75]">
            <StatusDropdown pastila task={t} ctx={ctx} poate={!doarCitire && ctx.poateSchimbaStatus(t) && !ctx.inghetat(t) && !ctx.evenimentAnulat(t.eveniment_id)} poateAnula={!doarCitire && ctx.poateAnula(t)} onChange={(s) => seteaza(t, s)} onDeschide={doarCitire ? undefined : () => onOpen(t)} />
            {[
              t.termen && <span key="t" className={esteIntarziat(t) ? 'font-semibold text-[#C4352B]' : ''}>{formatTermen(t.termen)}</span>,
              (() => { const e = t.tip === 'solicitare' ? ctx.eticheta(t) : t.tip === 'eveniment' ? (arataEveniment ? ctx.evMap[t.eveniment_id]?.nume : null) : t.tag; return e ? <span key="e" className="max-w-[160px] truncate">{e}</span> : null })(),
              ctx.progresPasi?.(t) && <ProgresPasi key="p" ctx={ctx} t={t} />,
              t.prioritate === 'mare' && <span key="m" className="font-semibold text-[#C4352B]">▲ Mare</span>,
            ].filter(Boolean).map((x, i) => <span key={i} className="inline-flex items-center gap-2">{i > 0 && <span aria-hidden="true">·</span>}{x}</span>)}
          </div>
        </div>
        {/* desktop: rând de tabel */}
        <div style={stilGrid} className={`${clasaRand} hidden border-t border-[#ECEDEF] px-[18px] py-2 sm:grid ${aleasa ? 'bg-[#F4F4F5]' : 'hover:bg-[#F8F8F9]'}`}>
          {!doarCitire && <div><input type="checkbox" className="h-4 w-4 accent-[#26282D]" checked={aleasa} onChange={() => comuta(t.id)} aria-label={`Selectează „${t.titlu}"`} /></div>}
          <div>{dd}</div>
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" disabled={doarCitire} onClick={() => onOpen(t)} title={t.titlu} className={`block min-w-0 truncate text-left text-[13px] font-medium ${doarCitire ? 'cursor-default' : 'hover:underline'} ${inchis ? 'text-[#767A82] line-through' : 'text-[#26282D]'}`}><EtichetaNou ctx={ctx} t={t} />{t.titlu}</button>
            <ProgresPasi ctx={ctx} t={t} />
            <span className="flex shrink-0 items-center gap-1 empty:hidden"><Eticheta t={t} ctx={ctx} arataEveniment={arataEveniment} arataTag={!coloane.tag && !coloaneFixe} /></span>
          </div>
          {vizibile.map((k) => (
            <div key={k} className="min-w-0 truncate text-[13px] text-[#26282D]">
              {k === 'deadline' && <CelulaEditabila tip="data" task={t} ctx={ctx} poate={editabil} onEroare={onEroare} scurt />}
              {k === 'responsabil' && <CelulaEditabila tip="responsabil" task={t} ctx={ctx} poate={editabil} onEroare={onEroare} scurt />}
              {k === 'tag' && celula('tag')}
              {k === 'grup' && <span title={numeDepartament(t, ctx)}>{numeDepartament(t, ctx) || '—'}</span>}
              {k === 'prioritate' && <CelulaEditabila tip="prioritate" task={t} ctx={ctx} poate={editabil} onEroare={onEroare} scurt />}
              {k === 'tip' && <span title={CHEI_SORTARE.tip(t)}>{t.tip === 'eveniment' ? 'Task de eveniment' : t.tip === 'solicitare' ? 'Solicitare Media' : 'Task operațional'}</span>}
              {k === 'creat' && <span>{formatData(t.created_at)}</span>}
              {k === 'deschis' && (t.creat_de ? <span title={ctx.nume(t.creat_de)}>{numeAfisat(ctx.nume(t.creat_de))}</span> : <span>—</span>)}
            </div>
          ))}
          {areStergere && <div className="flex justify-end">{butonSterge}</div>}
        </div>
      </div>
    )
  }

  return (
    <div>
      {!doarCitire && alese.length > 0 && <BaraEditareMasa taskuri={alese} ctx={ctx} onGata={() => setSelectate(new Set())} />}
      {bara && !coloaneFixe && !coloaneStare && (doarCitire || alese.length === 0) && (
        <div className="hidden justify-end border-t border-[#E5E6E8] px-5 py-0.5 sm:flex">
          <SelectorColoane coloane={coloane} schimba={schimbaColoana} />
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="sm:min-w-[860px]">
          <div role="row" style={stilGrid} className={`${clasaRand} hidden border-t border-[#E5E6E8] bg-[#F4F4F5] px-[18px] py-2.5 text-xs font-normal text-[#767A82] sm:grid`}>
            {!doarCitire && <div><input type="checkbox" className="h-4 w-4 accent-[#26282D]" checked={toateAlese} onChange={() => setSelectate(toateAlese ? new Set() : new Set(lista.map((t) => t.id)))} aria-label="Selectează toate taskurile" /></div>}
            {antet('status')}{antet('titlu')}{vizibile.map(antet)}{areStergere && <span />}
          </div>
          {adaugaRapid && !doarCitire && <RandAdaugare adauga={adaugaRapid} onEroare={onEroare} />}
          {sectiuni.map((s) => (
            <div key={s.eticheta || 'toate'}>
              {s.eticheta && (
                <div className="border-t border-[#ECEDEF] bg-[#F0F0F2] px-4 py-[7px] text-[11px] font-medium uppercase tracking-[0.5px] text-[#6B6E75] sm:px-[18px]">{s.eticheta} · {s.taskuri.length}</div>
              )}
              {s.taskuri.map(rand)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
