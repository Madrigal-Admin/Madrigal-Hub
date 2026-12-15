import { useEffect, useMemo, useState } from 'react'
import { Calendar, Pencil, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { construiesteIstoric, fmtZile, fmtSemn } from '../../lib/recuperari'
import { getHrProfil } from '../../lib/leaveCalculations'
import { formatDataRo } from '@shared/DataInput'
import Alegere from '@shared/Alegere'
import { InchideLaInapoi } from '@shared/inapoi'

const clasaCamp = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring'
const clasaPrimar = 'rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 focus-ring'
const clasaSecundar = 'rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring'

const TIP = {
  add: { eticheta: 'Adăugat', text: 'text-[#2F8F5B]', fond: 'bg-[#E4F5EC]', chip: 'bg-[#E4F5EC] text-[#1F6E4A]' },
  use: { eticheta: 'Folosit', text: 'text-[#D2432F]', fond: 'bg-[#FDE9E7]', chip: 'bg-[#FDE9E7] text-[#B2321F]' },
  ini: { eticheta: 'Sold inițial', text: 'text-[#7A7D84]', fond: 'bg-[#ECEDEF]', chip: 'bg-[#ECEDEF] text-[#5A5D64]' },
}

export const etichetaEveniment = (ev) => (ev ? `${ev.nume}${ev.data ? ` · ${formatDataRo(ev.data)}` : ''}` : '')

/**
 * Lista de evenimente din calendar, ca opțiuni pentru Alegere (prima: „Fără eveniment").
 * Se apelează ca funcție ({optiuniEvenimente(lista)}), NU ca <Componentă />: Alegere citește direct elementele <option>.
 */
export function optiuniEvenimente(evenimente) {
  return (
    <>
      <option value="">Fără eveniment</option>
      {evenimente.map((e) => (
        <option key={e.id} value={e.id}>
          {etichetaEveniment(e)}
          {e.locatie ? ` · ${e.locatie}` : ''}
        </option>
      ))}
    </>
  )
}

// Formularul unei recuperări (adăugare sau modificare): zile, notă OBLIGATORIE, eveniment opțional.
function FormularRecuperare({ titlu, initial, evenimente, onSalveaza, onAnuleaza }) {
  const [zile, setZile] = useState(initial.zile)
  const [nota, setNota] = useState(initial.nota)
  const [eveniment, setEveniment] = useState(initial.eveniment)
  const [eroare, setEroare] = useState('')
  const [salveaza, setSalveaza] = useState(false)

  async function trimite(e) {
    e.preventDefault()
    const z = Number(String(zile).replace(',', '.'))
    if (!zile || !Number.isFinite(z) || z === 0) return setEroare('Scrie numărul de zile (poate fi zecimal, ex. 0,5).')
    if (!nota.trim()) return setEroare('Scrie o explicație.')
    setSalveaza(true)
    setEroare('')
    const msg = await onSalveaza({ zile: z, nota: nota.trim(), eveniment })
    setSalveaza(false)
    if (msg) setEroare(msg)
  }

  return (
    <form onSubmit={trimite} className="space-y-3 border-t border-slate-100 bg-[#FBF8F3] p-4 shadow-[inset_3px_0_0_#876B44]">
      <p className="text-[13px] text-slate-500">{titlu}</p>
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Zile</label>
          <input type="number" step="0.5" value={zile} onChange={(e) => setZile(e.target.value)} className={clasaCamp} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Notă (explicație) <span className="text-rose-600">*</span>
          </label>
          <input value={nota} onChange={(e) => setNota(e.target.value)} className={clasaCamp} placeholder="ex: repetiție weekend 14-15 martie" autoFocus />
        </div>
      </div>
      <div className="sm:max-w-[440px]">
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Eveniment din calendar <span className="text-slate-400">(opțional)</span>
        </label>
        <Alegere value={eveniment} onChange={(e) => setEveniment(e.target.value)} className={clasaCamp} cautare>
          {optiuniEvenimente(evenimente)}
        </Alegere>
      </div>
      {eroare && <p className="text-xs text-rose-600">{eroare}</p>}
      <div className="flex gap-2 sm:justify-end">
        <button type="button" onClick={onAnuleaza} className={`${clasaSecundar} min-h-[44px] flex-1 sm:flex-none`}>Anulează</button>
        <button type="submit" disabled={salveaza} className={`${clasaPrimar} min-h-[44px] flex-1 sm:flex-none`}>{salveaza ? 'Se salvează…' : 'Salvează'}</button>
      </div>
    </form>
  )
}

/**
 * Fereastra cu tot istoricul recuperărilor unui angajat: soldul curent, ce s-a adăugat (cu explicația și evenimentul),
 * ce s-a folosit din concedii aprobate și soldul rămas după fiecare mișcare. Adăugările se pot modifica sau șterge.
 */
export default function IstoricRecuperari({ angajat, adaugari, concedii, evenimente, onClose, onSchimbat }) {
  const [filtru, setFiltru] = useState('toate')
  const [editare, setEditare] = useState(null) // null | 'nou' | id
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    // Esc închide fereastra, dar nu dacă o listă (ex. evenimentele) e deschisă: atunci Esc o închide doar pe ea.
    const tasta = (e) => e.key === 'Escape' && !document.querySelector('[data-alegere-lista]') && onClose()
    window.addEventListener('keydown', tasta)
    return () => window.removeEventListener('keydown', tasta)
  }, [onClose])

  const istoric = useMemo(
    () => construiesteIstoric(Number(getHrProfil(angajat).sold_recuperari) || 0, adaugari, concedii),
    [angajat, adaugari, concedii]
  )
  const evenimentDupaId = useMemo(() => Object.fromEntries(evenimente.map((e) => [e.id, e])), [evenimente])
  const randuri = istoric.randuri.filter((r) => filtru === 'toate' || (filtru === 'adaugate' ? r.zile > 0 : r.zile < 0))

  async function adauga({ zile, nota, eveniment }) {
    const rand = { angajat_id: angajat.id, days: zile, note: nota }
    if (eveniment) rand.eveniment_id = eveniment
    const { error } = await supabase.from('overtime_recoveries').insert(rand)
    if (error) return 'Nu am putut salva. Încearcă din nou.'
    setEditare(null)
    onSchimbat()
    return ''
  }

  async function modifica(r, { zile, nota, eveniment }) {
    const valori = { days: zile, note: nota }
    if (eveniment !== (r.eveniment_id || '')) valori.eveniment_id = eveniment || null
    const { error } = await supabase.from('overtime_recoveries').update(valori).eq('id', r.id)
    if (error) return 'Nu am putut salva. Încearcă din nou.'
    setEditare(null)
    onSchimbat()
    return ''
  }

  async function sterge(r) {
    if (!confirm('Ștergi această înregistrare?')) return
    const { error } = await supabase.from('overtime_recoveries').delete().eq('id', r.id)
    if (error) return setEroare('Nu am putut șterge. Încearcă din nou.')
    setEroare('')
    onSchimbat()
  }

  const SEGMENTE = [['toate', 'Toate'], ['adaugate', 'Adăugate'], ['folosite', 'Folosite']]

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <InchideLaInapoi onInchide={onClose} />
      <div role="dialog" aria-label={`Istoric recuperări, ${angajat.nume_complet}`} className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-none items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Istoric recuperări</p>
            <p className="text-lg font-bold text-ink">{angajat.nume_complet}</p>
            <p className="text-[13px] text-slate-500">{[angajat.department?.name, angajat.position?.name].filter(Boolean).join(' · ') || '—'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Închide" className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 focus-ring">
            <X size={18} />
          </button>
        </div>

        <div className="flex-none bg-[#F8F8F9] p-3 sm:p-4">
          <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2 sm:gap-3">
            <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3 py-2 sm:px-4 sm:py-3">
              <p className="text-xs text-slate-500 sm:text-[12.5px]">Sold curent</p>
              <p className="text-xl font-extrabold leading-tight text-ink sm:text-[26px]">{fmtZile(istoric.sold)}</p>
              <p className="hidden text-xs text-slate-500 sm:block">disponibile pentru concediu</p>
            </div>
            <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3 py-2 sm:px-4 sm:py-3">
              <p className="text-xs text-slate-500 sm:text-[12.5px]">Acumulat</p>
              <p className="text-base font-extrabold leading-tight text-[#2F8F5B] sm:text-[22px]">
                <span className="sm:hidden">{fmtSemn(istoric.adaugat)}</span>
                <span className="hidden sm:inline">{fmtZile(istoric.adaugat)}</span>
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">în total, cu soldul inițial</p>
            </div>
            <div className="rounded-[10px] border border-[#E5E6E8] bg-white px-3 py-2 sm:px-4 sm:py-3">
              <p className="text-xs text-slate-500 sm:text-[12.5px]">Folosit</p>
              <p className="text-base font-extrabold leading-tight text-[#D2432F] sm:text-[22px]">
                <span className="sm:hidden">{istoric.folosit ? `−${String(istoric.folosit).replace('.', ',')}` : '0'}</span>
                <span className="hidden sm:inline">{fmtZile(istoric.folosit)}</span>
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">în {istoric.nrConcedii} {istoric.nrConcedii === 1 ? 'concediu aprobat' : 'concedii aprobate'}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-none items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white">
            {SEGMENTE.map(([cod, eticheta]) => (
              <button
                key={cod}
                type="button"
                onClick={() => setFiltru(cod)}
                aria-pressed={filtru === cod}
                className={`min-h-[40px] px-3 text-[13px] focus-ring sm:min-h-[34px] sm:px-3.5 ${filtru === cod ? 'bg-[#EEEFF1] font-bold text-ink' : 'text-slate-500'}`}
              >
                {eticheta}
              </button>
            ))}
          </div>
          {editare !== 'nou' && (
            <button type="button" onClick={() => { setEroare(''); setEditare('nou') }} className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-[13px] font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[36px]">
              <Plus size={14} /> <span>Adaugă<span className="hidden sm:inline"> recuperare</span></span>
            </button>
          )}
        </div>

        {eroare && <p className="px-5 pb-2 text-xs text-rose-600">{eroare}</p>}

        <div className="hidden flex-none grid-cols-[96px_112px_92px_1fr_90px_88px] gap-3 border-y border-[#E5E6E8] bg-[#F8F8F9] px-5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-500 sm:grid">
          <span>Data</span><span>Tip</span><span>Zile</span><span>Explicație / eveniment</span><span className="text-right">Sold după</span><span />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#E5E6E8] sm:border-t-0">
          {editare === 'nou' && (
            <FormularRecuperare titlu={`Recuperare nouă pentru ${angajat.nume_complet}`} initial={{ zile: '', nota: '', eveniment: '' }} evenimente={evenimente} onSalveaza={adauga} onAnuleaza={() => setEditare(null)} />
          )}
          {randuri.length === 0 && editare !== 'nou' && <p className="px-5 py-8 text-center text-sm text-slate-400">Nicio mișcare de afișat.</p>}
          {randuri.map((r) => {
            const t = TIP[r.tip]
            if (editare === r.id) {
              return (
                <FormularRecuperare
                  key={r.cheie}
                  titlu={`Editezi înregistrarea din ${formatDataRo(r.data)}`}
                  initial={{ zile: String(r.zile), nota: r.nota, eveniment: r.eveniment_id || '' }}
                  evenimente={evenimente}
                  onSalveaza={(v) => modifica(r, v)}
                  onAnuleaza={() => setEditare(null)}
                />
              )
            }
            const ev = r.tip === 'add' && r.eveniment_id ? evenimentDupaId[r.eveniment_id] : null
            const explicatie =
              r.tip === 'ini' ? (
                'Sold preluat la începutul evidenței'
              ) : r.tip === 'use' ? (
                `${r.cerere.leave_type || 'Concediu'}, ${formatDataRo(r.cerere.start_date)}${r.cerere.end_date && r.cerere.end_date !== r.cerere.start_date ? ` – ${formatDataRo(r.cerere.end_date)}` : ''} · ${fmtZile(-r.zile)} din recuperări${r.cerere.working_days ? ` (concediu de ${fmtZile(r.cerere.working_days)} lucrătoare)` : ''}`
              ) : r.nota ? (
                r.nota
              ) : (
                <button type="button" onClick={() => { setEroare(''); setEditare(r.id) }} className="text-left focus-ring">
                  <span className="italic text-slate-400">fără explicație</span> <span className="font-semibold text-[#876B44]">· Adaugă notă</span>
                </button>
              )
            const actiuni =
              r.tip === 'add' ? (
                <span className="flex">
                  <button type="button" onClick={() => { setEroare(''); setEditare(r.id) }} aria-label="Editează înregistrarea" className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 focus-ring sm:h-10 sm:w-10"><Pencil size={16} /></button>
                  <button type="button" onClick={() => sterge(r)} aria-label="Șterge înregistrarea" className="flex h-11 w-11 items-center justify-center rounded-full text-rose-500 hover:bg-rose-50 focus-ring sm:h-10 sm:w-10"><Trash2 size={16} /></button>
                </span>
              ) : null
            const chipEv = ev && (
              <span className="mt-1 inline-flex max-w-full items-start gap-1.5 rounded-md bg-[#EEF1F8] px-2 py-0.5 text-xs font-semibold leading-snug text-[#2F4A86]">
                <Calendar size={13} className="mt-[1px] flex-none" /> <span className="sm:truncate">{etichetaEveniment(ev)}</span>
              </span>
            )
            return (
              <div key={r.cheie} className="border-t border-slate-100 first:border-t-0">
                {/* web */}
                <div className="hidden grid-cols-[96px_112px_92px_1fr_90px_88px] items-center gap-3 px-5 py-2.5 text-[13.5px] sm:grid">
                  <span className="text-slate-600">{r.data ? formatDataRo(r.data) : '—'}</span>
                  <span><span className={`inline-flex h-[22px] items-center rounded-md px-2 text-xs font-semibold ${t.chip}`}>{t.eticheta}</span></span>
                  <b className={`whitespace-nowrap text-[15px] ${t.text}`}>{fmtSemn(r.zile)} {Math.abs(r.zile) === 1 ? 'zi' : 'zile'}</b>
                  <span className="min-w-0 leading-snug">{explicatie}{chipEv && <><br />{chipEv}</>}</span>
                  <span className="text-right text-slate-500">{fmtZile(r.sold)}</span>
                  {actiuni || <span />}
                </div>
                {/* telefon */}
                <div className="flex gap-2.5 px-3.5 py-2.5 sm:hidden">
                  <span className={`flex h-[34px] w-[46px] flex-none items-center justify-center rounded-[7px] text-sm font-extrabold ${t.fond} ${t.text}`}>{fmtSemn(r.zile)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] leading-snug">{explicatie}</span>
                    {chipEv}
                    <span className="mt-0.5 block text-xs text-slate-500">{r.data ? `${formatDataRo(r.data)} · ` : ''}{t.eticheta}</span>
                  </span>
                  <span className="flex flex-none flex-col items-end gap-0.5">
                    <span className="text-xs text-slate-500">sold <b className="text-[13px] text-ink">{String(r.sold).replace('.', ',')}</b></span>
                    {actiuni}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="hidden flex-none items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-[12.5px] text-slate-500 sm:flex">
          <span>„Folosit” apare automat din concediile aprobate. Se anulează din Aprobări concedii.</span>
          <button type="button" onClick={onClose} className={clasaSecundar}>Închide</button>
        </div>
      </div>
    </div>
  )
}
