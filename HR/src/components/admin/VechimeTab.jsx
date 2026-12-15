import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { calculateVechime, formatYMD } from '../../lib/vechimeCalculations'
import VechimeAnterioara from './VechimeAnterioara'
import ListaAngajati from './ui/ListaAngajati'
import Fereastra from './ui/Fereastra'

export default function VechimeTab() {
  const [angajati, setAngajati] = useState([])
  const [suspendari, setSuspendari] = useState({})
  const [loading, setLoading] = useState(true)
  const [selectatId, setSelectatId] = useState(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)

    const [{ data: dateAngajati }, { data: dateSuspendari }] = await Promise.all([
      supabase
        .from('angajati')
        .select('*, department:departments(name), position:positions(name), hr_profil_angajat(*), hr_contracte(*, attribution:attributions(name)), hr_vechime_anterioara(*)')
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

  // După o modificare a vechimii anterioare, doar angajatul acela se actualizează (fără reîncărcarea paginii).
  function actualizeazaVechime(angajatId, randuriNoi) {
    setAngajati((lista) => lista.map((a) => (a.id === angajatId ? { ...a, hr_vechime_anterioara: randuriNoi } : a)))
  }

  const randuri = useMemo(
    () =>
      angajati.map((a) => {
        const rezultat = calculateVechime(a, suspendari[a.id] || [])
        return { id: a.id, nume: a.nume_complet, departament: a.department?.name || '', functie: a.position?.name || '', total: formatYMD(rezultat.total), gradatie: rezultat.gradatie }
      }),
    [angajati, suspendari]
  )

  const selectat = angajati.find((a) => a.id === selectatId)
  const gradatie = (r) => <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">Gradația {r.gradatie}</span>

  return (
    <div>
      <ListaAngajati
        titlu="Centralizator vechime"
        descriere="Vechime totală = suma perioadelor anterioare + vechimea la Corul Madrigal, din care se scad zilele de concediu fără plată aprobate. Apasă pe un angajat pentru detalii și pentru a adăuga, modifica sau șterge vechimea anterioară."
        randuri={randuri}
        incarca={loading}
        eticheta="Vechime"
        coloane={[
          { antet: 'Vechime totală', celula: (r) => r.total },
          { antet: 'Gradație', celula: gradatie },
        ]}
        telefon={{ secundar: (r) => [r.departament, r.total].filter(Boolean).join(' · '), dreapta: gradatie }}
        onAlege={(r) => setSelectatId(r.id)}
      />

      {selectat && (
        <Fereastra
          supratitlu="Vechime"
          titlu={selectat.nume_complet}
          subtitlu={[selectat.department?.name, selectat.position?.name].filter(Boolean).join(' · ') || '—'}
          ariaLabel={`Vechime, ${selectat.nume_complet}`}
          latime="max-w-[860px]"
          onClose={() => setSelectatId(null)}
          subsol={
            <button type="button" onClick={() => setSelectatId(null)} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[38px]">
              Închide
            </button>
          }
        >
          <div className="p-3.5 sm:p-5">
            <VechimeAnterioara
              angajat={selectat}
              randuri={selectat.hr_vechime_anterioara || []}
              suspendari={suspendari[selectat.id] || []}
              onSchimbat={(noi) => actualizeazaVechime(selectat.id, noi)}
            />
          </div>
        </Fereastra>
      )}
    </div>
  )
}
