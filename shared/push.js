// Ajutoare pentru notificările push (același cod în Hub și în toate tool-urile).
// Totul degradează frumos: dacă browserul nu are suport sau push-ul nu e configurat, clopoțelul funcționează ca până acum.
//
// Fluxul: service worker (/sw.js) → permisiune → abonare la serviciul de push al browserului → salvare în baza de date
// (funcția push_inregistreaza). Trimiterea o face serverul (migrarea 27 + funcția Netlify push-notificare).

export const suportPush = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const esteIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export const esteInstalata = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

// Evenimentul „poți instala aplicația" (Chrome / Edge / Android) apare o singură dată; îl păstrăm pentru butonul „Instalează".
let promptInstalare = null
const ascultatoriInstalare = new Set()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    promptInstalare = e
    ascultatoriInstalare.forEach((f) => f())
  })
  window.addEventListener('appinstalled', () => {
    promptInstalare = null
    ascultatoriInstalare.forEach((f) => f())
  })
}
export const poateInstala = () => !!promptInstalare
export const laSchimbareInstalare = (f) => { ascultatoriInstalare.add(f); return () => ascultatoriInstalare.delete(f) }
export async function instaleaza() {
  if (!promptInstalare) return false
  promptInstalare.prompt()
  const r = await promptInstalare.userChoice
  promptInstalare = null
  ascultatoriInstalare.forEach((f) => f())
  return r.outcome === 'accepted'
}

export async function inregistreazaSW() {
  if (!('serviceWorker' in navigator)) return null
  try {
    return await navigator.serviceWorker.register('/sw.js')
  } catch {
    return null
  }
}

function cheieAplicatie(b64u) {
  const pad = '='.repeat((4 - (b64u.length % 4)) % 4)
  const b64 = (b64u + pad).replace(/-/g, '+').replace(/_/g, '/')
  const brut = atob(b64)
  return Uint8Array.from(brut, (c) => c.charCodeAt(0))
}

const egale = (a, b) => !!a && !!b && a.byteLength === b.byteLength && new Uint8Array(a).every((v, i) => v === b[i])

function numeDispozitiv() {
  const ua = navigator.userAgent
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Necunoscut'
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${br} · ${os}${esteInstalata() ? ' · aplicație' : ''}`
}

async function abonareCurenta() {
  const reg = await navigator.serviceWorker.ready
  return { reg, sub: await reg.pushManager.getSubscription() }
}

// Starea dispozitivului acesta: { suport, permisiune: 'default'|'granted'|'denied', abonat }
export async function stareDispozitiv() {
  if (!suportPush()) return { suport: false, permisiune: 'default', abonat: false }
  let abonat = false
  try {
    const { sub } = await abonareCurenta()
    abonat = !!sub && Notification.permission === 'granted'
  } catch { /* fără service worker */ }
  return { suport: true, permisiune: Notification.permission, abonat }
}

// Activează notificările pe acest dispozitiv. Aruncă Error cu `cod`: 'refuzat' | 'amanat' | 'nu_configurat' | 'esuat'.
export async function activeaza(supabase) {
  const eroare = (cod, mesaj) => Object.assign(new Error(mesaj), { cod })
  if (!suportPush()) throw eroare('esuat', 'Acest browser nu suportă notificările push.')
  const { data: cheie } = await supabase.rpc('push_cheie_publica')
  if (!cheie) throw eroare('nu_configurat', 'Notificările push nu sunt configurate încă pe server.')
  const permisiune = await Notification.requestPermission()
  if (permisiune === 'default') throw eroare('amanat', 'Nu ai ales încă.')
  if (permisiune !== 'granted') throw eroare('refuzat', 'Permisiunea pentru notificări nu a fost acordată.')
  const { reg, sub: existenta } = await abonareCurenta()
  const cheieBin = cheieAplicatie(cheie)
  let sub = existenta
  if (sub && !egale(sub.options?.applicationServerKey, cheieBin)) { await sub.unsubscribe(); sub = null } // chei schimbate pe server
  try {
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cheieBin })
  } catch (e) {
    throw eroare('esuat', e?.message || 'Abonarea a eșuat.')
  }
  await salveaza(supabase, sub)
}

async function salveaza(supabase, sub) {
  const j = sub.toJSON()
  const { error } = await supabase.rpc('push_inregistreaza', {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_dispozitiv: numeDispozitiv(),
  })
  if (error) throw Object.assign(new Error(error.message), { cod: 'esuat' })
}

export async function dezactiveaza(supabase) {
  const { sub } = await abonareCurenta()
  if (!sub) return
  await supabase.rpc('push_dezabonare', { p_endpoint: sub.endpoint })
  await sub.unsubscribe()
}

// La fiecare autentificare: dacă browserul e deja abonat, abonarea trece pe contul curent
// (același calculator poate fi folosit de mai mulți oameni, pe rând). O dată pe sesiune.
export async function sincronizeaza(supabase) {
  if (!suportPush() || Notification.permission !== 'granted') return
  try {
    if (sessionStorage.getItem('push-sync') === '1') return
  } catch { /* fără sessionStorage */ }
  try {
    const { sub } = await abonareCurenta()
    if (!sub) return
    await salveaza(supabase, sub)
    try { sessionStorage.setItem('push-sync', '1') } catch { /* ok */ }
  } catch { /* nu e grav: se reîncearcă la următoarea deschidere */ }
}

// Chiar înainte de deconectare: dispozitivul nu mai primește notificările acestui cont.
// Abonarea din browser rămâne; la următoarea autentificare, `sincronizeaza` o leagă din nou.
export async function detaseazaLaIesire(supabase) {
  try { sessionStorage.removeItem('push-sync') } catch { /* ok */ }
  if (!suportPush()) return
  try {
    const { sub } = await abonareCurenta()
    if (sub) await supabase.rpc('push_dezabonare', { p_endpoint: sub.endpoint })
  } catch { /* nu blocăm deconectarea */ }
}

// Numărul de pe pictograma aplicației instalate (acolo unde sistemul permite).
export function seteazaInsigna(n) {
  try {
    if (!('setAppBadge' in navigator)) return
    if (n > 0) navigator.setAppBadge(n)
    else navigator.clearAppBadge?.()
  } catch { /* nu e esențial */ }
}
