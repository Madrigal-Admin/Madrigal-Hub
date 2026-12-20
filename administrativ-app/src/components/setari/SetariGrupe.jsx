import { useCallback, useEffect, useState } from 'react'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { toate } from '../../lib/gestiune'
import { CATEGORII, CULOARE_CATEGORIE, mesajEroare, norm } from '../../lib/format'
import { Btn, Eroare, INPUT, Pill, SeIncarca } from '../ui'

// Setări › Gestiune › Categorii și grupe: cele 3 categorii sunt fixe; în fiecare, grupele se adaugă, se redenumesc,
// se șterg (produsele rămân, fără grupă). Produsele fără grupă se pot atribui în bloc.
export default function SetariGrupe() {
  const [grupe, setGrupe] = useState(null)
  const [articole, setArticole] = useState([])
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    try {
      const [g, a] = await Promise.all([
        toate(() => supabase.from('adm_grupe').select('*').order('nume')),
        toate(() => supabase.from('adm_articole').select('id, denumire, categorie, grupa_id, activ').order('denumire')),
      ])
      setGrupe(g); setArticole(a)
    } catch (e) {
      setEroare(e.message)
    }
  }, [])
  useEffect(() => { incarca() }, [incarca])

  if (!grupe) return eroare ? <Eroare>{eroare}</Eroare> : <SeIncarca />

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[15px] font-medium">Categorii și grupe</h2>
        <p className="text-xs text-[#6B6E75]">Produsele se împart în trei categorii fixe. În fiecare categorie îți faci propriile grupe (de exemplu Merch la Mărfuri, IT sau Mobilier la Obiecte de inventar). Grupele apar în formularul produsului și ca filtre în Gestiune.</p>
      </div>
      <Eroare>{eroare}</Eroare>
      <div className="grid gap-4 lg:grid-cols-3">
        {CATEGORII.map(([c, n]) => (
          <CardCategorie
            key={c}
            categorie={c}
            nume={n}
            grupe={grupe.filter((g) => g.categorie === c)}
            articole={articole.filter((a) => a.categorie === c && a.activ)}
            onSchimbare={incarca}
          />
        ))}
      </div>
    </section>
  )
}

