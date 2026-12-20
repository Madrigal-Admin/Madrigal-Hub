// Registru: încărcare, starea unei obligații, textul periodicității.
import { aziIso } from '@shared/dataLocala'
import { toate } from './gestiune'
import { data, nr } from './format'

export const FELURI_PERIOADA = [
  ['ani', 'la un număr de ani'],
  ['luni', 'la un număr de luni'],
  ['zile', 'la un număr de zile'],
  ['km', 'la un număr de km (sau luni)'],
  ['camp', 'la data dintr-un câmp'],
  ['manual', 'data o scriu de mână'],
  ['fara', 'fără termen'],
]

export const FELURI_CAMP = [
  ['text', 'Text'],
  ['data', 'Dată'],
  ['numar', 'Număr'],
  ['suma', 'Sumă (lei)'],
  ['dadu', 'Da / Nu'],
  ['lista', 'Listă de opțiuni'],
  ['persoana', 'Angajat'],
  ['firma', 'Firmă din listă'],
]

export async function incarcaRegistru(supabase) {
  const [categorii, tipuri, obligTip, elemente, obligatii, defectiuni, locatii, responsabili, firme] = await Promise.all([
    toate(() => supabase.from('adm_reg_categorii').select('*').order('ordine').order('nume')),
    toate(() => supabase.from('adm_reg_tipuri').select('*').order('ordine').order('nume')),
    toate(() => supabase.from('adm_reg_oblig_tip').select('*').order('ordine')),
    toate(() => supabase.from('adm_reg_elemente').select('*').order('nume')),
    toate(() => supabase.from('adm_reg_obligatii').select('*').order('ordine')),
    toate(() => supabase.from('adm_reg_defectiuni').select('*').order('raportat_la', { ascending: false })),
    toate(() => supabase.from('adm_reg_locatii').select('*').order('nume')),
    toate(() => supabase.from('adm_reg_responsabili').select('*').order('ordine').order('nume')),
    toate(() => supabase.from('adm_reg_firme').select('*').order('nume')),
  ])
  const tip = new Map(tipuri.map((t) => [t.id, t]))
  const cat = new Map(categorii.map((c) => [c.id, c]))
  const el = new Map(elemente.map((e) => [e.id, e]))
  return {
    categorii, tipuri, obligTip, elemente, obligatii, defectiuni, locatii, responsabili, firme,
    tip, cat, el,
    categorieElement: (e) => cat.get(tip.get(e?.tip_id)?.categorie_id),
  }
}

// Starea unei obligații: întârziat / curând / la zi / fără termen
export function stareObligatie(o, element) {
  const azi = aziIso()
  if (!o.activ) return { cod: 'inactiv', text: 'Oprită', culoare: 'gri', zile: null }
  const zile = o.data_urmatoare ? Math.round((new Date(o.data_urmatoare) - new Date(azi)) / 86400000) : null
  const kmRamas = o.km_urmator != null && element?.km_actual != null ? o.km_urmator - element.km_actual : null
  if ((zile != null && zile < 0) || (kmRamas != null && kmRamas <= 0)) {
    return { cod: 'intarziat', text: zile != null && zile < 0 ? `Depășit cu ${-zile} ${-zile === 1 ? 'zi' : 'zile'}` : `Depășit cu ${nr(-kmRamas)} km`, culoare: 'rosu', zile }
  }
  if ((zile != null && zile <= Math.max(o.alerta1 || 30, 30)) || (kmRamas != null && kmRamas <= 1000)) {
    const t = zile != null && zile <= Math.max(o.alerta1 || 30, 30) ? (zile === 0 ? 'Azi' : zile === 1 ? 'Mâine' : `În ${zile} zile`) : `Mai sunt ${nr(kmRamas)} km`
    return { cod: 'curand', text: t, culoare: 'galben', zile }
  }
  if (zile == null && kmRamas == null) {
    return o.per_fel === 'fara' ? { cod: 'fara', text: 'Fără termen', culoare: 'gri', zile } : { cod: 'necunoscut', text: 'Fără dată', culoare: 'gri', zile }
  }
  return { cod: 'ok', text: kmRamas != null && zile == null ? `Mai sunt ${nr(kmRamas)} km` : 'La zi', culoare: 'verde', zile }
}

