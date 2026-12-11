import { useState } from 'react'
import SidebarNav from '@shared/SidebarNav'
import AdminAngajati from './AdminAngajati'
import AdminAccesTooluri from './AdminAccesTooluri'
import AdminDepartamenteFunctii from './AdminDepartamenteFunctii'
import AdminZileLibere from './AdminZileLibere'
import AdminGhidEchipa from './AdminGhidEchipa'
import AdminGhidDespre from './AdminGhidDespre'
import AdminGhidAcordeon from './AdminGhidAcordeon'
import AdminJurnal from './AdminJurnal'

// Meniul din stânga: o intrare simplă sau un grup care se deschide/închide.
const MENU = [
  { key: 'acces', label: 'Acces Tool-uri', bold: true },
  { key: 'jurnal', label: 'Jurnal activitate', bold: true },
  {
    grup: 'resurse-umane',
    label: 'Resurse Umane',
    items: [
      { key: 'angajati', label: 'Angajați' },
      { key: 'departamente', label: 'Departamente & Funcții' },
      { key: 'zile-libere', label: 'Zile libere legale' },
    ],
  },
  {
    grup: 'ghid',
    label: 'Editează Ghidul Angajatului',
    items: [
      { key: 'ghid-despre', label: 'Despre Madrigal' },
      { key: 'ghid-echipa', label: 'Echipa' },
      { key: 'ghid-info-utile', label: 'Informații utile' },
      { key: 'ghid-info-ru', label: 'Resurse Umane' },
    ],
  },
]

export default function AdminLayout() {
  const [active, setActive] = useState('acces')
  // Meniul de pagini apare în meniul lateral antracit, sub „Administrare Hub" (același mecanism ca la celelalte tool-uri).
  const grupuri = [
    { items: [{ key: 'acces', label: 'Acces Tool-uri' }, { key: 'jurnal', label: 'Jurnal activitate' }] },
    ...MENU.filter((m) => m.grup).map((m) => ({ titlu: m.label, items: m.items.map((i) => ({ key: i.key, label: i.label })) })),
  ]

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        <SidebarNav ariaLabel="Administrare Hub" grupuri={grupuri} activ={active} onSelect={setActive} />

        <main className="flex-1 p-6 md:p-8 min-w-0">
          {active === 'angajati' && <AdminAngajati />}
          {active === 'acces' && <AdminAccesTooluri />}
          {active === 'jurnal' && <AdminJurnal />}
          {active === 'departamente' && <AdminDepartamenteFunctii />}
          {active === 'zile-libere' && <AdminZileLibere />}
          {active === 'ghid-despre' && <AdminGhidDespre />}
          {active === 'ghid-echipa' && <AdminGhidEchipa />}
          {active === 'ghid-info-utile' && (
            <AdminGhidAcordeon
              tabel="ghid_intrebari"
              titluSectiune="Ghidul angajatului — Informații utile"
              descriere='Intrări grupate pe subiect, cu titlu, text formatat și, opțional, un link SAU un fișier de descărcat (ex: linkuri către grupuri WhatsApp, documente utile).'
            />
          )}
          {active === 'ghid-info-ru' && (
            <AdminGhidAcordeon
              tabel="ghid_info_resurse_umane"
              titluSectiune="Ghidul angajatului — Ghid Resurse Umane"
              descriere="Aceeași structură ca la Informații utile: subiect, titlu, text formatat și, opțional, un link SAU un fișier de descărcat."
            />
          )}
        </main>
      </div>

    </div>
  )
}
