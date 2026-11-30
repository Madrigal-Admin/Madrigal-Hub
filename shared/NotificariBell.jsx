import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from './Icons'

// Clopoțelul de notificări din antet (același în Hub și în toate tool-urile).
// Notificările le creează baza de date (migrarea 26); aici doar le afișăm, le marcăm citite și mergem la ce ne interesează.
// props: supabase — clientul aplicației; onLink(link) — opțional: întoarce true dacă linkul a fost tratat în aplicație (fără reîncărcare).

const LIMITA = 40
const PAUZA_MS = 60_000

const TIPURI = {
  task: { icon: 'user', culoare: 'bg-[#E7EDF8] text-[#2F5DA8]' },
  task_modificat: { icon: 'file', culoare: 'bg-[#E7EDF8] text-[#2F5DA8]' },
  comentariu: { icon: 'chat', culoare: 'bg-[#EDE7FB] text-[#5B3FA0]' },
  eveniment: { icon: 'calendar', culoare: 'bg-[#E1F2E8] text-[#1E6B43]' },
  reminder: { icon: 'clock', culoare: 'bg-[#FBEFCB] text-[#7A5200]' },
  status: { icon: 'check', culoare: 'bg-[#D8F0E3] text-[#1E6B43]' },
  hr: { icon: 'inbox', culoare: 'bg-[#FBE4E2] text-[#A32B25]' },
  info: { icon: 'bell', culoare: 'bg-[#EEF2F5] text-[#64707F]' },
}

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
  const radacina = useRef(null)

  const incarca = useCallback(async () => {
    const [l, n] = await Promise.all([
      supabase.from('notificari').select('id, tip, titlu, mesaj, link, citit, created_at').order('created_at', { ascending: false }).limit(LIMITA),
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

  useEffect(() => {
    if (!deschis) return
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

  async function deschide(n) {
    marcheazaCitit(n)
    setDeschis(false)
    if (!n.link) return
    if (onLink && onLink(n.link)) return
    window.location.href = n.link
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
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF2F5] text-[#64707F] transition hover:bg-[#E4E8EC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5DA8]"
      >
        <Icon name="bell" size={19} />
        {necitite > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#D23B33] px-1 text-[10.5px] font-bold leading-none text-white">
            {necitite > 99 ? '99+' : necitite}
          </span>
        )}
      </button>

      {deschis && (
        <div
          role="dialog"
          aria-label="Notificări"
          className="fixed inset-x-2 top-[68px] z-50 max-h-[78vh] overflow-hidden rounded-2xl border border-[#E4E8EC] bg-white shadow-[0_14px_36px_rgba(15,27,45,0.2)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[390px]"
        >
          <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
            <p className="text-[15px] font-bold text-[#0F1B2D]">Notificări</p>
            <button type="button" onClick={marcheazaTot} disabled={necitite === 0} className="text-xs font-semibold text-[#2F5DA8] hover:underline disabled:cursor-default disabled:text-[#9AA3B0] disabled:no-underline">
              Marchează tot ca citit
            </button>
          </div>
          <div className="flex gap-1.5 px-3 pb-2">
            {[[false, 'Toate'], [true, `Necitite${necitite ? ` · ${necitite}` : ''}`]].map(([val, et]) => (
              <button
                key={String(val)}
                type="button"
                aria-pressed={doarNecitite === val}
                onClick={() => setDoarNecitite(val)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${doarNecitite === val ? 'border-[#2F5DA8] bg-[#2F5DA8] text-white' : 'border-[#E4E8EC] text-[#64707F] hover:bg-[#F1F4F7]'}`}
              >
                {et}
              </button>
            ))}
          </div>

          <div className="max-h-[calc(78vh-130px)] overflow-y-auto">
            {afisate.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-[#64707F]">{doarNecitite ? 'Nu ai notificări necitite.' : 'Nu ai nicio notificare încă.'}</p>
            ) : (
              afisate.map((n) => {
                const g = grup(n.created_at)
                const antet = g !== ultimulGrup
                ultimulGrup = g
                const t = TIPURI[n.tip] || TIPURI.info
                return (
                  <div key={n.id}>
                    {antet && <p className="px-4 pb-1 pt-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#9AA3B0]">{g}</p>}
                    <button
                      type="button"
                      onClick={() => deschide(n)}
                      className={`relative flex w-full gap-3 border-t border-[#F0F2F5] px-4 py-2.5 pr-9 text-left transition hover:bg-[#F1F4F7] ${n.citit ? '' : 'bg-[#F3F7FC]'}`}
                    >
                      <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${t.culoare}`}><Icon name={t.icon} size={15} /></span>
                      <span className="min-w-0">
                        <span className={`block text-[12.5px] leading-snug text-[#0F1B2D] ${n.citit ? 'font-medium' : 'font-bold'}`}>{n.titlu}</span>
                        {n.mesaj && <span className="mt-0.5 block text-[12.5px] leading-snug text-[#64707F]">{n.mesaj}</span>}
                        <span className="mt-0.5 block text-[11px] text-[#9AA3B0]">{cand(n.created_at)}</span>
                      </span>
                      {!n.citit && <span className="absolute right-4 top-4 h-2 w-2 rounded-full bg-[#2F5DA8]" aria-label="necitită" />}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
