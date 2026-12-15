import { useEffect, useState } from 'react'
import { Check, X, Pencil, Save, X as XIcon, Plus, FileDown, ArrowRight, Search, Download, FileText } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import {
  formatDate,
  buildDeduction,
  getContracte,
  getContractPrincipal,
  contractActivInPerioada,
  aniDinDeduction,
  etichetaContract,
  countLeaveDays,
  calculateBalance,
  TYPES_THAT_DEDUCT_BALANCE,
  LEAVE_TYPES,
  STATUS_LABELS_ADMIN,
  DOCX_AVAILABLE_STATUSES,
} from '../../lib/leaveCalculations'
import {
  downloadFilledLeaveRequestDocx,
  downloadLeaveRequestsZip,
  downloadLeaveRequestsMergedDocx,
  templateSupportsType,
} from '../../lib/generateLeaveDocx'
import DataInput from '@shared/DataInput'
import Alegere from '@shared/Alegere'
import Fereastra from './ui/Fereastra'

// căutare fără diacritice și fără majuscule
function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[șşȘŞ]/g, 's')
    .replace(/[țţȚŢ]/g, 't')
    .toLowerCase()
}

const SORTARI = [
  ['start_desc', 'Început concediu (recente întâi)'],
  ['start_asc', 'Început concediu (vechi întâi)'],
  ['nume', 'Nume A→Z'],
  ['creat_desc', 'Data trimiterii (recente întâi)'],
]

const FILTRE_GOALE = { q: '', status: '', tip: '', dept: '', deLa: '', panaLa: '', sort: 'start_desc' }

const now = new Date()
const CURRENT_YEAR = now.getFullYear()
const YEAR_Y2 = CURRENT_YEAR - 2
const YEAR_Y1 = CURRENT_YEAR - 1
const YEAR_Y = CURRENT_YEAR

