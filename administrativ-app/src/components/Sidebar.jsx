import SidebarNav from '@shared/SidebarNav'

// Meniul Administrativului. Angajații văd doar cererile și defecțiunile; adminii văd tot.
export default function Sidebar({ view, onSelect, role, cereriInAsteptare = 0, defectiuniNoi = 0 }) {
  const grupuri =
    role === 'full'
      ? [
          {
            items: [
              { key: 'cereri', label: 'Cererile mele', icon: 'file' },
              { key: 'cereri-admin', label: 'Cereri de aprobat', icon: 'check', badge: cereriInAsteptare },
            ],
          },
          {
            titlu: 'Gestiune',
            items: [
              { key: 'gestiune', label: 'Gestiune', icon: 'package' },
              { key: 'puncte', label: 'Puncte de vânzare', icon: 'chart' },
            ],
          },
          {
            titlu: 'Registru',
            items: [
              { key: 'registru', label: 'Registru', icon: 'wrench', badge: defectiuniNoi },
              { key: 'dotari', label: 'Dotări angajați', icon: 'users' },
              { key: 'setari', label: 'Setări', icon: 'settings' },
            ],
          },
        ]
      : [
          {
            items: [
              { key: 'cereri', label: 'Cererile mele', icon: 'file' },
              { key: 'defectiuni', label: 'Defecțiuni', icon: 'wrench' },
            ],
          },
        ]
  return <SidebarNav ariaLabel="Navigare Administrativ" grupuri={grupuri} activ={view} onSelect={onSelect} />
}
