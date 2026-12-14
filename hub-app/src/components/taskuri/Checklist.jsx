import { useEffect, useRef, useState } from 'react'
import { GripVertical, X } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { mesajEroare } from '../../lib/taskuri/ui'

// Progres „☑ 2/5” lângă titlu, în liste (doar dacă taskul are pași).
export function ProgresPasi({ ctx, t }) {
  const p = ctx.progresPasi?.(t)
  if (!p) return null
  const gata = p.gata === p.total
  return (
    <span title={`Checklist: ${p.gata} din ${p.total} pași bifați`} className={`inline-flex shrink-0 items-center gap-1 text-[12px] ${gata ? 'text-[#1F6E4A]' : 'text-[#6B6E75]'}`}>
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="m8 12 3 3 5-6" /></svg>
      <span className="sr-only">Checklist </span>{p.gata}/{p.total}
    </span>
  )
}

// Checklist în fereastra taskului. Modificările se salvează pe loc (ca un comentariu), nu prin butonul „Salvează”.
// poateEdita: adaugă / redenumește / reordonează / șterge. poateBifa: bifează / debifează.
export default function Checklist({ task, ctx, poateEdita, poateBifa, onToateBifate, onEroare }) {
  const dinCtx = ctx.pasiDupaTask?.[task.id]
  const [pasi, setPasi] = useState(() => dinCtx || [])
  const [nou, setNou] = useState('')
  const [busy, setBusy] = useState(false)
  const [editId, setEditId] = useState(null)
  const [trag, setTrag] = useState(null)
  const inputRef = useRef(null)
  useEffect(() => { setPasi(dinCtx || []) }, [dinCtx])

  if (!pasi.length && !poateEdita) return null
  const gata = pasi.filter((p) => p.bifat).length

  const greseala = (err, implicit) => { onEroare?.(mesajEroare(err, implicit)); ctx.reload() }

  async function adauga() {
    const text = nou.trim()
    if (!text || busy) return
    setBusy(true)
    onEroare?.('')
    const ordine = (pasi.reduce((m, p) => Math.max(m, p.ordine || 0), 0) || 0) + 1
    const { data, error } = await supabase.from('tsk_task_pasi').insert({ task_id: task.id, text: text.slice(0, 300), ordine }).select('*').single()
    setBusy(false)
    if (error) return greseala(error, 'Nu am putut adăuga pasul.')
    setPasi((l) => [...l, data])
    setNou('')
    inputRef.current?.focus()
    ctx.reload()
  }

  async function bifeaza(p) {
    const val = !p.bifat
    const dupa = pasi.map((x) => (x.id === p.id ? { ...x, bifat: val, bifat_de: val ? ctx.me.id : null, bifat_la: val ? new Date().toISOString() : null } : x))
    setPasi(dupa)
    onEroare?.('')
    const { error } = await supabase.rpc('tsk_bifeaza_pas', { p_pas: p.id, p_bifat: val })
    if (error) return greseala(error, 'Nu am putut bifa pasul.')
    if (val && dupa.length && dupa.every((x) => x.bifat)) onToateBifate?.()
    ctx.reload()
  }

  async function redenumeste(p, text) {
    setEditId(null)
    const t = text.trim()
    if (!t || t === p.text) return
    setPasi((l) => l.map((x) => (x.id === p.id ? { ...x, text: t } : x)))
    const { error } = await supabase.from('tsk_task_pasi').update({ text: t.slice(0, 300) }).eq('id', p.id)
    if (error) return greseala(error, 'Nu am putut redenumi pasul.')
    ctx.reload()
  }

  async function sterge(p) {
    setPasi((l) => l.filter((x) => x.id !== p.id))
    const { error } = await supabase.from('tsk_task_pasi').delete().eq('id', p.id)
    if (error) return greseala(error, 'Nu am putut șterge pasul.')
    ctx.reload()
  }

  async function muta(deLa, la) {
    if (la < 0 || la >= pasi.length || deLa === la) return
    const l = [...pasi]
    const [x] = l.splice(deLa, 1)
    l.splice(la, 0, x)
    setPasi(l.map((p, i) => ({ ...p, ordine: i + 1 })))
    const { error } = await supabase.rpc('tsk_reordoneaza_pasi', { p_task: task.id, p_ids: l.map((p) => p.id) })
    if (error) return greseala(error, 'Nu am putut schimba ordinea.')
    ctx.reload()
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <span className="text-xs text-[#6B6E75]">Checklist</span>
        {pasi.length > 0 && (
          <>
            <span className="text-xs font-medium text-[#26282D]">{gata}/{pasi.length}</span>
            <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-[#ECEDEF]">
              <span className="block h-full rounded-full bg-[#2F8F5B]" style={{ width: `${(gata / pasi.length) * 100}%` }} />
            </span>
          </>
        )}
      </div>
      <ul className="divide-y divide-[#F0F0F2] rounded-[8px] border border-[#DFE0E3] bg-white">
        {pasi.map((p, i) => (
          <li
            key={p.id}
            draggable={poateEdita && editId !== p.id}
            onDragStart={() => setTrag(i)}
            onDragOver={(e) => { if (trag !== null) e.preventDefault() }}
            onDrop={(e) => { e.preventDefault(); if (trag !== null) muta(trag, i); setTrag(null) }}
            onDragEnd={() => setTrag(null)}
            className={`group flex min-h-[40px] items-center gap-2 px-2.5 ${trag === i ? 'opacity-50' : ''}`}
          >
            {poateEdita && (
              <button
                type="button"
                aria-label={`Mută pasul „${p.text}” (săgeți sus/jos)`}
                title="Trage ca să schimbi ordinea (sau săgeți sus/jos)"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') { e.preventDefault(); muta(i, i - 1) }
                  if (e.key === 'ArrowDown') { e.preventDefault(); muta(i, i + 1) }
                }}
                className="cursor-grab rounded p-0.5 text-[#A0A3AA] hover:text-[#44464B] focus:text-[#44464B]"
              >
                <GripVertical size={14} />
              </button>
            )}
            <input
              type="checkbox"
              checked={!!p.bifat}
              disabled={!poateBifa}
              onChange={() => bifeaza(p)}
              aria-label={`Bifează „${p.text}”`}
              className="h-4 w-4 shrink-0 accent-[#26282D]"
            />
            {editId === p.id ? (
              <input
                autoFocus
                defaultValue={p.text}
                maxLength={300}
                onBlur={(e) => redenumeste(p, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); redenumeste(p, e.currentTarget.value) }
                  if (e.key === 'Escape') { e.stopPropagation(); setEditId(null) }
                }}
                className="min-h-[30px] w-full rounded-md border border-[#DFE0E3] px-2 text-[13px] focus:border-[#26282D] focus:outline-none"
              />
            ) : (
              <span className="min-w-0 flex-1">
                {poateEdita ? (
                  <button type="button" onClick={() => setEditId(p.id)} title="Click pentru a redenumi" className={`w-full text-left text-[13px] ${p.bifat ? 'text-[#767A82] line-through' : 'text-[#26282D]'}`}>{p.text}</button>
                ) : (
                  <span className={`text-[13px] ${p.bifat ? 'text-[#767A82] line-through' : 'text-[#26282D]'}`}>{p.text}</span>
                )}
                {p.bifat && p.bifat_de && <span className="block text-[11px] text-[#767A82]">bifat de {ctx.nume(p.bifat_de)}</span>}
              </span>
            )}
            {poateEdita && editId !== p.id && (
              <button type="button" onClick={() => sterge(p)} aria-label={`Șterge pasul „${p.text}”`} className="rounded p-1 text-[#A0A3AA] opacity-60 hover:bg-[#FBECEB] hover:text-[#C4352B] group-hover:opacity-100 focus:opacity-100">
                <X size={14} />
              </button>
            )}
          </li>
        ))}
        {poateEdita && (
          <li className="flex min-h-[40px] items-center gap-2 px-2.5">
            <span aria-hidden="true" className="w-5 text-center text-[15px] text-[#767A82]">+</span>
            <input
              ref={inputRef}
              value={nou}
              disabled={busy}
              maxLength={300}
              onChange={(e) => setNou(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adauga() } }}
              placeholder="Adaugă un pas… scrie și apasă Enter"
              aria-label="Adaugă un pas în checklist"
              className="min-h-[32px] w-full bg-transparent text-[13px] text-[#26282D] placeholder:text-[#767A82] focus:outline-none"
            />
          </li>
        )}
      </ul>
    </div>
  )
}

