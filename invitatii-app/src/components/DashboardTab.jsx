import { Fragment, useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { formatData, mesajEroare, profilul } from '../lib/format'
import { Card, PageHeader, Pill } from './ui'
import Alegere from '@shared/Alegere'

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)

// Căutare fără diacritice și fără majuscule: „craciun" găsește „Crăciun"
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const FARA_ORAS = 'Fără oraș'
const orasul = (r) => (r.eveniment.localitate || '').trim() || FARA_ORAS

const SORTARI = [
  { cod: 'data-desc', eticheta: 'Data: cele mai noi întâi' },
  { cod: 'data-asc', eticheta: 'Data: cele mai vechi întâi' },
  { cod: 'oras', eticheta: 'Oraș: A–Z' },
  { cod: 'nume', eticheta: 'Nume: A–Z' },
]
const STARI = [
  { cod: 'toate', eticheta: 'Toate' },
  { cod: 'active', eticheta: 'Active' },
  { cod: 'inchise', eticheta: 'Închise' },
]
const SELECT_CLS =
  'h-9 cursor-pointer rounded-[7px] border border-[#DFE0E3] bg-white px-2.5 text-[13px] font-medium text-[#26282D] focus:outline-none focus:ring-2 focus:ring-[#876B44]'

export default function DashboardTab() {
  const [randuri, setRanduri] = useState(null)
  const [eroare, setEroare] = useState('')
  const [cauta, setCauta] = useState('')
  const [an, setAn] = useState('toti')
  const [oras, setOras] = useState('toate')
  const [sortare, setSortare] = useState('data-desc')
  const [stare, setStare] = useState('toate')

  const ani = useMemo(
    () => [...new Set((randuri || []).map((r) => (r.eveniment.data || '').slice(0, 4)).filter(Boolean))].sort().reverse(),
    [randuri]
  )
  const orase = useMemo(
    () => [...new Set((randuri || []).map(orasul))].sort((a, b) => a.localeCompare(b, 'ro')),
    [randuri]
  )

  useEffect(() => {
    async function load() {
      const [ev, st] = await Promise.all([
        supabase
          .from('evenimente')
          .select('id, nume, data, localitate, necesita_rsvp, invitatii_profil_eveniment(plafon, inchis_la)')
          .order('data', { ascending: false }),
        supabase.rpc('invitatii_statistici'),
      ])
      if (ev.error || st.error) {
        setEroare(mesajEroare(ev.error || st.error))
        return
      }
      const pe = new Map((ev.data || []).map((e) => [e.id, e]))
      setRanduri(
        (st.data || [])
          .map((s) => ({ ...s, eveniment: pe.get(s.eveniment_id) }))
          .filter((r) => r.eveniment)
          .sort((a, b) => (b.eveniment.data || '').localeCompare(a.eveniment.data || ''))
      )
    }
    load()
  }, [])

  if (eroare) return <p className="text-sm text-rose-600">{eroare}</p>
  if (!randuri) return <p className="text-sm text-slate-500">Se încarcă…</p>

  const anCurent = String(new Date().getFullYear())
  const inchis = (r) => !!profilul(r.eveniment)?.inchis_la
  const active = randuri.filter((r) => !inchis(r))
  const trimiseAn = randuri
    .filter((r) => (r.eveniment.data || '').startsWith(anCurent))
    .reduce((s, r) => s + r.trimise, 0)
  const cuTrimise = randuri.filter((r) => r.trimise > 0)
  const rataMedie = cuTrimise.length
    ? Math.round(cuTrimise.reduce((s, r) => s + pct(r.confirmati + r.refuzati, r.trimise), 0) / cuTrimise.length)
    : null
  const inchise = randuri.filter((r) => inchis(r) && r.confirmati > 0)
  const prezenta = inchise.length
    ? Math.round((inchise.reduce((s, r) => s + r.prezenti_lista, 0) / inchise.reduce((s, r) => s + r.confirmati, 0)) * 100)
    : null

  return (
    <div>
      <PageHeader
        titlu="Dashboard"
        descriere="Cum a mers fiecare eveniment: câți ai invitat, câți au răspuns, câți au venit. Include evenimentele închise."
      />

      <div className="mb-5 grid grid-cols-2 overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white sm:grid-cols-4">
        <Kpi valoare={active.length} eticheta="Evenimente active" />
        <Kpi valoare={trimiseAn} eticheta="Invitații trimise (an)" />
        <Kpi valoare={rataMedie == null ? '—' : `${rataMedie}%`} eticheta="Rată de răspuns, medie" />
        <Kpi valoare={prezenta == null ? '—' : `${prezenta}%`} eticheta="Prezență din confirmați, evenimente închise" ultim />
      </div>

      {randuri.length === 0 ? (
        <p className="text-sm text-slate-500">Niciun eveniment cu invitații încă.</p>
      ) : (
        <>
          <div className="mb-1.5 flex flex-wrap items-center gap-2" role="search">
            <div className="relative min-w-0 flex-1 basis-60">
              <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B6E75]" />
              <input
                type="search"
                value={cauta}
                onChange={(e) => setCauta(e.target.value)}
                placeholder="Caută eveniment după nume…"
                aria-label="Caută eveniment după nume"
                autoComplete="off"
                className="h-9 w-full rounded-[7px] border border-[#DFE0E3] bg-white pl-8 pr-8 text-[13px] focus:outline-none focus:ring-2 focus:ring-[#876B44] [&::-webkit-search-cancel-button]:hidden"
              />
              {cauta && (
                <button type="button" onClick={() => setCauta('')} aria-label="Șterge căutarea" className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B6E75] hover:bg-[#F4F4F5]">
                  <X size={14} />
                </button>
              )}
            </div>
            <label className="flex items-center gap-1.5 text-[#6B6E75]">
              An
              <Alegere value={an} onChange={(e) => setAn(e.target.value)} className={SELECT_CLS}>
                <option value="toti">Toți anii</option>
                {ani.map((a) => <option key={a} value={a}>{a}</option>)}
              </Alegere>
            </label>
            <label className="flex items-center gap-1.5 text-[#6B6E75]">
              Oraș
              <Alegere value={oras} onChange={(e) => setOras(e.target.value)} className={SELECT_CLS}>
                <option value="toate">Toate orașele</option>
                {orase.map((o) => <option key={o} value={o}>{o}</option>)}
              </Alegere>
            </label>
            <label className="flex items-center gap-1.5 text-[#6B6E75]">
              Sortare
              <Alegere value={sortare} onChange={(e) => setSortare(e.target.value)} className={SELECT_CLS}>
                {SORTARI.map((o) => <option key={o.cod} value={o.cod}>{o.eticheta}</option>)}
              </Alegere>
            </label>
            <div className="inline-flex overflow-hidden rounded-[7px] border border-[#DFE0E3] bg-white" role="group" aria-label="Stare">
              {STARI.map((o, i) => (
                <button
                  key={o.cod}
                  type="button"
                  aria-pressed={stare === o.cod}
                  onClick={() => setStare(o.cod)}
                  className={`h-[34px] px-3 text-[13px] ${i > 0 ? 'border-l border-[#DFE0E3]' : ''} ${stare === o.cod ? 'bg-[#F4F4F5] font-medium text-[#26282D] shadow-[inset_0_-2px_0_#876B44]' : 'text-[#6B6E75] hover:bg-[#F8F8F9]'}`}
                >
                  {o.eticheta}
                </button>
              ))}
            </div>
          </div>
          <Lista
            randuri={randuri}
            filtre={{ cauta, an, oras, sortare, stare }}
            inchis={inchis}
            resetare={() => { setCauta(''); setAn('toti'); setOras('toate'); setStare('toate') }}
          />
        </>
      )}
    </div>
  )
}

