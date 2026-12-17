import { useCallback, useEffect, useState } from 'react'
import Alegere from '@shared/Alegere'
import { supabase } from '../../supabaseClient'
import { FELURI_CAMP, FELURI_PERIOADA, cheieDin } from '../../lib/registru'
import { mesajEroare } from '../../lib/format'
import { Btn, Camp, Card, Eroare, INPUT, SeIncarca } from '../ui'

// Tipurile de elemente din registru: ce câmpuri au și ce obligații primesc automat.
export default function SetariTipuri() {
  const [categorii, setCategorii] = useState(null)
  const [tipuri, setTipuri] = useState([])
  const [ales, setAles] = useState(null) // id sau 'nou'
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const [{ data: c, error }, { data: t }] = await Promise.all([
      supabase.from('adm_reg_categorii').select('*').order('ordine').order('nume'),
      supabase.from('adm_reg_tipuri').select('*').order('ordine').order('nume'),
    ])
    if (error) setEroare(error.message)
    setCategorii(c || [])
    setTipuri(t || [])
  }, [])
  useEffect(() => { incarca() }, [incarca])

  if (!categorii) return <SeIncarca />
  const tip = ales === 'nou' ? null : tipuri.find((t) => t.id === ales)

  return (
    <div className="flex flex-wrap items-start gap-5">
      <nav aria-label="Tipuri" className="flex-[0_1_260px] space-y-0.5 rounded-[10px] border border-[#E5E6E8] bg-white p-2.5">
        {categorii.map((c) => (
          <div key={c.id}>
            <p className="px-2.5 pb-0.5 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B6E75]">{c.nume}</p>
            {tipuri.filter((t) => t.categorie_id === c.id).map((t) => (
              <button key={t.id} type="button" onClick={() => setAles(t.id)}
                className={`block min-h-[36px] w-full rounded-[6px] px-2.5 text-left text-[13px] ${ales === t.id ? 'bg-[#26282D] text-white' : 'hover:bg-[#F4F4F5]'}`}>{t.nume}</button>
            ))}
          </div>
        ))}
        <button type="button" onClick={() => setAles('nou')} className="mt-2 min-h-[36px] w-full rounded-[7px] border border-dashed border-[#C9CBCF] text-[13px] text-[#6B6E75]">+ Tip nou</button>
      </nav>
      <div className="min-w-0 flex-[999_1_520px]">
        <Eroare>{eroare}</Eroare>
        {ales ? (
          <EditorTip key={ales} tip={tip} categorii={categorii} onSalvat={(id) => { incarca().then(() => setAles(id)) }} onSters={() => { setAles(null); incarca() }} />
        ) : (
          <Card><p className="text-[13px] text-[#6B6E75]">Alege un tip din stânga sau creează unul nou. Un tip spune ce câmpuri are un element (ex. la mașină: nr. de înmatriculare) și ce obligații primește automat (ex. ITP, RCA).</p></Card>
        )}
      </div>
    </div>
  )
}

