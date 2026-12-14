import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Lock, Plus } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { inputCls, labelCls, mesajEroare } from '../../lib/taskuri/ui'
import { COMPORTAMENTE, PALETA_STATUS, culoareStatus } from '../../lib/taskuri/statusuri'
import { Gol } from './Mici'
import { AlegeTipTask } from './StructuraTask'
import { EtichetaStatus } from './StatusDropdown'
import Alegere from '@shared/Alegere'

const ChipBaza = () => <span className="whitespace-nowrap rounded-[4px] bg-[#EEEFF1] px-1.5 py-0.5 text-[11px] text-[#3A3D44]">De bază</span>
const bifa = 'h-4 w-4 accent-[#26282D] disabled:opacity-40'
const NUME_COMPORTAMENT = Object.fromEntries(COMPORTAMENTE.map((c) => [c.cod, c.nume]))

// Cele 10 culori, ca butoane
function Culori({ valoare, onAlege, mare = false }) {
  return (
    <div role="radiogroup" aria-label="Culoare" className="flex flex-wrap gap-1.5">
      {Object.entries(PALETA_STATUS).map(([cod, c]) => (
        <button key={cod} type="button" role="radio" aria-checked={valoare === cod} aria-label={c.nume} title={c.nume} onClick={() => onAlege(cod)}
          className={`rounded-[7px] border ${mare ? 'h-10 w-10' : 'h-8 w-8'} ${valoare === cod ? 'ring-2 ring-[#26282D] ring-offset-1' : ''}`}
          style={{ backgroundColor: c.fond, borderColor: c.punct }} />
      ))}
    </div>
  )
}

// Culoarea unui status din listă: un buton care desface cele 10 culori sub el
function CuloareRand({ status, onAlege }) {
  const [deschis, setDeschis] = useState(false)
  const c = culoareStatus(status)
  return (
    <span className="relative inline-block">
      <button type="button" onClick={() => setDeschis((d) => !d)} aria-expanded={deschis} aria-label={`Culoare: ${status.nume}`} title="Schimbă culoarea"
        className="flex h-9 w-12 items-center justify-center rounded-[7px] border border-[#DFE0E3] bg-white">
        <i className="block h-5 w-5 rounded-[5px] border" style={{ backgroundColor: c.fond, borderColor: c.punct }} />
      </button>
      {deschis && (
        <>
          <span className="fixed inset-0 z-20" onClick={() => setDeschis(false)} />
          <span className="absolute left-0 top-full z-30 mt-1 block w-[196px] rounded-xl border border-[#E5E6E8] bg-white p-2 shadow-[0_8px_24px_rgba(0,0,0,.12)]">
            <Culori valoare={status.culoare} onAlege={(v) => { setDeschis(false); if (v !== status.culoare) onAlege(v) }} />
          </span>
        </>
      )}
    </span>
  )
}

