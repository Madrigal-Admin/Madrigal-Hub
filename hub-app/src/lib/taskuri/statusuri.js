import { supabase } from '../../supabaseClient'

// Statusurile taskurilor (migrarea 33): fiecare tip de task are lista lui. Fiecare status „se comportă ca” unul
// din cele 4 de bază (coloana `status` a taskului): de asta depind întârzierile, filtrele „Deschise” și rapoartele.

// Cele 10 culori din care se alege culoarea unui status: fond, text, punct. Aceleași în liste, fereastră și meniuri.
export const PALETA_STATUS = {
  gri: { nume: 'Gri', fond: '#F0F0F2', text: '#44464B', punct: '#A0A3AA' },
  galben: { nume: 'Galben', fond: '#FFF1D6', text: '#8A5A0B', punct: '#F0A53A' },
  verde: { nume: 'Verde', fond: '#E4F5EC', text: '#217A4B', punct: '#1F8A5B' },
  rosu: { nume: 'Roșu', fond: '#FDE9E7', text: '#C4352B', punct: '#C4352B' },
  albastru: { nume: 'Albastru', fond: '#E3ECFB', text: '#2F5AA8', punct: '#3B6FD0' },
  mov: { nume: 'Mov', fond: '#EDE7F8', text: '#5B3E99', punct: '#7B5CC4' },
  turcoaz: { nume: 'Turcoaz', fond: '#DDF1EF', text: '#1D6B63', punct: '#2A9A8E' },
  roz: { nume: 'Roz', fond: '#FBE6EE', text: '#A0345E', punct: '#C2477A' },
  portocaliu: { nume: 'Portocaliu', fond: '#FDE9D8', text: '#9A4A12', punct: '#D9752B' },
  ardezie: { nume: 'Ardezie', fond: '#E8EAEE', text: '#3A3D44', punct: '#5A5E66' },
}
export const culoareStatus = (s) => PALETA_STATUS[s?.culoare] || PALETA_STATUS.gri

// Cum se comportă un status (cele 4 de bază), cu explicația din Setări.
export const COMPORTAMENTE = [
  { cod: 'de_facut', nume: 'De făcut', descriere: 'Taskul nu e început. Apare la „Deschise” și poate întârzia.' },
  { cod: 'in_lucru', nume: 'În lucru', descriere: 'Taskul e în lucru. Apare la „Deschise” și poate întârzia.' },
  { cod: 'terminat', nume: 'Terminat', descriere: 'Taskul e gata. Se numără ca terminat, cu data terminării.' },
  { cod: 'anulat', nume: 'Anulat', descriere: 'Taskul nu se mai face. Iese din calcule și rămâne doar în istoric.' },
]

// Lista de rezervă (dacă migrarea 33 nu e rulată încă): cele 4 statusuri de bază, fără id.
const CULORI_BAZA = { de_facut: 'gri', in_lucru: 'galben', terminat: 'verde', anulat: 'rosu' }
export const STATUSURI_BAZA = COMPORTAMENTE.map((c, i) => ({
  id: null, categorie_id: null, nume: c.nume, culoare: CULORI_BAZA[c.cod], comportament: c.cod, baza: true, initial: c.cod === 'de_facut', activ: true, ordine: i + 1,
}))

// Schimbă statusul unui task la statusul ales din listă. Fără id (înainte de migrare) se folosește calea veche.
export function schimbaStatusTask(taskId, status) {
  return status?.id
    ? supabase.rpc('tsk_alege_status', { p_task: taskId, p_status_id: status.id })
    : supabase.rpc('tsk_schimba_status', { p_task: taskId, p_status: status.comportament })
}

// Pentru ctx: listele pe tip de task și statusul curent al unui task.
export function construiesteStatusuri(randuri, categorieTask) {
  const peCategorie = {}
  const dupaId = {}
  for (const s of randuri || []) {
    ;(peCategorie[s.categorie_id] ||= []).push(s)
    dupaId[s.id] = s
  }
  for (const l of Object.values(peCategorie)) l.sort((a, b) => a.ordine - b.ordine || (a.created_at || '').localeCompare(b.created_at || ''))
  const listaCategorie = (categorieId) => peCategorie[categorieId] || STATUSURI_BAZA
  const statusTask = (t) =>
    dupaId[t.status_id] ||
    listaCategorie(categorieTask(t)).find((s) => s.baza && s.comportament === t.status) ||
    STATUSURI_BAZA.find((s) => s.comportament === t.status) ||
    STATUSURI_BAZA[0]
  // statusurile din care se poate alege pentru un task (cele active, plus cel curent dacă între timp a fost dezactivat)
  const optiuniStatus = (t) => {
    const curent = statusTask(t)
    return listaCategorie(categorieTask(t)).filter((s) => s.activ || s === curent)
  }
  return { listaStatusuri: listaCategorie, statusTask, optiuniStatus }
}
