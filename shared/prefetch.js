// Încălzește în avans un tool când treci cu mouse-ul peste legătura din meniu (sau o atingi / o focalizezi):
// descarcă pagina lui, apoi îi spune browserului să aducă și fișierele JS/CSS. La click, totul e deja în cache.
const facute = new Set()

export function prefetchTool(href) {
  if (!href || !href.startsWith('/') || href.startsWith('/?') || href === '/' || facute.has(href)) return
  // pagina curentă nu se prefetch-ează
  if (window.location.pathname.startsWith(href)) return
  facute.add(href)
  fetch(href, { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((html) => {
      const gasite = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))"/g)].map((m) => m[1])
      for (const url of gasite) {
        const l = document.createElement('link')
        if (url.endsWith('.js')) { l.rel = 'modulepreload' } else { l.rel = 'prefetch'; l.as = 'style' }
        l.href = url
        document.head.appendChild(l)
      }
    })
    .catch(() => { facute.delete(href) })
}
