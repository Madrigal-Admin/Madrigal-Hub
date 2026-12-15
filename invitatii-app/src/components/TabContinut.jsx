import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { fetchAll } from '../lib/fetchAll'
import { mesajEroare, numeComplet } from '../lib/format'
import { useProfil } from '../lib/useProfil'
import { Btn, Pill } from './ui'
import Alegere from '@shared/Alegere'
import { CAMPURI, MESAJ_IMPLICIT, SUBIECT_IMPLICIT, adrese, areMesajPersonalizat, construiesteEmail, profilEfectiv, valori } from '@shared/emailInvitatie'

const INPUT = 'w-full rounded-[7px] border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent'
const PERSOANA_EXEMPLU = { titlu: 'doamna', prenume: 'Maria', nume: 'Ionescu', institutie: 'Instituția Exemplu', functie: 'Director', email: 'exemplu@adresa.ro' }

// Pasul 2: mesajul. Subiectul și textul se scriu o singură dată, cu câmpuri {{…}} care se completează diferit pentru fiecare persoană.
export default function TabContinut({ eveniment, inchis, onContinua, onInapoi }) {
  const profil = useProfil(eveniment.id)
  if (profil === undefined) return <p className="text-sm text-slate-400">Se încarcă…</p>
  return <Editor eveniment={eveniment} inchis={inchis} profil={profil} onContinua={onContinua} onInapoi={onInapoi} />
}

