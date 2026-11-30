// Service worker al Hub-ului Madrigal.
// Rol: DOAR notificări push. Nu păstrează nicio pagină în cache și nu intervine în încărcarea site-ului,
// deci după fiecare deploy toată lumea primește imediat versiunea nouă.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { mesaj: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(d.titlu || 'Hub Madrigal', {
        body: d.mesaj || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: d.id || undefined,
        lang: 'ro',
        data: { url: d.url || '/' },
      })
      if (typeof d.necitite === 'number' && self.navigator && 'setAppBadge' in self.navigator) {
        try { await self.navigator.setAppBadge(d.necitite) } catch { /* nu e esențial */ }
      }
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    (async () => {
      const ferestre = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const f of ferestre) {
        if (new URL(f.url).origin === self.location.origin) {
          await f.focus()
          f.postMessage({ tip: 'deschide-link', url })
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
