import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTaskuri } from '../taskuri/TaskuriContext'
import { raportLipsa, useRaportate } from '../../lib/taskuri/raportLipsa'
import { dataScurta } from './date'

// „Evenimentele mele" pentru PM, în meniul lateral antracit (sub lista de tool-uri).
// Se închide singur când un tool e extins (are sub-pagini); se poate deschide oricând din săgeată.
function useSlot(id) {
  const [slot, setSlot] = useState(() => document.getElementById(id))
  useEffect(() => {
    const cauta = () => { const el = document.getElementById(id); setSlot((c) => (c === el ? c : el)) }
    cauta()
    const mo = new MutationObserver(cauta)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [id])
  return slot
}

export default function MeniuEvenimenteleMele({ onNavigate }) {
  const t = useTaskuri()
  const slot = useSlot('hub-extra-slot')
  const [deschis, setDeschis] = useState(false)
  const raportate = useRaportate(!!t?.areRapoarte)
  const ctx = t?.ctx
  const acte = t?.acte

  const evenimente = useMemo(
    () => (ctx?.evenimenteMele || [])
      .map((e) => ({ ...e, comportament: ctx.comportament(e.id) }))
      .filter((e) => ['deschis', 'organizare'].includes(e.comportament))
      .sort((a, b) => (a.data || '').localeCompare(b.data || '')),
    [ctx]
  )
  const faraRaport = useMemo(() => (ctx?.evenimenteMele || []).filter((e) => raportLipsa(e, ctx, raportate)), [ctx, raportate])
  const progres = useMemo(() => {
    const p = {}
    for (const x of ctx?.taskuri || []) {
      if (!x.eveniment_id || x.tip === 'solicitare' || x.status === 'anulat') continue
      const r = (p[x.eveniment_id] ||= { total: 0, gata: 0 })
      r.total++
      if (x.status === 'terminat') r.gata++
    }
    return p
  }, [ctx])

  if (!slot || !ctx || (evenimente.length === 0 && faraRaport.length === 0)) return null
  const nr = evenimente.length + faraRaport.length

  return createPortal(
    <section aria-label="Evenimentele mele" className="mt-3 border-t border-[#3A3D44] pt-2">
      <button type="button" onClick={() => setDeschis((d) => !d)} aria-expanded={deschis} className="flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-xs text-[#8F8C85] hover:bg-[#33363C]">
        <span>Evenimentele mele</span>
        <span className="flex items-center gap-2">
          <span className="rounded-[4px] border border-[#4E5053] px-1.5 py-px text-[10px]">PM · {nr}</span>
          <span aria-hidden="true">{deschis ? '▾' : '▸'}</span>
        </span>
      </button>
      {deschis && (
        <div className="mt-1 flex flex-col gap-1.5 px-1">
          {evenimente.map((e) => {
            const p = progres[e.id] || { total: 0, gata: 0 }
            const st = ctx.statusuri?.find((s) => s.cod === e.status)
            const organizare = e.comportament === 'organizare'
            return (
              <div key={e.id} className="rounded-[7px] bg-[#2F3238] p-2.5">
                <button type="button" onClick={() => onNavigate('evenimente')} className="block w-full truncate text-left text-[13px] font-medium text-white hover:underline" title={e.nume}>{e.nume}</button>
                <div className="mt-0.5 text-[11px] text-[#A8A59D]">{e.data ? dataScurta(e.data) : ''}{e.localitate ? ` · ${e.localitate}` : ''} · {st?.nume || e.status}</div>
                {organizare ? (
                  <div className="mt-1.5">
                    <div className="h-1 overflow-hidden rounded-full bg-[#44464B]"><div className="h-1 rounded-full bg-[#BDA167]" style={{ width: `${p.total ? Math.round((p.gata / p.total) * 100) : 0}%` }} /></div>
                    <div className="mt-1 text-[11px] text-[#A8A59D]">{p.gata} din {p.total} taskuri finalizate</div>
                  </div>
                ) : (
                  <button type="button" onClick={() => acte?.checklist('start', e)} className="mt-1.5 w-full rounded-[6px] bg-[#3A3D44] px-2 py-1.5 text-[12px] font-medium text-white hover:bg-[#4A4D55]">Trece în „În organizare”</button>
                )}
              </div>
            )
          })}
          {faraRaport.map((e) => (
            <a key={e.id} href={`/rapoarte/?postev=${e.id}`} className="block rounded-[7px] bg-[#3A3326] p-2.5 no-underline hover:bg-[#443C2C]">
              <div className="truncate text-[13px] font-medium text-white" title={e.nume}>{e.nume}</div>
              <div className="mt-0.5 text-[11px] text-[#D9BE86]">Raport lipsă · completează raportul →</div>
            </a>
          ))}
          <button type="button" onClick={() => onNavigate('evenimente')} className="px-2.5 py-1.5 text-left text-[12px] text-[#CFCBC1] hover:underline">Vezi toate evenimentele mele →</button>
        </div>
      )}
    </section>,
    slot
  )
}
