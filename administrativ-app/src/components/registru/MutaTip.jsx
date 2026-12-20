import { useMemo, useState } from 'react'
import Alegere from '@shared/Alegere'
import DataInput from '@shared/DataInput'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { dinRegistrulVechi, sugestieTip, textPerioada, textUltima } from '../../lib/registru'
import { mesajEroare } from '../../lib/format'
import { Btn, Camp, CutieTabel, Eroare, INPUT, TABEL, TD, TH } from '../ui'
import { CampDinamic } from './ElementCampuri'

// Mută un element în alt tip (de exemplu o mașină din „Mașini (din registrul vechi)" în „Autoturism / dubiță"):
// câmpurile noului tip, obligațiile lui (cu ultima dată) și ce se face cu obligațiile existente.
// Intervențiile, defecțiunile, fișierele și conturile rămân la element.
export default function MutaTip({ r, angajati, el, obl, onAnuleaza, onSalvat }) {
  const vechi = dinRegistrulVechi(r, el)
  const [tipId, setTipId] = useState(() => sugestieTip(r, el)?.id || '')
  const [valori, setValori] = useState(el.valori || {})
  const [km, setKm] = useState(el.km_actual ?? '')
  const [ultime, setUltime] = useState({}) // id obligație tip -> dată
  const [ceFac, setCeFac] = useState({}) // id obligație existentă -> 'pastreaza' | 'sterge' | id obligație tip
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  const tip = r.tip.get(tipId)
  const obligTip = useMemo(() => r.obligTip.filter((o) => o.tip_id === tipId), [r.obligTip, tipId])
  const exista = (o) => obl.some((x) => x.nume.toLowerCase() === o.nume.toLowerCase())
  const noi = obligTip.filter((o) => !exista(o))
  const cuKm = obligTip.some((o) => o.per_fel === 'km') || el.km_actual != null
  // implicit: o obligație veche cu dată scrisă de mână (ex. „Verificare") devine prima obligație nouă cu termen
  const implicit = (x) => (vechi && x.per_fel === 'manual' && noi.length ? noi.find((o) => ['ani', 'luni', 'zile'].includes(o.per_fel))?.id || noi[0].id : 'pastreaza')
  const ce = (x) => ceFac[x.id] ?? implicit(x)

  function alegeTip(id) {
    setTipId(id)
    setUltime({})
    setCeFac({})
  }

  // data afișată pentru o obligație nouă: scrisă de mână, altfel preluată din obligația veche care devine ea
  const ultimaDin = (o) => {
    if (ultime[o.id] !== undefined) return ultime[o.id]
    const sursa = obl.find((x) => ce(x) === o.id && x.data_ultima)
    return sursa?.data_ultima || ''
  }

  async function salveaza() {
    setEroare('')
    if (!tipId) return setEroare('Alege tipul nou.')
    if (tipId === el.tip_id) return setEroare('Elementul e deja de acest tip.')
    setLucru(true)
    const pValori = Object.fromEntries((tip?.campuri || []).filter((c) => valori[c.cheie] !== undefined).map((c) => [c.cheie, valori[c.cheie]]))
    const pUltime = Object.fromEntries(noi.map((o) => [o.id, ultimaDin(o)]).filter(([, d]) => d))
    const pVechi = Object.fromEntries(obl.map((x) => [x.id, ce(x)]).filter(([, v]) => v !== 'pastreaza'))
    const { error } = await supabase.rpc('adm_reg_schimba_tip', { p_element: el.id, p_tip: tipId, p_valori: pValori, p_ultime: pUltime, p_vechi: pVechi })
    if (error) { setLucru(false); return setEroare(mesajEroare(error)) }
    if (cuKm && km !== '' && Number(km) !== el.km_actual) {
      const { error: e2 } = await supabase.from('adm_reg_elemente').update({ km_actual: Number(km), km_actualizat: aziIso() }).eq('id', el.id)
      if (e2) { setLucru(false); return setEroare(mesajEroare(e2)) }
    }
    setLucru(false)
    onSalvat()
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-[15px] font-medium">Mută „{el.nume}” în alt tip</h3>
        <p className="text-xs text-[#6B6E75]">Primește câmpurile și obligațiile noului tip. Istoricul intervențiilor, defecțiunile, fișierele și conturile rămân.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <Camp eticheta="Tip actual"><div className={`${INPUT} bg-[#F7F7F8] text-[#6B6E75]`}>{r.tip.get(el.tip_id)?.nume}</div></Camp>
        <span aria-hidden="true" className="hidden pb-2.5 text-[#8A8D93] sm:block">→</span>
        <Camp eticheta="Tip nou">
          <Alegere className={INPUT} value={tipId} onChange={(e) => alegeTip(e.target.value)}>
            <option value="">Alege tipul…</option>
            {r.categorii.map((c) => (
              <optgroup key={c.id} label={c.nume}>
                {r.tipuri.filter((t) => t.categorie_id === c.id && t.id !== el.tip_id && !/\(din registrul vechi\)$/i.test(t.nume)).map((t) => <option key={t.id} value={t.id}>{t.nume}</option>)}
              </optgroup>
            ))}
          </Alegere>
        </Camp>
      </div>

      {tip && (
        <>
          {((tip.campuri || []).length > 0 || cuKm) && (
            <section>
              <h4 className="mb-2 text-[13px] font-medium">Datele noului tip</h4>
              <div className="grid gap-3 sm:grid-cols-3">
                {(tip.campuri || []).map((c) => (
                  <Camp key={c.cheie} eticheta={`${c.eticheta}${c.obligatoriu ? ' *' : ''}`}>
                    <CampDinamic camp={c} valoare={valori[c.cheie]} onChange={(v) => setValori((x) => ({ ...x, [c.cheie]: v }))} firme={r.firme} angajati={angajati} />
                  </Camp>
                ))}
                {cuKm && <Camp eticheta="Kilometraj actual"><input className={INPUT} type="number" min="0" value={km} onChange={(e) => setKm(e.target.value)} /></Camp>}
              </div>
              <p className="mt-1 text-[11.5px] text-[#8A8D93]">Le poți completa și mai târziu, din „Editează”. Cele cu * necompletate apar „de completat”.</p>
            </section>
          )}

          {obligTip.length > 0 && (
            <section>
              <h4 className="mb-2 text-[13px] font-medium">Obligațiile tipului</h4>
              <CutieTabel>
                <table className={TABEL}>
                  <thead><tr>
                    <th scope="col" className={TH}>Obligație</th>
                    <th scope="col" className={TH}>Periodicitate</th>
                    <th scope="col" className={`${TH} w-44`}>Ultima dată</th>
                  </tr></thead>
                  <tbody>
                    {obligTip.map((o) => (
                      <tr key={o.id}>
                        <td className={`${TD} font-medium`}>{o.nume}</td>
                        <td className={TD}>{textPerioada(o, tip)}</td>
                        <td className={TD}>
                          {exista(o) ? <span className="text-xs text-[#6B6E75]">o are deja</span>
                            : ['camp', 'fara'].includes(o.per_fel) ? <span className="text-xs text-[#6B6E75]">{o.per_fel === 'camp' ? 'din câmpul de mai sus' : '—'}</span>
                              : <DataInput className={INPUT} value={ultimaDin(o)} onChange={(e) => setUltime((u) => ({ ...u, [o.id]: e.target.value || '' }))} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CutieTabel>
              <p className="mt-1 text-[11.5px] text-[#8A8D93]">Fără ultima dată, obligația apare „Fără dată” până înregistrezi prima intervenție.</p>
            </section>
          )}

          {obl.length > 0 && (
            <section>
              <h4 className="mb-2 text-[13px] font-medium">Ce faci cu obligațiile pe care le are acum</h4>
              <div className="space-y-2">
                {obl.map((x) => (
                  <div key={x.id} className="flex flex-wrap items-center gap-3 rounded-[8px] border border-[#E5E6E8] px-3 py-2 text-[13px]">
                    <div className="min-w-[180px] flex-1">
                      <span className="font-medium">„{x.nume}”</span>
                      <span className="ml-2 text-xs text-[#6B6E75]">ultima: {textUltima(x)}</span>
                    </div>
                    <div className="w-full sm:w-64">
                      <Alegere className={INPUT} value={ce(x)} onChange={(e) => setCeFac((c) => ({ ...c, [x.id]: e.target.value }))} aria-label={`Ce faci cu ${x.nume}`}>
                        <option value="pastreaza">Rămâne cum e</option>
                        {noi.map((o) => <option key={o.id} value={o.id}>Folosește-o ca „{o.nume}” (cu data ei)</option>)}
                        <option value="sterge">Șterge-o</option>
                      </Alegere>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11.5px] text-[#8A8D93]">„Folosește-o ca…” mută data și intervențiile ei în obligația nouă.</p>
            </section>
          )}
        </>
      )}

      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        <Btn variant="primary" disabled={lucru || !tipId} onClick={salveaza}>{lucru ? 'Se mută…' : 'Mută elementul'}</Btn>
      </div>
    </div>
  )
}
