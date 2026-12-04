import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icons'

// Sub-meniul tool-ului, comun tuturor tool-urilor (același aspect peste tot).
// grupuri: [{ titlu?: 'Rapoarte', items: [{ key, label, icon?, badge? }] }]
// Pe ecrane late se desenează în meniul antracit din stânga (sub tool-ul activ), prin „portal" în #hub-subnav-slot,
// creat de antetul comun. Pe telefon rămâne o bandă orizontală de „chip-uri" derulabilă, sub antet.

function useSlot(id) {
  const [slot, setSlot] = useState(() => (typeof document === 'undefined' ? null : document.getElementById(id)))
  useEffect(() => {
    const cauta = () => { const el = document.getElementById(id); setSlot((cur) => (cur === el ? cur : el)) }
    cauta()
    const mo = new MutationObserver(cauta)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [id])
  return slot
}

// Ținem minte ultimul sub-meniu al fiecărui tool (în sesiune), ca ecranul de încărcare să-l deseneze identic, de la început.
const cheieCache = () => `hub-subnav:${window.location.pathname.split('/')[1] || ''}`
const CLASA_ITEM = 'flex w-full items-center rounded-[7px] px-2.5 py-[7px] text-left text-[13px]'

export function SubmeniuDinCache({ rezerva }) {
  let c = null
  try { c = JSON.parse(sessionStorage.getItem(cheieCache())) } catch { /* ignorăm */ }
  if (!c || !Array.isArray(c.grupuri) || !c.grupuri.some((g) => g.items?.length > 0)) return rezerva
  return (
    <nav aria-hidden="true" className="flex flex-col gap-0.5">
      {c.grupuri.map((g, gi) => (
        <div key={g.titlu || gi} className="flex flex-col gap-0.5">
          {g.titlu && <p className="px-2.5 pb-0.5 pt-2 text-[10px] uppercase tracking-[0.6px] text-[#8F8C85]">{g.titlu}</p>}
          {g.items.map((s) => (
            <div key={s.key} className={`${CLASA_ITEM} ${c.activ === s.key ? 'bg-[#3A3D44] font-medium text-white' : 'text-[#CFCBC1]'}`}><span>{s.label}</span></div>
          ))}
        </div>
      ))}
    </nav>
  )
}

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#876B44]'

export default function SidebarNav({ grupuri, activ, onSelect, ariaLabel = 'Meniul tool-ului' }) {
  const slot = useSlot('hub-subnav-slot')

  useEffect(() => {
    if (!grupuri.some((g) => g.items.length > 0)) return // nu suprascriem un cache bun cu un meniu gol
    try {
      sessionStorage.setItem(cheieCache(), JSON.stringify({
        activ,
        grupuri: grupuri.map((g) => ({ titlu: g.titlu || null, items: g.items.map((s) => ({ key: s.key, label: s.label })) })),
      }))
    } catch { /* fără cache, nu e grav */ }
  }, [grupuri, activ])

  const desktop = (
    <nav aria-label={ariaLabel} className="flex flex-col gap-0.5">
      {grupuri.map((g, gi) => (
        <div key={g.titlu || gi} className="flex flex-col gap-0.5">
          {g.titlu && <p className="px-2.5 pb-0.5 pt-2 text-[10px] uppercase tracking-[0.6px] text-[#8F8C85]">{g.titlu}</p>}
          {g.items.map((s) => {
            const on = activ === s.key
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onSelect(s.key)}
                aria-current={on ? 'page' : undefined}
                className={`flex w-full items-center rounded-[7px] px-2.5 py-[7px] text-left text-[13px] transition-colors ${FOCUS.replace('#876B44', '#BDA167')} ${on ? 'bg-[#3A3D44] font-medium text-white' : 'text-[#CFCBC1] hover:bg-[#33363C]'}`}
              >
                <span>{s.label}</span>
                {s.badge > 0 && <span className="ml-auto rounded-full bg-[#C4352B] px-1.5 text-[10px] font-medium leading-4 text-white">{s.badge}</span>}
              </button>
            )
          })}
        </div>
      ))}
    </nav>
  )

  return (
    <>
      <div className="border-b border-[#E5E6E8] bg-white md:hidden">
        <nav aria-label={ariaLabel} className="flex gap-1 overflow-x-auto p-2">
          {grupuri.flatMap((g) => g.items).map((s) => {
            const on = activ === s.key
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onSelect(s.key)}
                aria-current={on ? 'page' : undefined}
                className={`flex items-center gap-2 whitespace-nowrap rounded-[7px] px-3 py-2 text-left text-[13px] ${FOCUS} ${on ? 'bg-[#26282D] font-medium text-white' : 'text-[#6B6E75] hover:bg-[#F4F4F5]'}`}
              >
                {s.icon && <Icon name={s.icon} size={15} strokeWidth={on ? 2.1 : 1.8} />}
                <span>{s.label}</span>
                {s.badge > 0 && <span className="ml-1 rounded-full bg-[#C4352B] px-1.5 text-[10px] font-medium leading-4 text-white">{s.badge}</span>}
              </button>
            )
          })}
        </nav>
      </div>
      {slot && createPortal(desktop, slot)}
    </>
  )
}
