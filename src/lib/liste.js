// Liste oficiale folosite în formulare (județe, localități, instituții, valori fixe) și utilitare de căutare.
import { supabase } from './supabase.js'

// Compară fără diacritice și fără litere mari: „bucuresti” găsește „București”.
export const norm = (text) =>
  (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const colator = new Intl.Collator('ro')

const TIP_PARINTE = { comună: 'com.', oraș: 'oraș', municipiu: 'mun.' }

// „Bărăbanț” ține de „mun. Alba Iulia”; un oraș sau o comună reședință nu are nevoie de explicație.
export function detaliuLocalitate(l) {
  if (!l.nume_parinte || norm(l.nume_parinte) === norm(l.nume)) return ''
  return `${TIP_PARINTE[l.tip_parinte] || ''} ${l.nume_parinte}`.trim()
}

export async function incarcaJudete() {
  const { data, error } = await supabase.from('judete').select('id, nume').order('nume')
  if (error) throw error
  return (data || []).sort((a, b) => colator.compare(a.nume, b.nume))
}

export async function incarcaLocalitati(judetId) {
  const { data, error } = await supabase
    .from('localitati')
    .select('siruta, nume, nume_parinte, tip_parinte')
    .eq('judet_id', judetId)
    .eq('activ', true)
  if (error) throw error
  return (data || []).sort((a, b) => colator.compare(a.nume, b.nume))
}

// Instituțiile județului (maximum 1000 de rânduri per cerere; cel mai mare județ are aproximativ 750).
export async function incarcaInstitutii(judetId) {
  const { data, error } = await supabase
    .from('institutii')
    .select('id, denumire, denumire_scurta, statut, denumire_pj, siruta, localitate_text, validata, localitati(nume)')
    .eq('judet_id', judetId)
    .eq('activa', true)
  if (error) throw error
  return data || []
}

// Valorile fixe (funcții, studii, surse, tipuri de instituție), grupate pe listă.
export async function incarcaListe() {
  const { data, error } = await supabase.from('liste_valori').select('lista, valoare, ordine').eq('activ', true).order('ordine')
  if (error) throw error
  const liste = {}
  for (const r of data || []) (liste[r.lista] ||= []).push(r.valoare)
  return liste
}
