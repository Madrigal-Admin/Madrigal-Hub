import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { supabase } from '../supabaseClient'
import { fetchAll } from '../lib/fetchAll'
import { mesajEroare, numeComplet } from '../lib/format'
import { useProfil } from '../lib/useProfil'
import { Btn, FilterChip, Pill } from './ui'
import LinkuriManuale from './LinkuriManuale'
import Alegere from '@shared/Alegere'
import { adrese, areMesajPersonalizat, construiesteEmail, profilEfectiv, valori } from '@shared/emailInvitatie'

const AFISARE_INITIALA = 50

// Pasul 3: verifici exact ce pleacă fiecărei persoane, apoi trimiți.
export default function TabTrimitere({ eveniment, inchis, session, onChanged, onInapoi }) {
  const profil = useProfil(eveniment.id)
  const [randuri, setRanduri] = useState(null)
  const [filtru, setFiltru] = useState('toate')
  const [afisate, setAfisate] = useState(AFISARE_INITIALA)
  const [deschis, setDeschis] = useState(null)
  const [confirmare, setConfirmare] = useState(false)
  const [trimitand, setTrimitand] = useState(false)
  const [progres, setProgres] = useState(null)
  const [rezultat, setRezultat] = useState(null)
  const [testStatus, setTestStatus] = useState('')
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(async () => {
    const { data, error } = await fetchAll((a, b) =>
      supabase
        .from('invitatii')
        .select(
          'id, token, status_rsvp, trimis_la, eroare_trimitere, persoana_id, subiect_personalizat, mesaj_personalizat, persoane(id, nume, prenume, titlu, email, email_secundar, institutie, functie, abonat_invitatii)'
        )
        .eq('eveniment_id', eveniment.id)
        .eq('sursa', 'trimitere')
        .order('id')
        .range(a, b)
    )
    if (error) setEroare(mesajEroare(error))
    setRanduri(data || [])
  }, [eveniment.id])

  useEffect(() => {
    incarca()
  }, [incarca])

  // Aceleași reguli ca pe server: netrimis, fără eroare, fără răspuns, persoană abonată
  const stare = useMemo(() => {
    const toate = randuri || []
    const cuPersoana = toate.filter((i) => i.persoane)
    const deTrimis = cuPersoana.filter((i) => !i.trimis_la && !i.eroare_trimitere && i.persoane.abonat_invitatii && i.status_rsvp === 'in_asteptare')
    return {
      total: toate.length,
      deTrimis,
      trimise: toate.filter((i) => i.trimis_la).length,
      dezabonati: cuPersoana.filter((i) => !i.trimis_la && !i.persoane.abonat_invitatii && i.status_rsvp === 'in_asteptare').length,
      faraEmail: toate.filter((i) => !i.persoana_id && !i.trimis_la && i.status_rsvp === 'in_asteptare').length,
      esuate: cuPersoana
        .filter((i) => !i.trimis_la && i.eroare_trimitere)
        .map((i) => ({ id: i.id, nume: numeComplet(i.persoane), email: i.persoane.email, eroare: i.eroare_trimitere })),
      linkuri: cuPersoana
        .filter((i) => i.persoane.abonat_invitatii && i.status_rsvp === 'in_asteptare')
        .map((i) => ({
          id: i.id,
          nume: numeComplet(i.persoane),
          email: i.persoane.email || '',
          trimis: !!i.trimis_la,
          link: `${window.location.origin}/invitatii/?rsvp=${i.token}`,
        })),
    }
  }, [randuri])

  // Un rând din tabel = e-mailul exact al unei persoane
  const linii = useMemo(() => {
    if (profil === undefined) return []
    return stare.deTrimis.map((i) => {
      const p = i.persoane
      const val = valori(p, eveniment)
      const { subiect, html } = construiesteEmail({ profil: profilEfectiv(profil, i), eveniment, val, linkParticip: '#', linkRefuz: '#', linkDezabonare: '#' })
      return {
        id: i.id,
        persoana: p,
        nume: numeComplet(p),
        adrese: adrese(p),
        salut: val.salut,
        subiect,
        html,
        faraTitlu: !p.titlu,
        dubla: adrese(p).length > 1,
        personalizat: areMesajPersonalizat(i),
      }
    })
  }, [stare.deTrimis, profil, eveniment])

  const faraTitlu = linii.filter((l) => l.faraTitlu).length
  const cuDouaAdrese = linii.filter((l) => l.dubla).length
  const personalizate = linii.filter((l) => l.personalizat).length
  const numarAdrese = linii.reduce((s, l) => s + l.adrese.length, 0)
  const filtrate = linii.filter((l) => filtru === 'toate' || (filtru === 'avertizari' && l.faraTitlu) || (filtru === 'doua' && l.dubla) || (filtru === 'personalizate' && l.personalizat))

  async function seteazaTitlu(persoanaId, titlu) {
    setEroare('')
    const { error } = await supabase.from('persoane').update({ titlu: titlu || null }).eq('id', persoanaId)
    if (error) {
      setEroare(mesajEroare(error))
      return
    }
    await incarca()
  }

  async function apeleazaTrimitere(corp) {
    const res = await fetch('/.netlify/functions/send-brevo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corp),
    })
    const result = await res.json().catch(() => ({}))
    return { ok: res.ok, result }
  }

  // E-mailul de test: UN singur mesaj, doar către adresa ta de cont; nu schimbă starea nimănui
  async function handleTest() {
    setTestStatus('Se trimite…')
    setEroare('')
    try {
      const { ok, result } = await apeleazaTrimitere({ eveniment_id: eveniment.id, test: true })
      setTestStatus(ok ? `E-mail de test trimis la ${result.adresa}.` : '')
      if (!ok) setEroare(result.error || 'E-mailul de test nu a putut fi trimis.')
    } catch {
      setTestStatus('')
      setEroare('Nu am putut contacta funcția de trimitere.')
    }
  }

  // Funcția de pe server trimite câte un lot; o apelăm până nu mai rămâne nimic de trimis.
  async function handleTrimite(reseteaza = false) {
    setConfirmare(false)
    setTrimitand(true)
    setEroare('')
    setRezultat(null)
    const total = { trimise: 0, esuate: 0, oprit_limita: false }
    setProgres(0)
    try {
      for (let ciclu = 0; ciclu < 100; ciclu += 1) {
        const { ok, result } = await apeleazaTrimitere({ eveniment_id: eveniment.id, reseteaza_erori: reseteaza && ciclu === 0 })
        if (!ok) {
          setEroare(result.error || 'Trimiterea a eșuat.')
          break
        }
        total.trimise += result.trimise
        total.esuate += result.esuate
        setProgres(total.trimise + total.esuate)
        if (result.oprit_limita) {
          total.oprit_limita = true
          break
        }
        if (result.ramase === 0 || result.trimise + result.esuate === 0) break
      }
    } catch {
      setEroare('Nu am putut contacta funcția de trimitere.')
    }
    setRezultat(total)
    setProgres(null)
    await incarca()
    onChanged()
    setTrimitand(false)
  }

  if (randuri === null || profil === undefined) return <p className="text-sm text-slate-400">Se încarcă…</p>

  const blocat = inchis
  const nTrimis = linii.length

  return (
    <div className="space-y-5">
      <p className="text-[13px] font-medium text-slate-800">Pasul 3 · Verificare și trimitere</p>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[10px] border border-slate-200 p-3.5">
          <p className="text-xl font-semibold text-slate-900">{nTrimis}</p>
          <p className="text-xs text-slate-500">e-mailuri de trimis{numarAdrese !== nTrimis ? ` (${numarAdrese} adrese)` : ''}</p>
        </div>
        <div className="rounded-[10px] border border-slate-200 p-3.5">
          <p className="text-[13px] font-medium text-slate-900">Corul Madrigal</p>
          <p className="text-xs text-slate-500">expeditorul e-mailului; răspunsurile se dau pe pagina invitației</p>
        </div>
        <div className={`rounded-[10px] border p-3.5 ${faraTitlu > 0 ? 'border-amber-300 bg-amber-50' : 'border-slate-200'}`}>
          <p className="text-xl font-semibold text-slate-900">{faraTitlu}</p>
          <p className="text-xs text-slate-600">
            {faraTitlu > 0 ? 'fără Domnul/Doamna: primesc „Bună ziua, …”. Poți completa mai jos.' : 'persoane fără Domnul/Doamna'}
          </p>
        </div>
      </div>

      {stare.total > 0 && (
        <p className="text-xs text-slate-500">
          {stare.total} invitați în total · {stare.trimise} trimise deja · {stare.esuate.length} cu eroare · {stare.dezabonati} dezabonați (nu primesc e-mail)
          {stare.faraEmail > 0 ? ` · ${stare.faraEmail} fără adresă de e-mail` : ''}
        </p>
      )}

      {nTrimis > 0 ? (
        <div>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            <FilterChip activ={filtru === 'toate'} onClick={() => { setFiltru('toate'); setAfisate(AFISARE_INITIALA) }}>Toate {nTrimis}</FilterChip>
            <FilterChip activ={filtru === 'avertizari'} onClick={() => { setFiltru('avertizari'); setAfisate(AFISARE_INITIALA) }}>Doar cu avertizări {faraTitlu}</FilterChip>
            <FilterChip activ={filtru === 'doua'} onClick={() => { setFiltru('doua'); setAfisate(AFISARE_INITIALA) }}>Cu 2 adrese {cuDouaAdrese}</FilterChip>
            {(personalizate > 0 || filtru === 'personalizate') && (
              <FilterChip activ={filtru === 'personalizate'} onClick={() => { setFiltru('personalizate'); setAfisate(AFISARE_INITIALA) }}>Personalizate {personalizate}</FilterChip>
            )}
          </div>
          <div className="overflow-hidden rounded-[7px] border border-slate-200">
            <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1.1fr)] gap-2.5 bg-slate-50 px-3 py-2 text-[11px] uppercase tracking-wide text-slate-500 md:grid">
              <span>Destinatar</span><span>Adrese</span><span>Salut generat</span><span>Subiect final</span><span>Stare</span>
            </div>
            {filtrate.slice(0, afisate).map((l) => {
              const extins = deschis === l.id
              return (
                <div key={l.id} className="border-t border-slate-100 first:border-t-0">
                  <div className="grid min-h-[44px] grid-cols-1 items-center gap-1 px-3 py-2 text-[13px] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1.1fr)] md:gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDeschis(extins ? null : l.id)}
                      aria-expanded={extins}
                      className="flex min-h-[32px] min-w-0 items-center gap-1.5 text-left text-slate-900"
                    >
                      {extins ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                      <span className="truncate">{l.nume}</span>
                    </button>
                    <span className="min-w-0 text-xs text-slate-600">
                      {l.adrese.map((a) => (
                        <span key={a} className="block truncate">{a}</span>
                      ))}
                    </span>
                    <span className="truncate text-slate-700">{l.salut}</span>
                    <span className="truncate text-slate-700">{l.subiect}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {l.faraTitlu ? (
                        <>
                          <Pill culoare="galben">Fără Domnul/Doamna</Pill>
                          {!blocat && (
                            <Alegere
                              value=""
                              onChange={(e) => seteazaTitlu(l.persoana.id, e.target.value)}
                              aria-label={`Completează Domnul/Doamna pentru ${l.nume}`}
                              className="rounded-[7px] border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">Completează acum</option>
                              <option value="domnul">Domnul</option>
                              <option value="doamna">Doamna</option>
                            </Alegere>
                          )}
                        </>
                      ) : (
                        <Pill culoare="verde">Gata</Pill>
                      )}
                      {l.dubla && <Pill culoare="albastru">2 adrese</Pill>}
                      {l.personalizat && <Pill culoare="albastru">Mesaj personalizat</Pill>}
                    </span>
                  </div>
                  {extins && (
                    <div className="border-t border-slate-100 bg-slate-50 px-3 py-3">
                      <iframe title={`E-mail pentru ${l.nume}`} sandbox="" srcDoc={l.html} className="h-[520px] w-full rounded-[7px] border border-slate-200 bg-[#f1f2f4]" />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {filtrate.length > afisate && (
            <Btn variant="small" onClick={() => setAfisate((a) => a + 100)} className="mt-2">
              Arată încă 100 (din {filtrate.length - afisate} rămași)
            </Btn>
          )}
        </div>
      ) : (
        <p className="rounded-[7px] bg-slate-50 px-3 py-3 text-sm text-slate-600">
          Nu există invitații de trimis acum. Adaugă destinatari la pasul 1 sau, dacă toate au plecat, vezi mai jos starea lor.
        </p>
      )}

      {eroare && <p className="text-sm text-rose-600">{eroare}</p>}

      <div className="rounded-[10px] border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant="primary" onClick={() => setConfirmare(true)} disabled={blocat || trimitand || nTrimis === 0 || confirmare}>
            {trimitand ? `Se trimite… (${progres ?? 0})` : `Trimite ${nTrimis} e-mailuri`}
          </Btn>
          <Btn onClick={handleTest} disabled={blocat || trimitand || testStatus === 'Se trimite…'}>
            Trimite-mi un e-mail de test
          </Btn>
          {stare.esuate.length > 0 && (
            <Btn onClick={() => handleTrimite(true)} disabled={blocat || trimitand}>Retrimite cele cu eroare ({stare.esuate.length})</Btn>
          )}
        </div>

        {confirmare && (
          <div className="mt-3 rounded-[7px] border border-amber-300 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900" role="alertdialog" aria-label="Confirmă trimiterea">
            <p className="font-medium">Trimiți {nTrimis} e-mailuri ({numarAdrese} adrese)?</p>
            <p className="mt-1 text-xs leading-relaxed">
              Fiecare persoană primește un singur mesaj, personalizat. După trimitere, mesajele nu mai pot fi retrase.
              {faraTitlu > 0 ? ` ${faraTitlu} persoane nu au Domnul/Doamna și primesc „Bună ziua, …”.` : ''}
              {personalizate > 0 ? ` ${personalizate} persoane primesc un mesaj scris special pentru ele.` : ''}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => handleTrimite(false)}>Da, trimite acum</Btn>
              <Btn onClick={() => setConfirmare(false)}>Anulează</Btn>
            </div>
          </div>
        )}

        {testStatus && <p className="mt-2 text-xs text-green-700">{testStatus}</p>}
        {trimitand && <p className="mt-2 text-xs text-slate-500">Nu închide pagina până se termină trimiterea.</p>}
        <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
          E-mailul de test ajunge doar la adresa ta de cont, nu la invitați, și nu schimbă starea nimănui. Trimiterea se face în loturi; dacă limita
          zilnică a contului de e-mail se atinge, se oprește și continui a doua zi.
        </p>

        {rezultat && (
          <p className={`mt-3 text-sm ${rezultat.oprit_limita ? 'text-amber-700' : 'text-green-700'}`}>
            {rezultat.trimise} e-mailuri trimise{rezultat.esuate > 0 ? `, ${rezultat.esuate} eșuate` : ''}.
            {rezultat.oprit_limita
              ? ' Trimiterea s-a oprit: contul Brevo a atins limita de trimitere. Cei rămași nu au fost marcați ca eșuați; apasă din nou „Trimite” când limita se reînnoiește (de regulă a doua zi).'
              : ''}
          </p>
        )}

        {stare.esuate.length > 0 && (
          <details className="mt-3 text-xs text-slate-600">
            <summary className="cursor-pointer font-medium">Vezi invitațiile cu eroare</summary>
            <ul className="mt-2 space-y-1">
              {stare.esuate.map((e) => (
                <li key={e.id}><strong>{e.nume}</strong> ({e.email}): <span className="text-rose-600">{e.eroare}</span></li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <LinkuriManuale stare={stare} inchis={inchis} onMarcat={async () => { await incarca(); onChanged() }} />

      <div>
        <Btn onClick={onInapoi}>Înapoi la mesaj</Btn>
      </div>
    </div>
  )
}
