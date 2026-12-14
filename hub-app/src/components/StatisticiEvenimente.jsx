import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { LUNI, PALETA_PASTEL, PASTEL_FARA, IMPLICARE_PASTEL, STATUS_EV_PASTEL, TIP_EV_PASTEL, incarcaTot } from '../lib/evenimente'
import { CLASA_ACTIV_GRAFIC, Placinta } from './taskuri/Grafice'
import Alegere from '@shared/Alegere'

const selectCls = 'rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700'
const cardCls = 'min-w-0 rounded-[10px] border border-[#E5E6E8] bg-white p-4 sm:p-5'
const titluCls = 'text-[13px] font-extrabold text-[#26282D]'
const FARA_PM = '__fara_pm'
const DIMENSIUNI = { status: 'Status', pm: 'PM', implicare: 'Implicare', tip: 'Tip', luna: 'Luna' }

// Statistici evenimente. Fiecare grafic e și filtru: un click pe un card, o felie, o bară sau o lună
// filtrează lista de jos; celelalte grafice se recalculează pe ce a rămas. Al doilea click scoate filtrul.
export default function StatisticiEvenimente() {
  const [date, setDate] = useState(null)
  const [eroare, setEroare] = useState('')
  const [an, setAn] = useState(String(new Date().getFullYear()))
  const [localitate, setLocalitate] = useState('')
  const [tip, setTip] = useState('')
  const [cuAnulate, setCuAnulate] = useState(false)
  // filtrele alese din grafice: { status, pm, implicare, tip, luna } → valoare sau absent
  const [fg, setFg] = useState({})

  useEffect(() => {
    incarcaTot().then((r) => {
      setEroare(r.eroare)
      setDate(r)
    })
  }, [])

  const evenimente = date?.evenimente || []
  const tipuri = date?.tipuri || []
  const statusuri = date?.statusuri || []
  const angajati = date?.angajati || []

  const ani = useMemo(() => [...new Set(evenimente.map((e) => (e.data || '').slice(0, 4)).filter(Boolean))].sort().reverse(), [evenimente])
  const localitati = useMemo(() => [...new Set(evenimente.map((e) => (e.localitate || '').trim()).filter(Boolean))].sort(), [evenimente])
  const statusDupaCod = useMemo(() => Object.fromEntries(statusuri.map((s) => [s.cod, s])), [statusuri])
  const numeAng = useMemo(() => Object.fromEntries(angajati.map((a) => [a.id, a.nume_complet])), [angajati])
  const numeTip = useMemo(() => Object.fromEntries(tipuri.map((t) => [t.cod, t.nume])), [tipuri])

  // Filtrele de sus (an, localitate, tip). Anulatele intră doar dacă bifezi, sau dacă alegi cardul „Anulat”.
  const deBaza = useMemo(
    () =>
      evenimente.filter(
        (e) => (!an || (e.data || '').startsWith(an)) && (!localitate || (e.localitate || '').trim() === localitate) && (!tip || e.tipuri.includes(tip))
      ),
    [evenimente, an, localitate, tip]
  )
  const potriveste = {
    status: (e, v) => e.status === v,
    pm: (e, v) => (v === FARA_PM ? e.pm.length === 0 : e.pm.includes(v)),
    implicare: (e, v) => e.implicare === v,
    tip: (e, v) => e.tipuri.includes(v),
    luna: (e, v) => (e.data || '').slice(5, 7) === v,
  }
  // Evenimentele pentru un grafic: toate filtrele alese, mai puțin cel al graficului însuși (ca să poți schimba alegerea).
  const fara = (dimensiune, cuStatus = false) =>
    deBaza.filter(
      (e) =>
        (cuStatus || fg.status || cuAnulate || statusDupaCod[e.status]?.comportament !== 'anulat') &&
        Object.entries(fg).every(([k, v]) => k === dimensiune || potriveste[k](e, v))
    )
  const selectie = fara(null)
  const alege = (dimensiune, valoare) => setFg((p) => {
    const n = { ...p }
    if (p[dimensiune] === valoare) delete n[dimensiune]
    else n[dimensiune] = valoare
    return n
  })
  const scoate = (dimensiune) => setFg((p) => { const n = { ...p }; delete n[dimensiune]; return n })

  const pentruStatus = fara('status', true)
  const peStatus = statusuri.map((s, k) => ({
    ...s,
    culoare: STATUS_EV_PASTEL[s.cod] || PALETA_PASTEL[k % PALETA_PASTEL.length],
    valoare: pentruStatus.filter((e) => e.status === s.cod).length,
  }))

  const pePm = (() => {
    const mapa = new Map()
    let faraPm = 0
    for (const e of fara('pm')) {
      if (e.pm.length === 0) faraPm++
      for (const id of e.pm) mapa.set(id, (mapa.get(id) || 0) + 1)
    }
    if (fg.pm && fg.pm !== FARA_PM && !mapa.has(fg.pm)) mapa.set(fg.pm, 0)
    const lista = [...mapa.entries()].map(([id, valoare]) => ({ cod: id, nume: numeAng[id] || '—', valoare })).sort((a, b) => b.valoare - a.valoare)
    if (faraPm > 0 || fg.pm === FARA_PM) lista.push({ cod: FARA_PM, nume: 'Fără PM', valoare: faraPm })
    return lista.map((x, i) => ({ ...x, culoare: x.cod === FARA_PM ? PASTEL_FARA : PALETA_PASTEL[i % PALETA_PASTEL.length] }))
  })()

  const pentruImplicare = fara('implicare')
  const peImplicare = ['Organizator', 'Partener', 'Invitat']
    .map((i) => ({ cod: i, nume: i, culoare: IMPLICARE_PASTEL[i], valoare: pentruImplicare.filter((e) => e.implicare === i).length }))
    .filter((x) => x.valoare > 0 || fg.implicare === x.cod)

  // Un eveniment cu mai multe tipuri se numără la fiecare tip.
  const pentruTip = fara('tip')
  const peTip = tipuri
    .map((t, i) => ({ cod: t.cod, nume: t.nume, culoare: TIP_EV_PASTEL[t.cod] || PALETA_PASTEL[i % PALETA_PASTEL.length], valoare: pentruTip.filter((e) => e.tipuri.includes(t.cod)).length }))
    .filter((x) => x.valoare > 0 || fg.tip === x.cod)
  const maxTip = Math.max(1, ...peTip.map((x) => x.valoare))

  const pentruLuna = fara('luna')
  const peLuna = LUNI.map((nume, i) => {
    const cod = String(i + 1).padStart(2, '0')
    return { cod, nume: nume.slice(0, 3), lung: nume, valoare: pentruLuna.filter((e) => (e.data || '').slice(5, 7) === cod).length }
  })
  const maxLuna = Math.max(1, ...peLuna.map((l) => l.valoare))

  const etichetaFiltru = (k, v) => {
    if (k === 'status') return statusDupaCod[v]?.nume || v
    if (k === 'pm') return v === FARA_PM ? 'Fără PM' : numeAng[v] || '—'
    if (k === 'tip') return numeTip[v] || v
    if (k === 'luna') return LUNI[Number(v) - 1] || v
    return v
  }

  // Lista de jos: aceleași evenimente ca în grafice (respectă toate filtrele).
  const [sortare, setSortare] = useState({ cheie: 'data', dir: 1 })
  const numePm = (e) => e.pm.map((id) => numeAng[id]).filter(Boolean).join(', ')
  const val = {
    nume: (e) => (e.nume || '').toLowerCase(),
    data: (e) => e.data || '',
    pm: (e) => numePm(e).toLowerCase(),
    tip: (e) => e.tipuri.map((c) => numeTip[c] || c).join(', ').toLowerCase(),
    localitate: (e) => (e.localitate || '').toLowerCase(),
  }[sortare.cheie]
  const randuri = [...selectie].sort((a, b) => (val(a) < val(b) ? -sortare.dir : val(a) > val(b) ? sortare.dir : 0))
  const comutaSortare = (cheie) => setSortare((s) => (s.cheie === cheie ? { cheie, dir: -s.dir } : { cheie, dir: 1 }))
  const dataScurta = (d) => (d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '—')
  const coloane = [['nume', 'Eveniment'], ['data', 'Data'], ['pm', 'Responsabil'], ['tip', 'Tip eveniment'], ['localitate', 'Localitate']]
  const filtreGrafic = Object.entries(fg)

  return (
    <div className="w-full px-4 py-5 sm:px-6">
      {eroare && <p className="mb-4 text-sm text-rose-600">{eroare}</p>}

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[10px] border border-[#E5E6E8] bg-white p-4">
        <Alegere className={selectCls} value={an} onChange={(e) => setAn(e.target.value)} aria-label="An">
          <option value="">Toți anii</option>
          {ani.map((a) => <option key={a} value={a}>{a}</option>)}
        </Alegere>
        <Alegere className={selectCls} value={localitate} onChange={(e) => setLocalitate(e.target.value)} aria-label="Localitate">
          <option value="">Toate localitățile</option>
          {localitati.map((l) => <option key={l} value={l}>{l}</option>)}
        </Alegere>
        <Alegere className={selectCls} value={tip} onChange={(e) => setTip(e.target.value)} aria-label="Tip">
          <option value="">Toate tipurile</option>
          {tipuri.map((t) => <option key={t.cod} value={t.cod}>{t.nume}</option>)}
        </Alegere>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={cuAnulate} onChange={(e) => setCuAnulate(e.target.checked)} />
          Include evenimentele anulate în grafice
        </label>
        <span className="ml-auto text-sm text-slate-500">{selectie.length} evenimente în selecție</span>
      </div>

      {!date ? (
        <p className="text-sm text-slate-400">Se încarcă...</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Evenimente pe status">
            {peStatus.map((s) => {
              const activ = fg.status === s.cod
              return (
                <button
                  key={s.cod}
                  type="button"
                  aria-pressed={activ}
                  title={activ ? 'Apasă din nou ca să scoți filtrul' : 'Filtrează lista de mai jos'}
                  onClick={() => alege('status', s.cod)}
                  className={`relative rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-left transition-colors hover:bg-[#F8F8F9] ${activ ? 'shadow-[inset_0_0_0_2px_#26282D]' : ''}`}
                  style={{ borderTop: `3px solid ${s.culoare}` }}
                >
                  {activ && <span aria-hidden="true" className="absolute right-2 top-1.5 text-[15px] leading-none text-[#26282D]">×</span>}
                  <p className="text-xs font-medium text-[#44464B]">{s.nume}</p>
                  <p className="mt-1 text-3xl font-bold text-slate-800">{s.valoare}</p>
                  <p className="text-xs text-slate-400">evenimente</p>
                </button>
              )
            })}
          </div>

          {filtreGrafic.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-[#6B6E75]">Filtrat din grafice:</span>
              {filtreGrafic.map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 rounded-md bg-[#EEEFF1] px-2 py-0.5 text-xs font-bold text-[#26282D]">
                  {DIMENSIUNI[k]}: {etichetaFiltru(k, v)}
                  <button type="button" onClick={() => scoate(k)} className="rounded p-0.5 hover:bg-white/60" aria-label={`Scoate „${DIMENSIUNI[k]}: ${etichetaFiltru(k, v)}”`}><X size={12} /></button>
                </span>
              ))}
              <button type="button" onClick={() => setFg({})} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-[#26282D] hover:bg-slate-100">Șterge filtrele din grafice</button>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Placinta titlu="Responsabili (PM)" felii={pePm} compact unitate="evenimente" gol="Nicio dată pentru filtrele alese." activ={fg.pm} onFelie={(f) => alege('pm', f.cod)} nota="Un eveniment cu mai mulți PM se numără la fiecare dintre ei." />
            <Placinta titlu="Implicare" felii={peImplicare} compact unitate="evenimente" gol="Nicio dată pentru filtrele alese." activ={fg.implicare} onFelie={(f) => alege('implicare', f.cod)} />
          </div>

          <section className={cardCls} aria-label="Tip eveniment">
            <h3 className={`mb-3 ${titluCls}`}>Tip eveniment</h3>
            {peTip.length === 0 ? (
              <p className="text-sm text-[#6B6E75]">Nicio dată pentru filtrele alese.</p>
            ) : (
              <div className="space-y-1">
                {peTip.map((x) => (
                  <button
                    key={x.cod}
                    type="button"
                    aria-pressed={fg.tip === x.cod}
                    title="Filtrează lista de mai jos"
                    onClick={() => alege('tip', x.cod)}
                    className={`flex w-full items-center gap-3 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-[#F2F5FA] ${fg.tip === x.cod ? CLASA_ACTIV_GRAFIC : ''}`}
                  >
                    <span className="w-36 shrink-0 truncate text-[#44464B]" title={x.nume}>{x.nume}</span>
                    <span className="h-5 flex-1 rounded bg-slate-100">
                      <span className="block h-5 rounded" style={{ width: `${(x.valoare / maxTip) * 100}%`, backgroundColor: x.culoare }} />
                    </span>
                    <b className="w-8 text-right font-medium text-[#26282D]">{x.valoare}</b>
                  </button>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-[#6B6E75]">
              Un eveniment cu mai multe tipuri (de ex. Madrigal + Cantus Mundi) se numără la fiecare tip, deci suma barelor poate depăși numărul de evenimente.
            </p>
          </section>

          <section className={cardCls} aria-label="Evenimente pe lună">
            <h3 className={`mb-4 ${titluCls}`}>Evenimente pe lună{an ? ` — ${an}` : ''}</h3>
            <div className="flex h-44 items-end gap-1 sm:gap-2">
              {peLuna.map((l) => (
                <button
                  key={l.cod}
                  type="button"
                  aria-pressed={fg.luna === l.cod}
                  aria-label={`${l.lung}: ${l.valoare} evenimente`}
                  title="Filtrează lista de mai jos"
                  onClick={() => alege('luna', l.cod)}
                  className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 pb-0.5 hover:bg-[#F2F5FA] ${fg.luna === l.cod ? CLASA_ACTIV_GRAFIC : ''}`}
                >
                  <span className="text-xs font-medium text-slate-700">{l.valoare || ''}</span>
                  <span className="block w-full rounded-t bg-accent/80" style={{ height: `${(l.valoare / maxLuna) * 75}%`, minHeight: l.valoare ? 4 : 0 }} />
                  <span className="text-[11px] text-slate-400">{l.nume}</span>
                </button>
              ))}
            </div>
          </section>

          <div className="overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white">
            <p className="px-5 pt-4 text-sm font-semibold text-slate-800">
              Lista evenimentelor <span className="font-normal text-slate-400">({randuri.length})</span>
              <span className="ml-2 hidden font-normal text-[#6B6E75] sm:inline">· apasă pe un grafic ca să filtrezi</span>
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    {coloane.map(([k, l]) => (
                      <th key={k} scope="col" className="px-5 py-2 font-semibold" aria-sort={sortare.cheie === k ? (sortare.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => comutaSortare(k)} className="inline-flex items-center gap-1 uppercase hover:text-slate-800">
                          {l}
                          {sortare.cheie === k && (sortare.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {randuri.map((e) => (
                    <tr key={e.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="px-5 py-2 font-medium text-slate-800">{e.nume}</td>
                      <td className="whitespace-nowrap px-5 py-2 text-slate-600">
                        {dataScurta(e.data)}{e.data_sfarsit && e.data_sfarsit !== e.data ? ` – ${dataScurta(e.data_sfarsit)}` : ''}
                      </td>
                      <td className="px-5 py-2 text-slate-600">{numePm(e) || '—'}</td>
                      <td className="px-5 py-2 text-slate-600">{e.tipuri.map((c) => numeTip[c] || c).join(', ') || '—'}</td>
                      <td className="px-5 py-2 text-slate-600">{e.localitate || '—'}</td>
                    </tr>
                  ))}
                  {randuri.length === 0 && (
                    <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">Niciun eveniment pentru filtrele alese.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
