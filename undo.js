import { useEffect, useState } from 'react'

// „Anulează" scurt, afișat jos în centru după o modificare din liste (status, editare directă, editare în masă, ștergere).
// - Modificările (status, câmpuri) se salvează imediat; „Anulează" rescrie valorile vechi.
// - Ștergerea se AMÂNĂ: taskul dispare din listă, dar se șterge de-adevăratelea abia când expiră mesajul
//   (sau când părăsești pagina). Dacă apeși „Anulează" înainte, nu se șterge nimic.
const DURATA = 6000
const ascultatori = new Set()
let stare = { toast: null, ascunse: new Set() }
let cronometru = null

function emite() { for (const f of ascultatori) f(stare) }
function seteaza(parte) { stare = { ...stare, ...parte }; emite() }

// Execută acum ștergerea în așteptare (dacă există) și curăță mesajul.
export async function finalizeaza() {
  clearTimeout(cronometru)
  const t = stare.toast
  seteaza({ toast: null })
  if (t?.comite) {
    try { await t.comite() } finally {
      const rest = new Set(stare.ascunse); t.ids.forEach((id) => rest.delete(id)); seteaza({ ascunse: rest })
    }
  }
}

// mesaj: text; anuleaza: async () => (eroare ''|text) — rescrie valorile vechi;
// comite (opțional): async — acțiunea amânată (ștergerea); ids (cu comite): taskurile ascunse până la final.
export function propune({ mesaj, anuleaza, comite = null, ids = [], dupa = null }) {
  if (stare.toast?.comite) finalizeaza() // o ștergere în așteptare se execută înainte de mesajul nou
  clearTimeout(cronometru)
  const toast = { cheie: Date.now() + Math.random(), mesaj, anuleaza, comite, ids, dupa, eroare: '' }
  const ascunse = new Set(stare.ascunse)
  if (comite) ids.forEach((id) => ascunse.add(id))
  seteaza({ toast, ascunse })
  cronometru = setTimeout(() => { finalizeaza().then(() => dupa?.()) }, DURATA)
}

export async function anuleaza() {
  const t = stare.toast
  if (!t) return
  clearTimeout(cronometru)
  if (t.comite) {
    // ștergerea nu s-a făcut încă: doar arătăm iar taskurile
    const rest = new Set(stare.ascunse); t.ids.forEach((id) => rest.delete(id))
    seteaza({ toast: null, ascunse: rest })
    t.dupa?.()
    return
  }
  const err = await t.anuleaza?.()
  if (err) { seteaza({ toast: { ...t, eroare: err } }); cronometru = setTimeout(() => seteaza({ toast: null }), DURATA); return }
  seteaza({ toast: null })
  t.dupa?.()
}

export function inchide() { clearTimeout(cronometru); if (stare.toast?.comite) finalizeaza(); else seteaza({ toast: null }) }

export function useUndo() {
  const [s, setS] = useState(stare)
  useEffect(() => { ascultatori.add(setS); setS(stare); return () => { ascultatori.delete(setS) } }, [])
  return s
}

// Taskurile ascunse temporar (șterse, dar cu „Anulează" încă posibil)
export const useAscunse = () => useUndo().ascunse
