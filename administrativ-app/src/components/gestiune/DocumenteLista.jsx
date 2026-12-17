import { useEffect, useMemo, useState } from 'react'
import Alegere from '@shared/Alegere'
import Fereastra from '@shared/Fereastra'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { toate } from '../../lib/gestiune'
import { incarcaAngajati, numeAngajat, numeScurt } from '../../lib/angajati'
import { SUBTIPURI, TIPURI_DOCUMENT, TITLU_DOCUMENT, data, lei2, mesajEroare, norm, nr } from '../../lib/format'
import { descarcaDocument } from '../../lib/documenteWord'
import { Btn, Camp, CutieTabel, Eroare, FilterChip, Gol, INPUT, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import Fisiere from '../Fisiere'

const CULOARE_TIP = { intrare: 'verde', iesire: 'rosu', transfer: 'albastru', folosinta: 'mov', retur: 'bronz', inventar: 'galben', vanzare: 'verde', inchidere: 'albastru' }

export default function DocumenteLista({ idx, versiune, onSchimbare }) {
  const an0 = Number(aziIso().slice(0, 4))
  const [an, setAn] = useState(String(an0))
  const [tip, setTip] = useState('')
  const [cautare, setCautare] = useState('')
  const [docs, setDocs] = useState(null)
  const [angajati, setAngajati] = useState([])
  const [deschis, setDeschis] = useState(null)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    let activ = true
    setDocs(null)
    Promise.all([
      toate(() => supabase.from('adm_documente').select('*, adm_linii(cantitate, pret, fel)').gte('data', `${an}-01-01`).lte('data', `${an}-12-31`).order('data', { ascending: false }).order('created_at', { ascending: false })),
      incarcaAngajati(supabase),
    ]).then(([d, a]) => { if (activ) { setDocs(d); setAngajati(a) } }).catch((e) => setEroare(e.message))
    return () => { activ = false }
  }, [an, versiune])

  const numeLoc = (id) => (id ? idx.loc.get(id)?.nume || '—' : '')
  const detalii = (d) => {
    if (d.tip === 'intrare') return [d.furnizor, d.factura, `→ ${numeLoc(d.in_loc_id)}`].filter(Boolean).join(' · ')
    if (d.tip === 'iesire') return `${numeLoc(d.din_loc_id)} · ${d.motiv || ''}`
    if (d.tip === 'vanzare') return [d.referinta, d.incasat != null ? `încasat ${lei2(d.incasat)}` : null].filter(Boolean).join(' · ')
    if (d.tip === 'inventar') return `${numeLoc(d.in_loc_id)}${d.motiv ? ` · ${d.motiv}` : ''}`
    if (d.tip === 'inchidere') return `${numeLoc(d.din_loc_id)} · încasat ${lei2(d.incasat)}`
    return `${numeLoc(d.din_loc_id)} → ${numeLoc(d.in_loc_id)}${d.motiv ? ` · ${d.motiv}` : ''}`
  }

  const filtrate = useMemo(() => {
    if (!docs) return []
    const q = norm(cautare)
    return docs.filter((d) => (!tip || d.tip === tip) && (!q || norm(`${d.cod} ${d.motiv || ''} ${d.furnizor || ''} ${d.factura || ''} ${d.referinta || ''}`).includes(q)))
  }, [docs, tip, cautare])

  const ani = Array.from({ length: 5 }, (_, i) => String(an0 - i))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${INPUT} sm:!w-64`} placeholder="Caută cod, motiv, furnizor…" value={cautare} onChange={(e) => setCautare(e.target.value)} aria-label="Caută document" />
        <Alegere className={`${INPUT} sm:!w-28`} value={an} onChange={(e) => setAn(e.target.value)} aria-label="Anul">
          {ani.map((a) => <option key={a} value={a}>{a}</option>)}
        </Alegere>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip activ={!tip} onClick={() => setTip('')}>Toate</FilterChip>
          {Object.entries(TIPURI_DOCUMENT).map(([t, n]) => <FilterChip key={t} activ={tip === t} onClick={() => setTip(t)}>{n}</FilterChip>)}
        </div>
      </div>
      <Eroare>{eroare}</Eroare>
      {!docs ? <SeIncarca /> : filtrate.length === 0 ? <Gol>Niciun document în {an} pentru filtrele alese.</Gol> : (
        <CutieTabel>
          <table className={TABEL}>
            <thead>
              <tr>
                <th scope="col" className={TH}>Document</th>
                <th scope="col" className={TH}>Data</th>
                <th scope="col" className={TH}>Fel</th>
                <th scope="col" className={TH}>Detalii</th>
                <th scope="col" className={`${TH} text-right`}>Bucăți</th>
                <th scope="col" className={TH}>Cine</th>
              </tr>
            </thead>
            <tbody>
              {filtrate.slice(0, 400).map((d) => (
                <tr key={d.id} className={`cursor-pointer hover:bg-[#FAFAFB] ${d.anulat ? 'text-[#A0A3AA] line-through' : ''}`} onClick={() => setDeschis(d)}>
                  <td className={`${TD} whitespace-nowrap font-medium`}>{d.cod}</td>
                  <td className={`${TD} whitespace-nowrap`}>{data(d.data)}</td>
                  <td className={TD}>
                    {d.anulat ? <Pill culoare="rosu">Anulat</Pill> : <Pill culoare={CULOARE_TIP[d.tip]}>{TIPURI_DOCUMENT[d.tip]}{d.subtip && d.subtip !== 'initial' ? ` · ${SUBTIPURI[d.subtip]}` : ''}</Pill>}
                  </td>
                  <td className={`${TD} max-w-[360px] truncate`}>{detalii(d)}</td>
                  <td className={`${TD} text-right`}>{nr((d.adm_linii || []).reduce((s, l) => s + Number(l.cantitate), 0))}</td>
                  <td className={`${TD} whitespace-nowrap`}>{numeScurt(numeAngajat(angajati, d.creat_de))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CutieTabel>
      )}
      {deschis && <DocumentDetaliu idx={idx} doc={deschis} angajati={angajati} onClose={() => setDeschis(null)} onSchimbare={() => { setDeschis(null); onSchimbare() }} />}
    </div>
  )
}

