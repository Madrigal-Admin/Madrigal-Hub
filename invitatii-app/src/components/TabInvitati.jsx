import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabaseClient'
import { fetchAll } from '../lib/fetchAll'
import { useCategorii } from '../lib/useCategorii'
import { mesajEroare, numeComplet } from '../lib/format'
import { Btn, FilterChip, Pill } from './ui'

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const AFISARE_INITIALA = 50

// Starea unui invitat din lista fixă, ca etichetă (statusul include și faptul că emailul a plecat)
export function stareInvitat(i) {
  if (i.sursa === 'solicitare') return { cod: 'confirmat', label: 'Confirmat', culoare: 'verde' }
  if (i.status_rsvp === 'confirmat') return { cod: 'confirmat', label: 'Confirmat', culoare: 'verde' }
  if (i.status_rsvp === 'refuzat') return { cod: 'refuzat', label: 'Refuzat', culoare: 'rosu' }
  if (i.trimis_la) return { cod: 'trimis', label: 'Trimis, fără răspuns', culoare: 'albastru' }
  return { cod: 'netrimis', label: 'Netrimis', culoare: 'gri' }
}

export default function TabInvitati({ eveniment, inchis, onChanged, onGestioneazaCategorii, onContinua }) {
  const { active: categoriiActive } = useCategorii()
  const [invitatii, setInvitatii] = useState([])
  const [persoane, setPersoane] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectate, setSelectate] = useState([])
  const [cautare, setCautare] = useState('')
  const [debifati, setDebifati] = useState(new Set())
  const [adaugand, setAdaugand] = useState(false)
  const [filtru, setFiltru] = useState('toti')
  const [afisate, setAfisate] = useState(AFISARE_INITIALA)
  const [eroare, setEroare] = useState('')

  const loadInvitatii = useCallback(async () => {
    const { data, error } = await fetchAll((a, b) =>
      supabase
        .from('invitatii')
        .select(
          'id, persoana_id, nume_complet_invitat, email_invitat, sursa, status_rsvp, trimis_la, persoane(nume, prenume, email, email_secundar, categorie), cereri_invitati(solicitant_nume)'
        )
        .eq('eveniment_id', eveniment.id)
        .order('created_at', { ascending: false })
        .order('id')
        .range(a, b)
    )
    if (error) setEroare(mesajEroare(error))
    setInvitatii(data || [])
    setLoading(false)
  }, [eveniment.id])

  useEffect(() => {
    loadInvitatii()
  }, [loadInvitatii])

  // Toate persoanele (o singură citire): din ele se calculează categoriile, lista de bifat și avertizările
  useEffect(() => {
    let anulat = false
    fetchAll((a, b) =>
      supabase
        .from('persoane')
        .select('id, nume, prenume, titlu, email, email_secundar, categorie, abonat_invitatii')
        .order('nume')
        .order('id')
        .range(a, b)
    ).then(({ data }) => {
      if (!anulat) setPersoane(data || [])
    })
    return () => {
      anulat = true
    }
  }, [])

  function toggleCategorie(nume) {
    setSelectate((prev) => (prev.includes(nume) ? prev.filter((x) => x !== nume) : [...prev, nume]))
    setDebifati(new Set())
  }

  function toggleDebifat(id) {
    setDebifati((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Persoanele din categoriile alese: cine primește, cine e exclus automat și de ce
  const { potentiali, dezabonati, faraEmail, dejaInvitati, numarPeCategorie } = useMemo(() => {
    const invitate = new Set(invitatii.map((i) => i.persoana_id).filter(Boolean))
    const numar = {}
    for (const p of persoane) numar[p.categorie] = (numar[p.categorie] || 0) + 1
    const alese = persoane.filter((p) => selectate.includes(p.categorie))
    const ramase = alese.filter((p) => !invitate.has(p.id))
    return {
      potentiali: ramase.filter((p) => p.abonat_invitatii && String(p.email || '').trim()),
      dezabonati: ramase.filter((p) => !p.abonat_invitatii).length,
      faraEmail: ramase.filter((p) => p.abonat_invitatii && !String(p.email || '').trim()).length,
      dejaInvitati: alese.length - ramase.length,
      numarPeCategorie: numar,
    }
  }, [persoane, invitatii, selectate])

  const deAdaugat = potentiali.filter((p) => !debifati.has(p.id))
  const toateBifate = potentiali.length > 0 && deAdaugat.length === potentiali.length
  const cu2Adrese = deAdaugat.filter((p) => String(p.email_secundar || '').trim()).length
  const faraTitlu = deAdaugat.filter((p) => !p.titlu).length
  const q = norm(cautare)
  const vizibili = q ? potentiali.filter((p) => norm(`${numeComplet(p)} ${p.email} ${p.email_secundar}`).includes(q)) : potentiali

  async function handleAdauga() {
    if (deAdaugat.length === 0) return
    setAdaugand(true)
    setEroare('')
    let reusit = true
    for (let i = 0; i < deAdaugat.length; i += 500) {
      const lot = deAdaugat.slice(i, i + 500).map((p) => ({
        eveniment_id: eveniment.id,
        persoana_id: p.id,
        categorie: p.categorie,
        sursa: 'trimitere',
      }))
      const { error } = await supabase.from('invitatii').insert(lot)
      if (error) {
        setEroare(mesajEroare(error))
        reusit = false
        break
      }
    }
    setAdaugand(false)
    setSelectate([])
    setDebifati(new Set())
    await loadInvitatii()
    onChanged()
    if (reusit) onContinua()
  }

  async function handleSterge(i) {
    if (!confirm('Elimini această persoană din lista de invitați la acest eveniment?')) return
    const { error } = await supabase.from('invitatii').delete().eq('id', i.id)
    if (error) {
      setEroare(mesajEroare(error))
      return
    }
    await loadInvitatii()
    onChanged()
  }

  const numere = useMemo(() => {
    const n = { toti: invitatii.length, netrimis: 0, trimis: 0, confirmat: 0, refuzat: 0 }
    for (const i of invitatii) n[stareInvitat(i).cod] += 1
    return n
  }, [invitatii])

  const filtrati = invitatii.filter((i) => filtru === 'toti' || stareInvitat(i).cod === filtru)

  return (
    <div className="space-y-6">
      {!inchis && (
        <div className="rounded-[10px] border border-slate-200 p-4">
          <p className="mb-1 text-[13px] font-medium text-slate-800">Pasul 1 · Cui trimitem invitația?</p>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">
            Alege categoriile, apoi bifează sau debifează persoanele. Cine e deja invitat, dezabonat sau fără e-mail nu apare în listă.
          </p>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {categoriiActive.map((c) => (
              <FilterChip key={c.id} activ={selectate.includes(c.nume)} onClick={() => toggleCategorie(c.nume)}>
                {c.nume} {numarPeCategorie[c.nume] || 0}
              </FilterChip>
            ))}
            <button type="button" onClick={onGestioneazaCategorii} className="px-1 text-[13px] text-accent underline">
              Gestionează categorii
            </button>
          </div>

          {potentiali.length > 0 && (
            <>
              <input
                type="search"
                value={cautare}
                onChange={(e) => setCautare(e.target.value)}
                placeholder="Caută în listă după nume sau e-mail…"
                aria-label="Caută în lista de persoane"
                className="mb-2 w-full rounded-[7px] border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              />
              <div className="overflow-hidden rounded-[7px] border border-slate-200">
                <div className="grid grid-cols-[28px_minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1.3fr)] items-center gap-2.5 bg-slate-50 px-3 py-2 text-[11px] uppercase tracking-wide text-slate-500">
                  <input
                    type="checkbox"
                    aria-label="Selectează toți"
                    checked={toateBifate}
                    onChange={() => setDebifati(toateBifate ? new Set(potentiali.map((p) => p.id)) : new Set())}
                  />
                  <span>Nume</span>
                  <span>Adrese</span>
                  <span>Observații</span>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {vizibili.map((p) => (
                    <label
                      key={p.id}
                      className={`grid min-h-[44px] cursor-pointer grid-cols-[28px_minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1.3fr)] items-center gap-2.5 border-t border-slate-100 px-3 py-2 text-[13px] ${
                        debifati.has(p.id) ? 'opacity-50' : ''
                      }`}
                    >
                      <input type="checkbox" checked={!debifati.has(p.id)} onChange={() => toggleDebifat(p.id)} />
                      <span className="truncate">{numeComplet(p)}</span>
                      <span className="min-w-0">
                        <span className="block truncate">{p.email}</span>
                        {p.email_secundar && <span className="block truncate text-xs text-slate-500">{p.email_secundar}</span>}
                      </span>
                      <span className="flex flex-wrap justify-end gap-1">
                        {p.email_secundar && <Pill culoare="albastru">2 adrese</Pill>}
                        {!p.titlu && <Pill culoare="galben">fără Domnul/Doamna</Pill>}
                      </span>
                    </label>
                  ))}
                  {vizibili.length === 0 && <p className="px-3 py-3 text-sm text-slate-400">Nicio persoană nu se potrivește căutării.</p>}
                </div>
              </div>
            </>
          )}

          {selectate.length > 0 && (
            <div className="mt-3 rounded-[7px] bg-slate-50 px-3.5 py-3 text-[13px] text-slate-700">
              <p>
                <strong>Vor primi invitația: {deAdaugat.length}</strong>
                {debifati.size > 0 ? ` (din ${potentiali.length}; ${debifati.size} debifați de tine)` : ''}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {cu2Adrese} cu două adrese (un singur mesaj către ambele) · {faraTitlu} fără Domnul/Doamna (primesc salutul „Bună ziua, …”)
                {dezabonati > 0 ? ` · ${dezabonati} dezabonați, excluși automat` : ''}
                {faraEmail > 0 ? ` · ${faraEmail} fără e-mail, excluși` : ''}
                {dejaInvitati > 0 ? ` · ${dejaInvitati} deja invitați la acest eveniment` : ''}
              </p>
            </div>
          )}
          {selectate.length > 0 && potentiali.length === 0 && (
            <p className="mt-3 text-[13px] text-slate-500">Nicio persoană nouă în aceste categorii (toate sunt deja invitate, dezabonate sau fără e-mail).</p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {deAdaugat.length > 0 ? (
              <Btn variant="primary" onClick={handleAdauga} disabled={adaugand}>
                {adaugand ? 'Se adaugă…' : `Adaugă ${deAdaugat.length} și continuă la mesaj`}
              </Btn>
            ) : (
              <Btn variant={invitatii.length > 0 ? 'primary' : 'secondary'} onClick={onContinua} disabled={invitatii.length === 0}>
                Continuă la mesaj
              </Btn>
            )}
          </div>
        </div>
      )}

      {eroare && <p className="text-sm text-rose-600">{eroare}</p>}

      <div>
        <p className="mb-2.5 text-[13px] font-medium text-slate-800">Invitați existenți ({invitatii.length})</p>
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {[
            ['toti', 'Toți'],
            ['netrimis', 'Netrimis'],
            ['trimis', 'Trimis, fără răspuns'],
            ['confirmat', 'Confirmat'],
            ['refuzat', 'Refuzat'],
          ].map(([cod, label]) => (
            <FilterChip
              key={cod}
              activ={filtru === cod}
              onClick={() => {
                setFiltru(cod)
                setAfisate(AFISARE_INITIALA)
              }}
            >
              {label} {numere[cod]}
            </FilterChip>
          ))}
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">Se încarcă…</p>
        ) : filtrati.length === 0 ? (
          <p className="text-sm text-slate-400">Niciun invitat în această categorie.</p>
        ) : (
          <>
            {filtrati.slice(0, afisate).map((i) => {
              const stare = stareInvitat(i)
              const nume = i.persoane ? numeComplet(i.persoane) : i.nume_complet_invitat
              const email = [i.persoane?.email || i.email_invitat, i.persoane?.email_secundar].filter(Boolean).join(' · ')
              const detaliu =
                i.sursa === 'solicitare'
                  ? `Invitat al angajatului ${i.cereri_invitati?.solicitant_nume || '—'}`
                  : i.persoane?.categorie || '—'
              return (
                <div key={i.id} className="mb-1.5 flex items-center justify-between gap-2.5 rounded-[7px] border border-slate-100 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{nume}</p>
                    <p className="truncate text-xs text-slate-500">{detaliu}{email ? ` · ${email}` : ''}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Pill culoare={stare.culoare}>{stare.label}</Pill>
                    {!inchis && i.sursa === 'trimitere' && (
                      <button type="button" onClick={() => handleSterge(i)} className="text-xs text-slate-500 underline hover:text-rose-700">
                        Elimină
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
            {filtrati.length > afisate && (
              <Btn variant="small" onClick={() => setAfisate((a) => a + 100)} className="mt-1">
                Arată încă 100 (din {filtrati.length - afisate} rămași)
              </Btn>
            )}
          </>
        )}
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Statusurile arată acum și dacă emailul a plecat. „Netrimis” înseamnă că invitația există, dar nu a fost trimisă
          încă. Invitații angajaților se gestionează din tabul Aprobări.
        </p>
      </div>
    </div>
  )
}
