import { useCallback, useEffect, useMemo, useState } from 'react'
import Fereastra from '@shared/Fereastra'
import { supabase } from '../supabaseClient'
import { downloadReferatDocx } from '../lib/generateReferatDocx'
import { NUME_CATEGORIE, data, mesajEroare, norm, nr } from '../lib/format'
import { Btn, Camp, Eroare, Gol, INPUT, PageHeader, Pill, SeIncarca } from './ui'

export const STARE_CERERE = {
  in_asteptare: { text: 'În așteptare', culoare: 'galben' },
  aprobata: { text: 'Aprobată', culoare: 'verde' },
  respinsa: { text: 'Respinsă', culoare: 'rosu' },
}

export default function CereriTab({ angajat }) {
  const [cereri, setCereri] = useState(null)
  const [form, setForm] = useState(false)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const { data: d, error } = await supabase
      .from('cereri_eliberare')
      .select('*, cereri_eliberare_linii(*)')
      .eq('angajat_id', angajat.id)
      .order('created_at', { ascending: false })
    if (error) setEroare(error.message)
    setCereri(d || [])
  }, [angajat.id])

  useEffect(() => { incarca() }, [incarca])

  return (
    <div>
      <PageHeader titlu="Cererile mele" descriere="Ceri materiale sau obiecte din magazie. După aprobare descarci referatul de eliberare.">
        <Btn variant="primary" onClick={() => setForm(true)}>+ Cerere nouă</Btn>
      </PageHeader>
      <Eroare>{eroare}</Eroare>
      {!cereri ? <SeIncarca /> : cereri.length === 0 ? <Gol>Nicio cerere depusă încă.</Gol> : (
        <div className="space-y-2">
          {cereri.map((c) => (
            <div key={c.id} className="rounded-[10px] border border-[#E5E6E8] bg-white p-4">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#6B6E75]">{data(c.created_at)}</p>
                <Pill culoare={STARE_CERERE[c.status]?.culoare}>{STARE_CERERE[c.status]?.text || c.status}</Pill>
              </div>
              <p className="mb-2 text-[13px] text-[#44464B]">{c.motiv}</p>
              <ul className="mb-2 space-y-0.5 text-[13px]">
                {c.cereri_eliberare_linii.map((l) => <li key={l.id}>• {l.denumire_obiect} — {nr(l.cantitate)}</li>)}
              </ul>
              {c.status === 'aprobata' && (
                <Btn variant="small" onClick={() => downloadReferatDocx(c, c.cereri_eliberare_linii).catch((e) => setEroare(e.message))}>Descarcă referatul</Btn>
              )}
            </div>
          ))}
        </div>
      )}
      {form && <CerereForm angajat={angajat} onClose={() => setForm(false)} onSalvat={() => { setForm(false); incarca() }} />}
    </div>
  )
}

