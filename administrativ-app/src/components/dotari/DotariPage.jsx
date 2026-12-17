import { useCallback, useEffect, useMemo, useState } from 'react'
import Alegere from '@shared/Alegere'
import DataInput from '@shared/DataInput'
import { supabase } from '../../supabaseClient'
import { incarcaGestiune, toate } from '../../lib/gestiune'
import { incarcaAngajati } from '../../lib/angajati'
import { data, mesajEroare, norm, nr } from '../../lib/format'
import { descarcaDocument } from '../../lib/documenteWord'
import { Btn, Camp, Card, CutieTabel, Eroare, Gol, INPUT, PageHeader, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import DocumentForm from '../gestiune/DocumentForm'

// Dotări angajați: ce a primit fiecare (obiecte în folosință + conturi), primire și lichidare.
export default function DotariPage() {
  const [idx, setIdx] = useState(null)
  const [angajati, setAngajati] = useState([])
  const [procese, setProcese] = useState([])
  const [conturi, setConturi] = useState([])
  const [deP, setDeP] = useState([])
  const [sabloane, setSabloane] = useState([])
  const [ales, setAles] = useState(null)
  const [cautare, setCautare] = useState('')
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    try {
      const [g, a, p, c, d, s] = await Promise.all([
        incarcaGestiune(supabase),
        incarcaAngajati(supabase),
        toate(() => supabase.from('adm_dot_procese').select('*, adm_dot_pasi(*)').order('created_at', { ascending: false })),
        toate(() => supabase.from('adm_reg_conturi').select('*, element:adm_reg_elemente(nume)')),
        supabase.rpc('adm_dot_de_pregatit'),
        supabase.from('adm_dot_sabloane').select('*').order('ordine'),
      ])
      setIdx(g); setAngajati(a); setProcese(p); setConturi(c); setDeP(d.data || []); setSabloane(s.data || [])
    } catch (e) {
      setEroare(e.message)
    }
  }, [])
  useEffect(() => { incarca() }, [incarca])

  // Pentru fiecare angajat: obiectele lui în folosință și conturile active
  const dotari = useMemo(() => {
    if (!idx) return new Map()
    const m = new Map()
    for (const l of idx.locuri.filter((x) => x.tip === 'persoana')) {
      const obiecte = idx.stoc.filter((s) => s.loc_id === l.id && Number(s.cantitate) > 0)
      m.set(l.angajat_id, { loc: l, obiecte, conturi: [] })
    }
    for (const c of conturi.filter((x) => !x.inchis_la)) {
      if (!m.has(c.angajat_id)) m.set(c.angajat_id, { loc: null, obiecte: [], conturi: [] })
      m.get(c.angajat_id).conturi.push(c)
    }
    return m
  }, [idx, conturi])

  if (eroare && !idx) return <Eroare>{eroare}</Eroare>
  if (!idx) return <SeIncarca />

  const deschise = procese.filter((p) => p.stare === 'deschis')
  const areCeva = (id) => { const d = dotari.get(id); return !!d && (d.obiecte.length > 0 || d.conturi.length > 0) }
  const cuDotari = angajati.filter((a) => areCeva(a.id) || deschise.some((p) => p.angajat_id === a.id))
  const gasiti = cautare.length >= 2 ? angajati.filter((a) => norm(a.nume_complet).includes(norm(cautare))).slice(0, 10) : []
  const angAles = angajati.find((a) => a.id === ales)

  return (
    <div>
      <PageHeader titlu="Dotări angajați" descriere="Ce a primit fiecare angajat (obiecte de inventar în folosință) și ce conturi are, pentru primire și lichidare." />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex-[0_1_280px] space-y-3">
          <input className={INPUT} placeholder="Caută angajat…" value={cautare} onChange={(e) => setCautare(e.target.value)} aria-label="Caută angajat" />
          {gasiti.length > 0 && (
            <div className="space-y-1">{gasiti.map((a) => <Persoana key={a.id} a={a} activ={ales === a.id} onClick={() => { setAles(a.id); setCautare('') }} info={rezumat(dotari.get(a.id))} />)}</div>
          )}
          {deP.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B6E75]">De pregătit (din HR)</p>
              {deP.map((d) => (
                <Persoana key={d.angajat_id + d.fel} a={{ id: d.angajat_id, nume_complet: d.nume }} activ={ales === d.angajat_id} onClick={() => setAles(d.angajat_id)}
                  eticheta={<Pill culoare={d.fel === 'lichidare' ? 'rosu' : 'albastru'}>{d.fel === 'lichidare' ? 'Lichidare' : 'Primire'} · {data(d.data)}</Pill>} />
              ))}
            </div>
          )}
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B6E75]">Cu dotări sau procese deschise</p>
            {cuDotari.length === 0 ? <p className="text-[13px] text-[#6B6E75]">Niciunul încă.</p> : cuDotari.map((a) => {
              const p = deschise.find((x) => x.angajat_id === a.id)
              return <Persoana key={a.id} a={a} activ={ales === a.id} onClick={() => setAles(a.id)} info={rezumat(dotari.get(a.id))}
                eticheta={p && <Pill culoare={p.fel === 'lichidare' ? 'rosu' : 'albastru'}>{p.fel === 'lichidare' ? 'Lichidare' : 'Primire'} în curs</Pill>} />
            })}
          </div>
        </div>
        <div className="min-w-0 flex-[999_1_560px]">
          {angAles ? (
            <DetaliuAngajat key={angAles.id} idx={idx} angajat={angAles} dotare={dotari.get(angAles.id)} procese={procese.filter((p) => p.angajat_id === angAles.id)}
              sabloane={sabloane} dePregatit={deP.find((d) => d.angajat_id === angAles.id)} onSchimbare={incarca} />
          ) : <Gol>Alege un angajat din stânga.</Gol>}
        </div>
      </div>
    </div>
  )
}