function EditorTip({ tip, categorii, onSalvat, onSters }) {
  const [f, setF] = useState({ nume: tip?.nume || '', categorie_id: tip?.categorie_id || categorii[0]?.id || '', fel: tip?.fel || 'echipament', are_conturi: tip?.are_conturi || false })
  const [campuri, setCampuri] = useState(tip?.campuri || [])
  const [obligatii, setObligatii] = useState([])
  const [sterse, setSterse] = useState([])
  const [folosiri, setFolosiri] = useState(0)
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    if (!tip) return
    supabase.from('adm_reg_oblig_tip').select('*').eq('tip_id', tip.id).order('ordine').then(({ data }) => setObligatii(data || []))
    supabase.from('adm_reg_elemente').select('id', { count: 'exact', head: true }).eq('tip_id', tip.id).then(({ count }) => setFolosiri(count || 0))
  }, [tip])

  const setCamp = (i, k, v) => setCampuri((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)))
  const setObl = (i, k, v) => setObligatii((os) => os.map((o, j) => (j === i ? { ...o, [k]: v } : o)))
  const campuriData = campuri.filter((c) => c.fel === 'data' && c.eticheta)

  async function salveaza() {
    setEroare('')
    if (!f.nume.trim()) return setEroare('Scrie numele tipului.')
    const folosite = new Set()
    const cs = campuri.filter((c) => c.eticheta?.trim()).map((c) => {
      let cheie = c.cheie || cheieDin(c.eticheta)
      while (folosite.has(cheie)) cheie += '_2'
      folosite.add(cheie)
      return { cheie, eticheta: c.eticheta.trim(), fel: c.fel || 'text', obligatoriu: !!c.obligatoriu, ...(c.fel === 'lista' ? { optiuni: (c.optiuniText ?? (c.optiuni || []).join(', ')).split(',').map((x) => x.trim()).filter(Boolean) } : {}) }
    })
    setLucru(true)
    const p = { nume: f.nume.trim(), categorie_id: f.categorie_id, fel: f.fel, are_conturi: f.are_conturi, campuri: cs }
    const { data: t, error } = tip
      ? await supabase.from('adm_reg_tipuri').update(p).eq('id', tip.id).select().single()
      : await supabase.from('adm_reg_tipuri').insert(p).select().single()
    if (error) { setLucru(false); return setEroare(mesajEroare(error)) }
    for (const id of sterse) await supabase.from('adm_reg_oblig_tip').delete().eq('id', id)
    for (const [i, o] of obligatii.entries()) {
      if (!o.nume?.trim()) continue
      const po = {
        tip_id: t.id, nume: o.nume.trim(), per_fel: o.per_fel, ordine: i,
        per_valoare: ['zile', 'luni', 'ani', 'km'].includes(o.per_fel) ? Number(o.per_valoare) || 1 : null,
        per_luni_alt: o.per_fel === 'km' && o.per_luni_alt ? Number(o.per_luni_alt) : null,
        per_camp: o.per_fel === 'camp' ? o.per_camp || null : null,
        alerta1: Number(o.alerta1) || 30, alerta2: Number(o.alerta2) || 7,
      }
      const r = o.id ? await supabase.from('adm_reg_oblig_tip').update(po).eq('id', o.id) : await supabase.from('adm_reg_oblig_tip').insert(po)
      if (r.error) { setLucru(false); return setEroare(mesajEroare(r.error)) }
    }
    setLucru(false)
    onSalvat(t.id)
  }

  async function sterge() {
    if (!window.confirm(`Ștergi tipul „${tip.nume}”?`)) return
    const { error } = await supabase.from('adm_reg_tipuri').delete().eq('id', tip.id)
    if (error) return setEroare(mesajEroare(error))
    onSters()
  }

  return (
    <Card className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Camp eticheta="Numele tipului"><input className={INPUT} value={f.nume} onChange={(e) => setF((x) => ({ ...x, nume: e.target.value }))} maxLength={120} /></Camp>
        <Camp eticheta="Categorie">
          <Alegere className={INPUT} value={f.categorie_id} onChange={(e) => setF((x) => ({ ...x, categorie_id: e.target.value }))}>
            {categorii.map((c) => <option key={c.id} value={c.id}>{c.nume}</option>)}
          </Alegere>
        </Camp>
        <div className="text-xs text-[#6B6E75]">
          <span className="mb-1.5 block font-medium">Ce fel de element e</span>
          <div className="flex gap-1">
            {[['echipament', 'Echipament'], ['contract', 'Contract / abonament']].map(([k, n]) => (
              <button key={k} type="button" aria-pressed={f.fel === k} onClick={() => setF((x) => ({ ...x, fel: k }))}
                className={`min-h-[36px] flex-1 rounded-[7px] border px-2 text-[13px] ${f.fel === k ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#DFE0E3] bg-white text-[#44464B]'}`}>{n}</button>
            ))}
          </div>
        </div>
      </div>
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.are_conturi} onChange={(e) => setF((x) => ({ ...x, are_conturi: e.target.checked }))} /> Are conturi pentru angajați (e-mail, platforme): apare lista de conturi și intră în lichidare</label>

      <section>
        <h3 className="text-[15px] font-medium">Câmpurile acestui tip</h3>
        <p className="mb-2 text-xs text-[#6B6E75]">Ce completezi la fiecare element. Numele, locația, cine răspunde, firma și notele există la toate tipurile.</p>
        <div className="space-y-2">
          {campuri.map((c, i) => (
            <div key={c.cheie || `nou${i}`} className="flex flex-wrap items-center gap-2">
              <input className={`${INPUT} !w-auto flex-[2_1_180px]`} value={c.eticheta || ''} onChange={(e) => setCamp(i, 'eticheta', e.target.value)} placeholder="Numele câmpului" aria-label="Numele câmpului" maxLength={80} />
              <Alegere className={`${INPUT} sm:!w-44`} value={c.fel || 'text'} onChange={(e) => setCamp(i, 'fel', e.target.value)} aria-label="Felul câmpului">
                {FELURI_CAMP.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </Alegere>
              {c.fel === 'lista' && <input className={`${INPUT} !w-auto flex-[2_1_160px]`} value={c.optiuniText ?? (c.optiuni || []).join(', ')} onChange={(e) => setCamp(i, 'optiuniText', e.target.value)} placeholder="opțiuni, separate prin virgulă" aria-label="Opțiuni" />}
              <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={!!c.obligatoriu} onChange={(e) => setCamp(i, 'obligatoriu', e.target.checked)} /> obligatoriu</label>
              <button type="button" aria-label="Scoate câmpul" onClick={() => setCampuri((cs) => cs.filter((_, j) => j !== i))} className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#6B6E75] hover:bg-[#F4F4F5]">×</button>
            </div>
          ))}
        </div>
        <Btn variant="small" className="mt-2" onClick={() => setCampuri((cs) => [...cs, { eticheta: '', fel: 'text', obligatoriu: false }])}>+ Adaugă câmp</Btn>
      </section>

      <section>
        <h3 className="text-[15px] font-medium">Obligații tip</h3>
        <p className="mb-2 text-xs text-[#6B6E75]">Se pun singure la fiecare element nou de acest tip. La un element anume le poți schimba. Alertele: cu câte zile înainte (două praguri).</p>
        <div className="space-y-2">
          {obligatii.map((o, i) => (
            <div key={o.id || `n${i}`} className="flex flex-wrap items-center gap-2">
              <input className={`${INPUT} !w-auto flex-[2_1_160px]`} value={o.nume || ''} onChange={(e) => setObl(i, 'nume', e.target.value)} placeholder="ex. Verificare anuală" aria-label="Obligație" maxLength={120} />
              <Alegere className={`${INPUT} sm:!w-52`} value={o.per_fel || 'ani'} onChange={(e) => setObl(i, 'per_fel', e.target.value)} aria-label="Când se repetă">
                {FELURI_PERIOADA.filter(([k]) => k !== 'camp' || campuriData.length).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </Alegere>
              {['zile', 'luni', 'ani', 'km'].includes(o.per_fel || 'ani') && <input className={`${INPUT} sm:!w-24`} type="number" min="1" value={o.per_valoare ?? 1} onChange={(e) => setObl(i, 'per_valoare', e.target.value)} aria-label="Valoarea" />}
              {o.per_fel === 'km' && <input className={`${INPUT} sm:!w-28`} type="number" min="1" value={o.per_luni_alt ?? ''} onChange={(e) => setObl(i, 'per_luni_alt', e.target.value)} placeholder="sau luni" aria-label="Sau după câte luni" />}
              {o.per_fel === 'camp' && (
                <Alegere className={`${INPUT} sm:!w-44`} value={o.per_camp || ''} onChange={(e) => setObl(i, 'per_camp', e.target.value)} aria-label="Câmpul cu data">
                  <option value="">Câmpul cu data…</option>
                  {campuriData.map((c) => <option key={c.cheie || c.eticheta} value={c.cheie || cheieDin(c.eticheta)}>{c.eticheta}</option>)}
                </Alegere>
              )}
              <input className={`${INPUT} sm:!w-16`} type="number" min="1" value={o.alerta1 ?? 30} onChange={(e) => setObl(i, 'alerta1', e.target.value)} aria-label="Prima alertă, zile" />
              <input className={`${INPUT} sm:!w-16`} type="number" min="0" value={o.alerta2 ?? 7} onChange={(e) => setObl(i, 'alerta2', e.target.value)} aria-label="A doua alertă, zile" />
              <button type="button" aria-label="Scoate obligația" onClick={() => { if (o.id) setSterse((s) => [...s, o.id]); setObligatii((os) => os.filter((_, j) => j !== i)) }} className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#6B6E75] hover:bg-[#F4F4F5]">×</button>
            </div>
          ))}
        </div>
        <Btn variant="small" className="mt-2" onClick={() => setObligatii((os) => [...os, { nume: '', per_fel: 'ani', per_valoare: 1, alerta1: 30, alerta2: 7 }])}>+ Adaugă obligație</Btn>
      </section>

      <Eroare>{eroare}</Eroare>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEEFF1] pt-4">
        <span className="text-xs text-[#6B6E75]">{tip ? `${folosiri} elemente folosesc acest tip. Un câmp nou apare și la ele, gol; obligațiile tip noi se pun doar la elementele noi.` : ''}</span>
        <div className="flex gap-2">
          {tip && folosiri === 0 && <Btn variant="danger" onClick={sterge}>Șterge tipul</Btn>}
          <Btn variant="primary" onClick={salveaza} disabled={lucru}>{lucru ? 'Se salvează…' : 'Salvează tipul'}</Btn>
        </div>
      </div>
    </Card>
  )
}
