import { useEffect, useState } from 'react'
import Icon from './Icons'
import { GHID } from './tooluri'
import { prefetchTool } from './prefetch'
import { InchideLaInapoi } from './inapoi'

// Antetul comun al întregului Hub (același în Hub și în toate tool-urile).
//  • md și peste: meniu lateral antracit, fix în stânga. Tool-ul activ se extinde (accordion) și își arată
//    sub-paginile — acestea sunt desenate de <SidebarNav> al fiecărui tool, printr-un „portal" în locul #hub-subnav-slot.
//    Sub lista de tool-uri e locul #hub-extra-slot (ex.: „Evenimentele mele"); jos: Ghidul angajatului și Administrare Hub.
//  • deasupra conținutului: bară subțire cu clopoțel, numele și deconectarea.
//  • pe telefon: bară de jos (Acasă / Calendar / Tool-uri), ca înainte.
//
// props: clopot (opțional: clopoțelul de notificări), nume, tooluri (din construiesteTooluri), activ (cheia tool-ului curent; „acasa" pentru pagina de start),
//        onNavigate(view) — doar în Hub, ca paginile din Hub să se schimbe fără reîncărcare,
//        onGhid(key) — doar în Hub (deschide pop-up-ul); în rest se merge la Hub, la #ghid/<key>,
//        onSignOut, inainteDeIesire (opțional: funcție asincronă rulată chiar înainte de deconectare).

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#BDA167]'

function Legatura({ item, titlu, className, children, onNavigate, onDone }) {
  const intern = onNavigate && item.view
  if (intern) {
    return (
      <button type="button" aria-label={titlu} className={className} onClick={() => { onDone?.(); onNavigate(item.view) }} aria-current={item.curent ? 'page' : undefined}>
        {children}
      </button>
    )
  }
  return (
    <a href={item.href} aria-label={titlu} className={className} aria-current={item.curent ? 'page' : undefined} onClick={() => onDone?.()}
      onMouseEnter={() => prefetchTool(item.href)} onFocus={() => prefetchTool(item.href)} onTouchStart={() => prefetchTool(item.href)}>
      {children}
    </a>
  )
}


const ITEM = 'flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-[9px] text-left text-[13px] no-underline transition-colors'