const rezumat = (d) => (d ? `${nr(d.obiecte.reduce((s, o) => s + Number(o.cantitate), 0))} obiecte · ${d.conturi.length} conturi` : 'nimic în folosință')

function Persoana({ a, activ, onClick, info, eticheta }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full flex-col gap-0.5 rounded-[10px] border bg-white px-3 py-2.5 text-left ${activ ? 'border-[#26282D]' : 'border-[#E5E6E8] hover:border-[#A0A3AA]'}`}>
      <span className="text-[14px] font-medium">{a.nume_complet}</span>
      {info && <span className="text-xs text-[#6B6E75]">{info}</span>}
      {eticheta && <span>{eticheta}</span>}
    </button>
  )
}

function DetaliuAngajat({ idx, angajat, dotare, procese, sabloane, dePregatit, onSchimbare }) {
  const [vedere, setVedere] = useState(procese.some((p) => p.stare === 'deschis') ? 'proces' : 'are')
  const [inceput, setInceput] = useState(null) // {fel}
  const [sablon, setSablon] = useState('')
  const [dataTinta, setDataTinta] = useState(dePregatit?.data || '')
  const [pasNou, setPasNou] = useState('')
  const [folosinta, setFolosinta] = useState(false)
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const deschis = procese.find((p) => p.stare === 'deschis')
  const pasi = [...(deschis?.adm_dot_pasi || [])].sort((a, b) => a.ordine - b.ordine)
  const facute = pasi.filter((p) => p.facut).length

  async function rpc(nume, args) {
    setEroare(''); setLucru(true)
    const { error } = await supabase.rpc(nume, args)
    setLucru(false)
    if (error) { setEroare(mesajEroare(error)); return false }
    onSchimbare()
    return true
  }

  async function incepe() {
    const ok = await rpc('adm_dot_creeaza', { p_angajat: angajat.id, p_fel: inceput.fel, p_data: dataTinta || null, p_sablon: sablon || null })
    if (ok) { setInceput(null); setVedere('proces') }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-medium">{angajat.nume_complet}</h2>
          {dePregatit && <p className="text-[13px] text-[#6B6E75]">{dePregatit.fel === 'lichidare' ? `Contractul se încheie pe ${data(dePregatit.data)} (din HR)` : `Începe pe ${data(dePregatit.data)} (din HR)`}</p>}
        </div>
        <div role="tablist" className="flex gap-1">
          {[['are', 'Ce are'], ['proces', deschis ? (deschis.fel === 'lichidare' ? 'Lichidare' : 'Primire') : 'Primire / lichidare']].map(([k, n]) => (
            <button key={k} type="button" role="tab" aria-selected={vedere === k} onClick={() => setVedere(k)}
              className={`min-h-[34px] rounded-[7px] border px-3 text-[13px] ${vedere === k ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#DFE0E3] bg-white'}`}>{n}</button>
          ))}
        </div>
      </div>

      {vedere === 'are' && (
        <>
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-medium">Obiecte în folosință</h3>
              <Btn variant="small" onClick={() => setFolosinta(true)}>+ Dă în folosință</Btn>
            </div>
            {!dotare?.obiecte.length ? <p className="text-[13px] text-[#6B6E75]">Nimic în folosință.</p> : (
              <CutieTabel>
                <table className={TABEL}>
                  <thead><tr><th scope="col" className={TH}>Obiect</th><th scope="col" className={TH}>Cod inventar</th><th scope="col" className={`${TH} text-right`}>Cantitate</th></tr></thead>
                  <tbody>
                    {dotare.obiecte.map((o) => {
                      const a = idx.art.get(o.articol_id)
                      const v = idx.varianta.get(o.varianta_id)
                      return <tr key={o.varianta_id}><td className={TD}>{a?.denumire}{v?.nume ? ` · ${v.nume}` : ''}</td><td className={TD}>{a?.cod_inventar || '—'}</td><td className={`${TD} text-right`}>{nr(o.cantitate)}</td></tr>
                    })}
                  </tbody>
                </table>
              </CutieTabel>
            )}
          </section>
          <section>
            <h3 className="mb-2 text-[15px] font-medium">Conturi</h3>
            {!dotare?.conturi.length ? <p className="text-[13px] text-[#6B6E75]">Niciun cont activ. Conturile se adaugă din Registru, la serviciul respectiv (tip „Serviciu cu conturi”).</p> : (
              <ul className="space-y-1 text-[13px]">{dotare.conturi.map((c) => <li key={c.id}>• {c.element?.nume}{c.cont ? ` · ${c.cont}` : ''} <span className="text-[#6B6E75]">din {data(c.de_la)}</span></li>)}</ul>
            )}
          </section>
        </>
      )}

      {vedere === 'proces' && (
        deschis ? (
          <>
            <div className="space-y-1.5">
              <div className="flex justify-between text-[13px]"><span className="font-medium">{deschis.fel === 'lichidare' ? 'Lichidare' : 'Primire'}: {facute} din {pasi.length} gata</span>{deschis.data_tinta && <span className="text-[#6B6E75]">termen {data(deschis.data_tinta)}</span>}</div>
              <div className="h-2 overflow-hidden rounded-full bg-[#EEEFF1]"><div className="h-full bg-[#26282D]" style={{ width: `${pasi.length ? (facute / pasi.length) * 100 : 0}%` }} /></div>
            </div>
            <ul className="divide-y divide-[#EEEFF1] rounded-[10px] border border-[#E5E6E8]">
              {pasi.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 text-[13px]">
                  <label className="flex flex-1 items-center gap-2.5">
                    <input type="checkbox" className="h-4 w-4" checked={p.facut} disabled={lucru || (p.fel === 'obiect' && p.facut)}
                      onChange={(e) => rpc('adm_dot_bifeaza', { p_pas: p.id, p_facut: e.target.checked })} />
                    <span className={p.facut ? 'text-[#6B6E75] line-through' : ''}>{p.text}</span>
                  </label>
                  {p.fel === 'obiect' && !p.facut && <span className="text-xs text-[#6B6E75]">bifat = se face bonul de restituire</span>}
                  {p.document_id && <Btn variant="link" onClick={() => descarcaDocument(supabase, p.document_id).catch((e) => setEroare(e.message))}>Bon de restituire</Btn>}
                  {p.fel === 'cont' && <Pill>cont</Pill>}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <input className={`${INPUT} !w-auto flex-1`} value={pasNou} onChange={(e) => setPasNou(e.target.value)} placeholder="Alt pas (ex. Predă proiectele în lucru)" aria-label="Pas nou" maxLength={200} />
              <Btn onClick={async () => { if (await rpc('adm_dot_adauga_pas', { p_proces: deschis.id, p_text: pasNou })) setPasNou('') }} disabled={!pasNou.trim()}>+ Adaugă pas</Btn>
            </div>
            <Eroare>{eroare}</Eroare>
            <div className="flex flex-wrap justify-end gap-2">
              <Btn variant="danger" onClick={() => window.confirm('Anulezi procesul? Pașii făcuți rămân făcuți.') && rpc('adm_dot_inchide', { p_proces: deschis.id, p_stare: 'anulat' })}>Anulează</Btn>
              <Btn variant="primary" disabled={facute < pasi.length || lucru} onClick={() => rpc('adm_dot_inchide', { p_proces: deschis.id, p_stare: 'finalizat' })}>Finalizează {deschis.fel === 'lichidare' ? 'lichidarea' : 'primirea'}</Btn>
            </div>
          </>
        ) : inceput ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Camp eticheta="Șablon de pași">
                <Alegere className={INPUT} value={sablon} onChange={(e) => setSablon(e.target.value)}>
                  <option value="">Fără șablon</option>
                  {sabloane.filter((s) => s.fel === inceput.fel).map((s) => <option key={s.id} value={s.id}>{s.nume}</option>)}
                </Alegere>
              </Camp>
              <Camp eticheta="Termen (opțional)"><DataInput className={INPUT} value={dataTinta} onChange={(e) => setDataTinta(e.target.value)} /></Camp>
            </div>
            {inceput.fel === 'lichidare' && <p className="text-[13px] text-[#6B6E75]">Se adaugă singure: fiecare obiect din folosință (de returnat) și fiecare cont activ (de închis).</p>}
            <Eroare>{eroare}</Eroare>
            <div className="flex justify-end gap-2"><Btn onClick={() => setInceput(null)}>Renunț</Btn><Btn variant="primary" onClick={incepe} disabled={lucru}>Începe</Btn></div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[13px] text-[#6B6E75]">Nicio primire sau lichidare în curs.</p>
            <div className="flex flex-wrap gap-2">
              <Btn variant={dePregatit?.fel === 'primire' ? 'primary' : 'secondary'} onClick={() => { setInceput({ fel: 'primire' }); setSablon(sabloane.find((s) => s.fel === 'primire')?.id || '') }}>Începe primirea</Btn>
              <Btn variant={dePregatit?.fel === 'lichidare' ? 'primary' : 'secondary'} onClick={() => { setInceput({ fel: 'lichidare' }); setSablon(sabloane.find((s) => s.fel === 'lichidare')?.id || '') }}>Începe lichidarea</Btn>
            </div>
            {procese.filter((p) => p.stare !== 'deschis').length > 0 && (
              <ul className="space-y-1 text-[13px] text-[#6B6E75]">
                {procese.filter((p) => p.stare !== 'deschis').map((p) => <li key={p.id}>{p.fel === 'lichidare' ? 'Lichidare' : 'Primire'} {p.stare === 'finalizat' ? 'finalizată' : 'anulată'} pe {data(p.finalizat_la)}</li>)}
              </ul>
            )}
          </div>
        )
      )}

      {folosinta && (
        <DocumentForm idx={idx} preset={{ tip: 'folosinta', angajat_id: angajat.id, blocat: true }} titlu={`Dă în folosință: ${angajat.nume_complet}`} onClose={() => setFolosinta(false)} onSalvat={onSchimbare} />
      )}
    </Card>
  )
}
