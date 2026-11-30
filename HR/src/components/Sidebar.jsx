import SidebarNav from '@shared/SidebarNav'

export default function Sidebar({ view, onSelect }) {
  const isOnEmployeeSide = view === 'employee' || view === 'leave' || view === 'certificate'
  return (
    <SidebarNav
      ariaLabel="Navigare HR"
      activ={isOnEmployeeSide ? 'employee' : view}
      onSelect={onSelect}
      grupuri={[{ items: [
        { key: 'employee', label: 'Panoul meu', icon: 'user' },
        { key: 'admin', label: 'Panou Admin', icon: 'shield' },
      ] }]}
    />
  )
}
