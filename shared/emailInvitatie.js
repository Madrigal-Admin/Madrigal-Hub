// Compunerea e-mailului de invitație. Folosit de DOUĂ ori, ca să arate la fel peste tot:
//   - aplicația Invitații (previzualizarea per persoană)
//   - funcția Netlify send-brevo (e-mailul care pleacă efectiv)
// Funcții pure, fără React și fără acces la rețea.

export const CAMPURI = [
  { cod: 'salut', eticheta: 'Salut' },
  { cod: 'nume', eticheta: 'Nume' },
  { cod: 'prenume', eticheta: 'Prenume' },
  { cod: 'nume_familie', eticheta: 'Nume de familie' },
  { cod: 'functie', eticheta: 'Funcție' },
  { cod: 'institutie', eticheta: 'Instituție' },
  { cod: 'eveniment', eticheta: 'Eveniment' },
  { cod: 'data', eticheta: 'Data' },
  { cod: 'locatia', eticheta: 'Locația' },
]

export const SUBIECT_IMPLICIT = 'Invitație: {{eveniment}}, {{data}}'
export const MESAJ_IMPLICIT =
  '{{salut}},\n\nCorul Național de Cameră Madrigal – Marin Constantin vă invită la {{eveniment}}, care va avea loc pe {{data}}, la {{locatia}}.\n\nVă rugăm să ne confirmați participarea folosind unul dintre butoanele de mai jos.'

const text = (v) => String(v ?? '').trim()

export function esc(t) {
  return String(t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// „2026-12-20" -> „20 decembrie 2026" (fără conversii de fus orar: data e doar o zi din calendar)
export function dataLunga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(iso))
  if (!m) return ''
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('ro-RO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// Formula de adresare, din câmpul „Domnul / Doamna" al persoanei.
//   doamna -> „Stimată doamnă POPESCU", domnul -> „Stimate domnule POPESCU", necompletat -> „Bună ziua, Ion POPESCU".
// Numele de familie e câmpul „Nume" (când prenumele lipsește, acolo stă numele întreg).
export function salut(p) {
  const familie = text(p?.nume)
  if (p?.titlu === 'doamna') return `Stimată doamnă ${familie}`
  if (p?.titlu === 'domnul') return `Stimate domnule ${familie}`
  return `Bună ziua, ${[text(p?.prenume), familie].filter(Boolean).join(' ')}`
}

export function numeAfisat(p) {
  return [text(p?.prenume), text(p?.nume)].filter(Boolean).join(' ')
}

// Valorile pentru câmpurile {{…}} ale unei persoane la un eveniment
export function valori(p, ev) {
  return {
    salut: salut(p),
    nume: numeAfisat(p),
    prenume: text(p?.prenume),
    nume_familie: text(p?.nume),
    institutie: text(p?.institutie),
    functie: text(p?.functie),
    eveniment: text(ev?.nume),
    data: dataLunga(ev?.data),
    locatia: text(ev?.locatie),
  }
}

// Înlocuiește {{câmp}}; câmpurile necunoscute rămân neschimbate
export function inlocuieste(sablon, val) {
  return String(sablon ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in val ? val[k] : m))
}

// Adresele la care pleacă mesajul: cea principală + (dacă există și e diferită) cea secundară
export function adrese(p) {
  const principal = text(p?.email)
  const secundar = text(p?.email_secundar)
  const toate = principal ? [principal] : []
  if (secundar && secundar.toLowerCase() !== principal.toLowerCase()) toate.push(secundar)
  return toate
}

// Mesajul propriu al unei persoane (invitația ei are subiect/mesaj personalizat) are prioritate față de șablonul evenimentului
export function areMesajPersonalizat(inv) {
  return !!(text(inv?.subiect_personalizat) || text(inv?.mesaj_personalizat))
}

// Conținutul care se folosește pentru o invitație: al ei, dacă există, altfel șablonul evenimentului.
// Dacă a personalizat doar una dintre cele două (subiect sau mesaj), cealaltă rămâne cea din șablon.
export function profilEfectiv(profil, inv) {
  if (!areMesajPersonalizat(inv)) return profil
  return {
    ...profil,
    subiect_email: text(inv.subiect_personalizat) ? inv.subiect_personalizat : profil?.subiect_email,
    mesaj_intro: text(inv.mesaj_personalizat) ? inv.mesaj_personalizat : profil?.mesaj_intro,
  }
}

const BUTON_BAZA = 'display:inline-block;padding:13px 26px;border-radius:999px;font-weight:700;font-size:15px;text-decoration:none;font-family:Arial,Helvetica,sans-serif;'

// E-mailul complet. Răspunsul se dă pe pagina invitației: cele două butoane duc la același link personal,
// cu răspunsul ales deja selectat (se salvează abia după „Confirmă" pe pagină).
export function construiesteEmail({ profil, eveniment, val, linkParticip, linkRefuz, linkDezabonare, notaTest }) {
  const mesaj = esc(inlocuieste(profil?.mesaj_intro || MESAJ_IMPLICIT, val))
  const subiect = inlocuieste(profil?.subiect_email || SUBIECT_IMPLICIT, val)
  const afis = profil?.afis_url
    ? `<img src="${esc(profil.afis_url)}" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;" />`
    : ''
  const nota = notaTest
    ? `<div style="background:#fef3c7;color:#92400e;padding:10px 12px;font-size:12px;font-family:Arial,Helvetica,sans-serif;">${esc(notaTest)}</div>`
    : ''
  const detalii = [dataLunga(eveniment?.data), text(eveniment?.locatie)].filter(Boolean).join(' · ')
  const html = `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f2f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f2f4;"><tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#26282d;">
<tr><td>${nota}${afis}</td></tr>
<tr><td style="padding:24px 28px 8px;">
<div style="font-size:22px;font-weight:700;line-height:1.25;">${esc(eveniment?.nume)}</div>
<div style="color:#64748b;font-size:14px;margin:4px 0 16px;">${esc(detalii)}</div>
<div style="font-size:15px;line-height:1.6;white-space:pre-line;">${mesaj}</div>
</td></tr>
<tr><td style="padding:8px 28px 4px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding:0 10px 10px 0;"><a href="${esc(linkParticip)}" style="${BUTON_BAZA}background:#1f6e4a;color:#ffffff;border:1.5px solid #1f6e4a;">Particip</a></td>
<td style="padding:0 0 10px 0;"><a href="${esc(linkRefuz)}" style="${BUTON_BAZA}background:#ffffff;color:#26282d;border:1.5px solid #b8bbc1;">Nu pot participa</a></td>
</tr></table>
<div style="font-size:12.5px;color:#64748b;margin-top:2px;">Butoanele se deschid pe pagina invitației tale, unde poți schimba răspunsul oricând.</div>
</td></tr>
<tr><td style="padding:22px 28px 26px;">
<div style="border-top:1px solid #e5e6e8;padding-top:14px;font-size:12px;color:#94a3b8;line-height:1.5;">Primești acest mesaj ca invitat al Corului Madrigal.<br><a href="${esc(linkDezabonare)}" style="color:#94a3b8;">Nu mai doresc invitații</a></div>
</td></tr>
</table></td></tr></table>
</body></html>`
  return { subiect, html }
}
