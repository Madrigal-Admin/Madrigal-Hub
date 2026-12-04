import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import HubHeaderAuto from './HubHeaderAuto'
import { SubmeniuDinCache } from './SidebarNav'

// Ecranul afișat cât timp un tool își verifică sesiunea și rolul.
// În loc de un text „Se încarcă…" pe pagină goală, păstrăm meniul și antetul Hub-ului (apar instant, din ultima listă cunoscută)
// și arătăm un „schelet" gri în locul conținutului — așa nu mai „clipește" tot ecranul la trecerea dintre tool-uri.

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

function numeDinCache() {
  try { return sessionStorage.getItem('hub-nume') || null } catch { return null }
}

const bara = 'animate-pulse rounded-[6px] bg-[#E4E5E8]'

export default function EcranIncarcare({ supabase, activ }) {
  const slot = useSlot('hub-subnav-slot')
  return (
    <div className="flex min-h-screen flex-col bg-slate-50" aria-busy="true" aria-live="polite">
      <HubHeaderAuto supabase={supabase} activ={activ} displayName={numeDinCache()} onLogout={() => { window.location.href = '/' }} />
      {slot && createPortal(
        <SubmeniuDinCache
          rezerva={(
            <div className="flex flex-col gap-1.5 py-1" aria-hidden="true">
              {[70, 55, 80, 60].map((w, i) => <div key={i} className="h-[26px] animate-pulse rounded-[7px] bg-[#33363C]" style={{ width: `${w}%` }} />)}
            </div>
          )}
        />,
        slot
      )}
      <main className="min-w-0 flex-1 p-6 md:p-8">
        <span className="sr-only">Se încarcă…</span>
        <div aria-hidden="true" className="space-y-4">
          <div className={`${bara} h-7 w-56`} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className={`${bara} h-24 !rounded-[10px]`} />)}
          </div>
          <div className={`${bara} h-64 w-full !rounded-[10px]`} />
        </div>
      </main>
    </div>
  )
}
