import { isoLocal } from '@shared/dataLocala'
// Istoricul recuperărilor unui angajat: soldul de început, fiecare adăugare, fiecare zi folosită din
// concedii aprobate, cu soldul rămas după fiecare mișcare. Se calculează din aceleași date ca soldul curent
// (calculateBalance), deci ultimul sold = soldul afișat în listă.

const rotunjeste = (n) => Math.round((Number(n) || 0) * 10) / 10

export function fmtZile(n) {
  const v = rotunjeste(n)
  return `${String(Math.abs(v)).replace('.', ',')} ${Math.abs(v) === 1 ? 'zi' : 'zile'}`
}

export const fmtSemn = (n) => (n < 0 ? '−' : '+') + String(Math.abs(rotunjeste(n))).replace('.', ',')

function ziua(created_at) {
  if (!created_at) return ''
  return isoLocal(new Date(created_at))
}

/**
 * @param {number} soldInitial - hr_profil_angajat.sold_recuperari
 * @param {array} adaugari - rândurile angajatului din overtime_recoveries
 * @param {array} concedii - cererile aprobate ale angajatului (cu deduction.recoveries)
 * @returns {{ randuri: array, sold: number, adaugat: number, folosit: number, nrConcedii: number }}
 *   randuri: cele mai noi primele; fiecare are { tip: 'add'|'use'|'ini', data (iso), zile (+/-), sold (după mișcare), ... }
 */
export function construiesteIstoric(soldInitial, adaugari, concedii) {
  const mis = []
  const ini = rotunjeste(soldInitial)
  if (ini !== 0) mis.push({ cheie: 'ini', tip: 'ini', data: '', zile: ini, ord: 0, creat: '' })
  for (const r of adaugari || []) {
    mis.push({ cheie: `a-${r.id}`, tip: 'add', id: r.id, data: ziua(r.created_at), zile: Number(r.days) || 0, nota: r.note || '', eveniment_id: r.eveniment_id || null, ord: 1, creat: r.created_at || '' })
  }
  let nrConcedii = 0
  for (const c of concedii || []) {
    const rec = Number((c.deduction && c.deduction.recoveries) || 0)
    if (!rec) continue
    nrConcedii += 1
    mis.push({ cheie: `u-${c.id}`, tip: 'use', id: c.id, data: String(c.start_date || '').slice(0, 10), zile: -rec, cerere: c, ord: 2, creat: c.start_date || '' })
  }
  // Ordine cronologică (pentru soldul „după"); în aceeași zi: soldul inițial, apoi adăugările, apoi folosirile.
  mis.sort((a, b) => (a.data || '').localeCompare(b.data || '') || a.ord - b.ord || a.creat.localeCompare(b.creat))
  let sold = 0
  for (const m of mis) {
    sold += m.zile
    m.sold = rotunjeste(sold)
  }
  const adaugat = rotunjeste(mis.filter((m) => m.zile > 0).reduce((s, m) => s + m.zile, 0))
  const folosit = rotunjeste(-mis.filter((m) => m.zile < 0).reduce((s, m) => s + m.zile, 0)) // inclusiv eventuale corecturi negative
  return { randuri: mis.reverse(), sold: rotunjeste(sold), adaugat, folosit, nrConcedii }
}
