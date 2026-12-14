import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Download, Lock, RotateCcw, Search, X } from 'lucide-react'
import { supabase } from '../supabaseClient'
import Alegere from '@shared/Alegere'

// Jurnal activitate: cine a adăugat / modificat / șters ce, în toate tool-urile.
// Rândurile le scrie baza de date (migrarea 31); le vede doar adminul Hub. Păstrare 12 luni.

const PAGINA = 100

const TOOLURI = ['Taskuri', 'Evenimente', 'HR', 'Angajați', 'Acces', 'Secretariat', 'Invitații', 'Financiar', 'Rapoarte', 'Ghid', 'Administrativ', 'Altele']

const ACTIUNI = {
  adaugare: { nume: 'Adăugare', clasa: 'bg-emerald-50 text-emerald-700' },
  modificare: { nume: 'Modificare', clasa: 'bg-amber-50 text-amber-800' },
  stergere: { nume: 'Ștergere', clasa: 'bg-rose-50 text-rose-700' },
}

const PERIOADE = [
  ['azi', 'Azi'],
  ['7', 'Ultimele 7 zile'],
  ['30', 'Ultimele 30 de zile'],
  ['90', 'Ultimele 3 luni'],
  ['365', 'Ultimele 12 luni'],
]

const ACTORI_SPECIALI = [
  ['__sistem', 'Sistem (automat / sincronizare)'],
  ['__public', 'Pagină publică (RSVP / link extern)'],
]

// denumiri prietenoase pentru câmpurile cele mai des întâlnite
const CAMPURI = {
  titlu: 'Titlu', status: 'Status', termen: 'Termen', prioritate: 'Prioritate', descriere: 'Descriere',
  responsabil_id: 'Responsabil', creat_de: 'Creat de', angajat_id: 'Angajat', tag: 'Tag', tip: 'Tip',
  start_date: 'Data început', end_date: 'Data sfârșit', working_days: 'Zile', leave_type: 'Tip concediu',
  deduction: 'Distribuție zile', cancel_reason: 'Motiv anulare', cancelled_at: 'Anulată la', reviewed_at: 'Aprobată/respinsă la',
  employee_name: 'Angajat', nume: 'Nume', prenume: 'Prenume', nume_complet: 'Nume complet', email: 'E-mail',
  rol: 'Rol', tool: 'Tool', data: 'Data', data_sfarsit: 'Data sfârșit', ora_inceput: 'Ora început', ora_sfarsit: 'Ora sfârșit',
  locatie: 'Locație', localitate: 'Localitate', judet: 'Județ', link_document: 'Link document', terminat_la: 'Terminat la',
  activ: 'Activ', label: 'Denumire', created_at: 'Creat la', id: 'ID',
}

