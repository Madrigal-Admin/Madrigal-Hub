import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, Lock } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { calculateVechime, perioadaYMD, formatYMD } from '../../lib/vechimeCalculations'
import DataInput from '@shared/DataInput'

const GOL = { angajator: '', data_inceput: '', data_sfarsit: '', durata_luni: '', doarLuni: false }

const clasaCamp = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-ring'
const clasaPrimar = 'rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 focus-ring'
const clasaSecundar = 'rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-ring'
const clasaIcon = 'flex h-11 w-11 flex-none items-center justify-center rounded-full focus-ring sm:h-10 sm:w-10'

// Rândul din formular, în forma de lucru, devine un rând „ca din baza de date" (pentru calcul).
function dinFormular(f) {
  return {
    angajator: f.angajator.trim(),
    data_inceput: f.doarLuni ? null : f.data_inceput || null,
    data_sfarsit: f.doarLuni ? null : f.data_sfarsit || null,
    durata_luni: f.doarLuni && f.durata_luni ? Number(f.durata_luni) : null,
  }
}

function validare(f) {
  if (!f.angajator.trim()) return 'Scrie numele angajatorului.'
  if (f.doarLuni) {
    const luni = Number(f.durata_luni)
    if (!Number.isInteger(luni) || luni <= 0) return 'Scrie numărul de luni (un număr întreg, mai mare ca 0).'
    return ''
  }
  if (!f.data_inceput || !f.data_sfarsit) return 'Alege data de început și data de sfârșit, sau treci pe „doar luni”.'
  if (f.data_sfarsit < f.data_inceput) return 'Data de sfârșit trebuie să fie după data de început.'
  return ''
}

/**
 * Vechimea anterioară a unui angajat: listă + adăugare + modificare + ștergere.
 * Aceeași componentă în Centralizator Vechime și în Date Angajați, ca să se comporte identic în ambele locuri.
 *  - angajat: rândul angajatului (cu hr_contracte), pentru calcul
 *  - randuri: perioadele anterioare (hr_vechime_anterioara)
 *  - suspendari: concediile fără plată aprobate; dacă lipsește (undefined), nu se arată totalurile și perioada de la Madrigal
 *  - onSchimbat(randuriNoi): apelată după fiecare salvare / ștergere
 */