function Lista({ randuri, filtre, inchis, resetare }) {
  const { cauta, an, oras, sortare, stare } = filtre
  const q = norm(cauta.trim())
  const filtrate = randuri
    .filter(
      (r) =>
        (!q || norm(r.eveniment.nume).includes(q)) &&
        (an === 'toti' || (r.eveniment.data || '').startsWith(an)) &&
        (oras === 'toate' || orasul(r) === oras) &&
        (stare === 'toate' || (stare === 'inchise') === inchis(r))
    )
    .sort((a, b) => {
      const da = a.eveniment.data || ''
      const db = b.eveniment.data || ''
      if (sortare === 'data-asc') return da.localeCompare(db)
      if (sortare === 'oras') return orasul(a).localeCompare(orasul(b), 'ro') || db.localeCompare(da)
      if (sortare === 'nume') return (a.eveniment.nume || '').localeCompare(b.eveniment.nume || '', 'ro')
      return db.localeCompare(da)
    })
  const filtrat = !!q || an !== 'toti' || oras !== 'toate' || stare !== 'toate'
  const grup = (r) => (sortare === 'oras' ? orasul(r) : sortare.startsWith('data') ? (r.eveniment.data || '').slice(0, 4) : null)

  return (
    <>
      <div className="mx-0.5 mb-2.5 mt-2 flex min-h-[20px] items-center justify-between gap-2.5 text-xs text-[#6B6E75]">
        <span>{filtrate.length} din {randuri.length} evenimente</span>
        {filtrat && (
          <button type="button" onClick={resetare} className="px-1 py-0.5 text-[#26282D] underline">
            Resetează filtrele
          </button>
        )}
      </div>
      {filtrate.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#DFE0E3] bg-white px-4 py-7 text-center text-[#6B6E75]">
          <p className="font-medium text-[#26282D]">Niciun eveniment găsit</p>
          <p>Încearcă alt nume sau șterge filtrele.</p>
        </div>
      ) : (
        filtrate.map((r, i) => {
          const g = grup(r)
          const titlu = g !== null && (i === 0 || grup(filtrate[i - 1]) !== g)
          return (
            <Fragment key={r.eveniment_id}>
              {titlu && <p className="mx-0.5 mb-2 mt-4 text-[11px] font-medium uppercase tracking-[0.5px] text-[#6B6E75]">{g}</p>}
              <Palnie r={r} cauta={cauta.trim()} />
            </Fragment>
          )
        })
      )}
    </>
  )
}

