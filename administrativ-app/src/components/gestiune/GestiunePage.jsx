import { useCallback, useEffect, useMemo, useState } from 'react'
import Taburi from '@shared/Taburi'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { incarcaGestiune, rezumatArticol, undeSeAfla, toate } from '../../lib/gestiune'
import { CATEGORII, CULOARE_CATEGORIE, NUME_CATEGORIE, lei, nr, norm } from '../../lib/format'
import { aziIso } from '@shared/dataLocala'
import { Btn, Cifra, Cifre, CutieTabel, FilterChip, Gol, PageHeader, Pill, SeIncarca, TABEL, TD, TH, INPUT, Eroare } from '../ui'
import FisaArticol from './FisaArticol'
import ArticolForm from './ArticolForm'
import DocumentForm from './DocumentForm'
import DocumenteLista from './DocumenteLista'
import ImportExcel from './ImportExcel'

const AFISARE = 150

export default function GestiunePage() {
  const [tab, setTab] = useState('toate')
  const [idx, setIdx] = useState(null)
  const [extra, setExtra] = useState(null)
  const [eroare, setEroare] = useState('')
  const [cautare, setCautare] = useState('')
  const [loc, setLoc] = useState('')
  const [filtru, setFiltru] = useState('toate')
  const [afisate, setAfisate] = useState(AFISARE)
  const [fereastra, setFereastra] = useState(null) // {fel: 'fisa'|'articol'|'document'|'import', ...}
  const [versiuneDocumente, setVersiuneDocumente] = useState(0)

  const incarca = useCallback(async () => {
    setEroare('')
    try {
      const an = aziIso().slice(0, 4)
      const [index, docs, magazine, pasi] = await Promise.all([
        incarcaGestiune(supabase),
        toate(() => supabase.from('adm_documente').select('id, tip, subtip, data, anulat, adm_linii(articol_id, cantitate, pret, fel)').gte('data', `${an}-01-01`).eq('anulat', false)),
        supabase.from('adm_puncte').select('id').eq('tip', 'magazin').eq('stare', 'deschis'),
        supabase.from('adm_dot_pasi').select('id, adm_dot_procese!inner(stare, fel)').eq('fel', 'obiect').eq('facut', false).eq('adm_dot_procese.stare', 'deschis'),
      ])
      setIdx(index)
      setExtra({ docs, magazineDeschise: magazine.data?.length || 0, deReturnat: pasi.data?.length || 0 })
    } catch (e) {
      setEroare(e.message || 'Nu am putut încărca gestiunea.')
    }
  }, [])

  useEffect(() => { incarca() }, [incarca])

  const randuri = useMemo(() => {
    if (!idx) return []
    return idx.articole.map((a) => ({ articol: a, rez: rezumatArticol(idx, a) }))
  }, [idx])

  const cifre = useMemo(() => {
    if (!idx || !extra) return null
    let merchBuc = 0, merchValoare = 0, folosinta = 0
    const persoane = new Set()
    for (const { articol, rez } of randuri) {
      if (articol.categorie === 'merch') {
        merchBuc += rez.total
        merchValoare += (rez.total - rez.nelocalizat) * Number(articol.pret || 0)
      }
      for (const x of rez.locuri) {
        if (x.loc?.tip === 'persoana' && articol.categorie === 'obiecte') { folosinta += x.cantitate; persoane.add(x.loc.id) }
      }
    }
    let consumBuc = 0, consumValoare = 0
    const consumPeArticol = new Map()
    const luna = aziIso().slice(0, 7)
    const peTip = { intrari: 0, iesiri: 0, magazine: 0 }
    for (const d of extra.docs) {
      if (d.tip === 'iesire' && d.subtip === 'consum') {
        for (const l of d.adm_linii || []) {
          if (idx.art.get(l.articol_id)?.categorie !== 'consumabile') continue
          consumBuc += Number(l.cantitate)
          consumValoare += Number(l.cantitate) * Number(l.pret || 0)
          consumPeArticol.set(l.articol_id, (consumPeArticol.get(l.articol_id) || 0) + Number(l.cantitate))
        }
      }
      if (d.data?.slice(0, 7) === luna) {
        if (d.tip === 'intrare') peTip.intrari += 1
        else if (['transfer', 'inchidere'].includes(d.tip)) peTip.magazine += 1
        else peTip.iesiri += 1
      }
    }
    const topConsum = [...consumPeArticol.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => idx.art.get(id)?.denumire).filter(Boolean)
    return { merchBuc, merchValoare, folosinta, persoane: persoane.size, consumBuc, consumValoare, topConsum, peTip, docsLuna: peTip.intrari + peTip.iesiri + peTip.magazine }
  }, [idx, extra, randuri])

  const deUrmarit = useMemo(() => {
    const subMinim = randuri.filter((r) => r.articol.activ && r.rez.subMinim.length > 0).length
    const nelocalizat = randuri.reduce((s, r) => s + r.rez.nelocalizat, 0)
    return { subMinim, nelocalizat }
  }, [randuri])

  const filtrate = useMemo(() => {
    const q = norm(cautare)
    return randuri.filter(({ articol, rez }) => {
      if (tab !== 'toate' && articol.categorie !== tab) return false
      if (filtru === 'minim' && !(articol.activ && rez.subMinim.length > 0)) return false
      if (filtru === 'nelocalizat' && rez.nelocalizat <= 0) return false
      if (filtru === 'inactive' ? articol.activ : !articol.activ) return false
      if (loc && !rez.locuri.some((x) => x.loc?.id === loc)) return false
      if (q && !norm(`${articol.denumire} ${articol.cod_inventar || ''} ${rez.variante.map((v) => v.nume).join(' ')}`).includes(q)) return false
      return true
    })
  }, [randuri, tab, filtru, loc, cautare])

  const numarPeCategorie = (c) => randuri.filter((r) => r.articol.activ && r.articol.categorie === c).length
  const reincarca = () => { setVersiuneDocumente((v) => v + 1); incarca() }

  if (eroare) return <Eroare>{eroare}</Eroare>
  if (!idx || !cifre) return <SeIncarca />

  const locuriFiltru = idx.locuri.filter((l) => l.activ && l.tip !== 'persoana')

  return (
    <div>
      <PageHeader titlu="Gestiune" descriere="Ce avem, unde se află și ce s-a mișcat. Stocul se schimbă doar prin documente, fiecare cu motiv.">
        <Btn onClick={() => setFereastra({ fel: 'import' })}>Import Excel</Btn>
        <Btn onClick={() => setFereastra({ fel: 'articol' })}>+ Produs nou</Btn>
        <Btn variant="primary" onClick={() => setFereastra({ fel: 'document' })}>+ Document nou</Btn>
      </PageHeader>

      <Taburi
        eticheta="Categorii"
        className="mb-5"
        activ={tab}
        onAlege={(t) => { setTab(t); setAfisate(AFISARE) }}
        taburi={[['toate', 'Toate'], ...CATEGORII.map(([c, n]) => [c, `${n} ${numarPeCategorie(c)}`]), ['documente', 'Documente']]}
      />

      {tab === 'documente' ? (
        <DocumenteLista idx={idx} versiune={versiuneDocumente} onSchimbare={reincarca} />
      ) : (
        <>
          <Cifre>
            <Cifra eticheta="Merch în stoc" valoare={`${nr(cifre.merchBuc)} buc.`} nota={`${lei(cifre.merchValoare)} la preț de vânzare`} />
            <Cifra eticheta={`Consumabile folosite în ${aziIso().slice(0, 4)}`} valoare={cifre.consumValoare > 0 ? lei(cifre.consumValoare) : `${nr(cifre.consumBuc)} buc.`} nota={cifre.topConsum.length ? `cele mai multe: ${cifre.topConsum.join(', ')}` : 'din cererile aprobate și bonurile de consum'} />
            <Cifra eticheta="Obiecte în folosință" valoare={nr(cifre.folosinta)} nota={`la ${cifre.persoane} angajați`} />
            <Cifra eticheta="Documente luna aceasta" valoare={cifre.docsLuna} nota={`intrări ${cifre.peTip.intrari} · ieșiri ${cifre.peTip.iesiri} · magazine ${cifre.peTip.magazine}`} />
          </Cifre>

          <div className="flex flex-wrap items-start gap-5">
            <div className="min-w-0 flex-[999_1_560px] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input className={`${INPUT} sm:!w-64`} placeholder="Caută produs, cod de inventar…" value={cautare} onChange={(e) => setCautare(e.target.value)} aria-label="Caută" />
                <Alegere className={`${INPUT} sm:!w-52`} value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="Unde">
                  <option value="">Oriunde</option>
                  {locuriFiltru.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
                </Alegere>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip activ={filtru === 'toate'} onClick={() => setFiltru('toate')}>Active</FilterChip>
                  <FilterChip activ={filtru === 'minim'} onClick={() => setFiltru('minim')}>Sub minim {deUrmarit.subMinim}</FilterChip>
                  <FilterChip activ={filtru === 'nelocalizat'} onClick={() => setFiltru('nelocalizat')}>De localizat</FilterChip>
                  <FilterChip activ={filtru === 'inactive'} onClick={() => setFiltru('inactive')}>Inactive</FilterChip>
                </div>
              </div>

              {filtrate.length === 0 ? (
                <Gol>{randuri.length === 0 ? 'Încă nu ai produse. Adaugă primul produs sau importă lista din Excel.' : 'Niciun produs nu se potrivește filtrelor.'}</Gol>
              ) : (
                <CutieTabel>
                  <table className={TABEL}>
                    <thead>
                      <tr>
                        <th scope="col" className={`${TH} w-[32%]`}>Produs</th>
                        <th scope="col" className={TH}>Categorie</th>
                        <th scope="col" className={`${TH} text-right`}>Stoc</th>
                        <th scope="col" className={TH}>Unde se află</th>
                        <th scope="col" className={TH}>Stare</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtrate.slice(0, afisate).map(({ articol, rez }) => (
                        <tr key={articol.id} className="cursor-pointer hover:bg-[#FAFAFB]" onClick={() => setFereastra({ fel: 'fisa', articol })}>
                          <th scope="row" className={`${TD} text-left font-medium`}>
                            <button type="button" className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); setFereastra({ fel: 'fisa', articol }) }}>{articol.denumire}</button>
                            <div className="text-xs font-normal text-[#6B6E75]">
                              {[articol.cod_inventar, rez.variante.length > 1 ? rez.variante.filter((v) => v.activ).map((v) => v.nume).join(' · ') : null].filter(Boolean).join(' · ') || articol.um}
                            </div>
                          </th>
                          <td className={TD}><Pill culoare={CULOARE_CATEGORIE[articol.categorie]}>{NUME_CATEGORIE[articol.categorie]}</Pill></td>
                          <td className={`${TD} text-right font-medium`}>{nr(rez.total)}</td>
                          <td className={`${TD} text-[#44464B]`}>{undeSeAfla(rez)}</td>
                          <td className={TD}><Pill culoare={rez.stare.culoare}>{rez.stare.text}</Pill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CutieTabel>
              )}
              {filtrate.length > afisate && (
                <div className="text-center"><Btn onClick={() => setAfisate((n) => n + AFISARE)}>Arată încă {Math.min(AFISARE, filtrate.length - afisate)} (din {filtrate.length})</Btn></div>
              )}
            </div>

            <aside aria-label="De urmărit" className="flex-[1_1_240px] space-y-3 rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-[13px]">
              <h2 className="text-[15px] font-medium">De urmărit</h2>
              <RandUrmarit text="Sub stocul minim" valoare={deUrmarit.subMinim} rosu onClick={() => { setFiltru('minim'); setTab('toate') }} />
              <RandUrmarit text="Nenumărat încă (de localizat)" valoare={`${nr(deUrmarit.nelocalizat)} buc.`} onClick={() => { setFiltru('nelocalizat'); setTab('toate') }} />
              <RandUrmarit text="Magazine neînchise" valoare={extra.magazineDeschise} />
              <RandUrmarit text="Obiecte de returnat (lichidări)" valoare={extra.deReturnat} rosu />
              <p className="border-t border-[#EEEFF1] pt-3 text-xs leading-relaxed text-[#6B6E75]">
                Ce e „De localizat” se mută în Magazie cu un document „Către magazin / mutare” sau cu un Inventar, după ce e numărat.
              </p>
            </aside>
          </div>
        </>
      )}

      {fereastra?.fel === 'fisa' && (
        <FisaArticol idx={idx} articol={fereastra.articol} onClose={() => setFereastra(null)} onSchimbare={reincarca} />
      )}
      {fereastra?.fel === 'articol' && (
        <ArticolForm idx={idx} categorie={tab !== 'toate' && tab !== 'documente' ? tab : 'merch'} onClose={() => setFereastra(null)} onSalvat={() => { setFereastra(null); reincarca() }} />
      )}
      {fereastra?.fel === 'document' && <DocumentForm idx={idx} onClose={() => setFereastra(null)} onSalvat={reincarca} />}
      {fereastra?.fel === 'import' && <ImportExcel idx={idx} onClose={() => setFereastra(null)} onImportat={reincarca} />}
    </div>
  )
}

function RandUrmarit({ text, valoare, rosu, onClick }) {
  const cifra = <span className={`font-medium ${rosu && Number(String(valoare).replace(/\D/g, '')) > 0 ? 'text-[#C4352B]' : ''}`}>{valoare}</span>
  if (!onClick) return <div className="flex justify-between gap-2"><span>{text}</span>{cifra}</div>
  return (
    <button type="button" onClick={onClick} className="flex w-full justify-between gap-2 text-left hover:underline">
      <span>{text}</span>{cifra}
    </button>
  )
}
