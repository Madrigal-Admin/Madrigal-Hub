import { aziIso } from '@shared/dataLocala'
// Ajutoare pentru istoricul „Medicina muncii" și „Evaluări".

export const TIP_CONTROL = [
  { value: 'angajare', label: 'Angajare' },
  { value: 'periodic', label: 'Periodic' },
]

export const CALIFICATIVE = [
  { value: 'nesatisfacator', label: 'Nesatisfăcător' },
  { value: 'satisfacator', label: 'Satisfăcător' },
  { value: 'bine', label: 'Bine' },
  { value: 'foarte_bine', label: 'Foarte bine' },
]

export const eticheta = (opts, v) => opts.find((o) => o.value === v)?.label || ''

export const formatNota = (n) => (n === null || n === undefined || n === '' ? '' : String(n).replace('.', ','))

// "4,6" / "4.6" -> 4.6 ; gol -> null ; invalid -> NaN
export function parseNota(txt) {
  const t = String(txt ?? '').trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 1 || n > 5) return NaN
  return Math.round(n * 10) / 10
}

// Cel mai recent rând (după câmpul de dată).
export function ultima(randuri, campData) {
  let best = null
  for (const r of randuri || []) {
    if (r[campData] && (!best || r[campData] > best[campData])) best = r
  }
  return best
}

// Scadența = data + 12 luni (implicit).
export function scadenta(dataStr, luni = 12) {
  if (!dataStr) return null
  const [y, m, d] = dataStr.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + luni, d))
  // 29 feb -> 28 feb în anii fără 29 februarie
  if (t.getUTCMonth() !== (((m - 1 + luni) % 12) + 12) % 12) t.setUTCDate(0)
  return t.toISOString().slice(0, 10)
}

export const AZI_ISO = () => aziIso()

// { tip: 'ok' | 'curand' | 'depasit', zile } — zile până la scadență (negativ = depășit)
export function statusScadenta(scad, fereastra = 30, azi = AZI_ISO()) {
  if (!scad) return null
  const zile = Math.round((new Date(scad) - new Date(azi)) / 86400000)
  if (zile < 0) return { tip: 'depasit', zile }
  if (zile <= fereastra) return { tip: 'curand', zile }
  return { tip: 'ok', zile }
}

export const normText = (t) =>
  (t || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// ---------------------------------------------------------------------------
// Starea unui angajat la Evaluări și la Medicina muncii: 'ok' (La zi) | 'lucru' (În lucru) | 'intarz' (Întârziat)
// Reguli: docs/REGULI-UI.md (HR › stări). Același text în ambele secțiuni.
// ---------------------------------------------------------------------------
export const STARI = {
  ok: { eticheta: 'La zi', chip: 'bg-[#E4F5EC] text-[#1F6E4A]', punct: 'bg-[#2F8F5B]' },
  lucru: { eticheta: 'În lucru', chip: 'bg-[#FFF1D6] text-[#8A5200]', punct: 'bg-[#B26A00]' },
  intarz: { eticheta: 'Întârziat', chip: 'bg-[#FDE9E7] text-[#B2321F]', punct: 'bg-[#D2432F]' },
}

// Campania anuală de evaluări: 1 februarie – 31 martie.
export const CAMPANIE_EVALUARI = { inceputLuna: 2, sfarsitLuna: 3, sfarsitZi: 31 }

const dataRo = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '')

// Cel mai vechi început de contract = data angajării (null dacă nu e cunoscută).
export function dataAngajarii(contracte) {
  let min = null
  for (const c of contracte || []) {
    const d = c.data_inceput_contract
    if (d && (!min || d < min)) min = d
  }
  return min
}

/**
 * Evaluarea se face o dată pe an. Anul „cerut": din 1 februarie, anul curent; în ianuarie, încă anul trecut.
 * - evaluat în anul cerut (sau mai târziu)          → La zi
 * - altfel, în campanie (1 feb – 31 mar)            → În lucru
 * - altfel, după campanie (sau în ianuarie)         → Întârziat
 * - angajat după campania anului cerut, fără nicio evaluare → La zi, până la prima campanie de după angajare
 */
export function stareEvaluare(evaluari, contracte, azi = AZI_ISO()) {
  const an = Number(azi.slice(0, 4))
  const luna = Number(azi.slice(5, 7))
  const anCerut = luna < CAMPANIE_EVALUARI.inceputLuna ? an - 1 : an
  const ult = ultima(evaluari, 'data_evaluare')
  if (ult && Number(ult.data_evaluare.slice(0, 4)) >= anCerut) return { stare: 'ok', sub: '' }
  const angajat = dataAngajarii(contracte)
  const sfarsitCampanie = `${anCerut}-0${CAMPANIE_EVALUARI.sfarsitLuna}-${CAMPANIE_EVALUARI.sfarsitZi}`
  if (!ult && angajat && angajat > sfarsitCampanie) {
    return { stare: 'ok', sub: `angajat din ${dataRo(angajat).slice(3)} · prima în 03.${anCerut + 1}` }
  }
  const inCampanie = luna >= CAMPANIE_EVALUARI.inceputLuna && luna <= CAMPANIE_EVALUARI.sfarsitLuna
  if (inCampanie) return { stare: 'lucru', sub: `campanie deschisă până la 31.03.${an}` }
  return { stare: 'intarz', sub: ult ? `neevaluat în ${anCerut}` : 'nicio evaluare înregistrată' }
}

// Controlul medical e anual, de la ultima vizită: scadența = ultimul control + 12 luni (ca în „Privire generală").
export function stareControl(controale, azi = AZI_ISO()) {
  const ult = ultima(controale, 'data_control')
  if (!ult) return { stare: 'intarz', sub: 'niciun control înregistrat' }
  const scad = scadenta(ult.data_control)
  const st = statusScadenta(scad, 30, azi)
  const text = `scadent ${dataRo(scad)}`
  if (st.tip === 'depasit') return { stare: 'intarz', sub: `${text} · depășit ${Math.abs(st.zile)} ${Math.abs(st.zile) === 1 ? 'zi' : 'zile'}` }
  if (st.tip === 'curand') return { stare: 'lucru', sub: `${text} · în ${st.zile} ${st.zile === 1 ? 'zi' : 'zile'}` }
  return { stare: 'ok', sub: text }
}

// Următoarea evaluare, ca text scurt pentru fereastra de detalii: martie din anul cerut (dacă încă nu e făcută) sau din anul următor.
export function urmatoareaEvaluare(evaluari, azi = AZI_ISO()) {
  const an = Number(azi.slice(0, 4))
  const anCerut = Number(azi.slice(5, 7)) < CAMPANIE_EVALUARI.inceputLuna ? an - 1 : an
  const ult = ultima(evaluari, 'data_evaluare')
  const facuta = ult && Number(ult.data_evaluare.slice(0, 4)) >= anCerut
  return `martie ${facuta ? anCerut + 1 : anCerut}`
}
