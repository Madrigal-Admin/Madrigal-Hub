// Listă derulantă în tema Hub-ului, folosită în locul lui <select> în toate aplicațiile.
// Se scrie exact ca un <select>: <Alegere value={x} onChange={(e) => set(e.target.value)} className="…">
//   <option value="a">A</option> … </Alegere>
// Lista se deschide LIPITĂ sub câmp (sau deasupra, dacă jos nu e loc), atât pe web cât și pe telefon:
// niciodată o a doua fereastră peste o fereastră. Căutare când sunt peste 8 opțiuni; săgeți, Enter, Esc;
// pe telefon, „Back” închide lista. Regulile: docs/REGULI-UI.md.
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { esteTactil, useInchideLaInapoi } from './inapoi'

const fara = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function text(n) {
  if (n === null || n === undefined || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(text).join('')
  if (isValidElement(n)) return text(n.props.children)
  return ''
}

// <option> și <optgroup> din copii (inclusiv liste generate cu .map și fragmente)
function citesteOptiuni(children, grup = null, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return
    if (c.type === Fragment) return citesteOptiuni(c.props.children, grup, out)
    if (c.type === 'optgroup') return citesteOptiuni(c.props.children, c.props.label, out)
    if (c.type === 'option') {
      const eticheta = text(c.props.children)
      out.push({ value: String(c.props.value ?? eticheta), eticheta, disabled: !!c.props.disabled, hidden: !!c.props.hidden, grup })
    }
  })
  return out
}

const Sageata = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
)
const Bifa = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#26282D" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
)

