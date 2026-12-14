import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icons'
import {
  activeaza, dezactiveaza, esteIOS, esteInstalata, inregistreazaSW, instaleaza, laSchimbareInstalare,
  poateInstala, seteazaInsigna, sincronizeaza, stareDispozitiv, suportPush,
} from './push'
import { InchideLaInapoi } from './inapoi'

// Clopoțelul de notificări din antet (același în Hub și în toate tool-urile).
// Notificările le creează baza de date (migrarea 26); aici doar le afișăm, le marcăm citite și mergem la ce ne interesează.
// props: supabase — clientul aplicației; onLink(link) — opțional: întoarce true dacă linkul a fost tratat în aplicație (fără reîncărcare).

const LIMITA = 40
const PAUZA_MS = 60_000

const TIPURI = {
  task: { icon: 'user', culoare: 'bg-[#EEEFF1] text-[#26282D]' },
  task_modificat: { icon: 'file', culoare: 'bg-[#EEEFF1] text-[#26282D]' },
  comentariu: { icon: 'chat', culoare: 'bg-[#EDE7FB] text-[#5B3FA0]' },
  eveniment: { icon: 'calendar', culoare: 'bg-[#E1F2E8] text-[#1E6B43]' },
  reminder: { icon: 'clock', culoare: 'bg-[#FBEFCB] text-[#7A5200]' },
  intarziat: { icon: 'clock', culoare: 'bg-[#FBE4E2] text-[#A32B25]' },
  status: { icon: 'check', culoare: 'bg-[#D8F0E3] text-[#1E6B43]' },
  hr: { icon: 'inbox', culoare: 'bg-[#FBE4E2] text-[#A32B25]' },
  info: { icon: 'bell', culoare: 'bg-[#EEEFF1] text-[#6B6E75]' },
}

// Ce tipuri de notificări pot fi oprite ca push (clopoțelul le arată oricum pe toate).
const TIPURI_PUSH = [
  ['task', 'Taskuri primite sau asignate mie'],
  ['task_modificat', 'Modificări la taskurile mele'],
  ['comentariu', 'Comentarii și mențiuni'],
  ['eveniment', 'Evenimente noi în calendar'],
  ['reminder', 'Remindere pentru evenimentele la care sunt PM'],
  ['intarziat', 'Taskuri întârziate (o dată pe zi, luni–vineri)'],
  ['status', 'Schimbări de status la cererile și rapoartele mele'],
  ['hr', 'Cereri noi la HR (doar pentru adminii HR)'],
]

const ZILE_MARI = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
const ORA = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' })
const ZI_CHEIE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }) // 2026-11-30

function grup(iso) {
  const d = new Date(iso)
  const azi = ZI_CHEIE.format(new Date())
  const ieri = ZI_CHEIE.format(new Date(Date.now() - 86_400_000))
  const k = ZI_CHEIE.format(d)
  if (k === azi) return 'Azi'
  if (k === ieri) return 'Ieri'
  return ZILE_MARI.format(d)
}

function cand(iso) {
  const d = new Date(iso)
  const min = Math.round((Date.now() - d.getTime()) / 60_000)
  if (min < 1) return 'acum'
  if (min < 60) return `acum ${min} min`
  if (min < 60 * 12) return `acum ${Math.round(min / 60)} h`
  return ORA.format(d)
}