export function textPerioada(o, tip) {
  switch (o.per_fel) {
    case 'ani': return `la ${o.per_valoare} ${o.per_valoare === 1 ? 'an' : 'ani'}`
    case 'luni': return `la ${o.per_valoare} ${o.per_valoare === 1 ? 'lună' : 'luni'}`
    case 'zile': return `la ${o.per_valoare} zile`
    case 'km': return `la ${nr(o.per_valoare)} km${o.per_luni_alt ? ` sau ${o.per_luni_alt} luni, ce vine întâi` : ''}`
    case 'camp': return `la data din „${(tip?.campuri || []).find((c) => c.cheie === o.per_camp)?.eticheta || o.per_camp}”`
    case 'manual': return 'data se scrie de mână'
    default: return 'fără termen'
  }
}

export const textUrmator = (o) => [o.data_urmatoare ? data(o.data_urmatoare) : null, o.km_urmator != null ? `${nr(o.km_urmator)} km` : null].filter(Boolean).join(' sau ') || '—'
export const textUltima = (o) => [o.data_ultima ? data(o.data_ultima) : null, o.km_ultim != null ? `${nr(o.km_ultim)} km` : null].filter(Boolean).join(' · ') || '—'

// O valoare a unui câmp, pentru afișare
export function valoareCamp(c, v, { firme = [], angajati = [] } = {}) {
  if (v == null || v === '') return '—'
  if (c.fel === 'data') return data(v)
  if (c.fel === 'dadu') return v === true || v === 'da' ? 'Da' : 'Nu'
  if (c.fel === 'suma') return `${nr(v, 2)} lei`
  if (c.fel === 'firma') return firme.find((f) => f.id === v)?.nume || '—'
  if (c.fel === 'persoana') return angajati.find((a) => a.id === v)?.nume_complet || '—'
  return String(v)
}

// „Nr. de înmatriculare" → „nr_de_inmatriculare"
export const cheieDin = (text) =>
  String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'camp'

// Elementele preluate din registrul vechi stau pe tipuri „<categorie> (din registrul vechi)", fără câmpuri și obligații tip.
export const dinRegistrulVechi = (r, e) => /\(din registrul vechi\)$/i.test(r.tip.get(e?.tip_id)?.nume || '')

// Tipul potrivit, ghicit după nume și după categoria veche (doar o sugestie; se poate alege altul)
const SUGESTII = [
  [/masin|dubit|autoturism|\bauto\b|dacia|logan|ford|transit|skoda|volkswagen|\bvw\b|renault|microbuz|vehicul/, /autoturism/],
  [/centrala|termic|\bcentrale\b/, /centrala termica/],
  [/stingat|extinct/, /stingat/],
  [/electric|pram|tablou/, /pram|electric/],
  [/pian|instrument|acordaj|orga|clavecin/, /pian/],
  [/laptop|imprimant|calculator|\bpc\b|monitor|server/, /echipament it/],
  [/domeniu|\.ro\b|\.com\b/, /domeniu/],
]
export function sugestieTip(r, e) {
  const fara = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const text = fara(`${e.nume} ${r.tip.get(e.tip_id)?.nume || ''}`)
  const tipuri = r.tipuri.filter((t) => !/\(din registrul vechi\)$/i.test(t.nume))
  for (const [cuvinte, tip] of SUGESTII) {
    if (!cuvinte.test(text)) continue
    const gasit = tipuri.find((t) => tip.test(fara(t.nume)))
    if (gasit) return gasit
  }
  return null
}

// Câmpurile obligatorii ale tipului care nu sunt completate
export const campuriLipsa = (r, e) => (r.tip.get(e?.tip_id)?.campuri || []).filter((c) => c.obligatoriu && (e.valori?.[c.cheie] == null || e.valori?.[c.cheie] === ''))
