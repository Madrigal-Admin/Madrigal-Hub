// Corurile dirijorului: stări, încărcare și utilitare pentru coriști.
import { supabase } from './supabase.js'

export const STATUS_COR = {
  ciorna: { eticheta: 'Ciornă', clasa: 'st-gri', text: 'Doar tu o vezi. Când e gata, trimite-o la confirmare.' },
  in_asteptare: { eticheta: 'În așteptare', clasa: 'st-galben', text: 'Reprezentantul zonal verifică dirijorul, corul și coriștii.' },
  clarificari: { eticheta: 'Clarificări cerute', clasa: 'st-portocaliu', text: 'Reprezentantul a cerut clarificări. Corectează și retrimite.' },
  confirmat: { eticheta: 'Confirmat', clasa: 'st-verde', text: 'Corul este confirmat de reprezentantul zonal.' },
}

export const EVENIMENT_COR = {
  creat: 'Ciornă creată',
  trimis: 'Trimis la confirmare',
  retrimis: 'Retrimis după clarificări',
  retras: 'Cerere retrasă',
  clarificari: 'Clarificări cerute',
  confirmat: 'Confirmat',
  mesaj: 'Mesaj',
  coristi_propusi: 'Coriști noi propuși',
  coristi_confirmati: 'Coriști noi confirmați',
  coristi_corectare: 'Corecturi cerute pentru coriștii noi',
  corist_retras: 'Corist propus retras',
  corist_scos: 'Corist scos din cor',
  dirijor_adaugat: 'Dirijor secundar adăugat',
  dirijor_scos: 'Dirijor secundar scos',
}

// Starea unui corist, afișată lângă nume (doar la corurile confirmate).
export const STARE_CORIST = {
  propus: { eticheta: 'Așteaptă confirmarea', clasa: 'st-galben' },
  corectare: { eticheta: 'Corectură cerută', clasa: 'st-portocaliu' },
  confirmat: { eticheta: 'Confirmat', clasa: 'st-verde' },
}
export const stareCorist = (k) => (k.stare === 'propus' && k.mesaj_corectare ? 'corectare' : k.stare)

// Dirijorii corului (principal și secundari), cu nume și e-mail.
export async function incarcaDirijori(corId) {
  const { data, error } = await supabase.rpc('dirijorii_corului', { p_cor: corId })
  if (error) throw error
  return data || []
}

// Câmpurile unui corist, cum le așteaptă funcțiile din baza de date.
export const coristPentruSalvare = (c) => ({
  id: c.id || null,
  nume: c.nume.trim(),
  prenume: c.prenume.trim(),
  data_nasterii: c.data_nasterii || null,
  email_contact: c.email_contact.trim(),
  nume_parinte: c.nume_parinte.trim(),
  clasa: c.clasa.trim(),
})

export const editabil = (status) => status === 'ciorna' || status === 'clarificari'

// Sub 16 ani azi (data în format AAAA-LL-ZZ). Aceeași regulă ca în baza de date.
export function sub16(data) {
  if (!data) return false
  const n = new Date(`${data}T00:00:00`)
  if (Number.isNaN(n.getTime())) return false
  const prag = new Date()
  prag.setHours(0, 0, 0, 0)
  prag.setFullYear(prag.getFullYear() - 16)
  return n > prag
}

export const formatData = (d) => (d ? new Date(d).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
export const formatDataOra = (d) =>
  d ? new Date(d).toLocaleString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''

export async function incarcaCoruriMele() {
  const { data, error } = await supabase
    .from('coruri')
    .select('id, denumire, tip_formatie, status, trimis_la, actualizat_la, judete(nume), localitati(nume), localitate_text, coristi(count)')
    .neq('coristi.stare', 'scos') // coriștii scoși nu se mai numără
    .order('actualizat_la', { ascending: false })
  if (error) throw error
  return data || []
}

export async function incarcaCor(id) {
  const { data, error } = await supabase
    .from('coruri')
    .select('*, judete(nume), localitati(nume), institutii(denumire, validata), coristi(*), istoric_cor(id, tip, text, creat_la)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (data) {
    data.coristi = (data.coristi || []).filter((c) => c.stare !== 'scos').sort((a, b) => (a.adaugat_la < b.adaugat_la ? -1 : 1))
    data.istoric_cor = (data.istoric_cor || []).sort((a, b) => a.id - b.id)
  }
  return data
}

// „Corul „Armonia””, „Ansamblul coral „Lyra””; pentru „Altă formație” doar numele între ghilimele.
const ARTICULAT = { Cor: 'Corul', 'Ansamblu coral': 'Ansamblul coral', 'Grup vocal': 'Grupul vocal' }
export const numeCor = (tip, denumire) => (denumire ? `${ARTICULAT[tip] ? ARTICULAT[tip] + ' ' : ''}„${denumire}”` : '')

// Vârsta în ani împliniți azi.
export function varsta(data) {
  if (!data) return null
  const n = new Date(`${data}T00:00:00`)
  const azi = new Date()
  let ani = azi.getFullYear() - n.getFullYear()
  if (azi.getMonth() < n.getMonth() || (azi.getMonth() === n.getMonth() && azi.getDate() < n.getDate())) ani -= 1
  return ani
}
