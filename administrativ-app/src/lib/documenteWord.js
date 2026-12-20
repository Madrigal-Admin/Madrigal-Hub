// Documentele Word ale gestiunii (NIR, bon de consum, bon de transfer, PV, bon de restituire, raportul magazinului…).
// Șablonul implicit (public/templates/document-gestiune-template.docx) are coloane și semnături variabile.
// Din Setări › Documente se pot încărca șabloane proprii: unul comun și, opțional, câte unul pe tip de document
// (salvate în spațiul privat „administrativ", calea lor în adm_setari.sabloane).
import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import { TITLU_DOCUMENT, SUBTIPURI } from './format'

const SABLON_IMPLICIT = `${import.meta.env.BASE_URL}templates/document-gestiune-template.docx`
const OPTIUNI = { paragraphLoop: true, linebreaks: true, nullGetter: () => '' }

// Ce șabloane se pot personaliza: comun + câte unul pe serie
export const SERII_SABLON = [['comun', 'Șablonul comun (toate documentele)'], ...Object.entries(TITLU_DOCUMENT).map(([s, t]) => [s, `${s} · ${t}`])]

export async function citesteSetariSabloane(supabase) {
  const { data, error } = await supabase.from('adm_setari').select('valoare').eq('cheie', 'sabloane').maybeSingle()
  if (error) throw error
  return data?.valoare || {}
}

// Conținutul șablonului folosit pentru o serie: al seriei, altfel cel comun, altfel cel implicit
export async function continutSablon(supabase, serie, setari) {
  const s = setari || (await citesteSetariSabloane(supabase))
  const ales = (serie && s[serie]) || (serie !== 'comun' && s.comun) || null
  if (ales?.cale) {
    const { data, error } = await supabase.storage.from('administrativ').download(ales.cale)
    if (!error && data) return data.arrayBuffer()
  }
  const raspuns = await fetch(SABLON_IMPLICIT)
  if (!raspuns.ok) throw new Error('Nu am putut încărca șablonul documentului.')
  return raspuns.arrayBuffer()
}

// Etichetele pe care le completează Hub-ul; lipsa lor e semnalată la încărcare (nu blochează).
const ETICHETE_IMPORTANTE = [['{titlu}', 'titlul documentului'], ['{numar}', 'numărul'], ['{data}', 'data'], ['{#linii}', 'tabelul cu produse']]

// Verifică un șablon încărcat: e un Word valid, etichetele sunt bine scrise, se poate completa cu date de probă.
export async function verificaSablon(buffer) {
  let zip
  try {
    zip = new PizZip(buffer)
  } catch {
    return { erori: ['Fișierul nu e un document Word (.docx). Salvează-l din Word ca „Document Word (.docx)”.'], lipsa: [] }
  }
  let doc
  try {
    doc = new Docxtemplater(zip, OPTIUNI)
  } catch (e) {
    const lista = (e.properties?.errors || [e]).map((x) => traduEroare(x))
    return { erori: [...new Set(lista)], lipsa: [] }
  }
  const text = doc.getFullText()
  const lipsa = ETICHETE_IMPORTANTE.filter(([t]) => !text.includes(t)).map(([t, d]) => `${t} (${d})`)
  try {
    doc.render(construieste(DOCUMENT_PROBA, CONTEXT_PROBA))
  } catch (e) {
    return { erori: (e.properties?.errors || [e]).map((x) => traduEroare(x)), lipsa }
  }
  return { erori: [], lipsa }
}

function traduEroare(e) {
  const p = e.properties || {}
  const unde = p.context || p.xtag ? ` (la „${String(p.context || p.xtag).slice(0, 40)}”)` : ''
  switch (p.id) {
    case 'unclosed_tag': return `O etichetă nu e închisă: lipsește acolada „}”${unde}.`
    case 'unopened_tag': return `O acoladă „}” nu are pereche „{”${unde}.`
    case 'duplicate_open_tag': case 'duplicate_close_tag': return `Acolade dublate${unde}.`
    case 'unclosed_loop': case 'closing_tag_does_not_match_opening_tag': case 'unopened_loop':
      return `Un tabel sau o listă nu e închisă corect (de exemplu {#linii} fără {/linii})${unde}.`
    default: return `${p.explanation || e.message || 'Șablonul are o greșeală'}${unde}.`
  }
}

