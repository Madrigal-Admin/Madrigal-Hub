import { useState } from 'react'
import { azi, esteIntarziat } from './ui'

// Reguli comune de filtrare/sortare pentru TOATE listele de taskuri din Hub.
// O singură sursă: așa „Taskurile mele", „Echipa mea", Setări și Privire Generală se comportă identic.

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const plusZile = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d) }

const deschis = (t) => t.status === 'de_facut' || t.status === 'in_lucru'
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// „Active" = deschise + terminate în ultimele 7 zile (vederea implicită). Restul se găsește oricând din „Stare".
export function terminatRecent(t) {
  return t.status === 'terminat' && !!t.terminat_la && new Date(t.terminat_la).getTime() >= Date.now() - 7 * 24 * 3600 * 1000
}

// [cod, etichetă] — ordinea din dropdown-ul „Stare"
export const STARI = [
  ['active', 'Active (deschise + terminate recent)'],
  ['deschise', 'Doar deschise'],
  ['intarziate', 'Întârziate'],
  ['azi', 'Scadente azi'],
  ['sapte', 'Următoarele 7 zile'],
  ['terminat', 'Terminate (toate, oricât de vechi)'],
  ['anulat', 'Anulate'],
  ['toate', 'Toate, fără excepții'],
]
// Stări speciale, afișate doar când sunt folosite (din cifrele rapide sau din grafice)
const STARI_EXTRA = {
  noi: 'Noi (necitite)',
  fara_resp: 'Fără responsabil',
  de_facut_curent: 'De făcut (fără întârziate)',
  in_lucru_curent: 'În lucru (fără întârziate)',
  de_facut: 'De făcut',
  in_lucru: 'În lucru',
}
export const etichetaStare = (cod) => STARI.find((s) => s[0] === cod)?.[1] || STARI_EXTRA[cod] || cod
export const esteStareExtra = (cod) => !STARI.some((s) => s[0] === cod)

export function potrivesteStare(t, cod, ctx) {
  switch (cod) {
    case 'active': return deschis(t) || terminatRecent(t)
    case 'toate': return true
    case 'deschise': return deschis(t)
    case 'intarziate': return esteIntarziat(t)
    case 'azi': return deschis(t) && t.termen === azi()
    case 'sapte': return deschis(t) && !!t.termen && t.termen > azi() && t.termen <= plusZile(7)
    case 'terminat': return t.status === 'terminat'
    case 'anulat': return t.status === 'anulat'
    case 'noi': return !!ctx?.necitite?.[t.id]
    case 'fara_resp': return deschis(t) && !t.responsabil_id && t.tip !== 'solicitare'
    case 'de_facut_curent': return t.status === 'de_facut' && !esteIntarziat(t)
    case 'in_lucru_curent': return t.status === 'in_lucru' && !esteIntarziat(t)
    default: return t.status === cod
  }
}

export const TIPURI = [
  ['eveniment', 'Task de eveniment'],
  ['operational', 'Task operațional'],
  ['solicitare', 'Solicitare Media'],
]
export const etichetaTip = (cod) => TIPURI.find((x) => x[0] === cod)?.[1] || cod || '—'
export const FARA_TAG = '__fara_tag'

// Câmpuri după care se poate sorta din dropdown (cheile sunt aceleași ca în TabelTaskuri)
export const CAMPURI_SORTARE = [
  ['deadline', 'Deadline'],
  ['creat', 'Creat la'],
  ['titlu', 'Titlu'],
  ['prioritate', 'Prioritate'],
  ['status', 'Status'],
  ['tip', 'Tip task'],
  ['tag', 'Tag'],
]

// Starea filtrelor unei liste. `stareImplicita` = ce se vede la deschiderea paginii (și după „Șterge filtrele").
export function useFiltre({ stareImplicita = 'active' } = {}) {
  const [stare, setStare] = useState(stareImplicita)
  const [tipuri, setTipuri] = useState([])
  const [taguri, setTaguri] = useState([])
  const [text, setText] = useState('')
  const [sortare, setSortare] = useState(null) // null = implicit: deschise întâi, după deadline; apoi cele închise
  function reset() { setStare(stareImplicita); setTipuri([]); setTaguri([]); setText('') }
  return { stare, setStare, tipuri, setTipuri, taguri, setTaguri, text, setText, sortare, setSortare, stareImplicita, reset }
}

// Taskurile care trec de tip + tag + căutare (fără stare) — baza pentru cifrele din dropdown-ul „Stare".
export function dupaTipTagText(taskuri, f, ctx) {
  const q = norm(f.text.trim())
  return taskuri.filter((t) => {
    if (f.tipuri.length && !f.tipuri.includes(t.tip)) return false
    if (f.taguri.length && !f.taguri.includes(t.tag || FARA_TAG)) return false
    if (q && !norm(t.titlu).includes(q) && !norm(ctx?.evMap?.[t.eveniment_id]?.nume).includes(q)) return false
    return true
  })
}

export function aplicaFiltre(taskuri, f, ctx) {
  return dupaTipTagText(taskuri, f, ctx).filter((t) => potrivesteStare(t, f.stare, ctx))
}

// Câte taskuri sunt ascunse doar pentru că vederea e „Active" (terminate vechi + anulate)
export const nrAscunse = (taskuri, f, ctx) => (f.stare === 'active' ? dupaTipTagText(taskuri, f, ctx).filter((t) => !potrivesteStare(t, 'active', ctx)).length : 0)

export const esteFiltrat = (f) => f.stare !== f.stareImplicita || f.tipuri.length > 0 || f.taguri.length > 0 || f.text.trim() !== ''

// Rânduri pentru foaia „Filtre" din exportul Excel
export function filtreExport(f, ctx, extra = []) {
  const s = f.sortare ? `${CAMPURI_SORTARE.find((c) => c[0] === f.sortare.cheie)?.[1]} ${f.sortare.dir === 1 ? '↑' : '↓'}` : 'Implicit'
  return [
    ['Stare', etichetaStare(f.stare)],
    ['Tip task', f.tipuri.length ? f.tipuri.map(etichetaTip).join(', ') : 'Toate'],
    ['Tag', f.taguri.length ? f.taguri.map((x) => (x === FARA_TAG ? 'Fără tag' : x)).join(', ') : 'Toate'],
    ['Căutare text', f.text.trim() || '—'],
    ['Sortare', s],
    ...extra,
  ]
}
