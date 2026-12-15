import { useEffect, useState } from 'react'
import { CLASA_BARA_TABURI, clasaTab } from '@shared/Taburi'
import { supabase } from '../supabaseClient'
import CereriTab from './admin/CereriTab'
import RecoveriesTab from './admin/RecoveriesTab'
import OverviewTab from './admin/OverviewTab'
import SettingsTab from './admin/SettingsTab'
import VechimeTab from './admin/VechimeTab'
import MedicinaTab from './admin/MedicinaTab'
import EvaluariTab from './admin/EvaluariTab'

// Fiecare tab e un buton simplu. „Aprobări cereri" are, în pagină, 3 taburi proprii (Concedii, Adeverințe, Rapoarte).
const MENIU = [
  { key: 'overview', label: 'Privire generală' },
  { key: 'cereri', label: 'Aprobări cereri' },
  { key: 'recoveries', label: 'Gestiune Recuperări' },
  { key: 'vechime', label: 'Centralizator Vechime', fullAdminOnly: true },
  { key: 'medicina', label: 'Medicina Muncii', fullAdminOnly: true },
  { key: 'evaluari', label: 'Evaluări', fullAdminOnly: true },
  { key: 'settings', label: 'Date Angajați', fullAdminOnly: true },
]

// „Privire generală" trimite aici cu codurile vechi; fiecare duce la un tab din „Aprobări cereri".
const SUB_DIN_COD = { approvals: 'concedii', certificates: 'adeverinte', reports: 'rapoarte' }

export default function AdminDashboard({ role }) {
  const [tab, setTab] = useState('overview')
  const [sub, setSub] = useState('concedii')
  const [numere, setNumere] = useState({ concedii: 0, adeverinte: 0 })
  const isFullAdmin = role === 'full_admin'
  const meniu = MENIU.filter((t) => !t.fullAdminOnly || isFullAdmin)

  // Câte cereri așteaptă (insignele de pe „Aprobări cereri"). Se reîncarcă la fiecare schimbare de tab.
  useEffect(() => {
    let anulat = false
    Promise.all([
      supabase.from('leave_requests').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'pending']),
      supabase.from('certificate_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]).then(([c, a]) => {
      if (!anulat) setNumere({ concedii: c.count || 0, adeverinte: a.count || 0 })
    })
    return () => { anulat = true }
  }, [tab, sub])

  function alege(key) {
    if (SUB_DIN_COD[key]) {
      setSub(SUB_DIN_COD[key])
      return setTab('cereri')
    }
    setTab(key)
  }

  const totalCereri = numere.concedii + numere.adeverinte

  return (
    <div>
      <h1 className="font-display text-[20px] font-semibold tracking-tight text-ink">Panou Admin</h1>

      <div className={`mt-5 ${CLASA_BARA_TABURI} max-sm:flex-nowrap max-sm:overflow-x-auto`}>
        {meniu.map((m) => (
          <button key={m.key} onClick={() => alege(m.key)} className={`${clasaTab(tab === m.key)} inline-flex items-center gap-1.5`}>
            {m.label}
            {m.key === 'cereri' && totalCereri > 0 && (
              <span className="inline-block h-[18px] min-w-[18px] rounded-full bg-[#876B44] px-1.5 text-center text-[11px] font-bold leading-[18px] text-white">{totalCereri}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'overview' && <OverviewTab onNavigate={alege} />}
        {tab === 'cereri' && <CereriTab sub={sub} onSub={setSub} numere={numere} />}
        {tab === 'recoveries' && <RecoveriesTab />}
        {tab === 'vechime' && isFullAdmin && <VechimeTab />}
        {tab === 'medicina' && isFullAdmin && <MedicinaTab />}
        {tab === 'evaluari' && isFullAdmin && <EvaluariTab />}
        {tab === 'settings' && isFullAdmin && <SettingsTab />}
      </div>
    </div>
  )
}
