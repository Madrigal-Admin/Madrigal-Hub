// Foile tipărite cu cod QR (câte o pagină A4 pe angajat) și lista CSV cu linkuri.
import { aziIso } from '@shared/dataLocala'
import { dataRo, linkDin, mesajWhatsApp } from '../../lib/conturi'

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export async function svgQr(text) {
  const QRCode = (await import('qrcode')).default
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#26282D', light: '#FFFFFF' } })
}

// `fereastra` se deschide în clicul adminului (altfel browserul o blochează), apoi se completează aici.
// randuri: [{ nume, departament, email, cod, expira_la, scop }]
export async function tiparesteFoi(fereastra, randuri) {
  const azi = aziIso().split('-').reverse().join('.')
  const pagini = []
  for (const r of randuri) {
    const link = linkDin(r.cod)
    const qr = await svgQr(link)
    const parola = r.scop === 'parola'
    pagini.push(`<section class="foaie">
<header><div class="logo">M</div><div><b>Corul Național de Cameră „Madrigal – Marin Constantin”</b><br><span>Madrigal Hub · aplicația internă a angajaților</span></div></header>
<p class="mic">PERSONAL · PENTRU</p>
<h1>${esc(r.nume)}</h1>
<p class="gri">${esc([r.departament, r.email].filter(Boolean).join(' · '))}</p>
<div class="rand"><div class="qr">${qr}</div>
<ol><li>Scanează codul cu camera telefonului.</li><li>${parola ? 'Alege-ți parola nouă' : 'Alege-ți o parolă'} (de două ori).</li><li>Gata: ești în Hub. De acum te conectezi cu emailul de mai sus și parola ta.</li></ol></div>
<p>Fără telefon? Scrie în browser:<br><code>${esc(link)}</code></p>
<div class="atentie"><b>Merge o singură dată, până pe ${dataRo(r.expira_la)}.</b> Codul e doar al tău: nu-l fotografia pentru altcineva și nu-l da mai departe. După ${parola ? 'schimbarea parolei' : 'activare'}, foaia nu mai folosește la nimic și o poți arunca.</div>
<footer>Probleme? digitalizare@madrigal.ro · Generat pe ${azi}</footer></section>`)
  }
  fereastra.document.open()
  fereastra.document.write(`<!doctype html><html lang="ro"><head><meta charset="utf-8"><title>Linkuri de activare Madrigal Hub</title><style>
@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;font-family:Figtree,system-ui,sans-serif;color:#26282D}
.foaie{min-height:265mm;display:flex;flex-direction:column;gap:7mm;page-break-after:always;break-after:page}
.foaie:last-child{page-break-after:auto;break-after:auto}
header{display:flex;gap:4mm;align-items:center;border-bottom:1px solid #E5E6E8;padding-bottom:5mm;font-size:12pt}
header span,.gri{color:#5A5D64}.logo{width:12mm;height:12mm;border-radius:50%;background:#26282D;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600}
.mic{margin:0;font-size:10pt;letter-spacing:.06em;color:#5A5D64}h1{margin:0;font-size:26pt;font-weight:500}.gri{margin:0;font-size:12pt}
.rand{display:flex;gap:10mm;align-items:center}.qr{width:75mm;border:1px solid #E5E6E8;border-radius:3mm;padding:3mm}.qr svg{width:100%;height:auto;display:block}
ol{font-size:13pt;line-height:1.6;padding-left:6mm}code{font-size:10pt;word-break:break-all}p{font-size:12pt;margin:0}
.atentie{background:#FFF8EA;border:1px solid #F1DDB2;border-radius:3mm;padding:4mm;font-size:12pt;line-height:1.45}
footer{margin-top:auto;border-top:1px solid #E5E6E8;padding-top:4mm;font-size:10pt;color:#5A5D64}
</style></head><body>${pagini.join('')}</body></html>`)
  fereastra.document.close()
  fereastra.focus()
  setTimeout(() => fereastra.print(), 300)
}

// Lista pentru Excel (CSV cu ; și diacritice corecte)
export function descarcaCsv(randuri) {
  const celula = (t) => `"${String(t ?? '').replace(/"/g, '""')}"`
  const linii = [['Nume', 'Departament', 'Email', 'Link', 'Merge până pe', 'Mesaj WhatsApp'].map(celula).join(';')]
  for (const r of randuri) {
    linii.push([r.nume, r.departament, r.email, linkDin(r.cod), dataRo(r.expira_la), mesajWhatsApp(r.nume, r.cod, r.scop, r.expira_la)].map(celula).join(';'))
  }
  const blob = new Blob(['\uFEFF' + linii.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `linkuri-activare-${aziIso()}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
