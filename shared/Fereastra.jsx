import { useEffect } from 'react'
import Icon from './Icons'
import { InchideLaInapoi } from './inapoi'

/**
 * (Mutată din HR în shared în dec 2026, ca toate tool-urile să folosească aceeași fereastră.)
 * Fereastra plutitoare standard a Hub-ului (pop-up): fundal întunecat, colțuri rotunjite, nu ocupă tot ecranul pe telefon.
 * Esc / X / click pe fundal / Back o închid (Esc nu o închide dacă o listă `Alegere` e deschisă: atunci închide doar lista).
 * `children` = corpul (derulează); `subsol` = rândul de butoane de jos (rămâne vizibil).
 */
export default function Fereastra({ titlu, supratitlu, subtitlu, ariaLabel, onClose, latime = 'max-w-[560px]', children, subsol }) {
  useEffect(() => {
    const tasta = (e) => e.key === 'Escape' && !document.querySelector('[data-alegere-lista]') && onClose()
    window.addEventListener('keydown', tasta)
    return () => window.removeEventListener('keydown', tasta)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <InchideLaInapoi onInchide={onClose} />
      <div role="dialog" aria-label={ariaLabel || titlu} className={`flex max-h-[92vh] w-full ${latime} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <div className="flex flex-none items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {supratitlu && <p className="text-xs text-slate-500">{supratitlu}</p>}
            <p className="text-lg font-bold text-ink">{titlu}</p>
            {subtitlu && <p className="text-[13px] text-slate-500">{subtitlu}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Închide" className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 focus-ring">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
        {subsol && <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">{subsol}</div>}
      </div>
    </div>
  )
}
