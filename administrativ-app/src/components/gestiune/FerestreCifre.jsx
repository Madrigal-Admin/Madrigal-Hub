import { useEffect, useMemo, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { incarcaAngajati, numeAngajat } from '../../lib/angajati'
import { descarcaDocument } from '../../lib/documenteWord'
import { SUBTIPURI, TIPURI_DOCUMENT, data, lei, nr, norm } from '../../lib/format'
import { Bare, Btn, CutieTabel, Eroare, FilterChip, Gol, INPUT, Pill, SeIncarca, TABEL, TD, TH } from '../ui'

const LUNI = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec']

// Ferestrele care se deschid din cifrele de sus ale Gestiunii: ce e în spatele fiecărei cifre.
export default function FereastraCifra({ fel, idx, randuri, docs, onClose, onDeschide }) {
  if (fel === 'marfuri') return <Marfuri idx={idx} randuri={randuri} onClose={onClose} onDeschide={onDeschide} />
  if (fel === 'consumabile') return <Consumabile idx={idx} docs={docs} onClose={onClose} onDeschide={onDeschide} />
  if (fel === 'obiecte') return <Obiecte idx={idx} randuri={randuri} onClose={onClose} onDeschide={onDeschide} />
  if (fel === 'documente') return <DocumenteLuna idx={idx} docs={docs} onClose={onClose} onDeschide={onDeschide} />
  return null
}

const numeGrupa = (idx, id) => idx.grupe.find((g) => g.id === id)?.nume

function ChipuriGrupe({ idx, categorie, articole, grupa, setGrupa }) {
  const grupe = idx.grupe.filter((g) => g.categorie === categorie && articole.some((a) => a.grupa_id === g.id))
  const fara = articole.filter((a) => !a.grupa_id).length
  if (!grupe.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs text-[#6B6E75]">Grupă</span>
      <FilterChip activ={!grupa} onClick={() => setGrupa('')}>Toate {articole.length}</FilterChip>
      {grupe.map((g) => <FilterChip key={g.id} activ={grupa === g.id} onClick={() => setGrupa(g.id)}>{g.nume} {articole.filter((a) => a.grupa_id === g.id).length}</FilterChip>)}
      {fara > 0 && <FilterChip activ={grupa === 'fara'} onClick={() => setGrupa('fara')}>Fără grupă {fara}</FilterChip>}
    </div>
  )
}
const inGrupa = (a, grupa) => !grupa || (grupa === 'fara' ? !a.grupa_id : a.grupa_id === grupa)

// Mărfuri în stoc: fiecare produs, unde e și cât valorează
function Marfuri({ idx, randuri, onClose, onDeschide }) {
  const [grupa, setGrupa] = useState('')
  const toateR = randuri.filter((r) => r.articol.categorie === 'merch' && r.articol.activ && r.rez.total !== 0)
  const lista = toateR.filter((r) => inGrupa(r.articol, grupa)).map(({ articol, rez }) => {
    const peTip = (tip) => rez.locuri.filter((x) => x.loc?.tip === tip).reduce((s, x) => s + x.cantitate, 0)
    return { articol, depozit: peTip('depozit'), magazine: peTip('magazin'), nelocalizat: rez.nelocalizat, total: rez.total, valoare: (rez.total - rez.nelocalizat) * Number(articol.pret || 0) }
  }).sort((a, b) => b.valoare - a.valoare || b.total - a.total)
  const sum = (k) => lista.reduce((s, x) => s + x[k], 0)
  const max = Math.max(...lista.map((x) => x.valoare), 0)
  const linie = (n) => (n ? nr(n) : '–')

  return (
    <Fereastra titlu="Mărfuri în stoc" subtitlu={`${nr(sum('total'))} buc. · ${lei(sum('valoare'))} la preț de vânzare`} onClose={onClose} latime="max-w-[860px]"
      subsol={<><Btn onClick={() => onDeschide('merch')}>Deschide în Gestiune ›</Btn><Btn variant="primary" onClick={onClose}>Închide</Btn></>}>
      <div className="space-y-3 p-4 sm:p-5">
        <ChipuriGrupe idx={idx} categorie="merch" articole={toateR.map((r) => r.articol)} grupa={grupa} setGrupa={setGrupa} />
        {lista.length === 0 ? <Gol>Nicio marfă în stoc.</Gol> : (
          <CutieTabel>
            <table className={TABEL}>
              <thead><tr>
                <th scope="col" className={TH}>Produs</th>
                <th scope="col" className={`${TH} text-right`}>Depozite</th>
                <th scope="col" className={`${TH} text-right`}>În magazine</th>
                <th scope="col" className={`${TH} text-right`}>De localizat</th>
                <th scope="col" className={`${TH} text-right`}>Total</th>
                <th scope="col" className={`${TH} w-[22%] text-right`}>Valoare (lei)</th>
              </tr></thead>
              <tbody>
                {lista.map((x) => (
                  <tr key={x.articol.id}>
                    <td className={TD}>{x.articol.denumire}{numeGrupa(idx, x.articol.grupa_id) && <div className="text-xs text-[#6B6E75]">{numeGrupa(idx, x.articol.grupa_id)}</div>}</td>
                    <td className={`${TD} text-right`}>{linie(x.depozit)}</td>
                    <td className={`${TD} text-right`}>{linie(x.magazine)}</td>
                    <td className={`${TD} text-right ${x.nelocalizat ? 'text-[#8A5A0B]' : ''}`}>{linie(x.nelocalizat)}</td>
                    <td className={`${TD} text-right font-medium`}>{nr(x.total)}</td>
                    <td className={TD}>
                      <div className="text-right">{x.valoare ? nr(x.valoare) : '–'}</div>
                      <div className="mt-1 h-1.5 rounded bg-[#EEEFF1]"><div className="h-full rounded bg-[#9C7B4C]" style={{ width: `${max ? Math.max(2, (x.valoare / max) * 100) : 0}%` }} /></div>
                    </td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className={TD}>Total</td>
                  <td className={`${TD} text-right`}>{nr(sum('depozit'))}</td>
                  <td className={`${TD} text-right`}>{nr(sum('magazine'))}</td>
                  <td className={`${TD} text-right`}>{nr(sum('nelocalizat'))}</td>
                  <td className={`${TD} text-right`}>{nr(sum('total'))}</td>
                  <td className={`${TD} text-right`}>{nr(sum('valoare'))}</td>
                </tr>
              </tbody>
            </table>
          </CutieTabel>
        )}
        <p className="text-xs text-[#6B6E75]">Valoarea e la prețul de vânzare aprobat și nu include ce e „De localizat” (numărat în total, dar încă neașezat într-un loc).</p>
      </div>
    </Fereastra>
  )
}

// Consumabile folosite anul acesta: pe luni, pe grupe, cele mai folosite
function Consumabile({ idx, docs, onClose, onDeschide }) {
  const an = aziIso().slice(0, 4)
  const s = useMemo(() => {
    const linii = []
    for (const d of docs) {
      if (d.tip !== 'iesire' || d.subtip !== 'consum') continue
      for (const l of d.adm_linii || []) {
        const a = idx.art.get(l.articol_id)
        if (a?.categorie !== 'consumabile') continue
        linii.push({ luna: Number(d.data.slice(5, 7)) - 1, a, q: Number(l.cantitate), v: Number(l.cantitate) * Number(l.pret || 0) })
      }
    }
    const cuValoare = linii.some((l) => l.v > 0)
    const val = (l) => (cuValoare ? l.v : l.q)
    const peLuna = LUNI.map((n, i) => ({ cheie: n, eticheta: n, valoare: linii.filter((l) => l.luna === i).reduce((x, l) => x + val(l), 0) }))
    const peGrupa = new Map()
    const peArticol = new Map()
    for (const l of linii) {
      const g = numeGrupa(idx, l.a.grupa_id) || 'Fără grupă'
      peGrupa.set(g, (peGrupa.get(g) || 0) + val(l))
      const x = peArticol.get(l.a.id) || { a: l.a, q: 0, v: 0 }
      x.q += l.q; x.v += l.v
      peArticol.set(l.a.id, x)
    }
    return {
      cuValoare,
      total: linii.reduce((x, l) => x + val(l), 0),
      peLuna,
      peGrupa: [...peGrupa.entries()].map(([k, v]) => ({ cheie: k, eticheta: k, valoare: v })).sort((a, b) => b.valoare - a.valoare),
      top: [...peArticol.values()].sort((a, b) => (cuValoare ? b.v - a.v : b.q - a.q)).slice(0, 8),
    }
  }, [docs, idx])
  const fmt = (v) => (s.cuValoare ? lei(v) : `${nr(v)} buc.`)
  const lunaCurenta = Number(aziIso().slice(5, 7)) - 1
  const max = Math.max(...s.peLuna.map((x) => x.valoare), 0)

  return (
    <Fereastra titlu={`Consumabile folosite în ${an}`} subtitlu={`${fmt(s.total)} din bonurile de consum și cererile aprobate`} onClose={onClose} latime="max-w-[860px]"
      subsol={<><Btn onClick={() => onDeschide('consumabile')}>Deschide în Gestiune ›</Btn><Btn variant="primary" onClick={onClose}>Închide</Btn></>}>
      <div className="space-y-4 p-4 sm:p-5">
        {s.total <= 0 ? <Gol>Încă nu s-au folosit consumabile anul acesta.</Gol> : (
          <>
            <section className="rounded-[10px] border border-[#E5E6E8] p-4">
              <h3 className="mb-3 text-[13px] font-medium">{s.cuValoare ? 'Valoarea consumată pe lună' : 'Bucăți consumate pe lună'}</h3>
              <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Consum pe luni">
                {s.peLuna.map((x, i) => (
                  <div key={x.cheie} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    {x.valoare > 0 && <span className="text-[10.5px] text-[#6B6E75]">{nr(x.valoare)}</span>}
                    <div className={`w-full rounded-t-[3px] ${i === lunaCurenta ? 'bg-[#A9C2DA]' : 'bg-[#2D5F8A]'}`} style={{ height: `${max ? (x.valoare / max) * 80 : 0}%`, minHeight: x.valoare > 0 ? 2 : 0 }} />
                    <span className="text-[10.5px] text-[#6B6E75]">{x.eticheta}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#6B6E75]">Luna în curs e mai deschisă la culoare (încă nu s-a terminat).</p>
            </section>
            <div className="flex flex-wrap gap-4">
              <section className="min-w-0 flex-[1_1_220px] rounded-[10px] border border-[#E5E6E8] p-4">
                <h3 className="mb-3 text-[13px] font-medium">Pe grupă</h3>
                <Bare randuri={s.peGrupa} format={fmt} />
              </section>
              <section className="min-w-0 flex-[2_1_360px]">
                <CutieTabel>
                  <table className={TABEL}>
                    <thead><tr>
                      <th scope="col" className={TH}>Cele mai folosite</th>
                      <th scope="col" className={`${TH} text-right`}>Cantitate</th>
                      {s.cuValoare && <th scope="col" className={`${TH} text-right`}>Valoare</th>}
                    </tr></thead>
                    <tbody>
                      {s.top.map((x) => (
                        <tr key={x.a.id}>
                          <td className={TD}>{x.a.denumire}{numeGrupa(idx, x.a.grupa_id) && <div className="text-xs text-[#6B6E75]">{numeGrupa(idx, x.a.grupa_id)}</div>}</td>
                          <td className={`${TD} text-right`}>{nr(x.q)} {x.a.um?.toLowerCase()}</td>
                          {s.cuValoare && <td className={`${TD} text-right`}>{lei(x.v)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CutieTabel>
              </section>
            </div>
          </>
        )}
      </div>
    </Fereastra>
  )
}

// Obiecte în folosință: pe angajat, ce are
function Obiecte({ idx, randuri, onClose, onDeschide }) {
  const [angajati, setAngajati] = useState(null)
  const [cautare, setCautare] = useState('')
  useEffect(() => { incarcaAngajati(supabase).then(setAngajati) }, [])

  const peLoc = useMemo(() => {
    const m = new Map()
    for (const { articol, rez } of randuri) {
      if (articol.categorie !== 'obiecte') continue
      for (const x of rez.locuri) {
        if (x.loc?.tip !== 'persoana' && x.loc?.tip !== 'spatiu') continue
        if (!m.has(x.loc.id)) m.set(x.loc.id, { loc: x.loc, obiecte: [] })
        m.get(x.loc.id).obiecte.push({ articol, cantitate: x.cantitate })
      }
    }
    return [...m.values()]
  }, [randuri])

  if (!angajati) return <Fereastra titlu="Obiecte în folosință" onClose={onClose}><div className="p-5"><SeIncarca /></div></Fereastra>

  const nume = (loc) => (loc.tip === 'persoana' ? numeAngajat(angajati, loc.angajat_id) : loc.nume)
  const lista = peLoc
    .map((x) => ({ ...x, nume: nume(x.loc) }))
    .filter((x) => !cautare || norm(`${x.nume} ${x.obiecte.map((o) => `${o.articol.denumire} ${o.articol.cod_inventar || ''}`).join(' ')}`).includes(norm(cautare)))
    .sort((a, b) => Number(a.loc.tip === 'spatiu') - Number(b.loc.tip === 'spatiu') || a.nume.localeCompare(b.nume, 'ro'))
  const total = peLoc.reduce((s, x) => s + x.obiecte.reduce((t, o) => t + o.cantitate, 0), 0)
  const persoane = peLoc.filter((x) => x.loc.tip === 'persoana').length
  const peGrupa = new Map()
  for (const x of peLoc) for (const o of x.obiecte) {
    const g = numeGrupa(idx, o.articol.grupa_id)
    if (g) peGrupa.set(g, (peGrupa.get(g) || 0) + o.cantitate)
  }
  const initiale = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

  return (
    <Fereastra titlu="Obiecte în folosință" subtitlu={`${nr(total)} obiecte la ${persoane} angajați${peLoc.length > persoane ? ` și ${peLoc.length - persoane} spații` : ''}`} onClose={onClose} latime="max-w-[860px]"
      subsol={<><Btn onClick={() => onDeschide('dotari')}>Deschide Dotări angajați ›</Btn><Btn variant="primary" onClick={onClose}>Închide</Btn></>}>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${INPUT} sm:!w-64`} placeholder="Caută angajat sau obiect…" value={cautare} onChange={(e) => setCautare(e.target.value)} aria-label="Caută" />
          <div className="flex-1" />
          {[...peGrupa.entries()].sort((a, b) => b[1] - a[1]).map(([g, n]) => <Pill key={g} culoare="mov">{g} {nr(n)}</Pill>)}
        </div>
        {lista.length === 0 ? <Gol>{peLoc.length ? 'Nimic nu se potrivește căutării.' : 'Niciun obiect dat în folosință încă.'}</Gol> : (
          <CutieTabel>
            <table className={TABEL}>
              <thead><tr>
                <th scope="col" className={TH}>Cine</th>
                <th scope="col" className={TH}>Ce are în folosință</th>
                <th scope="col" className={`${TH} text-right`}>Obiecte</th>
              </tr></thead>
              <tbody>
                {lista.map((x) => (
                  <tr key={x.loc.id}>
                    <td className={`${TD} whitespace-nowrap`}>
                      <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F0F0F2] text-[11px] text-[#44464B]">{x.loc.tip === 'spatiu' ? '▢' : initiale(x.nume)}</span>
                      {x.nume}
                    </td>
                    <td className={TD}>
                      <div className="flex flex-wrap gap-1">
                        {x.obiecte.map((o) => <Pill key={o.articol.id} culoare="mov">{o.articol.denumire}{o.articol.cod_inventar ? ` · ${o.articol.cod_inventar}` : ''}{o.cantitate !== 1 ? ` × ${nr(o.cantitate)}` : ''}</Pill>)}
                      </div>
                    </td>
                    <td className={`${TD} text-right font-medium`}>{nr(x.obiecte.reduce((t, o) => t + o.cantitate, 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CutieTabel>
        )}
        <p className="text-xs text-[#6B6E75]">Fiecare obiect a ajuns la angajat printr-un proces-verbal de predare-primire. Primirea și lichidarea se urmăresc în Dotări angajați.</p>
      </div>
    </Fereastra>
  )
}

// Documentele lunii
function DocumenteLuna({ idx, docs, onClose, onDeschide }) {
  const [eroare, setEroare] = useState('')
  const luna = aziIso().slice(0, 7)
  const lista = docs.filter((d) => d.data?.slice(0, 7) === luna).sort((a, b) => b.data.localeCompare(a.data) || (b.cod || '').localeCompare(a.cod || ''))
  const numeLoc = (id) => idx.loc.get(id)?.nume

  return (
    <Fereastra titlu="Documente luna aceasta" subtitlu={`${lista.length} documente · un clic pe cod descarcă documentul Word`} onClose={onClose} latime="max-w-[860px]"
      subsol={<><Btn onClick={() => onDeschide('documente')}>Toate documentele ›</Btn><Btn variant="primary" onClick={onClose}>Închide</Btn></>}>
      <div className="space-y-3 p-4 sm:p-5">
        <Eroare>{eroare}</Eroare>
        {lista.length === 0 ? <Gol>Niciun document luna aceasta.</Gol> : (
          <CutieTabel>
            <table className={TABEL}>
              <thead><tr>
                <th scope="col" className={TH}>Data</th>
                <th scope="col" className={TH}>Document</th>
                <th scope="col" className={TH}>Fel</th>
                <th scope="col" className={TH}>De unde → unde</th>
                <th scope="col" className={`${TH} text-right`}>Produse</th>
              </tr></thead>
              <tbody>
                {lista.map((d) => (
                  <tr key={d.id}>
                    <td className={`${TD} whitespace-nowrap`}>{data(d.data)}</td>
                    <td className={`${TD} whitespace-nowrap font-medium`}>
                      <button type="button" className="hover:underline" onClick={() => descarcaDocument(supabase, d.id).catch((e) => setEroare(e.message))}>{d.cod}</button>
                    </td>
                    <td className={TD}>{TIPURI_DOCUMENT[d.tip]}{d.subtip ? ` · ${SUBTIPURI[d.subtip] || d.subtip}` : ''}</td>
                    <td className={`${TD} text-[#44464B]`}>{[numeLoc(d.din_loc_id), numeLoc(d.in_loc_id)].filter(Boolean).join(' → ') || '—'}</td>
                    <td className={`${TD} text-right`}>{(d.adm_linii || []).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CutieTabel>
        )}
      </div>
    </Fereastra>
  )
}
