import { useEffect } from 'react'
import { X } from 'lucide-react'
import { anuleaza, finalizeaza, inchide, useUndo } from '../../lib/taskuri/undo'

// Mesajul „Anulează" de jos. Se montează o singură dată (în TaskuriProvider).
export default function UndoHost() {
  const { toast } = useUndo()
  // ștergerea în așteptare se execută când părăsești pagina sau se demontează aplicația
  useEffect(() => {
    const la = () => { finalizeaza() }
    window.addEventListener('pagehide', la)
    return () => { window.removeEventListener('pagehide', la); finalizeaza() }
  }, [])
  if (!toast) return null
  return (
    <div role="status" aria-live="polite" key={toast.cheie} className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[60] flex justify-center px-4 sm:bottom-6">
      <div className="pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-[10px] bg-[#26282D] px-4 py-2.5 text-[13px] text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
        <span className="min-w-0 flex-1">{toast.eroare || toast.mesaj}</span>
        {!toast.eroare && <button type="button" onClick={anuleaza} className="shrink-0 rounded-md px-2 py-1 font-medium text-[#E8D9BE] hover:bg-white/10">Anulează</button>}
        <button type="button" onClick={inchide} aria-label="Închide mesajul" className="shrink-0 rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"><X size={14} aria-hidden="true" /></button>
      </div>
    </div>
  )
}