// Checklist la crearea unui task: doar o listă de texte, salvată după ce se creează taskul.
export function ChecklistNou({ pasi, setPasi, eticheta = 'Checklist' }) {
  const [nou, setNou] = useState('')
  const adauga = () => {
    const t = nou.trim()
    if (!t) return
    setPasi([...pasi, t.slice(0, 300)])
    setNou('')
  }
  return (
    <div>
      <span className="mb-1 block text-xs text-[#6B6E75]">{eticheta} (opțional)</span>
      <ul className="divide-y divide-[#F0F0F2] rounded-[8px] border border-[#DFE0E3] bg-white">
        {pasi.map((p, i) => (
          <li key={`${i}-${p}`} className="flex min-h-[38px] items-center gap-2 px-2.5">
            <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-[3px] border border-[#B9BCC2]" />
            <span className="min-w-0 flex-1 text-[13px] text-[#26282D]">{p}</span>
            <button type="button" onClick={() => setPasi(pasi.filter((_, j) => j !== i))} aria-label={`Scoate pasul „${p}”`} className="rounded p-1 text-[#A0A3AA] hover:bg-[#FBECEB] hover:text-[#C4352B]"><X size={14} /></button>
          </li>
        ))}
        <li className="flex min-h-[38px] items-center gap-2 px-2.5">
          <span aria-hidden="true" className="w-4 text-center text-[15px] text-[#767A82]">+</span>
          <input
            value={nou}
            maxLength={300}
            onChange={(e) => setNou(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); adauga() } }}
            onBlur={adauga}
            placeholder="Adaugă un pas… scrie și apasă Enter"
            aria-label="Adaugă un pas în checklist"
            className="min-h-[32px] w-full bg-transparent text-[13px] text-[#26282D] placeholder:text-[#767A82] focus:outline-none"
          />
        </li>
      </ul>
    </div>
  )
}
