import SidebarNav from '@shared/SidebarNav'

// Meniul se adaptează pe rol. Grupurile apar doar dacă are cel puțin o secțiune permisă.
export const SECTIUNI = [
  { grup: 'Rapoarte de activitate', key: 'mele', label: 'Rapoartele mele', roles: ['angajat', 'admin_activitate', 'admin_general'] },
  { grup: 'Rapoarte de activitate', key: 'verificare', label: 'De verificat', roles: ['admin_activitate', 'admin_general'] },
  { grup: 'Rapoarte de activitate', key: 'nedepuse', label: 'Cine nu a depus', roles: ['admin_activitate', 'admin_general'] },
  { grup: 'Rapoarte de activitate', key: 'persoane', label: 'Persoane și contracte', roles: ['admin_activitate', 'admin_general'] },
  { grup: 'Rapoarte post-eveniment', key: 'postev', label: 'Rapoartele mele', roles: ['angajat', 'admin_postev', 'admin_general'] },
  { grup: 'Rapoarte post-eveniment', key: 'postev-admin', label: 'De verificat', roles: ['admin_postev', 'admin_general'] },
  { grup: 'Rapoarte post-eveniment', key: 'dashboard', label: 'Dashboard', roles: ['admin_postev', 'vizualizare', 'admin_general'] },
  { grup: 'Administrare', key: 'structura', label: 'Structura rapoartelor', roles: ['admin_general'] },
]

export function sectiuniPermise(rol) {
  return SECTIUNI.filter((s) => s.roles.includes(rol))
}

const ICONITE = {'mele': 'file', 'verificare': 'check', 'nedepuse': 'users', 'persoane': 'user', 'postev': 'file', 'postev-admin': 'check', 'dashboard': 'chart', 'structura': 'settings'}

export default function Sidebar({ view, onSelect, role }) {
  const sectiuni = sectiuniPermise(role)
  const grupuri = [...new Set(sectiuni.map((s) => s.grup))].map((g) => ({
    titlu: g,
    items: sectiuni.filter((s) => s.grup === g).map((s) => ({ key: s.key, label: s.label, icon: ICONITE[s.key] })),
  }))
  return <SidebarNav ariaLabel="Navigare Rapoarte" grupuri={grupuri} activ={view} onSelect={onSelect} />
}
