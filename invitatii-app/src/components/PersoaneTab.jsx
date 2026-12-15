import { useEffect, useState } from 'react'
import Papa from 'papaparse'
import { Pencil, Trash2, Save, X as XIcon, Upload, Plus, Mail } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { fetchAll } from '../lib/fetchAll'
import { useCategorii } from '../lib/useCategorii'
import { numeComplet } from '../lib/format'
import { PageHeader } from './ui'
import Alegere from '@shared/Alegere'
import { InchideLaInapoi } from '@shared/inapoi'

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const EMPTY_FORM = {
  nume: '',
  prenume: '',
  titlu: '',
  email: '',
  email_secundar: '',
  institutie: '',
  functie: '',
  categorie: '',
  abonat_invitatii: true,
}

export default function PersoaneTab() {
  const { toate: categoriiToate, active: categoriiActive, reincarca: reincarcaCategorii } = useCategorii()
  const [persoane, setPersoane] = useState([])
  const [istoricMap, setIstoricMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [cautare, setCautare] = useState('')
  const [filtruCategorie, setFiltruCategorie] = useState('')
  const [istoricPersoana, setIstoricPersoana] = useState(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)
    const [{ data }, { data: invitatiiRows }] = await Promise.all([
      fetchAll((a, b) => supabase.from('persoane').select('*').order('nume').order('id').range(a, b)),
      fetchAll((a, b) => supabase.from('invitatii').select('id, persoana_id, prezent').not('persoana_id', 'is', null).order('id').range(a, b)),
    ])

    const map = {}
    for (const r of invitatiiRows || []) {
      if (!r.persoana_id) continue
      if (!map[r.persoana_id]) map[r.persoana_id] = { invitat: 0, prezent: 0 }
      map[r.persoana_id].invitat += 1
      if (r.prezent) map[r.persoana_id].prezent += 1
    }

    setPersoane(data || [])
    setIstoricMap(map)
    setLoading(false)
  }

  function startEdit(p) {
    setEditingId(p.id)
    setForm({
      nume: p.nume || '',
      prenume: p.prenume || '',
      titlu: p.titlu || '',
      email: p.email || '',
      email_secundar: p.email_secundar || '',
      institutie: p.institutie || '',
      functie: p.functie || '',
      categorie: p.categorie || '',
      abonat_invitatii: p.abonat_invitatii,
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (esteSecundarIdentic) {
      setError('Adresa secundară trebuie să fie diferită de cea principală.')
      return
    }
    setSaving(true)

    const payload = {
      nume: form.nume.trim(),
      prenume: form.prenume.trim(),
      titlu: form.titlu || null,
      email: form.email.trim(),
      email_secundar: form.email_secundar.trim() || null,
      institutie: form.institutie.trim() || null,
      functie: form.functie.trim() || null,
      categorie: form.categorie.trim() || null,
      abonat_invitatii: form.abonat_invitatii,
    }

    const { error } = editingId
      ? await supabase.from('persoane').update(payload).eq('id', editingId)
      : await supabase.from('persoane').insert(payload)

    setSaving(false)
    if (error) {
      setError(error.message.includes('duplicate') ? 'Există deja o persoană cu același nume și același email.' : error.message)
      return
    }
    cancelEdit()
    load()
  }

  async function handleDelete(id) {
    if (!confirm('Ștergi această persoană? Istoricul ei de invitații/check-in rămâne neatins.')) return
    await supabase.from('persoane').delete().eq('id', id)
    load()
  }

  // E-mailul secundar: blocăm adresa identică cu a persoanei însăși; avertizăm (fără să blocăm) dacă o folosește altcineva
  const emailPrincipal = form.email.trim().toLowerCase()
  const emailSecundar = form.email_secundar.trim().toLowerCase()
  const esteSecundarIdentic = !!emailSecundar && emailSecundar === emailPrincipal
  const altaPersoana =
    emailSecundar && !esteSecundarIdentic
      ? persoane.find(
          (p) =>
            p.id !== editingId &&
            (String(p.email || '').trim().toLowerCase() === emailSecundar ||
              String(p.email_secundar || '').trim().toLowerCase() === emailSecundar)
        )
      : null

  const filtrate = persoane.filter((p) => {
    const q = cautare.toLowerCase()
    const matchQ =
      !q ||
      norm(p.nume).includes(norm(q)) ||
      norm(p.prenume).includes(norm(q)) ||
      norm(p.email).includes(norm(q)) ||
      norm(p.email_secundar).includes(norm(q)) ||
      norm(p.institutie).includes(norm(q)) ||
      norm(p.categorie).includes(norm(q))
    const matchCategorie = !filtruCategorie || p.categorie === filtruCategorie
    return matchQ && matchCategorie
  })

  return (
    <div>
      <PageHeader
        titlu="Persoane"
        descriere="Lista fixă de invitați, împărțită pe categorii. Categoriile se editează din Setări."
      >
        <button
          onClick={() => setShowImport(true)}
          className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Upload size={13} /> Importă CSV
        </button>
      </PageHeader>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-5 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <div>
          <label className="block text-sm text-slate-600 mb-1">Nume</label>
          <input
            required
            value={form.nume}
            onChange={(e) => setForm({ ...form, nume: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <label className="block text-sm text-slate-600 mb-1">Prenume <span className="text-slate-400">(opțional)</span></label>
          <input
            value={form.prenume}
            onChange={(e) => setForm({ ...form, prenume: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <label className="block text-sm text-slate-600 mb-1">Domnul / Doamna</label>
          <Alegere
            value={form.titlu}
            onChange={(e) => setForm({ ...form, titlu: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-white"
          >
            <option value="">— Alege —</option>
            <option value="domnul">Domnul</option>
            <option value="doamna">Doamna</option>
          </Alegere>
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
          <label className="block text-sm text-slate-600 mb-1">
            Email secundar <span className="text-slate-400">(opțional)</span>
          </label>
          <input
            type="email"
            value={form.email_secundar}
            onChange={(e) => setForm({ ...form, email_secundar: e.target.value })}
            aria-invalid={esteSecundarIdentic}
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent ${esteSecundarIdentic ? 'border-red-400' : 'border-slate-300'}`}
          />
          {esteSecundarIdentic ? (
            <p className="mt-1 text-xs text-red-600">Adresa secundară trebuie să fie diferită de cea principală.</p>
          ) : altaPersoana ? (
            <p className="mt-1 text-xs text-amber-700">
              Atenție: această adresă apare și la {numeComplet(altaPersoana)}. Se poate salva, dar verifică să nu fie aceeași persoană introdusă de două ori.
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-400">
              Invitația pleacă într-un singur mesaj către ambele adrese. Răspunsul persoanei se numără o singură dată.
            </p>
          )}
        </div>
        <div>
          <label className="block text-sm text-slate-600 mb-1">Categorie</label>
          <Alegere
            value={form.categorie}
            onChange={(e) => setForm({ ...form, categorie: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-white"
          >
            <option value="">— Alege categorie —</option>
            {categoriiActive.map((c) => (
              <option key={c.id} value={c.nume}>
                {c.nume}
              </option>
            ))}
            {form.categorie && !categoriiActive.some((c) => c.nume === form.categorie) && (
              <option value={form.categorie}>{form.categorie} (arhivată)</option>
            )}
          </Alegere>
        </div>
        <div>
          <label className="block text-sm text-slate-600 mb-1">Instituție</label>
          <input
            value={form.institutie}
            onChange={(e) => setForm({ ...form, institutie: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <label className="block text-sm text-slate-600 mb-1">Funcție</label>
          <input
            value={form.functie}
            onChange={(e) => setForm({ ...form, functie: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={form.abonat_invitatii}
            onChange={(e) => setForm({ ...form, abonat_invitatii: e.target.checked })}
          />
          Abonat la invitații (conform GDPR)
        </label>

        {error && <p className="sm:col-span-2 text-sm text-red-600">{error}</p>}

        <div className="sm:col-span-2 flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 rounded-lg transition disabled:opacity-50"
          >
            {editingId ? <Save size={14} /> : <Plus size={14} />}
            {saving ? 'Se salvează...' : editingId ? 'Salvează modificările' : 'Adaugă persoană'}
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

      <div className="mb-3 flex flex-wrap gap-3">
        <input
          value={cautare}
          onChange={(e) => setCautare(e.target.value)}
          placeholder="Caută după nume, email, instituție..."
          className="w-full sm:w-80 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <Alegere
          value={filtruCategorie}
          onChange={(e) => setFiltruCategorie(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
        >
          <option value="">Toate categoriile</option>
          {categoriiToate.map((c) => (
            <option key={c.id} value={c.nume}>
              {c.nume}
              {c.arhivata ? ' (arhivată)' : ''}
            </option>
          ))}
        </Alegere>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Se încarcă...</p>
      ) : (
        <div className="bg-white rounded-xl overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Nume</th>
                <th className="px-4 py-3 font-medium">Domnul / Doamna</th>
                <th className="px-4 py-3 font-medium">Instituție</th>
                <th className="px-4 py-3 font-medium">Funcție</th>
                <th className="px-4 py-3 font-medium">Categorie</th>
                <th className="px-4 py-3 font-medium">Abonat</th>
                <th className="px-4 py-3 font-medium">Evenimente</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtrate.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <p className="text-slate-800">{numeComplet(p)}</p>
                    <p className="text-xs text-slate-400">{p.email}</p>
                    {p.email_secundar && (
                      <p className="flex items-center gap-1 text-xs text-slate-400">
                        <Mail size={11} aria-hidden="true" />
                        {p.email_secundar} <span className="text-slate-300">· secundar</span>
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{TITLURI[p.titlu] || '—'}</td>
                  <td className="px-4 py-3 text-slate-500">{p.institutie || '—'}</td>
                  <td className="px-4 py-3 text-slate-500">{p.functie || '—'}</td>
                  <td className="px-4 py-3">
                    {p.categorie ? (
                      <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                        {p.categorie}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.abonat_invitatii ? (
                      <span className="text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full">Da</span>
                    ) : (
                      <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">Nu</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{istoricMap[p.id]?.invitat || 0}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => setIstoricPersoana(p)}
                      className="text-slate-500 text-xs hover:underline mr-3"
                    >
                      Vezi istoric
                    </button>
                    <button onClick={() => startEdit(p)} className="text-accent text-sm hover:underline mr-3">
                      <Pencil size={13} className="inline" />
                    </button>
                    <button onClick={() => handleDelete(p.id)} className="text-rose-500 text-sm hover:underline">
                      <Trash2 size={13} className="inline" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtrate.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-slate-400">
                    Nicio persoană găsită.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showImport && (
        <ImportCsvModal
          categoriiActive={categoriiActive}
          onClose={() => setShowImport(false)}
          onImported={() => {
            load()
            reincarcaCategorii()
          }}
        />
      )}
      {istoricPersoana && (
        <IstoricModal persoana={istoricPersoana} onClose={() => setIstoricPersoana(null)} />
      )}
    </div>
  )
}

function IstoricModal({ persoana, onClose }) {
  const [istoric, setIstoric] = useState(null)

  useEffect(() => {
    supabase
      .from('invitatii')
      .select('status_rsvp, prezent, evenimente(nume, data)')
      .eq('persoana_id', persoana.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setIstoric(data || []))
  }, [persoana.id])

  const totalInvitat = istoric?.length || 0
  const totalPrezent = istoric?.filter((i) => i.prezent).length || 0

  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10">
      <InchideLaInapoi onInchide={onClose} />
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-800">
            {numeComplet(persoana)}
          </h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
            <XIcon size={16} />
          </button>
        </div>
        <p className="text-xs text-slate-400">{persoana.email}</p>
        <p className="mb-4 text-xs text-slate-400">{persoana.email_secundar ? `${persoana.email_secundar} · secundar` : ''}</p>

        {istoric === null ? (
          <p className="text-sm text-slate-400">Se încarcă...</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-slate-600">
              Invitat la <strong>{totalInvitat}</strong> evenimente, prezent la <strong>{totalPrezent}</strong>.
            </p>
            {istoric.length === 0 ? (
              <p className="text-sm text-slate-400">Nicio invitație încă.</p>
            ) : (
              <div className="space-y-1.5">
                {istoric.map((i, idx) => {
                  const badge = RSVP_LABELS[i.status_rsvp] || RSVP_LABELS.in_asteptare
                  return (
                    <div key={idx} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                      <div>
                        <p className="text-slate-800">{i.evenimente?.nume}</p>
                        <p className="text-xs text-slate-400">
                          {i.evenimente?.data
                            ? new Date(i.evenimente.data).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })
                            : '—'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.className}`}>{badge.label}</span>
                        {i.prezent && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Prezent</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const RSVP_LABELS = {
  confirmat: { label: 'Confirmat', className: 'bg-green-50 text-green-700' },
  refuzat: { label: 'Refuzat', className: 'bg-rose-50 text-rose-600' },
  in_asteptare: { label: 'În așteptare', className: 'bg-amber-50 text-amber-700' },
}

const CSV_COLOANE = ['nume', 'prenume', 'email', 'institutie', 'functie', 'categorie']
// Coloane opționale: titlu, email_secundar

const TITLURI = { domnul: 'Domnul', doamna: 'Doamna' }

// Acceptă „domnul", „dl", „doamna", „dna" etc. (cu sau fără diacritice, cu sau fără punct). Gol = necompletat; altceva = nerecunoscut.
function titluDinText(valoare) {
  const t = String(valoare ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.\-\s]/g, '')
  if (!t) return { ok: true, valoare: null }
  if (['domnul', 'domn', 'dl', 'dlui', 'mr'].includes(t)) return { ok: true, valoare: 'domnul' }
  if (['doamna', 'doamne', 'dna', 'dnei', 'mrs', 'ms'].includes(t)) return { ok: true, valoare: 'doamna' }
  return { ok: false }
}

function ImportCsvModal({ categoriiActive, onClose, onImported }) {
  const [rows, setRows] = useState([])
  const [fileName, setFileName] = useState('')
  const [parseError, setParseError] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState(null)

  function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setParseError('')
    setResult(null)

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (res) => {
        const lipsa = CSV_COLOANE.filter((c) => c !== 'prenume' && c !== 'institutie' && c !== 'functie' && c !== 'categorie').filter(
          (c) => !res.meta.fields?.includes(c)
        )
        if (lipsa.length > 0) {
          setParseError(`Lipsesc coloanele obligatorii: ${lipsa.join(', ')}`)
          setRows([])
          return
        }
        setRows(res.data.filter((r) => r.email?.trim()))
      },
    })
  }

  async function handleImport() {
    // Categoriile din fișier trebuie să existe deja (se gestionează din Setări), ca să nu apară duplicate din greșeli de scriere
    const permise = new Set(categoriiActive.map((c) => c.nume))
    const necunoscute = [...new Set(rows.map((r) => r.categorie?.trim()).filter((c) => c && !permise.has(c)))]
    if (necunoscute.length > 0) {
      setParseError(
        `Categorii necunoscute în fișier: ${necunoscute.join(', ')}. Corectează fișierul sau adaugă categoriile în Setări, apoi importă din nou. Nu s-a importat nimic.`
      )
      return
    }
    // Coloana „titlu" (opțională): dacă există în fișier, valorile trebuie să fie Domnul / Doamna (sau goale)
    const areTitlu = rows.some((r) => 'titlu' in r)
    const titluNeinteles = areTitlu
      ? [...new Set(rows.filter((r) => !titluDinText(r.titlu).ok).map((r) => String(r.titlu).trim()))]
      : []
    if (titluNeinteles.length > 0) {
      setParseError(
        `Valori necunoscute în coloana „titlu": ${titluNeinteles.join(', ')}. Folosește „Domnul" sau „Doamna" (ori lasă gol). Nu s-a importat nimic.`
      )
      return
    }
    // Coloana „email_secundar" (opțională): adresa identică cu cea principală se ignoră
    const areSecundar = rows.some((r) => 'email_secundar' in r)
    setParseError('')
    setImporting(true)
    const payload = rows.map((r) => ({
      ...(areTitlu ? { titlu: titluDinText(r.titlu).valoare } : {}),
      ...(areSecundar
        ? {
            email_secundar:
              r.email_secundar?.trim() && r.email_secundar.trim().toLowerCase() !== r.email?.trim().toLowerCase()
                ? r.email_secundar.trim()
                : null,
          }
        : {}),
      nume: r.nume?.trim(),
      prenume: r.prenume?.trim() || '',
      email: r.email?.trim(),
      institutie: r.institutie?.trim() || null,
      functie: r.functie?.trim() || null,
      categorie: r.categorie?.trim() || null,
      abonat_invitatii: true,
    }))

    // O persoană = e-mail + nume + prenume (același e-mail poate fi folosit de mai multe persoane).
    // Cele deja existente se actualizează, cele noi se adaugă; dubluri în fișier se păstrează o singură dată.
    const cheie = (x) => [x.email, x.nume, x.prenume].map((v) => String(v ?? '').trim().toLowerCase()).join('|')
    const { data: existente, error: eroareCitire } = await fetchAll((a, b) => supabase.from('persoane').select('id, nume, prenume, email').range(a, b))
    let error = eroareCitire
    if (!error) {
      const idDupaCheie = new Map((existente || []).map((x) => [cheie(x), x.id]))
      const dinFisier = new Map(payload.map((x) => [cheie(x), x]))
      const deActualizat = []
      const deAdaugat = []
      for (const [k, x] of dinFisier) (idDupaCheie.has(k) ? deActualizat.push({ ...x, id: idDupaCheie.get(k) }) : deAdaugat.push(x))
      for (let i = 0; i < deActualizat.length && !error; i += 500) {
        ;({ error } = await supabase.from('persoane').upsert(deActualizat.slice(i, i + 500), { onConflict: 'id' }))
      }
      for (let i = 0; i < deAdaugat.length && !error; i += 500) {
        ;({ error } = await supabase.from('persoane').insert(deAdaugat.slice(i, i + 500)))
      }
    }
    setImporting(false)

    if (error) {
      setParseError(error.message)
      return
    }
    setResult(payload.length)
    onImported()
  }

  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10">
      <InchideLaInapoi onInchide={onClose} />
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-800">Importă persoane din CSV</h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
            <XIcon size={16} />
          </button>
        </div>

        <p className="text-xs text-slate-500 mb-3">
          Coloane necesare: <code>nume, email</code> (obligatorii; coloana <code>prenume</code> trebuie să existe în fișier, dar poate fi goală), plus opțional{' '}
          <code>institutie, functie, categorie, titlu, email_secundar</code> (categoria trebuie să existe în Setări; titlu = Domnul sau Doamna; dacă fișierul are coloana „titlu", ea înlocuiește valoarea existentă). Persoanele cu email deja existent se actualizează, nu se
          duplică.
        </p>

        <input
          type="file"
          accept=".csv"
          onChange={handleFile}
          className="w-full text-sm rounded-lg border border-slate-300 px-3 py-2 mb-3"
        />

        {parseError && <p className="text-sm text-rose-600 mb-3">{parseError}</p>}

        {rows.length > 0 && !result && (
          <p className="text-sm text-slate-600 mb-3">
            <strong>{fileName}</strong> — {rows.length} rânduri detectate, gata de import.
          </p>
        )}

        {result != null && <p className="text-sm text-green-700 mb-3">{result} persoane importate cu succes.</p>}

        <div className="flex gap-2">
          <button
            onClick={handleImport}
            disabled={rows.length === 0 || importing || result != null}
            className="flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 rounded-lg transition disabled:opacity-50"
          >
            {importing ? 'Se importă...' : `Importă ${rows.length > 0 ? rows.length : ''} persoane`}
          </button>
          <button onClick={onClose} className="text-sm text-slate-500 px-4 py-2 rounded-lg hover:bg-slate-100">
            {result != null ? 'Închide' : 'Anulează'}
          </button>
        </div>
      </div>
    </div>
  )
}
