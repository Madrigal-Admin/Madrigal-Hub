import SidebarNav from '@shared/SidebarNav'

const SECTIONS = [
  { key: 'cereri', label: 'Cererile mele', icon: 'file', roles: ['angajat', 'full'] },
  { key: 'catalog', label: 'Catalog stocuri', icon: 'package', roles: ['full'] },
  { key: 'cereri-admin', label: 'Cereri de aprobat', icon: 'check', roles: ['full'] },
  { key: 'mentenanta', label: 'Registru mentenanță', icon: 'wrench', roles: ['full'] },
]

export default function Sidebar({ view, onSelect, role }) {
  const items = SECTIONS.filter((s) => s.roles.includes(role))
  return <SidebarNav ariaLabel="Navigare Administrativ" grupuri={[{ items }]} activ={view} onSelect={onSelect} />
}
