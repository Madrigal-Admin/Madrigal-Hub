import IstoricTab from './IstoricTab'
import { CALIFICATIVE, eticheta, formatNota, stareEvaluare, urmatoareaEvaluare } from '../../lib/istoricHr'

const rezumat = (r) => [eticheta(CALIFICATIVE, r.calificativ), formatNota(r.nota)].filter(Boolean).join(' · ')

const CONFIG = {
  titlu: 'Evaluări',
  descriere: 'Evaluarea se face o dată pe an, în jurul lunii martie (campania: 1 februarie – 31 martie). Apasă pe un angajat ca să vezi istoricul.',
  tabel: 'hr_evaluari',
  campData: 'data_evaluare',
  etichetaData: 'Data evaluării',
  etichetaAdauga: 'Adaugă evaluare',
  antete: { rezumat: 'Ultima evaluare', data: 'Data ultimei evaluări', stare: 'Stare evaluare' },
  etichetaUrmator: 'Următoarea evaluare',
  subUrmator: 'ciclul anual',
  campuri: [
    { key: 'calificativ', label: 'Calificativ', type: 'select', options: CALIFICATIVE },
    { key: 'nota', label: 'Nota (1–5, ex. 4,6)', type: 'number', placeholder: '4,6' },
  ],
  rezumat,
  ultimText: rezumat,
  calcStare: (randuri, angajat) => stareEvaluare(randuri, angajat.hr_contracte),
  urmator: (randuri) => urmatoareaEvaluare(randuri),
  cuRezultate: true,
}

export default function EvaluariTab() {
  return <IstoricTab config={CONFIG} />
}