function Kpi({ valoare, eticheta, ultim = false }) {
  return (
    <div className={`px-[18px] py-3.5 ${ultim ? '' : 'border-r border-[#E8E9EB]'}`}>
      <p className="text-xs text-[#6B6E75]">{eticheta}</p>
      <p className="mt-1 text-[22px] font-semibold leading-tight text-[#26282D]">{valoare}</p>
    </div>
  )
}

// Evidențiază în nume partea găsită de căutare (potrivire fără diacritice, de aceeași lungime)
function Evidentiat({ text, cauta }) {
  const q = norm(cauta)
  const t = norm(text)
  const i = q && t.length === String(text).length ? t.indexOf(q) : -1
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[2px] bg-[#FFF1C7] px-px text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

function Palnie({ r, cauta = '' }) {
  const p = profilul(r.eveniment)
  const inchis = !!p?.inchis_la
  const raspuns = r.confirmati + r.refuzati
  const max = Math.max(r.invitati, 1)

  const trepte = [
    { eticheta: 'Invitați', valoare: r.invitati, text: String(r.invitati) },
    { eticheta: 'Trimise', valoare: r.trimise, text: `${r.trimise} (${pct(r.trimise, r.invitati)}%)` },
    { eticheta: 'Au răspuns', valoare: raspuns, text: `${raspuns} (${pct(raspuns, r.trimise)}%)` },
    { eticheta: 'Confirmați', valoare: r.confirmati, text: String(r.confirmati), verde: true },
    {
      eticheta: 'Prezenți',
      valoare: r.prezenti_lista,
      text: inchis
        ? `${r.prezenti_lista} (${pct(r.prezenti_lista, r.confirmati)}% din confirmați)`
        : r.prezenti_lista > 0
          ? String(r.prezenti_lista)
          : '0 (check-in neînceput)',
      verde: inchis,
    },
  ]

  return (
    <Card className="mb-3">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2.5">
        <div>
          <p className="text-[14px] font-semibold text-[#26282D]"><Evidentiat text={r.eveniment.nume || ''} cauta={cauta} /></p>
          <p className="text-xs text-slate-500">
            {formatData(r.eveniment.data)}
            {r.eveniment.localitate ? ` · ${r.eveniment.localitate}` : ''}
            {p?.plafon ? ` · plafon ${p.plafon}` : ''}
            {inchis ? ` · închis pe ${formatData(p.inchis_la)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {r.eveniment.necesita_rsvp === false && <Pill culoare="gri">Scos din RSVP</Pill>}
          <Pill culoare={inchis ? 'gri' : 'albastru'}>{inchis ? 'Închis' : 'Activ'}</Pill>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {trepte.map((t) => (
          <div key={t.eticheta} className="grid grid-cols-[110px_minmax(0,1fr)_170px] items-center gap-3 text-[13px]">
            <span>{t.eticheta}</span>
            <div className="h-3.5 overflow-hidden rounded-[4px] bg-[#EEEFF1]">
              <div
                className={`h-full rounded-[4px] ${t.verde ? 'bg-[#1F8A5B]' : 'bg-[#26282D]'}`}
                style={{ width: `${Math.min(100, (t.valoare / max) * 100)}%` }}
              />
            </div>
            <span className="text-right font-bold">{t.text}</span>
          </div>
        ))}
      </div>
      {r.aprobati_angajati > 0 && (
        <p className="mt-3 text-xs text-slate-500">
          În plus: {r.aprobati_angajati} invitați aprobați ai angajaților (nu intră în cifrele de mai sus, intră direct în check-in); {r.prezenti - r.prezenti_lista} dintre ei au intrat.
        </p>
      )}
    </Card>
  )
}