export default function Alegere({
  value, defaultValue, onChange, onBlur, onFocus, name, id, required, disabled, className = '', style, title,
  children, autoFocus, cautare, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, 'aria-describedby': ariaDescribedby,
  'aria-invalid': ariaInvalid, form, onKeyDown, onClick, deschisInitial,
}) {
  const optiuni = useMemo(() => citesteOptiuni(children), [children])
  const controlat = value !== undefined
  const [intern, setIntern] = useState(() => String(defaultValue ?? optiuni[0]?.value ?? ''))
  const curent = controlat ? String(value ?? '') : intern
  const ales = optiuni.find((o) => o.value === curent)
  const [deschis, setDeschis] = useState(false)
  const [poz, setPoz] = useState(null)
  const [filtru, setFiltru] = useState('')
  const [activ, setActiv] = useState(-1)
  const butonRef = useRef(null)
  const listaRef = useRef(null)
  const cautRef = useRef(null)
  const nativRef = useRef(null)
  const ulRef = useRef(null)
  const curentRef = useRef(curent)
  curentRef.current = curent
  const idLista = useId()
  const cuCautare = cautare ?? optiuni.length > 8

  const vizibile = optiuni.filter((o) => !o.hidden && (!filtru || fara(o.eticheta).includes(fara(filtru))))

  function emite(v) {
    if (!controlat) setIntern(v)
    const t = { value: v, name, id }
    onChange?.({ target: t, currentTarget: t, type: 'change', preventDefault() {}, stopPropagation() {} })
  }

  function pozitioneaza() {
    const r = butonRef.current?.getBoundingClientRect()
    if (!r) return
    const latime = Math.min(Math.max(r.width, 200), window.innerWidth - 16)
    const sub = window.innerHeight - r.bottom - 8
    const deasupra = r.top - 8
    const dorit = Math.min(360, 52 + optiuni.length * 44)
    const sus = sub < Math.min(dorit, 220) && deasupra > sub
    const inaltime = Math.max(120, Math.min(dorit, sus ? deasupra : sub))
    setPoz({
      left: Math.max(8, Math.min(r.left, window.innerWidth - latime - 8)),
      latime,
      inaltime,
      top: sus ? undefined : r.bottom + 4,
      bottom: sus ? window.innerHeight - r.top + 4 : undefined,
    })
  }

  function deschide() {
    if (disabled) return
    setFiltru('')
    setActiv(Math.max(0, optiuni.filter((o) => !o.hidden).findIndex((o) => o.value === curent)))
    pozitioneaza()
    setDeschis(true)
  }
  const inchide = (focus = true) => { setDeschis(false); if (focus) butonRef.current?.focus() }

  function alege(o) {
    if (!o || o.disabled) return
    if (o.value !== curent) emite(o.value)
    inchide()
  }

  useInchideLaInapoi(deschis, () => setDeschis(false))

  // la editarea în celulă lista se deschide direct
  useLayoutEffect(() => { if (deschisInitial) deschide() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // onBlur = focusul a ieșit cu totul din componentă (nici pe câmp, nici în listă)
  function verificaIesire() {
    setTimeout(() => {
      const a = document.activeElement
      if (butonRef.current?.contains(a) || listaRef.current?.contains(a)) return
      setDeschis(false)
      const t = { value: curentRef.current, name, id }
      onBlur?.({ target: t, currentTarget: t, type: 'blur', relatedTarget: a })
    }, 0)
  }

  useLayoutEffect(() => { if (deschis) pozitioneaza() }, [deschis]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!deschis) return undefined
    if (!esteTactil()) setTimeout(() => (cuCautare ? cautRef.current : ulRef.current)?.focus(), 0)
    const afara = (ev) => {
      if (butonRef.current?.contains(ev.target) || listaRef.current?.contains(ev.target)) return
      setDeschis(false)
      verificaIesire()
    }
    const derulare = (ev) => { if (!listaRef.current?.contains(ev.target)) setDeschis(false) }
    const redim = () => setDeschis(false)
    const tasta = (ev) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); ev.stopImmediatePropagation?.(); inchide() }
    }
    document.addEventListener('pointerdown', afara, true)
    window.addEventListener('scroll', derulare, true)
    window.addEventListener('resize', redim)
    window.addEventListener('keydown', tasta, true)
    return () => {
      document.removeEventListener('pointerdown', afara, true)
      window.removeEventListener('scroll', derulare, true)
      window.removeEventListener('resize', redim)
      window.removeEventListener('keydown', tasta, true)
    }
  }, [deschis]) // eslint-disable-line react-hooks/exhaustive-deps

  // opțiunea activă rămâne vizibilă la navigarea cu săgeți
  useEffect(() => {
    if (!deschis) return
    listaRef.current?.querySelector(`[data-index="${activ}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [activ, deschis])

  // validarea nativă a formularelor (required) rămâne pe un <select> ascuns
  useEffect(() => {
    if (!nativRef.current) return
    nativRef.current.setCustomValidity(required && !curent ? 'Alege o opțiune din listă.' : '')
  }, [required, curent])

  function tastaLista(e) {
    const n = vizibile.length
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiv((a) => { let i = a; for (let k = 0; k < n; k++) { i = (i + 1) % n; if (!vizibile[i]?.disabled) return i } return a }) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiv((a) => { let i = a < 0 ? 0 : a; for (let k = 0; k < n; k++) { i = (i - 1 + n) % n; if (!vizibile[i]?.disabled) return i } return a }) }
    else if (e.key === 'Enter') { e.preventDefault(); alege(vizibile[activ]) }
    else if (e.key === 'Tab') { setDeschis(false) }
    else if (e.key === 'Home') { e.preventDefault(); setActiv(0) }
    else if (e.key === 'End') { e.preventDefault(); setActiv(n - 1) }
    else if (!cuCautare && e.key.length === 1 && /\S/.test(e.key)) {
      const i = vizibile.findIndex((o) => fara(o.eticheta).startsWith(fara(e.key)))
      if (i >= 0) setActiv(i)
    }
  }

  function tastaButon(e) {
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (!deschis) deschide(); return }
    // tastarea unei litere cu lista închisă alege prima opțiune care începe cu ea (ca la <select>)
    if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      const o = optiuni.find((x) => !x.hidden && !x.disabled && fara(x.eticheta).startsWith(fara(e.key)))
      if (o && o.value !== curent) emite(o.value)
    }
  }

  // aspectul: clasele primite (bordură, lățime, padding) + săgeata; fără „appearance” nativ
  // fără clase primite: aspectul standard al unui câmp din Hub; cu „w-full” e bloc (ca un câmp normal), altfel stă în rând
  const clsBuron = `${className || 'rounded-[8px] border border-[#DFE0E3] px-2.5 py-1.5 text-sm'} relative ${/(^|\s)w-full(\s|$)/.test(className) ? 'flex' : 'inline-flex'} items-center justify-between gap-2 text-left ${/(^|\s)bg-/.test(className) ? '' : 'bg-white'} ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`

  let grupAnterior = null
  const lista = deschis && poz ? createPortal(
    <div
      ref={listaRef}
      data-alegere-lista=""
      onKeyDown={tastaLista}
      onBlur={verificaIesire}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => { if (e.target.tagName !== 'INPUT') e.preventDefault() }}
      style={{ position: 'fixed', left: poz.left, width: poz.latime, top: poz.top, bottom: poz.bottom, maxHeight: poz.inaltime, zIndex: 10000 }}
      className="flex flex-col overflow-hidden rounded-[10px] border border-[#E6E7EA] bg-white text-[14px] text-[#26282D] shadow-[0_12px_28px_rgba(38,40,45,0.16)]"
    >
      {cuCautare && (
        <div className="shrink-0 border-b border-[#F0F0F2] p-2">
          <input
            ref={cautRef}
            value={filtru}
            onChange={(e) => { setFiltru(e.target.value); setActiv(0) }}
            placeholder="Caută…"
            aria-label="Caută în listă"
            aria-controls={idLista}
            className="h-9 w-full rounded-[8px] border border-[#DFE0E3] px-2.5 text-[14px] focus:border-[#26282D] focus:outline-none"
          />
        </div>
      )}
      <ul id={idLista} role="listbox" tabIndex={-1} aria-label={ariaLabel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1" ref={ulRef}>
        {vizibile.map((o, i) => {
          const antet = o.grup && o.grup !== grupAnterior
          grupAnterior = o.grup
          const sel = o.value === curent
          return (
            <Fragment key={`${o.value}-${i}`}>
              {antet && <li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B6E75]">{o.grup}</li>}
              <li
                role="option"
                aria-selected={sel}
                aria-disabled={o.disabled || undefined}
                data-index={i}
                onMouseEnter={() => setActiv(i)}
                onClick={() => alege(o)}
                className={`flex min-h-[40px] cursor-pointer items-center gap-2 px-3 py-1.5 sm:min-h-[36px] ${i === activ ? 'bg-[#F4F4F6]' : ''} ${sel ? 'font-semibold' : ''} ${o.disabled ? 'cursor-not-allowed text-[#A0A3AA]' : ''}`}
              >
                <span className="min-w-0 flex-1 break-words">{o.eticheta || '\u00A0'}</span>
                {sel && <Bifa />}
              </li>
            </Fragment>
          )
        })}
        {vizibile.length === 0 && <li className="px-3 py-2 text-[13px] text-[#6B6E75]">Nimic găsit.</li>}
      </ul>
    </div>,
    document.body,
  ) : null

  return (
    <>
      <button
        ref={butonRef}
        type="button"
        id={id}
        disabled={disabled}
        title={title}
        style={style}
        autoFocus={autoFocus}
        aria-haspopup="listbox"
        aria-expanded={deschis}
        aria-controls={deschis ? idLista : undefined}
        aria-label={ariaLabel ? `${ariaLabel}: ${ales?.eticheta || 'nimic ales'}` : undefined}
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        aria-invalid={ariaInvalid}
        data-alegere=""
        onClick={(e) => { onClick?.(e); if (deschis) inchide(); else deschide() }}
        onKeyDown={tastaButon}
        onBlur={verificaIesire}
        onFocus={onFocus}
        className={clsBuron}
      >
        {/* lățimea = cea mai lungă opțiune (ca la <select>), dar se poate strânge dacă e loc puțin */}
        <span className="grid min-w-0 flex-1">
          {optiuni.map((o, k) => <span key={k} aria-hidden="true" className="invisible col-start-1 row-start-1 h-0 overflow-hidden whitespace-nowrap">{o.eticheta}</span>)}
          <span className={`col-start-1 row-start-1 truncate ${ales && ales.value !== '' ? '' : 'text-[#767A82]'}`}>{ales ? ales.eticheta : '\u00A0'}</span>
        </span>
        <span className="shrink-0 text-[#6B6E75]"><Sageata /></span>
      </button>
      {(name || required) && (
        <select
          ref={nativRef}
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          form={form}
          required={required}
          value={curent}
          onChange={() => {}}
          onInvalid={() => butonRef.current?.focus()}
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
        >
          {optiuni.map((o, i) => <option key={`${o.value}-${i}`} value={o.value}>{o.eticheta}</option>)}
        </select>
      )}
      {lista}
    </>
  )
}
