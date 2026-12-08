import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { SITE_URL } from '../../lib/config.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import BaraSus from '../../components/BaraSus.jsx'

const mesajEroare = (e) => {
  const m = (e?.message || '').toLowerCase()
  if (m.includes('invalid login')) return 'E-mail sau parolă incorecte.'
  if (m.includes('email not confirmed')) return 'Adresa de e-mail nu a fost confirmată încă. Verifică-ți e-mailul.'
  if (m.includes('already registered')) return 'Există deja un cont cu această adresă de e-mail.'
  if (m.includes('password') && m.includes('characters')) return 'Parola trebuie să aibă cel puțin 8 caractere.'
  if (m.includes('database error saving new user')) return 'Contul nu a putut fi creat. Dacă ai primit o invitație de la administratori, folosește pagina de invitație, cu codul primit.'
  if (m.includes('rate limit')) return 'Prea multe încercări. Încearcă din nou peste câteva minute.'
  return e?.message || 'A apărut o eroare. Încearcă din nou.'
}

// Cadrul paginilor de cont: sigla sus și un card în mijloc (fără meniul site-ului).
export function ContLayout() {
  const { pathname } = useLocation()
  const pagina = pathname.replace(/\/$/, '')
  return (
    <div className="plx">
      <BaraSus>
        {pagina === '/cont' ? <Link className="lk" to="/cont/nou">Creează cont de dirijor</Link> : <Link className="lk" to="/cont">Intră în cont</Link>}
      </BaraSus>
      <main className="plx-cont">
        <Outlet />
      </main>
    </div>
  )
}

function Card({ eyebrow = 'Platforma Cantus Mundi', titlu, sub, children }) {
  useEffect(() => {
    document.title = `${titlu} · Cantus Mundi`
  }, [titlu])
  return (
    <section className="card plx-card">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{titlu}</h1>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </section>
  )
}

export function Login() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [parola, setParola] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)

  if (!loading && user) return <Navigate to="/platforma" replace />

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    setOcupat(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: parola })
    setOcupat(false)
    if (error) return setEroare(mesajEroare(error))
    navigate('/platforma')
  }

  return (
    <Card titlu="Contul meu" sub="Intră în platformă cu adresa de e-mail și parola ta.">
      <form onSubmit={trimite}>
        <div className="camp">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <div className="camp">
          <label htmlFor="parola">Parolă</label>
          <input id="parola" type="password" value={parola} onChange={(e) => setParola(e.target.value)} required autoComplete="current-password" />
        </div>
        {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
        <button className="btn btn-primary btn-lat" disabled={ocupat}>{ocupat ? 'Se verifică…' : 'Intră în cont'}</button>
      </form>
      <p className="form-links">
        <Link className="lk" to="/cont/resetare">Ai uitat parola?</Link> · <Link className="lk" to="/cont/nou">Creează cont de dirijor</Link>
      </p>
      <p className="form-links">Ai primit o invitație de la administratori? <Link className="lk" to="/cont/invitatie">Activează-ți contul</Link></p>
    </Card>
  )
}

