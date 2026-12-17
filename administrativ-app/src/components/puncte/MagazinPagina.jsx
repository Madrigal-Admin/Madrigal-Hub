import { useMemo, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { data, lei, lei2, mesajEroare, nr, procent } from '../../lib/format'
import { descarcaDocument } from '../../lib/documenteWord'
import { Btn, Camp, Card, CutieTabel, Eroare, Gol, INPUT, Pill, TABEL, TD, TH } from '../ui'
import DocumentForm from '../gestiune/DocumentForm'

// Pagina unui magazin: ce a plecat, închiderea (ce s-a întors, ce s-a dat gratuit, încasări) și rezultatul.
export default function MagazinPagina({ idx, punct, docs, spectatori, onInapoi, onSchimbare }) {
  const [trimite, setTrimite] = useState(false)
  const [valori, setValori] = useState({}) // varianta_id -> {intors, gratuit}
  const [incasari, setIncasari] = useState({ numerar: '', card: '', observatii: '', motiv_gratuit: '' })
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const [redeschide, setRedeschide] = useState(false)
  const [motivRedeschidere, setMotivRedeschidere] = useState('')

  const plecari = docs.filter((d) => d.tip === 'transfer' && d.in_loc_id === punct.loc_id)
  const inchidere = docs.find((d) => d.tip === 'inchidere' && d.punct_id === punct.id)
  const deschis = punct.stare === 'deschis'

  // Ce e acum la magazin (pentru închidere)
  const laMagazin = useMemo(() => idx.stoc
    .filter((s) => s.loc_id === punct.loc_id && Number(s.cantitate) > 0)
    .map((s) => ({ varianta: idx.varianta.get(s.varianta_id), articol: idx.art.get(s.articol_id), cantitate: Number(s.cantitate) }))
    .sort((a, b) => (a.articol?.denumire || '').localeCompare(b.articol?.denumire || '') || (a.varianta?.ordine || 0) - (b.varianta?.ordine || 0)), [idx, punct.loc_id])

  const calc = laMagazin.map((r) => {
    const v = valori[r.varianta.id] || {}
    const intors = Number(v.intors || 0)
    const gratuit = Number(v.gratuit || 0)
    const vandut = r.cantitate - intors - gratuit
    return { ...r, intors, gratuit, vandut, valoare: vandut * Number(r.articol?.pret || 0) }
  })
  const totVandut = calc.reduce((s, r) => s + r.valoare, 0)
  const totIncasat = Number(incasari.numerar || 0) + Number(incasari.card || 0)
  const diferenta = totIncasat - totVandut
  const gratuitTotal = calc.reduce((s, r) => s + r.gratuit, 0)
  const invalid = calc.some((r) => r.vandut < 0)

  async function inchide() {
    setEroare('')
    if (gratuitTotal > 0 && !incasari.motiv_gratuit.trim()) return setEroare('Scrie motivul pentru ce s-a dat gratuit.')
    if (Math.abs(diferenta) >= 0.01 && !incasari.observatii.trim()) return setEroare('Încasările diferă de valoarea vândută: scrie o observație despre diferență.')
    setLucru(true)
    const { error } = await supabase.rpc('adm_inchide_magazin', {
      p_punct: punct.id,
      p: { ...incasari, linii: laMagazin.map((r) => ({ varianta_id: r.varianta.id, intors: valori[r.varianta.id]?.intors || 0, gratuit: valori[r.varianta.id]?.gratuit || 0 })) },
    })
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onSchimbare()
  }

  async function redeschideMagazinul() {
    setEroare('')
    const { error } = await supabase.rpc('adm_anuleaza_document', { p_id: inchidere.id, p_motiv: motivRedeschidere })
    if (error) return setEroare(mesajEroare(error))
    setRedeschide(false)
    onSchimbare()
  }

  // Rezultatul (magazin închis)
  const rezultat = useMemo(() => {
    if (!inchidere) return null
    const plecat = plecari.reduce((s, d) => s + (d.adm_linii || []).reduce((x, l) => x + Number(l.cantitate), 0), 0)
    const pe = new Map()
    let vandut = 0, gratuit = 0, retur = 0, valoare = 0
    for (const l of inchidere.adm_linii || []) {
      const q = Number(l.cantitate)
      const k = l.varianta_id
      if (!pe.has(k)) pe.set(k, { varianta: idx.varianta.get(k), articol: idx.art.get(l.articol_id), vandut: 0, gratuit: 0, retur: 0, pret: Number(l.pret || 0) })
      pe.get(k)[l.fel] += q
      if (l.fel === 'vandut') { vandut += q; valoare += q * Number(l.pret || 0) } else if (l.fel === 'gratuit') gratuit += q; else retur += q
    }
    const randuri = [...pe.values()].sort((a, b) => b.vandut - a.vandut)
    return { plecat, vandut, gratuit, retur, valoare, randuri }
  }, [inchidere, plecari, idx])

  const incasatInchis = Number(punct.incasat_numerar || 0) + Number(punct.incasat_card || 0)

  return (
    <div>
      <button type="button" onClick={onInapoi} className="mb-1 text-[13px] text-[#6B6E75] hover:underline">← Puncte de vânzare</button>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">{punct.nume}</h1>
          <p className="mt-1 text-[13px] text-[#6B6E75]">{[data(punct.data), punct.oras, 'eveniment din calendar'].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {deschis ? <Pill culoare="galben">{laMagazin.length ? 'De închis' : 'În pregătire'}</Pill> : <Pill culoare="verde">Închis pe {data(punct.inchis_la)}</Pill>}
          {deschis && <Btn variant="primary" onClick={() => setTrimite(true)}>Trimite marfă la magazin</Btn>}
        </div>
      </div>

      <section className="mb-5">
        <h2 className="mb-2 text-[15px] font-medium">Ce a plecat</h2>
        {plecari.length === 0 ? <Gol>Încă nu a plecat nimic. Apasă „Trimite marfă la magazin”: un singur document pentru toate produsele.</Gol> : (
          <div className="flex flex-wrap gap-2">
            {plecari.map((d) => (
              <button key={d.id} type="button" onClick={() => descarcaDocument(supabase, d.id).catch((e) => setEroare(e.message))}
                className="rounded-[8px] border border-[#E5E6E8] bg-white px-3 py-2 text-left text-[13px] hover:border-[#A0A3AA]">
                <span className="font-medium">Bon de transfer</span> · {data(d.data)} · {nr((d.adm_linii || []).reduce((s, l) => s + Number(l.cantitate), 0))} buc.
                <span className="block text-xs text-[#6B6E75]">Descarcă documentul Word</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {deschis && laMagazin.length > 0 && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-[15px] font-medium">Închidere</h2>
            <p className="text-[13px] text-[#6B6E75]">Scrie ce s-a întors și ce s-a dat gratuit. Restul se socotește vândut și se compară cu raportul Z al casei de marcat.</p>
          </div>
          <CutieTabel>
            <table className={TABEL}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Produs</th>
                  <th scope="col" className={`${TH} text-right`}>A plecat</th>
                  <th scope="col" className={`${TH} text-right`}>S-a întors</th>
                  <th scope="col" className={`${TH} text-right`}>Dat gratuit</th>
                  <th scope="col" className={`${TH} text-right`}>Vândut</th>
                  <th scope="col" className={`${TH} text-right`}>Preț</th>
                  <th scope="col" className={`${TH} text-right`}>Valoare</th>
                </tr>
              </thead>
              <tbody>
                {calc.map((r) => (
                  <tr key={r.varianta.id}>
                    <td className={TD}>{r.articol?.denumire}{r.varianta?.nume ? ` · ${r.varianta.nume}` : ''}</td>
                    <td className={`${TD} text-right`}>{nr(r.cantitate)}</td>
                    {['intors', 'gratuit'].map((k) => (
                      <td key={k} className={`${TD} text-right`}>
                        <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${k === 'intors' ? 'S-a întors' : 'Dat gratuit'}: ${r.articol?.denumire} ${r.varianta?.nume || ''}`}
                          className={`h-9 w-16 rounded-[6px] border px-2 text-right ${r.vandut < 0 ? 'border-[#C4352B]' : 'border-[#DFE0E3]'}`}
                          value={valori[r.varianta.id]?.[k] ?? ''}
                          onChange={(e) => setValori((v) => ({ ...v, [r.varianta.id]: { ...v[r.varianta.id], [k]: e.target.value } }))} />
                      </td>
                    ))}
                    <td className={`${TD} text-right font-medium ${r.vandut < 0 ? 'text-[#C4352B]' : ''}`}>{nr(r.vandut)}</td>
                    <td className={`${TD} text-right`}>{r.articol?.pret != null ? nr(r.articol.pret) : <span className="text-[#C4352B]">fără preț</span>}</td>
                    <td className={`${TD} text-right`}>{lei2(r.valoare)}</td>
                  </tr>
                ))}
                <tr>
                  <td className={`${TD} font-medium`}>Total</td>
                  <td className={`${TD} text-right font-medium`}>{nr(calc.reduce((s, r) => s + r.cantitate, 0))}</td>
                  <td className={`${TD} text-right font-medium`}>{nr(calc.reduce((s, r) => s + r.intors, 0))}</td>
                  <td className={`${TD} text-right font-medium`}>{nr(gratuitTotal)}</td>
                  <td className={`${TD} text-right font-medium`}>{nr(calc.reduce((s, r) => s + r.vandut, 0))}</td>
                  <td className={TD} />
                  <td className={`${TD} text-right font-medium`}>{lei2(totVandut)}</td>
                </tr>
              </tbody>
            </table>
          </CutieTabel>
          {gratuitTotal > 0 && (
            <Camp eticheta="Motivul pentru ce s-a dat gratuit (obligatoriu)">
              <input className={INPUT} value={incasari.motiv_gratuit} onChange={(e) => setIncasari((x) => ({ ...x, motiv_gratuit: e.target.value }))} placeholder="ex. 2 CD-uri pentru artiștii invitați" maxLength={300} />
            </Camp>
          )}
          <div className="grid items-end gap-3 sm:grid-cols-4">
            <Camp eticheta="Numerar (raportul Z)"><input className={INPUT} type="number" min="0" step="0.01" value={incasari.numerar} onChange={(e) => setIncasari((x) => ({ ...x, numerar: e.target.value }))} /></Camp>
            <Camp eticheta="Card (raportul Z)"><input className={INPUT} type="number" min="0" step="0.01" value={incasari.card} onChange={(e) => setIncasari((x) => ({ ...x, card: e.target.value }))} /></Camp>
            <div className="text-xs text-[#6B6E75]"><span className="mb-1.5 block font-medium">Calculat din stoc</span><span className="text-[15px] font-medium text-[#26282D]">{lei2(totVandut)}</span></div>
            <div className="text-xs text-[#6B6E75]"><span className="mb-1.5 block font-medium">Diferență</span>
              <Pill culoare={Math.abs(diferenta) < 0.01 ? 'verde' : 'galben'}>{Math.abs(diferenta) < 0.01 ? '0 lei, se potrivește' : `${diferenta > 0 ? '+' : '−'}${lei2(Math.abs(diferenta))}`}</Pill>
            </div>
          </div>
          <Camp eticheta={`Observații${Math.abs(diferenta) >= 0.01 ? ' (obligatoriu: există o diferență)' : ''}`}>
            <textarea className={INPUT} rows={2} value={incasari.observatii} onChange={(e) => setIncasari((x) => ({ ...x, observatii: e.target.value }))} maxLength={1000} />
          </Camp>
          <Eroare>{eroare}</Eroare>
          <div className="flex justify-end">
            <Btn variant="primary" onClick={inchide} disabled={lucru || invalid}>{lucru ? 'Se închide…' : 'Închide magazinul (ce s-a întors revine în Magazie)'}</Btn>
          </div>
        </Card>
      )}

      {!deschis && rezultat && (
        <div className="flex flex-wrap items-start gap-5">
          <div className="min-w-0 flex-[999_1_560px] space-y-3">
            <CutieTabel>
              <table className={TABEL}>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Produs</th>
                    <th scope="col" className={`${TH} text-right`}>S-a întors</th>
                    <th scope="col" className={`${TH} text-right`}>Dat gratuit</th>
                    <th scope="col" className={`${TH} text-right`}>Vândut</th>
                    <th scope="col" className={`${TH} text-right`}>Valoare</th>
                  </tr>
                </thead>
                <tbody>
                  {rezultat.randuri.map((r) => (
                    <tr key={r.varianta?.id}>
                      <td className={TD}>{r.articol?.denumire}{r.varianta?.nume ? ` · ${r.varianta.nume}` : ''}</td>
                      <td className={`${TD} text-right`}>{nr(r.retur)}</td>
                      <td className={`${TD} text-right`}>{nr(r.gratuit)}</td>
                      <td className={`${TD} text-right font-medium`}>{nr(r.vandut)}</td>
                      <td className={`${TD} text-right`}>{lei2(r.vandut * r.pret)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CutieTabel>
            {punct.observatii && <p className="text-[13px]"><span className="text-[#6B6E75]">Observații:</span> {punct.observatii}</p>}
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => descarcaDocument(supabase, inchidere.id).catch((e) => setEroare(e.message))}>Descarcă raportul magazinului</Btn>
              {!redeschide && <Btn variant="danger" onClick={() => setRedeschide(true)}>Redeschide magazinul</Btn>}
            </div>
            {redeschide && (
              <div className="space-y-2 rounded-[10px] border border-[#F2C9C5] bg-[#FEF6F5] p-3.5">
                <p className="text-[13px]">Redeschiderea anulează documentul de închidere: produsele revin la magazin, iar închiderea se poate face din nou.</p>
                <Camp eticheta="Motiv"><input className={INPUT} value={motivRedeschidere} onChange={(e) => setMotivRedeschidere(e.target.value)} maxLength={300} /></Camp>
                <div className="flex justify-end gap-2"><Btn onClick={() => setRedeschide(false)}>Renunț</Btn><Btn variant="danger" disabled={!motivRedeschidere.trim()} onClick={redeschideMagazinul}>Redeschide</Btn></div>
              </div>
            )}
            <Eroare>{eroare}</Eroare>
          </div>
          <aside aria-label="Rezultatul magazinului" className="flex-[1_1_260px] space-y-2.5 rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-[13px]">
            <h2 className="text-[15px] font-medium">Rezultat</h2>
            <Rand t="Vândut din ce a plecat" v={procent(rezultat.vandut, rezultat.plecat)} />
            <Rand t="Valoare vândută" v={lei(rezultat.valoare)} />
            <Rand t="Încasări (numerar + card)" v={lei(incasatInchis)} />
            <Rand t="Diferență" v={Math.abs(incasatInchis - rezultat.valoare) < 0.01 ? '0 lei' : lei(incasatInchis - rezultat.valoare)} />
            <Rand t="Dat gratuit" v={`${nr(rezultat.gratuit)} buc.`} />
            <Rand t="Spectatori (din Rapoarte)" v={spectatori ? nr(spectatori) : '—'} />
            <Rand t="Vânzări la 100 de spectatori" v={spectatori ? lei((rezultat.valoare / spectatori) * 100) : '—'} />
            <Rand t="Cel mai vândut" v={rezultat.randuri[0] ? `${rezultat.randuri[0].articol?.denumire} (${nr(rezultat.randuri[0].vandut)})` : '—'} />
            {!spectatori && <p className="border-t border-[#EEEFF1] pt-2.5 text-xs text-[#6B6E75]">Spectatorii apar după ce raportul post-eveniment e aprobat în Rapoarte.</p>}
          </aside>
        </div>
      )}

      {trimite && (
        <DocumentForm idx={idx} preset={{ tip: 'transfer', in_loc_id: punct.loc_id, angajat_id: punct.responsabil_angajat_id, blocat: true }}
          titlu={`Trimite marfă la ${punct.nume}`} onClose={() => setTrimite(false)} onSalvat={onSchimbare} />
      )}
    </div>
  )
}

function Rand({ t, v }) {
  return <div className="flex justify-between gap-3"><span className="text-[#44464B]">{t}</span><span className="text-right font-medium">{v}</span></div>
}
