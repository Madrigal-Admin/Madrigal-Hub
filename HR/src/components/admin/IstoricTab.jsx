import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Check, X as XIcon, ClipboardList } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { formatDate } from '../../lib/leaveCalculations'
import { ultima, normText, parseNota, formatNota, CALIFICATIVE } from '../../lib/istoricHr'
import DataInput from '@shared/DataInput'
import Alegere from '@shared/Alegere'
import ListaAngajati from './ui/ListaAngajati'
import Fereastra from './ui/Fereastra'
import StareChip from './ui/StareChip'

const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-ring'
const btnPrimary = 'flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 focus-ring disabled:opacity-50 sm:min-h-[38px]'
const btnSecundar = 'flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[38px]'
const btnBara = 'flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-ring'
const btnBaraPrimar = 'flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-[13px] font-semibold text-white hover:bg-brand-700 focus-ring'
// compatibilitate cu ecranul „Completează rezultate", rămas pe tot ecranul
const btnGhost = 'flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 focus-ring'

// Câmp generic (select / număr) după definiția din config.campuri
function Camp({ def, value, onChange }) {
  if (def.type === 'select') {
    return (
      <Alegere className={inputCls} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Alege —</option>
        {def.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Alegere>
    )
  }
  return <input className={inputCls} value={value ?? ''} placeholder={def.placeholder || ''} onChange={(e) => onChange(e.target.value)} />
}

function valideaza(config, vals) {
  if (!vals.data) return 'Alege data.'
  for (const c of config.campuri) {
    if (c.key === 'nota' && Number.isNaN(parseNota(vals.nota))) return 'Nota trebuie să fie între 1 și 5 (ex. 4,6).'
  }
  return ''
}
function payloadDin(config, vals) {
  const p = { [config.campData]: vals.data }
  for (const c of config.campuri) p[c.key] = c.key === 'nota' ? parseNota(vals.nota) : vals[c.key] || null
  return p
}

export default function IstoricTab({ config }) {
  const { titlu, descriere, tabel, campData, cuRezultate, antete, etichetaAdauga, calcStare, ultimText } = config
  const [angajati, setAngajati] = useState([])
  const [randuri, setRanduri] = useState([])
  const [loading, setLoading] = useState(true)
  const [selId, setSelId] = useState(null)
  const [adauga, setAdauga] = useState(false)
  const [vedere, setVedere] = useState('lista') // 'lista' | 'rezultate'
  const [msg, setMsg] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    const [{ data: a }, { data: r }] = await Promise.all([
      supabase
        .from('angajati')
        .select('id, nume_complet, department:departments(name), position:positions(name), hr_contracte(data_inceput_contract)')
        .eq('activ', true)
        .order('nume_complet'),
      supabase.from(tabel).select('*'),
    ])
    setAngajati(a || [])
    setRanduri(r || [])
    setLoading(false)
  }

  const randuriDe = (id) => randuri.filter((r) => r.angajat_id === id).sort((a, b) => b[campData].localeCompare(a[campData]))

  const lista = useMemo(
    () =>
      angajati.map((a) => {
        const proprii = randuri.filter((r) => r.angajat_id === a.id)
        const ult = ultima(proprii, campData)
        const { stare, sub } = calcStare(proprii, a)
        return { id: a.id, nume: a.nume_complet, departament: a.department?.name || '', functie: a.position?.name || '', ult, stare, sub }
      }),
    [angajati, randuri, campData, calcStare]
  )

  if (vedere === 'rezultate') {
    return <Rezultate config={config} angajati={angajati} randuri={randuri} onClose={() => { setVedere('lista'); load() }} />
  }

  const selectat = angajati.find((a) => a.id === selId)
  const textUltim = (r) => (r.ult ? ultimText(r.ult) || '—' : '—')
  const dataUltim = (r) => (r.ult ? formatDate(r.ult[campData]) : '—')
  const stare = (r) => <StareChip stare={r.stare} sub={r.sub} />

  return (
    <div>
      {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
      <ListaAngajati
        titlu={titlu}
        descriere={descriere}
        actiuni={
          <>
            {cuRezultate && (
              <button onClick={() => setVedere('rezultate')} className={btnBara}>
                <ClipboardList size={14} /> Completează rezultate
              </button>
            )}
            <button onClick={() => { setMsg(''); setAdauga(true) }} className={btnBaraPrimar}>
              <Plus size={14} /> {etichetaAdauga}
            </button>
          </>
        }
        randuri={lista}
        incarca={loading}
        eticheta={titlu}
        coloane={[
          { antet: antete.rezumat, celula: textUltim },
          { antet: antete.data, celula: dataUltim },
          { antet: antete.stare, celula: stare, clasa: 'min-w-[230px]' },
        ]}
        telefon={{
          secundar: (r) => [r.departament, r.ult ? [textUltim(r), dataUltim(r)].join(' · ') : 'fără înregistrare', r.sub].filter(Boolean).join(' · '),
          dreapta: (r) => <StareChip stare={r.stare} />,
        }}
        onAlege={(r) => setSelId(r.id)}
      />

      {selectat && (
        <DetaliiAngajat
          config={config}
          angajat={selectat}
          randuri={randuriDe(selectat.id)}
          onClose={() => setSelId(null)}
          onSchimbat={load}
        />
      )}

      {adauga && (
        <AdaugaMultiplu
          config={config}
          angajati={angajati}
          randuri={randuri}
          onClose={() => setAdauga(false)}
          onDone={(m, dataNoua, multipli) => {
            setAdauga(false)
            setMsg(m)
            load()
            if (dataNoua && cuRezultate && multipli) setVedere('rezultate')
          }}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Fereastra cu detaliile unui angajat: ultima înregistrare, următoarea scadență, stare și tot istoricul (editabil)
// ---------------------------------------------------------------------------
function DetaliiAngajat({ config, angajat, randuri, onClose, onSchimbat }) {
  const { campData, campuri, rezumat, antete, etichetaAdauga, calcStare, urmator, ultimText, titlu } = config
  const [editId, setEditId] = useState(null) // id rând | 'nou' | null
  const [form, setForm] = useState({ data: '' })
  const [eroare, setEroare] = useState('')
  const [busy, setBusy] = useState(false)

  const ult = ultima(randuri, campData)
  const { stare, sub } = calcStare(randuri, angajat)

  function deschide(r) {
    setEroare('')
    if (r === 'nou') {
      setForm({ data: '' })
      return setEditId('nou')
    }
    const d = { data: r[campData] }
    for (const c of campuri) d[c.key] = c.key === 'nota' ? formatNota(r.nota) : r[c.key] || ''
    setForm(d)
    setEditId(r.id)
  }

  async function salveaza(e) {
    e.preventDefault()
    const v = valideaza(config, form)
    if (v) return setEroare(v)
    const alt = randuri.find((x) => x[campData] === form.data && x.id !== editId)
    if (alt) return setEroare('Există deja o înregistrare cu această dată.')
    setBusy(true)
    const payload = payloadDin(config, form)
    const { error } = editId === 'nou'
      ? await supabase.from(config.tabel).insert({ angajat_id: angajat.id, ...payload })
      : await supabase.from(config.tabel).update(payload).eq('id', editId)
    setBusy(false)
    if (error) return setEroare('Nu am putut salva. Încearcă din nou.')
    setEditId(null)
    onSchimbat()
  }

  async function sterge(r) {
    if (!confirm(`Ștergi înregistrarea din ${formatDate(r[campData])}?`)) return
    const { error } = await supabase.from(config.tabel).delete().eq('id', r.id)
    if (error) return setEroare('Nu am putut șterge. Încearcă din nou.')
    setEroare('')
    onSchimbat()
  }

  const formular = (
    <form onSubmit={salveaza} className="space-y-3 border-t border-slate-100 bg-[#FBF8F3] p-4 shadow-[inset_3px_0_0_#876B44]">
      <p className="text-[13px] text-slate-500">{editId === 'nou' ? `${etichetaAdauga} pentru ${angajat.nume_complet}` : `Modifici înregistrarea din ${formatDate(form.data)}`}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">{config.etichetaData} <span className="text-rose-600">*</span></label>
          <DataInput className={inputCls} value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
        </div>
        {campuri.map((c) => (
          <div key={c.key}>
            <label className="mb-1 block text-xs font-medium text-slate-600">{c.label}{c.required ? ' *' : ''}</label>
            <Camp def={c} value={form[c.key]} onChange={(v) => setForm({ ...form, [c.key]: v })} />
          </div>
        ))}
      </div>
      {eroare && <p className="text-xs text-rose-600">{eroare}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}><Check size={14} /> Salvează</button>
        <button type="button" onClick={() => setEditId(null)} className={btnSecundar}>Anulează</button>
      </div>
    </form>
  )

  return (
    <Fereastra
      supratitlu={titlu}
      titlu={angajat.nume_complet}
      subtitlu={[angajat.department?.name, angajat.position?.name].filter(Boolean).join(' · ') || '—'}
      ariaLabel={`${titlu}, ${angajat.nume_complet}`}
      latime="max-w-[780px]"
      onClose={onClose}
      subsol={<button type="button" onClick={onClose} className={btnSecundar}>Închide</button>}
    >
      <div className="flex-none bg-[#F8F8F9] p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3.5 py-2.5">
            <p className="text-[12.5px] text-slate-500">{antete.rezumat}</p>
            <p className="text-base font-extrabold leading-snug text-ink">{ult ? ultimText(ult) || '—' : '—'}</p>
            <p className="text-xs text-slate-500">{ult ? formatDate(ult[campData]) : 'fără înregistrare'}</p>
          </div>
          <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3.5 py-2.5">
            <p className="text-[12.5px] text-slate-500">{config.etichetaUrmator}</p>
            <p className="text-base font-extrabold leading-snug text-ink">{urmator(randuri)}</p>
            <p className="text-xs text-slate-500">{config.subUrmator}</p>
          </div>
          <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3.5 py-2.5">
            <p className="mb-1 text-[12.5px] text-slate-500">{antete.stare}</p>
            <StareChip stare={stare} sub={sub} />
          </div>
        </div>
      </div>

      <div className="flex flex-none items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
        <p className="text-sm font-bold text-ink">Istoric</p>
        {editId !== 'nou' && (
          <button type="button" onClick={() => deschide('nou')} className={btnSecundar}>
            <Plus size={14} /> {etichetaAdauga}
          </button>
        )}
      </div>
      {eroare && editId === null && <p className="px-5 pb-2 text-xs text-rose-600">{eroare}</p>}

      <div className="border-t border-[#E5E6E8]">
        {editId === 'nou' && formular}
        {randuri.length === 0 && editId !== 'nou' && <p className="px-5 py-8 text-center text-sm text-slate-400">Nicio înregistrare.</p>}
        {randuri.map((r) =>
          editId === r.id ? (
            <div key={r.id}>{formular}</div>
          ) : (
            <div key={r.id} className="flex items-center gap-2 border-t border-slate-100 py-1.5 pl-4 pr-2 first:border-t-0 sm:pl-5">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold text-ink">{formatDate(r[campData])}</span>
                {rezumat(r) && <span className="text-slate-600"> · {rezumat(r)}</span>}
              </span>
              <button type="button" onClick={() => deschide(r)} aria-label="Editează" title="Editează" className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-ring sm:h-9 sm:w-9"><Pencil size={15} /></button>
              <button type="button" onClick={() => sterge(r)} aria-label="Șterge" title="Șterge" className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 focus-ring sm:h-9 sm:w-9"><Trash2 size={15} /></button>
            </div>
          )
        )}
      </div>
    </Fereastra>
  )
}

// ---------------------------------------------------------------------------
// Fereastra „Adaugă …" pentru unul sau mai mulți angajați odată
// ---------------------------------------------------------------------------
function AdaugaMultiplu({ config, angajati, randuri, onClose, onDone }) {
  const { campData, campuri, etichetaAdauga } = config
  const campuriBulk = campuri.filter((c) => c.bulk)
  const campuriSingur = campuri.filter((c) => !c.bulk)
  const [data, setData] = useState('')
  const [extra, setExtra] = useState({})
  const [cauta, setCauta] = useState('')
  const [dept, setDept] = useState('')
  const [alesi, setAlesi] = useState(new Set())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const departamente = useMemo(() => [...new Set(angajati.map((a) => a.department?.name).filter(Boolean))].sort(), [angajati])
  const vizibili = useMemo(() => {
    const q = normText(cauta.trim())
    return angajati.filter((a) => (!q || normText(a.nume_complet).includes(q)) && (!dept || a.department?.name === dept))
  }, [angajati, cauta, dept])

  const existenti = useMemo(
    () => new Set(randuri.filter((r) => r[campData] === data).map((r) => r.angajat_id)),
    [randuri, data, campData]
  )
  const deAdaugat = [...alesi].filter((id) => !existenti.has(id))
  const sarite = [...alesi].filter((id) => existenti.has(id))
  const unSingur = alesi.size === 1 && campuriSingur.length > 0

  const toggle = (id) => setAlesi((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toateVizibile = vizibili.length > 0 && vizibili.every((a) => alesi.has(a.id))
  const toggleToate = () => setAlesi((s) => {
    const n = new Set(s)
    if (toateVizibile) vizibili.forEach((a) => n.delete(a.id))
    else vizibili.forEach((a) => n.add(a.id))
    return n
  })

  async function confirma(e) {
    e.preventDefault()
    setError('')
    if (!data) return setError('Alege data.')
    for (const c of campuriBulk) if (c.required && !extra[c.key]) return setError(`Alege: ${c.label}.`)
    if (unSingur && Number.isNaN(parseNota(extra.nota))) return setError('Nota trebuie să fie între 1 și 5 (ex. 4,6).')
    if (alesi.size === 0) return setError('Alege cel puțin un angajat.')
    if (deAdaugat.length === 0) return setError('Toți angajații aleși au deja o înregistrare cu această dată.')
    setBusy(true)
    const rows = deAdaugat.map((id) => {
      const r = { angajat_id: id, [campData]: data }
      for (const c of campuriBulk) r[c.key] = extra[c.key] || null
      if (unSingur) for (const c of campuriSingur) r[c.key] = c.key === 'nota' ? parseNota(extra.nota) : extra[c.key] || null
      return r
    })
    const { error: err } = await supabase.from(config.tabel).insert(rows)
    setBusy(false)
    if (err) return setError('Nu am putut salva. Nu s-a adăugat nimic.')
    onDone(`Am adăugat ${rows.length} ${rows.length === 1 ? 'înregistrare' : 'înregistrări'}${sarite.length ? ` (${sarite.length} sărite — aveau deja această dată)` : ''}.`, data, rows.length > 1)
  }

  const nrText = deAdaugat.length === 1 ? '1 angajat' : `${deAdaugat.length} angajați`

  return (
    <Fereastra
      titlu={etichetaAdauga}
      ariaLabel={etichetaAdauga}
      latime="max-w-[640px]"
      onClose={onClose}
      subsol={
        <>
          <button type="button" onClick={onClose} className={btnSecundar}>Anulează</button>
          <button type="submit" form="form-adauga-multiplu" disabled={busy} className={btnPrimary}>
            <Plus size={14} /> {deAdaugat.length > 0 ? `Adaugă pentru ${nrText}` : 'Adaugă'}
          </button>
        </>
      }
    >
      <form id="form-adauga-multiplu" onSubmit={confirma} className="space-y-3.5 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">{config.etichetaData} <span className="text-rose-600">*</span></label>
            <DataInput className={inputCls} value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          {campuriBulk.map((c) => (
            <div key={c.key}>
              <label className="mb-1 block text-xs font-medium text-slate-600">{c.label}{c.required ? ' *' : ''}</label>
              <Camp def={c} value={extra[c.key]} onChange={(v) => setExtra({ ...extra, [c.key]: v })} />
            </div>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Angajați <span className="text-rose-600">*</span></label>
          <div className="overflow-hidden rounded-lg border border-slate-300">
            <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50 p-2">
              <input value={cauta} onChange={(e) => setCauta(e.target.value)} placeholder="Caută…" aria-label="Caută angajat" className="min-h-[40px] min-w-[120px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus-ring" />
              {departamente.length > 1 && (
                <Alegere value={dept} onChange={(e) => setDept(e.target.value)} className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm focus-ring">
                  <option value="">Toate departamentele</option>
                  {departamente.map((d) => <option key={d} value={d}>{d}</option>)}
                </Alegere>
              )}
              <button type="button" onClick={toggleToate} className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-ring">
                {toateVizibile ? 'Deselectează lista' : 'Selectează toți din listă'}
              </button>
            </div>
            <div className="max-h-[300px] overflow-y-auto">
              {vizibili.map((a) => (
                <label key={a.id} className={`flex min-h-[44px] cursor-pointer items-center gap-3 border-t border-slate-100 px-3 py-1.5 text-sm first:border-t-0 hover:bg-slate-50 ${alesi.has(a.id) ? 'bg-[#FAF6EE]' : ''}`}>
                  <input type="checkbox" checked={alesi.has(a.id)} onChange={() => toggle(a.id)} className="h-[18px] w-[18px] flex-none accent-[#876B44]" />
                  <span className={`flex-1 ${alesi.has(a.id) ? 'font-semibold' : ''} text-slate-800`}>{a.nume_complet}</span>
                  <span className="text-xs text-slate-500">{a.department?.name || ''}</span>
                  {data && existenti.has(a.id) && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">deja înregistrat</span>}
                </label>
              ))}
              {vizibili.length === 0 && <p className="px-3 py-4 text-center text-sm text-slate-400">Niciun angajat găsit.</p>}
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {alesi.size === 0 ? 'Alege unul sau mai mulți angajați.' : `${alesi.size} ${alesi.size === 1 ? 'angajat selectat' : 'angajați selectați'}.`}
            {sarite.length > 0 && <span className="text-amber-700"> {sarite.length} vor fi sărite (au deja această dată).</span>}
            {campuriSingur.length > 0 && alesi.size > 1 && ' Rezultatele se completează apoi din „Completează rezultate”.'}
          </p>
        </div>

        {unSingur && (
          <div className="grid gap-3 sm:grid-cols-2">
            {campuriSingur.map((c) => (
              <div key={c.key}>
                <label className="mb-1 block text-xs font-medium text-slate-600">{c.label} <span className="text-slate-400">(opțional)</span></label>
                <Camp def={c} value={extra[c.key]} onChange={(v) => setExtra({ ...extra, [c.key]: v })} />
              </div>
            ))}
          </div>
        )}
        {error && <p className="text-xs text-rose-600">{error}</p>}
      </form>
    </Fereastra>
  )
}

// ---------------------------------------------------------------------------
// Completarea rezultatelor (calificativ + notă) pentru o dată de evaluare
// ---------------------------------------------------------------------------
function Rezultate({ config, angajati, randuri, onClose }) {
  const { campData, tabel } = config
  const date = useMemo(() => [...new Set(randuri.map((r) => r[campData]))].sort().reverse(), [randuri, campData])
  const [data, setData] = useState(date[0] || '')
  const [vals, setVals] = useState({})
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const rows = useMemo(
    () => randuri.filter((r) => r[campData] === data)
      .map((r) => ({ r, nume: angajati.find((a) => a.id === r.angajat_id)?.nume_complet || '—' }))
      .sort((a, b) => a.nume.localeCompare(b.nume, 'ro')),
    [randuri, data, angajati, campData]
  )
  useEffect(() => {
    const v = {}
    rows.forEach(({ r }) => { v[r.id] = { calificativ: r.calificativ || '', nota: formatNota(r.nota) } })
    setVals(v)
  }, [data]) // eslint-disable-line

  async function salveaza() {
    setError(''); setMsg('')
    const schimbari = []
    for (const { r, nume } of rows) {
      const v = vals[r.id]
      if (!v) continue
      const nota = parseNota(v.nota)
      if (Number.isNaN(nota)) return setError(`Nota lui ${nume} trebuie să fie între 1 și 5 (ex. 4,6).`)
      if ((v.calificativ || null) !== (r.calificativ || null) || nota !== (r.nota === null || r.nota === undefined ? null : Number(r.nota))) {
        schimbari.push({ id: r.id, calificativ: v.calificativ || null, nota })
      }
    }
    if (schimbari.length === 0) return setMsg('Nimic de salvat.')
    setBusy(true)
    const rez = await Promise.all(schimbari.map((s) => supabase.from(tabel).update({ calificativ: s.calificativ, nota: s.nota }).eq('id', s.id)))
    setBusy(false)
    if (rez.some((x) => x.error)) return setError('Unele rânduri nu s-au salvat. Încearcă din nou.')
    setMsg(`Am salvat ${schimbari.length} evaluări.`)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-ink">Evaluări — completează rezultatele</h2>
        <button onClick={onClose} className={btnGhost}><XIcon size={13} /> Înapoi</button>
      </div>
      {date.length === 0 ? (
        <p className="text-sm text-slate-500">Nu există evaluări înregistrate.</p>
      ) : (
        <>
          <div className="max-w-xs">
            <label className="mb-1 block text-xs font-medium text-slate-600">Data evaluării</label>
            <Alegere className={inputCls} value={data} onChange={(e) => setData(e.target.value)}>
              {date.map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
            </Alegere>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr><th className="px-4 py-2 font-medium">Angajat</th><th className="px-4 py-2 font-medium">Calificativ</th><th className="px-4 py-2 font-medium">Nota (1–5)</th></tr>
              </thead>
              <tbody>
                {rows.map(({ r, nume }) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-medium text-slate-800">{nume}</td>
                    <td className="px-4 py-2">
                      <Alegere className={inputCls} value={vals[r.id]?.calificativ || ''} onChange={(e) => setVals({ ...vals, [r.id]: { ...vals[r.id], calificativ: e.target.value } })}>
                        <option value="">—</option>
                        {CALIFICATIVE.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </Alegere>
                    </td>
                    <td className="px-4 py-2">
                      <input className={`${inputCls} max-w-[110px]`} value={vals[r.id]?.nota ?? ''} placeholder="ex. 4,6" onChange={(e) => setVals({ ...vals, [r.id]: { ...vals[r.id], nota: e.target.value } })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {msg && <p className="text-sm text-emerald-700">{msg}</p>}
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <button onClick={salveaza} disabled={busy} className={btnPrimary}><Check size={14} /> Salvează toate</button>
        </>
      )}
    </div>
  )
}
