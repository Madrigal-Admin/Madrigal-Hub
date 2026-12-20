import { useState } from 'react'
import * as XLSX from 'xlsx'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { NUME_CATEGORIE, mesajEroare, norm, nr } from '../../lib/format'
import { Btn, Camp, Eroare, INPUT } from '../ui'

// Coloana al cărei antet conține unul dintre cuvinte
const coloana = (antet, cuvinte, exact = false) =>
  antet.findIndex((c) => {
    const t = String(c || '').toLowerCase().trim()
    return exact ? cuvinte.includes(t) : cuvinte.some((x) => t.includes(x))
  })

// Gestiunea din fișier → categoria din Hub
const categorieDin = (text) => (/MARF/.test(text) ? 'merch' : /CONSUM/.test(text) ? 'consumabile' : 'obiecte')
// O gestiune care poartă chiar numele categoriei („MARFURI", „CONSUMABILE") nu devine grupă: categoriile sunt fixe.
const grupaDin = (text) => {
  const t = norm(text).toUpperCase().trim()
  return ['MARFURI', 'MARFA', 'CONSUMABILE', 'MATERIALE CONSUMABILE', 'OBIECTE DE INVENTAR', 'OBIECTE INVENTAR', 'OBIECTE'].includes(t) ? '' : text
}

function parseaza(rows) {
  const iAntet = rows.findIndex((r) => r.some((c) => String(c || '').toLowerCase().trim() === 'denumire'))
  if (iAntet === -1) throw new Error('Nu am găsit rândul de antet (coloana „Denumire”). Verifică fișierul.')
  const antet = rows[iAntet]
  const iDen = coloana(antet, ['denumire'])
  const iCod = coloana(antet, ['cod', 'inventar'])
  const iCant = coloana(antet, ['cantitate'])
  const iUm = coloana(antet, ['um', 'u.m.', 'u.m'], true)
  const iGest = coloana(antet, ['gestiune'])
  if (iDen === -1 || iCant === -1) throw new Error('Lipsesc coloane obligatorii (Denumire, Cantitate).')
  const linii = []
  for (const r of rows.slice(iAntet + 1)) {
    const denumire = String(r[iDen] || '').trim()
    if (!denumire) continue
    const gestiune = iGest !== -1 ? String(r[iGest] || '').toUpperCase().trim() : ''
    linii.push({
      denumire,
      cod: iCod !== -1 ? String(r[iCod] || '').trim() || null : null,
      cantitate: Number(String(r[iCant] ?? '').replace(',', '.')) || 0,
      um: iUm !== -1 ? String(r[iUm] || '').trim() || 'BUC' : 'BUC',
      gestiune: grupaDin(gestiune),
      categorie: categorieDin(gestiune),
    })
  }
  return linii
}