// `comutator`: bara cu cele 3 taburi (Concedii / Adeverințe / Rapoarte), afișată în rândul de sus, lângă „Adaugă cerere".
export default function ApprovalsTab({ comutator }) {
  const [requests, setRequests] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ recoveries: 0, contracte: {} })
  const [editError, setEditError] = useState('')
  const [docBusyId, setDocBusyId] = useState(null)
  const [docErrorId, setDocErrorId] = useState(null)
  const [cancelId, setCancelId] = useState(null) // cererea pentru care se cere confirmarea anulării
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [editCtx, setEditCtx] = useState(null) // date pentru soldurile afișate la editarea distribuției
  const [filtre, setFiltre] = useState(FILTRE_GOALE)
  const [selectate, setSelectate] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState('')
  const [bulkError, setBulkError] = useState('')

  // la orice schimbare de filtre se golește selecția, ca să nu descarci cereri pe care nu le mai vezi
  useEffect(() => {
    setSelectate(new Set())
  }, [filtre])

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)
    const [{ data }, { data: emps }] = await Promise.all([
      supabase.from('leave_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('angajati').select('id, department:departments(name), position:positions(name), hr_contracte(*, attribution:attributions(name))'),
    ])
    setRequests(data || [])
    setEmployees(emps || [])
    setLoading(false)
  }

  async function handleDownloadDocx(request) {
    setDocErrorId(null)
    setDocBusyId(request.id)
    try {
      const employee = employees.find((e) => e.id === request.angajat_id)
      await downloadFilledLeaveRequestDocx(request, employee)
    } catch (err) {
      setDocErrorId(request.id)
    }
    setDocBusyId(null)
  }

  async function moveToPending(id) {
    setBusyId(id)
    await supabase.from('leave_requests').update({ status: 'pending' }).eq('id', id)
    await load()
    setBusyId(null)
  }

  async function approve(request) {
    setBusyId(request.id)

    let deduction = {}

    if (TYPES_THAT_DEDUCT_BALANCE.includes(request.leave_type)) {
      const [{ data: employee }, { data: otherApproved }, { data: recoveries }] = await Promise.all([
        supabase.from('angajati').select('*, hr_profil_angajat(*), hr_contracte(*, attribution:attributions(name))').eq('id', request.angajat_id).maybeSingle(),
        supabase
          .from('leave_requests')
          .select('*')
          .eq('angajat_id', request.angajat_id)
          .eq('status', 'approved')
          .neq('id', request.id),
        supabase.from('overtime_recoveries').select('*').eq('angajat_id', request.angajat_id),
      ])

      if (employee) {
        // Recuperările se scad o singură dată, restul zilelor din FIECARE
        // contract în vigoare în perioada concediului.
        deduction = buildDeduction(request, employee, otherApproved || [], recoveries || [])
      }
    }

    await supabase
      .from('leave_requests')
      .update({ status: 'approved', reviewed_at: new Date().toISOString(), deduction })
      .eq('id', request.id)

    await load()
    setBusyId(null)
  }

  // Anulează o cerere deja aprobată: rămâne în istoric (cu motiv), dar nu mai scade din sold
  // și nu mai apare în nicio listă de concedii aprobate. Zilele se întorc automat în sold.
  async function anuleaza(r) {
    setBusyId(r.id)
    setCancelError('')
    const { error } = await supabase
      .from('leave_requests')
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: cancelReason.trim() || null })
      .eq('id', r.id)
    if (error) {
      setCancelError('Nu am putut anula cererea: ' + error.message)
      setBusyId(null)
      return
    }
    setCancelId(null)
    setCancelReason('')
    await load()
    setBusyId(null)
  }

  async function reject(id) {
    setBusyId(id)
    await supabase
      .from('leave_requests')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString() })
      .eq('id', id)
    await load()
    setBusyId(null)
  }

  // Contractele afișate la editarea distribuției unei cereri: cele în vigoare
  // în perioada concediului + orice contract care apare deja în distribuție.
  function contractePentruCerere(r) {
    const emp = employees.find((e) => e.id === r.angajat_id)
    const toate = getContracte(emp)
    const dinDeduction = Object.keys((r.deduction || {}).contracte || {})
    return toate.filter(
      (c) => contractActivInPerioada(c, r.start_date, r.end_date) || dinDeduction.includes(c.id)
    )
  }

  // Soldurile disponibile pentru redistribuire = soldul calculat fără această cerere
  // (zilele ei se pun la loc, ca să vezi cât poți muta între ani).
  async function incarcaSolduri(r) {
    setEditCtx({ id: r.id, loading: true })
    const [{ data: employee }, { data: alte }, { data: recs }] = await Promise.all([
      supabase
        .from('angajati')
        .select('*, hr_profil_angajat(*), hr_contracte(*, attribution:attributions(name))')
        .eq('id', r.angajat_id)
        .maybeSingle(),
      supabase.from('leave_requests').select('*').eq('angajat_id', r.angajat_id).eq('status', 'approved').neq('id', r.id),
      supabase.from('overtime_recoveries').select('*').eq('angajat_id', r.angajat_id),
    ])
    setEditCtx({ id: r.id, loading: false, employee, alte: alte || [], recs: recs || [] })
  }

  function startEdit(r) {
    setEditingId(r.id)
    setEditError('')
    incarcaSolduri(r)
    const emp = employees.find((e) => e.id === r.angajat_id)
    const principalId = getContractPrincipal(emp)?.id
    const d = r.deduction || {}
    const contracte = {}
    for (const c of contractePentruCerere(r)) {
      const ani = aniDinDeduction(d, c.id, principalId)
      contracte[c.id] = {
        y2: ani[String(YEAR_Y2)] || 0,
        y1: ani[String(YEAR_Y1)] || 0,
        y: ani[String(YEAR_Y)] || 0,
      }
    }
    setEditForm({ recoveries: d.recoveries || 0, contracte })
  }

  async function descarcaSelectate(fel) {
    setBulkError('')
    setBulkBusy(fel)
    try {
      const items = requests
        .filter((r) => selectate.has(r.id))
        .sort((a, b) => (a.employee_name || '').localeCompare(b.employee_name || '', 'ro'))
        .map((r) => ({ request: r, employee: employees.find((e) => e.id === r.angajat_id) }))
      if (fel === 'zip') await downloadLeaveRequestsZip(items)
      else await downloadLeaveRequestsMergedDocx(items)
    } catch (err) {
      setBulkError('Nu am putut genera documentele. Încearcă din nou.')
    }
    setBulkBusy('')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditError('')
  }

  async function saveEdit(r) {
    const recuperari = Number(editForm.recoveries || 0)
    const ids = Object.keys(editForm.contracte)

    for (const id of ids) {
      const c = editForm.contracte[id]
      const sum = recuperari + Number(c.y2 || 0) + Number(c.y1 || 0) + Number(c.y || 0)
      if (Math.abs(sum - Number(r.working_days)) > 0.01) {
        const emp = employees.find((e) => e.id === r.angajat_id)
        const contract = getContracte(emp).find((x) => x.id === id)
        setEditError(
          `Pentru ${etichetaContract(contract)}: recuperările + cele 3 câmpuri trebuie să fie exact ${r.working_days} zile (acum: ${sum}).`
        )
        return
      }
    }
    if (ids.length === 0 && Math.abs(recuperari - Number(r.working_days)) > 0.01) {
      setEditError(`Suma trebuie să fie exact ${r.working_days} zile (acum: ${recuperari}).`)
      return
    }

    const contracte = {}
    for (const id of ids) {
      const c = editForm.contracte[id]
      contracte[id] = {
        [String(YEAR_Y2)]: Number(c.y2) || 0,
        [String(YEAR_Y1)]: Number(c.y1) || 0,
        [String(YEAR_Y)]: Number(c.y) || 0,
      }
    }

    setBusyId(r.id)
    await supabase
      .from('leave_requests')
      .update({ deduction: { recoveries: recuperari, contracte } })
      .eq('id', r.id)
    await load()
    setBusyId(null)
    setEditingId(null)
  }

  if (loading) return <p className="text-sm text-slate-500">Se încarcă…</p>

  const submitted = requests.filter((r) => r.status === 'submitted')
  const pending = requests.filter((r) => r.status === 'pending')
  const history = requests.filter((r) => r.status === 'approved' || r.status === 'rejected' || r.status === 'cancelled')
  const deptDe = (r) => employees.find((e) => e.id === r.angajat_id)?.department?.name || ''
  const departamente = [...new Set(employees.map((e) => e.department?.name).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'ro')
  )
  const qn = norm(filtre.q.trim())
  const istoricAfisat = history
    .filter((r) => {
      if (qn && !norm(`${r.employee_name} ${r.reason || ''} ${r.cancel_reason || ''}`).includes(qn)) return false
      if (filtre.status && r.status !== filtre.status) return false
      if (filtre.tip && r.leave_type !== filtre.tip) return false
      if (filtre.dept && deptDe(r) !== filtre.dept) return false
      if (filtre.deLa && r.end_date < filtre.deLa) return false
      if (filtre.panaLa && r.start_date > filtre.panaLa) return false
      return true
    })
    .sort((a, b) => {
      if (filtre.sort === 'start_asc') return (a.start_date || '').localeCompare(b.start_date || '')
      if (filtre.sort === 'nume') return (a.employee_name || '').localeCompare(b.employee_name || '', 'ro')
      if (filtre.sort === 'creat_desc') return (b.created_at || '').localeCompare(a.created_at || '')
      return (b.start_date || '').localeCompare(a.start_date || '')
    })
  const selectabila = (r) => r.status === 'approved' && templateSupportsType(r.leave_type)
  const selectabileAfisate = istoricAfisat.filter(selectabila)
  const toateBifate = selectabileAfisate.length > 0 && selectabileAfisate.every((r) => selectate.has(r.id))
  const filtreActive = Object.keys(FILTRE_GOALE).some((k) => k !== 'sort' && filtre[k])
  const setF = (k) => (e) => setFiltre((f) => ({ ...f, [k]: e.target.value }))
  function comuta(id) {
    setSelectate((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }
  function comutaToate() {
    setSelectate(toateBifate ? new Set() : new Set(selectabileAfisate.map((r) => r.id)))
  }

  function RequestMeta({ r }) {
    return (
      <>
        <p className="text-xs text-slate-500">
          {r.leave_type} · {formatDate(r.start_date)} → {formatDate(r.end_date)} · {r.working_days} zile
        </p>
        <p className="mt-0.5 text-xs text-slate-400">Cerere trimisă pe {formatDate(r.created_at)}</p>
        {r.leave_type === 'Medical' && (r.medical_series_number || r.medical_code) && (
          <p className="mt-0.5 text-xs text-slate-400">
            {r.medical_series_number && `Serie și număr: ${r.medical_series_number}`}
            {r.medical_series_number && r.medical_code && ' · '}
            {r.medical_code && `Cod indemnizație: ${r.medical_code}`}
          </p>
        )}
        {r.reason && <p className="mt-1 text-xs italic text-slate-400">„{r.reason}”</p>}
      </>
    )
  }

  function DocxButton({ r }) {
    if (!DOCX_AVAILABLE_STATUSES.includes(r.status) || !templateSupportsType(r.leave_type)) return null
    return (
      <button
        onClick={() => handleDownloadDocx(r)}
        disabled={docBusyId === r.id}
        className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-brand-600 hover:bg-brand-50 disabled:opacity-50 focus-ring"
      >
        <FileDown size={12} /> {docBusyId === r.id ? 'Se generează…' : 'Descarcă cererea (.docx)'}
      </button>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {comutator || <span />}
        <CreateRequestForm onCreated={load} />
      </div>

      <section>
        <h3 className="mb-3 font-display text-lg font-semibold text-ink">
          {STATUS_LABELS_ADMIN.submitted} ({submitted.length})
        </h3>
        {submitted.length === 0 && <p className="text-sm text-slate-500">Nimic nou momentan.</p>}
        <div className="space-y-2">
          {submitted.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <p className="text-sm font-medium text-ink">{r.employee_name}</p>
                <RequestMeta r={r} />
              </div>
              <div className="flex gap-2">
                <button
                  disabled={busyId === r.id}
                  onClick={() => moveToPending(r.id)}
                  className="flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50 focus-ring"
                >
                  <ArrowRight size={13} /> Trece în așteptare
                </button>
                <button
                  disabled={busyId === r.id}
                  onClick={() => reject(r.id)}
                  className="flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:opacity-50 focus-ring"
                >
                  <X size={13} /> Respinge
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-3 font-display text-lg font-semibold text-ink">
          {STATUS_LABELS_ADMIN.pending} ({pending.length})
        </h3>
        {pending.length === 0 && <p className="text-sm text-slate-500">Nimic de aprobat momentan.</p>}
        <div className="space-y-2">
          {pending.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">{r.employee_name}</p>
                  <RequestMeta r={r} />
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={busyId === r.id}
                    onClick={() => approve(r)}
                    className="flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 focus-ring"
                  >
                    <Check size={13} /> Aprobă
                  </button>
                  <button
                    disabled={busyId === r.id}
                    onClick={() => reject(r.id)}
                    className="flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:opacity-50 focus-ring"
                  >
                    <X size={13} /> Respinge
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <DocxButton r={r} />
              </div>
              {docErrorId === r.id && (
                <p className="mt-1 text-xs text-rose-600">Nu am putut genera documentul. Încearcă din nou.</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-3 font-display text-lg font-semibold text-ink">Istoric</h3>

        <div className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block lg:col-span-2">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Caută</span>
              <span className="relative block">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={filtre.q}
                  onChange={setF('q')}
                  placeholder="Nume angajat sau motiv"
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2 text-sm focus-ring"
                />
              </span>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Status</span>
              <Alegere value={filtre.status} onChange={setF('status')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring">
                <option value="">Toate</option>
                <option value="approved">Aprobată</option>
                <option value="rejected">Respinsă</option>
                <option value="cancelled">Anulată</option>
              </Alegere>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Tip</span>
              <Alegere value={filtre.tip} onChange={setF('tip')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring">
                <option value="">Toate</option>
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Alegere>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Perioadă de la</span>
              <DataInput value={filtre.deLa} onChange={setF('deLa')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">până la</span>
              <DataInput value={filtre.panaLa} onChange={setF('panaLa')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Departament</span>
              <Alegere value={filtre.dept} onChange={setF('dept')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring">
                <option value="">Toate</option>
                {departamente.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Alegere>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600">Sortare</span>
              <Alegere value={filtre.sort} onChange={setF('sort')} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring">
                {SORTARI.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Alegere>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={toateBifate}
                onChange={comutaToate}
                disabled={selectabileAfisate.length === 0}
                className="h-4 w-4 rounded border-slate-300"
              />
              Selectează toate cererile aprobate afișate ({selectabileAfisate.length})
            </label>
            <span className="flex items-center gap-3">
              Afișate {istoricAfisat.length} din {history.length}
              {filtreActive && (
                <button
                  onClick={() => setFiltre((f) => ({ ...FILTRE_GOALE, sort: f.sort }))}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-brand-600 hover:bg-brand-50 focus-ring"
                >
                  <XIcon size={12} /> Resetează filtrele
                </button>
              )}
            </span>
          </div>
        </div>

        {selectate.size > 0 && (
          <div className="sticky top-2 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-800">
            <span className="font-medium">
              {selectate.size === 1 ? '1 cerere selectată' : `${selectate.size} cereri selectate`}
            </span>
            <span className="flex-1" />
            <button
              onClick={() => descarcaSelectate('zip')}
              disabled={!!bulkBusy}
              className="flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50 focus-ring"
            >
              <Download size={13} /> {bulkBusy === 'zip' ? 'Se generează…' : 'Descarcă cererile (.zip)'}
            </button>
            <button
              onClick={() => descarcaSelectate('doc')}
              disabled={!!bulkBusy}
              className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100 disabled:opacity-50 focus-ring"
            >
              <FileText size={13} /> {bulkBusy === 'doc' ? 'Se generează…' : 'Un singur document Word'}
            </button>
            <button
              onClick={() => setSelectate(new Set())}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white focus-ring"
            >
              Golește selecția
            </button>
            {bulkError && <p className="w-full text-xs text-rose-600">{bulkError}</p>}
          </div>
        )}

        {istoricAfisat.length === 0 && (
          <p className="text-sm text-slate-500">
            {history.length === 0 ? 'Nu există încă cereri în istoric.' : 'Nicio cerere nu se potrivește filtrelor.'}
          </p>
        )}
        <div className="space-y-2">
          {istoricAfisat.map((r) => {
            const isApproved = r.status === 'approved'
            const isEditing = editingId === r.id
            const d = r.deduction || {}
            const empRand = employees.find((e) => e.id === r.angajat_id)
            const principalId = getContractPrincipal(empRand)?.id
            const contracteEmp = getContracte(empRand)
            const multipleContracte = contracteEmp.length > 1
            // insigne: recuperări + zilele scăzute din fiecare contract, pe ani
            const badgeEntries = []
            if (Number(d.recoveries) !== 0 && d.recoveries != null) {
              badgeEntries.push(['recoveries', 'Recuperări', d.recoveries])
            }
            const idsInDeduction = d.contracte ? Object.keys(d.contracte) : principalId ? [principalId] : []
            for (const cid of idsInDeduction) {
              const contract = contracteEmp.find((c) => c.id === cid)
              const prefix = multipleContracte && contract ? `${etichetaContract(contract)} · ` : ''
              for (const [an, val] of Object.entries(aniDinDeduction(d, cid, principalId))) {
                if (Number(val) !== 0) badgeEntries.push([`${cid}-${an}`, `${prefix}Anul ${an}`, val])
              }
            }

            return (
              <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-start gap-2">
                    {selectabila(r) ? (
                      <input
                        type="checkbox"
                        checked={selectate.has(r.id)}
                        onChange={() => comuta(r.id)}
                        aria-label={`Selectează cererea lui ${r.employee_name}`}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
                      />
                    ) : (
                      <span className="inline-block h-4 w-4 shrink-0" />
                    )}
                    <span>
                    <span className="font-medium text-ink">{r.employee_name}</span> — {r.leave_type} ·{' '}
                    {formatDate(r.start_date)} → {formatDate(r.end_date)} · {r.working_days} zile
                    </span>
                  </span>
                  <span
                    className={isApproved ? 'font-medium text-emerald-700' : r.status === 'cancelled' ? 'font-medium text-slate-500' : 'font-medium text-rose-600'}
                  >
                    {isApproved ? 'Aprobată' : r.status === 'cancelled' ? 'Anulată' : 'Respinsă'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Cerere trimisă pe {formatDate(r.created_at)}
                </p>
                {r.leave_type === 'Medical' && (r.medical_series_number || r.medical_code) && (
                  <p className="mt-0.5 text-xs text-slate-400">
                    {r.medical_series_number && `Serie și număr: ${r.medical_series_number}`}
                    {r.medical_series_number && r.medical_code && ' · '}
                    {r.medical_code && `Cod indemnizație: ${r.medical_code}`}
                  </p>
                )}
                {r.reason && <p className="mt-1 text-xs italic text-slate-400">„{r.reason}”</p>}
                {r.status === 'cancelled' && (
                  <p className="mt-1 text-xs text-slate-500">
                    Anulată{r.cancelled_at ? ` pe ${formatDate(r.cancelled_at)}` : ''}
                    {r.cancel_reason ? ` · Motiv: ${r.cancel_reason}` : ''} · zilele au revenit în sold
                  </p>
                )}

                {isApproved && !isEditing && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {badgeEntries.length === 0 && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        Nu scade din sold
                      </span>
                    )}
                    {badgeEntries.map(([key, label, value]) => (
                      <span
                        key={key}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                      >
                        {label}: {value}
                      </span>
                    ))}
                    <button
                      onClick={() => startEdit(r)}
                      className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-brand-600 hover:bg-brand-50 focus-ring"
                    >
                      <Pencil size={12} /> Editează distribuția
                    </button>
                    <DocxButton r={r} />
                    <button
                      onClick={() => { setCancelId(r.id); setCancelReason(''); setCancelError('') }}
                      disabled={busyId === r.id}
                      className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-rose-600 hover:bg-rose-50 focus-ring disabled:opacity-50"
                    >
                      <X size={12} /> Anulează cererea
                    </button>
                  </div>
                )}
                {isApproved && !isEditing && cancelId === r.id && (
                  <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
                    <p className="text-xs text-rose-800">
                      Anulezi cererea lui <strong>{r.employee_name}</strong> ({formatDate(r.start_date)} → {formatDate(r.end_date)}, {r.working_days} zile)?
                      Cererea rămâne în istoric ca „Anulată”, iar zilele revin în soldul angajatului. Poți depune apoi o cerere nouă.
                    </p>
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Motiv (opțional), ex: angajat selectat greșit"
                      className="mt-2 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring"
                    />
                    {cancelError && <p className="mt-1 text-xs text-rose-700">{cancelError}</p>}
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => anuleaza(r)}
                        disabled={busyId === r.id}
                        className="rounded-full bg-rose-600 px-3 py-1 text-xs font-medium text-white hover:bg-rose-700 focus-ring disabled:opacity-50"
                      >
                        {busyId === r.id ? 'Se anulează…' : 'Da, anulează cererea'}
                      </button>
                      <button
                        onClick={() => setCancelId(null)}
                        className="rounded-full border border-slate-300 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-white focus-ring"
                      >
                        Renunță
                      </button>
                    </div>
                  </div>
                )}
                {isApproved && !isEditing && docErrorId === r.id && (
                  <p className="mt-1 text-xs text-rose-600">Nu am putut genera documentul. Încearcă din nou.</p>
                )}

                {isApproved && isEditing && (() => {
                  // soldurile disponibile pentru redistribuire (fără zilele acestei cereri)
                  const ctx = editCtx && editCtx.id === r.id && !editCtx.loading && editCtx.employee ? editCtx : null
                  const soldContract = (cid) =>
                    ctx
                      ? calculateBalance(
                          ctx.employee,
                          ctx.alte,
                          ctx.recs,
                          new Date(),
                          getContracte(ctx.employee).find((c) => c.id === cid) || null
                        )
                      : null
                  const soldPrincipal = ctx ? calculateBalance(ctx.employee, ctx.alte, ctx.recs) : null
                  const r1 = (n) => Math.round(n * 10) / 10
                  const recFolosite = Number(editForm.recoveries) || 0
                  let peMinus = soldPrincipal ? soldPrincipal.recoveries - recFolosite < 0 : false
                  const Disponibil = ({ valoare }) =>
                    ctx ? <span className="font-normal text-slate-500"> (disponibil {r1(valoare)})</span> : null
                  const RamanDupa = ({ disponibil, folosit }) => {
                    if (!ctx) return null
                    const rest = r1(disponibil - (Number(folosit) || 0))
                    return (
                      <p className={`mt-0.5 text-[11px] ${rest < 0 ? 'font-medium text-rose-600' : 'text-slate-500'}`}>
                        rămân după: {rest}
                      </p>
                    )
                  }
                  return (
                  <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50 p-3">
                    {editCtx && editCtx.id === r.id && editCtx.loading && (
                      <p className="mb-2 text-[11px] text-slate-500">Se calculează soldurile disponibile…</p>
                    )}
                    <p className="mb-2 text-xs text-brand-800">
                      Recuperările se scad o singură dată. Pentru fiecare contract, recuperările + zilele
                      din ani trebuie să dea exact {r.working_days} zile.
                    </p>
                    <div className="mb-3 max-w-[10rem]">
                      <label className="mb-1 block whitespace-nowrap text-[11px] font-medium text-slate-600">
                        Recuperări{soldPrincipal && <Disponibil valoare={soldPrincipal.recoveries} />}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={editForm.recoveries}
                        onChange={(e) => setEditForm({ ...editForm, recoveries: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring"
                      />
                      {soldPrincipal && <RamanDupa disponibil={soldPrincipal.recoveries} folosit={recFolosite} />}
                    </div>
                    {Object.keys(editForm.contracte).map((cid) => {
                      const contract = contracteEmp.find((c) => c.id === cid)
                      const sold = soldContract(cid)
                      const v = editForm.contracte[cid]
                      const total = r1(recFolosite + (Number(v.y2) || 0) + (Number(v.y1) || 0) + (Number(v.y) || 0))
                      const ok = Math.abs(total - Number(r.working_days)) < 0.01
                      if (sold && ['y2', 'y1', 'y'].some((k) => sold[k] - (Number(v[k]) || 0) < 0)) peMinus = true
                      return (
                        <div key={cid} className="mb-3">
                          {multipleContracte && (
                            <p className="mb-1 text-xs font-semibold text-slate-700">{etichetaContract(contract)}</p>
                          )}
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              ['y2', `Anul ${YEAR_Y2}`],
                              ['y1', `Anul ${YEAR_Y1}`],
                              ['y', `Anul ${YEAR_Y} (curent)`],
                            ].map(([key, label]) => (
                              <div key={key}>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                  {label}
                                  {sold && <Disponibil valoare={sold[key]} />}
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  value={editForm.contracte[cid][key]}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      contracte: {
                                        ...editForm.contracte,
                                        [cid]: { ...editForm.contracte[cid], [key]: e.target.value },
                                      },
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus-ring"
                                />
                                {sold && <RamanDupa disponibil={sold[key]} folosit={v[key]} />}
                              </div>
                            ))}
                          </div>
                          <p className={`mt-1 text-xs font-medium ${ok ? 'text-emerald-700' : 'text-rose-600'}`}>
                            Total: {total} din {r.working_days} zile
                          </p>
                        </div>
                      )
                    })}
                    {peMinus && (
                      <p className="mt-2 rounded-lg bg-amber-100 px-2 py-1.5 text-xs text-amber-800">
                        Atenție: depășești soldul disponibil la cel puțin un câmp (apare cu roșu „rămân după”).
                        Poți salva, iar soldul va ieși pe minus.
                      </p>
                    )}
                    {editError && <p className="mt-2 text-xs text-rose-600">{editError}</p>}
                    <div className="mt-3 flex gap-2">
                      <button
                        disabled={busyId === r.id}
                        onClick={() => saveEdit(r)}
                        className="flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50 focus-ring"
                      >
                        <Save size={12} /> Salvează
                      </button>
                      <button
                        onClick={cancelEdit}
                        className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-ring"
                      >
                        <XIcon size={12} /> Anulează
                      </button>
                    </div>
                  </div>
                  )
                })()}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function CreateRequestForm({ onCreated }) {
  const [open, setOpen] = useState(false)
  const [employees, setEmployees] = useState([])
  const [legalHolidays, setLegalHolidays] = useState([])
  const [employeeId, setEmployeeId] = useState('')
  const [leaveType, setLeaveType] = useState(LEAVE_TYPES[0])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [medicalSeriesNumber, setMedicalSeriesNumber] = useState('')
  const [medicalCode, setMedicalCode] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    supabase
      .from('angajati')
      .select('id, nume_complet')
      .order('nume_complet')
      .then(({ data }) => setEmployees(data || []))
    supabase
      .from('legal_holidays')
      .select('*')
      .then(({ data }) => setLegalHolidays(data || []))
  }, [open])

  const leaveDays = countLeaveDays(leaveType, startDate, endDate, legalHolidays)

  function resetForm() {
    setEmployeeId('')
    setLeaveType(LEAVE_TYPES[0])
    setStartDate('')
    setEndDate('')
    setReason('')
    setMedicalSeriesNumber('')
    setMedicalCode('')
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!employeeId) return setError('Alege angajatul.')
    if (!startDate || !endDate) return setError('Completează perioada.')
    if (new Date(endDate) < new Date(startDate)) return setError('Perioada e invalidă.')
    if (leaveDays === 0) return setError('Perioada selectată nu conține nicio zi de concediu.')

    setSaving(true)
    const employee = employees.find((e) => e.id === employeeId)

    // Cererile introduse direct de Admin pornesc din "În așteptare" —
    // sar peste etapa "Solicitată", pentru că Adminul le știe deja.
    const { error } = await supabase.from('leave_requests').insert({
      angajat_id: employeeId,
      employee_name: employee?.nume_complet || '',
      leave_type: leaveType,
      start_date: startDate,
      end_date: endDate,
      working_days: leaveDays,
      reason: reason || null,
      status: 'pending',
      medical_series_number: leaveType === 'Medical' ? medicalSeriesNumber || null : null,
      medical_code: leaveType === 'Medical' ? medicalCode || null : null,
    })

    setSaving(false)
    if (error) {
      setError('Nu am putut salva cererea.')
      return
    }

    resetForm()
    setOpen(false)
    onCreated()
  }

  function inchide() {
    setOpen(false)
    resetForm()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-[13px] font-semibold text-white hover:bg-brand-700 focus-ring sm:min-h-[40px]"
      >
        <Plus size={14} /> Adaugă cerere
      </button>

      {open && (
        <Fereastra
          titlu="Adaugă cerere"
          ariaLabel="Adaugă cerere"
          latime="max-w-[620px]"
          onClose={inchide}
          subsol={
            <>
              <button type="button" onClick={inchide} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[38px]">
                Anulează
              </button>
              <button
                type="submit"
                form="form-adauga-cerere"
                disabled={saving}
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 focus-ring sm:min-h-[38px]"
              >
                <Plus size={14} /> {saving ? 'Se salvează…' : 'Creează cererea (În așteptare)'}
              </button>
            </>
          }
        >
        <form id="form-adauga-cerere" onSubmit={handleSubmit} className="space-y-3 p-4 sm:p-5">
          <p className="text-xs text-slate-500">
            Folosește acest formular pentru cereri introduse direct de tine — de exemplu concedii
            medicale, care nu pot fi trimise de angajați prin formularul lor.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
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
              <label className="mb-1 block text-xs font-medium text-slate-600">Tip concediu</label>
              <Alegere
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Alegere>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Data început</label>
              <DataInput
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Data sfârșit</label>
              <DataInput
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
              />
            </div>
          </div>

          {startDate && endDate && (
            <p className="text-xs text-slate-600">
              Zile calculate ({leaveType === 'Medical' ? 'calendaristice' : 'lucrătoare'}):{' '}
              <span className="font-semibold text-ink">{leaveDays}</span>
            </p>
          )}

          {leaveType === 'Medical' && (
            <div className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Serie și număr</label>
                <input
                  value={medicalSeriesNumber}
                  onChange={(e) => setMedicalSeriesNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Cod indemnizație</label>
                <input
                  value={medicalCode}
                  onChange={(e) => setMedicalCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Motiv <span className="text-slate-400">(opțional)</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring"
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}
        </form>
        </Fereastra>
      )}
    </>
  )
}
