import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icons'
import { GHID } from './tooluri'

// Antetul comun al întregului Hub (același în Hub și în toate tool-urile):
//  • rândul de sus: logo (stânga), „Hub Madrigal" (centru), numele + deconectare (dreapta);
//  • rândul de tool-uri: „Acasă" mereu în stânga, „Ghidul angajatului" mereu în dreapta, iar lista
//    de tool-uri centrată între ele — oricâte ar fi. Rândul nu se împarte niciodată pe două linii:
//    bara se adaptează singură la lățime, fără bară de derulare: întâi nume complete; dacă nu încap, iconițe cu numele doar la tool-ul activ; dacă nici așa, doar iconițe (titlul apare la trecerea cu mouse-ul).
//  • pe telefon: bară de jos (Acasă / Calendar / Tool-uri).
//
// props: clopot (opțional: clopoțelul de notificări, <NotificariBell />), nume, tooluri (din construiesteTooluri), activ (cheia tool-ului curent; „acasa" pentru pagina de start),
//        onNavigate(view) — doar în Hub, ca paginile din Hub să se schimbe fără reîncărcare,
//        onGhid(key) — doar în Hub (deschide pop-up-ul); în rest se merge la Hub, la #ghid/<key>,
//        onSignOut, inainteDeIesire (opțional: funcție asincronă rulată chiar înainte de deconectare).

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5DA8]'

function Legatura({ item, titlu, className, children, onNavigate, onDone }) {
  const intern = onNavigate && item.view
  if (intern) {
    return (
      <button type="button" title={titlu} aria-label={titlu} className={className} onClick={() => { onDone?.(); onNavigate(item.view) }} aria-current={item.curent ? 'page' : undefined}>
        {children}
      </button>
    )
  }
  return (
    <a href={item.href} title={titlu} aria-label={titlu} className={className} aria-current={item.curent ? 'page' : undefined} onClick={() => onDone?.()}>
      {children}
    </a>
  )
}

function MeniuGhid({ onGhid }) {
  const [deschis, setDeschis] = useState(false)
  const radacina = useRef(null)
  useEffect(() => {
    if (!deschis) return
    const afara = (e) => { if (radacina.current && !radacina.current.contains(e.target)) setDeschis(false) }
    const tasta = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', tasta)
    return () => { document.removeEventListener('mousedown', afara); document.removeEventListener('keydown', tasta) }
  }, [deschis])
  return (
    <div ref={radacina} className="relative flex justify-end">
      <button type="button" onClick={() => setDeschis((d) => !d)} aria-expanded={deschis} aria-haspopup="menu" className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-bold text-[#2F5DA8] hover:bg-[#EEF2F5] ${FOCUS}`}>
        <Icon name="book" />
        <span className="hidden lg:inline">Ghidul angajatului</span>
        <span className="lg:hidden">Ghid</span>
        <Icon name="chevron" size={15} />
      </button>
      {deschis && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-64 overflow-hidden rounded-xl border border-[#E4E8EC] bg-white py-1 shadow-lg">
          {GHID.map((c) =>
            onGhid ? (
              <button key={c.key} role="menuitem" type="button" onClick={() => { setDeschis(false); onGhid(c.key) }} className="flex min-h-[44px] w-full items-center px-4 text-left text-sm font-medium text-[#0F1B2D] hover:bg-[#F4F6F8]">{c.label}</button>
            ) : (
              <a key={c.key} role="menuitem" href={`/#ghid/${c.key}`} className="flex min-h-[44px] w-full items-center px-4 text-sm font-medium text-[#0F1B2D] no-underline hover:bg-[#F4F6F8]">{c.label}</a>
            )
          )}
        </div>
      )}
    </div>
  )
}

// Pe telefon bara de jos acoperă conținutul; lăsăm loc la finalul paginii.
function useLocBaraJos() {
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const aplica = () => { document.body.style.paddingBottom = mq.matches ? '72px' : '' }
    aplica()
    mq.addEventListener('change', aplica)
    return () => { mq.removeEventListener('change', aplica); document.body.style.paddingBottom = '' }
  }, [])
}

