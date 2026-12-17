import { useCallback, useEffect, useState } from 'react'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { mesajEroare } from '../../lib/format'
import { Btn, Card, Eroare, INPUT, SeIncarca } from '../ui'

// Șabloanele pentru primire și lichidare: pașii care se pun automat (ex. „Cont de e-mail", „Chei predate").
export default function SetariSabloane() {
  const [lista, setLista] = useState(null)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const { data, error } = await supabase.from('adm_dot_sabloane').select('*').order('ordine').order('nume')
    if (error) setEroare(error.message)
    setLista((data || []).map((s) => ({ ...s, text: (s.pasi || []).join('\n') })))
  }, [])
  useEffect(() => { incarca() }, [incarca])

  async function salveaza(s) {
    setEroare('')
    const p = { nume: s.nume.trim(), fel: s.fel, pasi: s.text.split('\n').map((x) => x.trim()).filter(Boolean) }
    if (!p.nume) return setEroare('Scrie numele șablonului.')
    const { error } = s.id ? await supabase.from('adm_dot_sabloane').update(p).eq('id', s.id) : await supabase.from('adm_dot_sabloane').insert(p)
    if (error) return setEroare(mesajEroare(error))
    incarca()
  }
  async function sterge(s) {
    if (!window.confirm(`Ștergi șablonul „${s.nume}”?`)) return
    const { error } = await supabase.from('adm_dot_sabloane').delete().eq('id', s.id)
    if (error) return setEroare(mesajEroare(error))
    incarca()
  }

  if (!lista) return <SeIncarca />
  const set = (i, k, v) => setLista((l) => l.map((s, j) => (j === i ? { ...s, [k]: v } : s)))

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[#6B6E75]">Un pas pe rând. La lichidare, obiectele din folosință și conturile active se adaugă singure; aici pui restul (chei, fișiere, semnături). Poți avea șabloane pe funcții.</p>
      <Eroare>{eroare}</Eroare>
      <div className="grid gap-4 lg:grid-cols-2">
        {lista.map((s, i) => (
          <Card key={s.id || `nou${i}`} className="space-y-2">
            <div className="flex gap-2">
              <input className={INPUT} value={s.nume} onChange={(e) => set(i, 'nume', e.target.value)} aria-label="Numele șablonului" maxLength={120} />
              <Alegere className={`${INPUT} sm:!w-36`} value={s.fel} onChange={(e) => set(i, 'fel', e.target.value)} aria-label="Pentru">
                <option value="primire">Primire</option><option value="lichidare">Lichidare</option>
              </Alegere>
            </div>
            <textarea className={INPUT} rows={6} value={s.text} onChange={(e) => set(i, 'text', e.target.value)} aria-label="Pașii, unul pe rând" />
            <div className="flex justify-end gap-2">
              {s.id && <Btn variant="small" onClick={() => sterge(s)}>Șterge</Btn>}
              <Btn variant="small" onClick={() => salveaza(s)}>Salvează</Btn>
            </div>
          </Card>
        ))}
      </div>
      <Btn onClick={() => setLista((l) => [...l, { nume: '', fel: 'primire', text: '' }])}>+ Șablon nou</Btn>
    </div>
  )
}
