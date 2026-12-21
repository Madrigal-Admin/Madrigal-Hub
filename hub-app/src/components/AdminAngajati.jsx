import { useEffect, useState } from 'react'
import FiltruAngajati, { FILTRU_GOL, potrivesteFiltru } from './FiltruAngajati'
import { supabase } from '../supabaseClient'
import Alegere from '@shared/Alegere'
import { genereazaLinkuri, incarcaStareConturi, stareCont } from '../lib/conturi'
import FereastraCont from './conturi/FereastraCont'
import FereastraLinkuriMasa from './conturi/FereastraLinkuriMasa'

const CULORI = {
  verde: 'text-green-700 bg-green-50',
  galben: 'text-amber-800 bg-amber-50',
  rosu: 'text-red-700 bg-red-50',
  gri: 'text-slate-600 bg-slate-100',
}
const FILTRE_CONT = [['', 'Toți'], ['fara', 'Fără cont'], ['trimis', 'Link trimis'], ['expirat', 'Link expirat'], ['activ', 'Cont activ'], ['blocat', 'Blocat']]

const EMPTY_FORM = {
  nume_complet: '',
  email: '',
  departament_id: '',
  functie_id: '',
  activ: true,
}

export default function AdminAngajati() {
  const [angajati, setAngajati] = useState([])
  const [departments, setDepartments] = useState([])
  const [positions, setPositions] = useState([])
  const [filtru, setFiltru] = useState(FILTRU_GOL)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [stari, setStari] = useState(new Map()) // starea contului în Hub, pe angajat
  const [filtruCont, setFiltruCont] = useState('')
  const [fereastra, setFereastra] = useState(null) // { fel: 'cont', angajat, generat? } | { fel: 'masa' }

  useEffect(() => {
    loadAll()
  }, [])

  async function loadAll() {
    setLoading(true)
    const [angajatiRes, deptRes, posRes] = await Promise.all([
      supabase
        .from('angajati')
        .select('*, departments(name), positions(name)')
        .order('nume_complet'),
      supabase.from('departments').select('*').order('name'),
      supabase.from('positions').select('*').order('name'),
    ])
    setAngajati(angajatiRes.data || [])
    setDepartments(deptRes.data || [])
    setPositions(posRes.data || [])
    await incarcaStari()
    setLoading(false)
  }

  async function incarcaStari() {
    try {
      setStari(await incarcaStareConturi())
    } catch (e) {
      setError('Nu am putut încărca starea conturilor: ' + e.message)
    }
  }

  async function handleDelete(a) {
    const confirmat = confirm(
      `Ștergi definitiv "${a.nume_complet}"?\n\n` +
      `Se șterg și: profilul lui HR (contract, solduri), istoricul de vechime, ` +
      `și accesul lui la tool-uri. Cererile de concediu deja depuse rămân, ` +
      `dar fără legătură directă la acest angajat.\n\n` +
      `Dacă angajatul doar a plecat temporar sau vrei să-i păstrezi datele, ` +
      `mai bine editează-l și debifează "Angajat activ" — poți reveni oricând.`
    )
    if (!confirmat) return

    const { error } = await supabase.from('angajati').delete().eq('id', a.id)
    if (error) {
      alert('Nu am putut șterge angajatul: ' + error.message)
      return
    }
    loadAll()
  }

  function startEdit(a) {
    setEditingId(a.id)
    setForm({
      nume_complet: a.nume_complet || '',
      email: a.email || '',
      departament_id: a.departament_id || '',
      functie_id: a.functie_id || '',
      activ: a.activ,
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')

    const payload = {
      nume_complet: form.nume_complet.trim(),
      email: form.email.trim() || null,
      departament_id: form.departament_id || null,
      functie_id: form.functie_id || null,
      activ: form.activ,
    }

    const { data: salvat, error } = editingId
      ? await supabase.from('angajati').update(payload).eq('id', editingId).select().single()
      : await supabase.from('angajati').insert(payload).select().single()

    if (error) {
      setSaving(false)
      setError(error.message)
      return
    }

    const eraNou = !editingId
    cancelEdit()
    // Angajat nou, activ, cu email: primește direct linkul personal de activare
    let generat = null
    if (eraNou && salvat.activ && salvat.email) {
      try {
        const [rez] = await genereazaLinkuri([salvat.id], 'activare')
        if (rez) generat = { cod: rez.cod, expira_la: rez.expira_la, scop: 'activare' }
      } catch (e) {
        setError('Angajatul a fost adăugat, dar linkul de activare nu: ' + e.message)
      }
    }
    setSaving(false)
    await loadAll()
    if (generat) setFereastra({ fel: 'cont', angajat: salvat, generat })
  }

  return (
    <div>
      <h2 className="text-lg font-semibold text-slate-800 mb-6">Angajați</h2>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-5 mb-8 grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <div>
          <label className="block text-sm text-slate-600 mb-1">Nume complet</label>
          <input
            required
            value={form.nume_complet}
            onChange={(e) => setForm({ ...form, nume_complet: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div>
          <label className="block text-sm text-slate-600 mb-1">Email</label>
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div>
          <label className="block text-sm text-slate-600 mb-1">Departament</label>
          <Alegere
            value={form.departament_id}
            onChange={(e) => setForm({ ...form, departament_id: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-white"
          >
            <option value="">— Alege departament —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Alegere>
        </div>

        <div>
          <label className="block text-sm text-slate-600 mb-1">Funcție</label>
          <Alegere
            value={form.functie_id}
            onChange={(e) => setForm({ ...form, functie_id: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-white"
          >
            <option value="">— Alege funcție —</option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Alegere>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={form.activ}
            onChange={(e) => setForm({ ...form, activ: e.target.checked })}
          />
          Angajat activ
        </label>

        {error && <p className="sm:col-span-2 text-sm text-red-600">{error}</p>}

        <div className="sm:col-span-2 flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 rounded-lg transition disabled:opacity-50"
          >
            {saving ? 'Se salvează...' : editingId ? 'Salvează modificările' : 'Adaugă angajat'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="text-sm text-slate-500 px-4 py-2 rounded-lg hover:bg-slate-100"
            >
              Anulează
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Se încarcă...</p>
      ) : (() => {
        const cuStare = angajati.map((a) => ({ a, s: stareCont(a, stari.get(a.id)) }))
        const faraCont = cuStare.filter(({ a, s }) => a.activ && ['fara', 'trimis', 'expirat'].includes(s.cod) && a.email).length
        const numar = (cod) => cuStare.filter(({ s }) => s.cod === cod).length
        const vizibili = cuStare.filter(({ a, s }) => potrivesteFiltru(a, filtru) && (!filtruCont || s.cod === filtruCont))
        return (
        <>
        {faraCont > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
            <p><span className="font-medium text-slate-800">{faraCont} {faraCont === 1 ? 'angajat activ nu are' : 'angajați activi nu au'} încă cont.</span>{' '}
              <span className="text-slate-600">Generează-le linkurile o dată și împarte foile tipărite sau trimite-le pe WhatsApp.</span></p>
            <button type="button" onClick={() => setFereastra({ fel: 'masa' })} className="min-h-[40px] rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">
              Linkuri pentru toți fără cont
            </button>
          </div>
        )}
        <FiltruAngajati
          value={filtru}
          onChange={setFiltru}
          departments={departments}
          positions={positions}
          total={angajati.length}
          afisati={vizibili.length}
        />
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm" role="group" aria-label="Filtru după contul în Hub">
          <span className="mr-1 text-xs text-slate-500">Cont în Hub:</span>
          {FILTRE_CONT.map(([cod, eticheta]) => (
            <button key={cod} type="button" aria-pressed={filtruCont === cod} onClick={() => setFiltruCont(cod)}
              className={`min-h-[32px] rounded-lg border px-3 ${filtruCont === cod ? 'border-accent bg-accent text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
              {eticheta}{cod ? ` ${numar(cod)}` : ''}
            </button>
          ))}
        </div>
        <div className="bg-white rounded-xl overflow-auto max-h-[calc(100vh-14rem)] [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-slate-50">
          <table className="w-full text-sm min-w-[860px]">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Nume</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Departament</th>
                <th className="px-4 py-3 font-medium">Funcție</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Cont în Hub</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {vizibili.map(({ a, s }) => (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-slate-800">{a.nume_complet}</td>
                  <td className="px-4 py-3 text-slate-500">{a.email}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {a.departments?.name || '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {a.positions?.name || '—'}
                  </td>
                  <td className="px-4 py-3">
                    {a.activ ? (
                      <span className="text-green-700 bg-green-50 text-xs px-2 py-0.5 rounded-full">
                        Activ
                      </span>
                    ) : (
                      <span className="text-slate-500 bg-slate-100 text-xs px-2 py-0.5 rounded-full">
                        Inactiv
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {s.cod === 'inactiv' ? <span className="text-slate-400">—</span> : (
                      <>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${CULORI[s.culoare]}`}>{s.text}</span>
                        {s.sub && <p className="mt-0.5 text-xs text-slate-500">{s.sub}</p>}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {a.activ && a.email && (
                      <button
                        onClick={() => setFereastra({ fel: 'cont', angajat: a })}
                        className={`mr-3 min-h-[32px] rounded-lg px-3 text-sm ${['fara', 'expirat'].includes(s.cod) ? 'bg-accent text-white hover:bg-accent-hover' : 'border border-slate-300 text-slate-800 hover:bg-slate-50'}`}
                      >
                        {s.cod === 'fara' ? 'Link de activare' : s.cod === 'expirat' ? 'Link nou' : s.cod === 'trimis' ? 'Link trimis' : 'Cont'}
                      </button>
                    )}
                    <button
                      onClick={() => startEdit(a)}
                      className="text-accent text-sm hover:underline mr-3"
                    >
                      Editează
                    </button>
                    <button
                      onClick={() => handleDelete(a)}
                      className="text-rose-500 text-sm hover:underline"
                    >
                      Șterge
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
        )
      })()}

      {fereastra?.fel === 'cont' && (
        <FereastraCont
          angajat={fereastra.angajat}
          departament={departments.find((d) => d.id === fereastra.angajat.departament_id)?.name || ''}
          stare={stari.get(fereastra.angajat.id)}
          generatDeja={fereastra.generat}
          onClose={() => setFereastra(null)}
          onSchimbare={incarcaStari}
        />
      )}
      {fereastra?.fel === 'masa' && (
        <FereastraLinkuriMasa
          angajati={angajati.filter((a) => a.activ)}
          stari={stari}
          departments={departments}
          onClose={() => setFereastra(null)}
          onSchimbare={incarcaStari}
        />
      )}
    </div>
  )
}
