import { useCallback, useEffect, useMemo, useState } from 'react'
import Taburi from '@shared/Taburi'
import Alegere from '@shared/Alegere'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { campuriLipsa, dinRegistrulVechi, incarcaRegistru, stareObligatie, sugestieTip, textPerioada, textUltima, textUrmator } from '../../lib/registru'
import { toate } from '../../lib/gestiune'
import { incarcaAngajati, numeAngajat } from '../../lib/angajati'
import { data, lei, mesajEroare, norm } from '../../lib/format'
import { Bare, Btn, Card, Cifra, Cifre, CutieTabel, Eroare, FilterChip, Gol, INPUT, PageHeader, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import ElementFereastra from './ElementFereastra'
import ElementNou from './ElementNou'

const STARE_DEF = { nou: ['Nouă', 'rosu'], in_lucru: ['În lucru', 'galben'], rezolvat: ['Rezolvată', 'verde'] }

export default function RegistruPage({ onSchimbare }) {
  const [tab, setTab] = useState('termene')
  const [r, setR] = useState(null)
  const [interventii, setInterventii] = useState([])
  const [angajati, setAngajati] = useState([])
  const [eroare, setEroare] = useState('')
  const [categorie, setCategorie] = useState('')
  const [resp, setResp] = useState('')
  const [cautare, setCautare] = useState('')
  const [laZi, setLaZi] = useState(false)
  const [stareDef, setStareDef] = useState('deschise')
  const [deschis, setDeschis] = useState(null) // {id, defectiune?, mutaTip?}
  const [filtruVechi, setFiltruVechi] = useState(false)
  const [alese, setAlese] = useState(() => new Set())
  const [tipMasa, setTipMasa] = useState('')
  const [mutare, setMutare] = useState(false)
  const [nou, setNou] = useState(false)

  const incarca = useCallback(async () => {
    try {
      const an = aziIso().slice(0, 4)
      const [reg, intv, ang] = await Promise.all([
        incarcaRegistru(supabase),
        toate(() => supabase.from('adm_reg_interventii').select('id, element_id, data, cost').gte('data', `${an}-01-01`)),
        incarcaAngajati(supabase),
      ])
      setR(reg); setInterventii(intv); setAngajati(ang)
    } catch (e) {
      setEroare(e.message)
    }
  }, [])
  useEffect(() => { incarca() }, [incarca])

  const reincarca = () => { incarca(); onSchimbare?.() }

  const randuri = useMemo(() => {
    if (!r) return []
    return r.obligatii
      .map((o) => {
        const e = r.el.get(o.element_id)
        return { o, e, tip: r.tip.get(e?.tip_id), cat: r.categorieElement(e), stare: stareObligatie(o, e) }
      })
      .filter((x) => x.e?.activ && x.o.activ)
      .filter((x) => (!categorie || x.cat?.id === categorie) && (!resp || x.e.responsabil_id === resp))
      .filter((x) => !cautare || norm(`${x.e.nume} ${x.o.nume}`).includes(norm(cautare)))
      .sort((a, b) => (a.o.data_urmatoare || '9999').localeCompare(b.o.data_urmatoare || '9999'))
  }, [r, categorie, resp, cautare])

  const cifre = useMemo(() => {
    if (!r) return null
    const toateR = r.obligatii.filter((o) => o.activ && r.el.get(o.element_id)?.activ).map((o) => stareObligatie(o, r.el.get(o.element_id)))
    const peAn = r.elemente.filter((e) => e.activ).reduce((s, e) => s + (Number(e.valori?.cost_an) || 0), 0)
    const nrCost = r.elemente.filter((e) => e.activ && Number(e.valori?.cost_an) > 0).length
    const cheltuit = interventii.reduce((s, i) => s + Number(i.cost || 0), 0)
    const peCat = new Map()
    for (const i of interventii) {
      const c = r.categorieElement(r.el.get(i.element_id))?.nume || '—'
      peCat.set(c, (peCat.get(c) || 0) + Number(i.cost || 0))
    }
    const topCat = [...peCat.entries()].sort((a, b) => b[1] - a[1])[0]
    return {
      intarziate: toateR.filter((s) => s.cod === 'intarziat').length,
      curand: toateR.filter((s) => s.cod === 'curand').length,
      peAn, nrCost, cheltuit, topCat,
      peCat: [...peCat.entries()].map(([k, v]) => ({ cheie: k, eticheta: k, valoare: v })).sort((a, b) => b.valoare - a.valoare),
    }
  }, [r, interventii])

  // mută în bloc elementele bifate (doar tipul; datele și ultimele date se completează după, din fiecare element)
  async function mutaInBloc(tipNou) {
    setEroare('')
    if (!tipNou) return setEroare('Alege tipul în care muți elementele.')
    setMutare(true)
    for (const id of alese) {
      const { error } = await supabase.rpc('adm_reg_schimba_tip', { p_element: id, p_tip: tipNou })
      if (error) { setMutare(false); setEroare(mesajEroare(error)); reincarca(); return }
    }
    setMutare(false)
    setAlese(new Set())
    setTipMasa('')
    reincarca()
  }

  async function schimbaStareDefectiune(d, stare) {
    const { error } = await supabase.from('adm_reg_defectiuni').update({ stare, rezolvat_la: stare === 'rezolvat' ? new Date().toISOString() : null }).eq('id', d.id)
    if (error) return setEroare(mesajEroare(error))
    reincarca()
  }

  if (eroare && !r) return <Eroare>{eroare}</Eroare>
  if (!r || !cifre) return <SeIncarca />

  const intarziate = randuri.filter((x) => x.stare.cod === 'intarziat')
  const curand = randuri.filter((x) => x.stare.cod === 'curand')
  const restul = randuri.filter((x) => !['intarziat', 'curand'].includes(x.stare.cod))
  const defNoi = r.defectiuni.filter((d) => d.stare !== 'rezolvat').length
  const numeResp = (id) => r.responsabili.find((x) => x.id === id)?.nume

  const tabelTermene = (lista) => (
    <CutieTabel>
      <table className={TABEL}>
        <thead><tr>
          <th scope="col" className={`${TH} w-[26%]`}>Element</th>
          <th scope="col" className={TH}>Obligație</th>
          <th scope="col" className={TH}>Cine răspunde</th>
          <th scope="col" className={TH}>Ultima</th>
          <th scope="col" className={TH}>Termen</th>
          <th scope="col" className={TH}>Stare</th>
        </tr></thead>
        <tbody>
          {lista.map(({ o, e, tip, cat, stare }) => (
            <tr key={o.id} className="cursor-pointer hover:bg-[#FAFAFB]" onClick={() => setDeschis({ id: e.id })}>
              <th scope="row" className={`${TD} text-left font-medium`}>
                <button type="button" className="text-left hover:underline" onClick={(ev) => { ev.stopPropagation(); setDeschis({ id: e.id }) }}>{e.nume}</button>
                <div className="text-xs font-normal text-[#6B6E75]">{[cat?.nume, tip?.nume].filter(Boolean).join(' · ')}</div>
              </th>
              <td className={TD}>{o.nume}<div className="text-xs text-[#6B6E75]">{textPerioada(o, tip)}</div></td>
              <td className={TD}>{numeResp(e.responsabil_id) ? <Pill culoare={/propriet/i.test(numeResp(e.responsabil_id)) ? 'albastru' : 'gri'}>{numeResp(e.responsabil_id)}</Pill> : '—'}</td>
              <td className={`${TD} whitespace-nowrap`}>{textUltima(o)}</td>
              <td className={`${TD} whitespace-nowrap`}>{textUrmator(o)}</td>
              <td className={TD}><Pill culoare={stare.culoare}>{stare.cod === 'intarziat' && /propriet/i.test(numeResp(e.responsabil_id) || '') ? 'Cerem documentul' : stare.text}</Pill></td>
            </tr>
          ))}
        </tbody>
      </table>
    </CutieTabel>
  )

  return (
    <div>
      <PageHeader titlu="Registru" descriere="Echipamente, clădire, vehicule și IT: tot ce are un termen. Categoriile, tipurile și câmpurile se configurează din Setări.">
        <Btn variant="primary" onClick={() => setNou(true)}>+ Element nou</Btn>
      </PageHeader>
      <Taburi eticheta="Registru" className="mb-5" activ={tab} onAlege={setTab}
        taburi={[['termene', 'Termene'], ['elemente', `Elemente ${r.elemente.filter((e) => e.activ).length}`], ['defectiuni', `Defecțiuni ${defNoi}`], ['statistici', 'Statistici']]} />
      <Eroare>{eroare}</Eroare>

      {tab !== 'defectiuni' && tab !== 'statistici' && (
        <>
          <Cifre>
            <Cifra eticheta="Întârziate" valoare={cifre.intarziate} culoare={cifre.intarziate ? 'text-[#C4352B]' : ''} />
            <Cifra eticheta="În următoarele 30 de zile" valoare={cifre.curand} culoare={cifre.curand ? 'text-[#8A5A0B]' : ''} />
            <Cifra eticheta="Abonamente și contracte pe an" valoare={lei(cifre.peAn)} nota={`${cifre.nrCost} cu cost trecut`} />
            <Cifra eticheta={`Cheltuit pe intervenții în ${aziIso().slice(0, 4)}`} valoare={lei(cifre.cheltuit)} nota={cifre.topCat ? `cel mai mult: ${cifre.topCat[0]}` : 'nicio intervenție încă'} />
          </Cifre>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <FilterChip activ={!categorie} onClick={() => setCategorie('')}>Toate</FilterChip>
            {r.categorii.map((c) => <FilterChip key={c.id} activ={categorie === c.id} onClick={() => setCategorie(c.id)}>{c.nume}</FilterChip>)}
            <div className="flex-1" />
            <input className={`${INPUT} sm:!w-48`} placeholder="Caută…" value={cautare} onChange={(e) => setCautare(e.target.value)} aria-label="Caută" />
            <Alegere className={`${INPUT} sm:!w-48`} value={resp} onChange={(e) => setResp(e.target.value)} aria-label="Cine răspunde">
              <option value="">Cine răspunde: toți</option>
              {r.responsabili.map((x) => <option key={x.id} value={x.id}>{x.nume}</option>)}
            </Alegere>
          </div>
        </>
      )}

      {tab === 'termene' && (
        <div className="space-y-4">
          {intarziate.length === 0 && curand.length === 0 && <Gol>Niciun termen întârziat sau în următoarele 30 de zile.</Gol>}
          {intarziate.length > 0 && <><h2 className="text-xs font-semibold tracking-wide text-[#C4352B]">ÎNTÂRZIATE · {intarziate.length}</h2>{tabelTermene(intarziate)}</>}
          {curand.length > 0 && <><h2 className="text-xs font-semibold tracking-wide text-[#8A5A0B]">ÎN URMĂTOARELE 30 DE ZILE · {curand.length}</h2>{tabelTermene(curand)}</>}
          {restul.length > 0 && (laZi ? <><h2 className="text-xs font-semibold tracking-wide text-[#6B6E75]">LA ZI ȘI FĂRĂ TERMEN · {restul.length}</h2>{tabelTermene(restul)}</>
            : <Btn onClick={() => setLaZi(true)}>Arată și ce e la zi ({restul.length})</Btn>)}
          <p className="text-xs text-[#6B6E75]">Alertele (clopoțel și telefon, la pragurile fiecărei obligații) merg doar la Administrativ. Pentru obligațiile proprietarului clădirii, Hub-ul amintește să cerem documentul și să-l atașăm.</p>
        </div>
      )}

      {tab === 'elemente' && (() => {
        const vechi = r.elemente.filter((e) => e.activ && dinRegistrulVechi(r, e))
        const doarVechi = filtruVechi && vechi.length > 0 // după ce le muți pe toate, lista revine la toate elementele
        const lista = r.elemente
          .filter((e) => (!doarVechi || (e.activ && dinRegistrulVechi(r, e))) && (!categorie || r.categorieElement(e)?.id === categorie) && (!resp || e.responsabil_id === resp) && (!cautare || norm(e.nume).includes(norm(cautare))))
          .sort((a, b) => Number(b.activ) - Number(a.activ) || a.nume.localeCompare(b.nume))
        const bifabile = lista.filter((e) => e.activ && dinRegistrulVechi(r, e))
        const comuta = (id, da) => setAlese((x) => { const n = new Set(x); if (da) n.add(id); else n.delete(id); return n })
        // dacă toate elementele bifate au aceeași sugestie, ea e tipul propus
        const sugestii = [...new Set([...alese].map((id) => sugestieTip(r, r.el.get(id))?.id || ''))]
        const tipAles = tipMasa || (sugestii.length === 1 ? sugestii[0] : '')
        const tipuriNoi = r.tipuri.filter((t) => !/\(din registrul vechi\)$/i.test(t.nume))
        return (
          <div className="space-y-3">
            {vechi.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#F1DDB2] bg-[#FFF8EA] px-4 py-3 text-[13px]">
                <div>
                  <p className="font-medium">{vechi.length} {vechi.length === 1 ? 'element vine' : 'elemente vin'} din registrul vechi</p>
                  <p className="text-xs text-[#6B6E75]">Mută-le în tipul potrivit (de exemplu mașinile la Vehicule › Autoturism / dubiță), ca să primească obligațiile tipului (ITP, RCA, revizie).</p>
                </div>
                <FilterChip activ={doarVechi} onClick={() => { setFiltruVechi(!doarVechi); setAlese(new Set()) }}>{doarVechi ? 'Arată toate elementele' : `Arată-le (${vechi.length})`}</FilterChip>
              </div>
            )}
            {alese.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-[10px] bg-[#26282D] px-4 py-2.5 text-[13px] text-white">
                <span>{alese.size} {alese.size === 1 ? 'element ales' : 'elemente alese'}</span>
                <div className="w-full text-[#26282D] sm:w-72">
                  <Alegere className={INPUT} value={tipAles} onChange={(e) => setTipMasa(e.target.value)} aria-label="Tipul nou">
                    <option value="">Mută în tipul…</option>
                    {r.categorii.map((c) => (
                      <optgroup key={c.id} label={c.nume}>
                        {tipuriNoi.filter((t) => t.categorie_id === c.id).map((t) => <option key={t.id} value={t.id}>{t.nume}</option>)}
                      </optgroup>
                    ))}
                  </Alegere>
                </div>
                <Btn variant="primary" className="!border-white !bg-white !text-[#26282D]" disabled={mutare || !tipAles} onClick={() => mutaInBloc(tipAles)}>{mutare ? 'Se mută…' : `Mută ${alese.size === 1 ? 'elementul' : `cele ${alese.size}`}`}</Btn>
                <Btn variant="link" className="!text-white" onClick={() => setAlese(new Set())}>Renunță</Btn>
                <span className="w-full text-xs text-white/70">Primesc obligațiile tipului. Datele (nr. de înmatriculare, ultima dată) le completezi apoi în fiecare element; până atunci apar „de completat”.</span>
              </div>
            )}
            <CutieTabel>
              <table className={TABEL}>
                <thead><tr>
                  {bifabile.length > 0 && (
                    <th scope="col" className={`${TH} w-10`}>
                      <input type="checkbox" aria-label="Alege toate elementele din registrul vechi" checked={bifabile.every((e) => alese.has(e.id))}
                        onChange={(ev) => setAlese(new Set(ev.target.checked ? bifabile.map((e) => e.id) : []))} />
                    </th>
                  )}
                  <th scope="col" className={TH}>Element</th>
                  <th scope="col" className={TH}>Tip</th>
                  {doarVechi ? <th scope="col" className={TH}>Tipul potrivit (sugestie)</th> : <>
                    <th scope="col" className={TH}>Locație</th>
                    <th scope="col" className={TH}>Alocat la</th>
                  </>}
                  <th scope="col" className={TH}>Următorul termen</th>
                  {doarVechi && <th scope="col" className={TH}><span className="sr-only">Acțiuni</span></th>}
                </tr></thead>
                <tbody>
                  {lista.map((e) => {
                    const urm = r.obligatii.filter((o) => o.element_id === e.id && o.activ && o.data_urmatoare).sort((a, b) => a.data_urmatoare.localeCompare(b.data_urmatoare))[0]
                    const eVechi = e.activ && dinRegistrulVechi(r, e)
                    const lipsa = campuriLipsa(r, e)
                    const sug = doarVechi ? sugestieTip(r, e) : null
                    return (
                      <tr key={e.id} className={`cursor-pointer hover:bg-[#FAFAFB] ${e.activ ? '' : 'text-[#A0A3AA]'}`} onClick={() => setDeschis({ id: e.id })}>
                        {bifabile.length > 0 && (
                          <td className={TD} onClick={(ev) => ev.stopPropagation()}>
                            {eVechi && <input type="checkbox" aria-label={`Alege ${e.nume}`} checked={alese.has(e.id)} onChange={(ev) => comuta(e.id, ev.target.checked)} />}
                          </td>
                        )}
                        <td className={`${TD} font-medium`}>
                          {e.nume}
                          {!e.activ && <span className="ml-2"><Pill>inactiv</Pill></span>}
                          {e.activ && lipsa.length > 0 && <span className="ml-2" title={`Lipsește: ${lipsa.map((c) => c.eticheta).join(', ')}`}><Pill culoare="galben">de completat</Pill></span>}
                        </td>
                        <td className={TD}>{eVechi ? <Pill culoare="galben">{r.tip.get(e.tip_id)?.nume}</Pill> : r.tip.get(e.tip_id)?.nume}</td>
                        {doarVechi ? (
                          <td className={TD}>{sug ? <>{sug.nume}<div className="text-xs text-[#6B6E75]">{r.cat.get(sug.categorie_id)?.nume}</div></> : <span className="text-[#6B6E75]">alegi tu</span>}</td>
                        ) : <>
                          <td className={TD}>{r.locatii.find((l) => l.id === e.locatie_id)?.nume || '—'}</td>
                          <td className={TD}>{e.angajat_id ? numeAngajat(angajati, e.angajat_id) : '—'}</td>
                        </>}
                        <td className={TD}>{urm ? `${urm.nume}: ${data(urm.data_urmatoare)}` : '—'}</td>
                        {doarVechi && (
                          <td className={`${TD} whitespace-nowrap text-right`}>
                            <Btn variant="small" onClick={(ev) => { ev.stopPropagation(); setDeschis({ id: e.id, mutaTip: true }) }}>Mută în tipul potrivit ›</Btn>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </CutieTabel>
          </div>
        )
      })()}

      {tab === 'defectiuni' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <FilterChip activ={stareDef === 'deschise'} onClick={() => setStareDef('deschise')}>Deschise {defNoi}</FilterChip>
            <FilterChip activ={stareDef === 'rezolvat'} onClick={() => setStareDef('rezolvat')}>Rezolvate</FilterChip>
          </div>
          {r.defectiuni.filter((d) => (stareDef === 'rezolvat' ? d.stare === 'rezolvat' : d.stare !== 'rezolvat')).length === 0 ? <Gol>Nicio defecțiune aici.</Gol> : (
            <div className="space-y-2">
              {r.defectiuni.filter((d) => (stareDef === 'rezolvat' ? d.stare === 'rezolvat' : d.stare !== 'rezolvat')).map((d) => {
                const e = r.el.get(d.element_id)
                return (
                  <div key={d.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-[13px]">
                    <div className="min-w-0">
                      <p className="font-medium">{e?.nume || d.unde || 'Fără element'} <Pill culoare={(STARE_DEF[d.stare] || STARE_DEF.nou)[1]}>{(STARE_DEF[d.stare] || STARE_DEF.nou)[0]}</Pill></p>
                      <p className="mt-0.5">{d.descriere}</p>
                      <p className="mt-0.5 text-xs text-[#6B6E75]">{numeAngajat(angajati, d.raportat_de)} · {data(d.raportat_la)}{d.rezolvat_la ? ` · rezolvată ${data(d.rezolvat_la)}` : ''}</p>
                    </div>
                    {d.stare !== 'rezolvat' && (
                      <div className="flex flex-wrap gap-2">
                        {d.stare === 'nou' && <Btn variant="small" onClick={() => schimbaStareDefectiune(d, 'in_lucru')}>În lucru</Btn>}
                        {e && <Btn variant="small" onClick={() => setDeschis({ id: e.id, defectiune: d.id })}>Rezolvă printr-o intervenție</Btn>}
                        <Btn variant="small" onClick={() => schimbaStareDefectiune(d, 'rezolvat')}>Marchează rezolvată</Btn>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'statistici' && (
        <div className="flex flex-wrap gap-4">
          <Card className="min-w-0 flex-[1_1_320px]">
            <h2 className="mb-3 text-[15px] font-medium">Cheltuit pe categorii, {aziIso().slice(0, 4)}</h2>
            <Bare randuri={cifre.peCat} format={(v) => lei(v)} gol="Nicio intervenție cu cost în acest an." />
          </Card>
          <Card className="min-w-0 flex-[1_1_320px]">
            <h2 className="mb-3 text-[15px] font-medium">Abonamente și contracte pe an</h2>
            <Bare randuri={r.elemente.filter((e) => e.activ && Number(e.valori?.cost_an) > 0).map((e) => ({ cheie: e.id, eticheta: e.nume, valoare: Number(e.valori.cost_an) })).sort((a, b) => b.valoare - a.valoare).slice(0, 10)}
              format={(v) => lei(v)} gol="Niciun element cu „Cost pe an” completat." />
          </Card>
          <Card className="min-w-0 flex-[1_1_320px]">
            <h2 className="mb-3 text-[15px] font-medium">Cele mai costisitoare elemente, {aziIso().slice(0, 4)}</h2>
            <Bare randuri={[...interventii.reduce((m, i) => m.set(i.element_id, (m.get(i.element_id) || 0) + Number(i.cost || 0)), new Map()).entries()]
              .map(([id, v]) => ({ cheie: id, eticheta: r.el.get(id)?.nume || '—', valoare: v })).sort((a, b) => b.valoare - a.valoare).slice(0, 8)}
              format={(v) => lei(v)} gol="Nicio intervenție cu cost în acest an." />
          </Card>
        </div>
      )}

      {deschis && <ElementFereastra r={r} angajati={angajati} elementId={deschis.id} defectiuneId={deschis.defectiune} mutaTip={deschis.mutaTip} onClose={() => setDeschis(null)} onSchimbare={reincarca} />}
      {nou && <ElementNou r={r} angajati={angajati} onClose={() => setNou(false)} onCreat={(id) => { setNou(false); reincarca(); setDeschis({ id }) }} />}
    </div>
  )
}