// Setări taskuri › Statusuri: statusurile fiecărui tip de task. Cele 4 de bază se pot redenumi și recolora;
// statusurile noi „se comportă ca” unul din cele 4, ca rapoartele, întârzierile și listele să rămână corecte.
export default function StatusuriAdmin({ ctx }) {
  const [eroare, setEroare] = useState('')
  const [aleasa, setAleasa] = useState('')
  const [nou, setNou] = useState({ nume: '', culoare: 'albastru', comportament: 'in_lucru' })

  const tipuri = useMemo(() => [...(ctx.categorii || [])].sort((a, b) => a.ordine - b.ordine), [ctx.categorii])
  const cat = tipuri.find((c) => c.id === aleasa) || tipuri[0]
  const lista = cat ? (ctx.statusuriTask || []).filter((s) => s.categorie_id === cat.id).sort((a, b) => a.ordine - b.ordine) : []
  const folosite = useMemo(() => new Set((ctx.taskuri || []).map((t) => t.status_id).filter(Boolean)), [ctx.taskuri])

  async function ruleaza(promisiune, mesaj) {
    setEroare('')
    const { error } = await promisiune
    if (error) setEroare(mesajEroare(error, mesaj))
    await ctx.reload()
    return !error
  }
  const upd = (s, patch, mesaj = 'Nu am putut salva statusul.') => ruleaza(supabase.from('tsk_statusuri').update(patch).eq('id', s.id), mesaj)
  async function muta(s, d) {
    const i = lista.findIndex((x) => x.id === s.id)
    const alt = lista[i + d]
    if (!alt) return
    await ruleaza(supabase.from('tsk_statusuri').upsert([{ ...s, ordine: alt.ordine }, { ...alt, ordine: s.ordine }]), 'Nu am putut muta statusul.')
  }
  async function adauga(e) {
    e.preventDefault()
    const nume = nou.nume.trim()
    if (!nume) return setEroare('Scrie numele statusului.')
    if (lista.some((s) => s.nume.toLowerCase() === nume.toLowerCase())) return setEroare('Există deja un status cu acest nume.')
    const ordine = lista.reduce((m, s) => Math.max(m, s.ordine), 0) + 1
    const ok = await ruleaza(supabase.from('tsk_statusuri').insert({ categorie_id: cat.id, nume, culoare: nou.culoare, comportament: nou.comportament, ordine }), 'Nu am putut adăuga statusul.')
    if (ok) setNou((p) => ({ ...p, nume: '' }))
  }

  if (!tipuri.length || !(ctx.statusuriTask || []).length) {
    return <Gol>Statusurile pe tip de task nu sunt încă disponibile. Rulează migrarea 33 în Supabase (vezi instrucțiunile livrate).</Gol>
  }

  // bucățile unui rând, aceleași pe web (tabel) și pe telefon (card)
  const numeInput = (s) => (
    <input className={`${inputCls} ${s.activ ? '' : 'opacity-60'}`} defaultValue={s.nume} key={s.nume} maxLength={40} aria-label="Numele statusului"
      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== s.nume) upd(s, { nume: v }) }} />
  )
  const comportament = (s) =>
    s.baza || folosite.has(s.id) ? (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#44464B]" title={s.baza ? 'Statusurile de bază își păstrează comportamentul' : 'Statusul e folosit deja de taskuri'}>
        {NUME_COMPORTAMENT[s.comportament]} <Lock size={12} aria-hidden="true" className="text-[#A0A3AA]" />
      </span>
    ) : (
      <Alegere className={inputCls} value={s.comportament} onChange={(e) => upd(s, { comportament: e.target.value, ...(e.target.value !== 'de_facut' ? { initial: false } : {}) })} aria-label={`Se comportă ca: ${s.nume}`}>
        {COMPORTAMENTE.map((c) => <option key={c.cod} value={c.cod}>{c.nume}</option>)}
      </Alegere>
    )
  const initial = (s) =>
    s.comportament === 'de_facut' && s.activ ? (
      <label className="inline-flex min-h-[36px] items-center gap-2 text-[13px] text-[#44464B]">
        <input type="radio" name={`initial-${cat.id}`} className={bifa} checked={s.initial} onChange={() => upd(s, { initial: true })} /> La creare
      </label>
    ) : <span className="text-slate-300">—</span>
  const activ = (s) => (
    <input type="checkbox" className={bifa} checked={s.activ} disabled={s.baza || s.initial} title={s.baza ? 'Statusurile de bază rămân mereu active' : s.initial ? 'Alege alt status inițial înainte să-l dezactivezi' : undefined}
      onChange={(e) => upd(s, { activ: e.target.checked })} aria-label={`Activ: ${s.nume}`} />
  )
  const sageti = (s, i, mare = false) => (
    <span className="inline-flex items-center gap-1 text-slate-400">
      <button type="button" disabled={i === 0} onClick={() => muta(s, -1)} className={`${mare ? 'flex h-10 w-10 items-center justify-center' : ''} hover:text-slate-700 disabled:opacity-30`} aria-label="Mută în sus"><ArrowUp size={mare ? 16 : 14} /></button>
      <button type="button" disabled={i === lista.length - 1} onClick={() => muta(s, 1)} className={`${mare ? 'flex h-10 w-10 items-center justify-center' : ''} hover:text-slate-700 disabled:opacity-30`} aria-label="Mută în jos"><ArrowDown size={mare ? 16 : 14} /></button>
    </span>
  )

  const formular = (
    <form onSubmit={adauga} className="space-y-3 rounded-xl border border-[#E5E6E8] bg-white p-4">
      <p className="text-sm font-semibold text-slate-800">Status nou pentru „{cat.tip === 'solicitare' ? `Media · ${cat.nume}` : cat.nume}”</p>
      <div>
        <label className={labelCls} htmlFor="status-nou-nume">Nume</label>
        <input id="status-nou-nume" className={inputCls} maxLength={40} placeholder="ex. De verificat" value={nou.nume} onChange={(e) => setNou({ ...nou, nume: e.target.value })} />
      </div>
      <div>
        <span className={labelCls}>Culoare</span>
        <Culori valoare={nou.culoare} onAlege={(v) => setNou({ ...nou, culoare: v })} mare />
      </div>
      <fieldset>
        <legend className={labelCls}>Se comportă ca</legend>
        <div className="space-y-1.5">
          {COMPORTAMENTE.map((c) => (
            <label key={c.cod} className={`flex cursor-pointer gap-2.5 rounded-lg border px-3 py-2 ${nou.comportament === c.cod ? 'border-[#26282D] bg-[#F8F8F9]' : 'border-[#E5E6E8] bg-white'}`}>
              <input type="radio" name="comportament-nou" className={`${bifa} mt-0.5`} checked={nou.comportament === c.cod} onChange={() => setNou({ ...nou, comportament: c.cod })} />
              <span><span className="block text-[13px] font-medium text-[#26282D]">{c.nume}</span><span className="block text-xs text-[#6B6E75]">{c.descriere}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-2 text-xs text-[#6B6E75]">Așa va arăta: <EtichetaStatus status={{ nume: nou.nume.trim() || 'Status nou', culoare: nou.culoare }} /></div>
      <button type="submit" className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover"><Plus size={14} /> Adaugă status</button>
    </form>
  )

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">
        Cele 4 de bază (De făcut, În lucru, Terminat, Anulat) se pot redenumi și recolora.
        Un status nou „se comportă ca” unul din cele 4: de asta depind întârzierile, lista „Deschise” și rapoartele. Statusurile nu se șterg, doar se dezactivează.
      </p>
      {eroare && <p role="alert" className="text-sm text-rose-600">{eroare}</p>}
      <div className="flex flex-wrap items-center gap-2"><AlegeTipTask tipuri={tipuri} aleasa={cat} onAlege={setAleasa} /></div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          {/* web: tabel */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr><th className="w-16 px-3 py-2">Ordine</th><th className="w-20 px-3 py-2">Culoare</th><th className="px-3 py-2">Nume</th><th className="px-3 py-2">Se comportă ca</th><th className="px-3 py-2">Status inițial</th><th className="px-3 py-2">Activ</th><th className="px-3 py-2 text-right">Origine</th></tr>
              </thead>
              <tbody>
                {lista.map((s, i) => (
                  <tr key={s.id} className={`border-t border-slate-100 ${s.activ ? '' : 'bg-slate-50'}`}>
                    <td className="px-3 py-1.5">{sageti(s, i)}</td>
                    <td className="px-3 py-1.5"><CuloareRand status={s} onAlege={(v) => upd(s, { culoare: v })} /></td>
                    <td className="px-3 py-1.5">{numeInput(s)}</td>
                    <td className="px-3 py-1.5">{comportament(s)}</td>
                    <td className="px-3 py-1.5">{initial(s)}</td>
                    <td className="px-3 py-1.5">{activ(s)}</td>
                    <td className="px-3 py-1.5 text-right">{s.baza ? <ChipBaza /> : <span className="text-xs text-slate-500">Adăugat</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* telefon: câte un card pe status */}
          <ul className="space-y-2 sm:hidden">
            {lista.map((s, i) => (
              <li key={s.id} className={`rounded-[10px] border border-[#E5E6E8] bg-white p-3.5 ${s.activ ? '' : 'opacity-70'}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <EtichetaStatus status={s} />
                  <span className="flex items-center gap-1">{s.baza && <ChipBaza />}{sageti(s, i, true)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CuloareRand status={s} onAlege={(v) => upd(s, { culoare: v })} />
                  <div className="min-w-0 flex-1">{numeInput(s)}</div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#44464B]">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="whitespace-nowrap text-xs text-[#6B6E75]">Se comportă ca</span>{comportament(s)}</span>
                  {initial(s)}
                  {!s.baza && <label className="flex min-h-[40px] items-center gap-2">{activ(s)} Activ</label>}
                </div>
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-[#E5E6E8] bg-white p-4">
            <p className="mb-2 text-sm font-semibold text-slate-800">Cum se vede în aplicație</p>
            <div className="flex flex-wrap gap-2">{lista.filter((s) => s.activ).map((s) => <EtichetaStatus key={s.id} status={s} />)}</div>
            <p className="mt-2 text-xs text-[#6B6E75]">Aceleași etichete apar în liste, în fereastra taskului și în meniul de status. „La creare” e statusul cu care pornește un task nou.</p>
          </div>
        </div>
        {formular}
      </div>
    </div>
  )
}
