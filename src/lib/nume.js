// Numele afișat al unui profil: „Prenume Nume”. Conturile noi au doar numele scris la creare, în `nume`.
export const numeAfisat = (profil) => [profil?.prenume, profil?.nume].filter(Boolean).join(' ').trim()

export function initiale(profil, email = '') {
  const parti = numeAfisat(profil).split(/\s+/).filter(Boolean)
  const litere = parti.length > 1 ? parti[0][0] + parti[parti.length - 1][0] : (parti[0] || email || '?').slice(0, 2)
  return litere.toUpperCase()
}

// La primul formular: „Ana Ionescu” → prenume „Ana”, nume „Ionescu” (omul le poate corecta).
export function imparteNumele(complet) {
  const cuvinte = (complet || '').trim().split(/\s+/).filter(Boolean)
  if (cuvinte.length < 2) return { nume: cuvinte[0] || '', prenume: '' }
  return { prenume: cuvinte.slice(0, -1).join(' '), nume: cuvinte[cuvinte.length - 1] }
}
