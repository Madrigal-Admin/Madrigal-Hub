import SidebarNav from '@shared/SidebarNav'
import { esteStaff, veziTot } from '../lib/roluri'

export const SECTIUNI = [
  { grup: 'Registre', key: 'intrari', label: 'Intrări', vizibil: () => true },
  { grup: 'Registre', key: 'iesiri', label: 'Ieșiri', vizibil: () => true },
  { grup: 'Registre', key: 'circuit', label: 'Circuit de semnare', vizibil: () => true },
  { grup: 'Administrare', key: 'contacte', label: 'Contacte', vizibil: (r) => veziTot(r) },
  { grup: 'Administrare', key: 'setari', label: 'Setări', vizibil: (r) => esteStaff(r) },
]

export function sectiuniPermise(rol) {
  return SECTIUNI.filter((s) => s.vizibil(rol))
}

const ICONITE = { intrari: 'file', iesiri: 'file', circuit: 'check', contacte: 'users', setari: 'settings' }

export default function Sidebar({ view, onSelect, role }) {
  const sectiuni = sectiuniPermise(role)
  const grupuri = [...new Set(sectiuni.map((s) => s.grup))].map((g) => ({
    titlu: g,
    items: sectiuni.filter((s) => s.grup === g).map((s) => ({ key: s.key, label: s.label, icon: ICONITE[s.key] })),
  }))
  return <SidebarNav ariaLabel="Navigare Secretariat" grupuri={grupuri} activ={view} onSelect={onSelect} />
}