const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function dataOra(s) {
  const d = new Date(s)
  const azi = new Date()
  const ieri = new Date(Date.now() - 864e5)
  const ora = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (ymd(d) === ymd(azi)) return `azi ${ora}`
  if (ymd(d) === ymd(ieri)) return `ieri ${ora}`
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${ora}`
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO = /^\d{4}-\d{2}-\d{2}(T|\s)\d{2}:\d{2}/
const ZI = /^\d{4}-\d{2}-\d{2}$/

function valoare(v, numeAngajat) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Da' : 'Nu'
  if (typeof v === 'object') return JSON.stringify(v)
  const s = String(v)
  if (UUID.test(s)) return numeAngajat[s] || s
  if (ZI.test(s)) return s.split('-').reverse().join('.')
  if (ISO.test(s)) return dataOra(s)
  return s
}

// curăță textul de căutare de caracterele care ar strica filtrul trimis la baza de date
const curata = (s) => s.replace(/[,()%*\\]/g, ' ').trim()

export default function AdminJurnal() {
  const [randuri, setRanduri] = useState([])
  const [angajati, setAngajati] = useState([])
  const [loading, setLoading] = useState(true)
  const [maiSunt, setMaiSunt] = useState(false)
  const [eroare, setEroare] = useState('')
  const [deschis, setDeschis] = useState(null)
  const [f, setF] = useState({ q: '', actor: '', tool: '', actiune: '', perioada: '7' })
  const [qAplicat, setQAplicat] = useState('')

  useEffect(() => {
    supabase
      .from('angajati')
      .select('id, nume_complet')
      .order('nume_complet')
      .then(({ data }) => setAngajati(data || []))
  }, [])

  // căutarea se aplică la o mică pauză după tastare
  useEffect(() => {
    const t = setTimeout(() => setQAplicat(curata(f.q)), 350)
    return () => clearTimeout(t)
  }, [f.q])

  useEffect(() => {
    incarca(false)
  }, [qAplicat, f.actor, f.tool, f.actiune, f.perioada]) // eslint-disable-line react-hooks/exhaustive-deps

  const numeAngajat = useMemo(() => Object.fromEntries(angajati.map((a) => [a.id, a.nume_complet])), [angajati])

  function interogare() {
    let q = supabase.from('jurnal_activitate').select('*').order('created_at', { ascending: false })
    if (f.perioada === 'azi') {
      const d = new Date()
      d.setHours(0, 0, 0, 0)
      q = q.gte('created_at', d.toISOString())
    } else {
      q = q.gte('created_at', new Date(Date.now() - Number(f.perioada) * 864e5).toISOString())
    }
    if (f.actor === '__sistem') q = q.like('actor_nume', 'Sistem%')
    else if (f.actor === '__public') q = q.like('actor_nume', 'Pagină publică%')
    else if (f.actor) q = q.eq('angajat_id', f.actor)
    if (f.tool) q = q.eq('tool', f.tool)
    if (f.actiune) q = q.eq('actiune', f.actiune)
    if (qAplicat) q = q.or(`eticheta.ilike.*${qAplicat}*,actor_nume.ilike.*${qAplicat}*,tabel.ilike.*${qAplicat}*`)
    return q
  }

  async function incarca(maiMulte) {
    setLoading(true)
    setEroare('')
    const de = maiMulte ? randuri.length : 0
    const { data, error } = await interogare().range(de, de + PAGINA - 1)
    if (error) {
      setEroare(
        /jurnal_activitate/.test(error.message)
          ? 'Jurnalul nu e instalat încă (rulează migrarea 31 în Supabase).'
          : 'Nu am putut încărca jurnalul: ' + error.message
      )
      setLoading(false)
      return
    }
    setRanduri(maiMulte ? [...randuri, ...(data || [])] : data || [])
    setMaiSunt((data || []).length === PAGINA)
    setLoading(false)
  }

  async function exporta() {
    const XLSX = await import('xlsx')
    const antet = ['Data', 'Utilizator', 'Acțiune', 'Tool', 'Tabel', 'Element', 'Ce s-a schimbat']
    const rows = randuri.map((r) => [
      new Date(r.created_at),
      r.actor_nume,
      ACTIUNI[r.actiune]?.nume || r.actiune,
      r.tool,
      r.tabel,
      r.eticheta || '',
      rezumat(r),
    ])
    const ws = XLSX.utils.aoa_to_sheet([antet, ...rows], { cellDates: true })
    rows.forEach((_, i) => {
      const c = ws[XLSX.utils.encode_cell({ r: i + 1, c: 0 })]
      if (c) c.z = 'dd.mm.yyyy hh:mm'
    })
    ws['!cols'] = [17, 28, 12, 13, 22, 40, 80].map((wch) => ({ wch }))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Jurnal')
    XLSX.writeFile(wb, `jurnal-activitate-${ymd(new Date())}.xlsx`, { cellDates: true })
  }

  // un rând de text cu modificările (pentru rândul închis și pentru Excel)
  function rezumat(r) {
    if (r.actiune !== 'modificare') return ''
    return Object.keys(r.nou || {})
      .map((k) => `${CAMPURI[k] || k}: ${valoare(r.vechi?.[k], numeAngajat)} → ${valoare(r.nou[k], numeAngajat)}`)
      .join(' · ')
  }

  const setCamp = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  const filtreActive = f.q || f.actor || f.tool || f.actiune || f.perioada !== '7'
  const sel = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm'

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-800">Jurnal activitate</h2>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          <Lock size={12} /> vizibil doar adminului Hub · păstrat 12 luni
        </span>
      </div>
      <p className="mb-5 text-sm text-slate-500">
        Cine a adăugat, modificat sau șters ceva în oricare tool. Se înregistrează automat de baza de date și nu poate fi
        modificat din aplicație.
      </p>

      <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="block lg:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-slate-600">Caută</span>
          <span className="relative block">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={f.q} onChange={setCamp('q')} placeholder="Titlu, nume, tabel" className={`${sel} pl-8`} />
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-600">Utilizator</span>
          <Alegere value={f.actor} onChange={setCamp('actor')} className={sel}>
            <option value="">Toți</option>
            {ACTORI_SPECIALI.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
            {angajati.map((a) => (
              <option key={a.id} value={a.id}>{a.nume_complet}</option>
            ))}
          </Alegere>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-600">Tool</span>
          <Alegere value={f.tool} onChange={setCamp('tool')} className={sel}>
            <option value="">Toate</option>
            {TOOLURI.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Alegere>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-600">Acțiune</span>
          <Alegere value={f.actiune} onChange={setCamp('actiune')} className={sel}>
            <option value="">Toate</option>
            {Object.entries(ACTIUNI).map(([k, a]) => (
              <option key={k} value={k}>{a.nume}</option>
            ))}
          </Alegere>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-600">Perioadă</span>
          <Alegere value={f.perioada} onChange={setCamp('perioada')} className={sel}>
            {PERIOADE.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Alegere>
        </label>
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="flex items-center gap-3">
          {randuri.length}
          {maiSunt ? '+' : ''} acțiuni
          {filtreActive && (
            <button
              onClick={() => setF({ q: '', actor: '', tool: '', actiune: '', perioada: '7' })}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100"
            >
              <X size={12} /> Resetează filtrele
            </button>
          )}
        </span>
        <button
          onClick={exporta}
          disabled={randuri.length === 0}
          className="flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download size={12} /> Export Excel
        </button>
      </div>

      {eroare && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{eroare}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {!loading && randuri.length === 0 && !eroare && (
          <p className="px-4 py-6 text-sm text-slate-500">Nicio acțiune în perioada și cu filtrele alese.</p>
        )}
        {randuri.map((r) => {
          const a = ACTIUNI[r.actiune] || { nume: r.actiune, clasa: 'bg-slate-100 text-slate-600' }
          const e = deschis === r.id
          const rez = rezumat(r)
          return (
            <div key={r.id} className="border-b border-slate-100 last:border-b-0">
              <button
                onClick={() => setDeschis(e ? null : r.id)}
                className="flex w-full items-start gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
              >
                <span className="w-20 shrink-0 pt-0.5 text-xs text-slate-500">{dataOra(r.created_at)}</span>
                <span className="w-44 shrink-0 truncate text-slate-800" title={r.actor_nume}>{r.actor_nume}</span>
                <span className="w-24 shrink-0">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${a.clasa}`}>{a.nume}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-700">{r.tool}</span>
                  <span className="text-slate-600"> · {r.eticheta || r.tabel}</span>
                  {r.anulare_pentru && (
                    <span className="ml-2 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">anulare</span>
                  )}
                  {r.anulat_la && (
                    <span className="ml-2 whitespace-nowrap rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-white">
                      anulată de {r.anulat_de}
                    </span>
                  )}
                  {rez && !e && <span className="block truncate text-xs text-slate-500">{rez}</span>}
                </span>
                <span className="shrink-0 text-slate-400">{e ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
              </button>
              {e && <Detalii r={r} numeAngajat={numeAngajat} onAnulat={() => incarca(false)} />}
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex justify-center">
        {loading && <p className="text-sm text-slate-500">Se încarcă…</p>}
        {!loading && maiSunt && (
          <button
            onClick={() => incarca(true)}
            className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Încarcă mai multe
          </button>
        )}
      </div>
    </div>
  )
}

