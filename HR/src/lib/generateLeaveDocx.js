import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import { formatDate } from './leaveCalculations'

const TEMPLATE_URL = `${import.meta.env.BASE_URL}templates/cerere-concediu-template.docx`

// Tipurile de concediu acoperite de acest template (Medical se justifică prin
// certificat medical, nu prin acest formular, deci nu are echivalent aici).
const TYPE_TO_CHECKBOX_FIELD = {
  Odihnă: 'tipCO',
  'Fără Plată': 'tipCP',
  'Evenimente Speciale': 'tipCL',
}

export function templateSupportsType(leaveType) {
  return Object.prototype.hasOwnProperty.call(TYPE_TO_CHECKBOX_FIELD, leaveType)
}

let templateCache = null

async function getTemplate() {
  if (templateCache) return templateCache
  const response = await fetch(TEMPLATE_URL)
  if (!response.ok) throw new Error('Nu am putut încărca template-ul .docx')
  templateCache = await response.arrayBuffer()
  return templateCache
}

// Completează template-ul pentru o cerere și întoarce arhiva .docx (PizZip) completată.
function renderZip(templateBuffer, request, employee) {
  const zip = new PizZip(templateBuffer)
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true })

  const checkboxData = { tipCO: '', tipCP: '', tipCL: '' }
  const field = TYPE_TO_CHECKBOX_FIELD[request.leave_type]
  if (field) checkboxData[field] = 'X'

  doc.render({
    dataT: formatDate(request.created_at),
    nume: request.employee_name,
    departament: employee?.department?.name || '',
    functie: employee?.position?.name || '',
    dataI: formatDate(request.start_date),
    dataS: formatDate(request.end_date),
    zile: request.working_days,
    ...checkboxData,
  })
  return doc.getZip()
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function numeFisier(request) {
  const safeName = (request.employee_name || 'angajat').replace(/[^\p{L}\p{N}]+/gu, '-')
  return `cerere-concediu-${safeName}-${request.start_date}.docx`
}

// fără diacritice — numele din arhivele .zip se văd corect și în Windows
function faraDiacritice(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[șş]/g, 's').replace(/[țţ]/g, 't').replace(/[ȘŞ]/g, 'S').replace(/[ȚŢ]/g, 'T')
}

function descarca(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function azi() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Generează documentul .docx "Cerere de concediu" completat cu detaliile
 * cererii date, și pornește descărcarea lui în browser.
 */
export async function downloadFilledLeaveRequestDocx(request, employee) {
  const tpl = await getTemplate()
  const blob = renderZip(tpl, request, employee).generate({ type: 'blob', mimeType: DOCX_MIME })
  descarca(blob, numeFisier(request))
}

/**
 * Descarcă mai multe cereri într-o arhivă .zip, câte un .docx pe cerere.
 * items = [{ request, employee }]
 */
export async function downloadLeaveRequestsZip(items) {
  const tpl = await getTemplate()
  const arhiva = new PizZip()
  const folosite = new Set()
  for (const { request, employee } of items) {
    const continut = renderZip(tpl, request, employee).generate({ type: 'uint8array' })
    const baza = faraDiacritice(numeFisier(request)).replace(/\.docx$/, '')
    let nume = `${baza}.docx`
    let i = 2
    while (folosite.has(nume)) nume = `${baza}-${i++}.docx`
    folosite.add(nume)
    arhiva.file(nume, continut)
  }
  descarca(arhiva.generate({ type: 'blob', mimeType: 'application/zip' }), `cereri-concediu-${azi()}.zip`)
}

/**
 * Descarcă mai multe cereri într-un SINGUR document Word, fiecare cerere pe pagina ei.
 * Toate cererile folosesc același template, deci au aceleași antet/subsol/stiluri —
 * se lipesc doar corpurile documentelor, cu salt de pagină înaintea fiecărei cereri.
 */
export async function downloadLeaveRequestsMergedDocx(items) {
  const tpl = await getTemplate()
  let baza = null
  let sectPr = ''
  const corpuri = []
  items.forEach(({ request, employee }, idx) => {
    const zip = renderZip(tpl, request, employee)
    const xml = zip.file('word/document.xml').asText()
    const inceput = xml.indexOf('<w:body>') + '<w:body>'.length
    const sfarsit = xml.lastIndexOf('<w:sectPr')
    let corp = xml.slice(inceput, sfarsit).replace(/ w14:(paraId|textId)="[^"]*"/g, '')
    if (idx > 0) {
      // prima linie a cererii începe pe pagină nouă
      if (corp.includes('<w:pageBreakBefore w:val="0"/>')) {
        corp = corp.replace('<w:pageBreakBefore w:val="0"/>', '<w:pageBreakBefore w:val="1"/>')
      } else {
        corp = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + corp
      }
    }
    corpuri.push(corp)
    if (idx === 0) {
      baza = { zip, xml, inceput }
      sectPr = xml.slice(sfarsit, xml.lastIndexOf('</w:body>'))
    }
  })
  if (!baza) return
  const nou = baza.xml.slice(0, baza.inceput) + corpuri.join('') + sectPr + '</w:body></w:document>'
  baza.zip.file('word/document.xml', nou)
  descarca(baza.zip.generate({ type: 'blob', mimeType: DOCX_MIME }), `cereri-concediu-${azi()}.docx`)
}
