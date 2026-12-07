import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Search, X } from 'lucide-react'
import {
  CAMPURI_SORTARE, FARA_TAG, STARI, TIPURI, dupaTipTagText, esteFiltrat, esteStareExtra, etichetaStare, etichetaTip, nrAscunse, potrivesteStare,
} from '../../lib/taskuri/filtre'

// Buton + panou care se deschide sub el. Panoul e „fixed" ca să nu fie tăiat de colțurile rotunjite ale cardului.
function Dropdown({ eticheta, valoare, activ = false, nr = 0, latime = 260, children }) {
  const [deschis, setDeschis] = useState(false)
  const radacina = useRef(null)
  const panou = useRef(null)
  const [poz, setPoz] = useState(null)
  useLayoutEffect(() => {
    if (!deschis) { setPoz(null); return }
    const r = radacina.current.getBoundingClientRect()
    const h = panou.current ? panou.current.offsetHeight : 300
    const jos = window.innerHeight - r.bottom - 8
    const peDeasupra = jos < Math.min(h, 300) && r.top - 8 > jos
    const stanga = Math.max(8, Math.min(r.left, window.innerWidth - latime - 8))
    setPoz(peDeasupra ? { bottom: window.innerHeight - r.top + 4, left: stanga } : { top: r.bottom + 4, left: stanga })
  }, [deschis, latime])
  useEffect(() => {
    if (!deschis) return
    const inchide = (e) => { if (panou.current && e?.target && panou.current.contains(e.target)) return; setDeschis(false) }
    const afara = (e) => { if (radacina.current && !radacina.current.contains(e.target)) setDeschis(false) }
    const tasta = (e) => e.key === 'Escape' && setDeschis(false)
    window.addEventListener('scroll', inchide, true)
    window.addEventListener('resize', inchide)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', tasta)
    return () => { window.removeEventListener('scroll', inchide, true); window.removeEventListener('resize', inchide); document.removeEventListener('mousedown', afara); document.removeEventListener('keydown', tasta) }
  }, [deschis])
  return (
    <div ref={radacina} className="relative">
      <button
        type="button"
        aria-expanded={deschis}
        onClick={() => setDeschis((d) => !d)}
        className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border bg-white px-2.5 text-[13px] text-[#26282D] hover:bg-[#F8F8F9] ${activ ? 'border-[#26282D]' : 'border-[#DFE0E3]'}`}
      >
        <span className="text-[#6B6E75]">{eticheta}</span>
        {valoare && <span className="max-w-[150px] truncate font-medium">{valoare}</span>}
        {nr > 0 && <span className="rounded-full bg-[#26282D] px-1.5 text-[11px] text-white">{nr}</span>}
        <ChevronDown size={14} aria-hidden="true" className="text-[#767A82]" />
      </button>
      {deschis && (
        <div
          ref={panou}
          style={{ width: latime, ...(poz ? { position: 'fixed', ...poz } : { position: 'fixed', top: 0, left: 0, visibility: 'hidden' }) }}
          className="z-50 max-h-[340px] overflow-auto rounded-xl border border-[#E5E6E8] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.12)]"
        >
          {typeof children === 'function' ? children(() => setDeschis(false)) : children}
        </div>
      )}
    </div>
  )
}

const optCls = (sel) => `flex min-h-[36px] w-full cursor-pointer items-center gap-2 rounded-[7px] px-2.5 text-left text-[13px] hover:bg-[#F4F4F5] ${sel ? 'bg-[#F0F0F2] font-medium' : ''}`

// Bara de filtre: Stare · Tip task · Tag · Sortare · căutare. `baza` = TOATE taskurile listei (înainte de orice filtru).
export default function BaraFiltre({ f, baza, ctx, stariExtra = [], dreapta = null, arataTipuri = true }) {
  const [cautTag, setCautTag] = useState('')
  const dupaTip = useMemo(() => dupaTipTagText(baza, { ...f, text: f.text }, ctx), [baza, f.tipuri, f.taguri, f.text, ctx]) // eslint-disable-line react-hooks/exhaustive-deps
  const nrStare = (cod) => dupaTip.filter((t) => potrivesteStare(t, cod, ctx)).length

  const taguri = useMemo(() => {
    const m = new Map()
    for (const t of baza) { const k = t.tag || FARA_TAG; m.set(k, (m.get(k) || 0) + 1) }
    return [...m.entries()].sort((a, b) => (a[0] === FARA_TAG) - (b[0] === FARA_TAG) || a[0].localeCompare(b[0], 'ro'))
  }, [baza])
  const nrTip = (cod) => baza.filter((t) => t.tip === cod).length
  const comuta = (lista, setLista, v) => setLista(lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v])

  const stariAfisate = [
    ...STARI.map(([c, e]) => [c, e]),
    ...stariExtra.map((c) => [c, etichetaStare(c)]),
    ...(esteStareExtra(f.stare) && !stariExtra.includes(f.stare) ? [[f.stare, etichetaStare(f.stare)]] : []),
  ]
  const sort = f.sortare
  const etichetaSort = sort ? `${CAMPURI_SORTARE.find((c) => c[0] === sort.cheie)?.[1] || ''} ${sort.dir === 1 ? '↑' : '↓'}` : 'Implicit'
  const tipuriAfisate = TIPURI.filter(([c]) => nrTip(c) > 0 || f.tipuri.includes(c))
  const taguriFiltrate = taguri.filter(([k]) => !cautTag.trim() || (k === FARA_TAG ? 'fără tag' : k).toLowerCase().includes(cautTag.trim().toLowerCase()))

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown eticheta="Stare:" valoare={etichetaStare(f.stare).replace(/ \(.*\)$/, '')} activ={f.stare !== f.stareImplicita}>
          {(inchide) => stariAfisate.map(([cod, eticheta]) => (
            <button key={cod} type="button" onClick={() => { f.setStare(cod); inchide() }} className={optCls(f.stare === cod)}>
              <span className="min-w-0 flex-1">{eticheta}</span>
              <span className="text-xs text-[#6B6E75]">{nrStare(cod)}</span>
            </button>
          ))}
        </Dropdown>

        {arataTipuri && tipuriAfisate.length > 0 && (
          <Dropdown eticheta="Tip task" nr={f.tipuri.length} activ={f.tipuri.length > 0} latime={240}>
            {tipuriAfisate.map(([cod, eticheta]) => (
              <label key={cod} className={optCls(f.tipuri.includes(cod))}>
                <input type="checkbox" className="h-4 w-4 accent-[#26282D]" checked={f.tipuri.includes(cod)} onChange={() => comuta(f.tipuri, f.setTipuri, cod)} />
                <span className="min-w-0 flex-1">{eticheta}</span>
                <span className="text-xs text-[#6B6E75]">{nrTip(cod)}</span>
              </label>
            ))}
          </Dropdown>
        )}

        {taguri.length > 0 && (
          <Dropdown eticheta="Tag" nr={f.taguri.length} activ={f.taguri.length > 0} latime={260}>
            <div className="p-1">
              <div className="relative">
                <Search size={13} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#767A82]" />
                <input value={cautTag} onChange={(e) => setCautTag(e.target.value)} placeholder="Caută tag…" className="w-full rounded-[7px] border border-[#DFE0E3] py-1.5 pl-7 pr-2 text-[13px] focus:border-[#26282D] focus:outline-none" />
              </div>
            </div>
            {taguriFiltrate.length === 0 && <p className="px-2.5 py-2 text-xs text-[#6B6E75]">Niciun tag găsit.</p>}
            {taguriFiltrate.map(([k, n]) => (
              <label key={k} className={optCls(f.taguri.includes(k))}>
                <input type="checkbox" className="h-4 w-4 accent-[#26282D]" checked={f.taguri.includes(k)} onChange={() => comuta(f.taguri, f.setTaguri, k)} />
                <span className="min-w-0 flex-1 truncate">{k === FARA_TAG ? 'Fără tag' : k}</span>
                <span className="text-xs text-[#6B6E75]">{n}</span>
              </label>
            ))}
          </Dropdown>
        )}

        <Dropdown eticheta="Sortare:" valoare={etichetaSort} activ={!!sort} latime={230}>
          {(inchide) => (
            <>
              <button type="button" onClick={() => { f.setSortare(null); inchide() }} className={optCls(!sort)}>
                <span className="flex-1">Implicit</span>
                <span className="text-xs text-[#6B6E75]">deschise întâi</span>
              </button>
              <div className="my-1 h-px bg-[#E5E6E8]" />
              {CAMPURI_SORTARE.map(([cheie, eticheta]) => {
                const sel = sort?.cheie === cheie
                return (
                  <button key={cheie} type="button" onClick={() => f.setSortare(sel ? { cheie, dir: -sort.dir } : { cheie, dir: 1 })} className={optCls(sel)}>
                    <span className="flex-1">{eticheta}</span>
                    {sel && (sort.dir === 1 ? <ArrowUp size={14} aria-label="crescător" /> : <ArrowDown size={14} aria-label="descrescător" />)}
                  </button>
                )
              })}
              <p className="px-2.5 pb-1 pt-1.5 text-[11px] text-[#767A82]">Apasă din nou pe același câmp ca să inversezi ordinea.</p>
            </>
          )}
        </Dropdown>

        <div className="relative min-w-[170px] flex-1 sm:max-w-[280px]">
          <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#767A82]" />
          <input value={f.text} onChange={(e) => f.setText(e.target.value)} placeholder="Caută în titlu…" aria-label="Caută în titlu" className="min-h-[34px] w-full rounded-[8px] border border-[#DFE0E3] bg-white pl-8 pr-2 text-[13px] focus:border-[#26282D] focus:outline-none" />
        </div>
        {dreapta && <div className="ml-auto flex flex-wrap items-center gap-2">{dreapta}</div>}
      </div>

      {esteFiltrat(f) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {f.stare !== f.stareImplicita && <Chip onX={() => f.setStare(f.stareImplicita)}>Stare: {etichetaStare(f.stare).replace(/ \(.*\)$/, '')}</Chip>}
          {f.tipuri.map((c) => <Chip key={c} onX={() => f.setTipuri(f.tipuri.filter((x) => x !== c))}>Tip: {etichetaTip(c)}</Chip>)}
          {f.taguri.map((c) => <Chip key={c} onX={() => f.setTaguri(f.taguri.filter((x) => x !== c))}>Tag: {c === FARA_TAG ? 'fără tag' : c}</Chip>)}
          {f.text.trim() && <Chip onX={() => f.setText('')}>„{f.text.trim()}”</Chip>}
          <button type="button" onClick={f.reset} className="min-h-[28px] px-1.5 text-xs font-medium text-[#876B44] hover:underline">Șterge toate filtrele</button>
        </div>
      )}
    </div>
  )
}

function Chip({ children, onX }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#F0F0F2] px-2 py-[3px] text-xs text-[#26282D]">
      {children}
      <button type="button" onClick={onX} aria-label="Scoate filtrul" className="text-[#6B6E75] hover:text-[#26282D]"><X size={12} aria-hidden="true" /></button>
    </span>
  )
}

// Sub listă: „Afișate X din Y" + avertisment când vederea „Active" ascunde taskuri (cu link „Arată-le").
export function SubsolFiltre({ f, baza, afisate, ctx }) {
  const ascunse = nrAscunse(baza, f, ctx)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#E5E6E8] px-4 py-2 text-xs text-[#6B6E75] sm:px-[18px]">
      <span>Afișate <b className="text-[#26282D]">{afisate}</b> din {baza.length} taskuri</span>
      {ascunse > 0 && (
        <span className="inline-flex items-center gap-1">
          {ascunse} {ascunse === 1 ? 'task mai vechi este ascuns' : 'taskuri mai vechi sunt ascunse'} (terminate de peste 7 zile sau anulate) ·{' '}
          <button type="button" onClick={() => f.setStare('toate')} className="whitespace-nowrap font-medium text-[#876B44] hover:underline">Arată-le</button>
        </span>
      )}
    </div>
  )
}
