import { useCallback, useEffect, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import DataInput from '@shared/DataInput'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { FELURI_PERIOADA, dinRegistrulVechi, stareObligatie, textPerioada, textUltima, textUrmator, valoareCamp } from '../../lib/registru'
import { numeAngajat } from '../../lib/angajati'
import { data, lei2, mesajEroare, nr } from '../../lib/format'
import { Btn, Camp, CutieTabel, Eroare, INPUT, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import Fisiere from '../Fisiere'
import ElementCampuri from './ElementCampuri'
import MutaTip from './MutaTip'

const REZULTAT = { conform: ['Conform', 'verde'], observatii: ['Cu observații', 'galben'], neconform: ['Neconform', 'rosu'] }

// Fereastra unui element din registru: date, obligații, intervenții, defecțiuni, conturi, fișiere.
export default function ElementFereastra({ r, angajati, elementId, defectiuneId, mutaTip, onClose, onSchimbare }) {
  const [el, setEl] = useState(null)
  const [obl, setObl] = useState([])
  const [intv, setIntv] = useState([])
  const [def, setDef] = useState([])
  const [conturi, setConturi] = useState([])
  const [mod, setMod] = useState(defectiuneId ? { fel: 'interventie', defectiune: defectiuneId } : mutaTip ? { fel: 'tip' } : null)
  const [eroare, setEroare] = useState('')
  const [extins, setExtins] = useState(null)

  const incarca = useCallback(async () => {
    const [e, o, i, d, c] = await Promise.all([
      supabase.from('adm_reg_elemente').select('*').eq('id', elementId).single(),
      supabase.from('adm_reg_obligatii').select('*').eq('element_id', elementId).order('ordine'),
      supabase.from('adm_reg_interventii').select('*').eq('element_id', elementId).order('data', { ascending: false }),
      supabase.from('adm_reg_defectiuni').select('*').eq('element_id', elementId).order('raportat_la', { ascending: false }),
      supabase.from('adm_reg_conturi').select('*').eq('element_id', elementId).order('created_at'),
    ])
    if (e.error) return setEroare(e.error.message)
    setEl(e.data); setObl(o.data || []); setIntv(i.data || []); setDef(d.data || []); setConturi(c.data || [])
  }, [elementId])
  useEffect(() => { incarca() }, [incarca])

  const dupa = () => { setMod(null); incarca(); onSchimbare() }

  if (!el) return <Fereastra titlu="Registru" onClose={onClose}><div className="p-5">{eroare ? <Eroare>{eroare}</Eroare> : <SeIncarca />}</div></Fereastra>

  const tip = r.tip.get(el.tip_id)
  const cat = r.cat.get(tip?.categorie_id)
  const firma = r.firme.find((f) => f.id === el.firma_id)
  const deschise = def.filter((d) => d.stare !== 'rezolvat')

  return (
    <Fereastra
      titlu={el.nume}
      subtitlu={[cat?.nume, tip?.nume, r.locatii.find((l) => l.id === el.locatie_id)?.nume, r.responsabili.find((x) => x.id === el.responsabil_id)?.nume, firma?.nume].filter(Boolean).join(' · ')}
      onClose={onClose}
      latime="max-w-[960px]"
      subsol={!mod && <>
        <Btn onClick={() => setMod({ fel: 'tip' })}>{dinRegistrulVechi(r, el) ? 'Mută în tipul potrivit' : 'Mută în alt tip'}</Btn>
        <Btn onClick={() => setMod({ fel: 'editare' })}>Editează</Btn>
        <Btn variant="primary" onClick={() => setMod({ fel: 'interventie' })}>Înregistrează intervenție</Btn>
      </>}
    >
      <div className="space-y-5 p-4 sm:p-5">
        {mod?.fel === 'editare' ? (
          <ElementCampuri r={r} angajati={angajati} element={el} onAnuleaza={() => setMod(null)} onSalvat={dupa} />
        ) : mod?.fel === 'tip' ? (
          <MutaTip r={r} angajati={angajati} el={el} obl={obl} onAnuleaza={() => setMod(null)} onSalvat={dupa} />
        ) : (
          <>
            {dinRegistrulVechi(r, el) && !mod && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#F1DDB2] bg-[#FFF8EA] px-3.5 py-2.5 text-[13px]">
                <span>Vine din registrul vechi, fără obligațiile tipului (ex. ITP, RCA).</span>
                <Btn variant="small" onClick={() => setMod({ fel: 'tip' })}>Mută în tipul potrivit ›</Btn>
              </div>
            )}
            {!el.activ && <Eroare>Element inactiv: nu mai primește alerte.</Eroare>}
            {((tip?.campuri || []).length > 0 || el.km_actual != null || el.angajat_id || el.note) && (
              <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
                {(tip?.campuri || []).map((c) => (
                  <div key={c.cheie} className="flex justify-between gap-3 border-b border-[#F0F0F2] py-1"><dt className="text-[#6B6E75]">{c.eticheta}</dt><dd className="text-right">{valoareCamp(c, el.valori?.[c.cheie], { firme: r.firme, angajati })}</dd></div>
                ))}
                {el.km_actual != null && <div className="flex justify-between gap-3 border-b border-[#F0F0F2] py-1"><dt className="text-[#6B6E75]">Kilometraj</dt><dd>{nr(el.km_actual)} km{el.km_actualizat ? ` (${data(el.km_actualizat)})` : ''}</dd></div>}
                {el.angajat_id && <div className="flex justify-between gap-3 border-b border-[#F0F0F2] py-1"><dt className="text-[#6B6E75]">Alocat la</dt><dd>{numeAngajat(angajati, el.angajat_id)}</dd></div>}
                {el.note && <div className="py-1 sm:col-span-2"><dt className="text-[#6B6E75]">Note</dt><dd>{el.note}</dd></div>}
              </dl>
            )}

            {mod?.fel === 'interventie' && (
              <InterventieForm r={r} el={el} tip={tip} obl={obl} def={deschise} presetObl={mod.obligatie} presetDef={mod.defectiune} onAnuleaza={() => setMod(null)} onSalvat={dupa} />
            )}

            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium">Obligații</h3>
                {!mod && <Btn variant="small" onClick={() => setMod({ fel: 'obligatie' })}>+ Obligație</Btn>}
              </div>
              {mod?.fel === 'obligatie' && <ObligatieForm el={el} tip={tip} obligatie={mod.obligatie} onAnuleaza={() => setMod(null)} onSalvat={dupa} />}
              {obl.length === 0 ? <p className="text-[13px] text-[#6B6E75]">Nicio obligație. Adaugă una (ex. verificare anuală) ca să primești alerte.</p> : (
                <CutieTabel>
                  <table className={TABEL}>
                    <thead><tr>
                      <th scope="col" className={TH}>Obligație</th><th scope="col" className={TH}>Periodicitate</th><th scope="col" className={TH}>Ultima</th>
                      <th scope="col" className={TH}>Următoarea</th><th scope="col" className={TH}>Stare</th><th scope="col" className={TH}><span className="sr-only">Acțiuni</span></th>
                    </tr></thead>
                    <tbody>
                      {obl.map((o) => {
                        const s = stareObligatie(o, el)
                        return (
                          <tr key={o.id}>
                            <td className={`${TD} font-medium`}>{o.nume}</td>
                            <td className={TD}>{textPerioada(o, tip)}</td>
                            <td className={`${TD} whitespace-nowrap`}>{textUltima(o)}</td>
                            <td className={`${TD} whitespace-nowrap`}>{textUrmator(o)}</td>
                            <td className={TD}><Pill culoare={s.culoare}>{s.text}</Pill></td>
                            <td className={`${TD} whitespace-nowrap text-right`}>
                              {!mod && <>
                                <Btn variant="link" onClick={() => setMod({ fel: 'interventie', obligatie: o.id })}>Înregistrează</Btn>
                                <Btn variant="link" onClick={() => setMod({ fel: 'obligatie', obligatie: o })}>Modifică</Btn>
                              </>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </CutieTabel>
              )}
            </section>

            {deschise.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-[15px] font-medium">Defecțiuni deschise</h3>
                {deschise.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#F3C6C1] bg-[#FEF6F5] px-3.5 py-2.5 text-[13px]">
                    <span>{d.descriere} <span className="text-[#6B6E75]">· {numeAngajat(angajati, d.raportat_de)}, {data(d.raportat_la)}</span></span>
                    {!mod && <Btn variant="small" onClick={() => setMod({ fel: 'interventie', defectiune: d.id })}>Rezolvă printr-o intervenție</Btn>}
                  </div>
                ))}
              </section>
            )}

            {tip?.are_conturi && <Conturi el={el} conturi={conturi} angajati={angajati} onSchimbare={incarca} />}

            <section>
              <h3 className="mb-2 text-[15px] font-medium">Istoric intervenții</h3>
              {intv.length === 0 ? <p className="text-[13px] text-[#6B6E75]">Nicio intervenție înregistrată.</p> : (
                <CutieTabel>
                  <table className={TABEL}>
                    <thead><tr>
                      <th scope="col" className={TH}>Data</th><th scope="col" className={TH}>Ce s-a făcut</th><th scope="col" className={TH}>Firmă</th>
                      <th scope="col" className={`${TH} text-right`}>Cost</th><th scope="col" className={TH}>Rezultat</th><th scope="col" className={TH}><span className="sr-only">Fișiere</span></th>
                    </tr></thead>
                    <tbody>
                      {intv.map((i) => (
                        <FragmentInterventie key={i.id} i={i} obl={obl} r={r} extins={extins === i.id} onComuta={() => setExtins(extins === i.id ? null : i.id)} />
                      ))}
                    </tbody>
                  </table>
                </CutieTabel>
              )}
            </section>

            <Fisiere entitate="element" entitateId={el.id} titlu="Documente ale elementului (contract, carte tehnică, certificat)" />
            <Eroare>{eroare}</Eroare>
          </>
        )}
      </div>
    </Fereastra>
  )
}

function FragmentInterventie({ i, obl, r, extins, onComuta }) {
  const o = obl.find((x) => x.id === i.obligatie_id)
  return (
    <>
      <tr>
        <td className={`${TD} whitespace-nowrap`}>{data(i.data)}</td>
        <td className={TD}>{[o?.nume, i.descriere].filter(Boolean).join(' · ') || '—'}{i.km != null && <div className="text-xs text-[#6B6E75]">{nr(i.km)} km</div>}</td>
        <td className={TD}>{r.firme.find((f) => f.id === i.firma_id)?.nume || '—'}</td>
        <td className={`${TD} text-right`}>{i.cost != null ? lei2(i.cost) : '—'}</td>
        <td className={TD}><Pill culoare={REZULTAT[i.rezultat][1]}>{REZULTAT[i.rezultat][0]}</Pill></td>
        <td className={`${TD} text-right`}><Btn variant="link" onClick={onComuta}>{extins ? 'Ascunde' : 'Fișiere'}</Btn></td>
      </tr>
      {extins && <tr><td colSpan={6} className={`${TD} bg-[#FAFAFB]`}><Fisiere entitate="interventie" entitateId={i.id} titlu="Buletin, factură, deviz" /></td></tr>}
    </>
  )
}

function InterventieForm({ r, el, tip, obl, def, presetObl, presetDef, onAnuleaza, onSalvat }) {
  const [f, setF] = useState({ data: aziIso(), obligatie_id: presetObl || '', descriere: '', firma_id: el.firma_id || '', cost: '', rezultat: 'conform', km: '', defectiune_id: presetDef || '', dataNoua: '' })
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const o = obl.find((x) => x.id === f.obligatie_id)
  const campData = o?.per_fel === 'camp' ? (tip?.campuri || []).find((c) => c.cheie === o.per_camp) : null
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function salveaza() {
    setEroare('')
    if (!f.data) return setEroare('Alege data.')
    if (!f.obligatie_id && !f.descriere.trim()) return setEroare('Alege obligația sau scrie ce s-a făcut.')
    setLucru(true)
    const { error } = await supabase.from('adm_reg_interventii').insert({
      element_id: el.id, obligatie_id: f.obligatie_id || null, defectiune_id: f.defectiune_id || null, data: f.data,
      descriere: f.descriere.trim() || null, firma_id: f.firma_id || null, cost: f.cost === '' ? null : Number(f.cost),
      rezultat: f.rezultat, km: f.km === '' ? null : Number(f.km),
    })
    if (!error && campData && f.dataNoua) {
      await supabase.from('adm_reg_elemente').update({ valori: { ...el.valori, [campData.cheie]: f.dataNoua } }).eq('id', el.id)
    }
    if (!error && o?.per_fel === 'manual' && f.dataNoua) {
      await supabase.from('adm_reg_obligatii').update({ data_ultima: f.data, data_urmatoare: f.dataNoua }).eq('id', o.id)
    }
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onSalvat()
  }

  return (
    <div className="space-y-3 rounded-[10px] border border-[#DFE0E3] bg-[#FAFAFB] p-4">
      <h3 className="text-[15px] font-medium">Intervenție nouă</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <Camp eticheta="Data"><DataInput className={INPUT} value={f.data} onChange={set('data')} /></Camp>
        <Camp eticheta="Pentru obligația">
          <Alegere className={INPUT} value={f.obligatie_id} onChange={set('obligatie_id')}>
            <option value="">Fără (reparație, altceva)</option>
            {obl.map((x) => <option key={x.id} value={x.id}>{x.nume}</option>)}
          </Alegere>
        </Camp>
        <Camp eticheta="Rezultat">
          <Alegere className={INPUT} value={f.rezultat} onChange={set('rezultat')}>
            <option value="conform">Conform</option><option value="observatii">Cu observații</option><option value="neconform">Neconform</option>
          </Alegere>
        </Camp>
        <Camp eticheta="Firmă">
          <Alegere className={INPUT} value={f.firma_id} onChange={set('firma_id')}>
            <option value="">—</option>
            {r.firme.map((x) => <option key={x.id} value={x.id}>{x.nume}</option>)}
          </Alegere>
        </Camp>
        <Camp eticheta="Cost (lei)"><input className={INPUT} type="number" min="0" step="0.01" value={f.cost} onChange={set('cost')} /></Camp>
        {(o?.per_fel === 'km' || el.km_actual != null) && <Camp eticheta="Kilometraj"><input className={INPUT} type="number" min="0" value={f.km} onChange={set('km')} /></Camp>}
        {campData && <Camp eticheta={`Noul „${campData.eticheta}”`} ajutor="Termenul următor se ia de aici"><DataInput className={INPUT} value={f.dataNoua} onChange={set('dataNoua')} /></Camp>}
        {o?.per_fel === 'manual' && <Camp eticheta="Următorul termen"><DataInput className={INPUT} value={f.dataNoua} onChange={set('dataNoua')} /></Camp>}
        {def.length > 0 && (
          <Camp eticheta="Rezolvă defecțiunea">
            <Alegere className={INPUT} value={f.defectiune_id} onChange={set('defectiune_id')}>
              <option value="">—</option>
              {def.map((d) => <option key={d.id} value={d.id}>{d.descriere.slice(0, 60)}</option>)}
            </Alegere>
          </Camp>
        )}
      </div>
      <Camp eticheta="Ce s-a făcut"><input className={INPUT} value={f.descriere} onChange={set('descriere')} maxLength={300} /></Camp>
      <p className="text-xs text-[#6B6E75]">După salvare poți atașa buletinul sau factura, din Istoric intervenții › Fișiere.</p>
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2"><Btn onClick={onAnuleaza}>Anulează</Btn><Btn variant="primary" onClick={salveaza} disabled={lucru}>{lucru ? 'Se salvează…' : 'Salvează intervenția'}</Btn></div>
    </div>
  )
}

function ObligatieForm({ el, tip, obligatie, onAnuleaza, onSalvat }) {
  const [f, setF] = useState({
    nume: obligatie?.nume || '', per_fel: obligatie?.per_fel || 'ani', per_valoare: obligatie?.per_valoare ?? 1, per_luni_alt: obligatie?.per_luni_alt ?? '',
    per_camp: obligatie?.per_camp || '', alerta1: obligatie?.alerta1 ?? 30, alerta2: obligatie?.alerta2 ?? 7,
    data_ultima: obligatie?.data_ultima || '', data_urmatoare: obligatie?.data_urmatoare || '', activ: obligatie?.activ ?? true,
  })
  const [eroare, setEroare] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const campuriData = (tip?.campuri || []).filter((c) => c.fel === 'data')

  async function salveaza() {
    setEroare('')
    if (!f.nume.trim()) return setEroare('Scrie numele obligației.')
    const p = {
      element_id: el.id, nume: f.nume.trim(), per_fel: f.per_fel,
      per_valoare: ['zile', 'luni', 'ani', 'km'].includes(f.per_fel) ? Number(f.per_valoare) || null : null,
      per_luni_alt: f.per_fel === 'km' && f.per_luni_alt !== '' ? Number(f.per_luni_alt) : null,
      per_camp: f.per_fel === 'camp' ? f.per_camp || null : null,
      alerta1: Number(f.alerta1) || 30, alerta2: Number(f.alerta2) || 7,
      data_ultima: f.data_ultima || null, data_urmatoare: f.per_fel === 'manual' ? f.data_urmatoare || null : null, activ: f.activ,
    }
    if (['zile', 'luni', 'ani', 'km'].includes(f.per_fel) && !p.per_valoare) return setEroare('Scrie la cât timp (sau câți km).')
    if (f.per_fel === 'camp' && !p.per_camp) return setEroare('Alege câmpul cu data.')
    const { error } = obligatie
      ? await supabase.from('adm_reg_obligatii').update(p).eq('id', obligatie.id)
      : await supabase.from('adm_reg_obligatii').insert(p)
    if (error) return setEroare(mesajEroare(error))
    onSalvat()
  }

  async function sterge() {
    if (!window.confirm(`Ștergi obligația „${obligatie.nume}”? Intervențiile rămân în istoric.`)) return
    const { error } = await supabase.from('adm_reg_obligatii').delete().eq('id', obligatie.id)
    if (error) return setEroare(mesajEroare(error))
    onSalvat()
  }

  return (
    <div className="mb-3 space-y-3 rounded-[10px] border border-[#DFE0E3] bg-[#FAFAFB] p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Camp eticheta="Obligație"><input className={INPUT} value={f.nume} onChange={set('nume')} maxLength={120} placeholder="ex. Verificare anuală" /></Camp>
        <Camp eticheta="Când se repetă">
          <Alegere className={INPUT} value={f.per_fel} onChange={set('per_fel')}>
            {FELURI_PERIOADA.filter(([k]) => k !== 'camp' || campuriData.length).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </Alegere>
        </Camp>
        {['zile', 'luni', 'ani', 'km'].includes(f.per_fel) && <Camp eticheta={f.per_fel === 'km' ? 'Câți km' : 'Câte'}><input className={INPUT} type="number" min="1" value={f.per_valoare} onChange={set('per_valoare')} /></Camp>}
        {f.per_fel === 'km' && <Camp eticheta="Sau după câte luni (opțional)"><input className={INPUT} type="number" min="1" value={f.per_luni_alt} onChange={set('per_luni_alt')} /></Camp>}
        {f.per_fel === 'camp' && (
          <Camp eticheta="Câmpul cu data">
            <Alegere className={INPUT} value={f.per_camp} onChange={set('per_camp')}>
              <option value="">Alege…</option>
              {campuriData.map((c) => <option key={c.cheie} value={c.cheie}>{c.eticheta}</option>)}
            </Alegere>
          </Camp>
        )}
        {f.per_fel === 'manual' && <Camp eticheta="Următorul termen"><DataInput className={INPUT} value={f.data_urmatoare} onChange={set('data_urmatoare')} /></Camp>}
        {!['camp', 'fara'].includes(f.per_fel) && <Camp eticheta="Ultima dată făcută"><DataInput className={INPUT} value={f.data_ultima} onChange={set('data_ultima')} /></Camp>}
        <Camp eticheta="Alertă cu câte zile înainte"><div className="flex gap-2"><input className={INPUT} type="number" min="1" value={f.alerta1} onChange={set('alerta1')} aria-label="Prima alertă" /><input className={INPUT} type="number" min="0" value={f.alerta2} onChange={set('alerta2')} aria-label="A doua alertă" /></div></Camp>
      </div>
      {obligatie && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.activ} onChange={set('activ')} /> Activă</label>}
      <Eroare>{eroare}</Eroare>
      <div className="flex flex-wrap justify-between gap-2">
        {obligatie ? <Btn variant="danger" onClick={sterge}>Șterge obligația</Btn> : <span />}
        <div className="flex gap-2"><Btn onClick={onAnuleaza}>Anulează</Btn><Btn variant="primary" onClick={salveaza}>Salvează</Btn></div>
      </div>
    </div>
  )
}

function Conturi({ el, conturi, angajati, onSchimbare }) {
  const [f, setF] = useState({ angajat_id: '', cont: '', de_la: aziIso() })
  const [eroare, setEroare] = useState('')
  async function adauga() {
    setEroare('')
    if (!f.angajat_id) return setEroare('Alege angajatul.')
    const { error } = await supabase.from('adm_reg_conturi').insert({ element_id: el.id, angajat_id: f.angajat_id, cont: f.cont.trim() || null, de_la: f.de_la || null })
    if (error) return setEroare(mesajEroare(error))
    setF({ angajat_id: '', cont: '', de_la: aziIso() })
    onSchimbare()
  }
  async function inchide(c) {
    const { error } = await supabase.from('adm_reg_conturi').update({ inchis_la: c.inchis_la ? null : aziIso() }).eq('id', c.id)
    if (error) return setEroare(mesajEroare(error))
    onSchimbare()
  }
  const active = conturi.filter((c) => !c.inchis_la)
  return (
    <section className="space-y-2">
      <h3 className="text-[15px] font-medium">Conturi ({active.length} active)</h3>
      <p className="text-xs text-[#6B6E75]">Cine are cont la acest serviciu. Fără parole: doar faptul că există contul. Lichidarea unui angajat arată automat conturile lui de închis.</p>
      {conturi.length > 0 && (
        <CutieTabel>
          <table className={TABEL}>
            <thead><tr><th scope="col" className={TH}>Angajat</th><th scope="col" className={TH}>Cont</th><th scope="col" className={TH}>De la</th><th scope="col" className={TH}>Stare</th><th scope="col" className={TH}><span className="sr-only">Acțiune</span></th></tr></thead>
            <tbody>
              {conturi.map((c) => (
                <tr key={c.id} className={c.inchis_la ? 'text-[#A0A3AA]' : ''}>
                  <td className={TD}>{numeAngajat(angajati, c.angajat_id)}</td>
                  <td className={TD}>{c.cont || '—'}</td>
                  <td className={TD}>{data(c.de_la)}</td>
                  <td className={TD}>{c.inchis_la ? <Pill>Închis {data(c.inchis_la)}</Pill> : <Pill culoare="verde">Activ</Pill>}</td>
                  <td className={`${TD} text-right`}><Btn variant="link" onClick={() => inchide(c)}>{c.inchis_la ? 'Redeschide' : 'Închide contul'}</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CutieTabel>
      )}
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_160px_auto]">
        <Camp eticheta="Angajat">
          <Alegere className={INPUT} value={f.angajat_id} onChange={(e) => setF((x) => ({ ...x, angajat_id: e.target.value }))}>
            <option value="">Alege…</option>
            {angajati.filter((a) => a.activ !== false).map((a) => <option key={a.id} value={a.id}>{a.nume_complet}</option>)}
          </Alegere>
        </Camp>
        <Camp eticheta="Cont (adresă, utilizator)"><input className={INPUT} value={f.cont} onChange={(e) => setF((x) => ({ ...x, cont: e.target.value }))} maxLength={160} /></Camp>
        <Camp eticheta="De la"><DataInput className={INPUT} value={f.de_la} onChange={(e) => setF((x) => ({ ...x, de_la: e.target.value }))} /></Camp>
        <Btn onClick={adauga}>+ Adaugă cont</Btn>
      </div>
      <Eroare>{eroare}</Eroare>
    </section>
  )
}