// Importă o listă din Excel (ex. exportul contabilității): creează produsele lipsă și face un singur document.
export default function ImportExcel({ idx, onClose, onImportat }) {
  const [fisier, setFisier] = useState('')
  const [linii, setLinii] = useState(null)
  const [mod, setMod] = useState('inventar')
  const [loc, setLoc] = useState(idx.principal?.id || '')
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const [rezultat, setRezultat] = useState(null)

  const gaseste = (l) =>
    idx.articole.find((a) => (l.cod && a.cod_inventar && norm(a.cod_inventar) === norm(l.cod)) || (!l.cod && a.categorie === l.categorie && norm(a.denumire) === norm(l.denumire)))

  async function alege(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setFisier(f.name); setEroare(''); setRezultat(null)
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' })
      setLinii(parseaza(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })))
    } catch (err) {
      setLinii(null)
      setEroare(err.message)
    }
  }

  const noi = linii ? linii.filter((l) => !gaseste(l)) : []

  async function importa() {
    setLucru(true); setEroare('')
    try {
      // grupele (gestiunile din fișier) care lipsesc
      const grupe = [...idx.grupe]
      for (const l of linii) {
        if (!l.gestiune || grupe.some((g) => g.categorie === l.categorie && g.nume === l.gestiune)) continue
        const { data, error } = await supabase.from('adm_grupe').insert({ categorie: l.categorie, nume: l.gestiune }).select().single()
        if (error) throw error
        grupe.push(data)
      }
      // produsele noi, fiecare cu o variantă
      const varianteDe = new Map()
      for (const l of linii) {
        let a = gaseste(l)
        if (!a) {
          const grupa = grupe.find((g) => g.categorie === l.categorie && g.nume === l.gestiune)
          const { data, error } = await supabase.from('adm_articole').insert({ categorie: l.categorie, grupa_id: grupa?.id || null, denumire: l.denumire, cod_inventar: l.cod, um: l.um }).select().single()
          if (error) throw error
          const { data: v, error: ev } = await supabase.from('adm_variante').insert({ articol_id: data.id, nume: '' }).select().single()
          if (ev) throw ev
          idx.articole.push(data)
          varianteDe.set(data.id, v.id)
          a = data
        } else {
          varianteDe.set(a.id, (idx.varPeArticol.get(a.id) || [])[0]?.id)
        }
        l.varianta_id = varianteDe.get(a.id)
      }
      const randuri = linii.filter((l) => l.varianta_id && (mod === 'inventar' || l.cantitate > 0))
      if (!randuri.length) throw new Error('Nu e nicio cantitate de importat.')
      const p = mod === 'inventar'
        ? { tip: 'inventar', in_loc_id: loc, motiv: `Import din ${fisier}`, linii: randuri.map((l) => ({ varianta_id: l.varianta_id, numarat: l.cantitate })) }
        : { tip: 'intrare', subtip: 'achizitie', in_loc_id: loc, motiv: `Import din ${fisier}`, linii: randuri.map((l) => ({ varianta_id: l.varianta_id, cantitate: l.cantitate })) }
      const { data, error } = await supabase.rpc('adm_salveaza_document', { p })
      if (error && !/aceleași cu stocul/.test(error.message)) throw error
      setRezultat({ cod: data?.cod, noi: noi.length, total: linii.length })
      onImportat()
    } catch (err) {
      setEroare(mesajEroare(err))
    }
    setLucru(false)
  }

  const locuri = idx.locuri.filter((l) => l.activ && ['depozit', 'nelocalizat', 'spatiu'].includes(l.tip))

  return (
    <Fereastra titlu="Import din Excel" subtitlu="Fișierul are coloanele Denumire și Cantitate; opțional Cod, U.M. și Gestiune." onClose={onClose} latime="max-w-[620px]"
      subsol={rezultat ? <Btn variant="primary" onClick={onClose}>Gata</Btn> : <>
        <Btn onClick={onClose}>Anulează</Btn>
        <Btn variant="primary" onClick={importa} disabled={!linii?.length || !loc || lucru}>{lucru ? 'Se importă…' : 'Importă'}</Btn>
      </>}>
      <div className="space-y-4 p-4 text-[13px] sm:p-5">
        {rezultat ? (
          <p>Gata: {rezultat.total} rânduri, dintre care {rezultat.noi} produse noi.{rezultat.cod ? ` Stocul s-a actualizat cu documentul ${rezultat.cod}.` : ' Stocul era deja identic cu fișierul.'}</p>
        ) : (
          <>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={alege} aria-label="Alege fișierul Excel" />
            {linii && (
              <>
                <p>{linii.length} rânduri citite: {linii.length - noi.length} produse existente, {noi.length} noi
                  {noi.length > 0 && ` (${Object.entries(noi.reduce((m, l) => ({ ...m, [l.categorie]: (m[l.categorie] || 0) + 1 }), {})).map(([c, n]) => `${nr(n)} ${NUME_CATEGORIE[c]}`).join(', ')})`}.
                </p>
                <div className="space-y-2">
                  <label className="flex items-start gap-2"><input type="radio" checked={mod === 'inventar'} onChange={() => setMod('inventar')} className="mt-1" />
                    <span><span className="font-medium">Cantitățile din fișier sunt stocul de acum</span><br /><span className="text-[#6B6E75]">Se face un Inventar: Hub-ul corectează diferențele față de ce e deja înregistrat.</span></span></label>
                  <label className="flex items-start gap-2"><input type="radio" checked={mod === 'intrare'} onChange={() => setMod('intrare')} className="mt-1" />
                    <span><span className="font-medium">Cantitățile din fișier sunt intrări noi</span><br /><span className="text-[#6B6E75]">Se face un NIR: cantitățile se adună la stocul existent.</span></span></label>
                </div>
                <Camp eticheta="Locul">
                  <Alegere className={INPUT} value={loc} onChange={(e) => setLoc(e.target.value)}>
                    {locuri.map((l) => <option key={l.id} value={l.id}>{l.nume}</option>)}
                  </Alegere>
                </Camp>
              </>
            )}
          </>
        )}
        <Eroare>{eroare}</Eroare>
      </div>
    </Fereastra>
  )
}
