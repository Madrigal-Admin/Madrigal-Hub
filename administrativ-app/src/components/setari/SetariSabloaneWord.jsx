import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { SERII_SABLON, citesteSetariSabloane, continutSablon, descarcaBlob, verificaSablon } from '../../lib/documenteWord'
import { data, mesajEroare } from '../../lib/format'
import { Btn, Card, Eroare, Pill, SeIncarca } from '../ui'

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// Setări › Documente › Șabloanele Word: descarci șablonul, îl modifici în Word (logo, texte la semnături),
// îl încarci înapoi. Unul comun pentru toate documentele și, opțional, câte unul pe tip de document.
export default function SetariSabloaneWord() {
  const [setari, setSetari] = useState(null)
  const [lucru, setLucru] = useState('')
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [toate, setToate] = useState(false)
  const input = useRef(null)
  const tinta = useRef('comun')

  const incarca = useCallback(async () => {
    try { setSetari(await citesteSetariSabloane(supabase)) } catch (e) { setEroare(e.message) }
  }, [])
  useEffect(() => { incarca() }, [incarca])

  async function salveazaSetari(valoare) {
    const { error } = await supabase.from('adm_setari').upsert({ cheie: 'sabloane', valoare, updated_at: new Date().toISOString() })
    if (error) throw error
    setSetari(valoare)
  }

  async function descarca(serie) {
    setEroare(''); setMesaj(''); setLucru(serie)
    try {
      const buf = await continutSablon(supabase, serie, setari)
      descarcaBlob(new Blob([buf], { type: DOCX }), serie === 'comun' ? 'sablon-documente-gestiune.docx' : `sablon-${serie}.docx`)
    } catch (e) {
      setEroare(e.message)
    }
    setLucru('')
  }

  function alegeFisier(serie) {
    tinta.current = serie
    input.current.value = ''
    input.current.click()
  }

  async function incarcaFisier(e) {
    const f = e.target.files?.[0]
    const serie = tinta.current
    if (!f) return
    setEroare(''); setMesaj('')
    if (!/\.docx$/i.test(f.name)) return setEroare('Alege un fișier Word .docx (nu .doc sau .pdf).')
    if (f.size > 10 * 1024 * 1024) return setEroare('Fișierul e mai mare de 10 MB. Micșorează logo-ul sau imaginile din el.')
    setLucru(serie)
    try {
      const v = await verificaSablon(await f.arrayBuffer())
      if (v.erori.length) {
        setEroare(`Nu am încărcat șablonul: ${v.erori.join(' ')}`)
        setLucru('')
        return
      }
      if (v.lipsa.length && !window.confirm(`Șablonul nu conține: ${v.lipsa.join(', ')}. Aceste informații nu vor apărea pe documente. Îl încarc totuși?`)) {
        setLucru('')
        return
      }
      const cale = `sabloane/${serie}-${Date.now()}.docx`
      const { error } = await supabase.storage.from('administrativ').upload(cale, f, { contentType: DOCX })
      if (error) throw error
      const vechi = setari?.[serie]?.cale
      try {
        await salveazaSetari({ ...setari, [serie]: { cale, nume: f.name, la: new Date().toISOString() } })
      } catch (err) {
        await supabase.storage.from('administrativ').remove([cale])
        throw err
      }
      if (vechi) await supabase.storage.from('administrativ').remove([vechi])
      setMesaj(`Șablonul „${f.name}” e folosit de acum pentru ${serie === 'comun' ? 'toate documentele care nu au șablon propriu' : serie}.`)
    } catch (err) {
      setEroare(mesajEroare(err, 'Nu am putut încărca șablonul.'))
    }
    setLucru('')
  }

  async function revino(serie) {
    setEroare(''); setMesaj('')
    if (!window.confirm(serie === 'comun' ? 'Revii la șablonul implicit al Hub-ului pentru documentele fără șablon propriu?' : `Scoți șablonul propriu pentru ${serie}? Se va folosi șablonul comun.`)) return
    setLucru(serie)
    try {
      const vechi = setari?.[serie]?.cale
      const rest = { ...setari }
      delete rest[serie]
      await salveazaSetari(rest)
      if (vechi) await supabase.storage.from('administrativ').remove([vechi])
      setMesaj('Gata.')
    } catch (err) {
      setEroare(mesajEroare(err))
    }
    setLucru('')
  }

  if (!setari) return eroare ? <Eroare>{eroare}</Eroare> : <SeIncarca />

  const proprii = SERII_SABLON.filter(([s]) => s !== 'comun' && setari[s]).length
  const randuri = SERII_SABLON.filter(([s]) => s === 'comun' || toate || setari[s])

  return (
    <Card className="max-w-3xl space-y-4">
      <div>
        <h2 className="text-[15px] font-medium">Șabloanele Word</h2>
        <p className="text-xs text-[#6B6E75]">
          Descarcă șablonul, deschide-l în Word și adaugă logo, antet, texte la semnături sau alte schimbări. Apoi încarcă-l înapoi.
          Păstrează textele dintre acolade (de exemplu {'{titlu}'}, {'{numar}'}, {'{#linii}'}…{'{/linii}'}): acolo pune Hub-ul datele.
        </p>
      </div>
      <input ref={input} type="file" accept=".docx" className="hidden" onChange={incarcaFisier} />
      <ul className="divide-y divide-[#EEEFF1] rounded-[10px] border border-[#E5E6E8] text-[13px]">
        {randuri.map(([serie, eticheta]) => {
          const propriu = setari[serie]
          return (
            <li key={serie} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <div className="min-w-[220px] flex-1">
                <p className={serie === 'comun' ? 'font-medium' : ''}>{eticheta}</p>
                <p className="text-xs text-[#6B6E75]">
                  {propriu ? <>Propriu: {propriu.nume} · încărcat {data(propriu.la)}</> : serie === 'comun' ? 'Implicit (al Hub-ului)' : 'Folosește șablonul comun'}
                </p>
              </div>
              {propriu ? <Pill culoare="verde">propriu</Pill> : null}
              <Btn variant="small" disabled={!!lucru} onClick={() => descarca(serie)}>Descarcă</Btn>
              <Btn variant="small" disabled={!!lucru} onClick={() => alegeFisier(serie)}>{lucru === serie ? 'Se verifică…' : propriu ? 'Înlocuiește' : 'Încarcă'}</Btn>
              {propriu && <Btn variant="link" disabled={!!lucru} onClick={() => revino(serie)}>{serie === 'comun' ? 'Revino la implicit' : 'Scoate'}</Btn>}
            </li>
          )
        })}
      </ul>
      <Btn variant="link" onClick={() => setToate((x) => !x)}>
        {toate ? 'Arată doar șabloanele folosite' : `Șablon separat pentru un tip de document (NIR, bon de consum…)${proprii ? ` · ${proprii} propri${proprii === 1 ? 'u' : 'i'}` : ''}`}
      </Btn>
      <p className="text-xs text-[#6B6E75]">La încărcare, Hub-ul verifică șablonul (că e un Word valid și că etichetele sunt scrise corect) și îl completează cu date de probă. Dacă ceva nu e în regulă, nu-l folosește.</p>
      <Eroare>{eroare}</Eroare>
      {mesaj && <p className="text-[13px] text-[#217A4B]">{mesaj}</p>}
    </Card>
  )
}
