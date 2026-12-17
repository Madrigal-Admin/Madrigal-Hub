import { useCallback, useEffect, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { data, mesajEroare } from '../../lib/format'
import { Btn, Camp, Eroare, Gol, INPUT, PageHeader, Pill, SeIncarca } from '../ui'

const STARE = { nou: ['Trimisă', 'galben'], in_lucru: ['În lucru', 'albastru'], rezolvat: ['Rezolvată', 'verde'] }

// Pentru orice angajat: raportează o defecțiune (mașină, centrală, imprimantă…) și vezi ce s-a întâmplat cu ea.
export default function DefectiuniMele() {
  const [lista, setLista] = useState(null)
  const [elemente, setElemente] = useState([])
  const [form, setForm] = useState(false)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const [{ data: d, error }, { data: e }] = await Promise.all([
      supabase.from('adm_reg_defectiuni').select('*').order('raportat_la', { ascending: false }),
      supabase.rpc('adm_elemente_pentru_defectiuni'),
    ])
    if (error) setEroare(error.message)
    setLista(d || [])
    setElemente(e || [])
  }, [])
  useEffect(() => { incarca() }, [incarca])

  return (
    <div>
      <PageHeader titlu="Defecțiuni" descriere="Ceva nu funcționează? Anunță Administrativul de aici.">
        <Btn variant="primary" onClick={() => setForm(true)}>Raportează o defecțiune</Btn>
      </PageHeader>
      <Eroare>{eroare}</Eroare>
      {!lista ? <SeIncarca /> : lista.length === 0 ? <Gol>Nu ai raportat nicio defecțiune.</Gol> : (
        <div className="space-y-2">
          {lista.map((d) => (
            <div key={d.id} className="rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{elemente.find((e) => e.id === d.element_id)?.nume || d.unde || 'Defecțiune'}</p>
                <Pill culoare={(STARE[d.stare] || STARE.nou)[1]}>{(STARE[d.stare] || STARE.nou)[0]}</Pill>
              </div>
              <p className="mt-1">{d.descriere}</p>
              <p className="mt-1 text-xs text-[#6B6E75]">{data(d.raportat_la)}{d.rezolvat_la ? ` · rezolvată ${data(d.rezolvat_la)}` : ''}</p>
            </div>
          ))}
        </div>
      )}
      {form && <Raportare elemente={elemente} onClose={() => setForm(false)} onTrimis={() => { setForm(false); incarca() }} />}
    </div>
  )
}

function Raportare({ elemente, onClose, onTrimis }) {
  const [element, setElement] = useState('')
  const [unde, setUnde] = useState('')
  const [descriere, setDescriere] = useState('')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  async function trimite() {
    setEroare('')
    if (!descriere.trim()) return setEroare('Scrie ce s-a defectat.')
    if (!element && !unde.trim()) return setEroare('Alege echipamentul sau scrie unde e problema.')
    setLucru(true)
    // raportat_de se completează în baza de date cu angajatul conectat
    const { error } = await supabase.from('adm_reg_defectiuni').insert({ element_id: element || null, unde: unde.trim() || null, descriere: descriere.trim() })
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onTrimis()
  }

  return (
    <Fereastra titlu="Raportează o defecțiune" subtitlu="Administrativul primește o notificare." onClose={onClose}
      subsol={<><Btn onClick={onClose}>Anulează</Btn><Btn variant="primary" onClick={trimite} disabled={lucru}>{lucru ? 'Se trimite…' : 'Trimite'}</Btn></>}>
      <div className="space-y-4 p-4 sm:p-5">
        <Camp eticheta="Ce echipament (dacă e în listă)">
          <Alegere className={INPUT} value={element} onChange={(e) => setElement(e.target.value)}>
            <option value="">Nu e în listă / altceva</option>
            {[...new Set(elemente.map((e) => e.categorie))].map((c) => (
              <optgroup key={c} label={c}>{elemente.filter((e) => e.categorie === c).map((e) => <option key={e.id} value={e.id}>{e.nume}</option>)}</optgroup>
            ))}
          </Alegere>
        </Camp>
        {!element && <Camp eticheta="Unde"><input className={INPUT} value={unde} onChange={(e) => setUnde(e.target.value)} placeholder="ex. Sala de repetiții, baia de la etajul 1" maxLength={160} /></Camp>}
        <Camp eticheta="Ce s-a întâmplat"><textarea className={INPUT} rows={3} value={descriere} onChange={(e) => setDescriere(e.target.value)} maxLength={1000} /></Camp>
        <Eroare>{eroare}</Eroare>
      </div>
    </Fereastra>
  )
}
