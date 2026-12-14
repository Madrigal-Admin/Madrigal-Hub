// Câmpurile de bază ale formularului „Task nou” (migrarea 33). Ordinea și locul lor în formular sunt fixe;
// pe fiecare tip de task adminul le poate redenumi, face obligatorii, scoate din formular și (la Prioritate) alege opțiunile.
// Un câmp „blocat” are regula fixă, pentru că fără el taskul nu se poate salva.

const TOATE = ['eveniment', 'operational', 'solicitare']
const NORMALE = ['eveniment', 'operational']

export const CAMPURI_BAZA = [
  { cheie: 'titlu', eticheta: 'Titlu', tip: 'Text scurt', tipuri: TOATE, obligatoriuFix: () => true, vizibilFix: () => true },
  { cheie: 'responsabil', eticheta: 'Responsabil', tip: 'Persoană din Hub', tipuri: TOATE, obligatoriuFix: (tip) => tip === 'solicitare', vizibilFix: (tip) => tip === 'solicitare' },
  { cheie: 'termen', eticheta: 'Termen', tip: 'Dată', tipuri: TOATE, obligatoriuFix: (tip) => tip === 'solicitare', vizibilFix: (tip) => tip === 'solicitare' },
  { cheie: 'prioritate', eticheta: 'Prioritate', tip: 'Listă (o alegere)', tipuri: TOATE, faraObligatoriu: true, cuOptiuni: true },
  { cheie: 'eveniment', eticheta: 'Eveniment', tip: 'Eveniment', tipuri: ['eveniment', 'solicitare'], obligatoriuFix: (tip) => tip === 'eveniment', vizibilFix: (tip) => tip === 'eveniment' },
  { cheie: 'descriere', eticheta: 'Descriere', tip: 'Paragraf', tipuri: TOATE, obligatoriuFix: (tip) => tip === 'solicitare', vizibilFix: (tip) => tip === 'solicitare' },
  { cheie: 'tag', eticheta: 'Tag', tip: 'Listă (o alegere)', tipuri: NORMALE, optiuniInAltaParte: 'se gestionează în Taguri' },
  { cheie: 'checklist', eticheta: 'Checklist', tip: 'Pași de bifat', tipuri: NORMALE, faraObligatoriu: true },
  { cheie: 'link_document', eticheta: 'Link către document', tip: 'Link', tipuri: NORMALE },
  { cheie: 'colaboratori', eticheta: 'Colaboratori', tip: 'Persoane din Hub', tipuri: NORMALE },
]

// Prioritatea are 3 valori fixe (le folosesc listele, sortarea și rapoartele); pe un tip de task se pot ascunde din formular.
export const OPTIUNI_PRIORITATE = [
  { cod: 'mare', eticheta: 'Mare' },
  { cod: 'medie', eticheta: 'Medie' },
  { cod: 'mica', eticheta: 'Mică' },
]

// Câmpurile de bază ale unui tip de task, cu setările salvate peste valorile implicite.
// tipTask: 'eveniment' | 'operational' | 'solicitare'; randuri: tsk_campuri_baza ale categoriei.
export function campuriBazaPentru(tipTask, randuri = []) {
  const salvate = Object.fromEntries(randuri.map((r) => [r.cheie, r]))
  return CAMPURI_BAZA.filter((c) => c.tipuri.includes(tipTask)).map((c) => {
    const r = salvate[c.cheie] || {}
    const obligatoriuBlocat = !!c.obligatoriuFix?.(tipTask)
    const vizibilBlocat = !!c.vizibilFix?.(tipTask) || obligatoriuBlocat
    const optiuni = c.cuOptiuni
      ? OPTIUNI_PRIORITATE.map((o) => ({ ...o, activ: (r.optiuni || []).find((x) => x.cod === o.cod)?.activ !== false }))
      : null
    const obligatoriu = obligatoriuBlocat || (!c.faraObligatoriu && !!r.obligatoriu)
    return {
      ...c,
      etichetaImplicita: c.eticheta,
      eticheta: r.eticheta?.trim() || c.eticheta,
      obligatoriu,
      // un câmp obligatoriu stă mereu în formular
      vizibil: vizibilBlocat || obligatoriu || r.vizibil !== false,
      obligatoriuBlocat,
      vizibilBlocat,
      optiuni,
    }
  })
}