function initiale(nume) {
  const p = (nume || '').trim().split(/\s+/).filter(Boolean)
  if (p.length === 0) return '?'
  return ((p[0][0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

function Ghid({ onGhid }) {
  const [deschis, setDeschis] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setDeschis((d) => !d)} aria-expanded={deschis} className={`${ITEM} text-[#CFCBC1] hover:bg-[#33363C] ${FOCUS}`}>
        <Icon name="book" size={16} />
        <span>Ghidul angajatului</span>
        <span className={`ml-auto text-[#8F8C85] transition-transform ${deschis ? 'rotate-180' : ''}`}><Icon name="chevron" size={13} /></span>
      </button>
      {deschis && (
        <div className="ml-[18px] mt-0.5 flex flex-col gap-0.5 border-l border-[#4E5053] pl-2.5">
          {GHID.map((c) =>
            onGhid ? (
              <button key={c.key} type="button" onClick={() => onGhid(c.key)} className={`${ITEM} !py-[7px] text-[#CFCBC1] hover:bg-[#33363C] ${FOCUS}`}>{c.label}</button>
            ) : (
              <a key={c.key} href={`/#ghid/${c.key}`} className={`${ITEM} !py-[7px] text-[#CFCBC1] hover:bg-[#33363C] ${FOCUS}`}>{c.label}</a>
            )
          )}
        </div>
      )}
    </div>
  )
}

function Meniu({ tooluri, activ, onNavigate, onGhid }) {
  const acasa = { href: '/', view: 'dashboard', curent: activ === 'acasa' }
  const sus = tooluri.filter((t) => t.key !== 'admin')
  const admin = tooluri.find((t) => t.key === 'admin')
  const link = (t) => {
    const aprins = t.key === activ
    return (
      <div key={t.key} className="flex flex-col [&:has(#hub-subnav-slot:not(:empty))>a]:!bg-transparent [&:has(#hub-subnav-slot:not(:empty))>button]:!bg-transparent [&:has(#hub-subnav-slot:not(:empty))_.chev-sub]:!inline-flex">
        <Legatura item={{ ...t, curent: aprins }} onNavigate={onNavigate} titlu={t.label} className={`${ITEM} ${FOCUS} ${aprins ? 'bg-[#3A3D44] font-medium text-white' : 'text-[#CFCBC1] hover:bg-[#33363C]'}`}>
          <Icon name={t.icon} size={16} strokeWidth={1.8} />
          <span>{t.label}</span>
          {/* săgeata apare doar dacă tool-ul chiar are sub-pagini în meniu (slot-ul nu e gol) */}
          {aprins && <span className="chev-sub ml-auto hidden text-[#8F8C85]"><Icon name="chevron" size={13} /></span>}
        </Legatura>
        {aprins && <div id="hub-subnav-slot" className="mb-1 ml-[18px] mt-0.5 border-l border-[#4E5053] pl-2.5 empty:hidden" />}
      </div>
    )
  }
  return (
    <aside aria-label="Meniul Hub-ului" className="fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col gap-0.5 overflow-y-auto bg-[#26282D] px-3 py-4 text-[#CFCBC1] md:flex">
      <a href="/" onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate('dashboard') } : undefined} className={`mb-5 block rounded-[7px] px-2 pb-1 pt-1 no-underline ${FOCUS}`}>
        {/* logo negru pe fundal transparent → alb pe meniul antracit */}
        <img src="/assets/logo-madrigal.png" alt="Corul Madrigal — Hub, acasă" className="h-auto w-[178px] [filter:brightness(0)_invert(1)]" />
      </a>
      <Legatura item={acasa} onNavigate={onNavigate} className={`${ITEM} ${FOCUS} ${activ === 'acasa' ? 'bg-[#3A3D44] font-medium text-white' : 'text-[#CFCBC1] hover:bg-[#33363C]'}`}>
        <Icon name="home" size={16} strokeWidth={1.8} /><span>Acasă</span>
      </Legatura>
      {sus.map(link)}
      <div id="hub-extra-slot" className="empty:hidden" />
      <div className="min-h-5 flex-1" />
      <Ghid onGhid={onGhid} />
      {admin && link(admin)}
    </aside>
  )
}

// Pe telefon bara de jos acoperă conținutul; lăsăm loc la finalul paginii.
function useLocBaraJos() {
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const aplica = () => { document.body.style.paddingBottom = mq.matches ? 'calc(72px + env(safe-area-inset-bottom, 0px))' : '' }
    aplica()
    mq.addEventListener('change', aplica)
    return () => { mq.removeEventListener('change', aplica); document.body.style.paddingBottom = '' }
  }, [])
}

