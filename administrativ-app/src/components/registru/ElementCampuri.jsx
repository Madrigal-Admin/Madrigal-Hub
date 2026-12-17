import { useState } from 'react'
import Alegere from '@shared/Alegere'
import DataInput from '@shared/DataInput'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { mesajEroare } from '../../lib/format'
import { Btn, Camp, Eroare, INPUT } from '../ui'

// Un câmp definit în tipul elementului (Setări › Tipuri registru)
export function CampDinamic({ camp, valoare, onChange, firme, angajati }) {
  const v = valoare ?? ''
  switch (camp.fel) {
    case 'data': return <DataInput className={INPUT} value={v} onChange={(e) => onChange(e.target.value || null)} />
    case 'numar':
    case 'suma': return <input className={INPUT} type="number" step={camp.fel === 'suma' ? '0.01' : 'any'} value={v} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
    case 'dadu': return (
      <Alegere className={INPUT} value={v === true ? 'da' : v === false ? 'nu' : ''} onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'da')}>
        <option value="">—</option><option value="da">Da</option><option value="nu">Nu</option>
      </Alegere>
    )
    case 'lista': return (
      <Alegere className={INPUT} value={v} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">—</option>
        {(camp.optiuni || []).map((o) => <option key={o} value={o}>{o}</option>)}
      </Alegere>
    )
    case 'persoana': return (
      <Alegere className={INPUT} value={v} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">—</option>
        {angajati.map((a) => <option key={a.id} value={a.id}>{a.nume_complet}</option>)}
      </Alegere>
    )
    case 'firma': return (
      <Alegere className={INPUT} value={v} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">—</option>
        {firme.map((f) => <option key={f.id} value={f.id}>{f.nume}</option>)}
      </Alegere>
    )
    default: return <input className={INPUT} value={v} onChange={(e) => onChange(e.target.value)} maxLength={300} />
  }
}

// Formularul unui element din registru (nou sau existent)
export default function ElementCampuri({ r, angajati, element, onSalvat, onAnuleaza }) {
  const [f, setF] = useState({
    tip_id: element?.tip_id || '',
    nume: element?.nume || '',
    locatie_id: element?.locatie_id || '',
    responsabil_id: element?.responsabil_id || r.responsabili[0]?.id || '',
    firma_id: element?.firma_id || '',
    angajat_id: element?.angajat_id || '',
    note: element?.note || '',
    activ: element?.activ ?? true,
    km_actual: element?.km_actual ?? '',
  })
  const [valori, setValori] = useState(element?.valori || {})
  const [salvare, setSalvare] = useState(false)
  const [eroare, setEroare] = useState('')
  const tip = r.tip.get(f.tip_id)
  const cuKm = r.obligTip.some((o) => o.tip_id === f.tip_id && o.per_fel === 'km') || element?.km_actual != null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function salveaza(e) {
    e.preventDefault()
    setEroare('')
    if (!f.tip_id) return setEroare('Alege tipul.')
    if (!f.nume.trim()) return setEroare('Scrie numele.')
    const lipsa = (tip?.campuri || []).filter((c) => c.obligatoriu && (valori[c.cheie] == null || valori[c.cheie] === ''))
    if (lipsa.length) return setEroare(`Completează: ${lipsa.map((c) => c.eticheta).join(', ')}.`)
    setSalvare(true)
    const payload = {
      tip_id: f.tip_id, nume: f.nume.trim(), locatie_id: f.locatie_id || null, responsabil_id: f.responsabil_id || null,
      firma_id: f.firma_id || null, angajat_id: f.angajat_id || null, note: f.note.trim() || null, activ: f.activ, valori,
      ...(cuKm && f.km_actual !== '' && Number(f.km_actual) !== element?.km_actual ? { km_actual: Number(f.km_actual), km_actualizat: aziIso() } : {}),
    }
    const { data, error } = element
      ? await supabase.from('adm_reg_elemente').update(payload).eq('id', element.id).select().single()
      : await supabase.from('adm_reg_elemente').insert(payload).select().single()
    setSalvare(false)
    if (error) return setEroare(mesajEroare(error))
    onSalvat(data)
  }

  return (
    <form onSubmit={salveaza} className="space-y-4">
      {!element && (
        <Camp eticheta="Tip">
          <Alegere className={INPUT} value={f.tip_id} onChange={set('tip_id')}>
            <option value="">Alege tipul…</option>
            {r.categorii.map((c) => (
              <optgroup key={c.id} label={c.nume}>
                {r.tipuri.filter((t) => t.categorie_id === c.id).map((t) => <option key={t.id} value={t.id}>{t.nume}</option>)}
              </optgroup>
            ))}
          </Alegere>
        </Camp>
      )}
      {f.tip_id && (
        <>
          <Camp eticheta="Nume" ajutor="Cum îl recunoaște toată lumea, ex. „Dubiță Ford Transit” sau „madrigal.ro”"><input className={INPUT} value={f.nume} onChange={set('nume')} maxLength={160} /></Camp>
          {(tip?.campuri || []).length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {tip.campuri.map((c) => (
                <Camp key={c.cheie} eticheta={`${c.eticheta}${c.obligatoriu ? '' : ' (opțional)'}`}>
                  <CampDinamic camp={c} valoare={valori[c.cheie]} onChange={(v) => setValori((x) => ({ ...x, [c.cheie]: v }))} firme={r.firme} angajati={angajati} />
                </Camp>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Camp eticheta="Locație">
              <Alegere className={INPUT} value={f.locatie_id} onChange={set('locatie_id')}>
                <option value="">—</option>
                {r.locatii.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
              </Alegere>
            </Camp>
            <Camp eticheta="Cine răspunde">
              <Alegere className={INPUT} value={f.responsabil_id} onChange={set('responsabil_id')}>
                <option value="">—</option>
                {r.responsabili.map((x) => <option key={x.id} value={x.id}>{x.nume}</option>)}
              </Alegere>
            </Camp>
            <Camp eticheta="Firma care se ocupă (opțional)">
              <Alegere className={INPUT} value={f.firma_id} onChange={set('firma_id')}>
                <option value="">—</option>
                {r.firme.map((x) => <option key={x.id} value={x.id}>{x.nume}</option>)}
              </Alegere>
            </Camp>
            <Camp eticheta="Alocat la (opțional)">
              <Alegere className={INPUT} value={f.angajat_id} onChange={set('angajat_id')}>
                <option value="">—</option>
                {angajati.map((a) => <option key={a.id} value={a.id}>{a.nume_complet}</option>)}
              </Alegere>
            </Camp>
            {cuKm && <Camp eticheta="Kilometraj actual"><input className={INPUT} type="number" min="0" value={f.km_actual} onChange={set('km_actual')} /></Camp>}
          </div>
          <Camp eticheta="Note"><textarea className={INPUT} rows={2} value={f.note} onChange={set('note')} maxLength={1000} /></Camp>
          {element && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.activ} onChange={set('activ')} /> Activ (cele inactive nu mai primesc alerte)</label>}
          {!element && <p className="text-xs text-[#6B6E75]">Obligațiile tipului (ex. ITP, RCA) se adaugă singure; le poți ajusta în fereastra elementului.</p>}
        </>
      )}
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        <Btn variant="primary" type="submit" disabled={salvare || !f.tip_id}>{salvare ? 'Se salvează…' : 'Salvează'}</Btn>
      </div>
    </form>
  )
}
