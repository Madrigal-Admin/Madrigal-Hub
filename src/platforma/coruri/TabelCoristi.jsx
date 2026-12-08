import { sub16 } from '../../lib/coruri.js'

export const coristGol = () => ({ cheie: crypto.randomUUID(), id: null, nume: '', prenume: '', data_nasterii: '', email_contact: '', nume_parinte: '', clasa: '' })
export const randGol = (c) => !['nume', 'prenume', 'data_nasterii', 'email_contact', 'nume_parinte', 'clasa'].some((k) => (c[k] || '').trim())

const COLOANE = [
  { k: 'nume', eticheta: 'Nume', obl: true, auto: 'family-name' },
  { k: 'prenume', eticheta: 'Prenume', obl: true, auto: 'given-name' },
  { k: 'data_nasterii', eticheta: 'Data nașterii', obl: true, tip: 'date' },
  { k: 'email_contact', eticheta: 'E-mail corist / părinte', obl: true, tip: 'email' },
  { k: 'nume_parinte', eticheta: 'Părinte (sub 16 ani)' },
  { k: 'clasa', eticheta: 'Clasa' },
]

// Lista editabilă de coriști: un rând per corist, cu buton de ștergere și „Adaugă încă un corist”.
export default function TabelCoristi({ coristi, onChange }) {
  const seteaza = (cheie, k, v) => onChange(coristi.map((c) => (c.cheie === cheie ? { ...c, [k]: v } : c)))
  const sterge = (cheie) => onChange(coristi.filter((c) => c.cheie !== cheie))
  const completati = coristi.filter((c) => !randGol(c)).length

  return (
    <>
      <div className="coristi-cap">
        <span className={`st ${completati ? 'st-verde' : 'st-gri'}`}>{completati} {completati === 1 ? 'corist introdus' : 'coriști introduși'}</span>
        <span className="muted">minimum 1 pentru trimitere</span>
      </div>
      <div className="coristi" role="table" aria-label="Coriștii corului">
        <div className="coristi-rand coristi-th" role="row">
          {COLOANE.map((c) => (
            <div key={c.k} role="columnheader">{c.eticheta}{c.obl && <span className="req"> *</span>}</div>
          ))}
          <div role="columnheader"><span className="sr-only">Acțiuni</span></div>
        </div>
        {coristi.map((c, i) => {
          const mic = sub16(c.data_nasterii)
          return (
            <div key={c.cheie} className="coristi-rand" role="row">
              {COLOANE.map((col) => (
                <div key={col.k} role="cell">
                  <label className="coristi-et" htmlFor={`${c.cheie}-${col.k}`}>{col.eticheta}{col.obl && ' *'}</label>
                  <input
                    id={`${c.cheie}-${col.k}`}
                    type={col.tip || 'text'}
                    value={c[col.k]}
                    onChange={(e) => seteaza(c.cheie, col.k, e.target.value)}
                    aria-label={`${col.eticheta}, coristul ${i + 1}`}
                    autoComplete="off"
                    maxLength={col.k === 'clasa' ? 30 : col.k === 'nume_parinte' ? 200 : 100}
                    placeholder={col.k === 'nume_parinte' ? (mic ? 'obligatoriu' : c.data_nasterii ? 'nu e necesar' : '') : ''}
                    className={col.k === 'nume_parinte' && mic && !c.nume_parinte.trim() ? 'lipsa' : ''}
                  />
                </div>
              ))}
              <div role="cell">
                <button type="button" className="btn-x" onClick={() => sterge(c.cheie)} aria-label={`Șterge coristul ${i + 1}`}>×</button>
              </div>
            </div>
          )
        })}
      </div>
      <div className="coristi-act">
        <button type="button" className="btn btn-outline" onClick={() => onChange([...coristi, coristGol()])}>+ Adaugă încă un corist</button>
        <span className="muted">Import din Excel · în curând</span>
      </div>
      <p className="hint">Fără CNP. Sub 16 ani, e-mailul este al părintelui și numele părintelui e obligatoriu. De la 16 ani, e-mailul este al coristului.</p>
    </>
  )
}
