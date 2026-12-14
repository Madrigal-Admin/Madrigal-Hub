import { useRef, useState } from 'react'
import { PRIORITATI, PRIORITATE_DUPA_COD, esteIntarziat, formatData, formatTermen } from '../../lib/taskuri/ui'
import { actualizeaza, optiuniResponsabil } from '../../lib/taskuri/editare'
import TagPicker, { normalizeazaTag } from './TagPicker'
import { Avatar, numeAfisat } from '../../lib/taskuri/persoane'
import { propune } from '../../lib/taskuri/undo'
import DataInput from '@shared/DataInput'
import Alegere from '@shared/Alegere'

const PUNCT = { mare: '#C4352B', medie: '#C77700', mica: '#767A82' }
const camp = 'w-full rounded-md border border-[#767A82] bg-white px-2 py-1 text-[13px] text-[#26282D] focus:border-accent focus:outline-none'

// O valoare dintr-un task care devine câmp de editare la click (dacă `poate`).
// tip: titlu | data | prioritate | responsabil | tag | link
// onDraft (opțional): în fereastra taskului modificarea nu se salvează pe loc, ci se trimite aici și se salvează la butonul „Salvează”.
export default function CelulaEditabila({ tip, task, ctx, poate, onEroare, clasa = '', onDraft, scurt = false }) {
  const [edit, setEdit] = useState(false)
  const [busy, setBusy] = useState(false)
  const gata = useRef(false)

  const nume = task.responsabil_id ? ctx.nume(task.responsabil_id) : ''
  const afisare = {
    titlu: <span>{task.titlu}</span>,
    data: <span className={esteIntarziat(task) ? 'font-bold text-[#C4352B]' : ''}>{task.termen ? (scurt ? formatTermen(task.termen) : formatData(task.termen)) : '—'}</span>,
    // în liste se evidențiază doar „Mare"; Medie și Mică sunt text discret
    prioritate: scurt ? (
      task.prioritate === 'mare'
        ? <span className="font-medium text-[#C4352B]"><span aria-hidden="true">▲ </span>Mare</span>
        : <span className="text-[#6B6E75]">{PRIORITATE_DUPA_COD[task.prioritate]?.nume}</span>
    ) : (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-2 rounded-full" style={{ background: PUNCT[task.prioritate] }} />
        {PRIORITATE_DUPA_COD[task.prioritate]?.nume}
      </span>
    ),
    responsabil: nume ? (scurt ? <span title={nume} className="flex min-w-0 items-center gap-1.5"><Avatar nume={nume} /><span className="truncate">{numeAfisat(nume)}</span></span> : <span>{nume}</span>) : <span className="text-[#767A82]">{scurt ? '—' : 'Fără responsabil'}</span>,
    tag: task.tag ? <span className="rounded-[4px] bg-[#F0F0F2] px-1.5 py-0.5 text-[11px] text-[#44464B]">{task.tag}</span> : <span className="text-[#767A82]">—</span>,
    link: task.link_document ? <span className="break-all text-accent">{task.link_document}</span> : <span className="text-[#767A82]">—</span>,
  }[tip]

  if (!poate) return <span className={`min-w-0 ${clasa}`}>{afisare}</span>

  async function salveaza(patch) {
    if (gata.current) return
    gata.current = true
    if (onDraft) {
      onDraft(patch)
      setEdit(false)
      setTimeout(() => { gata.current = false }, 0)
      return
    }
    setBusy(true)
    onEroare?.('')
    const vechi = Object.fromEntries(Object.keys(patch).map((k) => [k, task[k] ?? null]))
    const err = await actualizeaza(task.id, patch)
    if (err) onEroare?.(err)
    else {
      await ctx.reload()
      propune({
        mesaj: `Modificare salvată la „${task.titlu.length > 40 ? `${task.titlu.slice(0, 40)}…` : task.titlu}"`,
        anuleaza: async () => { const e = await actualizeaza(task.id, vechi); await ctx.reload(); return e },
      })
    }
    setBusy(false)
    setEdit(false)
    gata.current = false
  }
  const renunta = () => { gata.current = true; setEdit(false); setTimeout(() => { gata.current = false }, 0) }
  const tasta = (e) => { if (e.key === 'Escape') { e.stopPropagation(); renunta() } }

  if (!edit) {
    return (
      <button type="button" onClick={(e) => { e.stopPropagation(); setEdit(true) }} title="Click pentru a modifica" className={`-mx-1.5 min-w-0 max-w-full rounded-md px-1.5 py-0.5 text-left hover:bg-[#EEEFF1] hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#DFE0E3] ${clasa}`}>
        {afisare}
      </button>
    )
  }

  const comun = { autoFocus: true, disabled: busy, onKeyDown: tasta, onClick: (e) => e.stopPropagation() }
  if (tip === 'data') {
    // Se salvează la Enter, la alegerea din calendar sau la ieșirea din câmp (nu la fiecare cifră tastată).
    const comite = (v) => { if (v === (task.termen || '')) return; salveaza({ termen: v || null }) }
    return <DataInput className={camp} defaultValue={task.termen || ''} {...comun} onCommit={comite} onBlur={renunta} />
  }
  if (tip === 'prioritate') {
    return (
      <Alegere className={camp} deschisInitial defaultValue={task.prioritate} {...comun} onChange={(e) => salveaza({ prioritate: e.target.value })} onBlur={renunta}>
        {PRIORITATI.map((p) => <option key={p.cod} value={p.cod}>{p.nume}</option>)}
      </Alegere>
    )
  }
  if (tip === 'responsabil') {
    return (
      <Alegere className={camp} deschisInitial defaultValue={task.responsabil_id || ''} {...comun} onChange={(e) => salveaza({ responsabil_id: e.target.value || null })} onBlur={renunta}>
        <option value="">— fără responsabil —</option>
        {optiuniResponsabil(ctx, task).map((a) => <option key={a.id} value={a.id}>{a.nume_complet}</option>)}
      </Alegere>
    )
  }
  if (tip === 'tag') {
    return <TagEdit ctx={ctx} task={task} camp={camp} disabled={busy} salveaza={salveaza} renunta={renunta} onEroare={onEroare} />
  }
  // titlu, link: text pe o linie, se salvează la Enter sau la părăsirea câmpului
  const camp_ = tip === 'titlu' ? 'titlu' : 'link_document'
  const comite = (v) => {
    const nou = v.trim()
    if (tip === 'titlu' && !nou) { onEroare?.('Titlul nu poate fi gol.'); return renunta() }
    if (tip === 'link' && nou && !/^https?:\/\/\S+$/i.test(nou)) { onEroare?.('Linkul trebuie să înceapă cu http:// sau https://.'); return renunta() }
    if (nou === (task[camp_] || '')) return renunta()
    salveaza({ [camp_]: nou || null })
  }
  return (
    <input className={`${camp} ${tip === 'titlu' ? 'text-base font-semibold' : ''}`} defaultValue={task[camp_] || ''} maxLength={tip === 'titlu' ? 200 : 500} {...comun}
      onKeyDown={(e) => { if (e.key === 'Enter') comite(e.currentTarget.value); else tasta(e) }}
      onBlur={(e) => comite(e.currentTarget.value)} />
  )
}

// Editare tag direct în listă: alegi din lista tagurilor sau scrii unul nou; se salvează la alegere, Enter sau la ieșirea din câmp.
function TagEdit({ ctx, task, camp, disabled, salveaza, renunta, onEroare }) {
  const [v, setV] = useState(task.tag || '')
  const comite = (val) => {
    const { tag: nou, eroare } = normalizeazaTag(ctx, val)
    if (eroare) { onEroare?.(eroare); return renunta() }
    if (nou === (task.tag || '')) return renunta()
    salveaza({ tag: nou || null })
  }
  return (
    <TagPicker ctx={ctx} valoare={v} onChange={setV} plutitor autoFocus disabled={disabled} className={camp} placeholder="Alege sau scrie un tag" ariaLabel="Tag" onAlege={comite} onEnter={comite} onBlur={comite} onEsc={renunta} />
  )
}
