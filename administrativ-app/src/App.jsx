import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import EcranIncarcare from '@shared/EcranIncarcare'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import CereriTab from './components/CereriTab'
import CereriAdminTab from './components/CereriAdminTab'
import GestiunePage from './components/gestiune/GestiunePage'
import PuncteVanzarePage from './components/puncte/PuncteVanzarePage'
import RegistruPage from './components/registru/RegistruPage'
import DefectiuniMele from './components/registru/DefectiuniMele'
import DotariPage from './components/dotari/DotariPage'
import SetariPage from './components/setari/SetariPage'

const ROLE_LABELS = { full: 'Admin', angajat: 'Angajat' }
const VEDERI_ADMIN = ['cereri', 'cereri-admin', 'gestiune', 'puncte', 'registru', 'dotari', 'setari']
const VEDERI_ANGAJAT = ['cereri', 'defectiuni']

// Vederea cerută prin link (ex. din notificări: /administrativ/?view=registru)
const vedereDinLink = () => {
  try { return new URLSearchParams(window.location.search).get('view') || '' } catch { return '' }
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [role, setRole] = useState(null)
  const [angajat, setAngajat] = useState(null)
  const [view, setView] = useState('')
  const [checkingRole, setCheckingRole] = useState(false)
  const [contoare, setContoare] = useState({ cereri: 0, defectiuni: 0 })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => listener.subscription.unsubscribe()
  }, [])

  // Rolul se (re)calculează DOAR când se schimbă utilizatorul, nu la
  // fiecare reînnoire de token: Supabase emite un obiect `session` nou la
  // revenirea pe tab / după inactivitate, iar dacă depindeam de el,
  // aplicația reafișa ecranul de încărcare și pierdea datele nesalvate.
  const userId = session === undefined ? undefined : session?.user?.id ?? null

  useEffect(() => {
    if (userId === undefined) return
    if (!userId) {
      window.location.href = '/'
      return
    }
    resolveRole(session)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  async function resolveRole(session) {
    setCheckingRole(true)
    const { data: angajatRow } = await supabase
      .from('angajati')
      .select('*, department:departments(name)')
      .eq('user_id', session.user.id)
      .maybeSingle()

    if (!angajatRow) {
      setRole('unknown')
      setCheckingRole(false)
      return
    }

    const { data: accesRow } = await supabase
      .from('acces_tooluri')
      .select('rol')
      .eq('angajat_id', angajatRow.id)
      .eq('tool', 'administrativ')
      .maybeSingle()

    const rol = accesRow?.rol || 'unknown'
    setAngajat(angajatRow)
    setRole(rol)
    const permise = rol === 'full' ? VEDERI_ADMIN : VEDERI_ANGAJAT
    const dorita = vedereDinLink()
    setView(permise.includes(dorita) ? dorita : rol === 'full' ? 'gestiune' : 'cereri')
    setCheckingRole(false)
    if (rol === 'full') actualizeazaContoare()
  }

  // Insignele din meniu: cereri în așteptare și defecțiuni noi
  async function actualizeazaContoare() {
    const [{ count: cereri }, { count: defectiuni }] = await Promise.all([
      supabase.from('cereri_eliberare').select('id', { count: 'exact', head: true }).eq('status', 'in_asteptare'),
      supabase.from('adm_reg_defectiuni').select('id', { count: 'exact', head: true }).eq('stare', 'nou'),
    ])
    setContoare({ cereri: cereri || 0, defectiuni: defectiuni || 0 })
  }

  function alegeVedere(v) {
    setView(v)
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('view', v)
      window.history.replaceState(window.history.state, '', url)
    } catch { /* fără actualizarea adresei */ }
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const displayName = angajat?.nume_complet || session?.user?.email || null

  if (!session || checkingRole) {
    return <EcranIncarcare supabase={supabase} activ="administrativ" />
  }

  if (role === 'unknown') {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Navbar displayName={displayName} roleLabel={null} onLogout={handleLogout} />
        <main className="flex flex-1 flex-col items-center justify-center px-4">
          <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
            Contul tău nu are acces la tool-ul Administrativ. Contactează un administrator din Hub, în
            secțiunea „Acces Tool-uri".
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar displayName={displayName} roleLabel={ROLE_LABELS[role]} onLogout={handleLogout} />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar view={view} onSelect={alegeVedere} role={role} cereriInAsteptare={contoare.cereri} defectiuniNoi={contoare.defectiuni} />

        <main className="min-w-0 flex-1 p-4 sm:p-6 md:p-8">

          <div className="w-full">
            {view === 'gestiune' && role === 'full' && <GestiunePage onVedere={alegeVedere} />}
            {view === 'puncte' && role === 'full' && <PuncteVanzarePage />}
            {view === 'cereri-admin' && role === 'full' && <CereriAdminTab onSchimbare={actualizeazaContoare} />}
            {view === 'registru' && role === 'full' && <RegistruPage onSchimbare={actualizeazaContoare} />}
            {view === 'dotari' && role === 'full' && <DotariPage />}
            {view === 'setari' && role === 'full' && <SetariPage />}
            {view === 'defectiuni' && <DefectiuniMele />}
            {view === 'cereri' && <CereriTab angajat={angajat} />}
          </div>
        </main>
      </div>

      <footer className="site-footer">
        <p>
          Probleme sau întrebări?{' '}
          <a href="mailto:digitalizare@madrigal.ro">digitalizare@madrigal.ro</a>
        </p>
      </footer>
    </div>
  )
}