function CardCategorie({ categorie, nume, grupe, articole, onSchimbare }) {
  const [nou, setNou] = useState('')
  const [editare, setEditare] = useState(null) // {id, nume}
  const [atribuire, setAtribuire] = useState(null) // {alese: Set, grupa}
  const [eroare, setEroare] = useState('')
  const fara = articole.filter((a) => !a.grupa_id)
  const numar = (id) => articole.filter((a) => a.grupa_id === id).length

  async function adauga() {
    setEroare('')
    const n = nou.trim()
    if (!n) return
    if (grupe.some((g) => norm(g.nume) === norm(n))) return setEroare(`Există deja grupa „${n}”.`)
    const { error } = await supabase.from('adm_grupe').insert({ categorie, nume: n })
    if (error) return setEroare(mesajEroare(error))
    setNou('')
    onSchimbare()
  }

  async function redenumeste() {
    setEroare('')
    const n = editare.nume.trim()
    if (!n) return setEroare('Scrie numele grupei.')
    const { error } = await supabase.from('adm_grupe').update({ nume: n }).eq('id', editare.id)
    if (error) return setEroare(mesajEroare(error))
    setEditare(null)
    onSchimbare()
  }

  async function sterge(g) {
    setEroare('')
    const k = numar(g.id)
    if (!window.confirm(k ? `Ștergi grupa „${g.nume}”? Cele ${k} produse din ea rămân, fără grupă.` : `Ștergi grupa „${g.nume}”?`)) return
    const { error } = await supabase.from('adm_grupe').delete().eq('id', g.id)
    if (error) return setEroare(mesajEroare(error))
    onSchimbare()
  }

  async function atribuie() {
    setEroare('')
    if (!atribuire.grupa) return setEroare('Alege grupa.')
    if (!atribuire.alese.size) return setEroare('Bifează cel puțin un produs.')
    const { error } = await supabase.from('adm_articole').update({ grupa_id: atribuire.grupa, updated_at: new Date().toISOString() }).in('id', [...atribuire.alese])
    if (error) return setEroare(mesajEroare(error))
    setAtribuire(null)
    onSchimbare()
  }

  return (
    <div className="space-y-2 rounded-[10px] border border-[#E5E6E8] bg-white p-4 text-[13px]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2"><Pill culoare={CULOARE_CATEGORIE[categorie]}>{nume}</Pill><span className="text-xs text-[#8A8D93]">fixă</span></span>
        <span className="text-xs text-[#6B6E75]">{articole.length} produse</span>
      </div>
      <ul className="divide-y divide-[#EEEFF1]">
        {grupe.map((g) => (
          <li key={g.id} className="flex min-h-[44px] items-center gap-2 py-1">
            {editare?.id === g.id ? (
              <>
                <input
                  className={INPUT}
                  autoFocus
                  aria-label="Numele grupei"
                  value={editare.nume}
                  maxLength={80}
                  onChange={(e) => setEditare({ ...editare, nume: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') redenumeste(); if (e.key === 'Escape') setEditare(null) }}
                />
                <Btn variant="small" onClick={redenumeste}>Salvează</Btn>
                <Btn variant="small" onClick={() => setEditare(null)}>Renunț</Btn>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 break-words">{g.nume}</span>
                <span className="whitespace-nowrap text-xs text-[#6B6E75]">{numar(g.id)} produse</span>
                <Btn variant="link" onClick={() => setEditare({ id: g.id, nume: g.nume })}>Redenumește</Btn>
                <Btn variant="link" onClick={() => sterge(g)}>Șterge</Btn>
              </>
            )}
          </li>
        ))}
        {grupe.length === 0 && <li className="py-2 text-[#6B6E75]">Nicio grupă încă.</li>}
      </ul>

      {fara.length > 0 && !atribuire && (
        <div className="flex items-center justify-between gap-2 border-t border-[#EEEFF1] pt-2 text-xs text-[#6B6E75]">
          <span>{fara.length} {fara.length === 1 ? 'produs' : 'produse'} fără grupă</span>
          {grupe.length > 0 && <Btn variant="link" onClick={() => setAtribuire({ alese: new Set(), grupa: '' })}>Atribuie ›</Btn>}
        </div>
      )}
      {atribuire && (
        <div className="space-y-2 rounded-[8px] bg-[#F7F7F8] p-3">
          <p className="text-xs font-medium text-[#44464B]">Produse fără grupă</p>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={atribuire.alese.size === fara.length} onChange={(e) => setAtribuire({ ...atribuire, alese: new Set(e.target.checked ? fara.map((a) => a.id) : []) })} />
            Toate ({fara.length})
          </label>
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {fara.map((a) => (
              <li key={a.id}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={atribuire.alese.has(a.id)}
                    onChange={(e) => {
                      const alese = new Set(atribuire.alese)
                      if (e.target.checked) alese.add(a.id); else alese.delete(a.id)
                      setAtribuire({ ...atribuire, alese })
                    }}
                  />
                  {a.denumire}
                </label>
              </li>
            ))}
          </ul>
          <Alegere className={INPUT} value={atribuire.grupa} onChange={(e) => setAtribuire({ ...atribuire, grupa: e.target.value })} aria-label="Grupa">
            <option value="">Mută în grupa…</option>
            {grupe.map((g) => <option key={g.id} value={g.id}>{g.nume}</option>)}
          </Alegere>
          <div className="flex justify-end gap-2">
            <Btn variant="small" onClick={() => setAtribuire(null)}>Renunț</Btn>
            <Btn variant="small" onClick={atribuie}>Atribuie {atribuire.alese.size || ''}</Btn>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-t border-[#EEEFF1] pt-3">
        <input
          className={INPUT}
          placeholder={categorie === 'merch' ? 'Grupă nouă, ex. Viniluri' : categorie === 'consumabile' ? 'Grupă nouă, ex. Papetărie' : 'Grupă nouă, ex. IT'}
          aria-label={`Grupă nouă în ${nume}`}
          value={nou}
          maxLength={80}
          onChange={(e) => setNou(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') adauga() }}
        />
        <Btn variant="small" className="flex-none whitespace-nowrap" onClick={adauga} disabled={!nou.trim()}>+ Adaugă</Btn>
      </div>
      <Eroare>{eroare}</Eroare>
    </div>
  )
}
