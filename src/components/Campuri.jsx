import { useId } from 'react'

// Câmp de formular cu etichetă, marcaj obligatoriu/opțional și explicație sub el.
// children primește id-ul pentru eticheta <label for>.
export function Camp({ label, hint, obligatoriu, optional, children }) {
  const id = useId()
  return (
    <div className="camp">
      <label htmlFor={id}>
        {label} {obligatoriu && <span className="req" aria-label="obligatoriu">*</span>}
        {optional && <span className="opt"> · opțional</span>}
      </label>
      {children(id)}
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

export function Select({ id, value, onChange, optiuni, gol = 'Alege…', disabled }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">{gol}</option>
      {optiuni.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

// Bife multiple (ex. categorii de vârstă, repertoriu).
export function Bife({ legend, obligatoriu, hint, optiuni = [], valori, onChange }) {
  const comuta = (v) => onChange(valori.includes(v) ? valori.filter((x) => x !== v) : [...valori, v])
  return (
    <fieldset className="camp bife">
      <legend>
        {legend} {obligatoriu && <span className="req" aria-label="obligatoriu">*</span>}
      </legend>
      <div className="bife-lista">
        {optiuni.map((o) => (
          <label key={o} className={`bifa-chip ${valori.includes(o) ? 'on' : ''}`}>
            <input type="checkbox" checked={valori.includes(o)} onChange={() => comuta(o)} />
            {o}
          </label>
        ))}
      </div>
      {hint && <div className="hint">{hint}</div>}
    </fieldset>
  )
}

export const dinListe = (valori = []) => valori.map((v) => ({ value: v, label: v }))