function Editor({ eveniment, inchis, profil, onContinua, onInapoi }) {
  const [subiect, setSubiect] = useState(profil?.subiect_email || SUBIECT_IMPLICIT)
  const [mesaj, setMesaj] = useState(profil?.mesaj_intro || MESAJ_IMPLICIT)
  const [afisUrl, setAfisUrl] = useState(profil?.afis_url || '')
  const [uploading, setUploading] = useState(false)
  const [stareSalvare, setStareSalvare] = useState('') // '' | 'se salvează' | 'salvat'
  const [error, setError] = useState('')
  const [invitati, setInvitati] = useState([])
  const [indexPrevizualizare, setIndexPrevizualizare] = useState(0)
  // Editarea mesajului pentru o singură persoană: null = nu se editează; altfel { subiect, mesaj } = textul din formular
  const [editare, setEditare] = useState(null)
  const [salveazaPersoana, setSalveazaPersoana] = useState(false)
  const [eroarePersoana, setEroarePersoana] = useState('')
  const campActiv = useRef('mesaj') // 'subiect' | 'mesaj' | 'p_subiect' | 'p_mesaj'
  const refSubiect = useRef(null)
  const refMesaj = useRef(null)
  const refPSubiect = useRef(null)
  const refPMesaj = useRef(null)

  // Auto-salvare: la 0,8 secunde după ultima modificare și, dacă pleci de pe pas înainte, la ieșire.
  const curent = useRef({ subiect, mesaj, afisUrl })
  const modificat = useRef(false)
  const timer = useRef(null)
  curent.current = { subiect, mesaj, afisUrl }

  async function salveaza() {
    clearTimeout(timer.current)
    if (!modificat.current) return true
    modificat.current = false
    setStareSalvare('se salvează')
    const c = curent.current
    const { error: eroare } = await supabase.from('invitatii_profil_eveniment').upsert({
      eveniment_id: eveniment.id,
      subiect_email: c.subiect.trim() || null,
      mesaj_intro: c.mesaj.trim() || null,
      afis_url: c.afisUrl.split('?')[0] || null,
    })
    if (eroare) {
      modificat.current = true
      setError(mesajEroare(eroare))
      setStareSalvare('')
      return false
    }
    setError('')
    setStareSalvare('salvat')
    return true
  }
  const salveazaRef = useRef(salveaza)
  salveazaRef.current = salveaza

  function marcheazaModificat() {
    modificat.current = true
    setStareSalvare('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => salveazaRef.current(), 800)
  }

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      if (modificat.current) salveazaRef.current()
    },
    []
  )

  // Persoanele invitate: pentru previzualizarea pe persoană
  useEffect(() => {
    let anulat = false
    fetchAll((a, b) =>
      supabase
        .from('invitatii')
        .select('id, subiect_personalizat, mesaj_personalizat, persoane(nume, prenume, titlu, email, email_secundar, institutie, functie)')
        .eq('eveniment_id', eveniment.id)
        .eq('sursa', 'trimitere')
        .order('id')
        .range(a, b)
    ).then(({ data }) => {
      if (!anulat) setInvitati((data || []).filter((i) => i.persoane))
    })
    return () => {
      anulat = true
    }
  }, [eveniment.id])

  // Câmpul în care se inserează: al șablonului comun sau (în timpul editării unei persoane) al formularului ei
  function insereaza(cod) {
    const camp = editare ? (campActiv.current === 'p_subiect' ? 'p_subiect' : 'p_mesaj') : campActiv.current === 'subiect' ? 'subiect' : 'mesaj'
    const el = { subiect: refSubiect, mesaj: refMesaj, p_subiect: refPSubiect, p_mesaj: refPMesaj }[camp].current
    const text = `{{${cod}}}`
    const valoare = { subiect, mesaj, p_subiect: editare?.subiect ?? '', p_mesaj: editare?.mesaj ?? '' }[camp]
    const de = el?.selectionStart ?? valoare.length
    const pana = el?.selectionEnd ?? valoare.length
    const nou = valoare.slice(0, de) + text + valoare.slice(pana)
    if (camp === 'subiect') setSubiect(nou)
    else if (camp === 'mesaj') setMesaj(nou)
    else setEditare((e) => ({ ...e, [camp === 'p_subiect' ? 'subiect' : 'mesaj']: nou }))
    if (camp === 'subiect' || camp === 'mesaj') marcheazaModificat()
    setTimeout(() => {
      el?.focus()
      el?.setSelectionRange(de + text.length, de + text.length)
    }, 0)
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Afișul trebuie să fie JPEG sau PNG.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Afișul depășește 5 MB. Alege o imagine mai mică.')
      return
    }
    setUploading(true)
    setError('')
    const ext = file.type === 'image/png' ? 'png' : 'jpg'
    const path = `${eveniment.id}.${ext}`
    const { error: uploadError } = await supabase.storage.from('afise').upload(path, file, { upsert: true })
    setUploading(false)
    if (uploadError) {
      setError('Nu am putut încărca afișul. Folosește o imagine JPEG sau PNG de maximum 5 MB.')
      return
    }
    const { data } = supabase.storage.from('afise').getPublicUrl(path)
    setAfisUrl(`${data.publicUrl}?v=${Date.now()}`)
    marcheazaModificat()
  }

  async function continua() {
    if (await salveaza()) onContinua()
  }

  // Previzualizarea: exact e-mailul care ar pleca, pentru persoana aleasă
  const exemplu = invitati.length === 0
  const invitatieAleasa = exemplu ? null : invitati[Math.min(indexPrevizualizare, invitati.length - 1)]
  const persoanaAleasa = exemplu ? PERSOANA_EXEMPLU : invitatieAleasa.persoane
  const personalizat = areMesajPersonalizat(invitatieAleasa)
  const previzualizare = useMemo(() => {
    const val = valori(persoanaAleasa, eveniment)
    const sablon = { subiect_email: subiect, mesaj_intro: mesaj, afis_url: afisUrl.split('?')[0] }
    const { subiect: sub, html } = construiesteEmail({
      profil: profilEfectiv(sablon, invitatieAleasa),
      eveniment,
      val,
      linkParticip: '#',
      linkRefuz: '#',
      linkDezabonare: '#',
    })
    return { subiect: sub, html, adrese: adrese(persoanaAleasa), salut: val.salut }
  }, [persoanaAleasa, invitatieAleasa, eveniment, subiect, mesaj, afisUrl])

  const blocat = inchis

  // Mesajul doar pentru persoana aleasă: formularul pornește de la textul pe care îl primește acum (al ei sau șablonul)
  function pornesteEditarea() {
    const efectiv = profilEfectiv({ subiect_email: subiect, mesaj_intro: mesaj }, invitatieAleasa)
    setEroarePersoana('')
    campActiv.current = 'p_mesaj'
    setEditare({
      subiect: efectiv.subiect_email?.trim() ? efectiv.subiect_email : SUBIECT_IMPLICIT,
      mesaj: efectiv.mesaj_intro?.trim() ? efectiv.mesaj_intro : MESAJ_IMPLICIT,
    })
  }

  async function scrieIndividual(subiectNou, mesajNou) {
    setSalveazaPersoana(true)
    setEroarePersoana('')
    const { error: eroare } = await supabase
      .from('invitatii')
      .update({ subiect_personalizat: subiectNou, mesaj_personalizat: mesajNou })
      .eq('id', invitatieAleasa.id)
    setSalveazaPersoana(false)
    if (eroare) {
      setEroarePersoana(mesajEroare(eroare))
      return false
    }
    setInvitati((lista) => lista.map((i) => (i.id === invitatieAleasa.id ? { ...i, subiect_personalizat: subiectNou, mesaj_personalizat: mesajNou } : i)))
    setEditare(null)
    return true
  }

  // Dacă textul rămâne identic cu șablonul, persoana nu are nimic personalizat
  function salveazaIndividual() {
    const s = editare.subiect.trim()
    const m = editare.mesaj.trim()
    if (!s || !m) {
      setEroarePersoana('Subiectul și mesajul nu pot fi goale. Ca să folosești șablonul, apasă „Revino la șablonul comun”.')
      return
    }
    const identic = s === (subiect.trim() || SUBIECT_IMPLICIT) && m === (mesaj.trim() || MESAJ_IMPLICIT)
    scrieIndividual(identic ? null : s, identic ? null : m)
  }

  function revinLaSablon() {
    if (!confirm('Revii la șablonul comun? Textul scris doar pentru această persoană se șterge.')) return
    scrieIndividual(null, null)
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] font-medium text-slate-800">Pasul 2 · Mesajul</p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div>
            <label htmlFor="subiect" className="mb-1.5 block text-xs font-medium text-slate-600">Subiect e-mail</label>
            <input
              id="subiect"
              ref={refSubiect}
              value={subiect}
              onFocus={() => (campActiv.current = 'subiect')}
              onChange={(e) => { setSubiect(e.target.value); marcheazaModificat() }}
              disabled={blocat}
              className={INPUT}
            />
          </div>

          <div>
            <label htmlFor="mesaj" className="mb-1.5 block text-xs font-medium text-slate-600">Mesaj</label>
            <textarea
              id="mesaj"
              ref={refMesaj}
              value={mesaj}
              onFocus={() => (campActiv.current = 'mesaj')}
              onChange={(e) => { setMesaj(e.target.value); marcheazaModificat() }}
              rows={8}
              disabled={blocat}
              className={INPUT}
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Salutul („Stimată doamnă …”, „Stimate domnule …”) se pune cu <code>{'{{salut}}'}</code>. Mesajul de început o conține deja.
            </p>
          </div>

          {!blocat && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-600">{editare ? `Inserează un câmp la cursor, în formularul pentru ${persoanaAleasa.prenume || persoanaAleasa.nume}` : 'Inserează un câmp la cursor'}</p>
              <div className="flex flex-wrap gap-1.5">
                {CAMPURI.map((c) => (
                  <button
                    key={c.cod}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insereaza(c.cod)}
                    className="min-h-[32px] rounded-[6px] border border-[#DFE0E3] bg-white px-2.5 py-1 text-xs text-[#44464B] hover:bg-[#F4F4F5]"
                  >
                    {c.eticheta}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-[7px] bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
            <p className="font-medium text-slate-700">Cum se completează {'{{salut}}'}</p>
            <p>
              Dacă la persoană e bifat „Doamna”: <em>Stimată doamnă Popescu</em>. Dacă e „Domnul”: <em>Stimate domnule Popescu</em>. Dacă nu e completat nimic:
              <em> Bună ziua, Ion Popescu</em>. Se folosește numele de familie din fișa persoanei.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-600">Afiș (același pentru toți invitații)</p>
            <div className="flex flex-wrap items-center gap-3.5">
              {afisUrl ? (
                <img src={afisUrl} alt="Afiș" className="max-h-24 rounded-[7px] border border-slate-200" />
              ) : (
                <div className="flex h-20 w-36 items-center justify-center rounded-[7px] bg-slate-100 text-xs text-slate-500">Fără afiș</div>
              )}
              <div>
                <label className={`inline-flex min-h-[36px] cursor-pointer items-center rounded-[7px] border border-[#DFE0E3] bg-white px-3.5 text-[13px] text-[#44464B] hover:bg-[#F4F4F5] ${blocat || uploading ? 'pointer-events-none opacity-50' : ''}`}>
                  {uploading ? 'Se încarcă…' : afisUrl ? 'Încarcă alt afiș' : 'Încarcă afiș'}
                  <input type="file" accept="image/jpeg,image/png" onChange={handleUpload} disabled={blocat || uploading} className="sr-only" />
                </label>
                <p className="mt-1.5 text-xs text-slate-500">JPEG sau PNG, maximum 5 MB.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">Previzualizare pentru</p>
            {!exemplu && (
              <div className="flex items-center gap-1">
                <Btn variant="small" aria-label="Persoana anterioară" onClick={() => setIndexPrevizualizare((i) => Math.max(0, i - 1))} disabled={!!editare || indexPrevizualizare === 0}>
                  <ChevronLeft size={14} />
                </Btn>
                <Btn variant="small" aria-label="Persoana următoare" onClick={() => setIndexPrevizualizare((i) => Math.min(invitati.length - 1, i + 1))} disabled={!!editare || indexPrevizualizare >= invitati.length - 1}>
                  <ChevronRight size={14} />
                </Btn>
              </div>
            )}
          </div>
          {exemplu ? (
            <p className="mb-2 text-xs text-slate-500">Încă nu ai adăugat invitați; vezi un exemplu cu o persoană fictivă (Maria Ionescu).</p>
          ) : (
            <Alegere
              value={String(Math.min(indexPrevizualizare, invitati.length - 1))}
              onChange={(e) => setIndexPrevizualizare(Number(e.target.value))}
              disabled={!!editare}
              className="mb-2 w-full rounded-[7px] border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {invitati.map((i, k) => (
                <option key={i.id} value={String(k)}>{numeComplet(i.persoane)}{areMesajPersonalizat(i) ? ' · mesaj personalizat' : ''}</option>
              ))}
            </Alegere>
          )}

          {editare ? (
            <div className="space-y-3 rounded-[10px] border border-[#C9CBCF] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-slate-900">{numeComplet(persoanaAleasa)}</p>
                <Pill culoare="albastru">Mesaj personalizat</Pill>
              </div>
              <div>
                <label htmlFor="p-subiect" className="mb-1.5 block text-xs font-medium text-slate-600">Subiect</label>
                <input
                  id="p-subiect"
                  ref={refPSubiect}
                  value={editare.subiect}
                  onFocus={() => (campActiv.current = 'p_subiect')}
                  onChange={(e) => setEditare((x) => ({ ...x, subiect: e.target.value }))}
                  maxLength={300}
                  className={INPUT}
                />
              </div>
              <div>
                <label htmlFor="p-mesaj" className="mb-1.5 block text-xs font-medium text-slate-600">Mesaj</label>
                <textarea
                  id="p-mesaj"
                  ref={refPMesaj}
                  value={editare.mesaj}
                  onFocus={() => (campActiv.current = 'p_mesaj')}
                  onChange={(e) => setEditare((x) => ({ ...x, mesaj: e.target.value }))}
                  rows={10}
                  maxLength={5000}
                  className={INPUT}
                />
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Doar pentru {numeComplet(persoanaAleasa)}. Ceilalți primesc șablonul comun. Dacă schimbi șablonul mai târziu, mesajul acestei persoane nu se modifică.
                Câmpurile {'{{…}}'} se completează tot cu datele ei.
              </p>
              {eroarePersoana && <p className="text-sm text-rose-600">{eroarePersoana}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Btn variant="primary" onClick={salveazaIndividual} disabled={salveazaPersoana}>
                  {salveazaPersoana ? 'Se salvează…' : `Salvează pentru ${persoanaAleasa.prenume || persoanaAleasa.nume}`}
                </Btn>
                <Btn onClick={() => { setEditare(null); setEroarePersoana('') }} disabled={salveazaPersoana}>Anulează</Btn>
                {personalizat && (
                  <button type="button" onClick={revinLaSablon} disabled={salveazaPersoana} className="min-h-[36px] px-1 text-[13px] text-accent underline-offset-2 hover:underline disabled:opacity-50">
                    Revino la șablonul comun
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-[7px] border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                <p className="truncate"><span className="text-slate-400">Către:</span> {previzualizare.adrese.join(', ') || '—'}</p>
                <p className="truncate"><span className="text-slate-400">Subiect:</span> <span className="text-slate-900">{previzualizare.subiect}</span></p>
              </div>
              <iframe
                title="Previzualizarea e-mailului"
                sandbox=""
                srcDoc={previzualizare.html}
                className="mt-2 h-[560px] w-full rounded-[7px] border border-slate-200 bg-[#f1f2f4]"
              />
              {!exemplu && (
                <div className="mt-2.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!blocat && <Btn onClick={pornesteEditarea}>Modifică pentru {persoanaAleasa.prenume || persoanaAleasa.nume}</Btn>}
                    {personalizat && <Pill culoare="albastru">Mesaj personalizat</Pill>}
                    {personalizat && !blocat && (
                      <button type="button" onClick={revinLaSablon} disabled={salveazaPersoana} className="min-h-[36px] px-1 text-[13px] text-accent underline-offset-2 hover:underline disabled:opacity-50">
                        Revino la șablonul comun
                      </button>
                    )}
                  </div>
                  {eroarePersoana && <p className="text-sm text-rose-600">{eroarePersoana}</p>}
                  <p className="text-xs text-slate-500">
                    {personalizat
                      ? 'Această persoană primește textul ei, nu șablonul din stânga.'
                      : 'Ce scrii în stânga rămâne șablonul pentru toți invitații. Folosește butonul de mai sus doar dacă o persoană trebuie să primească alt text.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Btn onClick={onInapoi}>Înapoi la destinatari</Btn>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500" aria-live="polite">
            {blocat ? '' : stareSalvare === 'se salvează' ? 'Se salvează…' : stareSalvare === 'salvat' ? 'Salvat automat.' : ''}
          </span>
          <Btn variant="primary" onClick={continua}>Continuă la verificare</Btn>
        </div>
      </div>
    </div>
  )
}
