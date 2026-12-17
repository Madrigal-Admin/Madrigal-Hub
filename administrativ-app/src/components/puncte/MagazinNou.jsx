import { useEffect, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import { aziIso, isoLocal } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { incarcaAngajati } from '../../lib/angajati'
import { data, mesajEroare } from '../../lib/format'
import { Btn, Camp, Eroare, INPUT } from '../ui'

// Magazin nou: se alege evenimentul din calendar; numele devine „Magazin · {eveniment}".
export default function MagazinNou({ onClose, onCreat }) {
  const [evenimente, setEvenimente] = useState([])
  const [angajati, setAngajati] = useState([])
  const [ev, setEv] = useState('')
  const [resp, setResp] = useState('')
  const [oras, setOras] = useState('')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    const d = new Date(); d.setDate(d.getDate() - 60)
    const deLa = isoLocal(d)
    supabase.from('evenimente').select('id, nume, data, localitate, locatie').gte('data', deLa).order('data').limit(300)
      .then(({ data: e }) => setEvenimente(e || []))
    incarcaAngajati(supabase).then((a) => setAngajati(a.filter((x) => x.activ !== false)))
  }, [])

  const ales = evenimente.find((e) => e.id === ev)
  const azi = aziIso()

  async function creeaza() {
    setEroare('')
    setLucru(true)
    const { data: id, error } = await supabase.rpc('adm_magazin_creeaza', { p_eveniment: ev, p_responsabil: resp || null, p_oras: oras || null })
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onCreat(id)
  }

  return (
    <Fereastra titlu="Magazin nou" subtitlu="Un magazin e legat de un eveniment din calendar." onClose={onClose}
      subsol={<><Btn onClick={onClose}>Anulează</Btn><Btn variant="primary" onClick={creeaza} disabled={!ev || lucru}>{lucru ? 'Se creează…' : 'Creează magazinul'}</Btn></>}>
      <div className="space-y-4 p-4 sm:p-5">
        <Camp eticheta="Evenimentul">
          <Alegere className={INPUT} value={ev} onChange={(e) => { setEv(e.target.value); setOras('') }}>
            <option value="">Alege evenimentul…</option>
            <optgroup label="Următoarele">{evenimente.filter((e) => e.data >= azi).map((e) => <option key={e.id} value={e.id}>{data(e.data)} · {e.nume}</option>)}</optgroup>
            <optgroup label="Trecute (ultimele 60 de zile)">{evenimente.filter((e) => e.data < azi).reverse().map((e) => <option key={e.id} value={e.id}>{data(e.data)} · {e.nume}</option>)}</optgroup>
          </Alegere>
        </Camp>
        {ales && <p className="text-[13px] text-[#44464B]">Numele va fi: <strong className="font-medium">Magazin · {ales.nume}</strong></p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Camp eticheta="Responsabil magazin">
            <Alegere className={INPUT} value={resp} onChange={(e) => setResp(e.target.value)}>
              <option value="">Alege…</option>
              {angajati.map((a) => <option key={a.id} value={a.id}>{a.nume_complet}</option>)}
            </Alegere>
          </Camp>
          <Camp eticheta="Oraș" ajutor="Se ia din eveniment, dacă îl lași gol">
            <input className={INPUT} value={oras} onChange={(e) => setOras(e.target.value)} placeholder={ales?.localitate || ales?.locatie || ''} maxLength={80} />
          </Camp>
        </div>
        <Eroare>{eroare}</Eroare>
      </div>
    </Fereastra>
  )
}
