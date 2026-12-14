import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { culoareStatus } from '../../lib/taskuri/statusuri'
import { useInchideLaInapoi } from '@shared/inapoi'

// Eticheta unui status (culoare + punct + nume), aceeași peste tot: liste, fereastra taskului, Setări › Statusuri
export function EtichetaStatus({ status, className = 'h-6 px-2 text-xs' }) {
  const c = culoareStatus(status)
  return (
    <span className={`inline-flex max-w-full items-center justify-center gap-1 rounded-[5px] font-medium ${className}`} style={{ backgroundColor: c.fond, color: c.text }}>
      <i aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.punct }} />
      <span className="truncate">{status.nume}</span>
    </span>
  )
}

// Butonul de status dintr-o listă: la click se deschide meniul cu statusurile tipului de task (Setări taskuri › Statusuri).
// Dacă nu ai dreptul să schimbi statusul, apare doar eticheta. onChange primește statusul ales (rândul din listă).
export default function StatusDropdown({ task, ctx, poate, poateAnula, onChange, compact = false, pastila = false, onDeschide }) {
  const [deschis, setDeschis] = useState(false)
  const [poz, setPoz] = useState(null)
  const buton = useRef(null)
  useInchideLaInapoi(deschis, () => setDeschis(false))
  const ales = ctx.statusTask(task)
  const c = culoareStatus(ales)
  // pastila: varianta de pe telefon (sub titlu), cu zonă de atingere mărită
  const marime = pastila ? 'h-7 px-2.5 text-[12px] font-semibold' : compact ? 'h-6 min-w-[92px] px-2 text-xs' : 'min-h-[40px] px-3 text-xs sm:min-h-[30px]'
  const eticheta = `inline-flex max-w-full items-center justify-center gap-1 rounded-[5px] font-medium ${marime}`
  const stil = { backgroundColor: c.fond, color: c.text }

  useLayoutEffect(() => {
    if (!deschis || !buton.current) return
    const r = buton.current.getBoundingClientRect()
    const sus = r.bottom + 330 > window.innerHeight && r.top > 330
    setPoz({ left: Math.min(r.left, window.innerWidth - 216), top: sus ? undefined : r.bottom + 4, bottom: sus ? window.innerHeight - r.top + 4 : undefined })
  }, [deschis])

  useEffect(() => {
    if (!deschis) return
    const inchide = () => setDeschis(false)
    const tasta = (e) => e.key === 'Escape' && (e.stopPropagation(), setDeschis(false))
    window.addEventListener('scroll', inchide, true)
    window.addEventListener('resize', inchide)
    window.addEventListener('keydown', tasta, true)
    return () => {
      window.removeEventListener('scroll', inchide, true)
      window.removeEventListener('resize', inchide)
      window.removeEventListener('keydown', tasta, true)
    }
  }, [deschis])

  const punct = <i aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.punct }} />
  const nume = <span className="truncate">{ales.nume}</span>
  if (!poate) return <EtichetaStatus status={ales} className={marime} />

  const optiuni = ctx.optiuniStatus(task).filter((s) => s.comportament !== 'anulat' || poateAnula || ales.comportament === 'anulat')
  const esteAles = (s) => s === ales || (s.id && s.id === ales.id)
  return (
    <>
      <button ref={buton} type="button" aria-haspopup="listbox" aria-expanded={deschis} onClick={(e) => { e.stopPropagation(); setDeschis((d) => !d) }} style={stil} className={`${eticheta} hover:brightness-95 focus-ring ${pastila ? 'relative before:absolute before:-inset-2 before:content-[\'\']' : ''}`} title={`${ales.nume} · schimbă statusul`} aria-label={`Status: ${ales.nume}. Atinge ca să schimbi`}>
        {punct}{nume} <ChevronDown size={12} aria-hidden="true" />
      </button>
      {deschis && poz && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setDeschis(false)} />
          <ul role="listbox" style={poz} className="fixed z-[61] max-h-[320px] w-52 overflow-y-auto rounded-xl border border-[#E5E6E8] bg-white py-1 shadow-lg">
            {optiuni.map((s) => (
              <li key={s.id || s.comportament}>
                <button
                  type="button"
                  role="option"
                  aria-selected={esteAles(s)}
                  onClick={() => { setDeschis(false); if (!esteAles(s)) onChange(s) }}
                  className="flex min-h-[40px] w-full items-center gap-2 px-3 text-left text-sm font-medium text-[#26282D] hover:bg-[#F8F8F9]"
                >
                  <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: culoareStatus(s).punct }} />
                  <span className="min-w-0 flex-1 truncate">{s.nume}</span>
                  {esteAles(s) && <Check size={15} className="shrink-0 text-accent" />}
                </button>
              </li>
            ))}
            {onDeschide && (
              <li className="mt-1 border-t border-[#F0F0F2] pt-1">
                <button type="button" onClick={() => { setDeschis(false); onDeschide() }} className="flex min-h-[40px] w-full items-center px-3 text-left text-sm text-[#26282D] hover:bg-[#F8F8F9]">Deschide taskul</button>
              </li>
            )}
          </ul>
        </>,
        document.body
      )}
    </>
  )
}
