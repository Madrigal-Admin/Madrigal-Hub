import IstoricTab from './IstoricTab'
import { TIP_CONTROL, eticheta, scadenta, ultima, stareControl } from '../../lib/istoricHr'
import { formatDate } from '../../lib/leaveCalculations'

const CONFIG = {
  titlu: 'Medicina muncii',
  descriere: 'Controlul medical se face o dată pe an, de la ultima vizită. Apasă pe un angajat ca să vezi istoricul.',
  tabel: 'hr_medicina_muncii',
  campData: 'data_control',
  etichetaData: 'Data controlului',
  etichetaAdauga: 'Adaugă control',
  antete: { rezumat: 'Ultimul control', data: 'Data ultimului control', stare: 'Stare control' },
  etichetaUrmator: 'Următorul control',
  subUrmator: 'ultimul control + 12 luni',
  campuri: [{ key: 'tip_control', label: 'Tip control', type: 'select', options: TIP_CONTROL, bulk: true, required: true }],
  rezumat: (r) => eticheta(TIP_CONTROL, r.tip_control).toLowerCase(),
  ultimText: (r) => eticheta(TIP_CONTROL, r.tip_control),
  calcStare: (randuri) => stareControl(randuri),
  urmator: (randuri) => {
    const u = ultima(randuri, 'data_control')
    return u ? formatDate(scadenta(u.data_control)) : '—'
  },
  cuRezultate: false,
}

export default function MedicinaTab() {
  return <IstoricTab config={CONFIG} />
}
