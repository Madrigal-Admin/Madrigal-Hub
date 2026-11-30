import SidebarNav from '@shared/SidebarNav'

const SECTIONS = [
  { key: 'dashboard', label: 'Dashboard', icon: 'chart', roles: ['full'] },
  { key: 'evenimente', label: 'Evenimente', icon: 'calendar', roles: ['full'] },
  { key: 'persoane', label: 'Persoane', icon: 'users', roles: ['full'] },
  { key: 'checkin', label: 'Check-in', icon: 'check', roles: ['full', 'checkin'] },
  { key: 'aprobari', label: 'Aprobări', icon: 'inbox', roles: ['full'], badge: true },
  { key: 'setari', label: 'Setări', icon: 'settings', roles: ['full'] },
  { key: 'solicita', label: 'Solicită invitații', icon: 'mail', roles: ['checkin'] },
]

export default function Sidebar({ view, onSelect, role, badgeAprobari = 0 }) {
  const items = SECTIONS.filter((s) => s.roles.includes(role)).map((s) => ({ ...s, badge: s.badge ? badgeAprobari : 0 }))
  return <SidebarNav ariaLabel="Navigare Invitații" grupuri={[{ items }]} activ={view} onSelect={onSelect} />
}