function BaraJos({ tooluri, activ, onNavigate, onGhid }) {
  const [foaie, setFoaie] = useState(false)
  useLocBaraJos()
  const calendar = tooluri.find((t) => t.key === 'calendar')
  const item = 'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#6B6E75] no-underline'
  const aprins = '!font-semibold !text-[#26282D]'
  const acasa = { href: '/', view: 'dashboard', curent: activ === 'acasa' }
  return (
    <>
      <nav aria-label="Navigare" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#E5E6E8] bg-white px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-1.5 md:hidden">
        <Legatura item={acasa} onNavigate={onNavigate} className={`${item} ${activ === 'acasa' ? aprins : ''}`}><Icon name="home" size={22} />Acasă</Legatura>
        {calendar && <Legatura item={{ ...calendar, curent: activ === 'calendar' }} onNavigate={onNavigate} className={`${item} ${activ === 'calendar' ? aprins : ''}`}><Icon name="calendar" size={22} />Calendar</Legatura>}
        <button type="button" onClick={() => setFoaie(true)} className={item}><Icon name="grid" size={22} />Tool-uri</button>
      </nav>
      {foaie && (
        <div className="fixed inset-0 z-40 flex items-end bg-[#26282D]/45 md:hidden" onClick={() => setFoaie(false)}>
          <InchideLaInapoi onInchide={() => setFoaie(false)} />
          <div role="dialog" aria-modal="true" aria-label="Tool-uri" className="max-h-[80vh] w-full overflow-y-auto rounded-t-[14px] bg-white p-4 pb-[max(2rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#26282D]">Tool-uri</h2>
              <button type="button" onClick={() => setFoaie(false)} aria-label="Închide" className="flex h-11 w-11 items-center justify-center rounded-lg text-[#44464B]"><Icon name="close" size={22} /></button>
            </div>
            <div className="flex flex-col gap-2">
              {tooluri.map((t) => (
                <Legatura key={t.key} item={{ ...t, curent: t.key === activ }} onNavigate={onNavigate} onDone={() => setFoaie(false)} className={`flex min-h-[48px] items-center gap-3 rounded-[10px] px-4 text-[15px] no-underline ${t.key === activ ? 'bg-[#EEEFF1] font-semibold text-[#26282D]' : 'border border-[#E5E6E8] font-medium text-[#44464B]'}`}>
                  <Icon name={t.icon} size={20} />{t.label}
                </Legatura>
              ))}
            </div>
            <h3 className="mb-2 mt-5 text-xs font-medium uppercase tracking-wider text-[#6B6E75]">Ghidul angajatului</h3>
            <div className="flex flex-col gap-2">
              {GHID.map((c) =>
                onGhid ? (
                  <button key={c.key} type="button" onClick={() => { setFoaie(false); onGhid(c.key) }} className="flex min-h-[48px] items-center rounded-[10px] border border-[#E5E6E8] px-4 text-left text-[15px] font-medium text-[#26282D]">{c.label}</button>
                ) : (
                  <a key={c.key} href={`/#ghid/${c.key}`} className="flex min-h-[48px] items-center rounded-[10px] border border-[#E5E6E8] px-4 text-[15px] font-medium text-[#26282D] no-underline">{c.label}</a>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function HubHeader({ nume, tooluri, activ, onNavigate, onGhid, onSignOut, clopot, inainteDeIesire }) {
  async function iesire() {
    try { sessionStorage.removeItem('hub-meniu') } catch { /* ignorăm */ }
    try { if (inainteDeIesire) await inainteDeIesire() } catch { /* nu blocăm deconectarea */ }
    onSignOut()
  }
  // Pe ecrane late, conținutul paginii se mută la dreapta meniului fix.
  useEffect(() => {
    document.body.classList.add('hub-cu-meniu')
    try { sessionStorage.setItem('hub-meniu', '1') } catch { /* ignorăm */ }
    return () => document.body.classList.remove('hub-cu-meniu')
  }, [])
  return (
    <>
      <Meniu tooluri={tooluri} activ={activ} onNavigate={onNavigate} onGhid={onGhid} />
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#E8E9EB] bg-white px-4 md:justify-end md:px-8">
        <a href="/" onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate('dashboard') } : undefined} className="flex items-center gap-2 no-underline md:hidden">
          <img src="/assets/logo-madrigal.png" alt="Corul Madrigal — Hub, acasă" className="h-8 w-auto" />
        </a>
        <div className="flex items-center gap-2.5">
          {clopot}
          {nume && (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#E4E5E8] text-[11px] font-medium text-[#3A3D44]">{initiale(nume)}</span>
              <span className="hidden max-w-[240px] truncate text-[13px] font-medium text-[#26282D] sm:inline">{nume}</span>
            </span>
          )}
          <button type="button" onClick={iesire} aria-label="Deconectare" title="Deconectare" className={`flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5] ${FOCUS}`}>
            <Icon name="logout" size={16} />
          </button>
        </div>
      </header>
      <BaraJos tooluri={tooluri} activ={activ} onNavigate={onNavigate} onGhid={onGhid} />
    </>
  )
}
