import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarChart3, ChevronLeft, ChevronRight, MoreHorizontal, Settings, SlidersHorizontal, Plus, Pencil, UserRound, X } from 'lucide-react'
import { supabase } from '../supabaseClient'
import EvenimentForm from './EvenimentForm'
import ListeEvenimente from './ListeEvenimente'
import StatisticiEvenimente from './StatisticiEvenimente'
import FiltruMulti from './FiltruMulti'
import AngajatiPicker from './AngajatiPicker'
import CalendarVederi from './CalendarVederi'
import { useTaskuri } from './taskuri/TaskuriContext'
import BandaKpi from './taskuri/BandaKpi'
import DecalareTermene, { taskuriDecalabile } from './taskuri/DecalareTermene'
import {
  IMPLICARE_CULORI, ZILE_SAPT, LUNI, formatData, ymd, formatOra, zileEveniment, culoareText, incarcaTot,
} from '../lib/evenimente'
import Alegere from '@shared/Alegere'
import { InchideLaInapoi } from '@shared/inapoi'

const CULOARE_NECUNOSCUT = '#767A82'
const ZILE_LUNGI = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă']

function Chip({ c, children, taiat }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${taiat ? 'line-through' : ''}`}
      style={{ backgroundColor: `${c}26`, color: culoareText(c) }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />
      {children}
    </span>
  )
}

const FARA_PM = '__fara_pm'

export default function CalendarView({ canManageCalendar, canSeeStatistici, meId }) {
  const [date, setDate] = useState({ evenimente: [], tipuri: [], statusuri: [], angajati: [] })
  const [eroare, setEroare] = useState('')
  const [loading, setLoading] = useState(true)
  // filtre cu selecție multiplă; set gol = fără filtru (toate)
  const [tipFilter, setTipFilter] = useState(() => new Set())
  const [statusFilter, setStatusFilter] = useState(() => new Set())
  const [localitateFilter, setLocalitateFilter] = useState(() => new Set())
  const [calitateFilter, setCalitateFilter] = useState(() => new Set())
  const [pmFilter, setPmFilter] = useState(() => new Set())
  const ctxTaskuri = useTaskuri()?.ctx
  const [decalare, setDecalare] = useState(null)
  const [formDeschis, setFormDeschis] = useState(null) // null | 'nou' | eveniment
  const [showListe, setShowListe] = useState(false)
  const [showStatistici, setShowStatistici] = useState(false)
  useEffect(() => {
    if (!showStatistici) return
    const la = (e) => e.key === 'Escape' && setShowStatistici(false)
    window.addEventListener('keydown', la)
    return () => window.removeEventListener('keydown', la)
  }, [showStatistici])
  const [lunaCurenta, setLunaCurenta] = useState(() => {
    const azi = new Date()
    return new Date(azi.getFullYear(), azi.getMonth(), 1)
  })
  const [ziuaSelectata, setZiuaSelectata] = useState(null)
  const [vedere, setVedere] = useState('luna') // 'luna' | 'saptamana' | 'zi'
  const [ziRef, setZiRef] = useState(() => new Date()) // ziua de referință pentru „Săptămână" și „Zi"
  const [evidentiat, setEvidentiat] = useState(null) // eveniment pe care s-a dat click în grila de ore
  const [cardFiltru, setCardFiltru] = useState(null) // null | 'fara_pm' | 'organizare' | 'definalizat' (cardurile de sus sunt și filtre)
  const [confirmStatus, setConfirmStatus] = useState(null) // { id, status } — confirmare înainte de Finalizat / Anulat
  const [pmDeschis, setPmDeschis] = useState(null) // id eveniment cu selectorul de PM deschis
  const [eroareCard, setEroareCard] = useState(null) // { id, msg }
  const [panouFiltre, setPanouFiltre] = useState(false) // pe telefon, filtrele stau într-un panou care se desface (ca la Taskuri)
  const [meniuEv, setMeniuEv] = useState(null) // pe telefon: evenimentul cu foaia de acțiuni deschisă

  const { evenimente, tipuri, statusuri, angajati } = date

  useEffect(() => {
    load()
  }, [])

  // Venind dintr-o notificare (sau dintr-un link cu &ev=<id>), calendarul se mută pe luna evenimentului, îi alege ziua și îl evidențiază.
  const tintaRef = useRef(null)
  if (tintaRef.current === null) {
    const dinUrl = new URLSearchParams(window.location.search).get('ev')
    tintaRef.current = window.__hubEvTinta || dinUrl || ''
    window.__hubEvTinta = undefined
    if (dinUrl) {
      const u = new URL(window.location.href)
      u.searchParams.delete('ev')
      window.history.replaceState(window.history.state, '', u.pathname + u.search)
    }
  }
  function ajungeLaEveniment(id) {
    const e = evenimente.find((x) => x.id === id)
    if (!e || !e.data) return false
    setTipFilter(new Set()); setStatusFilter(new Set()); setLocalitateFilter(new Set()); setCalitateFilter(new Set()); setPmFilter(new Set())
    setCardFiltru(null)
    setVedere('luna')
    const [a, m] = e.data.split('-').map(Number)
    setLunaCurenta(new Date(a, m - 1, 1))
    setZiuaSelectata(e.data)
    setEvidentiat(id)
    setTimeout(() => document.getElementById(`ev-card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80)
    return true
  }
  useEffect(() => {
    if (loading || !tintaRef.current) return
    ajungeLaEveniment(tintaRef.current)
    tintaRef.current = ''
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // am fost desemnat (sau scos) ca PM: reîncărcăm evenimentele discret, fără refresh manual
    const la = () => { load() }
    window.addEventListener('hub-evenimente-actualizate', la)
    return () => window.removeEventListener('hub-evenimente-actualizate', la)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // calendarul era deja deschis când s-a apăsat pe notificare
    const la = (ev) => { if (!loading && ajungeLaEveniment(ev.detail)) window.__hubEvTinta = undefined }
    window.addEventListener('hub-eveniment-tinta', la)
    return () => window.removeEventListener('hub-eveniment-tinta', la)
  })

  async function load() {
    const r = await incarcaTot()
    setEroare(r.eroare)
    setDate({ evenimente: r.evenimente, tipuri: r.tipuri, statusuri: r.statusuri, angajati: r.angajati })
    setLoading(false)
  }

  const tipDupaCod = useMemo(() => Object.fromEntries(tipuri.map((t) => [t.cod, t])), [tipuri])
  const statusDupaCod = useMemo(() => Object.fromEntries(statusuri.map((s) => [s.cod, s])), [statusuri])
  const numeAngajat = useMemo(() => Object.fromEntries(angajati.map((a) => [a.id, a.nume_complet])), [angajati])

  // PM-ii care apar la cel puțin un eveniment, în ordine alfabetică; „Fără PM" primul
  const optiuniPm = useMemo(() => {
    const ids = [...new Set(evenimente.flatMap((e) => e.pm))].filter((id) => numeAngajat[id])
    ids.sort((a, b) => numeAngajat[a].localeCompare(numeAngajat[b], 'ro'))
    return [{ valoare: FARA_PM, eticheta: 'Fără PM' }, ...ids.map((id) => ({ valoare: id, eticheta: numeAngajat[id] }))]
  }, [evenimente, numeAngajat])
  const localitati = useMemo(
    () => [...new Set(evenimente.map((e) => (e.localitate || '').trim()).filter(Boolean))].sort(),
    [evenimente]
  )

  async function toggleFlag(id, field, value) {
    setDate((prev) => ({ ...prev, evenimente: prev.evenimente.map((e) => (e.id === id ? { ...e, [field]: value } : e)) }))
    await supabase.from('evenimente').update({ [field]: value }).eq('id', id)
  }

  const evenimenteVizibile = useMemo(
    () =>
      evenimente.filter(
        (e) =>
          (tipFilter.size === 0 || e.tipuri.some((c) => tipFilter.has(c))) &&
          (statusFilter.size === 0 || statusFilter.has(e.status)) &&
          (localitateFilter.size === 0 || localitateFilter.has((e.localitate || '').trim())) &&
          (calitateFilter.size === 0 || calitateFilter.has(e.implicare)) &&
          (pmFilter.size === 0 || (e.pm.length === 0 ? pmFilter.has(FARA_PM) : e.pm.some((id) => pmFilter.has(id))))
      ),
    [evenimente, tipFilter, statusFilter, localitateFilter, calitateFilter, pmFilter]
  )

  const evenimenteByDate = useMemo(() => {
    const map = {}
    for (const e of evenimenteVizibile) {
      for (const z of zileEveniment(e)) {
        if (!map[z]) map[z] = []
        map[z].push(e)
      }
    }
    return map
  }, [evenimenteVizibile])

  const zileGrila = useMemo(() => {
    const primaZi = new Date(lunaCurenta.getFullYear(), lunaCurenta.getMonth(), 1)
    const ultimaZi = new Date(lunaCurenta.getFullYear(), lunaCurenta.getMonth() + 1, 0)
    const offsetStart = (primaZi.getDay() + 6) % 7
    const start = new Date(primaZi)
    start.setDate(start.getDate() - offsetStart)
    const offsetEnd = (7 - ((ultimaZi.getDay() + 6) % 7) - 1) % 7
    const end = new Date(ultimaZi)
    end.setDate(end.getDate() + offsetEnd)
    const zile = []
    const cursor = new Date(start)
    while (cursor <= end) {
      zile.push(new Date(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    return zile
  }, [lunaCurenta])

  const azi = ymd(new Date())

  // --- cardurile de sus (cifre + filtre) ---
  const compStatus = (e) => statusDupaCod[e.status]?.comportament
  const prefixLuna = `${lunaCurenta.getFullYear()}-${String(lunaCurenta.getMonth() + 1).padStart(2, '0')}`
  const inLunaAfisata = (e) => zileEveniment(e).some((z) => z.startsWith(prefixLuna))
  const faraPm = (e) => compStatus(e) !== 'anulat' && e.pm.length === 0
  const inOrganizare = (e) => compStatus(e) === 'organizare'
  // „de finalizat" = evenimente trecute, încă deschise sau în organizare (indiferent de lună)
  const deFinalizat = (e) => ['deschis', 'organizare'].includes(compStatus(e)) && (e.data_sfarsit || e.data) < azi
  const evLuna = evenimenteVizibile.filter(inLunaAfisata)
  const caracteristiciCard = {
    fara_pm: { nume: 'Fără PM', potrivit: faraPm },
    organizare: { nume: 'În organizare', potrivit: inOrganizare },
    definalizat: { nume: 'De finalizat (au trecut)', potrivit: deFinalizat },
  }

  // zilele afișate în „Săptămână" (luni–duminică) sau „Zi"
  const zileVedere = useMemo(() => {
    if (vedere === 'zi') return [new Date(ziRef.getFullYear(), ziRef.getMonth(), ziRef.getDate())]
    if (vedere !== 'saptamana') return []
    const luni = new Date(ziRef.getFullYear(), ziRef.getMonth(), ziRef.getDate() - ((ziRef.getDay() + 6) % 7))
    return Array.from({ length: 7 }, (_, i) => new Date(luni.getFullYear(), luni.getMonth(), luni.getDate() + i))
  }, [vedere, ziRef])

  const evenimenteAfisate = (() => {
    let lista
    if (cardFiltru === 'definalizat') lista = evenimenteVizibile
    else if (vedere !== 'luna') {
      const dz = zileVedere.map(ymd)
      lista = evenimenteVizibile.filter((e) => zileEveniment(e).some((z) => dz.includes(z)))
    } else if (ziuaSelectata) lista = evenimenteByDate[ziuaSelectata] || []
    else lista = evLuna
    return cardFiltru ? lista.filter(caracteristiciCard[cardFiltru].potrivit) : lista
  })()

  // --- status și PM direct din card ---
  const nrFiltre = [tipFilter, statusFilter, localitateFilter, calitateFilter, pmFilter].filter((x) => x.size > 0).length
  const poateSchimbaStatus = (e) => canManageCalendar || (!!meId && e.pm.includes(meId))

  async function schimbaStatus(e, cod) {
    setEroareCard(null)
    setConfirmStatus(null)
    const vechi = e.status
    setDate((prev) => ({ ...prev, evenimente: prev.evenimente.map((x) => (x.id === e.id ? { ...x, status: cod } : x)) }))
    const { error } = await supabase.rpc('eveniment_schimba_status', { p_eveniment: e.id, p_status: cod })
    if (error) {
      setDate((prev) => ({ ...prev, evenimente: prev.evenimente.map((x) => (x.id === e.id ? { ...x, status: vechi } : x)) }))
      setEroareCard({ id: e.id, msg: error.message || 'Nu am putut schimba statusul.' })
      return
    }
    ctxTaskuri?.reload?.() // taskurile evenimentului țin cont de status
  }

  function cereStatus(e, cod) {
    if (cod === e.status) return
    const comp = statusDupaCod[cod]?.comportament
    if (comp === 'finalizat' || comp === 'anulat') {
      setEroareCard(null)
      setConfirmStatus({ id: e.id, status: cod })
    } else {
      schimbaStatus(e, cod)
    }
  }

  async function salveazaPm(e, noua) {
    setEroareCard(null)
    const adaugate = noua.filter((id) => !e.pm.includes(id))
    const scoase = e.pm.filter((id) => !noua.includes(id))
    setDate((prev) => ({ ...prev, evenimente: prev.evenimente.map((x) => (x.id === e.id ? { ...x, pm: noua } : x)) }))
    let err = null
    if (adaugate.length) err = (await supabase.from('eveniment_pm').insert(adaugate.map((a) => ({ eveniment_id: e.id, angajat_id: a })))).error
    if (!err && scoase.length) err = (await supabase.from('eveniment_pm').delete().eq('eveniment_id', e.id).in('angajat_id', scoase)).error
    if (err) {
      setEroareCard({ id: e.id, msg: 'Nu am putut salva PM-ul.' })
      load()
      return
    }
    ctxTaskuri?.reload?.() // PM-ul poate crea taskuri pe eveniment
  }

  function schimbaLuna(delta) {
    setLunaCurenta((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
    setZiuaSelectata(null)
  }

  // Săgețile merg cu o lună / o săptămână / o zi, după vizualizarea activă.
  function navigheaza(delta) {
    if (vedere === 'luna') return schimbaLuna(delta)
    const nou = new Date(ziRef.getFullYear(), ziRef.getMonth(), ziRef.getDate() + delta * (vedere === 'saptamana' ? 7 : 1))
    setZiRef(nou)
    setLunaCurenta(new Date(nou.getFullYear(), nou.getMonth(), 1))
    setEvidentiat(null)
  }

  function alegeVedere(v) {
    if (v === vedere) return
    if (v !== 'luna' && vedere === 'luna') {
      // venim din „Lună": pornim de la ziua selectată, de la azi (dacă e în luna afișată) sau de la 1 a lunii afișate
      const azi0 = new Date()
      let baza
      if (ziuaSelectata) { const [a, m, d] = ziuaSelectata.split('-').map(Number); baza = new Date(a, m - 1, d) }
      else if (azi0.getFullYear() === lunaCurenta.getFullYear() && azi0.getMonth() === lunaCurenta.getMonth()) baza = azi0
      else baza = new Date(lunaCurenta.getFullYear(), lunaCurenta.getMonth(), 1)
      setZiRef(baza)
    } else if (v === 'luna') {
      setLunaCurenta(new Date(ziRef.getFullYear(), ziRef.getMonth(), 1))
    }
    setZiuaSelectata(null)
    setEvidentiat(null)
    setVedere(v)
  }

  // Pe telefon, după alegerea unei zile, lista ei (de sub calendar) vine în ecran.
  function alegeZi(zi) {
    setZiuaSelectata(zi)
    if (zi && window.matchMedia('(max-width: 639px)').matches) {
      setTimeout(() => document.getElementById('lista-evenimente-calendar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)
    }
  }

  function mergiLaAzi() {
    const t = new Date()
    setZiRef(t)
    setLunaCurenta(new Date(t.getFullYear(), t.getMonth(), 1))
    setZiuaSelectata(null)
  }

  function etichetaPerioada() {
    if (vedere === 'luna') return `${LUNI[lunaCurenta.getMonth()]} ${lunaCurenta.getFullYear()}`
    if (vedere === 'zi') return `${ZILE_LUNGI[ziRef.getDay()]}, ${ziRef.getDate()} ${LUNI[ziRef.getMonth()].toLowerCase()} ${ziRef.getFullYear()}`
    const a = zileVedere[0], b = zileVedere[6]
    const sc = (d) => LUNI[d.getMonth()].slice(0, 3).toLowerCase()
    return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${LUNI[b.getMonth()].toLowerCase()} ${b.getFullYear()}` : `${a.getDate()} ${sc(a)} – ${b.getDate()} ${sc(b)} ${b.getFullYear()}`
  }

  function dupaSalvare(info) {
    setFormDeschis(null)
    load()
    // Întrebăm doar dacă există taskuri pe care le poți decala.
    if (info && taskuriDecalabile(ctxTaskuri, info.id).length > 0) setDecalare(info)
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full flex-1 flex-col gap-4 px-4 pb-10 pt-6 sm:px-8">
        {eroare && <p className="mb-4 text-sm text-rose-600">{eroare}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[20px] font-semibold tracking-tight">Calendar evenimente</h1>
          {(canManageCalendar || canSeeStatistici) && (
            <div className="flex flex-wrap items-center gap-2">
              {canManageCalendar && (
                <button
                  onClick={() => setShowListe(true)}
                  className="inline-flex h-[34px] items-center gap-2 rounded-[7px] border border-[#DFE0E3] bg-white px-3.5 text-[13px] text-[#44464B] hover:bg-[#F4F4F5]"
                >
                  <Settings size={14} /> Tipuri și statusuri
                </button>
              )}
              {canSeeStatistici && (
                <button
                  onClick={() => setShowStatistici(true)}
                  className="inline-flex h-[34px] items-center gap-2 rounded-[7px] border border-[#CFE8DB] bg-[#EAF6EF] px-3.5 text-[13px] font-medium text-[#1F7A4F] transition hover:bg-[#DDF0E4]"
                >
                  <BarChart3 size={14} /> Statistici evenimente
                </button>
              )}
              {canManageCalendar && (
                <button
                  onClick={() => setFormDeschis('nou')}
                  className="hidden h-[34px] items-center gap-2 rounded-[7px] bg-accent px-3.5 text-[13px] font-medium text-white transition hover:bg-accent-hover sm:inline-flex"
                >
                  <Plus size={14} /> Eveniment nou
                </button>
              )}
            </div>
          )}
        </div>

        {!loading && (
          <BandaKpi
            activ={cardFiltru}
            onClick={(cod) => { setCardFiltru(cod !== 'toate' && cardFiltru === cod ? null : cod === 'toate' ? null : cod); setZiuaSelectata(null) }}
            elemente={[
              { cod: 'toate', eticheta: `Evenimente · ${LUNI[lunaCurenta.getMonth()].toLowerCase()}`, scurt: LUNI[lunaCurenta.getMonth()], n: evLuna.filter((e) => compStatus(e) !== 'anulat').length, subtitlu: 'în luna aleasă' },
              { cod: 'fara_pm', eticheta: 'Fără PM', n: evLuna.filter(faraPm).length, subtitlu: 'au nevoie de un PM', culoare: evLuna.some(faraPm) ? 'text-[#C4352B]' : '' },
              { cod: 'organizare', eticheta: 'În organizare', n: evLuna.filter(inOrganizare).length, subtitlu: 'cu checklist pornit' },
              { cod: 'definalizat', eticheta: 'De finalizat', n: evenimenteVizibile.filter(deFinalizat).length, subtitlu: 'încheiate, încă deschise', culoare: evenimenteVizibile.some(deFinalizat) ? 'text-[#C4352B]' : '' },
            ]}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 hidden text-[13px] text-[#6B6E75] sm:inline">Filtrează:</span>
          <button type="button" onClick={() => setPanouFiltre((v) => !v)} aria-expanded={panouFiltre} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border bg-white px-3 text-[13px] text-[#26282D] sm:hidden ${nrFiltre ? 'border-[#26282D]' : 'border-[#DFE0E3]'}`}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Filtre{nrFiltre > 0 && <span className="rounded-full bg-[#26282D] px-1.5 text-[11px] text-white">{nrFiltre}</span>}
          </button>
          <div className={`${panouFiltre ? 'flex' : 'hidden'} w-full flex-wrap items-center gap-2 sm:contents`}>
          <FiltruMulti
            eticheta="Tipuri" toate="Toate tipurile" selectat={tipFilter} onChange={setTipFilter}
            optiuni={tipuri.filter((t) => t.activ || evenimente.some((e) => e.tipuri.includes(t.cod))).map((t) => ({ valoare: t.cod, eticheta: t.nume, culoare: t.culoare }))}
          />
          <FiltruMulti
            eticheta="Statusuri" toate="Toate statusurile" selectat={statusFilter} onChange={setStatusFilter}
            optiuni={statusuri.map((s) => ({ valoare: s.cod, eticheta: s.nume, culoare: s.culoare }))}
          />
          <FiltruMulti
            eticheta="Localități" toate="Toate localitățile" selectat={localitateFilter} onChange={setLocalitateFilter}
            optiuni={localitati.map((l) => ({ valoare: l, eticheta: l }))}
          />
          <FiltruMulti
            eticheta="Calitate" toate="Toate calitățile" selectat={calitateFilter} onChange={setCalitateFilter}
            optiuni={Object.entries(IMPLICARE_CULORI).map(([k, c]) => ({ valoare: k, eticheta: k, culoare: c }))}
          />
          <FiltruMulti
            eticheta="PM" toate="Toți PM-ii" selectat={pmFilter} onChange={setPmFilter}
            optiuni={optiuniPm}
          />
          {(tipFilter.size > 0 || statusFilter.size > 0 || localitateFilter.size > 0 || calitateFilter.size > 0 || pmFilter.size > 0) && (
            <button
              type="button"
              onClick={() => { setTipFilter(new Set()); setStatusFilter(new Set()); setLocalitateFilter(new Set()); setCalitateFilter(new Set()); setPmFilter(new Set()) }}
              className="rounded-lg px-2 py-1.5 text-xs font-semibold text-[#26282D] hover:bg-slate-100"
            >
              Șterge toate filtrele
            </button>
          )}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">Se încarcă...</p>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_360px]">
            <div className="rounded-[10px] border border-[#E5E6E8] bg-white p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
                <div className="order-2 sm:order-1">
                  <button type="button" onClick={mergiLaAzi} className="h-7 rounded-[6px] border border-[#DFE0E3] bg-white px-2.5 text-[13px] text-[#44464B] hover:bg-[#F4F4F5]">Azi</button>
                </div>
                <div className="order-1 flex w-full items-center justify-center gap-3 sm:order-2 sm:w-auto sm:flex-1">
                  <button type="button" onClick={() => navigheaza(-1)} aria-label="Înapoi" className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5]">
                    <ChevronLeft size={17} />
                  </button>
                  <p className="min-w-[8rem] text-center text-[13px] font-semibold text-[#26282D]" aria-live="polite">{etichetaPerioada()}</p>
                  <button type="button" onClick={() => navigheaza(1)} aria-label="Înainte" className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5]">
                    <ChevronRight size={17} />
                  </button>
                </div>
                <div className="order-3 flex justify-end overflow-hidden rounded-[7px] border border-[#DFE0E3]" role="group" aria-label="Vizualizare calendar">
                  {[['luna', 'Lună'], ['saptamana', 'Săptămână'], ['zi', 'Zi']].map(([k, et]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={vedere === k}
                      onClick={() => alegeVedere(k)}
                      className={`px-3 py-1.5 text-[13px] transition ${vedere === k ? 'bg-[#EEEFF1] font-medium text-[#3A3D44]' : 'text-[#6B6E75] hover:bg-[#F8F8F9]'}`}
                    >
                      {et}
                    </button>
                  ))}
                </div>
              </div>

              {vedere !== 'luna' ? (
                <CalendarVederi
                  zile={zileVedere}
                  evenimente={evenimenteVizibile}
                  tipDupaCod={tipDupaCod}
                  statusDupaCod={statusDupaCod}
                  numeAngajat={numeAngajat}
                  azi={azi}
                  evidentiat={evidentiat}
                  onEveniment={(e) => {
                    setEvidentiat(e.id)
                    setTimeout(() => document.getElementById(`ev-card-${e.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30)
                  }}
                />
              ) : (<>
              <div className="grid grid-cols-7 overflow-hidden rounded-t-[8px] border border-[#ECEDEF] bg-[#F4F4F5]">
                {ZILE_SAPT.map((z) => (
                  <div key={z} className="px-2.5 py-2 text-xs text-[#767A82]">{z}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 overflow-hidden rounded-b-[8px] border-x border-t-0 border-b border-[#ECEDEF]">
                {zileGrila.map((zi) => {
                  const dataStr = ymd(zi)
                  const inLuna = zi.getMonth() === lunaCurenta.getMonth()
                  const evZi = evenimenteByDate[dataStr] || []
                  const esteAzi = dataStr === azi
                  const esteSelectata = dataStr === ziuaSelectata

                  return (
                    <button
                      key={dataStr}
                      type="button"
                      onClick={() => alegeZi(esteSelectata ? null : dataStr)}
                      aria-label={`${zi.getDate()} ${LUNI[zi.getMonth()].toLowerCase()}${evZi.length ? `, ${evZi.length} evenimente` : ''}`}
                      className={`-mb-px -mr-px flex min-h-[54px] flex-col items-center border-b border-r border-[#ECEDEF] p-1.5 text-left transition sm:min-h-[86px] sm:items-stretch ${
                        esteSelectata
                          ? 'bg-[#EEEFF1]'
                          : esteAzi
                            ? 'bg-[#F5F5F7]'
                            : inLuna
                              ? 'bg-white hover:bg-[#F8F8F9]'
                              : 'bg-white hover:bg-[#F8F8F9]'
                      }`}
                    >
                      <span className={`mb-1 text-[13px] sm:self-start sm:text-xs ${esteAzi ? 'flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent px-1 font-medium text-white' : inLuna ? 'text-[#6B6E75]' : 'text-[#A0A3AA]'}`}>
                        {zi.getDate()}
                      </span>
                      {/* pe telefon: până la 3 puncte în culoarea tipului; numele apar în lista de sub calendar */}
                      <span className="flex gap-[3px] sm:hidden" aria-hidden="true">
                        {evZi.slice(0, 3).map((e) => (
                          <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${inLuna ? '' : 'opacity-60'}`} style={{ backgroundColor: tipDupaCod[e.tipuri[0]]?.culoare || CULOARE_NECUNOSCUT }} />
                        ))}
                      </span>
                      <span className="hidden flex-col gap-[3px] sm:flex">
                        {evZi.slice(0, 2).map((e) => {
                          const t = tipDupaCod[e.tipuri[0]]
                          const c = t?.culoare || CULOARE_NECUNOSCUT
                          return (
                            <span
                              key={e.id}
                              title={e.nume}
                              className={`block truncate rounded-[4px] px-1.5 py-[2px] text-[11px] leading-tight ${inLuna ? '' : 'opacity-60'}`}
                              style={{ backgroundColor: `${c}26`, color: culoareText(c) }}
                            >
                              {e.nume}
                            </span>
                          )
                        })}
                        {evZi.length > 2 && <span className="px-1 text-[10.5px] font-semibold text-[#6B6E75]">+{evZi.length - 2} altele</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
              </>)}
            </div>

            <div id="lista-evenimente-calendar" className="scroll-mt-4 rounded-[10px] border border-[#E5E6E8] bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-display text-[14px] font-semibold text-[#26282D]">
                  {vedere === 'zi' && !cardFiltru ? formatData(ymd(ziRef)) : vedere === 'saptamana' && !cardFiltru ? 'Evenimentele săptămânii' : ziuaSelectata ? formatData(ziuaSelectata) : cardFiltru ? `${caracteristiciCard[cardFiltru].nume}${cardFiltru === 'definalizat' ? '' : ` · ${LUNI[lunaCurenta.getMonth()].toLowerCase()}`}` : `Evenimentele lunii ${LUNI[lunaCurenta.getMonth()].toLowerCase()}`}
                </p>
                {vedere === 'luna' && ziuaSelectata && (
                  <button onClick={() => setZiuaSelectata(null)} className="text-xs text-accent hover:underline">
                    Vezi toată luna
                  </button>
                )}
              </div>

              {evenimenteAfisate.length === 0 ? (
                <p className="text-sm text-slate-400">{cardFiltru ? 'Niciun eveniment pentru acest filtru.' : 'Niciun eveniment.'}</p>
              ) : (
                <div className="space-y-2">
                  {evenimenteAfisate.map((e) => {
                    const status = statusDupaCod[e.status]
                    const anulat = status?.comportament === 'anulat'
                    const implC = e.implicare ? IMPLICARE_CULORI[e.implicare] || CULOARE_NECUNOSCUT : null
                    const ora = formatOra(e)
                    const pmNume = e.pm.map((id) => numeAngajat[id]).filter(Boolean)
                    return (
                      <div key={e.id} id={`ev-card-${e.id}`} className={`relative rounded-[8px] border p-3.5 sm:p-3 ${evidentiat === e.id ? 'border-accent ring-2 ring-accent/25' : 'border-[#E5E6E8]'} ${anulat ? 'opacity-60' : ''}`}>
                        {canManageCalendar && (
                          <button type="button" onClick={() => setMeniuEv(e)} aria-label={`Acțiuni pentru „${e.nume}”`} className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-lg text-[#767A82] sm:hidden">
                            <MoreHorizontal size={18} aria-hidden="true" />
                          </button>
                        )}
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className={`pr-9 text-[15px] font-medium text-slate-800 sm:truncate sm:pr-0 sm:text-sm ${anulat ? 'line-through' : ''}`}>{e.nume}</p>
                            <p className="mt-0.5 text-[13px] text-slate-500 sm:text-xs">
                              {formatData(e.data)}
                              {e.data_sfarsit && e.data_sfarsit !== e.data ? ` – ${formatData(e.data_sfarsit)}` : ''}
                              {ora ? ` · ${ora}` : ''}
                              {e.locatie ? ` · ${e.locatie}` : ''}
                              {e.localitate ? ` · ${e.localitate}${e.judet && e.judet !== e.localitate && e.judet !== 'În afara României' ? `, ${e.judet}` : ''}` : ''}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                              {pmNume.length > 0 ? (
                                <span className="text-slate-400">PM: <span className="text-slate-600">{pmNume.join(', ')}</span></span>
                              ) : (
                                !anulat && <span className="rounded-full border border-dashed border-amber-500 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">Fără PM</span>
                              )}
                              {canManageCalendar && !anulat && (
                                <button type="button" onClick={() => setPmDeschis(pmDeschis === e.id ? null : e.id)} className="hidden rounded-full px-2 py-0.5 font-semibold text-accent hover:bg-accent/10 sm:inline-block">
                                  {pmNume.length > 0 ? 'Schimbă PM' : '+ Alocă PM'}
                                </button>
                              )}
                              {e.organizator && <span className="text-slate-400">{pmNume.length > 0 || !anulat ? '· ' : ''}Organizator: {e.organizator}</span>}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end sm:gap-1">
                            {status && poateSchimbaStatus(e) ? (
                              <Alegere
                                value={e.status}
                                onChange={(ev) => cereStatus(e, ev.target.value)}
                                aria-label={`Status: ${e.nume}`}
                                title="Schimbă statusul"
                                className="cursor-pointer rounded-full border-0 py-0.5 pl-2 pr-1 text-[11px] font-semibold"
                                style={{ backgroundColor: `${status.culoare}26`, color: culoareText(status.culoare) }}
                              >
                                {statusuri.map((s) => <option key={s.cod} value={s.cod}>{s.nume}</option>)}
                              </Alegere>
                            ) : (
                              status && <Chip c={status.culoare}>{status.nume}</Chip>
                            )}
                            {implC && <Chip c={implC}>{e.implicare}</Chip>}
                          </div>
                        </div>

                        {confirmStatus?.id === e.id && (
                          <div className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
                            <p>
                              {statusDupaCod[confirmStatus.status]?.comportament === 'anulat'
                                ? `Marchezi „${e.nume}" ca ${statusDupaCod[confirmStatus.status]?.nume}? Invitațiile și taskurile evenimentului vor fi înghețate.`
                                : `Marchezi „${e.nume}" ca ${statusDupaCod[confirmStatus.status]?.nume}? Evenimentul poate primi apoi raport post-eveniment.`}
                            </p>
                            <div className="mt-2 flex gap-2">
                              <button type="button" onClick={() => schimbaStatus(e, confirmStatus.status)} className="rounded-lg bg-accent px-3 py-1 font-semibold text-white hover:bg-accent-hover">Confirmă</button>
                              <button type="button" onClick={() => setConfirmStatus(null)} className="rounded-lg px-3 py-1 font-semibold text-accent hover:bg-white">Renunță</button>
                            </div>
                          </div>
                        )}
                        {eroareCard?.id === e.id && <p className="mt-2 text-xs text-rose-600">{eroareCard.msg}</p>}
                        {pmDeschis === e.id && canManageCalendar && (
                          <div className="mt-2 rounded-lg bg-slate-50 p-2.5">
                            <p className="mb-1.5 text-xs font-medium text-slate-600">PM / coordonator eveniment</p>
                            <AngajatiPicker angajati={angajati} valoare={e.pm} onChange={(v) => salveazaPm(e, v)} placeholder="Caută un coleg…" />
                            <button type="button" onClick={() => setPmDeschis(null)} className="mt-2 text-xs font-semibold text-accent hover:underline">Gata</button>
                          </div>
                        )}

                        {e.tipuri.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {e.tipuri.map((cod) => {
                              const t = tipDupaCod[cod]
                              const c = t?.culoare || CULOARE_NECUNOSCUT
                              return (
                                <span key={cod} className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ backgroundColor: `${c}22`, color: culoareText(c) }}>
                                  {t?.nume || cod}
                                </span>
                              )
                            })}
                          </div>
                        )}

                        {canManageCalendar && (
                          <div className="mt-2 hidden items-center gap-4 text-xs text-slate-500 sm:flex">
                            <label className="flex items-center gap-1.5">
                              <input type="checkbox" checked={e.necesita_rsvp} disabled={anulat} onChange={(ev) => toggleFlag(e.id, 'necesita_rsvp', ev.target.checked)} />
                              RSVP
                            </label>
                            <label className="flex items-center gap-1.5">
                              <input type="checkbox" checked={e.necesita_costume} disabled={anulat} onChange={(ev) => toggleFlag(e.id, 'necesita_costume', ev.target.checked)} />
                              Costume
                            </label>
                            <button onClick={() => setFormDeschis(e)} className="ml-auto flex items-center gap-1 rounded-full px-2 py-1 text-accent hover:bg-accent/10">
                              <Pencil size={12} /> Editează
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {formDeschis && (
        <EvenimentForm
          eveniment={formDeschis === 'nou' ? null : formDeschis}
          tipuri={tipuri}
          statusuri={statusuri}
          angajati={angajati}
          onClose={() => setFormDeschis(null)}
          onSaved={dupaSalvare}
        />
      )}

      {decalare && ctxTaskuri && <DecalareTermene ctx={ctxTaskuri} info={decalare} onClose={() => setDecalare(null)} />}

      {showStatistici && createPortal(
        // în document.body, ca fereastra să fie mereu centrată pe ecran; pe telefon ocupă tot ecranul
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 sm:p-6" onClick={() => setShowStatistici(false)}>
          <InchideLaInapoi onInchide={() => setShowStatistici(false)} />
          <div role="dialog" aria-modal="true" aria-label="Statistici evenimente" className="h-full w-full max-w-6xl overflow-y-auto bg-[#F8F8F9] shadow-xl sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 sm:rounded-t-2xl">
              <h2 className="text-lg font-semibold text-slate-800">Statistici evenimente</h2>
              <button type="button" onClick={() => setShowStatistici(false)} aria-label="Închide" className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X size={20} /></button>
            </div>
            <StatisticiEvenimente />
          </div>
        </div>,
        document.body
      )}

      {canManageCalendar && (
        <button type="button" onClick={() => setFormDeschis('nou')} aria-label="Eveniment nou" title="Eveniment nou" className="fixed bottom-[84px] right-4 z-20 inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-[0_6px_16px_rgba(23,32,54,0.28)] sm:hidden">
          <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}

      {meniuEv && (() => {
        // pe telefon: acțiunile unui eveniment, într-o foaie de jos (aceeași ca foaia „Tool-uri”)
        const e = evenimente.find((x) => x.id === meniuEv.id) || meniuEv
        const anulat = statusDupaCod[e.status]?.comportament === 'anulat'
        const inchide = () => setMeniuEv(null)
        const rand = 'flex min-h-[52px] w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] text-[#26282D] hover:bg-[#F4F4F5] disabled:opacity-40'
        const comutator = (camp, eticheta) => (
          <button type="button" role="switch" aria-checked={!!e[camp]} disabled={anulat} onClick={() => toggleFlag(e.id, camp, !e[camp])} className={rand}>
            <span className="flex-1">{eticheta}</span>
            <span className={`relative inline-block h-[18px] w-[30px] rounded-full transition-colors ${e[camp] ? 'bg-accent' : 'bg-[#DFE0E3]'}`}>
              <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${e[camp] ? 'left-[14px]' : 'left-[2px]'}`} />
            </span>
          </button>
        )
        return (
          <div className="fixed inset-0 z-40 flex items-end bg-[#26282D]/45 sm:hidden" onClick={inchide}>
            <InchideLaInapoi onInchide={inchide} />
            <div role="dialog" aria-modal="true" aria-label={`Acțiuni: ${e.nume}`} className="max-h-[80vh] w-full overflow-y-auto rounded-t-[14px] bg-white p-4 pb-[max(2rem,env(safe-area-inset-bottom))]" onClick={(ev) => ev.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="min-w-0 truncate text-lg font-semibold text-[#26282D]">{e.nume}</h2>
                <button type="button" onClick={inchide} aria-label="Închide" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#44464B]"><X size={22} /></button>
              </div>
              <button type="button" onClick={() => { inchide(); setFormDeschis(e) }} className={rand}><Pencil size={18} aria-hidden="true" /> Editează</button>
              {!anulat && (
                <button type="button" onClick={() => { inchide(); setPmDeschis(e.id); setTimeout(() => document.getElementById(`ev-card-${e.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30) }} className={rand}>
                  <UserRound size={18} aria-hidden="true" /> {e.pm.length > 0 ? 'Schimbă PM' : 'Alocă PM'}
                </button>
              )}
              {comutator('necesita_rsvp', 'Necesită RSVP')}
              {comutator('necesita_costume', 'Necesită costume')}
            </div>
          </div>
        )
      })()}

      {showListe && (
        <ListeEvenimente tipuri={tipuri} statusuri={statusuri} evenimente={evenimente} onClose={() => setShowListe(false)} onChanged={load} />
      )}

    </div>
  )
}
