import SidebarNav from '@shared/SidebarNav'

export const SECTIUNI = [
  { grup: 'Documente', key: 'referate', label: 'Referate de necesitate', roles: ['angajat', 'admin_financiar', 'admin_general'] },
  { grup: 'Documente', key: 'deconturi', label: 'Deconturi de cheltuieli', roles: ['angajat', 'admin_financiar', 'admin_general'] },
  { grup: 'Administrare', key: 'liste', label: 'Liste prestabilite (prețuri)', roles: ['admin_financiar', 'admin_general'] },
  { grup: 'Administrare', key: 'setari', label: 'Setări', roles: ['admin_financiar', 'admin_general'] },
  { grup: 'Administrare', key: 'sabloane', label: 'Șabloane Word', roles: ['admin_financiar', 'admin_general'] },
]

export function sectiuniPermise(rol) {
  return SECTIUNI.filter((s) => s.roles.includes(rol))
}

const ICONITE = { referate: 'file', deconturi: 'receipt', liste: 'list', setari: 'settings', sabloane: 'file' }

export default function Sidebar({ view, onSelect, role }) {
  const sectiuni = sectiuniPermise(role)
  const grupuri = [...new Set(sectiuni.map((s) => s.grup))].map((g) => ({
    titlu: g,
    items: sectiuni.filter((s) => s.grup === g).map((s) => ({ key: s.key, label: s.label, icon: ICONITE[s.key] })),
  }))
  return <SidebarNav ariaLabel="Navigare Financiar" grupuri={grupuri} activ={view} onSelect={onSelect} />
}
