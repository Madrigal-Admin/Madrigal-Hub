import { useEffect, useState } from 'react'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { stocLa } from '../../lib/gestiune'
import { descarcaDocument } from '../../lib/documenteWord'
import { mesajEroare, nr } from '../../lib/format'
import { Btn, Camp, CutieTabel, Eroare, INPUT, TABEL, TD, TH } from '../ui'

// Acțiunile din fișa produsului. Toate lucrează prin documente (stocul nu se scrie de mână):
//   Mută stocul           → bon de transfer (BT)
//   Corectează cantitatea → listă de inventariere (LI), cu motiv
//   Elimină               → șterge complet (doar fără mișcări în afară de inventarul inițial) sau arhivează (cu stoc 0)

const numeVar = (v) => v.nume || 'stocul'

// Locurile unde produsul are stoc acum: [{loc, cantitate}]
function locuriCuStoc(idx, variante) {
  const m = new Map()
  for (const v of variante) for (const s of idx.stocPeVarianta.get(v.id) || []) {
    if (s.cantitate > 0) m.set(s.loc_id, (m.get(s.loc_id) || 0) + s.cantitate)
  }
  return [...m.entries()].map(([id, cantitate]) => ({ loc: idx.loc.get(id), cantitate })).filter((x) => x.loc)
}

function Gata({ rezultat, onInchide }) {
  const [eroare, setEroare] = useState('')
  return (
    <div className="space-y-3 rounded-[10px] border border-[#CBE8D7] bg-[#F1FAF5] p-4 text-[13px]">
      <p className="font-medium text-[#217A4B]">Gata. {rezultat.length === 1 ? `S-a creat ${rezultat[0].cod}.` : `S-au creat ${rezultat.map((r) => r.cod).join(', ')}.`}</p>
      <div className="flex flex-wrap gap-2">
        {rezultat.map((r) => <Btn key={r.id} variant="small" onClick={() => descarcaDocument(supabase, r.id).catch((e) => setEroare(e.message))}>Descarcă {r.cod}</Btn>)}
        <Btn variant="small" onClick={onInchide}>Înapoi la fișă</Btn>
      </div>
      <Eroare>{eroare}</Eroare>
    </div>
  )
}

