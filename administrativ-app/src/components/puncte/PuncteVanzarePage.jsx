import { useCallback, useEffect, useMemo, useState } from 'react'
import Alegere from '@shared/Alegere'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { incarcaGestiune, toate } from '../../lib/gestiune'
import { statisticiPuncte } from '../../lib/statistici'
import { data, lei, nr } from '../../lib/format'
import { Bare, Btn, Card, Cifra, Cifre, CutieTabel, Eroare, Gol, INPUT, PageHeader, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import DocumentForm from '../gestiune/DocumentForm'
import MagazinNou from './MagazinNou'
import MagazinPagina from './MagazinPagina'
import SitePagina from './SitePagina'

const LUNI = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec']

export default function PuncteVanzarePage() {
  const an0 = Number(aziIso().slice(0, 4))
  const [an, setAn] = useState(String(an0))
  const [idx, setIdx] = useState(null)
  const [puncte, setPuncte] = useState(null)
  const [docs, setDocs] = useState([])
  const [spectatori, setSpectatori] = useState(new Map())
  const [eroare, setEroare] = useState('')
  const [deschis, setDeschis] = useState(null) // id punct
  const [fereastra, setFereastra] = useState(null)

  const incarca = useCallback(async () => {
    setEroare('')
    try {
      const [index, p, d] = await Promise.all([
        incarcaGestiune(supabase),
        supabase.from('adm_puncte').select('*, eveniment:evenimente(id, nume, data)').order('data', { ascending: false, nullsFirst: true }),
        toate(() => supabase.from('adm_documente').select('id, tip, data, punct_id, in_loc_id, incasat, anulat, adm_linii(articol_id, varianta_id, cantitate, pret, fel)').in('tip', ['transfer', 'inchidere', 'vanzare']).eq('anulat', false)),
      ])
      if (p.error) throw p.error
      setIdx(index)
      setPuncte(p.data || [])
      setDocs(d)
      const ev = (p.data || []).map((x) => x.eveniment_id).filter(Boolean)
      if (ev.length) {
        const { data: s } = await supabase.rpc('adm_spectatori', { p_evenimente: ev })
        setSpectatori(new Map((s || []).map((x) => [x.eveniment_id, Number(x.spectatori)])))
      }
    } catch (e) {
      setEroare(e.message || 'Nu am putut încărca punctele de vânzare.')
    }
  }, [])

  useEffect(() => { incarca() }, [incarca])

  const dinAn = useMemo(() => (puncte || []).filter((p) => p.tip === 'site' || (p.data || p.created_at || '').startsWith(an)), [puncte, an])
  const stat = useMemo(() => {
    if (!idx || !puncte) return null
    const docsAn = docs.filter((d) => String(d.data).startsWith(an))
    return statisticiPuncte({ docs: docsAn, puncte, idx })
  }, [idx, puncte, docs, an])

  if (eroare) return <Eroare>{eroare}</Eroare>
  if (!stat) return <SeIncarca />

  const punctDeschis = puncte.find((p) => p.id === deschis)
  if (punctDeschis?.tip === 'magazin') {
    return <MagazinPagina idx={idx} punct={punctDeschis} docs={docs} spectatori={spectatori.get(punctDeschis.eveniment_id)} onInapoi={() => setDeschis(null)} onSchimbare={incarca} />
  }
  if (punctDeschis?.tip === 'site') {
    return <SitePagina idx={idx} punct={punctDeschis} onInapoi={() => setDeschis(null)} onSchimbare={incarca} />
  }

  const site = puncte.find((p) => p.tip === 'site')
  const cuSpect = stat.magazineInchise.filter((s) => spectatori.get(s.punct.eveniment_id) > 0)
  const valCuSpect = cuSpect.reduce((x, s) => x + s.valoare, 0)
  const nrSpect = cuSpect.reduce((x, s) => x + spectatori.get(s.punct.eveniment_id), 0)
  const maxLuna = Math.max(...stat.peLuna.map((l) => l.magazine + l.site), 1)
  const randuri = [...dinAn].sort((a, b) => (a.tip === 'site' ? -1 : b.tip === 'site' ? 1 : (b.data || '').localeCompare(a.data || '')))

  return (
    <div>
      <PageHeader titlu="Puncte de vânzare" descriere="Magazinele de la evenimente și site-ul. Statisticile vin din documentele de plecare și de închidere.">
        <Alegere className={`${INPUT} sm:!w-28`} value={an} onChange={(e) => setAn(e.target.value)} aria-label="Anul">
          {Array.from({ length: 5 }, (_, i) => String(an0 - i)).map((a) => <option key={a} value={a}>{a}</option>)}
        </Alegere>
        <Btn onClick={() => setFereastra('site')}>+ Vânzare de pe site</Btn>
        <Btn variant="primary" onClick={() => setFereastra('magazin')}>+ Magazin (alege evenimentul)</Btn>
      </PageHeader>

      <Cifre>
        <Cifra eticheta={`Vânzări ${an}`} valoare={lei(stat.valoareMagazine + stat.valoareSite)} nota={`magazine ${lei(stat.valoareMagazine)} · site ${lei(stat.valoareSite)}`} />
        <Cifra eticheta="Medie pe magazin" valoare={stat.magazineInchise.length ? lei(stat.valoareMagazine / stat.magazineInchise.length) : '—'} nota={`${stat.magazineInchise.length} magazine închise`} />
        <Cifra eticheta="Din ce a plecat, s-a vândut" valoare={stat.procentVandut == null ? '—' : `${Math.round(stat.procentVandut * 100)}%`} nota="restul s-a întors sau s-a dat gratuit" />
        <Cifra eticheta="Vânzări la 100 de spectatori" valoare={nrSpect > 0 ? lei((valCuSpect / nrSpect) * 100) : '—'} nota={nrSpect > 0 ? `${cuSpect.length} evenimente cu raport aprobat` : 'spectatorii vin din Rapoarte post-eveniment'} />
      </Cifre>

      <div className="mb-5 flex flex-wrap gap-4">
        <Card className="min-w-0 flex-[2_1_420px]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-medium">Vânzări pe luni</h2>
            <div className="flex gap-3 text-xs text-[#6B6E75]">
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-[2px] bg-[#26282D]" />magazine</span>
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-[2px] bg-[#C9A874]" />site</span>
            </div>
          </div>
          <div className="flex items-end gap-1.5" role="img" aria-label="Vânzări pe luni">
            {stat.peLuna.map((l, i) => (
              <div key={LUNI[i]} className="flex flex-1 flex-col items-center gap-1 text-[11px] text-[#6B6E75]" title={`${LUNI[i]}: magazine ${lei(l.magazine)}, site ${lei(l.site)}`}>
                <div className="flex h-[120px] w-full max-w-[26px] flex-col justify-end">
                  <div className="bg-[#C9A874]" style={{ height: `${(l.site / maxLuna) * 120}px` }} />
                  <div className="bg-[#26282D]" style={{ height: `${(l.magazine / maxLuna) * 120}px` }} />
                </div>
                {LUNI[i]}
              </div>
            ))}
          </div>
        </Card>
        <Card className="min-w-0 flex-[1_1_280px]">
          <h2 className="mb-3 text-[15px] font-medium">Cele mai vândute</h2>
          <Bare randuri={stat.top.slice(0, 6).map((t) => ({ ...t, valoare: t.valoare }))} format={(v) => lei(v)} gol="Încă nu s-a vândut nimic în acest an." />
        </Card>
        {stat.peOras.length > 1 && (
          <Card className="min-w-0 flex-[1_1_280px]">
            <h2 className="mb-3 text-[15px] font-medium">Pe orașe</h2>
            <Bare randuri={stat.peOras.slice(0, 6)} format={(v) => lei(v)} />
          </Card>
        )}
      </div>

      {randuri.length === 0 ? <Gol>Niciun punct de vânzare în {an}.</Gol> : (
        <CutieTabel>
          <table className={TABEL}>
            <thead>
              <tr>
                <th scope="col" className={`${TH} w-[30%]`}>Punct de vânzare</th>
                <th scope="col" className={TH}>Data</th>
                <th scope="col" className={TH}>Oraș</th>
                <th scope="col" className={`${TH} text-right`}>A plecat</th>
                <th scope="col" className={`${TH} text-right`}>Vândut</th>
                <th scope="col" className={`${TH} text-right`}>Încasări</th>
                <th scope="col" className={TH}>Stare</th>
              </tr>
            </thead>
            <tbody>
              {randuri.map((p) => {
                const s = stat.pePunct.get(p.id)
                const incasat = p.tip === 'site' ? s.incasat : Number(p.incasat_numerar || 0) + Number(p.incasat_card || 0)
                const dif = p.tip === 'magazin' && p.stare === 'inchis' ? incasat - s.valoare : 0
                return (
                  <tr key={p.id} className="cursor-pointer hover:bg-[#FAFAFB]" onClick={() => setDeschis(p.id)}>
                    <th scope="row" className={`${TD} text-left font-medium`}>
                      <button type="button" className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); setDeschis(p.id) }}>{p.tip === 'site' ? `Site · vânzări ${an}` : p.nume}</button>
                      {p.tip === 'site' && <div className="text-xs font-normal text-[#6B6E75]">permanent, scade din Magazie</div>}
                    </th>
                    <td className={`${TD} whitespace-nowrap`}>{p.tip === 'site' ? 'tot anul' : data(p.data)}</td>
                    <td className={TD}>{p.oras || '—'}</td>
                    <td className={`${TD} text-right`}>{p.tip === 'site' ? '—' : nr(s.plecat)}</td>
                    <td className={`${TD} text-right`}>{p.tip === 'magazin' && p.stare === 'deschis' ? '—' : nr(s.vandut)}</td>
                    <td className={`${TD} text-right`}>{p.tip === 'magazin' && p.stare === 'deschis' ? '—' : lei(incasat)}</td>
                    <td className={TD}>
                      {p.tip === 'site' ? <Pill culoare="albastru">{s.vandut ? `${nr(s.vandut)} buc. vândute` : 'fără vânzări'}</Pill>
                        : p.stare === 'deschis' ? <Pill culoare="galben">{s.plecat ? 'De închis' : 'În pregătire'}</Pill>
                          : <Pill culoare={Math.abs(dif) < 0.01 ? 'verde' : 'galben'}>Închis{Math.abs(dif) < 0.01 ? ' · diferență 0' : ` · ${dif > 0 ? '+' : '−'}${lei(Math.abs(dif))}`}</Pill>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CutieTabel>
      )}

      {fereastra === 'magazin' && <MagazinNou onClose={() => setFereastra(null)} onCreat={(id) => { setFereastra(null); incarca().then(() => setDeschis(id)) }} />}
      {fereastra === 'site' && site && (
        <DocumentForm idx={idx} preset={{ tip: 'vanzare', punct_id: site.id, blocat: true }} titlu="Vânzare de pe site" onClose={() => setFereastra(null)} onSalvat={incarca} />
      )}
    </div>
  )
}
