import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { downloadReferatDocx } from '../lib/generateReferatDocx'
import { descarcaDocument } from '../lib/documenteWord'
import { data, mesajEroare, nr } from '../lib/format'
import { Btn, Eroare, FilterChip, Gol, PageHeader, Pill, SeIncarca } from './ui'
import { STARE_CERERE } from './CereriTab'

// Cererile angajaților. Aprobarea scade din stoc: consumabilele pe bon de consum,
// obiectele de inventar se dau în folosință angajatului (proces-verbal de predare-primire).
export default function CereriAdminTab({ onSchimbare }) {
  const [cereri, setCereri] = useState(null)
  const [documente, setDocumente] = useState([])
  const [catalog, setCatalog] = useState(new Map())
  const [filtru, setFiltru] = useState('in_asteptare')
  const [lucru, setLucru] = useState(null)
  const [erori, setErori] = useState({})

  const incarca = useCallback(async () => {
    const [{ data: c }, { data: d }, { data: cat }] = await Promise.all([
      supabase.from('cereri_eliberare').select('*, cereri_eliberare_linii(*)').order('created_at', { ascending: false }).limit(300),
      supabase.from('adm_documente').select('id, cod, cerere_id, anulat').not('cerere_id', 'is', null).eq('anulat', false),
      supabase.rpc('adm_catalog_cereri'),
    ])
    setCereri(c || [])
    setDocumente(d || [])
    setCatalog(new Map((cat || []).map((x) => [x.varianta_id, Number(x.disponibil)])))
  }, [])

  useEffect(() => { incarca() }, [incarca])

  async function aproba(c) {
    setLucru(c.id)
    setErori((e) => ({ ...e, [c.id]: '' }))
    const { error } = await supabase.rpc('adm_aproba_cerere', { p_cerere: c.id })
    setLucru(null)
    if (error) return setErori((e) => ({ ...e, [c.id]: mesajEroare(error) }))
    await incarca()
    onSchimbare?.()
  }

  async function respinge(c) {
    setLucru(c.id)
    const { error } = await supabase.from('cereri_eliberare').update({ status: 'respinsa', procesata_la: new Date().toISOString() }).eq('id', c.id)
    setLucru(null)
    if (error) return setErori((e) => ({ ...e, [c.id]: mesajEroare(error) }))
    await incarca()
    onSchimbare?.()
  }

  if (!cereri) return <SeIncarca />
  const nr0 = (s) => cereri.filter((c) => c.status === s).length
  const lista = cereri.filter((c) => !filtru || c.status === filtru)

  return (
    <div>
      <PageHeader titlu="Cereri de aprobat" descriere="La aprobare, stocul scade automat și se generează documentul: bon de consum sau proces-verbal de predare-primire (pentru obiectele de inventar)." />
      <div className="mb-4 flex flex-wrap gap-1.5">
        <FilterChip activ={filtru === 'in_asteptare'} onClick={() => setFiltru('in_asteptare')}>În așteptare {nr0('in_asteptare')}</FilterChip>
        <FilterChip activ={filtru === 'aprobata'} onClick={() => setFiltru('aprobata')}>Aprobate {nr0('aprobata')}</FilterChip>
        <FilterChip activ={filtru === 'respinsa'} onClick={() => setFiltru('respinsa')}>Respinse {nr0('respinsa')}</FilterChip>
        <FilterChip activ={!filtru} onClick={() => setFiltru('')}>Toate</FilterChip>
      </div>
      {lista.length === 0 ? <Gol>Nicio cerere aici.</Gol> : (
        <div className="space-y-2">
          {lista.map((c) => {
            const docs = documente.filter((d) => d.cerere_id === c.id)
            return (
              <div key={c.id} className="rounded-[10px] border border-[#E5E6E8] bg-white p-4">
                <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{c.nume_angajat}</p>
                    <p className="text-xs text-[#6B6E75]">{[c.departament_angajat, data(c.created_at)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Pill culoare={STARE_CERERE[c.status]?.culoare}>{STARE_CERERE[c.status]?.text || c.status}</Pill>
                </div>
                <p className="mb-1.5 text-[13px] text-[#44464B]">{c.motiv}</p>
                <ul className="mb-2 text-[13px]">
                  {c.cereri_eliberare_linii.map((l) => {
                    const disp = catalog.get(l.varianta_id)
                    return (
                      <li key={l.id}>
                        • {l.denumire_obiect} — {nr(l.cantitate)}
                        {c.status === 'in_asteptare' && (disp === undefined
                          ? <span className="ml-2 text-xs text-[#C4352B]">nu mai e în catalog</span>
                          : <span className={`ml-2 text-xs ${disp < Number(l.cantitate) ? 'text-[#C4352B]' : 'text-[#6B6E75]'}`}>în magazie: {nr(disp)}</span>)}
                      </li>
                    )
                  })}
                </ul>
                <div className="flex flex-wrap gap-2">
                  {c.status === 'in_asteptare' && (
                    <>
                      <Btn variant="primary" onClick={() => aproba(c)} disabled={lucru === c.id}>Aprobă</Btn>
                      <Btn variant="danger" onClick={() => respinge(c)} disabled={lucru === c.id}>Respinge</Btn>
                    </>
                  )}
                  {c.status === 'aprobata' && (
                    <>
                      <Btn variant="small" onClick={() => downloadReferatDocx(c, c.cereri_eliberare_linii)}>Referat de eliberare</Btn>
                      {docs.map((d) => <Btn key={d.id} variant="small" onClick={() => descarcaDocument(supabase, d.id).catch((e) => setErori((x) => ({ ...x, [c.id]: e.message })))}>{d.cod}</Btn>)}
                    </>
                  )}
                </div>
                {erori[c.id] && <div className="mt-2"><Eroare>{erori[c.id]}</Eroare></div>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
