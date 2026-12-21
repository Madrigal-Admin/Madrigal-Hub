import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import SiteHeader from './SiteHeader'
import SiteFooter from './SiteFooter'
import { dataRo, infoLink, prenume, seteazaParola } from '../lib/conturi'

// Pagina din linkul personal (/activare#cod): angajatul își alege parola, apoi intră direct în Hub.
// Același ecran servește și linkul pentru parolă nouă. Codul stă după „#”, deci nu ajunge în jurnalele serverului.
const STARI = {
  expirat: ['Linkul a expirat', 'Linkurile de activare merg 14 zile, iar cele pentru parolă nouă 3 zile. Cere-i administratorului un link nou.'],
  folosit: ['Linkul a fost deja folosit', 'Contul tău e activ. Conectează-te cu emailul și parola alese.'],
  anulat: ['Linkul nu mai e valabil', 'Administratorul a generat un link nou sau l-a anulat. Folosește ultimul link primit sau cere unul nou.'],
  necunoscut: ['Linkul nu e valabil', 'Verifică să fi copiat linkul întreg sau scanează din nou codul QR. Dacă tot nu merge, cere-i administratorului un link nou.'],
}

export default function Activare() {
  const [cod] = useState(() => decodeURIComponent(window.location.hash.replace(/^#/, '')))
  const [info, setInfo] = useState(null) // { stare, scop, nume, email, expira_la }
  const [parola, setParola] = useState('')
  const [parola2, setParola2] = useState('')
  const [arata, setArata] = useState(false)
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    // codul nu rămâne în bara de adrese sau în istoric
    window.history.replaceState(null, '', '/activare')
    infoLink(cod).then(setInfo).catch((e) => setInfo({ stare: 'eroare', mesaj: e.message }))
    // un alt link deschis în aceeași filă: pagina se reîncarcă cu noul cod
    const altLink = () => window.location.reload()
    window.addEventListener('hashchange', altLink)
    return () => window.removeEventListener('hashchange', altLink)
  }, [cod])

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    if (parola.length < 10) return setEroare('Parola trebuie să aibă cel puțin 10 caractere.')
    if (parola !== parola2) return setEroare('Cele două parole nu sunt la fel.')
    setLucru(true)
    try {
      const r = await seteazaParola(cod, parola)
      if (r.stare !== 'gata') {
        setInfo({ stare: r.stare })
        setLucru(false)
        return
      }
      await supabase.auth.signOut()
      const { error } = await supabase.auth.signInWithPassword({ email: r.email, password: parola })
      if (error) throw new Error('Contul e gata, dar conectarea n-a mers. Încearcă din pagina de conectare.')
      window.location.replace('/')
    } catch (err) {
      setEroare(err.message)
      setLucru(false)
    }
  }

  const local = (info?.email || '').split('@')[0]
  const reguli = [
    [parola.length >= 10, 'cel puțin 10 caractere'],
    [parola.length > 0 && !(local.length >= 4 && parola.toLowerCase().includes(local)), 'nu conține emailul tău'],
  ]

  let continut
  if (!info) {
    continut = <p className="text-sm text-slate-500">Se verifică linkul...</p>
  } else if (info.stare === 'eroare') {
    continut = <Mesaj titlu="Nu am putut verifica linkul" text={info.mesaj} />
  } else if (info.stare !== 'ok') {
    const [titlu, text] = STARI[info.stare] || STARI.necunoscut
    continut = <Mesaj titlu={titlu} text={text} conectare={info.stare === 'folosit'} />
  } else {
    const parolaNoua = info.scop === 'parola'
    continut = (
      <form onSubmit={trimite} className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-800">{parolaNoua ? `Parolă nouă, ${prenume(info.nume)}` : `Bun venit, ${prenume(info.nume)}!`}</h2>
          <p className="text-sm text-slate-500">{parolaNoua ? 'Alege o parolă nouă pentru contul tău.' : 'Mai ai un singur pas: alege-ți parola.'}</p>
        </div>
        <p className="text-sm text-slate-500">
          Contul tău: <span className="font-medium text-slate-800">{info.email}</span><br />
          Cu acest email te vei conecta de acum.
        </p>
        <input type="email" value={info.email} autoComplete="username" readOnly hidden />
        <div>
          <label htmlFor="parola-1" className="block text-sm text-slate-600 mb-1">{parolaNoua ? 'Parola nouă' : 'Alege o parolă'}</label>
          <input id="parola-1" type={arata ? 'text' : 'password'} autoComplete="new-password" required value={parola}
            onChange={(e) => setParola(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-accent" />
          <ul className="mt-1.5 space-y-0.5 text-xs">
            {reguli.map(([ok, text]) => <li key={text} className={ok ? 'text-green-700' : 'text-slate-500'}>{ok ? '✓' : '·'} {text}</li>)}
          </ul>
        </div>
        <div>
          <label htmlFor="parola-2" className="block text-sm text-slate-600 mb-1">Scrie parola încă o dată</label>
          <input id="parola-2" type={arata ? 'text' : 'password'} autoComplete="new-password" required value={parola2}
            onChange={(e) => setParola2(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-accent" />
        </div>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={arata} onChange={(e) => setArata(e.target.checked)} /> Arată parola
        </label>
        {eroare && <p className="text-sm text-red-600">{eroare}</p>}
        <button type="submit" disabled={lucru}
          className="w-full min-h-[48px] bg-accent hover:bg-accent-hover text-white text-base font-medium rounded-lg transition disabled:opacity-50">
          {lucru ? 'Se salvează...' : parolaNoua ? 'Salvează parola și intră' : 'Activează contul și intră'}
        </button>
        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
          {parolaNoua
            ? `Parola veche nu mai merge după ce o salvezi pe cea nouă. Linkul merge o singură dată, până pe ${dataRo(info.expira_la)}.`
            : `Linkul e doar al tău și merge o singură dată, până pe ${dataRo(info.expira_la)}. Nu-l trimite altcuiva.`}
        </p>
      </form>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <SiteHeader title="Hub Madrigal" subtitle="Toate tool-urile Madrigal, într-un singur loc" />
      <div className="flex-1 flex justify-center px-4 py-8 sm:py-14">
        <div className="w-full max-w-sm self-start bg-white rounded-xl border border-slate-200 p-6">{continut}</div>
      </div>
      <SiteFooter />
    </div>
  )
}

function Mesaj({ titlu, text, conectare }) {
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold text-slate-800">{titlu}</h2>
      <p className="text-sm text-slate-600">{text}</p>
      <p className="text-sm text-slate-500">Probleme? <a className="underline" href="mailto:digitalizare@madrigal.ro">digitalizare@madrigal.ro</a></p>
      {conectare && (
        <a href="/" className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-4 text-base font-medium text-white hover:bg-accent-hover">Mergi la conectare</a>
      )}
    </div>
  )
}
