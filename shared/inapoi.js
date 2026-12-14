// Butonul „Back” al telefonului închide stratul deschis (listă, calendar, fereastră),
// în loc să părăsească pagina. Doar pe ecrane tactile; pe calculator nu schimbă nimic.
// Folosire: useInchideLaInapoi(deschis, () => setDeschis(false))
import { useEffect, useRef } from 'react'

export const esteTactil = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches

const stiva = []
let deIgnorat = 0
let ascult = false

function asculta() {
  if (ascult || typeof window === 'undefined') return
  ascult = true
  window.addEventListener('popstate', () => {
    if (deIgnorat > 0) { deIgnorat -= 1; return }
    const sus = stiva.pop()
    if (!sus) return
    sus.inchisDeInapoi = true
    sus.inchide()
    // dacă stratul a rămas deschis (ex. „Ai modificări nesalvate?” → Anulează), îi punem la loc intrarea
    setTimeout(() => {
      if (sus.demontat) return
      sus.inchisDeInapoi = false
      stiva.push(sus)
      try { window.history.pushState({ ...(window.history.state || {}), hubStrat: stiva.length }, '') } catch { /* ignorat */ }
    }, 50)
  })
}

export function useInchideLaInapoi(deschis, inchide) {
  const ref = useRef(inchide)
  ref.current = inchide
  useEffect(() => {
    if (!deschis || !esteTactil()) return undefined
    asculta()
    const strat = { inchide: () => ref.current?.() }
    stiva.push(strat)
    try { window.history.pushState({ ...(window.history.state || {}), hubStrat: stiva.length }, '') } catch { /* ignorat */ }
    return () => {
      strat.demontat = true
      if (strat.inchisDeInapoi) return
      const i = stiva.indexOf(strat)
      if (i < 0) return
      stiva.splice(i, 1)
      // stratul s-a închis din interfață: scoatem intrarea noastră din istoric
      deIgnorat += 1
      try { window.history.back() } catch { deIgnorat -= 1 }
    }
  }, [deschis])
}

// Varianta componentă, pentru ferestre afișate condiționat: {deschis && <div …><InchideLaInapoi onInchide={…} /> …</div>}
export function InchideLaInapoi({ onInchide }) {
  useInchideLaInapoi(true, onInchide)
  return null
}
