// Persoane afișate compact: avatar cu inițiale + nume scurt („Nume P.").
// În baza de date numele sunt în forma „Nume Prenume ..." (ex.: „Niculae Cătălin Andrei").
export function parti(nume) {
  return (nume || '').trim().split(/\s+/).filter(Boolean)
}

export function initiale(nume) {
  const p = parti(nume)
  if (p.length === 0) return '?'
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase()
  return (p[1][0] + p[0][0]).toUpperCase()
}

export function numeScurt(nume) {
  const p = parti(nume)
  if (p.length <= 1) return p[0] || ''
  return `${p[0]} ${p[1][0].toUpperCase()}.`
}

// „Cătălin N." (primul prenume + inițiala numelui). În baza de date numele e „NUME Prenume1 Prenume2".
export function numeAfisat(nume) {
  const p = parti(nume)
  if (p.length <= 1) return p[0] || ''
  return `${p[1]} ${p[0][0].toUpperCase()}.`
}

export function Avatar({ nume, marime = 22 }) {
  return (
    <span
      title={nume}
      aria-label={nume}
      style={{ width: marime, height: marime, fontSize: Math.round(marime * 0.41), flex: `0 0 ${marime}px` }}
      className="inline-flex items-center justify-center rounded-full bg-[#E4E5E8] font-medium text-[#3A3D44]"
    >
      {initiale(nume)}
    </span>
  )
}
