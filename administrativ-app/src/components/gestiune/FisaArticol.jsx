import { useEffect, useMemo, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import { aziIso, isoLocal } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { rezumatArticol, stocLa, toate } from '../../lib/gestiune'
import { incarcaAngajati, numeScurt, numeAngajat } from '../../lib/angajati'
import { NUME_CATEGORIE, SUBTIPURI, TIPURI_DOCUMENT, data, lei, nr, procent } from '../../lib/format'
import { descarcaDocument } from '../../lib/documenteWord'
import { Bare, Btn, CutieTabel, Eroare, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import { ArticolCampuri } from './ArticolForm'
import { CorecteazaCantitatea, EliminaProdus, MutaStoc } from './ActiuniArticol'

// Fișa unui produs: statistici, stocul pe variante și locuri, istoricul din documente (nimic nu se scrie de mână aici).
// Acțiunile (mută, corectează, elimină) se fac în aceeași fereastră și creează documentele lor.
export default function FisaArticol({ idx, articol, onClose, onSchimbare }) {
  const [mod, setMod] = useState(null) // null | {fel: 'editare'|'muta'|'corecteaza'|'elimina', din?}
  const [versiune, setVersiune] = useState(0)
  const [linii, setLinii] = useState(null)
  const [puncte, setPuncte] = useState([])
  const [angajati, setAngajati] = useState([])
  const [eroare, setEroare] = useState('')
  const rez = rezumatArticol(idx, articol)
  const variante = rez.variante

  useEffect(() => {
    let activ = true
    Promise.all([
      toate(() => supabase.from('adm_linii').select('*, doc:adm_documente!inner(id, cod, tip, subtip, data, anulat, motiv, punct_id, creat_de, angajat_id)').eq('articol_id', articol.id)),
      supabase.from('adm_puncte').select('id, nume, tip'),
      incarcaAngajati(supabase),
    ]).then(([l, p, a]) => {
      if (!activ) return
      setLinii(l.filter((x) => !x.doc.anulat).sort((x, y) => (y.doc.data || '').localeCompare(x.doc.data || '') || (y.doc.cod || '').localeCompare(x.doc.cod || '')))
      setPuncte(p.data || [])
      setAngajati(a)
    }).catch((e) => setEroare(e.message))
    return () => { activ = false }
  }, [articol.id, versiune])

  const stat = useMemo(() => {
    if (!linii) return null
    const an = aziIso().slice(0, 4)
    const anul = linii.filter((l) => l.doc.data?.startsWith(an))
    const vandut = anul.filter((l) => l.fel === 'vandut')
    const vanduteBuc = vandut.reduce((s, l) => s + Number(l.cantitate), 0)
    const vanduteLei = vandut.reduce((s, l) => s + Number(l.cantitate) * Number(l.pret || 0), 0)
    const laMagazine = anul.filter((l) => l.doc.tip === 'transfer' && idx.loc.get(l.in_loc_id)?.tip === 'magazin').reduce((s, l) => s + Number(l.cantitate), 0)
    const vandutMagazine = vandut.filter((l) => l.doc.tip === 'inchidere').reduce((s, l) => s + Number(l.cantitate), 0)
    const pePunct = new Map()
    for (const l of vandut) pePunct.set(l.doc.punct_id, (pePunct.get(l.doc.punct_id) || 0) + Number(l.cantitate))
    const best = [...pePunct.entries()].sort((a, b) => b[1] - a[1])[0]
    const peVarianta = variante.map((v) => ({ cheie: v.id, eticheta: v.nume || articol.denumire, valoare: vandut.filter((l) => l.varianta_id === v.id).reduce((s, l) => s + Number(l.cantitate), 0) }))
    // ritmul pe ultimele 12 luni: în cât timp se termină fiecare variantă din depozite
    const deLa = new Date(); deLa.setFullYear(deLa.getFullYear() - 1)
    const anTrecut = isoLocal(deLa)
    let primaVar = null
    for (const v of variante.filter((x) => x.activ)) {
      const ritm = linii.filter((l) => l.varianta_id === v.id && l.fel === 'vandut' && l.doc.data >= anTrecut).reduce((s, l) => s + Number(l.cantitate), 0) / 52
      if (ritm <= 0) continue
      const inDepozit = idx.locuri.filter((x) => x.tip === 'depozit').reduce((s, x) => s + stocLa(idx, v.id, x.id), 0)
      const saptamani = inDepozit / ritm
      if (!primaVar || saptamani < primaVar.saptamani) primaVar = { v, saptamani }
    }
    const consum = anul.filter((l) => l.doc.tip === 'iesire').reduce((s, l) => s + Number(l.cantitate), 0)
    const folosinta = rez.locuri.filter((x) => x.loc?.tip === 'persoana' || x.loc?.tip === 'spatiu')
    return { an, vanduteBuc, vanduteLei, laMagazine, vandutMagazine, best, peVarianta, primaVar, consum, folosinta, nrMagazine: pePunct.size }
  }, [linii, idx, variante, articol.denumire, rez.locuri])

  // după mutare sau corecție: Gestiunea își reîncarcă stocul, fișa își reîncarcă istoricul
  const dupaActiune = () => { onSchimbare(); setVersiune((v) => v + 1) }

  const numePunct = (id) => puncte.find((p) => p.id === id)?.nume?.replace(/^Magazin · /, '') || (id ? '—' : 'Site')
  const numeLoc = (id) => (id ? idx.loc.get(id)?.nume || '—' : '')
  const dinSpre = (l) => {
    if (l.fel === 'vandut') return `${numeLoc(l.din_loc_id)} → vândut`
    if (l.fel === 'gratuit') return `${numeLoc(l.din_loc_id)} → dat gratuit`
    if (!l.din_loc_id) return `→ ${numeLoc(l.in_loc_id)}`
    if (!l.in_loc_id) return `${numeLoc(l.din_loc_id)} → ieșire`
    return `${numeLoc(l.din_loc_id)} → ${numeLoc(l.in_loc_id)}`
  }
  const semn = (l) => (l.doc.tip === 'inventar' ? (l.in_loc_id ? '+' : '−') : l.doc.tip === 'intrare' ? '+' : '')

  return (
    <Fereastra
      titlu={articol.denumire}
      subtitlu={[NUME_CATEGORIE[articol.categorie], articol.cod_inventar, articol.pret != null ? lei(articol.pret) : null, articol.stoc_minim != null ? `stoc minim ${nr(articol.stoc_minim)}` : null].filter(Boolean).join(' · ')}
      onClose={onClose}
      latime="max-w-[1000px]"
      subsol={!mod && <>
        <Btn onClick={() => setMod({ fel: 'muta' })}>Mută stocul</Btn>
        <Btn onClick={() => setMod({ fel: 'corecteaza' })}>Corectează cantitatea</Btn>
        <Btn onClick={() => setMod({ fel: 'editare' })}>Editează</Btn>
        <Btn variant="danger" onClick={() => setMod({ fel: 'elimina' })}>Elimină</Btn>
      </>}
    >
      <div className="space-y-5 p-4 sm:p-5">
        {mod?.fel === 'editare' ? (
          <ArticolCampuri idx={idx} articol={articol} onAnuleaza={() => setMod(null)} onSalvat={() => { onSchimbare(); onClose() }} />
        ) : mod?.fel === 'muta' ? (
          <MutaStoc idx={idx} articol={articol} variante={variante} dinInitial={mod.din} onAnuleaza={() => setMod(null)} onGata={dupaActiune} />
        ) : mod?.fel === 'corecteaza' ? (
          <CorecteazaCantitatea idx={idx} variante={variante} onAnuleaza={() => setMod(null)} onGata={dupaActiune} />
        ) : mod?.fel === 'elimina' ? (
          <EliminaProdus articol={articol} total={rez.total} onAnuleaza={() => setMod(null)} onCorecteaza={() => setMod({ fel: 'corecteaza' })} onGata={() => { onSchimbare(); onClose() }} />
        ) : (
          <>
            <Eroare>{eroare}</Eroare>
            {!stat ? <SeIncarca /> : (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {articol.categorie === 'merch' ? (
                    <>
                      <Mic eticheta={`Vândute în ${stat.an}`} valoare={nr(stat.vanduteBuc)} nota={`${lei(stat.vanduteLei)} · ${stat.nrMagazine} puncte de vânzare`} />
                      <Mic eticheta="Din ce a plecat la magazine, s-a vândut" valoare={procent(stat.vandutMagazine, stat.laMagazine)} nota={`${nr(stat.vandutMagazine)} din ${nr(stat.laMagazine)}`} />
                      <Mic eticheta="Cel mai bun punct de vânzare" valoare={stat.best ? numePunct(stat.best[0]) : '—'} nota={stat.best ? `${nr(stat.best[1])} bucăți` : 'încă nu s-a vândut'} mic />
                      <Mic eticheta="Se termină prima" valoare={stat.primaVar ? (stat.primaVar.v.nume || 'stocul') : '—'} nota={!stat.primaVar ? 'fără vânzări în ultimul an' : stat.primaVar.saptamani > 52 ? 'la ritmul actual, ajunge peste un an' : `la ritmul actual, în ~${Math.max(1, Math.round(stat.primaVar.saptamani))} săptămâni`} rosu={!!stat.primaVar} />
                    </>
                  ) : (
                    <>
                      <Mic eticheta="Stoc total" valoare={nr(rez.total)} nota={articol.um} />
                      <Mic eticheta="În depozite" valoare={nr(rez.inDepozit)} />
                      <Mic eticheta={`Ieșit în ${stat.an}`} valoare={nr(stat.consum)} nota="consum, protocol, casare" />
                      <Mic eticheta="În folosință" valoare={nr(stat.folosinta.reduce((s, x) => s + x.cantitate, 0))} nota={`la ${stat.folosinta.length} persoane / spații`} />
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-5">
                  <section className="min-w-0 flex-[1_1_320px]">
                    <h3 className="mb-2 text-[15px] font-medium">Stoc acum{variante.length > 1 ? ', pe variante' : ''}</h3>
                    <CutieTabel>
                      <table className={TABEL}>
                        <thead>
                          <tr>
                            {variante.length > 1 && <th scope="col" className={TH}>Variantă</th>}
                            <th scope="col" className={TH}>Unde</th>
                            <th scope="col" className={`${TH} text-right`}>Cantitate</th>
                          </tr>
                        </thead>
                        <tbody>
                          {variante.flatMap((v) => {
                            const st = (idx.stocPeVarianta.get(v.id) || []).filter((s) => s.cantitate !== 0)
                            const sub = rez.subMinim.some((x) => x.id === v.id)
                            if (!st.length) return [<tr key={v.id}>{variante.length > 1 && <td className={`${TD} ${sub ? 'text-[#C4352B]' : ''}`}>{v.nume}</td>}<td className={`${TD} text-[#6B6E75]`}>nu e în stoc</td><td className={`${TD} text-right`}>0</td></tr>]
                            return st.map((s, i) => (
                              <tr key={v.id + s.loc_id}>
                                {variante.length > 1 && <td className={`${TD} ${sub ? 'text-[#C4352B]' : ''}`}>{i === 0 ? v.nume : ''}</td>}
                                <td className={TD}>
                                  {idx.loc.get(s.loc_id)?.nume}
                                  {idx.loc.get(s.loc_id)?.tip === 'nelocalizat' && s.cantitate > 0 && (
                                    <Btn variant="link" className="ml-2" onClick={() => setMod({ fel: 'muta', din: s.loc_id })}>Localizează ›</Btn>
                                  )}
                                </td>
                                <td className={`${TD} text-right font-medium`}>{nr(s.cantitate)}</td>
                              </tr>
                            ))
                          })}
                        </tbody>
                      </table>
                    </CutieTabel>
                  </section>
                  {articol.categorie === 'merch' && variante.length > 1 && (
                    <section className="min-w-0 flex-[1_1_300px]">
                      <h3 className="mb-2 text-[15px] font-medium">Vândute pe variante, {stat.an}</h3>
                      <Bare randuri={stat.peVarianta} format={(v) => nr(v)} gol="Încă nu s-a vândut nimic anul acesta." />
                    </section>
                  )}
                </div>

                <section>
                  <h3 className="mb-2 text-[15px] font-medium">Istoric (din documente)</h3>
                  {linii.length === 0 ? (
                    <p className="text-[13px] text-[#6B6E75]">Niciun document încă.</p>
                  ) : (
                    <CutieTabel>
                      <table className={TABEL}>
                        <thead>
                          <tr>
                            <th scope="col" className={TH}>Data</th>
                            <th scope="col" className={TH}>Document</th>
                            {variante.length > 1 && <th scope="col" className={TH}>Variantă</th>}
                            <th scope="col" className={`${TH} text-right`}>Cantitate</th>
                            <th scope="col" className={TH}>De unde → unde</th>
                            <th scope="col" className={TH}>Motiv</th>
                            <th scope="col" className={TH}>Cine</th>
                          </tr>
                        </thead>
                        <tbody>
                          {linii.slice(0, 300).map((l) => (
                            <tr key={l.id}>
                              <td className={`${TD} whitespace-nowrap`}>{data(l.doc.data)}</td>
                              <td className={TD}>
                                <button type="button" className="text-left hover:underline" onClick={() => descarcaDocument(supabase, l.doc.id).catch((e) => setEroare(e.message))}>{l.doc.cod}</button>
                                <div className="text-xs text-[#6B6E75]">{TIPURI_DOCUMENT[l.doc.tip]}{l.doc.subtip ? ` · ${SUBTIPURI[l.doc.subtip] || l.doc.subtip}` : ''}</div>
                              </td>
                              {variante.length > 1 && <td className={TD}>{idx.varianta.get(l.varianta_id)?.nume || '—'}</td>}
                              <td className={`${TD} text-right font-medium`}>{semn(l)}{nr(l.cantitate)}</td>
                              <td className={TD}>{dinSpre(l)}</td>
                              <td className={`${TD} text-[#44464B]`}>{l.doc.motiv || '—'}</td>
                              <td className={`${TD} whitespace-nowrap`}>{numeScurt(numeAngajat(angajati, l.doc.creat_de))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CutieTabel>
                  )}
                  <p className="mt-2 text-xs text-[#6B6E75]">Cantitatea nu se scrie de mână: fișa adună automat rândurile din documentele în care apare produsul. Pentru o greșeală folosește „Corectează cantitatea”. Un clic pe document descarcă documentul Word.</p>
                </section>
                {articol.note && <p className="text-[13px] text-[#44464B]"><Pill>Note</Pill> {articol.note}</p>}
              </>
            )}
          </>
        )}
      </div>
    </Fereastra>
  )
}

function Mic({ eticheta, valoare, nota, rosu, mic }) {
  return (
    <div className="rounded-[10px] border border-[#E5E6E8] px-3.5 py-3">
      <div className="text-xs text-[#6B6E75]">{eticheta}</div>
      <div className={`mt-0.5 font-medium ${mic ? 'text-[15px] leading-6' : 'text-[22px] leading-7'} ${rosu ? 'text-[#C4352B]' : ''}`}>{valoare}</div>
      {nota && <div className="text-xs text-[#6B6E75]">{nota}</div>}
    </div>
  )
}