export function DocumentDetaliu({ idx, doc, angajati, onClose, onSchimbare }) {
  const [linii, setLinii] = useState(null)
  const [anulare, setAnulare] = useState(false)
  const [motiv, setMotiv] = useState('')
  const [eroare, setEroare] = useState('')
  const [lucru, setLucru] = useState(false)

  useEffect(() => {
    supabase.from('adm_linii').select('*').eq('document_id', doc.id).then(({ data: l, error }) => (error ? setEroare(error.message) : setLinii(l || [])))
  }, [doc.id])

  async function anuleaza() {
    setEroare('')
    setLucru(true)
    const { error } = await supabase.rpc('adm_anuleaza_document', { p_id: doc.id, p_motiv: motiv })
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onSchimbare()
  }

  const numeLoc = (id) => (id ? idx.loc.get(id)?.nume || '—' : '—')
  const FEL = { vandut: 'vândut', gratuit: 'dat gratuit', retur: 'întors' }

  return (
    <Fereastra
      supratitlu={TITLU_DOCUMENT[doc.serie]}
      titlu={doc.cod}
      subtitlu={`${TIPURI_DOCUMENT[doc.tip]}${doc.subtip ? ` · ${SUBTIPURI[doc.subtip]}` : ''} · ${data(doc.data)} · ${numeAngajat(angajati, doc.creat_de)}`}
      onClose={onClose}
      latime="max-w-[820px]"
      subsol={!anulare && <>
        {!doc.anulat && doc.subtip !== 'initial' && <Btn variant="danger" onClick={() => setAnulare(true)}>Anulează documentul</Btn>}
        <Btn variant="primary" onClick={() => descarcaDocument(supabase, doc.id).catch((e) => setEroare(e.message))}>Descarcă documentul Word</Btn>
      </>}
    >
      <div className="space-y-4 p-4 sm:p-5">
        {doc.anulat && <Eroare>Anulat pe {data(doc.anulat_la)}: {doc.anulat_motiv}</Eroare>}
        <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          {doc.din_loc_id && <><dt className="text-[#6B6E75]">De unde</dt><dd>{numeLoc(doc.din_loc_id)}</dd></>}
          {doc.in_loc_id && <><dt className="text-[#6B6E75]">Unde</dt><dd>{numeLoc(doc.in_loc_id)}</dd></>}
          {doc.angajat_id && <><dt className="text-[#6B6E75]">Angajat</dt><dd>{numeAngajat(angajati, doc.angajat_id)}</dd></>}
          {doc.furnizor && <><dt className="text-[#6B6E75]">Furnizor</dt><dd>{doc.furnizor}</dd></>}
          {doc.factura && <><dt className="text-[#6B6E75]">Factură / aviz</dt><dd>{doc.factura}</dd></>}
          {doc.referinta && <><dt className="text-[#6B6E75]">Comanda</dt><dd>{doc.referinta}</dd></>}
          {doc.incasat != null && <><dt className="text-[#6B6E75]">Încasat</dt><dd>{lei2(doc.incasat)}</dd></>}
          {doc.motiv && <><dt className="text-[#6B6E75]">Motiv</dt><dd>{doc.motiv}</dd></>}
        </dl>
        {!linii ? <SeIncarca /> : (
          <CutieTabel>
            <table className={TABEL}>
              <thead><tr>
                <th scope="col" className={TH}>Produs</th>
                {doc.tip === 'inchidere' && <th scope="col" className={TH}>Ce</th>}
                {doc.tip === 'inventar' && <th scope="col" className={TH}>Diferență</th>}
                <th scope="col" className={`${TH} text-right`}>Cantitate</th>
                <th scope="col" className={`${TH} text-right`}>Preț</th>
              </tr></thead>
              <tbody>
                {linii.map((l) => {
                  const a = idx.art.get(l.articol_id)
                  const v = idx.varianta.get(l.varianta_id)
                  return (
                    <tr key={l.id}>
                      <td className={TD}>{a?.denumire}{v?.nume ? ` · ${v.nume}` : ''}</td>
                      {doc.tip === 'inchidere' && <td className={TD}>{FEL[l.fel]}</td>}
                      {doc.tip === 'inventar' && <td className={TD}>{l.in_loc_id ? 'plus' : 'minus'}</td>}
                      <td className={`${TD} text-right font-medium`}>{nr(l.cantitate)}</td>
                      <td className={`${TD} text-right`}>{l.pret != null ? lei2(l.pret) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CutieTabel>
        )}
        <Fisiere entitate="document" entitateId={doc.id} titlu="Scanul semnat și alte fișiere" />
        {anulare && (
          <div className="space-y-2 rounded-[10px] border border-[#F2C9C5] bg-[#FEF6F5] p-3.5">
            <p className="text-[13px]">Anularea scoate documentul din stoc (rămâne în listă, tăiat). {doc.tip === 'inchidere' ? 'Magazinul se redeschide.' : ''}</p>
            <Camp eticheta="Motivul anulării"><input className={INPUT} value={motiv} onChange={(e) => setMotiv(e.target.value)} maxLength={300} /></Camp>
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setAnulare(false)}>Renunț</Btn>
              <Btn variant="danger" onClick={anuleaza} disabled={lucru || !motiv.trim()}>{lucru ? 'Se anulează…' : 'Anulează documentul'}</Btn>
            </div>
          </div>
        )}
        <Eroare>{eroare}</Eroare>
      </div>
    </Fereastra>
  )
}
