import { useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { CATEGORII, mesajEroare } from '../../lib/format'
import { Btn, Camp, Eroare, INPUT } from '../ui'

// Formularul unui produs (nou sau existent). Variantele (mărimi, culori) se scriu ca etichete.
// `inFereastra = false`: se afișează în fereastra deja deschisă (Fișa produsului), fără a doua fereastră.
export function ArticolCampuri({ idx, articol, categorieInitiala = 'merch', onSalvat, onAnuleaza }) {
  const variante = articol ? (idx.varPeArticol.get(articol.id) || []) : []
  const [f, setF] = useState({
    categorie: articol?.categorie || categorieInitiala,
    grupa_id: articol?.grupa_id || '',
    denumire: articol?.denumire || '',
    cod_inventar: articol?.cod_inventar || '',
    um: articol?.um || 'BUC',
    pret: articol?.pret ?? '',
    pret_decizie: articol?.pret_decizie || '',
    stoc_minim: articol?.stoc_minim ?? '',
    note: articol?.note || '',
    activ: articol?.activ ?? true,
  })
  const [vari, setVari] = useState(variante.filter((v) => v.nume !== '').map((v) => ({ id: v.id, nume: v.nume, activ: v.activ })))
  const [variantaNoua, setVariantaNoua] = useState('')
  const [salvare, setSalvare] = useState(false)
  const [eroare, setEroare] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const grupe = idx.grupe.filter((g) => g.categorie === f.categorie)

  function adaugaVariante() {
    const nume = variantaNoua.split(',').map((x) => x.trim()).filter(Boolean)
    setVari((v) => [...v, ...nume.filter((n) => !v.some((x) => x.nume.toLowerCase() === n.toLowerCase())).map((n) => ({ nume: n, activ: true }))])
    setVariantaNoua('')
  }

  async function salveaza(e) {
    e.preventDefault()
    setEroare('')
    if (!f.denumire.trim()) return setEroare('Scrie denumirea produsului.')
    setSalvare(true)
    const payload = {
      categorie: f.categorie,
      grupa_id: f.grupa_id || null,
      denumire: f.denumire.trim(),
      cod_inventar: f.cod_inventar.trim() || null,
      um: f.um.trim() || 'BUC',
      pret: f.pret === '' ? null : Number(f.pret),
      pret_decizie: f.pret_decizie.trim() || null,
      stoc_minim: f.stoc_minim === '' ? null : Number(f.stoc_minim),
      note: f.note.trim() || null,
      activ: f.activ,
      updated_at: new Date().toISOString(),
    }
    const { data: art, error } = articol
      ? await supabase.from('adm_articole').update(payload).eq('id', articol.id).select().single()
      : await supabase.from('adm_articole').insert(payload).select().single()
    if (error) { setSalvare(false); return setEroare(mesajEroare(error)) }

    // Variante: un produs fără variante are o singură variantă „goală"
    const dorite = vari.length ? vari : [{ id: variante.find((v) => v.nume === '')?.id, nume: '', activ: true }]
    const pastrate = new Set(dorite.filter((v) => v.id).map((v) => v.id))
    for (const [i, v] of dorite.entries()) {
      const r = v.id
        ? await supabase.from('adm_variante').update({ nume: v.nume, activ: v.activ, ordine: i }).eq('id', v.id)
        : await supabase.from('adm_variante').insert({ articol_id: art.id, nume: v.nume, activ: v.activ, ordine: i })
      if (r.error) { setSalvare(false); return setEroare(mesajEroare(r.error)) }
    }
    // Variantele scoase: se șterg dacă nu au fost folosite; altfel devin inactive
    for (const v of variante.filter((x) => !pastrate.has(x.id))) {
      const { error: errDel } = await supabase.from('adm_variante').delete().eq('id', v.id)
      if (errDel) await supabase.from('adm_variante').update({ activ: false }).eq('id', v.id)
    }
    setSalvare(false)
    onSalvat(art)
  }

  return (
    <form onSubmit={salveaza} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Camp eticheta="Categorie">
          <Alegere className={INPUT} value={f.categorie} onChange={(e) => setF((x) => ({ ...x, categorie: e.target.value, grupa_id: '' }))}>
            {CATEGORII.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Alegere>
        </Camp>
        <Camp eticheta="Grupă (opțional)" ajutor="Se adaugă din Setări › Gestiune">
          <Alegere className={INPUT} value={f.grupa_id} onChange={set('grupa_id')}>
            <option value="">Fără grupă</option>
            {grupe.map((g) => <option key={g.id} value={g.id}>{g.nume}</option>)}
          </Alegere>
        </Camp>
      </div>
      <Camp eticheta="Denumire"><input className={INPUT} value={f.denumire} onChange={set('denumire')} required maxLength={200} /></Camp>
      <div className="grid gap-3 sm:grid-cols-3">
        <Camp eticheta={f.categorie === 'obiecte' ? 'Cod de inventar' : 'Cod (opțional)'}><input className={INPUT} value={f.cod_inventar} onChange={set('cod_inventar')} maxLength={60} /></Camp>
        <Camp eticheta="Unitate de măsură"><input className={INPUT} value={f.um} onChange={set('um')} maxLength={20} /></Camp>
        <Camp eticheta="Stoc minim" ajutor="Pe variantă, în depozite"><input className={INPUT} type="number" min="0" step="any" value={f.stoc_minim} onChange={set('stoc_minim')} /></Camp>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Camp eticheta={f.categorie === 'merch' ? 'Preț de vânzare (lei)' : 'Preț unitar (lei, opțional)'}><input className={INPUT} type="number" min="0" step="0.01" value={f.pret} onChange={set('pret')} /></Camp>
        {f.categorie === 'merch' && <Camp eticheta="Prețul e aprobat prin"><input className={INPUT} value={f.pret_decizie} onChange={set('pret_decizie')} placeholder="ex. Decizia nr. 12/2026" maxLength={120} /></Camp>}
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-[#6B6E75]">Variante (mărimi, culori)</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {vari.map((v, i) => (
            <span key={v.id || v.nume} className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[13px] ${v.activ ? 'border-[#DFE0E3]' : 'border-dashed border-[#DFE0E3] text-[#A0A3AA]'}`}>
              <input
                aria-label="Numele variantei"
                className="w-16 bg-transparent outline-none"
                value={v.nume}
                onChange={(e) => setVari((arr) => arr.map((x, j) => (j === i ? { ...x, nume: e.target.value } : x)))}
              />
              <button type="button" aria-label={`Scoate ${v.nume}`} className="px-1 text-[#6B6E75]" onClick={() => setVari((arr) => arr.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
          <input
            className={`${INPUT} sm:!w-44`}
            placeholder="ex. S, M, L, XL"
            value={variantaNoua}
            onChange={(e) => setVariantaNoua(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adaugaVariante() } }}
          />
          <Btn variant="small" onClick={adaugaVariante} disabled={!variantaNoua.trim()}>Adaugă</Btn>
        </div>
        <p className="mt-1 text-[11.5px] text-[#8A8D93]">Fără variante, produsul are un singur stoc. O variantă folosită deja nu se șterge: devine inactivă.</p>
      </div>

      <Camp eticheta="Note"><textarea className={INPUT} rows={2} value={f.note} onChange={set('note')} maxLength={1000} /></Camp>
      {articol && (
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.activ} onChange={set('activ')} /> Produs activ (inactivele nu mai apar în formulare)</label>
      )}
      <Eroare>{eroare}</Eroare>
      <div className="flex justify-end gap-2">
        <Btn onClick={onAnuleaza}>Anulează</Btn>
        <Btn variant="primary" type="submit" disabled={salvare}>{salvare ? 'Se salvează…' : 'Salvează produsul'}</Btn>
      </div>
    </form>
  )
}

export default function ArticolForm({ idx, categorie, onClose, onSalvat }) {
  return (
    <Fereastra titlu="Produs nou" onClose={onClose} latime="max-w-[640px]">
      <div className="p-4 sm:p-5">
        <ArticolCampuri idx={idx} categorieInitiala={categorie} onSalvat={onSalvat} onAnuleaza={onClose} />
      </div>
    </Fereastra>
  )
}