// ——— Mută stocul ———
export function MutaStoc({ idx, articol, variante, dinInitial, onAnuleaza, onGata }) {
  const surse = locuriCuStoc(idx, variante)
  const [din, setDin] = useState(dinInitial || surse.find((x) => x.loc.tip === 'nelocalizat')?.loc.id || surse[0]?.loc.id || '')
  const destinatii = idx.locuri.filter((l) => l.activ && l.id !== din && ['depozit', 'spatiu', 'magazin'].includes(l.tip))
  const [spre, setSpre] = useState(idx.principal && idx.principal.id !== din ? idx.principal.id : '')
  const disponibil = (v) => stocLa(idx, v.id, din)
  const [cant, setCant] = useState(() => Object.fromEntries(variante.map((v) => [v.id, String(stocLa(idx, v.id, din) || '')])))
  const [motiv, setMotiv] = useState('')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const [rezultat, setRezultat] = useState(null)

  function schimbaDin(id) {
    setDin(id)
    setCant(Object.fromEntries(variante.map((v) => [v.id, String(stocLa(idx, v.id, id) || '')])))
    if (spre === id) setSpre('')
  }

  const cuStoc = variante.filter((v) => disponibil(v) > 0)
  const totalAles = cuStoc.reduce((s, v) => s + (Number(cant[v.id]) || 0), 0)

  async function salveaza() {
    setEroare('')
    if (!din) return setEroare('Alege de unde muți.')
    if (!spre) return setEroare('Alege unde muți.')
    const linii = cuStoc.map((v) => ({ varianta_id: v.id, cantitate: Number(cant[v.id]) || 0 })).filter((l) => l.cantitate > 0)
    if (!linii.length) return setEroare('Scrie cât muți.')
    const peste = cuStoc.find((v) => (Number(cant[v.id]) || 0) > disponibil(v))
    if (peste) return setEroare(`La ${numeVar(peste)} sunt doar ${nr(disponibil(peste))} la locul de plecare.`)
    setLucru(true)
    const { data, error } = await supabase.rpc('adm_salveaza_document', { p: { tip: 'transfer', din_loc_id: din, in_loc_id: spre, motiv: motiv.trim() || null, linii } })
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    setRezultat([data])
    onGata()
  }

  if (rezultat) return <Gata rezultat={rezultat} onInchide={onAnuleaza} />
  if (!surse.length) return <div className="space-y-3"><p className="text-[13px] text-[#6B6E75]">Produsul nu are stoc nicăieri, deci nu e nimic de mutat.</p><Btn onClick={onAnuleaza}>Înapoi</Btn></div>

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[15px] font-medium">Mută stocul</h3>
        <p className="text-xs text-[#6B6E75]">De exemplu din „De localizat” în Magazie, după ce l-ai găsit. Pentru un angajat folosește Document nou › Dat în folosință.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <Camp eticheta="Din">
          <Alegere className={INPUT} value={din} onChange={(e) => schimbaDin(e.target.value)}>
            {surse.map((x) => <option key={x.loc.id} value={x.loc.id}>{x.loc.nume} · {nr(x.cantitate)} {articol.um?.toLowerCase()}</option>)}
          </Alegere>
        </Camp>
        <span aria-hidden="true" className="hidden pb-2.5 text-[#8A8D93] sm:block">→</span>
        <Camp eticheta="În">
          <Alegere className={INPUT} value={spre} onChange={(e) => setSpre(e.target.value)}>
            <option value="">Alege locul…</option>
            {destinatii.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
          </Alegere>
        </Camp>
      </div>
      <CutieTabel>
        <table className={TABEL}>
          <thead><tr>
            {variante.length > 1 && <th scope="col" className={TH}>Variantă</th>}
            <th scope="col" className={`${TH} text-right`}>Sunt acolo</th>
            <th scope="col" className={`${TH} w-40 text-right`}>Muți</th>
          </tr></thead>
          <tbody>
            {cuStoc.map((v) => (
              <tr key={v.id}>
                {variante.length > 1 && <td className={TD}>{numeVar(v)}</td>}
                <td className={`${TD} text-right`}>{nr(disponibil(v))}</td>
                <td className={`${TD} text-right`}>
                  <input className={`${INPUT} !w-28 text-right`} type="number" min="0" step="any" aria-label={`Cât muți din ${numeVar(v)}`} value={cant[v.id] ?? ''} onChange={(e) => setCant((c) => ({ ...c, [v.id]: e.target.value }))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CutieTabel>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <Btn variant="link" onClick={() => setCant(Object.fromEntries(variante.map((v) => [v.id, String(disponibil(v) || '')])))}>Toată cantitatea</Btn>
        <span className="text-[#6B6E75]">Muți {nr(totalAles)} {articol.um?.toLowerCase()}.</span>
      </div>
      <Camp eticheta="Motiv (opțional)"><input className={INPUT} value={motiv} onChange={(e) => setMotiv(e.target.value)} maxLength={300} placeholder="ex. Găsit la inventarul din depozit" /></Camp>
      <p className="rounded-[8px] bg-[#F4F4F5] px-3 py-2 text-xs text-[#44464B]">Se creează un bon de transfer (BT), cu numărul următor. Îl poți descărca imediat.</p>
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        <Btn variant="primary" disabled={lucru} onClick={salveaza}>{lucru ? 'Se salvează…' : 'Mută și creează bonul'}</Btn>
      </div>
    </div>
  )
}

// ——— Corectează cantitatea ———
const MOTIVE = ['Numărat greșit la preluare', 'Numărat greșit', 'Pierdut', 'Deteriorat', 'Găsit în plus', 'Altul']

export function CorecteazaCantitatea({ idx, variante, onAnuleaza, onGata }) {
  const [locuri, setLocuri] = useState(() => {
    const cu = locuriCuStoc(idx, variante).map((x) => x.loc.id)
    return cu.length ? cu : idx.principal ? [idx.principal.id] : []
  })
  const [fapt, setFapt] = useState({}) // `${loc}|${varianta}` -> text
  const [motiv, setMotiv] = useState(MOTIVE[0])
  const [motivAltul, setMotivAltul] = useState('')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const [rezultat, setRezultat] = useState(null)
  const active = variante.filter((v) => v.activ || locuri.some((l) => stocLa(idx, v.id, l) !== 0))
  const deAdaugat = idx.locuri.filter((l) => l.activ && !locuri.includes(l.id) && ['depozit', 'spatiu', 'magazin', 'nelocalizat'].includes(l.tip))

  const rand = (locId, v) => {
    const sistem = stocLa(idx, v.id, locId)
    const t = fapt[`${locId}|${v.id}`]
    const real = t === undefined || t === '' ? null : Number(t)
    return { sistem, real, dif: real == null ? 0 : real - sistem }
  }
  const schimbari = locuri.flatMap((l) => active.map((v) => ({ l, v, ...rand(l, v) }))).filter((x) => x.real != null && x.dif !== 0)

  async function salveaza() {
    setEroare('')
    if (!schimbari.length) return setEroare('Scrie cât e de fapt, acolo unde diferă.')
    if (schimbari.some((x) => x.real < 0)) return setEroare('Cantitatea nu poate fi negativă.')
    const textMotiv = motiv === 'Altul' ? motivAltul.trim() : motiv
    if (!textMotiv) return setEroare('Scrie motivul corecției.')
    setLucru(true)
    const create = []
    for (const locId of [...new Set(schimbari.map((x) => x.l))]) {
      const linii = schimbari.filter((x) => x.l === locId).map((x) => ({ varianta_id: x.v.id, numarat: x.real }))
      const { data, error } = await supabase.rpc('adm_salveaza_document', { p: { tip: 'inventar', in_loc_id: locId, motiv: `Corecție: ${textMotiv}`, linii } })
      if (error) { setLucru(false); setEroare(mesajEroare(error)); if (create.length) { setRezultat(create); onGata() } return }
      create.push(data)
    }
    setLucru(false)
    setRezultat(create)
    onGata()
  }

  if (rezultat) return <Gata rezultat={rezultat} onInchide={onAnuleaza} />

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[15px] font-medium">Corectează cantitatea</h3>
        <p className="text-xs text-[#6B6E75]">Scrie cât e de fapt. Hub-ul face diferența față de ce e în sistem. Pentru casare (cu proces-verbal) folosește Document nou › Ieșire › casare.</p>
      </div>
      <CutieTabel>
        <table className={TABEL}>
          <thead><tr>
            <th scope="col" className={TH}>Unde</th>
            {active.length > 1 && <th scope="col" className={TH}>Variantă</th>}
            <th scope="col" className={`${TH} text-right`}>În sistem</th>
            <th scope="col" className={`${TH} w-36 text-right`}>Cât e de fapt</th>
            <th scope="col" className={`${TH} text-right`}>Diferență</th>
          </tr></thead>
          <tbody>
            {locuri.flatMap((locId) => active.map((v, i) => {
              const r = rand(locId, v)
              return (
                <tr key={locId + v.id}>
                  <td className={TD}>{i === 0 ? idx.loc.get(locId)?.nume : ''}</td>
                  {active.length > 1 && <td className={TD}>{numeVar(v)}</td>}
                  <td className={`${TD} text-right`}>{nr(r.sistem)}</td>
                  <td className={`${TD} text-right`}>
                    <input className={`${INPUT} !w-28 text-right`} type="number" min="0" step="any" placeholder={nr(r.sistem)}
                      aria-label={`Cât e de fapt: ${idx.loc.get(locId)?.nume}${active.length > 1 ? `, ${numeVar(v)}` : ''}`}
                      value={fapt[`${locId}|${v.id}`] ?? ''} onChange={(e) => setFapt((f) => ({ ...f, [`${locId}|${v.id}`]: e.target.value }))} />
                  </td>
                  <td className={`${TD} text-right font-medium ${r.dif < 0 ? 'text-[#C4352B]' : r.dif > 0 ? 'text-[#217A4B]' : 'text-[#8A8D93]'}`}>{r.dif > 0 ? '+' : r.dif < 0 ? '−' : ''}{r.dif ? nr(Math.abs(r.dif)) : '—'}</td>
                </tr>
              )
            }))}
          </tbody>
        </table>
      </CutieTabel>
      {deAdaugat.length > 0 && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#6B6E75]">L-ai găsit și în alt loc?</span>
          <div className="w-56">
            <Alegere className={INPUT} value="" onChange={(e) => e.target.value && setLocuri((l) => [...l, e.target.value])} aria-label="Adaugă un loc">
              <option value="">Adaugă un loc…</option>
              {deAdaugat.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
            </Alegere>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Camp eticheta="Motiv">
          <Alegere className={INPUT} value={motiv} onChange={(e) => setMotiv(e.target.value)}>
            {MOTIVE.map((m) => <option key={m} value={m}>{m}</option>)}
          </Alegere>
        </Camp>
        {motiv === 'Altul' && <Camp eticheta="Scrie motivul"><input className={INPUT} value={motivAltul} onChange={(e) => setMotivAltul(e.target.value)} maxLength={300} /></Camp>}
      </div>
      <p className="rounded-[8px] bg-[#F4F4F5] px-3 py-2 text-xs text-[#44464B]">Se creează o listă de inventariere (LI) pentru fiecare loc corectat, cu motivul ales. Rămâne în istoricul produsului.</p>
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        <Btn variant="primary" disabled={lucru || !schimbari.length} onClick={salveaza}>{lucru ? 'Se salvează…' : `Corectează${schimbari.length ? ` (${schimbari.length})` : ''}`}</Btn>
      </div>
    </div>
  )
}

// ——— Elimină ———
export function EliminaProdus({ articol, total, onAnuleaza, onCorecteaza, onGata }) {
  const [poateSterge, setPoateSterge] = useState(null)
  const [alegere, setAlegere] = useState('sterge')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    supabase.rpc('adm_articol_se_poate_sterge', { p_id: articol.id }).then(({ data, error }) => {
      if (error) { setEroare(mesajEroare(error)); setPoateSterge(false); return }
      setPoateSterge(!!data)
      if (!data) setAlegere('arhiveaza')
    })
  }, [articol.id])

  async function confirma() {
    setEroare('')
    setLucru(true)
    const { error } = alegere === 'sterge'
      ? await supabase.rpc('adm_sterge_articol', { p_id: articol.id })
      : await supabase.from('adm_articole').update({ activ: false, updated_at: new Date().toISOString() }).eq('id', articol.id)
    setLucru(false)
    if (error) return setEroare(mesajEroare(error))
    onGata()
  }

  if (poateSterge === null) return <p className="text-[13px] text-[#6B6E75]">Se verifică…</p>
  const arhivabil = total === 0 && articol.activ

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[15px] font-medium">Elimină produsul „{articol.denumire}”</h3>
        <p className="text-xs text-[#6B6E75]">{poateSterge ? 'Produsul apare doar în inventarul inițial, deci poate fi șters de tot.' : 'Produsul are mișcări (vânzări, transferuri, ieșiri) sau cereri: rămâne în documente și se poate doar arhiva.'}</p>
      </div>
      <div className="space-y-2">
        {poateSterge && (
          <Optiune alegere={alegere} setAlegere={setAlegere} valoare="sterge" titlu="Șterge complet"
            text={`Dispare din Gestiune și din inventarul inițial${total ? ` (cu tot cu cele ${nr(total)} ${articol.um?.toLowerCase()})` : ''}. Ștergerea rămâne în jurnalul de activitate.`} />
        )}
        <Optiune alegere={alegere} setAlegere={setAlegere} valoare="arhiveaza" titlu="Arhivează" dezactivat={!arhivabil}
          text={!articol.activ ? 'Produsul e deja arhivat.' : total === 0 ? 'Nu mai apare în formulare și liste; istoricul și documentele rămân. Îl găsești la filtrul „Arhivate”.' : `Se poate arhiva doar cu stoc 0. Acum are ${nr(total)} ${articol.um?.toLowerCase()}.`} />
      </div>
      {!poateSterge && total !== 0 && articol.activ && (
        <p className="text-[13px]">Adu întâi stocul la 0 cu <Btn variant="link" onClick={onCorecteaza}>Corectează cantitatea</Btn>, apoi arhivează.</p>
      )}
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        {alegere === 'sterge' && poateSterge
          ? <Btn variant="danger" disabled={lucru} onClick={confirma}>{lucru ? 'Se șterge…' : 'Șterge produsul'}</Btn>
          : <Btn variant="primary" disabled={lucru || !arhivabil} onClick={confirma}>{lucru ? 'Se arhivează…' : 'Arhivează'}</Btn>}
      </div>
    </div>
  )
}

function Optiune({ alegere, setAlegere, valoare, titlu, text, dezactivat }) {
  return (
    <label className={`flex gap-3 rounded-[10px] border p-3.5 text-[13px] ${dezactivat ? 'border-[#EEEFF1] text-[#A0A3AA]' : alegere === valoare ? 'border-[#26282D]' : 'border-[#E5E6E8]'}`}>
      <input type="radio" name="elimina" className="mt-1" disabled={dezactivat} checked={alegere === valoare} onChange={() => setAlegere(valoare)} />
      <span><span className="block font-medium">{titlu}</span><span className="block text-xs text-[#6B6E75]">{text}</span></span>
    </label>
  )
}