export function Inregistrare() {
  const navigate = useNavigate()
  const [f, setF] = useState({ nume: '', email: '', parola: '', acord: false })
  const [eroare, setEroare] = useState('')
  const [gata, setGata] = useState(false)
  const [ocupat, setOcupat] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    if (f.nume.trim().split(/\s+/).length < 2) return setEroare('Scrie numele și prenumele.')
    if (f.parola.length < 8) return setEroare('Parola trebuie să aibă cel puțin 8 caractere.')
    if (!f.acord) return setEroare('Trebuie să accepți Termenii de utilizare și Nota de informare.')
    setOcupat(true)
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.parola,
      options: { emailRedirectTo: `${SITE_URL}/platforma`, data: { nume: f.nume.trim(), acord_termeni: 'true' } },
    })
    setOcupat(false)
    if (error) return setEroare(mesajEroare(error))
    if (data.session) return navigate('/platforma') // când proiectul nu cere confirmarea e-mailului
    setGata(true)
  }

  if (gata)
    return (
      <Card eyebrow="Cont nou" titlu="Verifică-ți e-mailul">
        <p className="rich">
          Ți-am trimis un e-mail la <strong>{f.email}</strong>. Deschide-l și apasă pe linkul de confirmare. După confirmare treci direct la
          datele tale de dirijor, iar contul se activează imediat, fără aprobare.
        </p>
        <Link className="btn btn-primary btn-lat" to="/cont">Mergi la autentificare</Link>
      </Card>
    )

  return (
    <div className="plx-cont-rand">
      <Card eyebrow="Cont nou" titlu="Creează cont de dirijor" sub="Durează un minut. Contul se activează imediat, fără aprobare.">
        <form onSubmit={trimite}>
          <div className="camp">
            <label htmlFor="nume">Nume și prenume <span className="req" aria-label="obligatoriu">*</span></label>
            <input id="nume" value={f.nume} onChange={set('nume')} required autoComplete="name" />
          </div>
          <div className="camp">
            <label htmlFor="email">E-mail <span className="req" aria-label="obligatoriu">*</span></label>
            <input id="email" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
            <div className="hint">Îți trimitem un link de confirmare.</div>
          </div>
          <div className="camp">
            <label htmlFor="parola">Parolă <span className="req" aria-label="obligatoriu">*</span></label>
            <input id="parola" type="password" value={f.parola} onChange={set('parola')} required minLength={8} autoComplete="new-password" />
            <div className="hint">Minimum 8 caractere.</div>
          </div>
          <label className="bifa">
            <input type="checkbox" checked={f.acord} onChange={set('acord')} />
            <span>
              Am citit <a className="lk" href="/termeni-si-conditii" target="_blank" rel="noopener noreferrer">Termenii de utilizare</a> și{' '}
              <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">Nota de informare</a>.
            </span>
          </label>
          {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
          <button className="btn btn-primary btn-lat" disabled={ocupat}>{ocupat ? 'Se creează…' : 'Creează cont'}</button>
        </form>
        <p className="form-links">Ai deja cont? <Link className="lk" to="/cont">Intră în cont</Link></p>
      </Card>
      <aside className="plx-info" aria-label="Ce urmează">
        <div className="card"><div className="th">Ce se cere acum</div><p>Numele, e-mailul și o parolă, plus acordul pentru termeni.</p></div>
        <div className="card"><div className="th">Ce NU se cere acum</div><p>Telefon, județ, instituție, cor sau coriști. Le completezi după ce intri în cont: mai întâi datele tale, apoi corul.</p></div>
        <div className="card card-galben"><div className="th">După confirmarea e-mailului</div><p>Apeși linkul din e-mail și treci direct la datele tale de dirijor.</p></div>
      </aside>
    </div>
  )
}

