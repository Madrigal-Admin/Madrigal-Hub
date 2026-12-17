import { useCallback, useEffect, useState } from 'react'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { mesajEroare } from '../../lib/format'
import { Btn, Card, Eroare, INPUT } from '../ui'

// O listă editabilă dintr-un tabel (locuri, grupe, categorii, locații, firme…): adaugă, modifică, șterge.
// campuri: [{ cheie, eticheta, tip: 'text' | 'alegere', optiuni: [[valoare, eticheta]] }]
// fix: valori puse automat la adăugare și folosite ca filtru (ex. { categorie: 'merch' })
export default function ListaSimpla({ titlu, descriere, tabel, campuri, fix = {}, ordine = 'nume', ascunde, blocat }) {
  const [randuri, setRanduri] = useState(null)
  const [nou, setNou] = useState({})
  const [editare, setEditare] = useState(null)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    let q = supabase.from(tabel).select('*').order(ordine)
    for (const [k, v] of Object.entries(fix)) q = q.eq(k, v)
    const { data, error } = await q
    if (error) setEroare(error.message)
    setRanduri((data || []).filter((r) => !ascunde?.(r)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabel, ordine, JSON.stringify(fix)])
  useEffect(() => { incarca() }, [incarca])

  const curat = (o) => Object.fromEntries(campuri.map((c) => [c.cheie, typeof o[c.cheie] === 'string' ? o[c.cheie].trim() || null : o[c.cheie] ?? null]))

  async function adauga() {
    setEroare('')
    const p = { ...curat(nou), ...fix }
    for (const c of campuri) if (c.tip === 'alegere' && !p[c.cheie]) p[c.cheie] = c.optiuni[0][0]
    if (!p[campuri[0].cheie]) return setEroare(`Completează „${campuri[0].eticheta}”.`)
    const { error } = await supabase.from(tabel).insert(p)
    if (error) return setEroare(mesajEroare(error))
    setNou({})
    incarca()
  }

  async function salveaza() {
    setEroare('')
    const { error } = await supabase.from(tabel).update(curat(editare)).eq('id', editare.id)
    if (error) return setEroare(mesajEroare(error))
    setEditare(null)
    incarca()
  }

  async function sterge(r) {
    setEroare('')
    if (!window.confirm(`Ștergi „${r[campuri[0].cheie]}”?`)) return
    const { error } = await supabase.from(tabel).delete().eq('id', r.id)
    if (error) return setEroare(/foreign key|violates/i.test(error.message) ? `„${r[campuri[0].cheie]}” e folosit deja și nu poate fi șters.` : mesajEroare(error))
    incarca()
  }

  const input = (c, obiect, set) => c.tip === 'alegere'
    ? (
      <Alegere className={INPUT} value={obiect[c.cheie] ?? ''} onChange={(e) => set({ ...obiect, [c.cheie]: e.target.value })} aria-label={c.eticheta}>
        {c.optiuni.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </Alegere>
    )
    : <input className={INPUT} value={obiect[c.cheie] ?? ''} onChange={(e) => set({ ...obiect, [c.cheie]: e.target.value })} placeholder={c.eticheta} aria-label={c.eticheta} maxLength={200} />

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-[15px] font-medium">{titlu}</h2>
        {descriere && <p className="text-xs text-[#6B6E75]">{descriere}</p>}
      </div>
      {!randuri ? <p className="text-[13px] text-[#6B6E75]">Se încarcă…</p> : (
        <ul className="divide-y divide-[#EEEFF1] text-[13px]">
          {randuri.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-1.5">
              {editare?.id === r.id ? (
                <>
                  {campuri.map((c) => <div key={c.cheie} className="min-w-[140px] flex-1">{input(c, editare, setEditare)}</div>)}
                  <Btn variant="small" onClick={salveaza}>Salvează</Btn>
                  <Btn variant="small" onClick={() => setEditare(null)}>Renunț</Btn>
                </>
              ) : (
                <>
                  <span className="flex-1">
                    {r[campuri[0].cheie]}
                    {campuri.slice(1).map((c) => r[c.cheie] && <span key={c.cheie} className="ml-2 text-xs text-[#6B6E75]">{c.tip === 'alegere' ? c.optiuni.find(([v]) => v === r[c.cheie])?.[1] : r[c.cheie]}</span>)}
                  </span>
                  {!blocat?.(r) && <>
                    <Btn variant="link" onClick={() => setEditare({ ...r })}>Modifică</Btn>
                    <Btn variant="link" onClick={() => sterge(r)}>Șterge</Btn>
                  </>}
                </>
              )}
            </li>
          ))}
          {randuri.length === 0 && <li className="py-1.5 text-[#6B6E75]">Lista e goală.</li>}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#EEEFF1] pt-3">
        {campuri.map((c) => <div key={c.cheie} className="min-w-[140px] flex-1">{input(c, nou, setNou)}</div>)}
        <Btn variant="small" onClick={adauga}>+ Adaugă</Btn>
      </div>
      <Eroare>{eroare}</Eroare>
    </Card>
  )
}
