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
import FereastraCifra from './FerestreCifre'

const AFISARE = 150

export default function GestiunePage({ onVedere }) {
  const [tab, setTab] = useState('toate')
  const [idx, setIdx] = useState(null)
  const [extra, setExtra] = useState(null)
  const [eroare, setEroare] = useState('')
  const [cautare, setCautare] = useState('')
  const [loc, setLoc] = useState('')
  const [filtru, setFiltru] = useState('toate')
  const [grupa, setGrupa] = useState('') // '' | id | 'fara'
  const [afisate, setAfisate] = useState(AFISARE)
  const [fereastra, setFereastra] = useState(null) // {fel: 'fisa'|'articol'|'document'|'import'|'cifra', ...}
  const [versiuneDocumente, setVersiuneDocumente] = useState(0)

  const incarca = useCallback(async () => {
    setEroare('')
    try {
      const an = aziIso().slice(0, 4)
      const [index, docs, magazine, pasi] = await Promise.all([
        incarcaGestiune(supabase),
        toate(() => supabase.from('adm_documente').select('id, cod, tip, subtip, data, anulat, din_loc_id, in_loc_id, adm_linii(articol_id, cantitate, pret, fel)').gte('data', `${an}-01-01`).eq('anulat', false)),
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
      if (tab !== 'toate' && grupa && (grupa === 'fara' ? articol.grupa_id : articol.grupa_id !== grupa)) return false
      if (filtru === 'minim' && !(articol.activ && rez.subMinim.length > 0)) return false
      if (filtru === 'nelocalizat' && rez.nelocalizat <= 0) return false
      if (filtru === 'inactive' ? articol.activ : !articol.activ) return false
      if (loc && !rez.locuri.some((x) => x.loc?.id === loc)) return false
      if (q && !norm(`${articol.denumire} ${articol.cod_inventar || ''} ${rez.variante.map((v) => v.nume).join(' ')}`).includes(q)) return false
      return true
    })
  }, [randuri, tab, grupa, filtru, loc, cautare])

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
        onAlege={(t) => { setTab(t); setGrupa(''); setAfisate(AFISARE) }}
        taburi={[['toate', 'Toate'], ...CATEGORII.map(([c, n]) => [c, `${n} ${numarPeCategorie(c)}`]), ['documente', 'Documente']]}
      />

      {tab === 'documente' ? (
        <DocumenteLista idx={idx} versiune={versiuneDocumente} onSchimbare={reincarca} />
      ) : (
        <>
          <Cifre>
            <Cifra eticheta="Mărfuri în stoc ↗" valoare={`${nr(cifre.merchBuc)} buc.`} nota={`${lei(cifre.merchValoare)} la preț de vânzare`} onClick={() => setFereastra({ fel: 'cifra', cifra: 'marfuri' })} />
            <Cifra eticheta={`Consumabile folosite în ${aziIso().slice(0, 4)} ↗`} valoare={cifre.consumValoare > 0 ? lei(cifre.consumValoare) : `${nr(cifre.consumBuc)} buc.`} nota={cifre.topConsum.length ? `cele mai multe: ${cifre.topConsum.join(', ')}` : 'din cererile aprobate și bonurile de consum'} onClick={() => setFereastra({ fel: 'cifra', cifra: 'consumabile' })} />
            <Cifra eticheta="Obiecte în folosință ↗" valoare={nr(cifre.folosinta)} nota={`la ${cifre.persoane} angajați`} onClick={() => setFereastra({ fel: 'cifra', cifra: 'obiecte' })} />
            <Cifra eticheta="Documente luna aceasta ↗" valoare={cifre.docsLuna} nota={`intrări ${cifre.peTip.intrari} · ieșiri ${cifre.peTip.iesiri} · magazine ${cifre.peTip.magazine}`} onClick={() => setFereastra({ fel: 'cifra', cifra: 'documente' })} />
          </Cifre>

          <section aria-label="De urmărit" className="mb-5">
            <h2 className="mb-2 text-[13px] font-medium">De urmărit <span className="font-normal text-[#6B6E75]">· {[deUrmarit.subMinim, deUrmarit.nelocalizat, extra.magazineDeschise, extra.deReturnat].filter((x) => x > 0).length || 'nimic'} {[deUrmarit.subMinim, deUrmarit.nelocalizat, extra.magazineDeschise, extra.deReturnat].filter((x) => x > 0).length === 1 ? 'lucru cere' : 'lucruri cer'} atenție</span></h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Placa ton="rosu" icon="minim" valoare={nr(deUrmarit.subMinim)} text={deUrmarit.subMinim === 1 ? 'produs sub stocul minim' : 'produse sub stocul minim'} actiune="Arată produsele" activ={filtru === 'minim'}
                onClick={() => { setFiltru(filtru === 'minim' ? 'toate' : 'minim'); setTab('toate') }} />
              <Placa ton="galben" icon="loc" valoare={`${nr(deUrmarit.nelocalizat)} buc.`} gol={deUrmarit.nelocalizat <= 0} text="încă nenumărate („De localizat”)" actiune="Arată unde" activ={filtru === 'nelocalizat'}
                onClick={() => { setFiltru(filtru === 'nelocalizat' ? 'toate' : 'nelocalizat'); setTab('toate') }} />
              <Placa ton="galben" icon="magazin" valoare={nr(extra.magazineDeschise)} gol={!extra.magazineDeschise} text={extra.magazineDeschise === 1 ? 'magazin neînchis' : 'magazine neînchise'} actiune="Puncte de vânzare"
                onClick={onVedere ? () => onVedere('puncte') : undefined} />
              <Placa ton="rosu" icon="retur" valoare={nr(extra.deReturnat)} gol={!extra.deReturnat} text="obiecte de returnat la lichidare" actiune="Dotări angajați"
                onClick={onVedere ? () => onVedere('dotari') : undefined} />
            </div>
          </section>

          <div className="space-y-3">
              {tab !== 'toate' && <ChipuriGrupe idx={idx} categorie={tab} randuri={randuri} grupa={grupa} setGrupa={setGrupa} />}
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
                  <FilterChip activ={filtru === 'inactive'} onClick={() => setFiltru('inactive')}>Arhivate</FilterChip>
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
                        <th scope="col" className={TH}>Categorie · grupă</th>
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
                          <td className={TD}>
                            <Pill culoare={CULOARE_CATEGORIE[articol.categorie]}>{NUME_CATEGORIE[articol.categorie]}</Pill>
                            {articol.grupa_id && <div className="mt-0.5 text-xs text-[#6B6E75]">{idx.grupe.find((g) => g.id === articol.grupa_id)?.nume}</div>}
                          </td>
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
      {fereastra?.fel === 'cifra' && (
        <FereastraCifra
          fel={fereastra.cifra}
          idx={idx}
          randuri={randuri}
          docs={extra.docs}
          onClose={() => setFereastra(null)}
          onDeschide={(unde) => {
            setFereastra(null)
            if (unde === 'dotari') return onVedere?.('dotari')
            setTab(unde); setGrupa(''); setFiltru('toate'); setAfisate(AFISARE)
          }}
        />
      )}
    </div>
  )
}

const ICONITE = {
  minim: <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />,
  loc: <><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z" /><circle cx="12" cy="9" r="2.5" /></>,
  magazin: <><path d="M3 9h18l-1.5-5h-15L3 9Z" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  retur: <><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>,
}
const TON = {
  rosu: 'border-[#F2C9C5] bg-[#FDF1EF] text-[#C4352B]',
  galben: 'border-[#F1DDB2] bg-[#FFF8EA] text-[#8A5A0B]',
  gol: 'border-[#E5E6E8] bg-white text-[#8A8D93]',
}

// O placă „De urmărit": cifră mare, ce înseamnă, unde duce
function Placa({ ton, icon, valoare, text, actiune, onClick, activ, gol }) {
  const stins = gol ?? Number(String(valoare).replace(/\D/g, '')) === 0
  const continut = (
    <>
      <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/70">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONITE[icon]}</svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[20px] font-medium leading-6">{valoare}</span>
        <span className="block text-[12.5px] text-[#44464B]">{text}</span>
        {onClick && !stins && <span className="mt-0.5 block text-xs underline-offset-2 group-hover:underline">{activ ? 'Scoate filtrul' : actiune} ›</span>}
      </span>
    </>
  )
  const clasa = `group flex min-h-[44px] items-start gap-3 rounded-[10px] border px-3.5 py-3 text-left ${stins ? TON.gol : TON[ton]} ${activ ? 'ring-2 ring-[#26282D]' : ''}`
  return onClick && !stins ? <button type="button" onClick={onClick} className={clasa}>{continut}</button> : <div className={clasa}>{continut}</div>
}

// Filtrul pe grupe, când e aleasă o categorie
function ChipuriGrupe({ idx, categorie, randuri, grupa, setGrupa }) {
  const active = randuri.filter((r) => r.articol.categorie === categorie && r.articol.activ)
  const grupe = idx.grupe.filter((g) => g.categorie === categorie)
  if (!grupe.length) return null
  const numar = (id) => active.filter((r) => (id === 'fara' ? !r.articol.grupa_id : r.articol.grupa_id === id)).length
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-[#6B6E75]">Grupă</span>
      <FilterChip activ={!grupa} onClick={() => setGrupa('')}>Toate {active.length}</FilterChip>
      {grupe.map((g) => <FilterChip key={g.id} activ={grupa === g.id} onClick={() => setGrupa(g.id)}>{g.nume} {numar(g.id)}</FilterChip>)}
      {numar('fara') > 0 && <FilterChip activ={grupa === 'fara'} onClick={() => setGrupa('fara')}>Fără grupă {numar('fara')}</FilterChip>}
    </div>
  )
}