const DOCUMENT_PROBA = {
  serie: 'NIR', numar: 1, an: 2026, data: '2026-01-15', subtip: 'achizitie', furnizor: 'Furnizor de probă', factura: 'F 123',
  adm_linii: [{ cantitate: 2, pret: 10, articol: { denumire: 'Produs de probă', um: 'BUC' }, varianta: { nume: '' } }],
}
const CONTEXT_PROBA = { locuri: [], institutie: { nume: 'Instituția' }, semnatari: {}, punct: null, angajat: null, responsabil: null }

export function descarcaBlob(blob, numeFisier) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = numeFisier
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const nr = (n) => Number(n || 0).toLocaleString('ro-RO', { maximumFractionDigits: 2 })
const bani = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const dataRo = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('.') : '')

export async function descarcaDocument(supabase, documentId) {
  const { data: doc, error } = await supabase
    .from('adm_documente')
    .select('*, adm_linii(*, articol:adm_articole(denumire, um, cod_inventar), varianta:adm_variante(nume))')
    .eq('id', documentId)
    .single()
  if (error) throw error
  const [{ data: locuri }, { data: setari }, { data: punct }, { data: angajat }] = await Promise.all([
    supabase.from('adm_locuri').select('id, nume, tip'),
    supabase.from('adm_setari').select('cheie, valoare').in('cheie', ['institutie', 'semnatari']),
    doc.punct_id ? supabase.from('adm_puncte').select('*, eveniment:evenimente(nume, data)').eq('id', doc.punct_id).maybeSingle() : Promise.resolve({ data: null }),
    doc.angajat_id ? supabase.from('angajati').select('nume_complet').eq('id', doc.angajat_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const s = Object.fromEntries((setari || []).map((x) => [x.cheie, x.valoare]))
  let responsabil = null
  if (punct?.responsabil_angajat_id) {
    const { data: r } = await supabase.from('angajati').select('nume_complet').eq('id', punct.responsabil_angajat_id).maybeSingle()
    responsabil = r?.nume_complet || null
  }
  const continut = construieste(doc, { locuri: locuri || [], institutie: s.institutie || {}, semnatari: s.semnatari || {}, punct, angajat: angajat?.nume_complet, responsabil })
  const sablon = await continutSablon(supabase, doc.serie)
  await genereazaSiDescarca(sablon, continut, `${doc.cod.replace(/[\s/]+/g, '-')}.docx`)
}

function construieste(doc, ctx) {
  const loc = (id) => ctx.locuri.find((l) => l.id === id)?.nume || ''
  const sem = ctx.semnatari
  const gestionar = sem.gestionar || ''
  const aprobat = [sem.aprobat_functie, sem.aprobat_nume].filter(Boolean).join(' ')
  const comisie = (sem.comisie || []).filter(Boolean).join(', ')
  const linii = [...(doc.adm_linii || [])].sort((a, b) => (a.articol?.denumire || '').localeCompare(b.articol?.denumire || ''))
  const denumire = (l) => `${l.articol?.denumire || ''}${l.varianta?.nume ? ` · ${l.varianta.nume}` : ''}`
  const info = []
  const adauga = (eticheta, valoare) => valoare && info.push({ eticheta, valoare: String(valoare) })
  let c = ['Nr.', 'Denumire', 'U.M.', 'Cantitate', 'Preț unitar', 'Valoare']
  let randuri = linii.map((l, i) => ({
    v1: String(i + 1), v2: denumire(l), v3: l.articol?.um || '', v4: nr(l.cantitate),
    v5: bani(l.pret), v6: l.pret != null ? bani(Number(l.pret) * Number(l.cantitate)) : '',
  }))
  const totalCant = linii.reduce((x, l) => x + Number(l.cantitate), 0)
  const totalVal = linii.reduce((x, l) => x + (l.pret != null ? Number(l.pret) * Number(l.cantitate) : 0), 0)
  let t = ['', 'Total', '', nr(totalCant), '', totalVal ? bani(totalVal) : '']
  let semnaturi = [['Gestionar', gestionar], ['Aprobat', aprobat], ['', '']]

  switch (doc.serie) {
    case 'NIR':
      adauga('Felul intrării', SUBTIPURI[doc.subtip])
      adauga('Furnizor', doc.furnizor)
      adauga('Document însoțitor (factură / aviz)', doc.factura)
      adauga('Primit în', loc(doc.in_loc_id))
      semnaturi = [['Comisia de recepție', comisie], ['Gestionar', gestionar], ['', '']]
      break
    case 'BC':
      adauga('Felul ieșirii', SUBTIPURI[doc.subtip])
      adauga('Din', loc(doc.din_loc_id))
      adauga('Pentru', ctx.angajat)
      adauga('Motiv', doc.motiv)
      semnaturi = [['Aprobat', aprobat], ['Gestionar', gestionar], ['Primit', ctx.angajat || '']]
      break
    case 'PV':
      adauga('Felul ieșirii', SUBTIPURI[doc.subtip])
      adauga('Din', loc(doc.din_loc_id))
      adauga('Motiv', doc.motiv)
      semnaturi = [['Comisia', comisie], ['Gestionar', gestionar], ['Aprobat', aprobat]]
      break
    case 'BT':
      adauga('Predă', loc(doc.din_loc_id))
      adauga('Primește', loc(doc.in_loc_id))
      if (ctx.punct?.eveniment) adauga('Eveniment', `${ctx.punct.eveniment.nume}${ctx.punct.eveniment.data ? `, ${dataRo(ctx.punct.eveniment.data)}` : ''}`)
      adauga('Motiv', doc.motiv)
      c = ['Nr.', 'Denumire', 'U.M.', 'Cantitate', 'Preț de vânzare', 'Valoare']
      semnaturi = [['Am predat (gestionar)', gestionar], ['Am primit', ctx.angajat || ''], ['', '']]
      break
    case 'PP':
      adauga('Predă', loc(doc.din_loc_id))
      adauga('Primește în folosință', ctx.angajat || loc(doc.in_loc_id))
      adauga('Motiv', doc.motiv)
      c = ['Nr.', 'Denumire', 'Cod inventar', 'U.M.', 'Cantitate', '']
      randuri = linii.map((l, i) => ({ v1: String(i + 1), v2: denumire(l), v3: l.articol?.cod_inventar || '', v4: l.articol?.um || '', v5: nr(l.cantitate), v6: '' }))
      t = ['', 'Total', '', '', nr(totalCant), '']
      semnaturi = [['Am predat', gestionar], ['Am primit', ctx.angajat || ''], ['', '']]
      break
    case 'BR':
      adauga('Restituie', ctx.angajat || loc(doc.din_loc_id))
      adauga('Primește', loc(doc.in_loc_id))
      adauga('Motiv', doc.motiv)
      semnaturi = [['Am restituit', ctx.angajat || ''], ['Am primit (gestionar)', gestionar], ['', '']]
      break
    case 'LI': {
      adauga('Locul inventariat', loc(doc.in_loc_id || doc.din_loc_id))
      adauga('Observații', doc.motiv)
      c = ['Nr.', 'Denumire', 'U.M.', doc.subtip === 'initial' ? 'Cantitate' : 'Diferență', '', '']
      randuri = linii.map((l, i) => ({
        v1: String(i + 1), v2: denumire(l), v3: l.articol?.um || '',
        v4: `${doc.subtip === 'initial' ? '' : l.in_loc_id ? '+' : '−'}${nr(l.cantitate)}`, v5: '', v6: '',
      }))
      t = ['', '', '', '', '', '']
      semnaturi = [['Comisia de inventariere', comisie], ['Gestionar', gestionar], ['', '']]
      break
    }
    case 'VS':
      adauga('Comanda', doc.referinta)
      adauga('Încasat', doc.incasat != null ? `${bani(doc.incasat)} lei` : '')
      semnaturi = [['Întocmit', gestionar], ['', ''], ['', '']]
      break
    case 'RM': {
      const punct = ctx.punct
      adauga('Magazin', punct?.nume)
      if (punct?.eveniment) adauga('Eveniment', `${punct.eveniment.nume}${punct.eveniment.data ? `, ${dataRo(punct.eveniment.data)}` : ''}`)
      adauga('Încasări numerar (raport Z)', punct?.incasat_numerar != null ? `${bani(punct.incasat_numerar)} lei` : '')
      adauga('Încasări card (raport Z)', punct?.incasat_card != null ? `${bani(punct.incasat_card)} lei` : '')
      adauga('Motiv pentru ce s-a dat gratuit', doc.motiv)
      adauga('Observații', punct?.observatii)
      const peVar = new Map()
      for (const l of linii) {
        const k = l.varianta_id
        if (!peVar.has(k)) peVar.set(k, { nume: denumire(l), retur: 0, gratuit: 0, vandut: 0, pret: l.pret })
        peVar.get(k)[l.fel] += Number(l.cantitate)
      }
      c = ['Nr.', 'Denumire', 'S-a întors', 'Dat gratuit', 'Vândut', 'Valoare vândută']
      const lista = [...peVar.values()]
      randuri = lista.map((x, i) => ({ v1: String(i + 1), v2: x.nume, v3: nr(x.retur), v4: nr(x.gratuit), v5: nr(x.vandut), v6: bani(x.vandut * Number(x.pret || 0)) }))
      const sum = (k) => lista.reduce((s, x) => s + x[k], 0)
      t = ['', 'Total', nr(sum('retur')), nr(sum('gratuit')), nr(sum('vandut')), bani(lista.reduce((s, x) => s + x.vandut * Number(x.pret || 0), 0))]
      semnaturi = [['Responsabil magazin', ctx.responsabil || ''], ['Am primit retur (gestionar)', gestionar], ['', '']]
      break
    }
    default:
      break
  }

  const note = []
  if (doc.anulat) note.push(`DOCUMENT ANULAT${doc.anulat_motiv ? `: ${doc.anulat_motiv}` : ''}`)
  return {
    institutie: ctx.institutie.nume || '',
    institutie_detalii: [ctx.institutie.cui && `CUI ${ctx.institutie.cui}`, ctx.institutie.adresa].filter(Boolean).join(' · '),
    titlu: TITLU_DOCUMENT[doc.serie] || 'Document de gestiune',
    numar: `${doc.numar}/${doc.an}`,
    data: dataRo(doc.data),
    info,
    linii: randuri,
    note,
    ...Object.fromEntries(c.map((x, i) => [`c${i + 1}`, x])),
    ...Object.fromEntries(t.map((x, i) => [`t${i + 1}`, x])),
    ...Object.fromEntries(semnaturi.flatMap(([rol, nume], i) => [[`s${i + 1}_rol`, rol], [`s${i + 1}_nume`, nume]])),
  }
}

async function genereazaSiDescarca(sablon, continut, numeFisier) {
  let doc
  try {
    doc = new Docxtemplater(new PizZip(sablon), OPTIUNI)
    doc.render(continut)
  } catch {
    throw new Error('Șablonul Word încărcat în Setări › Documente are o greșeală. Încarcă-l din nou corectat sau revino la cel implicit.')
  }
  const blob = doc.getZip().generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
  descarcaBlob(blob, numeFisier)
}