function Detalii({ r, numeAngajat, onAnulat }) {
  const date = r.actiune === 'adaugare' ? r.nou : r.actiune === 'stergere' ? r.vechi : r.nou
  const chei = Object.keys(date || {})
  const [grup, setGrup] = useState(null) // toate schimbările din aceeași operațiune
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { tip: 'eroare' | 'conflict' | 'ok', text }

  useEffect(() => {
    if (!r.tx) return
    supabase
      .from('jurnal_activitate')
      .select('id, actiune, tabel, eticheta')
      .eq('tx', r.tx)
      .order('id')
      .then(({ data }) => setGrup(data || []))
  }, [r.tx])

  async function anuleaza(forteaza) {
    setBusy(true)
    setMsg(null)
    const { data, error } = await supabase.rpc('jurnal_anuleaza', { p_tx: r.tx, p_forteaza: forteaza })
    setBusy(false)
    if (error) {
      const text = error.message || 'Eroare necunoscută'
      setMsg(text.startsWith('CONFLICT:') ? { tip: 'conflict', text: text.replace('CONFLICT: ', '') } : { tip: 'eroare', text })
      return
    }
    setMsg({ tip: 'ok', text: data })
    setConfirm(false)
    setTimeout(onAnulat, 900)
  }

  const altele = (grup || []).filter((g) => g.id !== r.id)

  return (
    <div className="bg-slate-50 px-3 pb-3 pt-1 text-xs sm:pl-[104px]">
      <p className="mb-2 text-slate-500">
        {r.actiune === 'adaugare' && 'Elementul adăugat:'}
        {r.actiune === 'stergere' && 'Elementul șters (cum arăta înainte de ștergere):'}
        {r.actiune === 'modificare' && 'Câmpurile schimbate:'}
        <span className="ml-2 text-slate-400">tabel {r.tabel}{r.rand_id ? ` · id ${r.rand_id}` : ''}</span>
      </p>
      <table className="w-full table-fixed">
        <tbody>
          {chei.map((k) => (
            <tr key={k} className="align-top">
              <td className="w-40 py-0.5 pr-3 text-slate-500">{CAMPURI[k] || k}</td>
              {r.actiune === 'modificare' ? (
                <td className="break-words py-0.5 text-slate-700">
                  <span className="text-rose-700 line-through decoration-rose-300">{valoare(r.vechi?.[k], numeAngajat)}</span>
                  <span className="mx-1.5 text-slate-400">→</span>
                  <span className="text-emerald-800">{valoare(r.nou?.[k], numeAngajat)}</span>
                </td>
              ) : (
                <td className="break-words py-0.5 text-slate-700">{valoare(date[k], numeAngajat)}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {altele.length > 0 && (
        <div className="mt-3 text-slate-500">
          Din aceeași operațiune ({grup.length} schimbări în total):
          <ul className="mt-1 list-disc pl-5">
            {altele.slice(0, 8).map((g) => (
              <li key={g.id}>
                {ACTIUNI[g.actiune]?.nume || g.actiune} · {g.eticheta || g.tabel}
                <span className="text-slate-400"> ({g.tabel})</span>
              </li>
            ))}
            {altele.length > 8 && <li>… și încă {altele.length - 8}</li>}
          </ul>
        </div>
      )}

      {r.tx && !r.anulat_la && (
        <div className="mt-3">
          {!confirm && msg?.tip !== 'ok' && (
            <button
              onClick={() => setConfirm(true)}
              className="flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw size={12} /> Anulează această acțiune
            </button>
          )}
          {confirm && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <p>
                {r.actiune === 'adaugare' && 'Elementul adăugat va fi șters'}
                {r.actiune === 'stergere' && 'Elementul șters va fi refăcut exact cum era'}
                {r.actiune === 'modificare' && 'Câmpurile vor reveni la valorile vechi'}
                {grup && grup.length > 1 ? `, împreună cu celelalte ${grup.length - 1} schimbări din aceeași operațiune.` : '.'}{' '}
                Anularea apare și ea în jurnal și poate fi, la rândul ei, anulată. Persoanele implicate pot primi din nou
                notificări (ex. „Ai primit un task”).
              </p>
              {msg?.tip === 'conflict' && (
                <p className="mt-2 font-medium text-rose-700">
                  {msg.text} Forțarea suprascrie ce s-a schimbat între timp.
                </p>
              )}
              {msg?.tip === 'eroare' && <p className="mt-2 font-medium text-rose-700">{msg.text}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {msg?.tip === 'conflict' ? (
                  <button
                    onClick={() => anuleaza(true)}
                    disabled={busy}
                    className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {busy ? 'Se anulează…' : 'Forțează anularea'}
                  </button>
                ) : (
                  <button
                    onClick={() => anuleaza(false)}
                    disabled={busy}
                    className="rounded-full bg-slate-800 px-3 py-1 font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                  >
                    {busy ? 'Se anulează…' : 'Da, anulează'}
                  </button>
                )}
                <button
                  onClick={() => { setConfirm(false); setMsg(null) }}
                  className="rounded-full border border-amber-300 bg-white px-3 py-1 font-medium text-amber-900 hover:bg-amber-100"
                >
                  Renunță
                </button>
              </div>
            </div>
          )}
          {msg?.tip === 'ok' && <p className="font-medium text-emerald-700">{msg.text}</p>}
        </div>
      )}
      {r.anulat_la && (
        <p className="mt-3 text-slate-500">
          Operațiunea a fost anulată de {r.anulat_de} pe {dataOra(r.anulat_la)}.
        </p>
      )}
    </div>
  )
}
