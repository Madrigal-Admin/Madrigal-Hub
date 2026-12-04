import { useEffect } from 'react'
import HubHeader from '@shared/HubHeader'
import NotificariBell from '@shared/NotificariBell'
import { detaseazaLaIesire } from '@shared/push'
import { supabase } from '../supabaseClient'
import { useTaskuri } from './taskuri/TaskuriContext'
import SiteFooter from './SiteFooter'
import GhidRouter, { deschideGhid } from './ghid/GhidRouter'
import MeniuEvenimenteleMele from './home/MeniuEvenimenteleMele'

// Cadrul comun al paginilor din Hub: antetul (același ca în toate tool-urile) rămâne pe loc,
// iar doar conținutul de dedesubt se schimbă.
export default function Shell({ angajat, tooluri, view, onNavigate, onSignOut, children }) {
  // „Acasă" e pagina de start; celelalte pagini din Hub (calendar, administrare) au câte un buton în listă.
  const activ = view === 'dashboard' || !tooluri.some((t) => t.view === view) ? 'acasa' : tooluri.find((t) => t.view === view).key
  const acte = useTaskuri()?.acte

  // Linkuri din notificări care se deschid fără reîncărcare: /?task=<id> (fereastra taskului) și /?view=<pagină>
  function deschideLink(link) {
    const m = /^\/\?task=([0-9a-f-]{36})$/i.exec(link || '')
    if (m && acte?.deschideTask) { acte.deschideTask(m[1]); return true }
    const v = /^\/\?view=([a-z-]+)(?:&ev=([0-9a-f-]{36}))?$/i.exec(link || '')
    if (v) {
      // ev=<id>: după ce deschidem calendarul, el sare la evenimentul respectiv (vezi CalendarView)
      if (v[2]) window.__hubEvTinta = v[2]
      onNavigate(v[1])
      if (v[2]) window.dispatchEvent(new CustomEvent('hub-eveniment-tinta', { detail: v[2] }))
      return true
    }
    return false
  }

  // Dacă Hub-ul e deschis dintr-un link cu ?task=<id> (venit din notificarea unui alt tool), deschidem taskul.
  useEffect(() => {
    if (!acte?.deschideTask) return
    const id = new URLSearchParams(window.location.search).get('task')
    if (!id) return
    window.history.replaceState({}, '', '/')
    acte.deschideTask(id)
  }, [acte])

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F8F9] text-[#26282D]">
      <HubHeader nume={angajat.nume_complet} tooluri={tooluri} activ={activ} onNavigate={onNavigate} onGhid={deschideGhid} onSignOut={onSignOut} inainteDeIesire={() => detaseazaLaIesire(supabase)} clopot={<NotificariBell supabase={supabase} onLink={deschideLink} />} />
      <MeniuEvenimenteleMele onNavigate={onNavigate} />
      <div className="flex flex-1 flex-col">{children}</div>
      <div className="hidden sm:block"><SiteFooter /></div>
      <GhidRouter />
    </div>
  )
}
