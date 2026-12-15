import { useEffect, useMemo, useState } from 'react'
import { Plus, Download } from 'lucide-react'
import * as XLSX from 'xlsx'
import { supabase } from '../../supabaseClient'
import { calculateBalance } from '../../lib/leaveCalculations'
import { aziIso } from '@shared/dataLocala'
import Alegere from '@shared/Alegere'
import IstoricRecuperari, { optiuniEvenimente } from './IstoricRecuperari'
import ListaAngajati from './ui/ListaAngajati'
import Fereastra from './ui/Fereastra'

export default function RecoveriesTab() {
  const [employees, setEmployees] = useState([])
  const [recoveryEntries, setRecoveryEntries] = useState([])
  const [approvedRequests, setApprovedRequests] = useState([])
  const [evenimente, setEvenimente] = useState([])
  const [istoricId, setIstoricId] = useState(null)
  const [employeeId, setEmployeeId] = useState('')
  const [evenimentId, setEvenimentId] = useState('')
  const [days, setDays] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [adauga, setAdauga] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)
    const [{ data: emps }, { data: recs }, { data: requests }, { data: evs }] = await Promise.all([
      supabase
        .from('angajati')
        .select('*, department:departments(name), position:positions(name), hr_profil_angajat(*), hr_contracte(*, attribution:attributions(name))')
        .order('nume_complet'),
      supabase.from('overtime_recoveries').select('*').order('created_at', { ascending: false }),
      supabase.from('leave_requests').select('*').eq('status', 'approved'),
      // Evenimentele din calendar, pentru legătura opțională a unei recuperări cu un eveniment.
      supabase.from('evenimente').select('id, nume, data, locatie').order('data', { ascending: false, nullsFirst: false }),
    ])
    setEmployees(emps || [])
    setRecoveryEntries(recs || [])
    setApprovedRequests(requests || [])
    setEvenimente(evs || [])
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!employeeId || !days) return setError('Alege angajatul și numărul de zile.')
    if (!note.trim()) return setError('Scrie o explicație (nota este obligatorie).')

    const rand = { angajat_id: employeeId, days: Number(days), note: note.trim() }
    if (evenimentId) rand.eveniment_id = evenimentId
    const { error } = await supabase.from('overtime_recoveries').insert(rand)
    if (error) {
      setError('Nu am putut salva.')
      return
    }
    setEmployeeId('')
    setDays('')
    setNote('')
    setEvenimentId('')
    setAdauga(false)
    load()
  }

  const situation = useMemo(() => {
    return employees
      .map((emp) => {
        const empRequests = approvedRequests.filter((r) => r.angajat_id === emp.id)
        const empRecoveries = recoveryEntries.filter((r) => r.angajat_id === emp.id)
        const balance = calculateBalance(emp, empRequests, empRecoveries)
        return { emp, recoveries: balance.recoveries }
      })
  }, [employees, approvedRequests, recoveryEntries])

  const randuri = useMemo(
    () => situation.map(({ emp, recoveries }) => ({ id: emp.id, nume: emp.nume_complet, departament: emp.department?.name || '', functie: emp.position?.name || '', recuperari: recoveries })),
    [situation]
  )

  function deschideAdauga() {
    setError('')
    setAdauga(true)
  }

  const angajatIstoric = istoricId ? employees.find((e) => e.id === istoricId) : null

  function handleExportExcel() {
    const rows = situation.map(({ emp, recoveries }) => ({
      Angajat: emp.nume_complet,
      Departament: emp.department?.name || '',
      Funcție: emp.position?.name || '',
      Recuperări: recoveries,
    }))
    const worksheet = XLSX.utils.json_to_sheet(rows)
    worksheet['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 12 }]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Recuperări')
    const today = aziIso()
    XLSX.writeFile(workbook, `recuperari-${today}.xlsx`)
  }

  const camp = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring'
  const fmt = (n) => String(n).replace('.', ',')

  return (
    <div>
      <ListaAngajati
        titlu="Gestiune recuperări"
        descriere="Sold de zile libere din recuperări, pe angajat. Apasă pe un angajat ca să vezi tot istoricul."
        actiuni={
          <>
            <button onClick={handleExportExcel} disabled={situation.length === 0} className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-ring">
              <Download size={14} /> Export Excel
            </button>
            <button onClick={deschideAdauga} className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-[13px] font-semibold text-white hover:bg-brand-700 focus-ring">
              <Plus size={14} /> Adaugă recuperare
            </button>
          </>
        }
        randuri={randuri}
        incarca={loading}
        eticheta="Istoric recuperări"
        coloane={[
          { antet: 'Funcție', celula: (r) => r.functie || '—' },
          { antet: 'Sold recuperări', dreapta: true, celula: (r) => <b className="text-ink">{fmt(r.recuperari)}</b> },
        ]}
        telefon={{
          secundar: (r) => [r.departament, r.functie].filter(Boolean).join(' · ') || '—',
          dreapta: (r) => (
            <>
              <span className="block text-base font-extrabold leading-tight text-ink">{fmt(r.recuperari)}</span>
              <span className="block text-[11.5px] text-slate-500">zile</span>
            </>
          ),
        }}
        onAlege={(r) => setIstoricId(r.id)}
      />

      {adauga && (
        <Fereastra
          titlu="Adaugă recuperare"
          ariaLabel="Adaugă recuperare"
          onClose={() => setAdauga(false)}
          subsol={
            <>
              <button type="button" onClick={() => setAdauga(false)} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[38px]">Anulează</button>
              <button type="submit" form="form-adauga-recuperare" className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 focus-ring sm:min-h-[38px]">
                <Plus size={14} /> Adaugă
              </button>
            </>
          }
        >
          <form id="form-adauga-recuperare" onSubmit={handleSubmit} className="space-y-3.5 p-4 sm:p-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Angajat</label>
              <Alegere value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={camp} cautare>
                <option value="">Selectează…</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.nume_complet}</option>
                ))}
              </Alegere>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-[150px_1fr]">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Zile</label>
                <input type="number" step="0.5" value={days} onChange={(e) => setDays(e.target.value)} className={camp} placeholder="0,5" />
                <p className="mt-1 text-xs text-slate-500">poate fi zecimal</p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Notă (explicație) <span className="text-rose-600">*</span>
                </label>
                <input value={note} onChange={(e) => setNote(e.target.value)} className={camp} placeholder="ex: repetiție weekend 14-15 martie" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Eveniment din calendar <span className="text-slate-400">(opțional)</span>
              </label>
              <Alegere value={evenimentId} onChange={(e) => setEvenimentId(e.target.value)} className={camp} cautare>
                {optiuniEvenimente(evenimente)}
              </Alegere>
              <p className="mt-1 text-xs text-slate-500">Alege evenimentul pentru care s-a muncit peste program, dacă e cazul.</p>
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
          </form>
        </Fereastra>
      )}

      {angajatIstoric && (
        <IstoricRecuperari
          angajat={angajatIstoric}
          adaugari={recoveryEntries.filter((r) => r.angajat_id === angajatIstoric.id)}
          concedii={approvedRequests.filter((r) => r.angajat_id === angajatIstoric.id)}
          evenimente={evenimente}
          onClose={() => setIstoricId(null)}
          onSchimbat={load}
        />
      )}
    </div>
  )
}
