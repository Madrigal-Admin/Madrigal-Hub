import { useEffect, useMemo, useState } from 'react'
import { Plus, Download, Search, ChevronRight } from 'lucide-react'
import * as XLSX from 'xlsx'
import { supabase } from '../../supabaseClient'
import { calculateBalance } from '../../lib/leaveCalculations'
import { aziIso } from '@shared/dataLocala'
import Alegere from '@shared/Alegere'
import IstoricRecuperari, { optiuniEvenimente } from './IstoricRecuperari'

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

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
  const [search, setSearch] = useState('')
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
      .filter(({ emp }) => norm(emp.nume_complet).includes(norm(search.trim().toLowerCase())))
  }, [employees, approvedRequests, recoveryEntries, search])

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

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <form
        onSubmit={handleSubmit}
        className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h3 className="font-display text-lg font-semibold text-ink">Adaugă recuperare</h3>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Angajat</label>
          <Alegere
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
          >
            <option value="">Selectează…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nume_complet}
              </option>
            ))}
          </Alegere>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Zile (poate fi zecimal, ex. 0.5)
          </label>
          <input
            type="number"
            step="0.5"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Notă (explicație) <span className="text-rose-600">*</span>
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
            placeholder="ex: repetiție weekend 14-15 martie"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Eveniment din calendar <span className="text-slate-400">(opțional)</span>
          </label>
          <Alegere
            value={evenimentId}
            onChange={(e) => setEvenimentId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
            cautare
          >
            {optiuniEvenimente(evenimente)}
          </Alegere>
          <p className="mt-1 text-xs text-slate-500">Alege evenimentul pentru care s-a muncit peste program, dacă e cazul.</p>
        </div>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus-ring"
        >
          <Plus size={14} /> Adaugă
        </button>
      </form>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-ink">Situația recuperărilor</h3>
          <button
            onClick={handleExportExcel}
            disabled={situation.length === 0}
            className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 focus-ring"
          >
            <Download size={14} /> Export Excel
          </button>
        </div>

        <div className="relative mb-3">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Caută după nume…"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus-ring"
          />
        </div>

        <p className="mb-2 text-[13px] text-slate-500">Apasă pe un angajat ca să vezi tot istoricul recuperărilor.</p>

        {loading ? (
          <p className="text-sm text-slate-500">Se încarcă…</p>
        ) : (
          <>
            <div className="hidden max-h-[460px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2.5">Angajat</th>
                    <th className="px-4 py-2.5">Departament</th>
                    <th className="px-4 py-2.5">Funcție</th>
                    <th className="px-4 py-2.5 text-right">Recuperări</th>
                    <th className="w-8 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {situation.map(({ emp, recoveries }) => (
                    <tr
                      key={emp.id}
                      onClick={() => setIstoricId(emp.id)}
                      onKeyDown={(e) => e.key === 'Enter' && setIstoricId(emp.id)}
                      tabIndex={0}
                      aria-label={`Istoric recuperări, ${emp.nume_complet}`}
                      className="group cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 focus-ring"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-ink">{emp.nume_complet}</td>
                      <td className="px-4 py-2.5 text-slate-500">{emp.department?.name || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500">{emp.position?.name || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">{String(recoveries).replace('.', ',')}</td>
                      <td className="px-2 text-slate-300 group-hover:text-[#876B44]"><ChevronRight size={16} /></td>
                    </tr>
                  ))}
                  {situation.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">
                        Niciun angajat găsit.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Telefon: listă cu 2 rânduri pe angajat și zilele mari la dreapta */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white sm:hidden">
              {situation.map(({ emp, recoveries }) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => setIstoricId(emp.id)}
                  className="flex min-h-[62px] w-full items-center gap-2.5 border-b border-slate-100 px-3.5 py-2 text-left last:border-0 focus-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold text-ink">{emp.nume_complet}</span>
                    <span className="block text-xs text-slate-500">{[emp.department?.name, emp.position?.name].filter(Boolean).join(' · ') || '—'}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-base font-extrabold leading-tight text-ink">{String(recoveries).replace('.', ',')}</span>
                    <span className="block text-[11.5px] text-slate-500">zile</span>
                  </span>
                  <ChevronRight size={16} className="text-slate-300" />
                </button>
              ))}
              {situation.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">Niciun angajat găsit.</p>}
            </div>
          </>
        )}
      </div>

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
