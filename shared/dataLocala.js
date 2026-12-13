// Data calendaristică după ceasul LOCAL (ora României), ca text ISO „aaaa-ll-zz”.
// Nu folosiți `new Date().toISOString().slice(0, 10)` pentru „azi”: aceea e data în UTC,
// iar între 00:00 și 02:00/03:00 (ora României) dă ziua de ieri.
const pad = (n) => String(n).padStart(2, '0')

export function isoLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const aziIso = () => isoLocal(new Date())
