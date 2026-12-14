import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { supabase } from '../../supabaseClient'
import { PRIORITATI, inputCls, labelCls, mesajEroare } from '../../lib/taskuri/ui'
import AngajatiPicker from './AngajatiPicker'
import EvenimentPicker from './EvenimentPicker'
import TagPicker, { normalizeazaTag } from './TagPicker'
import { Modal } from './Mici'
import CampuriSolicitare from './CampuriSolicitare'
import { COD_EV, construiestePerechi, locatieEveniment, titluAuto, valideazaCampuri } from '../../lib/taskuri/solicitari'
import { numeAfisat } from '../../lib/taskuri/persoane'
import DataInput from '@shared/DataInput'
import { ChecklistNou } from './Checklist'
import Alegere from '@shared/Alegere'

const TITLU_PRIORITATE = { mica: 'Mică', medie: 'Medie', mare: 'Mare' }

// Creare task nou. (Taskurile existente se modifică direct, din fereastra taskului sau din liste.)
// Tipul se alege direct sus (Operațional · De eveniment · Către Media); apar doar tipurile pe care ai voie să le creezi.
export default function TaskForm({ ctx, evenimentImplicit, initial = null, onClose, onSaved }) {
  const categoriiMedia = ctx.poateCreaSolicitare && !evenimentImplicit ? ctx.categoriiActive : []
  // în ordinea: Operațional, De eveniment, Media (primul permis devine implicit)
  const toateTipurile = [
    ...(ctx.poateOperational ? [{ k: 'operational', tip: 'operational', titlu: 'Operațional' }] : []),
    ...(ctx.poateEveniment ? [{ k: 'eveniment', tip: 'eveniment', titlu: 'De eveniment' }] : []),
    ...categoriiMedia.map((c) => ({ k: `cat:${c.id}`, tip: 'solicitare', categorie_id: c.id, titlu: c.nume, grup: 'media' })),
  ]

  const evenimenteAlegere = useMemo(
    () =>
      (ctx.admin ? ctx.evenimente : ctx.evenimenteMele)
        .filter((e) => ctx.comportament(e.id) !== 'anulat')
        .sort((a, b) => (a.data || '').localeCompare(b.data || '')),
    [ctx]
  )
  const grupuriAlegere = ctx.grupuri.filter((g) => g.activ && (ctx.admin || ctx.grupuriCoordonate.has(g.id)))
  const esteMembru = (grupId, angajatId) => ctx.membri.some((m) => m.grup_id === grupId && m.angajat_id === angajatId)

  // Cine poate fi responsabil la un task operațional: oricine (admin) sau membrii departamentelor tale / ai departamentului ales.
  const candidatiResponsabil = (tip, grupAles) => {
    let lista = ctx.angajatiCuAcces
    if (tip === 'operational' && !ctx.admin) {
      const ids = new Set(ctx.membri.filter((m) => (grupAles ? m.grup_id === grupAles : grupuriAlegere.some((g) => g.id === m.grup_id))).map((m) => m.angajat_id))
      lista = lista.filter((a) => ids.has(a.id))
    }
    return lista
  }
  const primulTip = toateTipurile[0]
  const responsabilImplicit = (tip) => (tip !== 'solicitare' && candidatiResponsabil(tip, '').some((a) => a.id === ctx.me.id) ? [ctx.me.id] : [])

  const [f, setF] = useState(() => ({
    tip: evenimentImplicit ? 'eveniment' : primulTip?.tip,
    categorie_id: !evenimentImplicit && primulTip?.categorie_id ? primulTip.categorie_id : '',
    valori: {},
    titluManual: !!initial?.titlu,
    titlu: initial?.titlu || '',
    descriere: '',
    eveniment_id: evenimentImplicit || '',
    grup_id: '', // alegere manuală a departamentului (altfel se deduce)
    grupManual: false,
    responsabil: primulTip?.tip === 'solicitare' && !evenimentImplicit ? [ctx.responsabiliCategorie(primulTip.categorie_id).find((r) => r.implicit)?.angajat_id].filter(Boolean) : responsabilImplicit(evenimentImplicit ? 'eveniment' : primulTip?.tip),
    colaboratori: [],
    termen: '',
    prioritate: 'medie',
    link_document: '',
    tag: '',
    pasi: [], // checklist (texte), salvat după crearea taskului
  }))
  const baza = useRef(JSON.stringify(f)).current
  const [schimbaGrup, setSchimbaGrup] = useState(false)
  const [detalii, setDetalii] = useState(false)
  const [meniuMedia, setMeniuMedia] = useState(false)
  const [mesajOk, setMesajOk] = useState('')
  const titluRef = useRef(null)
  const formRef = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))

  // --- taskuri Media (solicitări) ---
  const esteSolicitare = f.tip === 'solicitare'
  const categorie = esteSolicitare ? ctx.categMap[f.categorie_id] : null
  const campuri = useMemo(() => (esteSolicitare ? ctx.campuriCategorie(f.categorie_id) : []), [ctx, esteSolicitare, f.categorie_id])
  const evSolicitare = esteSolicitare && f.eveniment_id ? ctx.evMap[f.eveniment_id] : null
  const evenimenteSolicitare = useMemo(
    () => ctx.evenimente.filter((e) => ctx.comportament(e.id) !== 'anulat').sort((a, b) => (a.data || '').localeCompare(b.data || '')),
    [ctx]
  )
  const setValoare = (cheie, v) => setF((p) => ({ ...p, valori: { ...p.valori, [cheie]: v } }))
  // Schimbarea tipului păstrează titlul și câmpurile comune (termen, prioritate, descriere, tag...).
  const alegeTip = (t) => {
    setMeniuMedia(false)
    setF((p) => {
      const candidati = candidatiResponsabil(t.tip, p.grupManual ? p.grup_id : '')
      const pastreaza = p.responsabil.length > 0 && candidati.some((a) => a.id === p.responsabil[0]) && p.tip !== 'solicitare'
      return {
        ...p,
        tip: t.tip,
        categorie_id: t.categorie_id || '',
        valori: {},
        titluManual: p.titlu.trim() !== '',
        eveniment_id: t.tip === 'eveniment' || t.tip === 'solicitare' ? p.eveniment_id : '',
        // la Media, responsabilul implicit al categoriei vine precompletat; altfel rămâi tu (dacă ai voie)
        responsabil: t.tip === 'solicitare'
          ? [ctx.responsabiliCategorie(t.categorie_id).find((r) => r.implicit)?.angajat_id].filter(Boolean)
          : pastreaza ? p.responsabil : responsabilImplicit(t.tip),
      }
    })
    setSchimbaGrup(false)
  }
  const responsabiliMedia = esteSolicitare ? ctx.responsabiliCategorie(f.categorie_id).map((r) => r.angajat_id) : []
  // câmpurile suplimentare ale tipului (la Media: ale categoriei; la Eveniment / Operațional: ale tipului)
  const campuriTip = useMemo(() => {
    const idCateg = esteSolicitare ? f.categorie_id : ctx.categorieTip(f.tip)?.id
    return idCateg ? ctx.campuriCategorie(idCateg) : []
  }, [ctx, esteSolicitare, f.tip, f.categorie_id])
  // La alegerea evenimentului se preiau data, ora și locul în câmpurile care le au (rămân editabile)
  const alegeEvenimentSolicitare = (id) =>
    setF((p) => {
      const ev = id ? ctx.evMap[id] : null
      const valori = { ...p.valori }
      const are = (cheie) => campuri.some((c) => c.cheie === cheie && c.activ)
      if (ev) {
        if (are('data_filmarii') && ev.data) valori.data_filmarii = ev.data
        if (are('ora_inceput') && ev.ora_inceput) valori.ora_inceput = ev.ora_inceput.slice(0, 5)
        if (are('ora_sfarsit') && ev.ora_sfarsit) valori.ora_sfarsit = ev.ora_sfarsit.slice(0, 5)
        if (are('locatie') && locatieEveniment(ev)) valori.locatie = COD_EV
      } else if (valori.locatie === COD_EV) delete valori.locatie
      return { ...p, eveniment_id: id, valori }
    })
  // titlul se generează singur până îl modifici tu
  const titluSugerat = esteSolicitare ? titluAuto(campuri, f.valori, ctx, evSolicitare, categorie) : ''
  useEffect(() => {
    if (esteSolicitare && !f.titluManual) setF((p) => (p.titlu === titluSugerat ? p : { ...p, titlu: titluSugerat }))
  }, [esteSolicitare, f.titluManual, titluSugerat])

  // Departamentul unui task operațional se deduce: din responsabil (dacă e într-un singur departament al tău),
  // altfel din departamentul comun cu tine; dacă rămân mai multe variante, îl alegi tu.
  const grupDedus = useMemo(() => {
    const resp = f.responsabil[0]
    const alePersoanei = resp ? grupuriAlegere.filter((g) => esteMembru(g.id, resp)) : []
    if (alePersoanei.length === 1) return { id: alePersoanei[0].id, sursa: resp === ctx.me.id ? 'departamentul tău' : 'din responsabil' }
    if (alePersoanei.length > 1) {
      const comune = alePersoanei.filter((g) => esteMembru(g.id, ctx.me.id))
      return comune.length === 1 ? { id: comune[0].id, sursa: 'departamentul tău' } : { id: '', ambiguu: true }
    }
    if (!resp && grupuriAlegere.length === 1) return { id: grupuriAlegere[0].id, sursa: 'singurul tău departament' }
    return { id: '', ambiguu: false }
  }, [f.responsabil, grupuriAlegere]) // eslint-disable-line react-hooks/exhaustive-deps
  const grupEfectiv = f.tip === 'operational' ? (f.grupManual ? f.grup_id : grupDedus.id) : ''
  const optiuniResponsabil = useMemo(() => candidatiResponsabil(f.tip, f.grupManual ? f.grup_id : ''), [ctx, f.tip, f.grupManual, f.grup_id]) // eslint-disable-line react-hooks/exhaustive-deps
  const optiuniSelect = useMemo(() => {
    const eu = optiuniResponsabil.find((a) => a.id === ctx.me.id)
    const altii = optiuniResponsabil.filter((a) => a.id !== ctx.me.id).sort((a, b) => (a.nume_complet || '').localeCompare(b.nume_complet || '', 'ro'))
    return [...(eu ? [{ id: eu.id, nume: `Eu (${numeAfisat(eu.nume_complet)})` }] : []), ...altii.map((a) => ({ id: a.id, nume: a.nume_complet }))]
  }, [optiuniResponsabil, ctx.me.id])

  // câmpurile de bază ale tipului ales, cu setările din Setări taskuri › Structură task (etichetă, obligatoriu, în formular)
  const campuriBaza = useMemo(() => {
    const idCateg = esteSolicitare ? f.categorie_id : ctx.categorieTip(f.tip)?.id
    return Object.fromEntries(ctx.campuriBaza(f.tip, idCateg).map((c) => [c.cheie, c]))
  }, [ctx, esteSolicitare, f.tip, f.categorie_id])
  const vizibil = (cheie) => !!campuriBaza[cheie]?.vizibil
  const et = (cheie) => `${campuriBaza[cheie]?.eticheta || cheie}${campuriBaza[cheie]?.obligatoriu ? ' *' : ''}`
  const etOptional = (cheie) => (campuriBaza[cheie]?.obligatoriu ? et(cheie) : `${campuriBaza[cheie]?.eticheta || cheie} (opțional)`)
  const prioritatiActive = useMemo(() => PRIORITATI.filter((p) => campuriBaza.prioritate?.optiuni?.find((o) => o.cod === p.cod)?.activ !== false), [campuriBaza])
  useEffect(() => {
    // dacă prioritatea aleasă a fost scoasă din formularul acestui tip, se alege prima disponibilă
    if (prioritatiActive.length && !prioritatiActive.some((p) => p.cod === f.prioritate)) setF((p) => ({ ...p, prioritate: prioritatiActive.find((x) => x.cod === 'medie')?.cod || prioritatiActive[0].cod }))
  }, [prioritatiActive, f.prioritate])
  // câmpurile de bază obligatorii care nu sunt completate (mesajul de eroare)
  const lipsaBaza = () => {
    const goale = {
      responsabil: !f.responsabil[0], termen: !f.termen, descriere: !f.descriere.trim(), tag: !f.tag.trim(),
      link_document: !f.link_document.trim(), colaboratori: f.colaboratori.length === 0, eveniment: !f.eveniment_id,
    }
    const c = Object.values(campuriBaza).find((x) => x.obligatoriu && !x.obligatoriuBlocat && goale[x.cheie])
    return c ? `Completează „${c.eticheta}”.` : ''
  }

  // ce conține „Mai multe detalii” (textul de lângă buton)
  const campuriDetalii = ['tag', 'descriere', 'checklist', 'link_document', 'colaboratori'].filter(vizibil).map((k) => campuriBaza[k].eticheta.toLowerCase()).join(', ')
  // câmpurile obligatorii din „Mai multe detalii" îl țin deschis
  const DIN_DETALII = ['tag', 'descriere', 'link_document', 'colaboratori']
  const arePeDetalii = !esteSolicitare && (campuriTip.some((c) => c.activ && c.obligatoriu) || DIN_DETALII.some((k) => campuriBaza[k]?.obligatoriu))
  const detaliiDeschise = detalii || arePeDetalii
  const murdar = JSON.stringify(f) !== baza || !!initial?.titlu
  const inchideCuConfirmare = () => {
    if (murdar && !window.confirm('Renunți la taskul nou? Ce ai completat se pierde.')) return
    onClose()
  }

  // altul = „Salvează și adaugă altul": după salvare formularul rămâne deschis, cu titlul și descrierea goale.
  async function salveaza(e, altul = false) {
    e?.preventDefault()
    setError('')
    setMesajOk('')
    if (!f.titlu.trim()) return setError('Scrie titlul taskului.')
    if (esteSolicitare) {
      const eroareCampuri = valideazaCampuri(campuri, f.valori)
      if (eroareCampuri) return setError(eroareCampuri)
      if (!f.responsabil[0]) return setError(responsabiliMedia.length ? 'Alege responsabilul.' : 'Nu e setat niciun responsabil pentru această categorie. Adminul îl setează în Setări → Structură task.')
      if (!f.termen) return setError('Alege termenul (data limită).')
      if (!f.descriere.trim()) return setError('Scrie descrierea.')
      const lipsa = lipsaBaza()
      if (lipsa) return setError(lipsa)
      setBusy(true)
      const { error: errS } = await supabase.from('tsk_taskuri').insert({
        tip: 'solicitare',
        titlu: f.titlu.trim(),
        descriere: f.descriere.trim(),
        termen: f.termen,
        prioritate: f.prioritate,
        categorie_id: categorie.id,
        responsabil_id: f.responsabil[0],
        eveniment_id: f.eveniment_id || null,
        date_campuri: construiestePerechi(campuri, f.valori, ctx, evSolicitare),
        creat_de: ctx.me.id,
      })
      setBusy(false)
      if (errS) return setError(mesajEroare(errS))
      return onSaved()
    }
    const eroareCampuri2 = valideazaCampuri(campuriTip, f.valori)
    if (eroareCampuri2) { setDetalii(true); return setError(eroareCampuri2) }
    if (f.tip === 'eveniment' && !f.eveniment_id) return setError('Alege evenimentul.')
    const lipsa = lipsaBaza()
    if (lipsa) { if (DIN_DETALII.some((k) => campuriBaza[k]?.obligatoriu)) setDetalii(true); return setError(lipsa) }
    if (f.tip === 'operational' && !grupEfectiv && !ctx.admin) return setError('Alege departamentul.')
    if (f.tip === 'operational' && !ctx.admin && f.responsabil[0] && grupEfectiv && !esteMembru(grupEfectiv, f.responsabil[0])) return setError('Responsabilul nu face parte din departamentul ales.')
    if (f.link_document.trim() && !/^https?:\/\/\S+$/i.test(f.link_document.trim())) {
      setDetalii(true)
      return setError('Linkul trebuie să înceapă cu http:// sau https://.')
    }
    const { tag: tagFinal, eroare: eroareTag } = normalizeazaTag(ctx, f.tag)
    if (eroareTag) { setDetalii(true); return setError(eroareTag) }
    setBusy(true)
    const date = {
      titlu: f.titlu.trim(),
      descriere: f.descriere.trim() || null,
      responsabil_id: f.responsabil[0] || null,
      termen: f.termen || null,
      prioritate: f.prioritate,
      link_document: f.link_document.trim() || null,
      tag: tagFinal || null,
      date_campuri: construiestePerechi(campuriTip, f.valori, ctx, null),
      ...(f.tip === 'operational' ? { grup_id: grupEfectiv || null } : {}),
    }
    const { data, error: err } = await supabase
      .from('tsk_taskuri')
      .insert({ ...date, tip: f.tip, eveniment_id: f.tip === 'eveniment' ? f.eveniment_id : null, creat_de: ctx.me.id })
      .select('id')
      .single()
    if (err) { setBusy(false); return setError(mesajEroare(err)) }
    const id = data.id

    // colaboratori
    if (f.colaboratori.length) {
      const { error: err2 } = await supabase.from('tsk_colaboratori').insert(f.colaboratori.map((angajat_id) => ({ task_id: id, angajat_id })))
      if (err2) { setBusy(false); await onSaved(); return setError('Taskul s-a salvat, dar colaboratorii nu: ' + mesajEroare(err2, 'eroare necunoscută')) }
    }
    // checklist
    if (f.pasi.length) {
      const { error: err3 } = await supabase.from('tsk_task_pasi').insert(f.pasi.map((text, i) => ({ task_id: id, text, ordine: i + 1 })))
      if (err3) { setBusy(false); await onSaved(); return setError('Taskul s-a salvat, dar checklistul nu: ' + mesajEroare(err3, 'eroare necunoscută')) }
    }
    if (altul) {
      await ctx.reload()
      setBusy(false)
      setMesajOk(`Taskul „${date.titlu.length > 50 ? `${date.titlu.slice(0, 50)}…` : date.titlu}" a fost salvat. Poți adăuga altul.`)
      setF((p) => ({ ...p, titlu: '', descriere: '', link_document: '', pasi: [], titluManual: false }))
      setTimeout(() => titluRef.current?.focus(), 0)
      return
    }
    setBusy(false)
    await onSaved()
  }

  if (toateTipurile.length === 0) {
    return (
      <Modal titlu="Task nou" onClose={onClose}>
        <p className="text-sm text-slate-600">Nu poți crea taskuri: nu ești PM la niciun eveniment și nici coordonator de departament.</p>
      </Modal>
    )
  }

  const curent = toateTipurile.find((t) => t.tip === f.tip && (t.tip !== 'solicitare' || t.categorie_id === f.categorie_id))
  const pastila = (activ) => `inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] ${activ ? 'border-[#26282D] bg-[#26282D] text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5]'}`
  const tipuriDirecte = toateTipurile.filter((t) => t.tip !== 'solicitare')
  const tipuriMedia = toateTipurile.filter((t) => t.tip === 'solicitare')
  const mediaActiv = f.tip === 'solicitare'

  const selectorTip = toateTipurile.length > 1 && !evenimentImplicit && (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tipul taskului">
      {tipuriDirecte.map((t) => (
        <button key={t.k} type="button" aria-pressed={curent?.k === t.k} onClick={() => alegeTip(t)} className={pastila(curent?.k === t.k)}>{t.titlu}</button>
      ))}
      {tipuriMedia.length === 1 && (
        <button type="button" aria-pressed={mediaActiv} onClick={() => alegeTip(tipuriMedia[0])} className={pastila(mediaActiv)}>Către Media · {tipuriMedia[0].titlu}</button>
      )}
      {tipuriMedia.length > 1 && (
        <div className="relative">
          <button type="button" aria-haspopup="menu" aria-expanded={meniuMedia} onClick={() => setMeniuMedia((v) => !v)} className={pastila(mediaActiv)}>
            {mediaActiv ? `Către Media · ${curent?.titlu}` : 'Către Media'} <ChevronDown size={14} aria-hidden="true" />
          </button>
          {meniuMedia && (
            <div role="menu" className="absolute left-0 top-full z-20 mt-1 w-48 rounded-xl border border-[#E5E6E8] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.12)]">
              {tipuriMedia.map((t) => (
                <button key={t.k} type="button" role="menuitem" onClick={() => alegeTip(t)} className="flex min-h-[36px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] hover:bg-[#F4F4F5]">{t.titlu}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )

  const campTitlu = (
    <div>
      <label htmlFor="tsk-titlu" className={labelCls}>{et('titlu')}</label>
      <input
        id="tsk-titlu"
        ref={titluRef}
        autoFocus
        maxLength={200}
        placeholder={esteSolicitare ? 'Se completează singur din ce alegi mai jos' : 'Ce trebuie făcut?'}
        className="w-full rounded-[8px] border border-[#DFE0E3] bg-white px-3 py-2.5 text-[17px] text-[#26282D] placeholder:text-[#A0A3AA] focus:border-[#26282D] focus:outline-none"
        value={f.titlu}
        onChange={(e) => setF((p) => ({ ...p, titlu: e.target.value, titluManual: true }))}
      />
      {esteSolicitare && <p className="mt-1 text-xs text-slate-400">Generat automat din ce ai ales; îl poți modifica.</p>}
    </div>
  )

  const priorități = vizibil('prioritate') && prioritatiActive.length > 1 && (
    <div>
      <span className={labelCls} id="lbl-prio">{et('prioritate')}</span>
      <div role="radiogroup" aria-labelledby="lbl-prio" className="inline-flex overflow-hidden rounded-[8px] border border-[#DFE0E3]">
        {prioritatiActive.slice().reverse().map((p) => (
          <button key={p.cod} type="button" role="radio" aria-checked={f.prioritate === p.cod} onClick={() => set('prioritate', p.cod)} className={`min-h-[38px] px-3.5 text-[13px] ${f.prioritate === p.cod ? 'bg-[#EEEFF1] font-medium text-[#26282D]' : 'bg-white text-[#6B6E75] hover:bg-[#F8F8F9]'}`}>{TITLU_PRIORITATE[p.cod]}</button>
        ))}
      </div>
    </div>
  )

  const campTermen = vizibil('termen') && (
    <div>
      <label className={labelCls}>{et('termen')}</label>
      <DataInput className={inputCls} value={f.termen} onChange={(e) => set('termen', e.target.value)} />
    </div>
  )

  return (
    <Modal titlu="Task nou" onClose={inchideCuConfirmare} lat="max-w-2xl">
      <form ref={formRef} onSubmit={(e) => salveaza(e, false)} className="space-y-4">
        {selectorTip}
        {mesajOk && <p role="status" className="rounded-lg bg-[#EAF6F0] px-3 py-2 text-[13px] text-[#1F6E4A]">{mesajOk}</p>}
        {campTitlu}

        {esteSolicitare ? (
          <>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div>
                <label className={labelCls}>{et('responsabil')}</label>
                {responsabiliMedia.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Nu e setat niciun responsabil pentru această categorie. Adminul îl setează în Setări → Structură task.</p>
                ) : (
                  <Alegere className={inputCls} value={f.responsabil[0] || ''} onChange={(e) => set('responsabil', e.target.value ? [e.target.value] : [])}>
                    <option value="">— alege responsabilul —</option>
                    {responsabiliMedia.map((id) => <option key={id} value={id}>{ctx.nume(id)}</option>)}
                  </Alegere>
                )}
              </div>
              {campTermen}
            </div>
            {priorități}
            {vizibil('eveniment') && <div>
              <label className={labelCls}>{campuriBaza.eveniment?.obligatoriu ? et('eveniment') : `${et('eveniment')} (opțional)`}</label>
              <EvenimentPicker evenimente={evenimenteSolicitare} ctx={ctx} valoare={f.eveniment_id} onChange={alegeEvenimentSolicitare} />
              <p className="mt-1 text-xs text-slate-400">Dacă alegi un eveniment, data, ora și locul se completează singure. Taskul Media nu blochează finalizarea evenimentului.</p>
            </div>}
            <CampuriSolicitare campuri={campuri} valori={f.valori} setValoare={setValoare} ctx={ctx} eveniment={evSolicitare} />
            <div>
              <label className={labelCls}>{et('descriere')}</label>
              <textarea className={inputCls} rows={3} maxLength={4000} value={f.descriere} onChange={(e) => set('descriere', e.target.value)} />
            </div>
            <p className="text-xs text-slate-500">Deschis de: <b className="text-slate-700">{ctx.me.nume_complet}</b>. După salvare, titlul, descrierea, termenul, prioritatea și câmpurile se blochează; orice schimbare se cere prin comentariu.</p>
          </>
        ) : (
          <>
            {(vizibil('responsabil') || vizibil('termen')) && (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              {vizibil('responsabil') && (
              <div>
                <label className={labelCls}>{et('responsabil')}</label>
                <Alegere className={inputCls} value={f.responsabil[0] || ''} onChange={(e) => set('responsabil', e.target.value ? [e.target.value] : [])}>
                  <option value="">{campuriBaza.responsabil?.obligatoriu ? '— alege responsabilul —' : '— fără responsabil —'}</option>
                  {optiuniSelect.map((a) => <option key={a.id} value={a.id}>{a.nume}</option>)}
                </Alegere>
              </div>
              )}
              {campTermen}
            </div>
            )}
            {priorități}

            {f.tip === 'eveniment' ? (
              <div>
                <label className={labelCls}>{et('eveniment')}</label>
                <EvenimentPicker evenimente={evenimenteAlegere} ctx={ctx} valoare={f.eveniment_id} dezactivat={!!evenimentImplicit} onChange={(v) => set('eveniment_id', v)} />
              </div>
            ) : (
              <div className="text-[13px] text-[#44464B]">
                {grupEfectiv && !schimbaGrup ? (
                  <p>
                    Departament: <b className="font-medium text-[#26282D]">{ctx.grupMap?.[grupEfectiv]?.nume}</b>
                    <span className="text-[#6B6E75]"> ({f.grupManual ? 'ales de tine' : grupDedus.sursa})</span>
                    {' · '}<button type="button" onClick={() => setSchimbaGrup(true)} className="font-medium text-[#876B44] hover:underline">schimbă</button>
                  </p>
                ) : (ctx.admin && !grupEfectiv && !schimbaGrup && !grupDedus.ambiguu) ? (
                  <p>Departament: <span className="text-[#6B6E75]">niciunul</span>{' · '}<button type="button" onClick={() => setSchimbaGrup(true)} className="font-medium text-[#876B44] hover:underline">alege</button></p>
                ) : (
                  <div>
                    <label className={labelCls}>Departament {ctx.admin ? '(opțional)' : '*'}{grupDedus.ambiguu && !f.grupManual ? ' — responsabilul e în mai multe, alege unul' : ''}</label>
                    <Alegere className={inputCls} value={grupEfectiv} onChange={(e) => { setF((p) => ({ ...p, grup_id: e.target.value, grupManual: true })); if (e.target.value || ctx.admin) setSchimbaGrup(false) }}>
                      <option value="">{ctx.admin ? '— fără departament —' : '— alege departamentul —'}</option>
                      {grupuriAlegere.map((g) => <option key={g.id} value={g.id}>{g.nume}</option>)}
                    </Alegere>
                  </div>
                )}
              </div>
            )}

            <div>
              <button type="button" aria-expanded={detaliiDeschise} onClick={() => setDetalii((v) => !v)} className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#44464B] hover:text-[#26282D]">
                <span aria-hidden="true" className="text-[#767A82]">{detaliiDeschise ? '▾' : '▸'}</span> Mai multe detalii
                {campuriDetalii && <span className="hidden font-normal text-[#767A82] sm:inline">· {campuriDetalii}</span>}
              </button>
              {detaliiDeschise && (
                <div className="mt-3 space-y-4 rounded-[10px] border border-[#ECEDEF] bg-[#FBFBFC] p-3.5">
                  {vizibil('tag') && (
                  <div>
                    <label className={labelCls}>{etOptional('tag')}</label>
                    <TagPicker ctx={ctx} valoare={f.tag} onChange={(v) => set('tag', v)} />
                    <p className="mt-1 text-xs text-slate-400">Categoria taskului (ex. Comunicare, Organizare). Alegi din listă sau creezi unul nou; nu se creează dubluri.</p>
                  </div>
                  )}
                  {vizibil('descriere') && (
                  <div>
                    <label className={labelCls}>{et('descriere')}</label>
                    <textarea className={inputCls} rows={3} value={f.descriere} onChange={(e) => set('descriere', e.target.value)} />
                  </div>
                  )}
                  {vizibil('checklist') && <ChecklistNou pasi={f.pasi} setPasi={(v) => set('pasi', v)} eticheta={campuriBaza.checklist.eticheta} />}
                  {vizibil('link_document') && (
                  <div>
                    <label className={labelCls}>{etOptional('link_document')}</label>
                    <input className={inputCls} placeholder="https://…" value={f.link_document} onChange={(e) => set('link_document', e.target.value)} />
                  </div>
                  )}
                  <CampuriSolicitare campuri={campuriTip} valori={f.valori} setValoare={setValoare} ctx={ctx} eveniment={null} />
                  {vizibil('colaboratori') && (
                  <div>
                    <label className={labelCls}>{etOptional('colaboratori')}</label>
                    <AngajatiPicker angajati={ctx.angajatiCuAcces.filter((a) => a.id !== f.responsabil[0])} valoare={f.colaboratori} onChange={(v) => set('colaboratori', v)} />
                  </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#ECEDEF] pt-3">
          <span className="mr-auto hidden text-xs text-[#767A82] sm:inline">Enter salvează · Esc închide</span>
          <button type="button" onClick={inchideCuConfirmare} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Renunță</button>
          {!esteSolicitare && (
            <button type="button" disabled={busy} onClick={() => { if (formRef.current && !formRef.current.reportValidity()) return; salveaza(null, true) }} className="rounded-lg border border-[#DFE0E3] bg-white px-4 py-2 text-sm text-[#26282D] hover:bg-[#F4F4F5] disabled:opacity-50">Salvează și adaugă altul</button>
          )}
          <button type="submit" disabled={busy} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50">
            {busy ? 'Se salvează…' : 'Salvează'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
