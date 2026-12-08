import Combobox from './Combobox.jsx'
import { Camp, Select, dinListe } from './Campuri.jsx'

export const ALTA = 'alta'

// Localitatea: din listă (cu căutare) sau scrisă liber pentru județele fără listă.
export function CampLocalitate({ judet, liste, value, text, onChange, onText, hint }) {
  if (liste.faraLista)
    return (
      <Camp label="Localitate" obligatoriu hint="Pentru județele fără listă: oraș, țară.">
        {(id) => <input id={id} value={text} onChange={(e) => onText(e.target.value)} maxLength={100} placeholder="ex: Viena, Austria" />}
      </Camp>
    )
  return (
    <Combobox
      label="Localitate"
      obligatoriu
      items={liste.itemeLocalitati}
      value={value}
      onChange={onChange}
      disabled={!judet || !liste.incarcat}
      placeholder={judet && !liste.incarcat ? 'Se încarcă lista…' : 'Scrie primele litere'}
      hint={judet ? hint || 'Din listă, cu căutare (fără diacritice).' : 'Alege întâi județul.'}
      emptyText="Nicio localitate găsită"
    />
  )
}

// Instituția: din lista județului sau „Altă instituție” (denumire + tip, verificată ulterior de reprezentant).
export function CampInstitutie({ judet, liste, value, onChange, den, tip, onDen, onTip, tipuri, label = 'Instituție / organizație', hint }) {
  return (
    <>
      <Combobox
        label={label}
        obligatoriu
        items={liste.itemeInstitutii}
        value={value}
        onChange={onChange}
        extra={{ key: ALTA, label: 'Altă instituție (nu o găsesc în listă)' }}
        disabled={!judet || !liste.incarcat}
        placeholder="Scrie o parte din denumire"
        hint={hint || 'Din lista unităților de învățământ din județ; cele din localitatea aleasă apar primele. Dacă nu o găsești: „Altă instituție”.'}
        emptyText="Nicio instituție găsită. Alege „Altă instituție”."
      />
      {value === ALTA && (
        <div className="rand cutie">
          <Camp label="Denumirea instituției" obligatoriu hint="O verifică reprezentantul zonal.">
            {(id) => <input id={id} value={den} onChange={(e) => onDen(e.target.value)} maxLength={200} />}
          </Camp>
          <Camp label="Tipul instituției" obligatoriu>
            {(id) => <Select id={id} value={tip} onChange={onTip} optiuni={dinListe(tipuri)} />}
          </Camp>
        </div>
      )}
    </>
  )
}
