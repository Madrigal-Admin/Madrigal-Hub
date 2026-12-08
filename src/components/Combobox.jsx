import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { norm } from '../lib/liste.js'

// Câmp cu căutare în listă lungă (localități, instituții). Fără diacritice, cu tastatura (săgeți, Enter, Escape).
// items: [{ key, label, sub?, search? }]; value: cheia aleasă; extra: opțiune fixă la sfârșit (ex. „Altă instituție”).
export default function Combobox({ label, hint, items, value, onChange, placeholder, disabled, extra, emptyText = 'Nimic găsit', maxVizibile = 50, obligatoriu }) {
  const id = useId()
  const listaId = `${id}-lista`
  const [text, setText] = useState('')
  const [editare, setEditare] = useState(false)
  const [deschis, setDeschis] = useState(false)
  const [activ, setActiv] = useState(0)
  const listaRef = useRef(null)

  const indexate = useMemo(() => items.map((i) => ({ ...i, _s: norm(i.search || i.label) })), [items])
  const ales = indexate.find((i) => i.key === value) || (extra && extra.key === value ? extra : null)

  const optiuni = useMemo(() => {
    const cuvinte = norm(text).split(/\s+/).filter(Boolean)
    const gasite = (editare && cuvinte.length ? indexate.filter((i) => cuvinte.every((c) => i._s.includes(c))) : indexate).slice(0, maxVizibile)
    return extra ? [...gasite, extra] : gasite
  }, [indexate, text, editare, extra, maxVizibile])

  useEffect(() => {
    listaRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [activ, deschis])

  function alege(optiune) {
    onChange(optiune.key)
    setEditare(false)
    setText('')
    setDeschis(false)
  }

  function inchide() {
    setDeschis(false)
    setEditare(false)
    setText('')
  }

  function tasta(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setDeschis(true)
      setActiv((a) => Math.min(a + 1, optiuni.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiv((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && deschis && optiuni[activ]) {
      e.preventDefault()
      alege(optiuni[activ])
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      inchide()
    }
  }

  return (
    <div className="camp cb">
      <label htmlFor={id}>
        {label} {obligatoriu && <span className="req" aria-label="obligatoriu">*</span>}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={deschis}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={deschis && optiuni[activ] ? `${id}-o${activ}` : undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={disabled ? '' : placeholder}
        value={editare ? text : ales?.label || ''}
        onFocus={() => setDeschis(true)}
        onClick={() => setDeschis(true)}
        onBlur={inchide}
        onChange={(e) => {
          setEditare(true)
          setText(e.target.value)
          setDeschis(true)
          setActiv(0)
        }}
        onKeyDown={tasta}
      />
      {deschis && !disabled && (
        <ul className="cb-lista" id={listaId} role="listbox" ref={listaRef} aria-label={label}>
          {optiuni.length === 0 && <li className="cb-gol">{emptyText}</li>}
          {optiuni.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === activ}
              className={`cb-opt ${o.key === value ? 'ales' : ''} ${o === extra ? 'extra' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault()
                alege(o)
              }}
              onMouseEnter={() => setActiv(i)}
            >
              <span>{o.label}</span>
              {o.sub && <span className="cb-sub">{o.sub}</span>}
            </li>
          ))}
        </ul>
      )}
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}
