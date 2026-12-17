import { useEffect, useMemo, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import DataInput from '@shared/DataInput'
import { aziIso } from '@shared/dataLocala'
import { supabase } from '../../supabaseClient'
import { stocLa, toate } from '../../lib/gestiune'
import { incarcaAngajati } from '../../lib/angajati'
import { lei2, mesajEroare, norm, nr } from '../../lib/format'
import { descarcaDocument } from '../../lib/documenteWord'
import { Btn, Camp, Eroare, INPUT } from '../ui'

const TIPURI_FORMULAR = [
  ['intrare', 'Intrare'],
  ['iesire', 'Ieșire (consum, protocol, casare)'],
  ['transfer', 'Către magazin / mutare'],
  ['folosinta', 'Dat în folosință'],
  ['retur', 'Retur'],
  ['inventar', 'Inventar (numărare)'],
  ['vanzare', 'Vânzare site'],
]
const NUME_BUTON = {
  intrare: 'Salvează și generează NIR-ul', iesire: 'Salvează și generează documentul', transfer: 'Salvează și generează bonul de transfer',
  folosinta: 'Salvează și generează procesul-verbal', retur: 'Salvează și generează bonul de restituire', inventar: 'Salvează inventarul', vanzare: 'Salvează vânzarea',
}
const AJUTOR = {
  intrare: 'Produse noi în gestiune: de la furnizor, donație sau producție proprie.',
  iesire: 'Produse care ies definitiv: consum, protocol (cadouri), casare sau pierdere. Motivul e obligatoriu.',
  transfer: 'Un singur document pentru toate produsele care pleacă la un magazin sau se mută în alt loc.',
  folosinta: 'Obiecte date unui angajat sau unui spațiu (ex. sala de repetiții). Rămân în gestiune, „în folosință”.',
  retur: 'Produse care se întorc în depozit: de la un magazin, de la un angajat sau dintr-un spațiu.',
  inventar: 'Scrii ce ai numărat; Hub-ul calculează diferențele față de stoc și face corecțiile.',
  vanzare: 'O comandă de pe site (sau totalul pe o perioadă). Scade direct din Magazie.',
}

// Formularul unui document cu mai multe produse. `preset`: { tip, din_loc_id, in_loc_id, angajat_id, blocat }
export default function DocumentForm({ idx, preset = {}, titlu, onClose, onSalvat }) {
  const [tip, setTip] = useState(preset.tip || 'transfer')
  const [subtip, setSubtip] = useState(preset.tip === 'iesire' ? 'consum' : 'achizitie')
  const [dataDoc, setDataDoc] = useState(aziIso())
  const [din, setDin] = useState(preset.din_loc_id || idx.principal?.id || '')
  const [spre, setSpre] = useState(preset.in_loc_id || '')
  const [cui, setCui] = useState(preset.tip === 'folosinta' && preset.angajat_id ? `ang:${preset.angajat_id}` : '')
  const [campuri, setCampuri] = useState({ furnizor: '', factura: '', motiv: '', referinta: '', incasat: '' })
  const [linii, setLinii] = useState([]) // [{articolId, cant: {variantaId: '3'}, pret: {variantaId: '60'}}]
  const [cautare, setCautare] = useState('')
  const [puncte, setPuncte] = useState([])
  const [angajati, setAngajati] = useState([])
  const [salvare, setSalvare] = useState(false)
  const [eroare, setEroare] = useState('')
  const [rezultat, setRezultat] = useState(null)

  useEffect(() => {
    supabase.from('adm_puncte').select('id, nume, tip, stare, loc_id').then(({ data }) => setPuncte(data || []))
    incarcaAngajati(supabase).then((a) => setAngajati(a.filter((x) => x.activ !== false)))
  }, [])

  const locuri = idx.locuri.filter((l) => l.activ || l.id === din || l.id === spre)
  const deschise = new Set(puncte.filter((p) => p.tip === 'magazin' && p.stare === 'deschis').map((p) => p.loc_id))
  const peTip = (...tipuri) => locuri.filter((l) => tipuri.includes(l.tip) && (l.tip !== 'magazin' || deschise.has(l.id) || l.id === din || l.id === spre))
  const optiuniDin = {
    iesire: peTip('depozit', 'nelocalizat', 'magazin', 'spatiu'),
    transfer: peTip('depozit', 'nelocalizat', 'spatiu', 'magazin'),
    folosinta: peTip('depozit', 'nelocalizat'),
    retur: peTip('magazin', 'persoana', 'spatiu'),
    inventar: peTip('depozit', 'nelocalizat', 'spatiu', 'magazin'),
    vanzare: peTip('depozit'),
  }[tip] || []
  const optiuniSpre = { intrare: peTip('depozit', 'nelocalizat', 'spatiu'), transfer: peTip('depozit', 'magazin', 'spatiu'), retur: peTip('depozit') }[tip] || []
  const spatii = peTip('spatiu')

  // La schimbarea tipului, locurile implicite
  function alegeTip(t) {
    setTip(t)
    setEroare('')
    setSubtip(t === 'iesire' ? 'consum' : 'achizitie')
    if (t === 'retur') { setDin(''); setSpre(idx.principal?.id || '') }
    else if (t === 'intrare') { setSpre(idx.principal?.id || '') }
    else { setDin(idx.principal?.id || ''); if (t === 'transfer') setSpre('') }
  }

  const locStoc = tip === 'intrare' ? null : din // de unde se verifică stocul
  const disponibil = (variantaId) => (locStoc ? stocLa(idx, variantaId, locStoc) : null)
  const categoriePermisa = (a) => (tip === 'vanzare' ? a.categorie === 'merch' : true)

  const sugestii = useMemo(() => {
    const q = norm(cautare)
    if (q.length < 2) return []
    return idx.articole
      .filter((a) => a.activ && categoriePermisa(a) && !linii.some((l) => l.articolId === a.id))
      .filter((a) => norm(`${a.denumire} ${a.cod_inventar || ''}`).includes(q))
      .slice(0, 8)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cautare, idx, linii, tip])

  function adaugaArticol(a, cant = {}) {
    const pret = {}
    for (const v of idx.varPeArticol.get(a.id) || []) pret[v.id] = a.pret ?? ''
    setLinii((ls) => (ls.some((l) => l.articolId === a.id) ? ls : [...ls, { articolId: a.id, cant, pret }]))
    setCautare('')
  }

  // Tot ce e la locul ales (pentru retur și inventar)
  function adaugaTotDeLaLoc() {
    if (!locStoc) return
    const peArticol = new Map()
    for (const s of idx.stoc) {
      if (s.loc_id !== locStoc || Number(s.cantitate) <= 0) continue
      if (!peArticol.has(s.articol_id)) peArticol.set(s.articol_id, {})
      peArticol.get(s.articol_id)[s.varianta_id] = String(Number(s.cantitate))
    }
    setLinii((ls) => {
      const rez = [...ls]
      for (const [articolId, cant] of peArticol) {
        if (rez.some((l) => l.articolId === articolId)) continue
        const a = idx.art.get(articolId)
        const pret = Object.fromEntries((idx.varPeArticol.get(articolId) || []).map((v) => [v.id, a?.pret ?? '']))
        rez.push({ articolId, cant, pret })
      }
      return rez
    })
  }

  // Lista ultimului magazin (alt magazin decât cel ales), ca punct de pornire
  const ultimulMagazin = useMemo(() => {
    if (tip !== 'transfer') return null
    return puncte.filter((p) => p.tip === 'magazin' && p.loc_id !== spre).at(-1) || null
  }, [puncte, spre, tip])

  async function copiazaLista() {
    if (!ultimulMagazin) return
    const docs = await toate(() => supabase.from('adm_documente').select('id, adm_linii(varianta_id, articol_id, cantitate, in_loc_id)').eq('tip', 'transfer').eq('anulat', false).eq('in_loc_id', ultimulMagazin.loc_id))
    const peArticol = new Map()
    for (const d of docs) for (const l of d.adm_linii || []) {
      if (!peArticol.has(l.articol_id)) peArticol.set(l.articol_id, {})
      const c = peArticol.get(l.articol_id)
      c[l.varianta_id] = String(Number(c[l.varianta_id] || 0) + Number(l.cantitate))
    }
    if (!peArticol.size) return setEroare(`La „${ultimulMagazin.nume}” nu a plecat nimic.`)
    setLinii((ls) => {
      const rez = [...ls]
      for (const [articolId, cant] of peArticol) {
        const a = idx.art.get(articolId)
        if (!a?.activ || rez.some((l) => l.articolId === articolId)) continue
        rez.push({ articolId, cant, pret: {} })
      }
      return rez
    })
  }

  const totaluri = useMemo(() => {
    let buc = 0, valoare = 0
    for (const l of linii) {
      const a = idx.art.get(l.articolId)
      for (const [vid, q] of Object.entries(l.cant)) {
        const n = Number(q) || 0
        if (tip === 'inventar') continue
        buc += n
        const p = tip === 'intrare' || tip === 'vanzare' ? Number(l.pret[vid] ?? a?.pret ?? 0) : Number(a?.pret || 0)
        valoare += n * (p || 0)
      }
    }
    return { buc, valoare, produse: linii.length }
  }, [linii, idx, tip])

  async function salveaza() {
    setEroare('')
    const randuri = []
    for (const l of linii) {
      for (const v of idx.varPeArticol.get(l.articolId) || []) {
        const q = l.cant[v.id]
        if (q === undefined || q === '') continue
        if (tip === 'inventar') randuri.push({ varianta_id: v.id, numarat: Number(q) })
        else if (Number(q) > 0) randuri.push({ varianta_id: v.id, cantitate: Number(q), pret: l.pret[v.id] === '' ? null : l.pret[v.id] })
      }
    }
    if (!randuri.length) return setEroare(tip === 'inventar' ? 'Scrie cantitățile numărate.' : 'Adaugă cel puțin un produs cu o cantitate.')
    const p = {
      tip, data: dataDoc, linii: randuri,
      subtip: tip === 'intrare' || tip === 'iesire' ? subtip : null,
      din_loc_id: ['intrare'].includes(tip) ? null : din || null,
      in_loc_id: tip === 'inventar' ? din : ['intrare', 'transfer', 'retur'].includes(tip) ? spre || null : tip === 'folosinta' && !cui.startsWith('ang:') ? cui.replace('loc:', '') || null : null,
      angajat_id: tip === 'folosinta' && cui.startsWith('ang:') ? cui.slice(4) : tip === 'transfer' ? preset.angajat_id || null : null,
      ...campuri,
    }
    setSalvare(true)
    const { data, error } = await supabase.rpc('adm_salveaza_document', { p })
    setSalvare(false)
    if (error) return setEroare(mesajEroare(error))
    setRezultat(data)
    onSalvat?.(data)
  }

  const set = (k) => (e) => setCampuri((c) => ({ ...c, [k]: e.target.value }))

  if (rezultat) {
    return (
      <Fereastra titlu="Document salvat" onClose={onClose} subsol={<>
        <Btn onClick={() => descarcaDocument(supabase, rezultat.id).catch((e) => setEroare(e.message))}>Descarcă documentul Word</Btn>
        <Btn variant="primary" onClick={onClose}>Gata</Btn>
      </>}>
        <div className="space-y-3 p-4 text-[13px] sm:p-5">
          <p>Documentul <strong className="font-medium">{rezultat.cod}</strong> a fost salvat, iar stocul s-a actualizat.</p>
          <p className="text-[#6B6E75]">Îl găsești oricând în Gestiune › Documente, de unde îl poți descărca, îi poți atașa scanul semnat sau îl poți anula.</p>
          <Eroare>{eroare}</Eroare>
        </div>
      </Fereastra>
    )
  }

  return (
    <Fereastra
      titlu={titlu || 'Document nou'}
      subtitlu={AJUTOR[tip]}
      onClose={onClose}
      latime="max-w-[1000px]"
      subsol={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-[13px]">
            <span className="font-medium">{totaluri.produse} produse{tip !== 'inventar' && ` · ${nr(totaluri.buc)} bucăți`}</span>
            {tip !== 'inventar' && totaluri.valoare > 0 && <span className="text-[#6B6E75]"> · valoare {lei2(totaluri.valoare)}</span>}
          </span>
          <div className="flex gap-2">
            <Btn onClick={onClose}>Anulează</Btn>
            <Btn variant="primary" onClick={salveaza} disabled={salvare}>{salvare ? 'Se salvează…' : NUME_BUTON[tip]}</Btn>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-4 sm:p-5">
        {!preset.blocat && (
          <div role="radiogroup" aria-label="Ce fel de document" className="flex flex-wrap gap-1.5">
            {TIPURI_FORMULAR.map(([t, n]) => (
              <button key={t} type="button" role="radio" aria-checked={tip === t} onClick={() => alegeTip(t)}
                className={`min-h-[36px] rounded-[7px] border px-3 text-[13px] ${tip === t ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5]'}`}>{n}</button>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {tip === 'intrare' && (
            <Camp eticheta="Felul intrării">
              <Alegere className={INPUT} value={subtip} onChange={(e) => setSubtip(e.target.value)}>
                <option value="achizitie">Achiziție</option><option value="donatie">Donație</option><option value="productie">Producție proprie</option><option value="gasit">Plus găsit</option>
              </Alegere>
            </Camp>
          )}
          {tip === 'iesire' && (
            <Camp eticheta="Felul ieșirii">
              <Alegere className={INPUT} value={subtip} onChange={(e) => setSubtip(e.target.value)}>
                <option value="consum">Consum</option><option value="protocol">Protocol / cadou</option><option value="casare">Casare</option><option value="pierdere">Pierdere / lipsă</option>
              </Alegere>
            </Camp>
          )}
          {tip !== 'intrare' && (
            <Camp eticheta={tip === 'inventar' ? 'Locul numărat' : tip === 'retur' ? 'De unde se întorc' : 'De unde pleacă'}>
              <Alegere className={INPUT} value={din} onChange={(e) => setDin(e.target.value)} disabled={preset.blocat && !!preset.din_loc_id}>
                <option value="">Alege…</option>
                {optiuniDin.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
              </Alegere>
            </Camp>
          )}
          {['intrare', 'transfer', 'retur'].includes(tip) && (
            <Camp eticheta={tip === 'transfer' ? 'Unde ajung' : 'Unde intră'}>
              <Alegere className={INPUT} value={spre} onChange={(e) => setSpre(e.target.value)} disabled={preset.blocat && !!preset.in_loc_id}>
                <option value="">Alege…</option>
                {optiuniSpre.filter((l) => l.id !== din).map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
              </Alegere>
            </Camp>
          )}
          {tip === 'folosinta' && (
            <Camp eticheta="Cui se dă în folosință">
              <Alegere className={INPUT} value={cui} onChange={(e) => setCui(e.target.value)} disabled={preset.blocat && !!preset.angajat_id}>
                <option value="">Alege angajatul sau spațiul…</option>
                <optgroup label="Angajați">{angajati.map((a) => <option key={a.id} value={`ang:${a.id}`}>{a.nume_complet}</option>)}</optgroup>
                {spatii.length > 0 && <optgroup label="Spații">{spatii.map((l) => <option key={l.id} value={`loc:${l.id}`}>{l.nume}</option>)}</optgroup>}
              </Alegere>
            </Camp>
          )}
          <Camp eticheta="Data"><DataInput className={INPUT} value={dataDoc} onChange={(e) => setDataDoc(e.target.value || aziIso())} /></Camp>
        </div>

        {tip === 'intrare' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Camp eticheta="Furnizor"><input className={INPUT} value={campuri.furnizor} onChange={set('furnizor')} maxLength={160} /></Camp>
            <Camp eticheta="Factură / aviz (nr. și dată)"><input className={INPUT} value={campuri.factura} onChange={set('factura')} maxLength={120} /></Camp>
          </div>
        )}
        {tip === 'vanzare' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Camp eticheta="Comanda (număr sau perioadă)"><input className={INPUT} value={campuri.referinta} onChange={set('referinta')} placeholder="ex. Comanda 1042 sau Vânzări 1–15 dec" maxLength={120} /></Camp>
            <Camp eticheta="Încasat (lei)"><input className={INPUT} type="number" min="0" step="0.01" value={campuri.incasat} onChange={set('incasat')} /></Camp>
          </div>
        )}
        {tip !== 'vanzare' && (
          <Camp eticheta={tip === 'iesire' ? 'Motiv (obligatoriu)' : 'Motiv / observații (opțional)'}>
            <input className={INPUT} value={campuri.motiv} onChange={set('motiv')} maxLength={300} placeholder={tip === 'iesire' ? 'ex. Cadou parteneri, turneu Sibiu' : ''} />
          </Camp>
        )}

        {tip === 'transfer' && ultimulMagazin && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E8DCC8] bg-[#FBF7F0] px-3.5 py-2.5 text-[13px]">
            <span>Pornești de la lista unui magazin anterior și ajustezi cantitățile.</span>
            <Btn variant="small" onClick={copiazaLista}>Copiază lista de la {ultimulMagazin.nume}</Btn>
          </div>
        )}
        {['retur', 'inventar'].includes(tip) && locStoc && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E5E6E8] bg-[#FAFAFB] px-3.5 py-2.5 text-[13px]">
            <span>{tip === 'retur' ? 'Se întoarce tot ce e acolo? Adaugi totul și corectezi.' : 'Pui pe listă tot ce ar trebui să fie la acest loc.'}</span>
            <Btn variant="small" onClick={adaugaTotDeLaLoc}>Adaugă tot ce e la {idx.loc.get(locStoc)?.nume}</Btn>
          </div>
        )}

        <div className="rounded-[10px] border border-[#E5E6E8]">
          {linii.map((l) => (
            <RandProdus key={l.articolId} idx={idx} linie={l} tip={tip} disponibil={disponibil}
              onSchimba={(nou) => setLinii((ls) => ls.map((x) => (x.articolId === l.articolId ? nou : x)))}
              onScoate={() => setLinii((ls) => ls.filter((x) => x.articolId !== l.articolId))} />
          ))}
          <div className="relative p-2.5">
            <input
              className={`${INPUT} border-dashed`}
              placeholder="+ Adaugă produs: scrie numele sau codul…"
              value={cautare}
              onChange={(e) => setCautare(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && sugestii[0]) { e.preventDefault(); adaugaArticol(sugestii[0]) } }}
              aria-label="Adaugă produs"
            />
            {sugestii.length > 0 && (
              <ul className="absolute left-2.5 right-2.5 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-[8px] border border-[#DFE0E3] bg-white py-1 shadow-lg">
                {sugestii.map((a) => (
                  <li key={a.id}>
                    <button type="button" className="flex w-full justify-between gap-3 px-3 py-2 text-left text-[13px] hover:bg-[#F4F4F5]" onClick={() => adaugaArticol(a)}>
                      <span>{a.denumire}{a.cod_inventar ? ` · ${a.cod_inventar}` : ''}</span>
                      {locStoc && <span className="text-xs text-[#6B6E75]">disponibil {nr((idx.varPeArticol.get(a.id) || []).reduce((s, v) => s + stocLa(idx, v.id, locStoc), 0))}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <Eroare>{eroare}</Eroare>
      </div>
    </Fereastra>
  )
}

function RandProdus({ idx, linie, tip, disponibil, onSchimba, onScoate }) {
  const a = idx.art.get(linie.articolId)
  const variante = (idx.varPeArticol.get(a.id) || []).filter((v) => v.activ || linie.cant[v.id])
  const cuPret = tip === 'intrare' || tip === 'vanzare'
  const total = Object.values(linie.cant).reduce((s, q) => s + (Number(q) || 0), 0)
  const setCant = (vid, q) => onSchimba({ ...linie, cant: { ...linie.cant, [vid]: q } })
  const setPret = (vid, p) => onSchimba({ ...linie, pret: { ...linie.pret, [vid]: p } })
  const dispText = variante.map((v) => {
    const d = disponibil(v.id)
    return d === null ? null : `${v.nume ? `${v.nume} ` : ''}${nr(d)}`
  }).filter(Boolean).join(' · ')

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-[#EEEFF1] px-3.5 py-3">
      <div className="min-w-[180px] flex-1">
        <div className="text-[14px] font-medium">{a.denumire}</div>
        <div className="text-xs text-[#6B6E75]">
          {dispText ? `${tip === 'inventar' ? 'În stoc acum' : 'Disponibil'}: ${dispText}` : a.um}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {variante.map((v) => {
          const d = disponibil(v.id)
          const peste = tip !== 'inventar' && d !== null && Number(linie.cant[v.id] || 0) > d
          return (
            <label key={v.id} className="flex flex-col items-center gap-1 text-[11.5px] text-[#6B6E75]">
              {variante.length > 1 ? v.nume : tip === 'inventar' ? 'Numărat' : 'Cantitate'}
              <input
                type="number" min="0" step="any" inputMode="decimal"
                className={`h-9 w-16 rounded-[6px] border px-2 text-right text-[13px] text-[#26282D] ${peste ? 'border-[#C4352B] bg-[#FEF6F5]' : 'border-[#DFE0E3]'}`}
                value={linie.cant[v.id] ?? ''}
                onChange={(e) => setCant(v.id, e.target.value)}
                aria-label={`${a.denumire} ${v.nume} cantitate`}
              />
              {cuPret && (
                <input type="number" min="0" step="0.01" className="h-8 w-16 rounded-[6px] border border-[#DFE0E3] px-2 text-right text-xs text-[#26282D]"
                  value={linie.pret[v.id] ?? ''} onChange={(e) => setPret(v.id, e.target.value)} aria-label={`${a.denumire} ${v.nume} preț`} placeholder="preț" />
              )}
            </label>
          )
        })}
      </div>
      {tip !== 'inventar' && <div className="w-16 text-right text-[13px] font-medium">{nr(total)} {a.um.toLowerCase()}.</div>}
      <button type="button" aria-label={`Scoate ${a.denumire}`} onClick={onScoate} className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#6B6E75] hover:bg-[#F4F4F5]">×</button>
    </div>
  )
}