function CerereForm({ angajat, onClose, onSalvat }) {
  const [catalog, setCatalog] = useState([])
  const [cautare, setCautare] = useState('')
  const [linii, setLinii] = useState([])
  const [motiv, setMotiv] = useState('')
  const [salvare, setSalvare] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    supabase.rpc('adm_catalog_cereri').then(({ data: d, error }) => (error ? setEroare(mesajEroare(error)) : setCatalog(d || [])))
  }, [])

  const nume = (o) => `${o.denumire}${o.varianta ? ` · ${o.varianta}` : ''}`
  const sugestii = useMemo(() => {
    const q = norm(cautare)
    if (q.length < 2) return []
    return catalog.filter((o) => norm(nume(o)).includes(q) && !linii.some((l) => l.varianta_id === o.varianta_id)).slice(0, 8)
  }, [cautare, catalog, linii])

  function adauga(o) {
    setLinii((ls) => [...ls, { ...o, cantitate: '1' }])
    setCautare('')
  }

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    if (!linii.length) return setEroare('Adaugă cel puțin un produs.')
    if (linii.some((l) => !(Number(l.cantitate) > 0))) return setEroare('Toate cantitățile trebuie să fie mai mari decât 0.')
    if (!motiv.trim()) return setEroare('Scrie pentru ce ai nevoie.')
    setSalvare(true)
    const { data: cerere, error } = await supabase
      .from('cereri_eliberare')
      .insert({ angajat_id: angajat.id, motiv: motiv.trim(), nume_angajat: angajat.nume_complet, departament_angajat: angajat.department?.name || null, status: 'in_asteptare' })
      .select()
      .single()
    if (error) { setSalvare(false); return setEroare(mesajEroare(error, 'Nu am putut crea cererea.')) }
    const { error: e2 } = await supabase.from('cereri_eliberare_linii').insert(
      linii.map((l) => ({ cerere_id: cerere.id, articol_id: l.articol_id, varianta_id: l.varianta_id, denumire_obiect: nume(l), cantitate: Number(l.cantitate) })),
    )
    setSalvare(false)
    if (e2) return setEroare('Cererea a fost creată, dar produsele nu s-au salvat complet. Anunță Administrativul.')
    onSalvat()
  }

  return (
    <Fereastra titlu="Cerere de eliberare din magazie" subtitlu={`${angajat.nume_complet} · ${angajat.department?.name || '—'}`} onClose={onClose}
      subsol={<><Btn onClick={onClose}>Anulează</Btn><Btn variant="primary" type="submit" form="cerere-noua" disabled={salvare}>{salvare ? 'Se trimite…' : 'Trimite cererea'}</Btn></>}>
      <form id="cerere-noua" onSubmit={trimite} className="space-y-4 p-4 sm:p-5">
        <div className="relative">
          <Camp eticheta="Adaugă produs">
            <input className={INPUT} value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Scrie cel puțin 2 litere…" />
          </Camp>
          {sugestii.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-[8px] border border-[#DFE0E3] bg-white py-1 shadow-lg">
              {sugestii.map((o) => (
                <li key={o.varianta_id}>
                  <button type="button" onClick={() => adauga(o)} className="flex w-full justify-between gap-3 px-3 py-2 text-left text-[13px] hover:bg-[#F4F4F5]">
                    <span>{nume(o)} <span className="text-xs text-[#6B6E75]">· {NUME_CATEGORIE[o.categorie]}</span></span>
                    <span className={`text-xs ${Number(o.disponibil) > 0 ? 'text-[#6B6E75]' : 'text-[#C4352B]'}`}>în magazie: {nr(o.disponibil)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {linii.length > 0 && (
          <ul className="space-y-1.5">
            {linii.map((l) => (
              <li key={l.varianta_id} className="flex items-center gap-2 rounded-[8px] border border-[#EEEFF1] px-3 py-2 text-[13px]">
                <span className="flex-1">{nume(l)}<span className="block text-xs text-[#6B6E75]">în magazie: {nr(l.disponibil)} {l.um.toLowerCase()}.</span></span>
                <input type="number" min="1" step="any" aria-label={`Cantitate ${nume(l)}`} className="h-9 w-20 rounded-[6px] border border-[#DFE0E3] px-2 text-right"
                  value={l.cantitate} onChange={(e) => setLinii((ls) => ls.map((x) => (x.varianta_id === l.varianta_id ? { ...x, cantitate: e.target.value } : x)))} />
                <button type="button" aria-label={`Scoate ${nume(l)}`} className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#6B6E75] hover:bg-[#F4F4F5]"
                  onClick={() => setLinii((ls) => ls.filter((x) => x.varianta_id !== l.varianta_id))}>×</button>
              </li>
            ))}
          </ul>
        )}
        <Camp eticheta="Pentru ce ai nevoie">
          <textarea className={INPUT} rows={2} maxLength={200} value={motiv} onChange={(e) => setMotiv(e.target.value)} />
        </Camp>
        <Eroare>{eroare}</Eroare>
      </form>
    </Fereastra>
  )
}
