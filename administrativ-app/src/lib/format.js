// Formatări și denumiri folosite în tot tool-ul Administrativ.
import { formatDataRo } from '@shared/DataInput'

// Categoriile sunt fixe (codul intern al Mărfurilor a rămas „merch"); grupele din fiecare se fac din Setări.
export const CATEGORII = [
  ['merch', 'Mărfuri'],
  ['consumabile', 'Consumabile'],
  ['obiecte', 'Obiecte de inventar'],
]
export const NUME_CATEGORIE = Object.fromEntries(CATEGORII)
export const CULOARE_CATEGORIE = { merch: 'bronz', consumabile: 'albastru', obiecte: 'mov' }

// Felurile de document, așa cum apar în interfață
export const TIPURI_DOCUMENT = {
  intrare: 'Intrare',
  iesire: 'Ieșire',
  transfer: 'Către magazin / mutare',
  folosinta: 'Dat în folosință',
  retur: 'Retur',
  inventar: 'Inventar',
  vanzare: 'Vânzare site',
  inchidere: 'Închidere magazin',
}
export const SUBTIPURI = {
  achizitie: 'achiziție', donatie: 'donație', productie: 'producție proprie', initial: 'inventar inițial', gasit: 'plus la inventar',
  consum: 'consum', protocol: 'protocol', casare: 'casare', pierdere: 'pierdere',
}
export const TITLU_DOCUMENT = {
  NIR: 'Notă de recepție și constatare de diferențe',
  BC: 'Bon de consum',
  PV: 'Proces-verbal de scoatere din gestiune',
  BT: 'Bon de predare-transfer',
  PP: 'Proces-verbal de predare-primire',
  BR: 'Bon de restituire',
  LI: 'Listă de inventariere',
  VS: 'Situația vânzărilor pe site',
  RM: 'Raportul magazinului',
}

export const nr = (n, zecimale = 0) =>
  Number(n || 0).toLocaleString('ro-RO', { minimumFractionDigits: zecimale, maximumFractionDigits: Math.max(zecimale, 2) })
export const lei = (n) => `${Number(n || 0).toLocaleString('ro-RO', { maximumFractionDigits: 0 })} lei`
export const lei2 = (n) => `${Number(n || 0).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lei`
export const data = (iso) => (iso ? formatDataRo(String(iso).slice(0, 10)) : '—')
export const procent = (a, b) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')

export const numeVarianta = (articol, varianta) =>
  `${articol?.denumire || '—'}${varianta?.nume ? ` · ${varianta.nume}` : ''}`

export const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Mesajul de eroare din Supabase, curățat pentru utilizator
export const mesajEroare = (error, rezerva = 'Nu am putut salva. Încearcă din nou.') => {
  const m = error?.message || ''
  if (!m) return rezerva
  if (/row-level security|permission denied/i.test(m)) return 'Nu ai drepturi pentru această acțiune.'
  if (/duplicate key/i.test(m)) return 'Există deja un element cu același nume.'
  if (/violates foreign key/i.test(m)) return 'Elementul e folosit în altă parte și nu poate fi șters.'
  return m
}