// Activarea contului de Admin General / Reprezentant Zonal pe baza invitației primite de la Adminul General.
export function Invitatie() {
  const navigate = useNavigate()
  const [f, setF] = useState({ email: '', cod: '', parola: '', acord: false })
  const [eroare, setEroare] = useState('')
  const [gata, setGata] = useState(false)
  const [ocupat, setOcupat] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    if (f.parola.length < 8) return setEroare('Parola trebuie să aibă cel puțin 8 caractere.')
    if (!f.acord) return setEroare('Trebuie să accepți Termenii de utilizare și Nota de informare.')
    setOcupat(true)
    const email = f.email.trim()
    const { data: ver, error: errVer } = await supabase.rpc('verifica_invitatie', { p_email: email, p_cod: f.cod })
    if (errVer || !ver?.ok) {
      setOcupat(false)
      return setEroare(errVer ? mesajEroare(errVer) : 'Adresa și codul nu se potrivesc, sau invitația a expirat. Verifică datele. Dacă ai greșit de mai multe ori, cere un cod nou de la administrator.')
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password: f.parola,
      options: { emailRedirectTo: `${SITE_URL}/platforma`, data: { cod_invitatie: f.cod.trim(), acord_termeni: 'true' } },
    })
    setOcupat(false)
    if (error) return setEroare(mesajEroare(error))
    if (data.session) return navigate('/platforma')
    setGata(true)
  }

  if (gata)
    return (
      <Card eyebrow="Invitație" titlu="Verifică-ți e-mailul">
        <p className="rich">
          Ți-am trimis un e-mail la <strong>{f.email}</strong>. Apasă pe linkul de confirmare, apoi intră în cont cu parola aleasă.
        </p>
        <Link className="btn btn-primary btn-lat" to="/cont">Mergi la autentificare</Link>
      </Card>
    )

  return (
    <Card eyebrow="Invitație" titlu="Activează-ți contul" sub="Pentru Reprezentanți Zonali și Admini. Ai nevoie de adresa de e-mail la care ai fost invitat și de codul primit de la administrator.">
      <form onSubmit={trimite}>
        <div className="camp">
          <label htmlFor="email">E-mail <span className="req" aria-label="obligatoriu">*</span></label>
          <input id="email" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
        </div>
        <div className="camp">
          <label htmlFor="cod">Cod de invitație <span className="req" aria-label="obligatoriu">*</span></label>
          <input id="cod" value={f.cod} onChange={set('cod')} required autoComplete="off" spellCheck={false} placeholder="XXXXX-XXXXX" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }} />
        </div>
        <div className="camp">
          <label htmlFor="parola">Parola ta <span className="req" aria-label="obligatoriu">*</span></label>
          <input id="parola" type="password" value={f.parola} onChange={set('parola')} required minLength={8} autoComplete="new-password" />
          <div className="hint">Minimum 8 caractere. O alegi tu acum, nu o cunoaște nimeni altcineva.</div>
        </div>
        <label className="bifa">
          <input type="checkbox" checked={f.acord} onChange={set('acord')} />
          <span>
            Am citit <a className="lk" href="/termeni-si-conditii" target="_blank" rel="noopener noreferrer">Termenii de utilizare</a> și{' '}
            <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">Nota de informare</a>.
          </span>
        </label>
        {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
        <button className="btn btn-primary btn-lat" disabled={ocupat}>{ocupat ? 'Se activează…' : 'Activează contul'}</button>
      </form>
      <p className="form-links">Ai deja cont? <Link className="lk" to="/cont">Intră în cont</Link></p>
    </Card>
  )
}

export function Resetare() {
  const [email, setEmail] = useState('')
  const [gata, setGata] = useState(false)
  const [eroare, setEroare] = useState('')

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${SITE_URL}/cont/parola-noua` })
    if (error) return setEroare(mesajEroare(error))
    setGata(true)
  }

  return (
    <Card titlu="Resetare parolă">
      {gata ? (
        <p className="rich">Dacă adresa există în platformă, ai primit un e-mail cu linkul de resetare.</p>
      ) : (
        <form onSubmit={trimite}>
          <div className="camp">
            <label htmlFor="email">E-mail</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
          <button className="btn btn-primary btn-lat">Trimite linkul</button>
        </form>
      )}
      <p className="form-links"><Link className="lk" to="/cont">Înapoi la autentificare</Link></p>
    </Card>
  )
}

export function ParolaNoua() {
  const [parola, setParola] = useState('')
  const [eroare, setEroare] = useState('')
  const [gata, setGata] = useState(false)

  async function trimite(e) {
    e.preventDefault()
    setEroare('')
    if (parola.length < 8) return setEroare('Parola trebuie să aibă cel puțin 8 caractere.')
    const { error } = await supabase.auth.updateUser({ password: parola })
    if (error) return setEroare(mesajEroare(error))
    setGata(true)
  }

  return (
    <Card titlu="Parolă nouă">
      {gata ? (
        <>
          <p className="rich">Parola a fost schimbată.</p>
          <Link className="btn btn-primary btn-lat" to="/platforma">Mergi în cont</Link>
        </>
      ) : (
        <form onSubmit={trimite}>
          <div className="camp">
            <label htmlFor="parola">Parola nouă (minimum 8 caractere)</label>
            <input id="parola" type="password" value={parola} onChange={(e) => setParola(e.target.value)} required minLength={8} autoComplete="new-password" />
          </div>
          {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
          <button className="btn btn-primary btn-lat">Salvează parola</button>
        </form>
      )}
    </Card>
  )
}
