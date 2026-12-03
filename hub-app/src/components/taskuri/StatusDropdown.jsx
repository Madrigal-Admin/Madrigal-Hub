import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { STATUSURI } from '../../lib/taskuri/ui'

const PUNCT = { de_facut: '#A0A3AA', in_lucru: '#F0A53A', terminat: '#1F8A5B', anulat: '#C4352B' }
const CLS = {
  de_facut: 'bg-[#F0F0F2] text-[#44464B]',
  in_lucru: 'bg-[#FFF1D6] text-[#8A5A0B]',
  terminat: 'bg-[#E4F5EC] text-[#217A4B]',
  anulat: 'bg-[#FDE9E7] text-[#C4352B]',
}

// Butonul de status dintr-o listă: la click se deschide meniul cu statusurile posibile.
// Dacă nu ai dreptul să schimbi statusul, apare doar eticheta.
export default function StatusDropdown({ status, poate, poateAnula, onChange, compact = false }) {
  const [deschis, setDeschis] = useState(false)
  const [poz, setPoz] = useState(null)
  const buton = useRef(null)
  const nume = STATUSURI.find((s) => s.cod === status)?.nume || status
  const marime = compact ? 'h-6 min-w-[92px] px-2 text-xs' : 'min-h-[40px] px-3 text-xs sm:min-h-[30px]'
  const eticheta = `inline-flex items-center justify-center gap-1 rounded-[5px] font-medium ${CLS[status]} ${marime}`

  useLayoutEffect(() => {
    if (!deschis || !buton.current) return
    const r = buton.current.getBoundingClientRect()
    const sus = r.bottom + 190 > window.innerHeight && r.top > 190
    setPoz({ left: Math.min(r.left, window.innerWidth - 176), top: sus ? undefined : r.bottom + 4, bottom: sus ? window.innerHeight - r.top + 4 : undefined })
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

  const punct = <i aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: PUNCT[status] }} />
  if (!poate) return <span className={eticheta}>{punct}{nume}</span>

  const optiuni = STATUSURI.filter((s) => s.cod !== 'anulat' || poateAnula || status === 'anulat')
  return (
    <>
      <button ref={buton} type="button" aria-haspopup="listbox" aria-expanded={deschis} onClick={(e) => { e.stopPropagation(); setDeschis((d) => !d) }} className={`${eticheta} hover:brightness-95 focus-ring`} title="Schimbă statusul">
        {punct}{nume} <ChevronDown size={12} aria-hidden="true" />
      </button>
      {deschis && poz && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setDeschis(false)} />
          <ul role="listbox" style={poz} className="fixed z-[61] w-44 overflow-hidden rounded-xl border border-[#E5E6E8] bg-white py-1 shadow-lg">
            {optiuni.map((s) => (
              <li key={s.cod}>
                <button
                  type="button"
                  role="option"
                  aria-selected={s.cod === status}
                  onClick={() => { setDeschis(false); if (s.cod !== status) onChange(s.cod) }}
                  className="flex min-h-[40px] w-full items-center gap-2 px-3 text-left text-sm font-medium text-[#26282D] hover:bg-[#F8F8F9]"
                >
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PUNCT[s.cod] }} />
                  <span className="flex-1">{s.nume}</span>
                  {s.cod === status && <Check size={15} className="text-accent" />}
                </button>
              </li>
            ))}
          </ul>
        </>,
        document.body
      )}
    </>
  )
}
