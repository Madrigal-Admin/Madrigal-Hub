// Încărcarea datelor de gestiune și calculele de stoc (din documente; nimic nu se scrie de mână).

// Supabase dă cel mult 1000 de rânduri pe cerere: citim pe pagini.
export async function toate(construieste, pas = 1000) {
  let rez = []
  for (let de = 0; ; de += pas) {
    const { data, error } = await construieste().range(de, de + pas - 1)
    if (error) throw error
    rez = rez.concat(data || [])
    if (!data || data.length < pas) return rez
  }
}

export async function incarcaGestiune(supabase) {
  const [articole, variante, locuri, stoc, grupe] = await Promise.all([
    toate(() => supabase.from('adm_articole').select('*').order('denumire')),
    toate(() => supabase.from('adm_variante').select('*').order('ordine').order('nume')),
    toate(() => supabase.from('adm_locuri').select('*').order('ordine').order('nume')),
    toate(() => supabase.from('adm_stoc').select('*')),
    toate(() => supabase.from('adm_grupe').select('*').order('nume')),
  ])
  return construiesteIndex({ articole, variante, locuri, stoc, grupe })
}

export function construiesteIndex({ articole, variante, locuri, stoc, grupe }) {
  const art = new Map(articole.map((a) => [a.id, a]))
  const loc = new Map(locuri.map((l) => [l.id, l]))
  const varPeArticol = new Map()
  for (const v of variante) {
    if (!varPeArticol.has(v.articol_id)) varPeArticol.set(v.articol_id, [])
    varPeArticol.get(v.articol_id).push(v)
  }
  const varianta = new Map(variante.map((v) => [v.id, v]))
  const stocPeVarianta = new Map() // varianta_id -> [{loc_id, cantitate}]
  for (const s of stoc) {
    if (!stocPeVarianta.has(s.varianta_id)) stocPeVarianta.set(s.varianta_id, [])
    stocPeVarianta.get(s.varianta_id).push({ loc_id: s.loc_id, cantitate: Number(s.cantitate) })
  }
  const principal = locuri.find((l) => l.principal) || null
  return { articole, variante, locuri, stoc, grupe, art, loc, varianta, varPeArticol, stocPeVarianta, principal }
}

// Cât e dintr-o variantă la un loc
export function stocLa(idx, variantaId, locId) {
  return (idx.stocPeVarianta.get(variantaId) || []).find((s) => s.loc_id === locId)?.cantitate || 0
}

// Rezumatul unui produs: total, pe locuri, pe variante, stare
export function rezumatArticol(idx, articol) {
  const variante = idx.varPeArticol.get(articol.id) || []
  const peLoc = new Map()
  let total = 0
  let inDepozit = 0
  let nelocalizat = 0
  const subMinim = []
  for (const v of variante) {
    let depozitV = 0
    for (const s of idx.stocPeVarianta.get(v.id) || []) {
      total += s.cantitate
      peLoc.set(s.loc_id, (peLoc.get(s.loc_id) || 0) + s.cantitate)
      const tip = idx.loc.get(s.loc_id)?.tip
      if (tip === 'depozit') depozitV += s.cantitate
      if (tip === 'nelocalizat') nelocalizat += s.cantitate
    }
    inDepozit += depozitV
    if (articol.stoc_minim != null && v.activ && depozitV < Number(articol.stoc_minim)) subMinim.push(v)
  }
  const locuri = [...peLoc.entries()]
    .filter(([, q]) => q !== 0)
    .map(([id, q]) => ({ loc: idx.loc.get(id), cantitate: q }))
    .sort((a, b) => ordineLoc(a.loc) - ordineLoc(b.loc) || b.cantitate - a.cantitate)
  let stare = { text: 'La zi', culoare: 'verde', cod: 'ok' }
  if (nelocalizat > 0) stare = { text: 'De localizat', culoare: 'galben', cod: 'nelocalizat' }
  if (subMinim.length > 0) {
    const toate = subMinim.length === variante.filter((v) => v.activ).length
    stare = { text: toate || variante.length === 1 ? 'Sub minim' : `${subMinim.map((v) => v.nume).join(', ')} sub minim`, culoare: 'rosu', cod: 'minim' }
  }
  if (!articol.activ) stare = { text: 'Inactiv', culoare: 'gri', cod: 'inactiv' }
  return { variante, total, inDepozit, nelocalizat, locuri, subMinim, stare }
}

const ORDINE_TIP = { depozit: 0, magazin: 1, spatiu: 2, persoana: 3, nelocalizat: 4 }
const ordineLoc = (l) => (l ? (l.principal ? -1 : ORDINE_TIP[l.tip] ?? 9) : 9)

export const NUME_TIP_LOC = { depozit: 'Depozit', magazin: 'Magazin', persoana: 'În folosință', spatiu: 'Spațiu', nelocalizat: 'De localizat' }

// Text scurt „Unde se află": Magazie 58 · Magazin Crăciun 12 · În folosință 3
export function undeSeAfla(rez) {
  if (!rez.locuri.length) return 'Nu e în stoc'
  const persoane = rez.locuri.filter((x) => x.loc?.tip === 'persoana').reduce((s, x) => s + x.cantitate, 0)
  const parti = rez.locuri
    .filter((x) => x.loc?.tip !== 'persoana')
    .map((x) => `${x.loc?.tip === 'nelocalizat' ? 'De localizat' : (x.loc?.nume || '—').replace(/^Magazin · /, 'Magazin ')} ${fmt(x.cantitate)}`)
  if (persoane) parti.push(`În folosință ${fmt(persoane)}`)
  return parti.join(' · ')
}
const fmt = (n) => Number(n).toLocaleString('ro-RO', { maximumFractionDigits: 2 })

// Variantele pentru un formular, cu ce e disponibil la locul de plecare
export function optiuniVariante(idx, { categorie, doarActive = true } = {}) {
  const rez = []
  for (const a of idx.articole) {
    if (doarActive && !a.activ) continue
    if (categorie && a.categorie !== categorie) continue
    for (const v of idx.varPeArticol.get(a.id) || []) {
      if (doarActive && !v.activ) continue
      rez.push({ articol: a, varianta: v })
    }
  }
  return rez
}
