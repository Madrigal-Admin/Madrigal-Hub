import { useEffect, useState } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { PRIORITATI, esteIntarziat, formatData, formatDataOra, inputCls, labelCls, mesajEroare } from '../../lib/taskuri/ui'
import { construiestePerechi, valideazaCampuri } from '../../lib/taskuri/solicitari'
import CampuriSolicitare from './CampuriSolicitare'
import { actualizeaza, optiuniResponsabil } from '../../lib/taskuri/editare'
import { Modal } from './Mici'
import AngajatiPicker from './AngajatiPicker'
import TagPicker, { normalizeazaTag } from './TagPicker'
import Checklist from './Checklist'
import { numeAfisat } from '../../lib/taskuri/persoane'
import { CampComentariu, IstoricTask, TextComentariu, mentiuniRamase } from './Mentiuni'
import DataInput from '@shared/DataInput'
import Alegere from '@shared/Alegere'
import { culoareStatus, schimbaStatusTask } from '../../lib/taskuri/statusuri'

const TITLU_PRIORITATE = { mica: 'Mică', medie: 'Medie', mare: 'Mare' }
const MODIFICAT = 'border-[#E0A83A] bg-[#FFFBF1]'

// Modificarea câmpurilor suplimentare ale unui task de eveniment / operațional (cele ale taskurilor Media se blochează după trimitere)
function EditorCampuri({ task, ctx, onClose, onEroare }) {
  const campuri = ctx.campuriCategorie(ctx.categorieTip(task.tip)?.id)
  const [valori, setValori] = useState(() => Object.fromEntries((task.date_campuri || []).filter((p) => p.brut !== undefined).map((p) => [p.cheie, p.brut])))
  const [eroare, setEroare] = useState('')
  const [busy, setBusy] = useState(false)
  async function salveaza(e) {
    e.preventDefault()
    const gresit = valideazaCampuri(campuri, valori)
    if (gresit) return setEroare(gresit)
    setBusy(true)
    // câmpurile dezactivate între timp rămân cum erau
    const pastrate = (task.date_campuri || []).filter((p) => !campuri.some((c) => c.activ && c.cheie === p.cheie))
    const err = await actualizeaza(task.id, { date_campuri: [...construiestePerechi(campuri, valori, ctx, null), ...pastrate] })
    setBusy(false)
    if (err) return setEroare(err)
    await ctx.reload()
    onClose()
  }
  return (
    <Modal titlu="Câmpuri suplimentare" onClose={onClose} esc={false}>
      <form onSubmit={salveaza} className="space-y-4">
        <CampuriSolicitare campuri={campuri} valori={valori} setValoare={(k, v) => setValori((p) => ({ ...p, [k]: v }))} ctx={ctx} eveniment={null} />
        {eroare && <p className="text-sm text-rose-600">{eroare}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Renunță</button>
          <button type="submit" disabled={busy} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50">{busy ? 'Se salvează…' : 'Salvează'}</button>
        </div>
      </form>
    </Modal>
  )
}

// Zona „Livrare" a unui task Media: echipa Media (și adminul) pune linkul; cel care a deschis taskul îl vede imediat.
function Livrare({ task, ctx, poate, onEroare }) {
  const [link, setLink] = useState(task.link_livrare || '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setLink(task.link_livrare || '') }, [task.link_livrare])
  async function salveaza(e) {
    e.preventDefault()
    const v = link.trim()
    if (!/^https?:\/\/\S+$/i.test(v)) return onEroare('Linkul de livrare trebuie să înceapă cu http:// sau https://.')
    onEroare('')
    setBusy(true)
    const patch = { link_livrare: v, ...(task.status !== 'terminat' ? { status: 'terminat' } : {}) }
    const err = await actualizeaza(task.id, patch)
    setBusy(false)
    if (err) return onEroare(err)
    await ctx.reload()
  }
  if (!poate && !task.link_livrare) {
    return <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">Materialele nu au fost încă livrate. Linkul apare aici când echipa Media îl adaugă.</p>
  }
  return (
    <div className="rounded-xl border border-[#D5DAE3] bg-[#F8F8F9] p-3.5">
      <p className="mb-1.5 text-sm font-semibold text-slate-800">Link livrare materiale</p>
      {task.link_livrare && (
        <p className="mb-2 text-sm">
          <a href={task.link_livrare} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all font-semibold text-accent hover:underline">{task.link_livrare} <ExternalLink size={13} /></a>
          {task.livrat_la && <span className="ml-2 text-xs text-slate-500">adăugat la {formatDataOra(task.livrat_la)}</span>}
        </p>
      )}
      {poate && (
        <form onSubmit={salveaza} className="flex flex-wrap gap-2">
          <input className={`${inputCls} min-w-0 flex-1`} placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" disabled={busy || !link.trim()} className="shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50">
            {task.status === 'terminat' ? 'Actualizează linkul' : 'Salvează și marchează „Terminat”'}
          </button>
        </form>
      )}
    </div>
  )
}

// Eticheta mică „modificat” lângă un câmp schimbat și nesalvat
const Modificat = ({ da }) => (da ? <span className="ml-1.5 rounded-full bg-[#FFF3D6] px-2 py-px text-[11px] font-medium text-[#8A5A00]">modificat</span> : null)

// Statusul: butoane colorate (aceleași culori ca etichetele din liste); cel ales e umplut cu culoarea lui.
// optiuni = statusurile tipului de task (Setări taskuri › Statusuri); cu mai mult de 4, butoanele trec pe mai multe rânduri.
function SegmentStatus({ optiuni, valoare, onChange, modificat }) {
  const multe = optiuni.length > 4
  return (
    <div role="radiogroup" aria-label="Status" className={`flex w-full gap-1 rounded-[10px] border bg-white p-1 sm:inline-flex sm:w-auto ${multe ? 'flex-wrap' : ''} ${modificat ? 'border-[#E0A83A]' : 'border-[#DFE0E3]'}`}>
      {optiuni.map((o) => {
        const c = culoareStatus(o)
        const ales = valoare === o
        return (
          <button key={o.id || o.comportament} type="button" role="radio" aria-checked={ales} onClick={() => onChange(o)}
            style={ales ? { background: c.fond, color: c.text, boxShadow: `inset 0 0 0 1.5px ${c.punct}` } : undefined}
            className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-[13px] sm:min-h-[34px] sm:flex-none sm:px-3 ${multe ? 'basis-[calc(50%-2px)] sm:basis-auto' : 'flex-1'} ${ales ? 'font-semibold' : 'text-[#44464B] hover:bg-[#F8F8F9]'}`}>
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.punct }} /><span className="truncate">{o.nume}</span>
          </button>
        )
      })}
    </div>
  )
}

// Butoane segmentate (prioritate) — același aspect ca în fereastra „Task nou”
function Segment({ optiuni, valoare, onChange, eticheta, modificat }) {
  return (
    <div role="radiogroup" aria-label={eticheta} className={`inline-flex max-w-full flex-wrap overflow-hidden rounded-[8px] border ${modificat ? 'border-[#E0A83A]' : 'border-[#DFE0E3]'}`}>
      {optiuni.map((o) => (
        <button key={o.cod} type="button" role="radio" aria-checked={valoare === o.cod} onClick={() => onChange(o.cod)}
          className={`min-h-[38px] px-3.5 text-[13px] ${valoare === o.cod ? 'bg-[#EEEFF1] font-medium text-[#26282D]' : 'bg-white text-[#6B6E75] hover:bg-[#F8F8F9]'}`}>
          {o.nume}
        </button>
      ))}
    </div>
  )
}

// Fereastra unui task existent: aceeași structură ca „Task nou” (tip sus, titlu, status, responsabil · termen,
// prioritate, departament/eveniment, checklist, „Mai multe detalii”). Câmpurile se modifică direct și se salvează la „Salvează”.
export default function TaskDetaliu({ taskId, ctx, onClose }) {
  const task = ctx.taskuri.find((t) => t.id === taskId)
  const [comentarii, setComentarii] = useState([])
  const [text, setText] = useState('')
  const [eroare, setEroare] = useState('')
  const [busy, setBusy] = useState(false)
  const [mentiuni, setMentiuni] = useState([])
  // Modificările din fereastră se strâng aici și se salvează odată, la „Salvează”.
  const [draft, setDraft] = useState({}) // câmpuri din tsk_taskuri
  const [statusNou, setStatusNou] = useState(null)
  const [colabNou, setColabNou] = useState(null) // null = nemodificat
  const [salvez, setSalvez] = useState(false)
  // pe telefon „Mai multe detalii” și comentariile pornesc închise, ca primul ecran să arate doar ce contează
  const lat = typeof window === 'undefined' || window.innerWidth >= 640
  const [detalii, setDetalii] = useState(lat)
  const [discutie, setDiscutie] = useState(lat)
  const [meniu, setMeniu] = useState(false)
  const [editCampuri, setEditCampuri] = useState(false)
  const [sugestieTerminat, setSugestieTerminat] = useState(false)
  useEffect(() => { setDraft({}); setStatusNou(null); setColabNou(null); setSugestieTerminat(false) }, [taskId])

  async function incarcaComentarii() {
    const { data } = await supabase.from('tsk_comentarii').select('*').eq('task_id', taskId).order('created_at')
    setComentarii(data || [])
  }
  useEffect(() => { incarcaComentarii() }, [taskId]) // eslint-disable-line react-hooks/exhaustive-deps
  // deschiderea taskului scoate eticheta Nou / Menționat
  const esteNou = !!ctx.necitite?.[taskId]
  useEffect(() => { if (esteNou) ctx.marcheazaCitit(taskId) }, [taskId, esteNou]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) {
    return (
      <Modal titlu="Task" onClose={onClose}>
        <p className="text-sm text-slate-500">Taskul nu mai există sau nu mai ai acces la el.</p>
      </Modal>
    )
  }

  const ev = ctx.evMap[task.eveniment_id]
  const evAnulat = task.tip === 'eveniment' && ctx.evenimentAnulat(task.eveniment_id)
  const esteSol = task.tip === 'solicitare'
  const gestioneaza = (esteSol ? ctx.admin : ctx.poateGestiona(task)) && !evAnulat
  const poateStatus = ctx.poateSchimbaStatus(task) && !evAnulat && !ctx.inghetat(task)
  const poateAnula = ctx.poateAnula(task) && !evAnulat
  const poateColab = ctx.poateDelega(task) && !evAnulat && !esteSol
  const colab = ctx.colabDupaTask[task.id] || []

  // taskul așa cum ar arăta după salvare
  const tm = { ...task, ...draft, ...(statusNou ? { status: statusNou.comportament, status_id: statusNou.id } : {}) }
  const statusCurent = ctx.statusTask(task)
  // etichetele câmpurilor de bază, cum le-a numit adminul pentru tipul acestui task (Setări taskuri › Structură task)
  const etichete = Object.fromEntries(ctx.campuriBaza(task.tip, ctx.categorieTask(task)).map((c) => [c.cheie, c.eticheta]))
  const et = (cheie, implicit) => etichete[cheie] || implicit
  const colabAfisat = (colabNou ?? colab).filter((id) => id !== tm.responsabil_id)
  const modificat = Object.keys(draft).length > 0 || statusNou !== null || colabNou !== null
  const schimbat = (k) => Object.prototype.hasOwnProperty.call(draft, k)
  const editabil = gestioneaza || poateStatus || poateColab

  function inDraft(patch) {
    setDraft((d) => {
      const nou = { ...d }
      for (const [k, v] of Object.entries(patch)) {
        const a = v === '' ? null : v ?? null
        const b = task[k] ?? null
        if (a === b) delete nou[k]
        else nou[k] = v
      }
      return nou
    })
  }

  function renunta() {
    setDraft({})
    setStatusNou(null)
    setColabNou(null)
    setEroare('')
  }

  function inchide() {
    if (modificat && !window.confirm('Ai modificări nesalvate. Închizi fără să salvezi?')) return
    onClose()
  }

  async function salveazaTot() {
    setEroare('')
    const patch = { ...draft }
    if ('titlu' in patch) {
      patch.titlu = (patch.titlu || '').trim()
      if (!patch.titlu) return setEroare('Titlul nu poate fi gol.')
    }
    if ('link_document' in patch) {
      const l = (patch.link_document || '').trim()
      if (l && !/^https?:\/\/\S+$/i.test(l)) { setDetalii(true); return setEroare('Linkul trebuie să înceapă cu http:// sau https://.') }
      patch.link_document = l || null
    }
    if ('descriere' in patch) patch.descriere = (patch.descriere || '').trim() || null
    if ('tag' in patch) {
      const { tag, eroare: e } = normalizeazaTag(ctx, patch.tag || '')
      if (e) { setDetalii(true); return setEroare(e) }
      patch.tag = tag || null
    }
    for (const k of ['responsabil_id', 'termen']) if (k in patch) patch[k] = patch[k] || null
    setSalvez(true)
    try {
      if (Object.keys(patch).length) {
        const err = await actualizeaza(task.id, patch)
        if (err) return setEroare(err)
        setDraft({})
      }
      if (statusNou) {
        const { error } = await schimbaStatusTask(task.id, statusNou)
        if (error) { setEroare(mesajEroare(error, 'Nu am putut schimba statusul.')); await ctx.reload(); return }
        setStatusNou(null)
        setSugestieTerminat(false)
      }
      if (colabNou !== null || colab.includes(tm.responsabil_id)) {
        const err = await seteazaColaboratori(colabAfisat)
        if (err) { await ctx.reload(); return }
        setColabNou(null)
      }
      await ctx.reload()
    } finally {
      setSalvez(false)
    }
  }

  // anulare directă (taskurile Media): statusul de bază „Anulat” al tipului de task
  async function anuleaza() {
    setEroare('')
    const anulat = ctx.listaStatusuri(ctx.categorieTask(task)).find((s) => s.baza && s.comportament === 'anulat')
    const { error } = await schimbaStatusTask(task.id, anulat)
    if (error) setEroare(mesajEroare(error, 'Nu am putut schimba statusul.'))
    await ctx.reload()
  }

  // colaboratori: adaugă ce lipsește și scoate ce nu mai e; întoarce true dacă a eșuat
  async function seteazaColaboratori(noi) {
    const vechi = new Set(colab)
    const deAdaugat = noi.filter((x) => !vechi.has(x))
    const deScos = colab.filter((x) => !noi.includes(x))
    if (deAdaugat.length) {
      const { error } = await supabase.from('tsk_colaboratori').insert(deAdaugat.map((angajat_id) => ({ task_id: task.id, angajat_id })))
      if (error) { setEroare(mesajEroare(error)); return true }
    }
    if (deScos.length) {
      const { error } = await supabase.from('tsk_colaboratori').delete().eq('task_id', task.id).in('angajat_id', deScos)
      if (error) { setEroare(mesajEroare(error)); return true }
    }
    return false
  }

  async function trimite(e) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    const { error } = await supabase.from('tsk_comentarii').insert({ task_id: task.id, autor_id: ctx.me.id, text: text.trim(), ...(mentiuniRamase(ctx, text, mentiuni).length ? { mentiuni: mentiuniRamase(ctx, text, mentiuni) } : {}) })
    setBusy(false)
    if (error) return setEroare(mesajEroare(error, 'Nu am putut trimite comentariul.'))
    setText('')
    setMentiuni([])
    incarcaComentarii()
  }

  async function stergeComentariu(id) {
    await supabase.from('tsk_comentarii').delete().eq('id', id)
    incarcaComentarii()
  }

  async function anuleazaSolicitare() {
    if (!window.confirm('Anulezi acest task Media? Echipa Media va vedea un comentariu că taskul a fost anulat.')) return
    await anuleaza()
    incarcaComentarii()
  }

  async function stergeTask() {
    if (!window.confirm(`Ștergi definitiv taskul „${task.titlu}"? Nu se poate reveni. Dacă vrei doar să-l oprești, folosește „Anulat".`)) return
    const { error } = await supabase.from('tsk_taskuri').delete().eq('id', task.id)
    if (error) return setEroare(mesajEroare(error, 'Nu am putut șterge taskul.'))
    await ctx.reload()
    onClose()
  }

  // ---- bucăți de interfață ----
  const pastila = (activ) => `inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] ${activ ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#DFE0E3] bg-white text-[#A0A3AA]'}`
  const tipuri = [
    { cod: 'operational', nume: 'Operațional' },
    { cod: 'eveniment', nume: 'De eveniment' },
    { cod: 'solicitare', nume: esteSol ? `Către Media · ${ctx.categMap?.[task.categorie_id]?.nume || 'Media'}` : 'Către Media' },
  ]
  const text_ = (v, gol = '—') => (v ? <p className="text-[13px] text-[#26282D]">{v}</p> : <p className="text-[13px] text-[#767A82]">{gol}</p>)
  const cls = (k) => (schimbat(k) ? inputCls.replace('border-[#DFE0E3] bg-white', MODIFICAT) : inputCls)

  const optiuniStatus = ctx.optiuniStatus(task).filter((s) => s.comportament !== 'anulat' || poateAnula || tm.status === 'anulat')
  const camp = (eticheta, cheie, continut) => (
    <div>
      <span className={`${labelCls} flex items-center`}>{eticheta}<Modificat da={cheie && schimbat(cheie)} /></span>
      {continut}
    </div>
  )

  return (
    <Modal
      titlu={task.titlu}
      onClose={inchide}
      subtitlu={<span className="sm:hidden">{{ operational: 'Task operațional', eveniment: 'Task de eveniment', solicitare: 'Task Media' }[task.tip]}{!esteSol && task.tip !== 'eveniment' && ctx.grupMap?.[task.grup_id]?.nume ? ` · ${ctx.grupMap[task.grup_id].nume}` : ''}</span>}
      actiuni={gestioneaza && (
        <span className="relative sm:hidden">
          <button type="button" onClick={() => setMeniu((v) => !v)} aria-expanded={meniu} aria-label="Mai multe acțiuni" className="min-h-[40px] min-w-[40px] rounded-full text-[20px] leading-none text-[#26282D] hover:bg-slate-100">⋯</button>
          {meniu && (
            <span className="absolute right-0 top-11 z-10 block w-44 rounded-[10px] border border-[#E6E7EA] bg-white py-1 shadow-[0_12px_28px_rgba(38,40,45,0.16)]">
              <button type="button" onClick={() => { setMeniu(false); stergeTask() }} className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left text-sm text-rose-600 hover:bg-rose-50"><Trash2 size={15} /> Șterge taskul</button>
            </span>
          )}
        </span>
      )}
    >
      <div className="space-y-4">
        {(esteIntarziat(task) || evAnulat) && (
          <div className="flex flex-wrap items-center gap-2">
            {esteIntarziat(task) && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">Întârziat</span>}
            {evAnulat && <span className="text-xs text-rose-600">Evenimentul este anulat — taskul e înghețat.</span>}
          </div>
        )}

        {/* tipul (nu se mai schimbă după creare) */}
        <div className="hidden flex-wrap items-center gap-2 sm:flex" role="group" aria-label="Tipul taskului">
          {tipuri.map((t) => (
            <span key={t.cod} aria-current={task.tip === t.cod ? 'true' : undefined} title={task.tip === t.cod ? undefined : 'Tipul nu se poate schimba după creare'} className={pastila(task.tip === t.cod)}>{t.nume}</span>
          ))}
        </div>

        {/* titlu */}
        <div>
          <label htmlFor="tsk-detaliu-titlu" className={`${labelCls} flex items-center`}>{et('titlu', 'Titlu')}{gestioneaza ? ' *' : ''}<Modificat da={schimbat('titlu')} /></label>
          {gestioneaza ? (
            <input id="tsk-detaliu-titlu" value={tm.titlu || ''} maxLength={200} onChange={(e) => inDraft({ titlu: e.target.value })}
              className={`w-full rounded-[8px] border px-3 py-2.5 text-[17px] text-[#26282D] focus:border-[#26282D] focus:outline-none ${schimbat('titlu') ? MODIFICAT : 'border-[#DFE0E3] bg-white'}`} />
          ) : <p className="text-[17px] text-[#26282D]">{task.titlu}</p>}
        </div>

        {/* status */}
        {camp('Status', null, poateStatus ? (
          <span className="flex flex-wrap items-center gap-2">
            <SegmentStatus optiuni={optiuniStatus} valoare={statusNou || statusCurent} modificat={statusNou !== null}
              onChange={(st) => setStatusNou(st === statusCurent ? null : st)} />
            {statusNou !== null && <Modificat da />}
          </span>
        ) : (
          <span className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium" style={{ background: culoareStatus(statusCurent).fond, color: culoareStatus(statusCurent).text }}><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: culoareStatus(statusCurent).punct }} />{statusCurent.nume}</span>
        ))}
        {sugestieTerminat && tm.status !== 'terminat' && poateStatus && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#EAF6F0] px-3 py-2 text-[13px] text-[#1F6E4A]">
            <span>Toți pașii sunt bifați. Marchezi taskul „Terminat”?</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setSugestieTerminat(false)} className="rounded-md px-2 py-1 hover:bg-white/60">Nu acum</button>
              <button type="button" onClick={() => { setStatusNou(ctx.listaStatusuri(ctx.categorieTask(task)).find((s) => s.baza && s.comportament === 'terminat')); setSugestieTerminat(false) }} className="rounded-md bg-[#1F6E4A] px-3 py-1 font-medium text-white hover:bg-[#185A3C]">Marchează Terminat</button>
            </span>
          </div>
        )}

        {/* responsabil · termen */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] sm:gap-3">
          {camp(et('responsabil', 'Responsabil'), 'responsabil_id', gestioneaza ? (
            <Alegere className={cls('responsabil_id')} value={tm.responsabil_id || ''} onChange={(e) => inDraft({ responsabil_id: e.target.value || null })}>
              {!esteSol && <option value="">— fără responsabil —</option>}
              {optiuniResponsabil(ctx, task).map((a) => <option key={a.id} value={a.id}>{a.id === ctx.me.id ? `Eu (${numeAfisat(a.nume_complet)})` : a.nume_complet}</option>)}
            </Alegere>
          ) : text_(task.responsabil_id ? ctx.nume(task.responsabil_id) : '', 'Fără responsabil'))}
          {camp(et('termen', 'Termen'), 'termen', gestioneaza ? (
            <DataInput className={cls('termen')} value={tm.termen || ''} onChange={(e) => inDraft({ termen: e.target.value || null })} />
          ) : text_(task.termen ? formatData(task.termen) : '', 'Fără termen'))}
        </div>

        {/* prioritate */}
        {camp(et('prioritate', 'Prioritate'), 'prioritate', gestioneaza ? (
          <Segment eticheta="Prioritate" optiuni={['mica', 'medie', 'mare'].map((cod) => ({ cod, nume: TITLU_PRIORITATE[cod] }))} valoare={tm.prioritate} modificat={schimbat('prioritate')} onChange={(v) => inDraft({ prioritate: v })} />
        ) : text_(PRIORITATI.find((x) => x.cod === task.prioritate)?.nume))}

        {/* departament / eveniment */}
        {task.tip === 'eveniment' || (esteSol && task.eveniment_id)
          ? camp(et('eveniment', 'Eveniment'), null, text_(ev ? `${ev.nume} · ${formatData(ev.data)}` : ''))
          : <div className="hidden sm:block">{camp('Departament', null, text_(ctx.grupMap?.[task.grup_id]?.nume, 'Fără departament'))}</div>}

        {/* checklist (nu la taskurile Media) */}
        {!esteSol && (
          <Checklist task={task} ctx={ctx} poateEdita={ctx.poateEditaPasi(task)} poateBifa={ctx.poateBifaPasi(task)} onEroare={setEroare}
            onToateBifate={() => { if (poateStatus && tm.status !== 'terminat') setSugestieTerminat(true) }} />
        )}

        {/* mai multe detalii */}
        <div>
          <button type="button" aria-expanded={detalii} onClick={() => setDetalii((v) => !v)} className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#44464B] hover:text-[#26282D]">
            <span aria-hidden="true" className="text-[#767A82]">{detalii ? '▾' : '▸'}</span> Mai multe detalii
            <span className="hidden font-normal text-[#767A82] sm:inline">· {esteSol ? 'câmpuri, descriere' : 'tag, descriere, link, colaboratori'}</span>
          </button>
          {detalii && (
            <div className="mt-3 space-y-4 rounded-[10px] border border-[#ECEDEF] bg-[#FBFBFC] p-3.5">
              {!esteSol && camp(et('tag', 'Tag'), 'tag', gestioneaza ? (
                <TagPicker ctx={ctx} valoare={tm.tag || ''} onChange={(v) => inDraft({ tag: v })} className={cls('tag')} />
              ) : text_(task.tag))}
              {camp(et('descriere', 'Descriere'), 'descriere', gestioneaza ? (
                <textarea className={cls('descriere')} rows={3} maxLength={4000} value={tm.descriere || ''} onChange={(e) => inDraft({ descriere: e.target.value })} placeholder="Adaugă o descriere…" />
              ) : (task.descriere ? <p className="whitespace-pre-wrap text-[13px] text-[#26282D]">{task.descriere}</p> : text_('')))}
              {(task.date_campuri || []).map((pp) => (
                <div key={pp.cheie}>
                  <span className={labelCls}>{pp.eticheta}</span>
                  <p className="whitespace-pre-wrap text-[13px] text-[#26282D]">{pp.tip === 'link' ? <a href={pp.valoare} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">{pp.valoare}</a> : pp.valoare}</p>
                </div>
              ))}
              {!esteSol && gestioneaza && ctx.campuriCategorie(ctx.categorieTip(task.tip)?.id).some((c) => c.activ) && (
                <button type="button" onClick={() => setEditCampuri(true)} className="text-[13px] font-medium text-[#876B44] hover:underline">Modifică câmpurile suplimentare</button>
              )}
              {!esteSol && camp(et('link_document', 'Link către document'), 'link_document', (
                <span className="flex items-center gap-2">
                  {gestioneaza
                    ? <input className={cls('link_document')} placeholder="https://…" maxLength={500} value={tm.link_document || ''} onChange={(e) => inDraft({ link_document: e.target.value })} />
                    : <span className="min-w-0 flex-1 break-all text-[13px] text-[#26282D]">{task.link_document || <span className="text-[#767A82]">—</span>}</span>}
                  {task.link_document && (
                    <a href={task.link_document} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[13px] text-accent hover:underline">Deschide <ExternalLink size={12} /></a>
                  )}
                </span>
              ))}
              {!esteSol && camp(et('colaboratori', 'Colaboratori'), null, poateColab ? (
                <span className="block">
                  <AngajatiPicker angajati={ctx.angajatiCuAcces.filter((a) => a.id !== tm.responsabil_id)} valoare={colabAfisat} onChange={(noi) => setColabNou(noi)} />
                  {colabNou !== null && <Modificat da />}
                </span>
              ) : text_(colabAfisat.map(ctx.nume).join(', ')))}
            </div>
          )}
        </div>

        {esteSol && (
          <div className="space-y-3">
            <Livrare task={task} ctx={ctx} poate={ctx.poateSchimbaStatus(task) && task.status !== 'anulat'} onEroare={setEroare} />
            {ctx.poateAnula(task) && !ctx.admin && (
              <button type="button" onClick={anuleazaSolicitare} className="rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50">Anulează taskul</button>
            )}
          </div>
        )}

        <p className="text-xs text-[#6B6E75]">Creat de {task.creat_de ? ctx.nume(task.creat_de) : '—'} · {formatDataOra(task.created_at)}</p>

        {eroare && <p role="alert" className="text-sm text-rose-600">{eroare}</p>}

        {(editabil || gestioneaza) && (
          <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEDEF] bg-white/95 px-1 py-3 backdrop-blur">
            <span className="flex items-center gap-3">
              {gestioneaza && (
                <button type="button" onClick={stergeTask} className="hidden items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-rose-600 hover:bg-rose-50 sm:inline-flex">
                  <Trash2 size={14} /> Șterge
                </button>
              )}
              {modificat && <span className="text-[13px] font-medium text-amber-700">Ai modificări nesalvate</span>}
            </span>
            <span className="flex gap-2">
              <button type="button" onClick={renunta} disabled={salvez || !modificat} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">Renunță</button>
              <button type="button" onClick={salveazaTot} disabled={salvez || !modificat} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:bg-[#C9CBD0]">{salvez ? 'Se salvează…' : 'Salvează'}</button>
            </span>
          </div>
        )}
      </div>

      {!discutie && (
        <button type="button" onClick={() => setDiscutie(true)} className="mt-4 flex min-h-[44px] w-full items-center justify-between rounded-[10px] border border-[#E6E7EA] px-3 text-[14px] text-[#26282D]">
          <span>Comentarii ({comentarii.length}) · Istoric</span><span aria-hidden="true" className="text-[#6B6E75]">▸</span>
        </button>
      )}
      {discutie && <div className="mt-6 border-t border-slate-100 pt-4">
        <p className="mb-3 text-sm font-semibold text-slate-800">Comentarii ({comentarii.length})</p>
        <ul className="mb-3 space-y-3">
          {comentarii.map((c) => (
            <li key={c.id} className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span><b className="text-slate-700">{c.autor_id ? ctx.nume(c.autor_id) : '—'}</b> · {formatDataOra(c.created_at)}</span>
                {(c.autor_id === ctx.me.id || ctx.admin) && (
                  <button type="button" onClick={() => stergeComentariu(c.id)} className="text-slate-400 hover:text-rose-600" title="Șterge comentariul">✕</button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800"><TextComentariu ctx={ctx} c={c} /></p>
            </li>
          ))}
          {comentarii.length === 0 && <li className="text-sm text-slate-400">Niciun comentariu încă.</li>}
        </ul>
        <form onSubmit={trimite} className="flex gap-2">
          <CampComentariu ctx={ctx} task={task} text={text} setText={setText} mentiuni={mentiuni} setMentiuni={setMentiuni} />
          <button type="submit" disabled={busy || !text.trim()} className="shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50">
            Trimite
          </button>
        </form>
        <IstoricTask ctx={ctx} task={task} />
      </div>}
      {editCampuri && <EditorCampuri task={task} ctx={ctx} onClose={() => setEditCampuri(false)} onEroare={setEroare} />}
    </Modal>
  )
}