export default function VechimeAnterioara({ angajat, randuri, suspendari, onSchimbat }) {
  const [editare, setEditare] = useState(null) // null | 'nou' | id
  const [form, setForm] = useState(GOL)
  const [eroare, setEroare] = useState('')
  const [salveaza, setSalveaza] = useState(false)

  const arataTotaluri = suspendari !== undefined
  const lista = useMemo(
    () => [...randuri].sort((a, b) => String(a.data_inceput || '9999').localeCompare(String(b.data_inceput || '9999'))),
    [randuri]
  )

  const calcul = useMemo(
    () => calculateVechime({ ...angajat, hr_vechime_anterioara: randuri }, suspendari || []),
    [angajat, randuri, suspendari]
  )

  // Previzualizare: ce ar ieși dacă s-ar salva formularul acum (doar când e valid).
  const formularValid = editare !== null && !validare(form)
  const previzualizare = useMemo(() => {
    if (!formularValid) return null
    const noua = { ...dinFormular(form), id: editare === 'nou' ? '__nou__' : editare }
    const ipotetic = editare === 'nou' ? [...randuri, noua] : randuri.map((r) => (r.id === editare ? { ...r, ...noua } : r))
    return {
      perioada: perioadaYMD(noua)?.ymd || null,
      total: calculateVechime({ ...angajat, hr_vechime_anterioara: ipotetic }, suspendari || []),
    }
  }, [formularValid, form, editare, randuri, angajat, suspendari])

  const perioadaVeche = editare && editare !== 'nou' ? perioadaYMD(randuri.find((r) => r.id === editare)) : null

  function deschide(rand) {
    setEroare('')
    if (!rand) {
      setForm(GOL)
      setEditare('nou')
      return
    }
    const doarLuni = !(rand.data_inceput && rand.data_sfarsit) && !!rand.durata_luni
    setForm({
      angajator: rand.angajator || '',
      data_inceput: rand.data_inceput || '',
      data_sfarsit: rand.data_sfarsit || '',
      durata_luni: rand.durata_luni ? String(rand.durata_luni) : '',
      doarLuni,
    })
    setEditare(rand.id)
  }

  function inchide() {
    setEditare(null)
    setEroare('')
  }

  function upd(k, v) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function salveazaForm(e) {
    e.preventDefault()
    const msg = validare(form)
    if (msg) return setEroare(msg)
    setSalveaza(true)
    setEroare('')
    const valori = dinFormular(form)
    let rez
    if (editare === 'nou') {
      rez = await supabase.from('hr_vechime_anterioara').insert({ angajat_id: angajat.id, ...valori }).select().single()
    } else {
      rez = await supabase.from('hr_vechime_anterioara').update(valori).eq('id', editare).select().single()
    }
    setSalveaza(false)
    if (rez.error || !rez.data) return setEroare('Nu am putut salva. Încearcă din nou.')
    onSchimbat(editare === 'nou' ? [...randuri, rez.data] : randuri.map((r) => (r.id === editare ? rez.data : r)))
    inchide()
  }

  async function sterge(rand) {
    if (!confirm(`Ștergi perioada „${rand.angajator}”?`)) return
    const { error } = await supabase.from('hr_vechime_anterioara').delete().eq('id', rand.id)
    if (error) return setEroare('Nu am putut șterge. Încearcă din nou.')
    if (editare === rand.id) inchide()
    onSchimbat(randuri.filter((r) => r.id !== rand.id))
  }

  const formular = (titlu) => (
    <form onSubmit={salveazaForm} className="space-y-3 rounded-xl border border-[#876B44] bg-white p-3.5">
      <p className="text-sm font-semibold text-ink">{titlu}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">Angajator</label>
          <input value={form.angajator} onChange={(e) => upd('angajator', e.target.value)} className={clasaCamp} autoFocus />
        </div>
        {form.doarLuni ? (
          <div className="col-span-2 sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Durată (luni)</label>
            <input type="number" min="1" step="1" value={form.durata_luni} onChange={(e) => upd('durata_luni', e.target.value)} className={`${clasaCamp} sm:max-w-[200px]`} />
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">De la</label>
              <DataInput value={form.data_inceput} onChange={(e) => upd('data_inceput', e.target.value)} className={clasaCamp} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Până la</label>
              <DataInput value={form.data_sfarsit} onChange={(e) => upd('data_sfarsit', e.target.value)} className={clasaCamp} />
            </div>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => upd('doarLuni', !form.doarLuni)}
          className="text-left text-[13px] font-semibold text-[#876B44] hover:underline focus-ring"
        >
          {form.doarLuni ? 'Știu datele exacte — le introduc' : 'Nu știu datele exacte — introduc doar luni'}
        </button>
        {previzualizare?.perioada && (
          <span className="rounded-lg bg-[#F4EFE7] px-3 py-1.5 text-[13px] text-ink sm:ml-auto">
            Perioada = <strong>{formatYMD(previzualizare.perioada)}</strong>
            {perioadaVeche && formatYMD(perioadaVeche.ymd) !== formatYMD(previzualizare.perioada) && (
              <span className="text-slate-500"> (înainte: {formatYMD(perioadaVeche.ymd)})</span>
            )}
          </span>
        )}
      </div>
      {eroare && <p className="text-xs text-rose-600">{eroare}</p>}
      <div className="flex gap-2 sm:justify-end">
        <button type="button" onClick={inchide} className={`${clasaSecundar} min-h-[44px] flex-1 sm:flex-none`}>Anulează</button>
        <button type="submit" disabled={salveaza} className={`${clasaPrimar} min-h-[44px] flex-1 sm:flex-none`}>{salveaza ? 'Se salvează…' : 'Salvează'}</button>
      </div>
    </form>
  )

  const institutie = calcul.surse.filter((s) => s.tip === 'institutie')
  const totalSchimbat = previzualizare && formatYMD(previzualizare.total.total) !== formatYMD(calcul.total)

  return (
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-ink">{arataTotaluri ? 'Surse de vechime' : 'Vechime anterioară'}</p>
        {editare !== 'nou' && (
          <button
            type="button"
            onClick={() => deschide(null)}
            className="flex min-h-[44px] items-center gap-1 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus-ring sm:min-h-[34px]"
          >
            <Plus size={14} /> Adaugă perioadă anterioară
          </button>
        )}
      </div>

      {lista.length === 0 && editare !== 'nou' && <p className="text-xs text-slate-400">Nicio vechime anterioară adăugată.</p>}

      {lista.map((r) => {
        if (editare === r.id) return <div key={r.id}>{formular('Editează perioada')}</div>
        const p = perioadaYMD(r)
        return (
          <div key={r.id} className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white py-1.5 pl-3.5 pr-1.5">
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium text-ink">{r.angajator}</p>
              <p className="text-xs text-slate-500">{p ? p.metoda : 'Perioadă incompletă (fără date și fără luni): nu se numără'}</p>
            </div>
            {p && <span className="hidden whitespace-nowrap font-medium text-slate-700 sm:block">{formatYMD(p.ymd)}</span>}
            <button type="button" onClick={() => deschide(r)} aria-label={`Editează perioada ${r.angajator}`} className={`${clasaIcon} text-slate-500 hover:bg-slate-100`}>
              <Pencil size={16} />
            </button>
            <button type="button" onClick={() => sterge(r)} aria-label={`Șterge perioada ${r.angajator}`} className={`${clasaIcon} text-rose-500 hover:bg-rose-50`}>
              <Trash2 size={16} />
            </button>
          </div>
        )
      })}

      {editare === 'nou' && formular('Perioadă anterioară nouă')}
      {!editare && eroare && <p className="text-xs text-rose-600">{eroare}</p>}

      {arataTotaluri &&
        institutie.map((s, i) => (
          <div key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5">
            <Lock size={14} className="mt-1 flex-none text-slate-400" />
            <div className="min-w-0 flex-1 basis-[200px]">
              <p className="font-medium text-ink">
                {s.label} <span className="font-normal text-slate-500">· {s.metoda}</span>
              </p>
              <p className="text-xs text-slate-500">
                Calculat din contracte. Se modifică în <span className="font-semibold text-[#876B44]">Date Angajați › Contracte</span>.
              </p>
            </div>
            <span className="w-full whitespace-nowrap pl-[26px] font-medium text-slate-700 sm:w-auto sm:pl-0">{formatYMD(s.ymd)}</span>
          </div>
        ))}

      {arataTotaluri && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px]">
          <span>
            <span className="text-slate-500">Total calendaristic: </span>
            {formatYMD((previzualizare?.total || calcul).totalCalendaristic)}
          </span>
          <span>
            <span className="text-slate-500">Concediu fără plată: </span>−{calcul.zileFaraPlata} zile
          </span>
          <span className="sm:ml-auto">
            <strong>Vechime finală: </strong>
            {totalSchimbat ? (
              <>
                <span className="text-slate-400 line-through">{formatYMD(calcul.total)}</span> →{' '}
                <strong className="text-[#876B44]">{formatYMD(previzualizare.total.total)}</strong>{' '}
                <span className="text-slate-500">
                  (previzualizare
                  {previzualizare.total.gradatie !== calcul.gradatie
                    ? ` · Gradația ${calcul.gradatie} → ${previzualizare.total.gradatie}`
                    : ` · Gradația ${calcul.gradatie}, neschimbată`}
                  )
                </span>
              </>
            ) : (
              <>
                <strong className="text-ink">{formatYMD(calcul.total)}</strong> <span className="text-slate-500">· Gradația {calcul.gradatie}</span>
              </>
            )}
          </span>
        </div>
      )}
    </div>
  )
}
