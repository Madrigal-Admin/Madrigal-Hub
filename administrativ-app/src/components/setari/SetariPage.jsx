import { useState } from 'react'
import Taburi from '@shared/Taburi'
import { CATEGORII } from '../../lib/format'
import { PageHeader } from '../ui'
import ListaSimpla from './ListaSimpla'
import SetariTipuri from './SetariTipuri'
import SetariDocumente from './SetariDocumente'
import SetariSabloane from './SetariSabloane'

const TIP_LOC = [['depozit', 'Depozit / magazie'], ['spatiu', 'Spațiu (sală, birou)']]

export default function SetariPage() {
  const [tab, setTab] = useState('gestiune')
  return (
    <div>
      <PageHeader titlu="Setări" descriere="Listele și regulile Administrativului. Ce schimbi aici se vede imediat în Gestiune, Registru și Dotări." />
      <Taburi eticheta="Setări" className="mb-5" activ={tab} onAlege={setTab}
        taburi={[['gestiune', 'Gestiune'], ['documente', 'Documente'], ['tipuri', 'Tipuri registru'], ['liste', 'Liste registru'], ['sabloane', 'Șabloane dotări']]} />

      {tab === 'gestiune' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ListaSimpla
            titlu="Locuri de stoc"
            descriere="Depozitele și spațiile în care stau produsele. Magazinele se creează din Puncte de vânzare, iar „În folosință” la fiecare angajat se face singur."
            tabel="adm_locuri"
            ordine="ordine"
            campuri={[{ cheie: 'nume', eticheta: 'Nume' }, { cheie: 'tip', eticheta: 'Fel', tip: 'alegere', optiuni: TIP_LOC }]}
            ascunde={(r) => !['depozit', 'spatiu'].includes(r.tip)}
            blocat={(r) => r.principal}
          />
          {CATEGORII.map(([c, n]) => (
            <ListaSimpla key={c} titlu={`Grupe: ${n}`} descriere="Opțional, pentru ordonare (ex. Textile, Papetărie, Decoruri)." tabel="adm_grupe" fix={{ categorie: c }} campuri={[{ cheie: 'nume', eticheta: 'Nume' }]} />
          ))}
        </div>
      )}
      {tab === 'documente' && <SetariDocumente />}
      {tab === 'tipuri' && <SetariTipuri />}
      {tab === 'liste' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ListaSimpla titlu="Categorii" descriere="Grupează tipurile (ex. Vehicule, IT)." tabel="adm_reg_categorii" ordine="ordine" campuri={[{ cheie: 'nume', eticheta: 'Nume' }]} />
          <ListaSimpla titlu="Cine răspunde" descriere="Ex. Madrigal, Proprietarul clădirii." tabel="adm_reg_responsabili" ordine="ordine" campuri={[{ cheie: 'nume', eticheta: 'Nume' }]} />
          <ListaSimpla titlu="Locații" tabel="adm_reg_locatii" campuri={[{ cheie: 'nume', eticheta: 'Nume' }]} />
          <ListaSimpla titlu="Firme și furnizori" tabel="adm_reg_firme" campuri={[{ cheie: 'nume', eticheta: 'Nume' }, { cheie: 'telefon', eticheta: 'Telefon' }, { cheie: 'email', eticheta: 'E-mail' }]} />
        </div>
      )}
      {tab === 'sabloane' && <SetariSabloane />}
    </div>
  )
}
