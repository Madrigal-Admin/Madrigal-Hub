import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Alegere from './Alegere'
import { esteTactil, useInchideLaInapoi } from './inapoi'

// Câmp de dată comun tuturor aplicațiilor Hub.
// - Se vede și se scrie ca zz.ll.aaaa (ex. 31.12.2026), indiferent de limba browserului.
// - Valoarea care iese spre aplicație este MEREU text ISO aaaa-ll-zz (exact ca la câmpul nativ de dată din browser),
//   deci calculele din aplicații (zile de concediu, filtre pe perioadă, termene) nu se schimbă.
// - NU folosește deloc `new Date("aaaa-ll-zz")` (care citește data ca UTC și poate da o zi în minus):
//   verificarea și calendarul se calculează din numere, fără fus orar.
// - Se folosește ca un <input>: onChange primește un obiect cu `target.value` (ISO sau '' dacă e gol/greșit).
//   Opțional: `onCommit(iso)` se apelează la Enter, la ieșirea din câmp sau la alegerea din calendar (util la editare în celulă).

const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie']
const ZILE = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D']
const AN_MIN = 1900
const AN_MAX = 2100

const pad = (n) => String(n).padStart(2, '0')
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})/

export function esteIso(s) { return typeof s === 'string' && ISO_RE.test(s) }
export function formatDataRo(iso) {
  const m = typeof iso === 'string' ? iso.match(ISO_RE) : null
  return m ? `${m[3]}.${m[2]}.${m[1]}` : ''
}
// Ziua de azi după ceasul local (nu UTC), ca ISO.
export function aziLocalIso() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const zileInLuna = (an, luna) => new Date(Date.UTC(an, luna, 0)).getUTCDate() // luna 1..12
const existaZiua = (an, luna, zi) => luna >= 1 && luna <= 12 && zi >= 1 && zi <= zileInLuna(an, luna)
// Prima zi a lunii: 0 = luni ... 6 = duminică (calcul fără fus orar)
const primaZiLuni = (an, luna) => (new Date(Date.UTC(an, luna - 1, 1)).getUTCDay() + 6) % 7

// Text → { iso } sau { eroare }
export function parseDataRo(text) {
  const t = (text || '').trim()
  if (!t) return { gol: true }
  const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (!m) return { eroare: 'Scrie data ca zz.ll.aaaa, de exemplu 31.12.2026.' }
  const zi = Number(m[1]); const luna = Number(m[2]); const an = Number(m[3])
  if (an < AN_MIN || an > AN_MAX) return { eroare: `Anul trebuie să fie între ${AN_MIN} și ${AN_MAX}.` }
  if (!existaZiua(an, luna, zi)) return { eroare: `Data ${pad(zi)}.${pad(luna)}.${an} nu există în calendar.` }
  return { iso: `${an}-${pad(luna)}-${pad(zi)}` }
}

// Curăță ce scrie omul și pune punctele singur: 13122026 → 13.12.2026; 1.3.2026 rămâne 1.3.2026.
function normalizeazaScriere(brut) {
  const segs = brut.replace(/[^0-9./-]/g, '').split(/[./-]/)
  const out = []
  let rest = ''
  for (let i = 0; i < 3 && (i < segs.length || rest); i++) {
    const cur = rest + (segs[i] || '')
    if (i < 2) { out.push(cur.slice(0, 2)); rest = cur.slice(2) } else { out.push(cur.slice(0, 4)); rest = '' }
  }
  return out.join('.')
}

// Clasele de lățime/poziție merg pe înveliș, restul pe câmp.
const PE_INVELIS = /^(w-|max-w-|min-w-|flex-|shrink|grow|col-span|row-span|self-|m[trblxy]?-|-m)/
function imparte(className = '') {
  const inv = []; const camp = []
  for (const c of className.split(/\s+/).filter(Boolean)) (PE_INVELIS.test(c) ? inv : camp).push(c)
  return [inv.join(' '), camp.join(' ')]
}

function Pictograma() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </svg>
  )
}

