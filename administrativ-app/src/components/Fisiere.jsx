import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { Btn, Eroare } from './ui'
import { mesajEroare } from '../lib/format'

const MAX = 10 * 1024 * 1024

// Fișiere atașate (scanuri semnate, buletine, facturi) la un document, o intervenție sau un element.
// Stau în spațiul privat „administrativ"; se deschid cu un link temporar.
export default function Fisiere({ entitate, entitateId, titlu = 'Fișiere atașate', poateSterge = true }) {
  const [lista, setLista] = useState([])
  const [incarcare, setIncarcare] = useState(false)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const { data } = await supabase.from('adm_fisiere').select('*').eq('entitate', entitate).eq('entitate_id', entitateId).order('created_at')
    setLista(data || [])
  }, [entitate, entitateId])

  useEffect(() => { incarca() }, [incarca])

  async function adauga(e) {
    const fisier = e.target.files?.[0]
    e.target.value = ''
    if (!fisier) return
    setEroare('')
    if (fisier.size > MAX) return setEroare('Fișierul e mai mare de 10 MB.')
    setIncarcare(true)
    const sigur = fisier.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-')
    const cale = `${entitate}/${entitateId}/${Date.now()}-${sigur}`
    const { error } = await supabase.storage.from('administrativ').upload(cale, fisier, { contentType: fisier.type || undefined })
    if (error) { setIncarcare(false); return setEroare(mesajEroare(error, 'Nu am putut încărca fișierul.')) }
    const { error: e2 } = await supabase.from('adm_fisiere').insert({ entitate, entitate_id: entitateId, cale, nume: fisier.name, marime: fisier.size })
    setIncarcare(false)
    if (e2) { await supabase.storage.from('administrativ').remove([cale]); return setEroare(mesajEroare(e2)) }
    incarca()
  }

  async function deschide(f) {
    const { data, error } = await supabase.storage.from('administrativ').createSignedUrl(f.cale, 120)
    if (error) return setEroare(mesajEroare(error, 'Nu am putut deschide fișierul.'))
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  async function sterge(f) {
    if (!window.confirm(`Ștergi fișierul „${f.nume}”?`)) return
    await supabase.storage.from('administrativ').remove([f.cale])
    await supabase.from('adm_fisiere').delete().eq('id', f.id)
    incarca()
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-medium">{titlu}</h3>
        <label className="inline-flex min-h-[30px] cursor-pointer items-center rounded-[7px] border border-[#DFE0E3] bg-white px-2.5 text-xs text-[#44464B] hover:bg-[#F4F4F5]">
          {incarcare ? 'Se încarcă…' : '+ Atașează fișier'}
          <input type="file" className="sr-only" onChange={adauga} disabled={incarcare} accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" />
        </label>
      </div>
      {lista.length === 0 ? (
        <p className="text-[13px] text-[#6B6E75]">Niciun fișier încă (de ex. scanul semnat).</p>
      ) : (
        <ul className="space-y-1">
          {lista.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 rounded-[7px] border border-[#EEEFF1] px-3 py-1.5 text-[13px]">
              <button type="button" className="truncate text-left hover:underline" onClick={() => deschide(f)}>{f.nume}</button>
              {poateSterge && <Btn variant="link" onClick={() => sterge(f)}>Șterge</Btn>}
            </li>
          ))}
        </ul>
      )}
      <Eroare>{eroare}</Eroare>
    </div>
  )
}
