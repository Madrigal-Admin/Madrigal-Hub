import { Fragment, useEffect, useMemo, useState } from 'react'
import { Search, ChevronDown, ChevronRight } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { calculateVechime, formatYMD } from '../../lib/vechimeCalculations'
import VechimeAnterioara from './VechimeAnterioara'

const norm = (t) => (t || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function VechimeTab() {
  const [angajati, setAngajati] = useState([])
  const [suspendari, setSuspendari] = useState({})
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)
  const [cauta, setCauta] = useState('')

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)

    const [{ data: dateAngajati }, { data: dateSuspendari }] = await Promise.all([
      supabase
        .from('angajati')
        .select('*, hr_profil_angajat(*), hr_contracte(*, attribution:attributions(name)), hr_vechime_anterioara(*)')
        .eq('activ', true)
        .order('nume_complet'),
      supabase
        .from('leave_requests')
        .select('angajat_id, start_date, end_date')
        .eq('leave_type', 'Fără Plată')
        .eq('status', 'approved'),
    ])

    const suspendariPerAngajat = {}
    for (const s of dateSuspendari || []) {
      if (!suspendariPerAngajat[s.angajat_id]) suspendariPerAngajat[s.angajat_id] = []
      suspendariPerAngajat[s.angajat_id].push(s)
    }

    setAngajati(dateAngajati || [])
    setSuspendari(suspendariPerAngajat)
    setLoading(false)
  }

  // După o modificare a vechimii anterioare, doar rândul acelui angajat se actualizează (fără reîncărcarea paginii).
  function actualizeazaVechime(angajatId, randuriNoi) {
    setAngajati((lista) => lista.map((a) => (a.id === angajatId ? { ...a, hr_vechime_anterioara: randuriNoi } : a)))
  }

  const rows = useMemo(
    () => angajati.map((a) => ({ angajat: a, rezultat: calculateVechime(a, suspendari[a.id] || []) })),
    [angajati, suspendari]
  )

  const vizibile = rows.filter(({ angajat }) => !cauta.trim() || norm(angajat.nume_complet).includes(norm(cauta.trim())))

  if (loading) return <p className="text-sm text-slate-500">Se încarcă…</p>

  return (
    <div>
      <p className="mb-4 text-sm text-slate-500">
        Vechime totală = suma perioadelor anterioare + vechimea la Corul Madrigal, din care se scad
        zilele de concediu fără plată aprobate. Click pe un rând pentru detaliile de calcul și pentru a adăuga, modifica sau șterge vechimea anterioară.
      </p>

      <div className="relative mb-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={cauta}
          onChange={(e) => setCauta(e.target.value)}
          placeholder="Caută după nume…"
          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus-ring"
        />
      </div>
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white sm:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium"></th>
              <th className="px-4 py-3 font-medium">Angajat</th>
              <th className="px-4 py-3 font-medium">Vechime totală</th>
              <th className="px-4 py-3 font-medium">Gradație</th>
            </tr>
          </thead>
          <tbody>
            {vizibile.map(({ angajat, rezultat }) => {
              const isOpen = expandedId === angajat.id
              return (
                <Fragment key={angajat.id}>
                  <tr
                    onClick={() => setExpandedId(isOpen ? null : angajat.id)}
                    className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 text-slate-400">
                      {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{angajat.nume_complet}</td>
                    <td className="px-4 py-3 text-slate-700">{formatYMD(rezultat.total)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                        Gradația {rezultat.gradatie}
                      </span>
                    </td>
                  </tr>

                  {isOpen && (
                    <tr className="border-t border-slate-100 bg-slate-50/60">
                      <td colSpan={4} className="px-4 py-4">
                        <VechimeAnterioara
                          angajat={angajat}
                          randuri={angajat.hr_vechime_anterioara || []}
                          suspendari={suspendari[angajat.id] || []}
                          onSchimbat={(noi) => actualizeazaVechime(angajat.id, noi)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
            {vizibile.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-400">
                  Niciun angajat activ găsit.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* Telefon: carduri în loc de tabel, ca formularul de editare să încapă pe lățimea ecranului */}
      <div className="space-y-2 sm:hidden">
        {vizibile.map(({ angajat, rezultat }) => {
          const isOpen = expandedId === angajat.id
          return (
            <div key={angajat.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : angajat.id)}
                aria-expanded={isOpen}
                className={`flex min-h-[56px] w-full items-center gap-3 px-3.5 py-2.5 text-left focus-ring ${isOpen ? 'bg-slate-50' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{angajat.nume_complet}</span>
                  <span className="block text-xs text-slate-500">{formatYMD(rezultat.total)}</span>
                </span>
                <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">Gradația {rezultat.gradatie}</span>
                <span className="text-slate-400">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</span>
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 bg-slate-50/60 p-3">
                  <VechimeAnterioara
                    angajat={angajat}
                    randuri={angajat.hr_vechime_anterioara || []}
                    suspendari={suspendari[angajat.id] || []}
                    onSchimbat={(noi) => actualizeazaVechime(angajat.id, noi)}
                  />
                </div>
              )}
            </div>
          )
        })}
        {vizibile.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Niciun angajat activ găsit.</p>}
      </div>
    </div>
  )
}