export default function DataInput({
  value, defaultValue, onChange, onCommit, onBlur, onFocus, onKeyDown,
  min, max, required, disabled, className = '', id, name, placeholder = 'zz.ll.aaaa',
  autoFocus, title, style, type: _ignorat, 'aria-label': ariaLabel, ...rest
}) {
  const inițial = esteIso(value) ? value.slice(0, 10) : esteIso(defaultValue) ? defaultValue.slice(0, 10) : ''
  const [text, setText] = useState(formatDataRo(inițial))
  const [atins, setAtins] = useState(false)
  const [deschis, setDeschis] = useState(false)
  const [poz, setPoz] = useState(null)
  const [vedere, setVedere] = useState(() => {
    const [a, l] = inițial ? [Number(inițial.slice(0, 4)), Number(inițial.slice(5, 7))] : [Number(aziLocalIso().slice(0, 4)), Number(aziLocalIso().slice(5, 7))]
    return { an: a, luna: l }
  })
  const ultimul = useRef(inițial)
  const inputRef = useRef(null)
  const invRef = useRef(null)
  const campRef = useRef(null)
  const popRef = useRef(null)
  // Pe telefon: atingerea câmpului deschide DOAR calendarul (fără tastatură); „Scriu data cu tastatura” o pornește.
  const [tactil] = useState(esteTactil)
  const [tastatura, setTastatura] = useState(false)
  const faraTastatura = tactil && !tastatura
  useInchideLaInapoi(deschis, () => setDeschis(false))

  // Dacă aplicația schimbă valoarea din afară (reset, încărcare), afișăm noua valoare.
  useEffect(() => {
    if (value === undefined) return
    const v = esteIso(value) ? value.slice(0, 10) : ''
    if (v !== ultimul.current) { ultimul.current = v; setText(formatDataRo(v)); setAtins(false) }
  }, [value])

  const minIso = esteIso(min) ? min.slice(0, 10) : ''
  const maxIso = esteIso(max) ? max.slice(0, 10) : ''
  const rez = parseDataRo(text)
  let mesaj = ''
  if (rez.eroare) mesaj = rez.eroare
  else if (rez.iso) {
    if (minIso && rez.iso < minIso) mesaj = `Data trebuie să fie cel mai devreme ${formatDataRo(minIso)}.`
    else if (maxIso && rez.iso > maxIso) mesaj = `Data trebuie să fie cel mai târziu ${formatDataRo(maxIso)}.`
  }
  const arataMesaj = !!mesaj && (atins || text.length >= 10)

  // Validarea nativă a formularelor (blochează „Salvează” cât timp data e greșită)
  useEffect(() => { inputRef.current?.setCustomValidity(mesaj) }, [mesaj])

  function emite(iso) {
    ultimul.current = iso
    onChange?.({ target: { value: iso, name, id }, currentTarget: { value: iso, name, id }, type: 'change' })
  }

  function laScriere(e) {
    const t = normalizeazaScriere(e.target.value)
    setText(t)
    const r = parseDataRo(t)
    if (r.iso) { if (r.iso !== ultimul.current) emite(r.iso) } else if (ultimul.current !== '') emite('')
  }

  function curataLaIesire() {
    setAtins(true)
    const r = parseDataRo(text)
    if (r.iso) setText(formatDataRo(r.iso)) // 1.1.2026 → 01.01.2026
    if (r.iso) onCommit?.(r.iso)
    else if (r.gol) onCommit?.('')
  }

  function laBlur(e) {
    // Mutarea focusului în butonul de calendar sau în calendar nu înseamnă ieșire din câmp.
    const nou = e.relatedTarget
    if (nou && (invRef.current?.contains(nou) || popRef.current?.contains(nou))) return
    curataLaIesire()
    setTastatura(false)
    onBlur?.(e)
  }

  function laTasta(e) {
    if (e.key === 'Escape' && deschis) { e.stopPropagation(); setDeschis(false); return }
    if (e.key === 'ArrowDown' && !deschis && !disabled) { e.preventDefault(); deschide(); return }
    if (e.key === 'Enter') { const r = parseDataRo(text); if (r.iso) { setText(formatDataRo(r.iso)); onCommit?.(r.iso) } else if (r.gol) onCommit?.('') ; setAtins(true) }
    onKeyDown?.(e)
  }

  function deschide() {
    if (disabled) return
    const baza = rez.iso || (minIso && aziLocalIso() < minIso ? minIso : maxIso && aziLocalIso() > maxIso ? maxIso : aziLocalIso())
    setVedere({ an: Number(baza.slice(0, 4)), luna: Number(baza.slice(5, 7)) })
    const r = campRef.current.getBoundingClientRect()
    const latime = tactil ? Math.min(window.innerWidth - 16, 360) : 300
    const inaltime = tactil ? 440 : 380
    const sus = r.bottom + inaltime > window.innerHeight && r.top > inaltime
    setPoz({ top: sus ? Math.max(8, r.top - inaltime - 4) : r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - latime - 8)), latime })
    setDeschis(true)
  }

  // Închidere la click în afară, la derulare și la redimensionare
  useEffect(() => {
    if (!deschis) return undefined
    // listele lunii/anului (Alegere) sunt tot ale calendarului
    const alCalendarului = (t) => invRef.current?.contains(t) || popRef.current?.contains(t) || t?.closest?.('[data-alegere-lista]')
    const afara = (ev) => { if (!alCalendarului(ev.target)) setDeschis(false) }
    const derulare = (ev) => { if (!popRef.current?.contains(ev.target) && !ev.target?.closest?.('[data-alegere-lista]')) setDeschis(false) }
    const inchide = () => setDeschis(false)
    document.addEventListener('mousedown', afara)
    window.addEventListener('scroll', derulare, true)
    window.addEventListener('resize', inchide)
    return () => {
      document.removeEventListener('mousedown', afara)
      window.removeEventListener('scroll', derulare, true)
      window.removeEventListener('resize', inchide)
    }
  }, [deschis])

  function alege(iso) {
    setText(formatDataRo(iso)); setAtins(true); setDeschis(false)
    if (iso !== ultimul.current) emite(iso)
    onCommit?.(iso)
    if (!faraTastatura) inputRef.current?.focus()
  }

  // scurtături: azi, mâine, vinerea care vine, lunea săptămânii viitoare (după ceasul local)
  const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
  const ziSapt = new Date().getDay() // 0 = duminică
  const rapide = [
    ['Azi', plus(0)],
    ['Mâine', plus(1)],
    ['Vineri', plus(((5 - ziSapt + 7) % 7) || 7)],
    ['Săpt. viitoare', plus(((8 - ziSapt) % 7) || 7)],
  ]
  const inAfara = (iso) => (minIso && iso < minIso) || (maxIso && iso > maxIso)

  const [clsInv, clsCamp] = imparte(className)
  const azi = aziLocalIso()
  const anMin = minIso ? Number(minIso.slice(0, 4)) : Math.min(1930, vedere.an)
  const anMax = maxIso ? Number(maxIso.slice(0, 4)) : Math.max(new Date().getFullYear() + 30, vedere.an)
  const ani = []
  for (let a = Math.max(AN_MIN, anMin); a <= Math.min(AN_MAX, anMax); a++) ani.push(a)
  if (!ani.includes(vedere.an)) ani.push(vedere.an)

  function muta(delta) {
    let l = vedere.luna + delta; let a = vedere.an
    if (l < 1) { l = 12; a -= 1 } else if (l > 12) { l = 1; a += 1 }
    if (a < AN_MIN || a > AN_MAX) return
    setVedere({ an: a, luna: l })
  }

  const nrZile = zileInLuna(vedere.an, vedere.luna)
  const gol = primaZiLuni(vedere.an, vedere.luna)
  const celule = [...Array(gol).fill(null), ...Array.from({ length: nrZile }, (_, i) => i + 1)]
  const selectat = rez.iso || ''

  const calendar = deschis && poz ? createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label="Alege data"
      onMouseDown={(e) => e.preventDefault()}
      style={{ position: 'fixed', top: poz.top, left: poz.left, width: poz.latime, zIndex: 9999 }}
      className="rounded-xl border border-[#DFE0E3] bg-white p-3 text-[13px] text-[#26282D] shadow-[0_8px_24px_rgba(38,40,45,0.14)]"
    >
      <div className="-mx-0.5 mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
        {rapide.map(([n, iso]) => (
          <button key={n} type="button" disabled={inAfara(iso)} onClick={() => alege(iso)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 text-[12.5px] ${tactil ? 'h-9' : 'h-7'} ${iso === rez.iso ? 'border-[#26282D] font-semibold' : 'border-[#DFE0E3]'} hover:bg-[#F0F0F2] disabled:cursor-not-allowed disabled:text-[#A0A3AA]`}>
            {n}
          </button>
        ))}
      </div>
      <div className="mb-2 flex items-center gap-1">
        <button type="button" onClick={() => muta(-1)} aria-label="Luna precedentă" className="rounded-md px-2 py-1 hover:bg-[#F0F0F2]">‹</button>
        <Alegere
          value={vedere.luna}
          onChange={(e) => setVedere({ ...vedere, luna: Number(e.target.value) })}
          aria-label="Luna"
          cautare={false}
          className="min-w-0 flex-1 rounded-md border border-[#DFE0E3] bg-white px-2 py-1 text-[13px]"
        >
          {LUNI.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
        </Alegere>
        <Alegere
          value={vedere.an}
          onChange={(e) => setVedere({ ...vedere, an: Number(e.target.value) })}
          aria-label="Anul"
          cautare={false}
          className="w-[84px] rounded-md border border-[#DFE0E3] bg-white px-2 py-1 text-[13px]"
        >
          {ani.sort((a, b) => a - b).map((a) => <option key={a} value={a}>{a}</option>)}
        </Alegere>
        <button type="button" onClick={() => muta(1)} aria-label="Luna următoare" className="rounded-md px-2 py-1 hover:bg-[#F0F0F2]">›</button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {ZILE.map((z) => <div key={z} className="py-1 text-[11px] text-[#6B6E75]">{z}</div>)}
        {celule.map((zi, i) => {
          if (zi === null) return <div key={`g${i}`} />
          const iso = `${vedere.an}-${pad(vedere.luna)}-${pad(zi)}`
          const inafara = (minIso && iso < minIso) || (maxIso && iso > maxIso)
          const esteSel = iso === selectat
          const esteAzi = iso === azi
          return (
            <button
              key={iso}
              type="button"
              disabled={inafara}
              onClick={() => alege(iso)}
              aria-label={`${zi} ${LUNI[vedere.luna - 1]} ${vedere.an}`}
              aria-pressed={esteSel}
              data-zi={iso}
              className={`${tactil ? 'h-10 text-[15px]' : 'h-8 text-[13px]'} rounded-md ${esteSel ? 'bg-[#26282D] text-white' : 'hover:bg-[#F0F0F2]'} ${esteAzi && !esteSel ? 'ring-1 ring-inset ring-[#876B44]' : ''} ${inafara ? 'cursor-not-allowed text-[#A0A3AA] hover:bg-transparent' : ''}`}
            >
              {zi}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-[#EEEFF1] pt-2">
        {tactil ? (
          <button
            type="button"
            onClick={() => { setTastatura(true); setDeschis(false); setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select() }, 0) }}
            className="min-h-[40px] rounded-md px-2 font-semibold text-[#876B44] hover:bg-[#F0F0F2]"
          >
            Scriu data cu tastatura
          </button>
        ) : <span />}
        {!required && (
          <button type="button" onClick={() => { setText(''); setDeschis(false); if (ultimul.current !== '') emite(''); onCommit?.(''); if (!faraTastatura) inputRef.current?.focus() }} className={`rounded-md px-2 text-[#B42318] hover:bg-[#F0F0F2] ${tactil ? 'min-h-[40px]' : 'py-1'}`}>
            Șterge data
          </button>
        )}
      </div>
    </div>,
    document.body,
  ) : null

  return (
    <div ref={invRef} className={clsInv || 'w-full'}>
      <div ref={campRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        inputMode={faraTastatura ? 'none' : 'numeric'}
        readOnly={faraTastatura}
        onClick={() => { if (faraTastatura && !deschis) deschide() }}
        autoComplete="off"
        maxLength={10}
        id={id}
        name={name}
        value={text}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        title={title}
        style={style}
        aria-label={ariaLabel}
        aria-invalid={arataMesaj || undefined}
        onChange={laScriere}
        onBlur={laBlur}
        onFocus={onFocus}
        onKeyDown={laTasta}
        className={`${clsCamp} w-full pr-9 ${faraTastatura ? 'cursor-pointer' : ''} ${arataMesaj ? '!border-[#C4352B]' : ''}`}
        {...rest}
      />
      <button
        type="button"
        disabled={disabled}
        tabIndex={-1}
        aria-label="Deschide calendarul"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { if (deschis) setDeschis(false); else { if (!faraTastatura) inputRef.current?.focus(); deschide() } }}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B6E75] hover:bg-[#F0F0F2] hover:text-[#26282D] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Pictograma />
      </button>
      </div>
      {arataMesaj && <p role="alert" className="mt-1 text-xs text-[#C4352B]">{mesaj}</p>}
      {calendar}
    </div>
  )
}
