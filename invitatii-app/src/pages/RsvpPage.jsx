import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { PublicLayout } from './PublicLayout'
import { formatData } from '../lib/format'
import { MESAJ_IMPLICIT, inlocuieste, valori } from '@shared/emailInvitatie'

// Mesajul invitației, personalizat exact ca în e-mail (aceeași funcție ca la trimitere)
function mesajPersonalizat(info) {
  const persoana = { titlu: info.titlu, prenume: info.prenume, nume: info.nume_familie || info.nume_invitat, institutie: info.institutie, functie: info.functie }
  const val = valori(persoana, { nume: info.nume_eveniment, data: info.data, locatie: info.locatie })
  return inlocuieste(info.mesaj_intro || MESAJ_IMPLICIT, val)
}

const ETICHETE = { confirmat: 'Particip', refuzat: 'Nu pot participa' }

export default function RsvpPage({ token }) {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [eroareRaspuns, setEroareRaspuns] = useState('')
  const [ales, setAles] = useState(() => {
    const r = new URLSearchParams(window.location.search).get('r')
    return r === 'confirmat' || r === 'refuzat' ? r : null
  })

  useEffect(() => {
    load()
  }, [])

  async function load() {
    setLoading(true)
    const { data, error } = await supabase.rpc('rsvp_get_info', { p_token: token })
    if (error || !data || data.length === 0) {
      setError('Invitația nu a fost găsită. Verifică linkul primit.')
    } else {
      setInfo(data[0])
    }
    setLoading(false)
  }

  async function raspunde(raspuns) {
    setSaving(true)
    setEroareRaspuns('')
    const { error } = await supabase.rpc('rsvp_raspunde', { p_token: token, p_raspuns: raspuns })
    if (error) setEroareRaspuns('Răspunsul nu a putut fi salvat. Evenimentul s-ar putea să fi fost închis sau anulat.')
    else setAles(null)
    await load()
    setSaving(false)
  }

  if (loading) return <PublicLayout><p className="text-center text-sm text-slate-400">Se încarcă...</p></PublicLayout>
  if (error) return <PublicLayout><p className="text-center text-sm text-rose-600">{error}</p></PublicLayout>

  if (info.anulat) {
    return (
      <PublicLayout>
        <div className="bg-white rounded-2xl p-6 text-center">
          <h2 className="font-display text-xl font-semibold text-slate-800">{info.nume_eveniment}</h2>
          <p className="mt-4 text-sm text-slate-600">Acest eveniment a fost anulat. Nu mai este nevoie de un răspuns.</p>
        </div>
      </PublicLayout>
    )
  }

  if (info.inchis) {
    return (
      <PublicLayout>
        <div className="bg-white rounded-2xl p-6 text-center">
          <h2 className="font-display text-xl font-semibold text-slate-800">{info.nume_eveniment}</h2>
          <p className="mt-4 text-sm text-slate-600">
            Evenimentul s-a încheiat, deci răspunsurile nu se mai primesc. Îți mulțumim!
          </p>
        </div>
      </PublicLayout>
    )
  }

  // Răspunsul ales (din butonul din e-mail sau de pe pagină); se salvează abia după „Confirmă”
  const alesEfectiv = ales ?? (info.status_rsvp !== 'in_asteptare' ? info.status_rsvp : null)
  const areDeConfirmat = !!alesEfectiv && alesEfectiv !== info.status_rsvp

  return (
    <PublicLayout>
      <div className="bg-white rounded-2xl p-6 text-center">
        {info.afis_url && (
          <img src={info.afis_url} alt={info.nume_eveniment} className="mb-4 w-full rounded-xl object-cover" />
        )}

        <h2 className="font-display text-xl font-semibold text-slate-800">{info.nume_eveniment}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {formatData(info.data)}
          {info.locatie ? ` · ${info.locatie}` : ''}
        </p>

        <p className="mt-4 whitespace-pre-line text-left text-sm leading-relaxed text-slate-600">{mesajPersonalizat(info)}</p>

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row" role="group" aria-label="Răspunsul tău">
          {['confirmat', 'refuzat'].map((cod) => {
            const selectat = alesEfectiv === cod
            return (
              <button
                key={cod}
                type="button"
                onClick={() => setAles(cod)}
                disabled={saving}
                aria-pressed={selectat}
                className={`min-h-[48px] rounded-full px-6 py-2.5 text-[15px] font-semibold transition disabled:opacity-50 ${
                  selectat
                    ? cod === 'confirmat'
                      ? 'bg-green-700 text-white'
                      : 'bg-[#26282D] text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {ETICHETE[cod]}
              </button>
            )
          })}
        </div>

        {areDeConfirmat && (
          <button
            type="button"
            onClick={() => raspunde(alesEfectiv)}
            disabled={saving}
            className="mt-4 min-h-[48px] w-full rounded-full bg-[#26282D] px-6 py-2.5 text-[15px] font-semibold text-white transition hover:bg-[#3A3D44] disabled:opacity-50 sm:w-auto"
          >
            {saving ? 'Se salvează…' : `Confirmă răspunsul: ${ETICHETE[alesEfectiv]}`}
          </button>
        )}

        {eroareRaspuns && <p className="mt-3 text-sm text-rose-600">{eroareRaspuns}</p>}

        {info.status_rsvp !== 'in_asteptare' && !areDeConfirmat && (
          <div className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800" role="status">
            <p className="font-semibold">Răspunsul tău a fost înregistrat: {ETICHETE[info.status_rsvp]}.</p>
            <p className="mt-1 text-xs text-green-700">Poți schimba răspunsul oricând, revenind la acest link.</p>
          </div>
        )}
      </div>
    </PublicLayout>
  )
}