export default function NotificariBell({ supabase, onLink }) {
  const [deschis, setDeschis] = useState(false)
  const [lista, setLista] = useState([])
  const [necitite, setNecitite] = useState(0)
  const [doarNecitite, setDoarNecitite] = useState(false)
  const [indisponibil, setIndisponibil] = useState(false) // tabelul nu există încă (migrarea 26 nerulată): ascundem clopoțelul
  const [vedere, setVedere] = useState('lista') // 'lista' | 'setari'
  const [fereastra, setFereastra] = useState(false) // fereastra de invitație la activarea notificărilor
  const [push, setPush] = useState({ suport: false, permisiune: 'default', abonat: false, configurat: false, incarcat: false })
  const [oprite, setOprite] = useState([])
  const [ocupat, setOcupat] = useState(false)
  const [mesajPush, setMesajPush] = useState('')
  const [, reRandare] = useState(0)
  const radacina = useRef(null)
  const onLinkRef = useRef(onLink)
  onLinkRef.current = onLink

  const incarca = useCallback(async () => {
    const [l, n] = await Promise.all([
      supabase.from('notificari').select('id, tip, titlu, mesaj, link, cheie, citit, created_at').order('created_at', { ascending: false }).limit(LIMITA),
      supabase.from('notificari').select('id', { count: 'exact', head: true }).eq('citit', false),
    ])
    if (l.error) { setIndisponibil(true); return }
    setIndisponibil(false)
    setLista(l.data || [])
    setNecitite(n.count ?? (l.data || []).filter((x) => !x.citit).length)
  }, [supabase])

  // Remindere (o dată pe zi / sesiune), apoi încărcare; reîmprospătare din minut în minut cât fila e vizibilă.
  useEffect(() => {
    let oprit = false
    ;(async () => {
      const azi = ZI_CHEIE.format(new Date())
      let deja = false
      try { deja = sessionStorage.getItem('notif-remindere') === azi } catch { /* fără cache */ }
      if (!deja) {
        const { error } = await supabase.rpc('notificari_genereaza_remindere')
        if (!error) { try { sessionStorage.setItem('notif-remindere', azi) } catch { /* ok */ } }
      }
      if (!oprit) incarca()
    })()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') incarca() }, PAUZA_MS)
    const laVizibil = () => { if (document.visibilityState === 'visible') incarca() }
    document.addEventListener('visibilitychange', laVizibil)
    return () => { oprit = true; clearInterval(timer); document.removeEventListener('visibilitychange', laVizibil) }
  }, [supabase, incarca])

  // Aplicație instalabilă + push: service worker, starea dispozitivului, preferințe.
  const incarcaPush = useCallback(async () => {
    const stare = await stareDispozitiv()
    let configurat = false
    try { configurat = sessionStorage.getItem('push-cfg') === '1' } catch { /* ok */ }
    if (!configurat) {
      const { data } = await supabase.rpc('push_cheie_publica')
      configurat = !!data
      if (configurat) { try { sessionStorage.setItem('push-cfg', '1') } catch { /* ok */ } }
    }
    setPush({ ...stare, configurat, incarcat: true })
    const { data: pref } = await supabase.from('push_preferinte').select('tipuri_oprite').maybeSingle()
    setOprite(pref?.tipuri_oprite || [])
  }, [supabase])

  useEffect(() => {
    let oprit = false
    ;(async () => {
      await inregistreazaSW()
      await sincronizeaza(supabase)
      if (!oprit) incarcaPush()
    })()
    const dezabon = laSchimbareInstalare(() => reRandare((x) => x + 1))
    // click pe o notificare push cât aplicația e deja deschisă: service worker-ul ne trimite linkul
    const laMesaj = (e) => {
      if (e.data?.tip !== 'deschide-link' || !e.data.url) return
      if (onLinkRef.current && onLinkRef.current(e.data.url)) return
      window.location.href = e.data.url
    }
    navigator.serviceWorker?.addEventListener('message', laMesaj)
    return () => { oprit = true; dezabon(); navigator.serviceWorker?.removeEventListener('message', laMesaj) }
  }, [supabase, incarcaPush])

  // Invitația de a activa notificările: o dată pe sesiune, la cel mult 7 zile după un „Nu acum”, doar dacă are sens.
  useEffect(() => {
    if (!push.incarcat || !push.configurat || push.abonat) return undefined
    const poate = push.suport ? push.permisiune === 'default' : esteIOS() && !esteInstalata()
    if (!poate) return undefined
    try {
      if (Date.now() - Number(localStorage.getItem('push-amanat') || 0) < 7 * 86_400_000) return undefined
      if (sessionStorage.getItem('push-fereastra') === '1') return undefined
    } catch { /* fără stocare: o arătăm */ }
    const t = setTimeout(() => {
      setFereastra(true)
      try { sessionStorage.setItem('push-fereastra', '1') } catch { /* ok */ }
    }, 1500)
    return () => clearTimeout(t)
  }, [push])

  useEffect(() => { if (push.abonat) setFereastra(false) }, [push.abonat])

  function inchideFereastra(amana) {
    setFereastra(false)
    setMesajPush('')
    if (amana) { try { localStorage.setItem('push-amanat', String(Date.now())) } catch { /* ok */ } }
  }

  // Numărul de pe pictograma aplicației instalate
  useEffect(() => { seteazaInsigna(necitite) }, [necitite])

  async function pornestePush() {
    setOcupat(true); setMesajPush('')
    try {
      await activeaza(supabase)
      setMesajPush('Notificările sunt active pe acest dispozitiv.')
    } catch (e) {
      setMesajPush(e.cod === 'amanat'
        ? 'Nu ai ales încă. Poți activa notificările oricând din rotița clopoțelului.'
        : e.cod === 'refuzat'
        ? 'Notificările sunt blocate în browser. Le poți permite din setările site-ului (lacătul de lângă adresă), apoi încearcă din nou.'
        : e.cod === 'nu_configurat' ? 'Notificările push nu sunt configurate încă pe server.' : 'Nu am putut activa notificările. Încearcă din nou.')
    }
    await incarcaPush()
    setOcupat(false)
  }

  async function activeazaDinFereastra() {
    await pornestePush()
    // dacă s-a activat, fereastra se închide singură (vezi condiția de afișare); dacă a fost refuzat, rămâne mesajul
  }

  async function oprestePush() {
    setOcupat(true); setMesajPush('')
    try { await dezactiveaza(supabase); setMesajPush('Notificările au fost oprite pe acest dispozitiv.') } catch { setMesajPush('Nu am putut opri notificările.') }
    await incarcaPush()
    setOcupat(false)
  }

  async function comutaTip(tip) {
    const nou = oprite.includes(tip) ? oprite.filter((t) => t !== tip) : [...oprite, tip]
    setOprite(nou)
    const { error } = await supabase.rpc('push_seteaza_preferinte', { p_oprite: nou })
    if (error) { setMesajPush('Nu am putut salva preferința.'); incarcaPush() }
  }

  useEffect(() => {
    if (!deschis) { setVedere('lista'); return }
    incarca()
    const afara = (e) => { if (radacina.current && !radacina.current.contains(e.target)) setDeschis(false) }
    const tasta = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', tasta)
    return () => { document.removeEventListener('mousedown', afara); document.removeEventListener('keydown', tasta) }
  }, [deschis, incarca])

  async function marcheazaCitit(n) {
    if (n.citit) return
    setLista((p) => p.map((x) => (x.id === n.id ? { ...x, citit: true } : x)))
    setNecitite((c) => Math.max(0, c - 1))
    await supabase.from('notificari').update({ citit: true }).eq('id', n.id)
  }

  async function marcheazaTot() {
    setLista((p) => p.map((x) => ({ ...x, citit: true })))
    setNecitite(0)
    await supabase.from('notificari').update({ citit: true }).eq('citit', false)
  }

  // Notificările despre un eveniment (eveniment nou, PM alocat, reminder) duceau doar la „Calendar".
  // Id-ul evenimentului e în `cheie` (ev:<id>, pm:<id>:<angajat>, rem:<id>:<zile>): îl adăugăm la link ca să se deschidă chiar evenimentul.
  function linkulNotificarii(n) {
    if (n.link === '/?view=calendar') {
      const m = /^(?:ev|pm|rem):([0-9a-f-]{36})/i.exec(n.cheie || '')
      if (m) return `/?view=calendar&ev=${m[1]}`
    }
    return n.link
  }

  async function deschide(n) {
    marcheazaCitit(n)
    setDeschis(false)
    const link = linkulNotificarii(n)
    if (!link) return
    if (onLink && onLink(link)) return
    window.location.href = link
  }

  if (indisponibil) return null

  const afisate = doarNecitite ? lista.filter((x) => !x.citit) : lista
  let ultimulGrup = null

  return (
    <div ref={radacina} className="relative">
      <button
        type="button"
        onClick={() => setDeschis((d) => !d)}
        aria-label={necitite > 0 ? `Notificări, ${necitite} necitite` : 'Notificări'}
        aria-expanded={deschis}
        aria-haspopup="dialog"
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#EEEFF1] text-[#6B6E75] transition hover:bg-[#E5E6E8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#26282D]"
      >
        <Icon name="bell" size={19} />
        {necitite > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#C4352B] px-1 text-[10.5px] font-bold leading-none text-white">
            {necitite > 99 ? '99+' : necitite}
          </span>
        )}
      </button>

      {deschis && (
        <div
          role="dialog"
          aria-label="Notificări"
          className="fixed inset-x-2 top-[68px] z-50 max-h-[78vh] overflow-hidden rounded-2xl border border-[#E5E6E8] bg-white shadow-[0_14px_36px_rgba(15,27,45,0.2)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[390px]"
        >
          <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
            <p className="text-[13px] font-bold text-[#26282D]">{vedere === 'setari' ? 'Notificări pe acest dispozitiv' : 'Notificări'}</p>
            <div className="flex items-center gap-1">
              {vedere === 'lista' && (
                <button type="button" onClick={marcheazaTot} disabled={necitite === 0} className="text-xs font-semibold text-[#26282D] hover:underline disabled:cursor-default disabled:text-[#767A82] disabled:no-underline">
                  Marchează tot ca citit
                </button>
              )}
              <button
                type="button"
                onClick={() => setVedere((v) => (v === 'setari' ? 'lista' : 'setari'))}
                aria-label={vedere === 'setari' ? 'Înapoi la notificări' : 'Setări notificări'}
                title={vedere === 'setari' ? 'Înapoi la notificări' : 'Setări notificări'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#6B6E75] hover:bg-[#F4F4F5]"
              >
                <Icon name={vedere === 'setari' ? 'back' : 'settings'} size={15} />
              </button>
            </div>
          </div>

          {vedere === 'setari' ? (
            <div className="max-h-[calc(78vh-70px)] overflow-y-auto px-4 pb-4 text-[13px] text-[#26282D]">
              <SetariPush
                push={push}
                oprite={oprite}
                ocupat={ocupat}
                mesaj={mesajPush}
                onPorneste={pornestePush}
                onOpreste={oprestePush}
                onComuta={comutaTip}
              />
            </div>
          ) : (
            <>
              <div className="flex gap-1.5 px-3 pb-2">
                {[[false, 'Toate'], [true, `Necitite${necitite ? ` · ${necitite}` : ''}`]].map(([val, et]) => (
                  <button
                    key={String(val)}
                    type="button"
                    aria-pressed={doarNecitite === val}
                    onClick={() => setDoarNecitite(val)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${doarNecitite === val ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#E5E6E8] text-[#6B6E75] hover:bg-[#F4F4F5]'}`}
                  >
                    {et}
                  </button>
                ))}
              </div>

              <div className="max-h-[calc(78vh-130px)] overflow-y-auto">
                {afisate.length === 0 ? (
                  <p className="px-4 py-10 text-center text-sm text-[#6B6E75]">{doarNecitite ? 'Nu ai notificări necitite.' : 'Nu ai nicio notificare încă.'}</p>
                ) : (
                  afisate.map((n) => {
                    const g = grup(n.created_at)
                    const antet = g !== ultimulGrup
                    ultimulGrup = g
                    const t = TIPURI[n.tip] || TIPURI.info
                    return (
                      <div key={n.id}>
                        {antet && <p className="px-4 pb-1 pt-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#767A82]">{g}</p>}
                        <button
                          type="button"
                          onClick={() => deschide(n)}
                          className={`relative flex w-full gap-3 border-t border-[#F0F2F5] px-4 py-2.5 pr-9 text-left transition hover:bg-[#F4F4F5] ${n.citit ? '' : 'bg-[#F4F4F5]'}`}
                        >
                          <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${t.culoare}`}><Icon name={t.icon} size={15} /></span>
                          <span className="min-w-0">
                            <span className={`block text-[12.5px] leading-snug text-[#26282D] ${n.citit ? 'font-medium' : 'font-bold'}`}>{n.titlu}</span>
                            {n.mesaj && <span className="mt-0.5 block text-[12.5px] leading-snug text-[#6B6E75]">{n.mesaj}</span>}
                            <span className="mt-0.5 block text-[11px] text-[#767A82]">{cand(n.created_at)}</span>
                          </span>
                          {!n.citit && <span className="absolute right-4 top-4 h-2 w-2 rounded-full bg-[#26282D]" aria-label="necitită" />}
                        </button>
                      </div>
                    )
                  })
                )}
              </div>

              {push.incarcat && push.configurat && !push.abonat && (push.suport ? push.permisiune !== 'denied' : esteIOS() || poateInstala()) && (
                <button type="button" onClick={() => setVedere('setari')} className="flex w-full items-center gap-2 border-t border-[#E5E6E8] bg-[#F8F8F9] px-4 py-2.5 text-left text-xs font-semibold text-[#26282D] hover:bg-[#F4F4F5]">
                  <Icon name="bell" size={14} /> Primește notificările și pe telefon sau calculator
                </button>
              )}
            </>
          )}
        </div>
      )}

      {fereastra && !push.abonat && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onKeyDown={(e) => e.key === 'Escape' && inchideFereastra(true)}>
          <InchideLaInapoi onInchide={() => inchideFereastra(true)} />
          <div role="dialog" aria-modal="true" aria-labelledby="push-titlu" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_20px_50px_rgba(15,27,45,0.3)]">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#EEEFF1] text-[#26282D]"><Icon name="bell" size={22} /></span>
            <h2 id="push-titlu" className="text-lg font-bold text-[#26282D]">Primește notificările și când aplicația e închisă</h2>
            {push.suport ? (
              <>
                <p className="mt-2 text-sm leading-relaxed text-[#44464B]">Te anunțăm imediat când primești un task, când se schimbă statusul unei cereri sau când se apropie un eveniment, ca la o aplicație de mesagerie. Poți alege oricând ce primești, din rotița clopoțelului.</p>
                {mesajPush && <p className="mt-3 rounded-xl bg-[#F4F4F5] px-3 py-2 text-[13px] text-[#44464B]" role="status">{mesajPush}</p>}
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => inchideFereastra(true)} className="rounded-[7px] border border-[#E5E6E8] px-4 py-2 text-sm font-bold text-[#26282D] hover:bg-[#F4F4F5]">{mesajPush ? 'Închide' : 'Nu acum'}</button>
                  {!mesajPush && <button type="button" autoFocus onClick={activeazaDinFereastra} disabled={ocupat} className="rounded-[7px] bg-[#26282D] px-4 py-2 text-sm font-bold text-white hover:bg-[#3A3D44] disabled:opacity-60">{ocupat ? 'Se activează…' : 'Activează notificările'}</button>}
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-[#44464B]">Pe iPhone, notificările funcționează după ce adaugi aplicația pe ecranul principal:</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[#44464B]">
                  <li>Deschide acest site în <b>Safari</b>.</li>
                  <li>Apasă <b>Partajează</b> (pătratul cu săgeată în sus).</li>
                  <li>Alege <b>Adaugă pe ecranul principal</b>, apoi <b>Adaugă</b>.</li>
                  <li>Deschide <b>Hub Madrigal</b> de pe ecranul principal; acolo te vom invita să activezi notificările.</li>
                </ol>
                <p className="mt-2 text-xs text-[#6B6E75]">Necesită iOS 16.4 sau mai nou.</p>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => inchideFereastra(true)} className="rounded-[7px] border border-[#E5E6E8] px-4 py-2 text-sm font-bold text-[#26282D] hover:bg-[#F4F4F5]">Nu acum</button>
                  <button type="button" autoFocus onClick={() => inchideFereastra(true)} className="rounded-[7px] bg-[#26282D] px-4 py-2 text-sm font-bold text-white hover:bg-[#3A3D44]">Am înțeles</button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

// Panoul „Notificări pe acest dispozitiv": instalare, activare, ce tipuri primești.
function SetariPush({ push, oprite, ocupat, mesaj, onPorneste, onOpreste, onComuta }) {
  const ios = esteIOS()
  const instalata = esteInstalata()
  const buton = 'rounded-[7px] bg-[#26282D] px-3.5 py-2 text-[13px] font-bold text-white hover:bg-[#3A3D44] disabled:opacity-60'
  const secundar = 'rounded-[7px] border border-[#E5E6E8] px-3.5 py-2 text-[13px] font-bold text-[#26282D] hover:bg-[#F4F4F5] disabled:opacity-60'

  if (!push.incarcat) return <p className="py-6 text-center text-[#6B6E75]">Se încarcă…</p>

  return (
    <div className="space-y-4">
      {!push.configurat && <p className="rounded-xl bg-[#FBEFCB] px-3 py-2 text-[12.5px] text-[#7A5200]">Notificările pe telefon și calculator nu sunt încă pornite pe server. Clopoțelul funcționează normal.</p>}

      {push.configurat && (
        <section className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#767A82]">Acest dispozitiv</p>
          {push.abonat ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-[#1E6B43]"><Icon name="check" size={15} /> Notificările sunt active</p>
              <button type="button" onClick={onOpreste} disabled={ocupat} className={secundar}>Oprește pe acest dispozitiv</button>
            </>
          ) : !push.suport ? (
            ios && !instalata ? (
              <div className="space-y-1.5 text-[#44464B]">
                <p className="font-semibold text-[#26282D]">Pe iPhone, mai întâi adaugă aplicația pe ecranul principal:</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Deschide acest site în <b>Safari</b>.</li>
                  <li>Apasă butonul <b>Partajează</b> (pătratul cu săgeată în sus).</li>
                  <li>Alege <b>Adaugă pe ecranul principal</b>, apoi <b>Adaugă</b>.</li>
                  <li>Deschide <b>Hub Madrigal</b> de pe ecranul principal și revino aici ca să activezi notificările.</li>
                </ol>
                <p className="text-[12px] text-[#6B6E75]">Necesită iOS 16.4 sau mai nou.</p>
              </div>
            ) : (
              <p className="text-[#6B6E75]">Acest browser nu suportă notificările push. Încearcă Chrome, Edge sau Safari actualizat.</p>
            )
          ) : push.permisiune === 'denied' ? (
            <p className="rounded-xl bg-[#FBE4E2] px-3 py-2 text-[12.5px] text-[#A32B25]">Notificările sunt blocate în browser. Apasă lacătul de lângă adresa site-ului, permite <b>Notificări</b>, apoi reîncarcă pagina.</p>
          ) : (
            <>
              <p className="text-[#44464B]">Primești notificările și când aplicația nu e deschisă, ca la orice aplicație de mesagerie.</p>
              <button type="button" onClick={onPorneste} disabled={ocupat} className={buton}>{ocupat ? 'Se activează…' : 'Activează notificările'}</button>
            </>
          )}
          {mesaj && <p className="text-[12.5px] text-[#44464B]" role="status">{mesaj}</p>}
        </section>
      )}

      {push.configurat && !instalata && !ios && poateInstala() && (
        <section className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#767A82]">Aplicația</p>
          <p className="text-[#44464B]">Instalează Hub Madrigal ca aplicație, cu pictogramă proprie și fereastră separată.</p>
          <button type="button" onClick={() => instaleaza()} className={secundar}>Instalează aplicația</button>
        </section>
      )}

      {push.configurat && (
        <section className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#767A82]">Ce primești ca notificare</p>
          <p className="text-[12px] text-[#6B6E75]">Clopoțelul le arată oricum pe toate. Aici alegi doar ce apare și pe telefon sau calculator.</p>
          {TIPURI_PUSH.map(([tip, eticheta]) => (
            <label key={tip} className="flex cursor-pointer items-start gap-2.5 py-0.5">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#26282D]" checked={!oprite.includes(tip)} onChange={() => onComuta(tip)} />
              <span>{eticheta}</span>
            </label>
          ))}
        </section>
      )}
    </div>
  )
}
