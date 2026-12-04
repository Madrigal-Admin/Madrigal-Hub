import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTaskuri } from '../taskuri/TaskuriContext'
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
  const ctx = t?.ctx

  const evenimente = useMemo(
    () => (ctx?.evenimenteMele || [])
      .map((e) => ({ ...e, comportament: ctx.comportament(e.id) }))
      .filter((e) => ['deschis', 'organizare'].includes(e.comportament))
      .sort((a, b) => (a.data || '').localeCompare(b.data || '')),
    [ctx]
  )
  // În meniu: doar evenimentele nefinalizate (deschise sau în organizare). Rapoartele lipsă rămân în pagina Evenimentele mele.
  if (!slot || !ctx || evenimente.length === 0) return null
  const nr = evenimente.length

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
        <div className="mt-1 px-1">
          {/* cel mult 3 evenimente vizibile (~54px fiecare), restul prin derulare */}
          <div className="flex max-h-[172px] flex-col gap-1.5 overflow-y-auto pr-0.5">
            {evenimente.map((e) => {
              const st = ctx.statusuri?.find((s) => s.cod === e.status)
              return (
                <button key={e.id} type="button" onClick={() => onNavigate('evenimente')} title={e.nume} className="block w-full shrink-0 rounded-[7px] bg-[#2F3238] px-2.5 py-2 text-left hover:bg-[#3A3D44]">
                  <span className="block truncate text-[13px] font-medium text-white">{e.nume}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-[#A8A59D]">{e.data ? dataScurta(e.data) : ''}{e.localitate ? ` · ${e.localitate}` : ''} · {st?.nume || e.status}</span>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => onNavigate('evenimente')} className="px-1.5 py-2 text-left text-[12px] text-[#CFCBC1] hover:underline">Vezi toate evenimentele mele →</button>
        </div>
      )}
    </section>,
    slot
  )
}