function BaraJos({ tooluri, activ, onNavigate, onGhid }) {
  const [foaie, setFoaie] = useState(false)
  useLocBaraJos()
  const calendar = tooluri.find((t) => t.key === 'calendar')
  const item = 'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#64707F] no-underline'
  const aprins = '!font-extrabold !text-[#2F5DA8]'
  const acasa = { href: '/', view: 'dashboard', curent: activ === 'acasa' }
  return (
    <>
      <nav aria-label="Navigare" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#E4E8EC] bg-white px-2 pb-2.5 pt-1.5 sm:hidden">
        <Legatura item={acasa} onNavigate={onNavigate} className={`${item} ${activ === 'acasa' ? aprins : ''}`}><Icon name="home" size={22} />Acasă</Legatura>
        {calendar && <Legatura item={{ ...calendar, curent: activ === 'calendar' }} onNavigate={onNavigate} className={`${item} ${activ === 'calendar' ? aprins : ''}`}><Icon name="calendar" size={22} />Calendar</Legatura>}
        <button type="button" onClick={() => setFoaie(true)} className={item}><Icon name="grid" size={22} />Tool-uri</button>
      </nav>
      {foaie && (
        <div className="fixed inset-0 z-40 flex items-end bg-[#0F1B2D]/45 sm:hidden" onClick={() => setFoaie(false)}>
          <div role="dialog" aria-modal="true" aria-label="Tool-uri" className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#0F1B2D]">Tool-uri</h2>
              <button type="button" onClick={() => setFoaie(false)} aria-label="Închide" className="flex h-11 w-11 items-center justify-center rounded-lg text-[#3A465C]"><Icon name="close" size={22} /></button>
            </div>
            <div className="flex flex-col gap-2">
              {tooluri.map((t) => (
                <Legatura key={t.key} item={{ ...t, curent: t.key === activ }} onNavigate={onNavigate} onDone={() => setFoaie(false)} className={`flex min-h-[48px] items-center gap-3 rounded-xl px-4 text-[15px] no-underline ${t.key === activ ? 'bg-[#E7EDF8] font-extrabold text-[#2F5DA8]' : 'border border-[#E4E8EC] font-semibold text-[#3A465C]'}`}>
                  <Icon name={t.icon} size={20} />{t.label}
                </Legatura>
              ))}
            </div>
            <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-[#64707F]">Ghidul angajatului</h3>
            <div className="flex flex-col gap-2">
              {GHID.map((c) =>
                onGhid ? (
                  <button key={c.key} type="button" onClick={() => { setFoaie(false); onGhid(c.key) }} className="flex min-h-[48px] items-center rounded-xl border border-[#E4E8EC] px-4 text-left text-[15px] font-medium text-[#0F1B2D]">{c.label}</button>
                ) : (
                  <a key={c.key} href={`/#ghid/${c.key}`} className="flex min-h-[48px] items-center rounded-xl border border-[#E4E8EC] px-4 text-[15px] font-medium text-[#0F1B2D] no-underline">{c.label}</a>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// Alege singur cât de compactă e lista de tool-uri: 0 = nume complete, 1 = iconițe + numele celui activ,
// 2 = doar iconițe. Pornește de la 0 la fiecare schimbare de lățime și trece la următorul nivel cât timp se derulează.
function useModCompact(tooluri, activ) {
  const nav = useRef(null)
  const lista = useRef(null)
  const [mod, setMod] = useState(0)
  const [lat, setLat] = useState(0)
  const [deruleaza, setDeruleaza] = useState(false)
  useEffect(() => {
    if (!nav.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((e) => {
      const w = Math.round(e[0].contentRect.width)
      setLat((v) => { if (v !== w) { setMod(0); setDeruleaza(false) } return w })
    })
    ro.observe(nav.current)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = lista.current
    if (!el || el.scrollWidth <= el.clientWidth + 1) return
    if (mod < 2) setMod(mod + 1)
    else setDeruleaza(true) // plasă de siguranță: dacă nici iconițele nu încap (foarte multe tool-uri), se derulează
  }, [mod, lat, tooluri, activ])
  useEffect(() => { setMod(0); setDeruleaza(false) }, [tooluri, activ])
  return { nav, lista, mod, deruleaza }
}

export default function HubHeader({ nume, tooluri, activ, onNavigate, onGhid, onSignOut, clopot, inainteDeIesire }) {
  async function iesire() {
    try { if (inainteDeIesire) await inainteDeIesire() } catch { /* nu blocăm deconectarea */ }
    onSignOut()
  }
  const { nav, lista, mod, deruleaza } = useModCompact(tooluri, activ)
  const lis = useRef({})
  const [hov, setHov] = useState(null) // { key, w, sq } — tool-ul peste care e mouse-ul, lățimea lui deschisă, dacă vecinii trebuie să se strângă
  useEffect(() => { setHov(null) }, [mod, tooluri, activ])
  // Animațiile de lățime pornesc doar după ce bara s-a așezat (altfel măsurătoarea de la încărcare ar vedea valori intermediare).
  const [anim, setAnim] = useState(false)
  useEffect(() => {
    setAnim(false)
    const timer = setTimeout(() => setAnim(true), 350)
    return () => clearTimeout(timer)
  }, [mod, tooluri, activ])
  const latimeDeschisa = (key) => {
    const li = lis.current[key]
    const sp = li?.querySelector('span')
    return sp ? Math.ceil(19 + 8 + sp.offsetWidth + 24) : 40
  }
  const intra = (key) => {
    if (mod === 0 || !lista.current) return
    const gap = mod === 2 ? 4 : 6
    const w = latimeDeschisa(key)
    // lățimea barei în repaus: cele cu nume (activul, în modul 1) cât au, restul 40 px
    const repaus = tooluri.reduce((suma, t) => suma + ((mod === 1 && t.key === activ) ? (lis.current[t.key]?.offsetWidth || 40) : 40), 0) + gap * (tooluri.length - 1) + 4
    const liber = lista.current.parentElement.clientWidth - repaus
    setHov({ key, w, sq: w - 40 > liber })
  }
  const iese = () => setHov(null)
  const acasa = { href: '/', view: 'dashboard', curent: activ === 'acasa' }
  return (
    <>
      <header className="bg-white">
        <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[#E4E8EC] px-4 md:px-8">
          <a href="/" onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate('dashboard') } : undefined} className="justify-self-start">
            <img src="/assets/logo-madrigal.png" alt="Madrigal — acasă" className="h-9 w-auto" />
          </a>
          <span className="truncate text-base font-semibold text-[#3A465C]">Hub Madrigal</span>
          <div className="flex items-center justify-self-end gap-2">
            {clopot}
            {nume && <span className="hidden max-w-[240px] truncate rounded-full bg-[#EEF2F5] px-3.5 py-2 text-[13px] font-bold text-[#3A465C] sm:inline-block">{nume}</span>}
            <button type="button" onClick={iesire} aria-label="Deconectare" title="Deconectare" className={`flex h-11 w-11 items-center justify-center rounded-[10px] text-[#3A465C] hover:bg-[#EEF2F5] ${FOCUS}`}>
              <Icon name="logout" size={20} />
            </button>
          </div>
        </div>

        <nav ref={nav} aria-label="Tool-uri" className="hidden grid-cols-[112px_minmax(0,1fr)_112px] items-center gap-3 border-b border-[#E4E8EC] px-4 py-2.5 md:px-8 sm:grid lg:grid-cols-[200px_minmax(0,1fr)_200px]">
          <div className="flex justify-start">
            <Legatura item={acasa} onNavigate={onNavigate} className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#2F5DA8] px-4 text-sm font-bold text-white no-underline hover:bg-[#234882] ${FOCUS}`}>
              <Icon name="home" strokeWidth={2} /> Acasă
            </Legatura>
          </div>
          {/* centrat prin margini automate: dacă nu încape, începe de la margine și se derulează */}
          <div className="flex min-w-0">
            <ul ref={lista} className={`m-0 mx-auto flex max-w-full list-none items-center ${hov?.sq ? 'gap-px' : mod === 2 ? 'gap-1' : 'gap-1.5'} ${anim ? 'transition-[gap] duration-200' : ''} p-0.5 [scrollbar-width:thin] ${deruleaza ? 'overflow-x-auto' : ''}`}>
              {tooluri.map((t) => {
                const aprins = t.key === activ
                const cuNume = mod === 0 || (mod === 1 && aprins)
                // Doar iconiță: la hover (sau focus cu tastatura) iconița se lățește animat și arată numele; vecinii fac loc
                // (se depărtează, iar dacă bara nu mai are loc liber se strâng puțin) — nimic nu e acoperit.
                const deschis = !cuNume && hov?.key === t.key
                const strans = !cuNume && !!hov && !deschis && hov.sq
                const latime = cuNume ? undefined : deschis ? hov.w : strans ? 26 : 40
                const pad = cuNume ? (mod === 0 ? 'px-4' : 'px-3') : deschis ? 'px-3' : strans ? 'px-[3px]' : 'px-[10px]'
                return (
                  <li key={t.key} ref={(el) => { lis.current[t.key] = el }} style={latime ? { width: latime } : undefined}
                    onMouseEnter={cuNume ? undefined : () => intra(t.key)} onMouseLeave={cuNume ? undefined : iese}
                    onFocus={cuNume ? undefined : () => intra(t.key)} onBlur={cuNume ? undefined : iese}
                    className={`shrink-0 ${cuNume ? '' : `h-11 ${anim ? 'transition-[width] duration-200 ease-out motion-reduce:transition-none' : ''}`}`}>
                    <Legatura item={{ ...t, curent: aprins }} onNavigate={onNavigate} titlu={t.label} className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full text-sm no-underline ${cuNume ? '' : `w-full overflow-hidden ${anim ? 'transition-[padding] duration-200 motion-reduce:transition-none' : ''}`} ${pad} ${aprins ? 'bg-[#E7EDF8] font-extrabold text-[#2F5DA8]' : `font-semibold text-[#3A465C] ${deschis ? 'bg-[#EEF2F5]' : 'hover:bg-[#EEF2F5]'}`} ${FOCUS}`}>
                      <Icon name={t.icon} strokeWidth={aprins ? 2.1 : 1.8} />
                      {cuNume ? <span>{t.label}</span> : <span aria-hidden="true" className={`shrink-0 transition-opacity duration-150 ${deschis ? 'opacity-100' : 'opacity-0'}`}>{t.label}</span>}
                    </Legatura>
                  </li>
                )
              })}
            </ul>
          </div>
          <MeniuGhid onGhid={onGhid} />
        </nav>
      </header>
      <BaraJos tooluri={tooluri} activ={activ} onNavigate={onNavigate} onGhid={onGhid} />
    </>
  )
}
