import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import BaraSus from '../components/BaraSus.jsx'
import { Camp, Select, dinListe } from '../components/Campuri.jsx'
import { ALTA, CampInstitutie, CampLocalitate } from '../components/CampuriLoc.jsx'
import { incarcaJudete, incarcaListe } from '../lib/liste.js'
import useListeJudet from '../lib/useListeJudet.js'
import { imparteNumele } from '../lib/nume.js'
import { PageHeader } from './pages.jsx'

const TELEFON = /^[0-9 +().-]{7,20}$/

function stareInitiala(profil) {
  const { nume, prenume } = profil.prenume ? { nume: profil.nume, prenume: profil.prenume } : imparteNumele(profil.nume)
  return {
    nume,
    prenume,
    telefon: profil.telefon || '',
    judet: profil.judet_id ? String(profil.judet_id) : '',
    localitate: profil.localitate_siruta ? String(profil.localitate_siruta) : '',
    localitateText: profil.localitate_siruta ? '' : profil.localitate || '',
    institutie: profil.institutie_id || '',
    instDen: '',
    instTip: '',
    functie: profil.functie || '',
    studii: profil.studii || '',
    sursa: profil.sursa || '',
    acordTermeni: false,
    acordDate: false,
  }
}

// Formularul „Datele proprii”. La primul acces (dirijor fără date) este singura pagină accesibilă;
// după aceea este „Profilul meu”. Adminii completează doar numele și telefonul.
function Formular({ prima }) {
  const { profil, user, reincarca } = useAuth()
  const dirijor = profil.rol === 'dirijor'
  const [f, setF] = useState(() => stareInitiala(profil))
  const [judete, setJudete] = useState([])
  const [liste, setListe] = useState({})
  const listeJudet = useListeJudet(f.judet, f.localitate)
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    if (!dirijor) return
    Promise.all([incarcaJudete(), incarcaListe()])
      .then(([j, l]) => {
        setJudete(j)
        setListe(l)
      })
      .catch(() => setEroare('Listele nu s-au putut încărca. Reîncarcă pagina.'))
  }, [dirijor])

  const schimbaJudet = (v) => setF((s) => ({ ...s, judet: v, localitate: '', localitateText: '', institutie: '', instDen: '', instTip: '' }))
  const faraLista = listeJudet.faraLista

  async function salveaza(e) {
    e.preventDefault()
    setEroare('')
    setMesaj('')
    const telefon = f.telefon.trim()
    if (!f.nume.trim() || !f.prenume.trim()) return setEroare('Completează numele și prenumele.')
    if (telefon && !TELEFON.test(telefon)) return setEroare('Numărul de telefon nu pare valid.')

    let parametri = { p_nume: f.nume, p_prenume: f.prenume, p_telefon: telefon || null }
    if (dirijor) {
      if (!telefon) return setEroare('Completează numărul de telefon.')
      if (!f.judet) return setEroare('Alege județul.')
      if (faraLista ? !f.localitateText.trim() : !f.localitate) return setEroare(faraLista ? 'Scrie localitatea (oraș, țară).' : 'Alege localitatea din listă.')
      if (!f.institutie) return setEroare('Alege instituția sau „Altă instituție”.')
      if (f.institutie === ALTA && (f.instDen.trim().length < 3 || !f.instTip)) return setEroare('Completează denumirea și tipul instituției.')
      if (!f.functie) return setEroare('Alege funcția.')
      if (!profil.acord_termeni_la && !f.acordTermeni) return setEroare('Trebuie să accepți Termenii de utilizare și Nota de informare.')
      if (!profil.acord_date_la && !f.acordDate) return setEroare('Trebuie să fii de acord cu prelucrarea datelor tale personale.')
      parametri = {
        ...parametri,
        p_judet_id: Number(f.judet),
        p_localitate_siruta: f.localitate ? Number(f.localitate) : null,
        p_localitate: faraLista ? f.localitateText : null,
        p_institutie_id: f.institutie === ALTA ? null : f.institutie,
        p_institutie_denumire: f.institutie === ALTA ? f.instDen : null,
        p_institutie_tip: f.institutie === ALTA ? f.instTip : null,
        p_functie: f.functie,
        p_studii: f.studii || null,
        p_sursa: f.sursa || null,
        p_acord_termeni: f.acordTermeni,
        p_acord_date: f.acordDate,
      }
    }

    setOcupat(true)
    const { error } = await supabase.rpc('salveaza_date_proprii', parametri)
    if (error) {
      setOcupat(false)
      return setEroare(error.message)
    }
    await reincarca()
    setOcupat(false)
    if (!prima) setMesaj('Modificările au fost salvate.')
  }

  const campuriDirijor = dirijor && (
    <>
      <div className="rand">
        <Camp label="Județ" obligatoriu hint="Stabilește reprezentantul tău zonal.">
          {(id) => <Select id={id} value={f.judet} onChange={schimbaJudet} optiuni={judete.map((j) => ({ value: String(j.id), label: j.nume }))} gol="Alege județul" />}
        </Camp>
        <CampLocalitate judet={f.judet} liste={listeJudet} value={f.localitate} text={f.localitateText} onChange={set('localitate')} onText={set('localitateText')} />
      </div>
      <CampInstitutie
        judet={f.judet}
        liste={listeJudet}
        value={f.institutie}
        onChange={set('institutie')}
        den={f.instDen}
        tip={f.instTip}
        onDen={set('instDen')}
        onTip={set('instTip')}
        tipuri={liste.tip_institutie}
      />
      <div className="rand">
        <Camp label="Funcție" obligatoriu hint="Funcția ta la instituția de mai sus.">
          {(id) => <Select id={id} value={f.functie} onChange={set('functie')} optiuni={dinListe(liste.functie)} />}
        </Camp>
        <Camp label="Studii muzicale" optional hint="Doar pentru statistică. Nu limitează accesul la platformă.">
          {(id) => <Select id={id} value={f.studii} onChange={set('studii')} optiuni={dinListe(liste.studii)} gol="Nu doresc să precizez" />}
        </Camp>
      </div>
      <Camp label="Cum ai aflat de Cantus Mundi" optional>
        {(id) => <Select id={id} value={f.sursa} onChange={set('sursa')} optiuni={dinListe(liste.sursa)} gol="Nu doresc să precizez" />}
      </Camp>
    </>
  )

  const acorduri = dirijor && (!profil.acord_termeni_la || !profil.acord_date_la) && (
    <section className="card plx-sectiune">
      <h2>Acord</h2>
      {!profil.acord_termeni_la && (
        <label className="bifa">
          <input type="checkbox" checked={f.acordTermeni} onChange={(e) => set('acordTermeni')(e.target.checked)} />
          <span>
            Am citit <a className="lk" href="/termeni-si-conditii" target="_blank" rel="noopener noreferrer">Termenii de utilizare</a> și{' '}
            <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">Nota de informare</a>.
          </span>
        </label>
      )}
      {!profil.acord_date_la && (
        <label className="bifa">
          <input type="checkbox" checked={f.acordDate} onChange={(e) => set('acordDate')(e.target.checked)} />
          <span>
            Sunt de acord cu prelucrarea datelor mele personale de către Cantus Mundi (program al Corului Național de Cameră Madrigal), conform{' '}
            <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">notei de informare</a>.{' '}
            <span className="muted">Textul legal definitiv se stabilește cu juristul.</span>
          </span>
        </label>
      )}
    </section>
  )

  return (
    <form className="plx-formular" onSubmit={salveaza}>
      <section className="card plx-sectiune">
        <h2>{dirijor ? 'Datele tale de dirijor' : 'Datele tale'}</h2>
        <p className="sub">
          {dirijor ? 'Le vede reprezentantul zonal din județul tău, ca să confirme cererea.' : 'Telefonul se afișează dirijorilor din regiunile tale, la „Reprezentantul tău zonal”.'}
        </p>
        <div className="rand">
          <Camp label="Nume" obligatoriu>
            {(id) => <input id={id} value={f.nume} onChange={(e) => set('nume')(e.target.value)} maxLength={100} autoComplete="family-name" />}
          </Camp>
          <Camp label="Prenume" obligatoriu>
            {(id) => <input id={id} value={f.prenume} onChange={(e) => set('prenume')(e.target.value)} maxLength={100} autoComplete="given-name" />}
          </Camp>
        </div>
        <div className="rand">
          <Camp label="Telefon" obligatoriu={dirijor} optional={!dirijor} hint={dirijor ? 'Pentru contact rapid de la reprezentant.' : undefined}>
            {(id) => <input id={id} type="tel" value={f.telefon} onChange={(e) => set('telefon')(e.target.value)} autoComplete="tel" placeholder="07xx xxx xxx" />}
          </Camp>
          <Camp label="E-mail" hint="Nu se poate schimba aici.">
            {(id) => <input id={id} value={user.email} disabled />}
          </Camp>
        </div>
        {campuriDirijor}
      </section>
      {acorduri}
      {(eroare || listeJudet.eroare) && <div className="alert alert-err" role="alert">{eroare || listeJudet.eroare}</div>}
      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}
      <div>
        <button className="btn btn-primary" disabled={ocupat}>{ocupat ? 'Se salvează…' : prima ? 'Salvează și intră în cont' : 'Salvează'}</button>
      </div>
    </form>
  )
}

// Primul acces al unui dirijor: pagină separată, fără meniul platformei.
export function DatePropiiPrima() {
  const { user, iesire } = useAuth()
  useEffect(() => {
    document.title = 'Datele tale de dirijor · Cantus Mundi'
  }, [])
  return (
    <div className="plx">
      <BaraSus>
        <span className="muted">{user.email}</span> · <button className="link-btn" onClick={iesire}>Ieși din cont</button>
      </BaraSus>
      <main className="plx-prima">
        <div>
          <div className="eyebrow">Dirijor · cont nou</div>
          <h1>Completează datele tale de dirijor</h1>
          <p className="sub">Contul se activează imediat, fără aprobare. Corurile și coriștii le adaugi după ce intri, din contul tău.</p>
        </div>
        <ol className="card plx-pasi" aria-label="Pașii">
          <li className="gata"><span className="nr" aria-hidden="true">✓</span>Cont nou</li>
          <li className="curent" aria-current="step"><span className="nr" aria-hidden="true">2</span>Datele tale</li>
          <li><span className="nr" aria-hidden="true">3</span>Intri în contul tău</li>
        </ol>
        <div className="plx-prima-rand">
          <Formular prima />
          <aside className="card plx-urmeaza" aria-label="Ce urmează">
            <div className="th">Ce urmează</div>
            <ul>
              <li><span className="nr ok" aria-hidden="true">✓</span>Cont creat, e-mail confirmat</li>
              <li><span className="nr cur" aria-hidden="true">2</span>Completezi datele tale</li>
              <li><span className="nr" aria-hidden="true">3</span>Intri imediat în contul de dirijor, fără aprobare</li>
            </ul>
            <p className="nota"><strong>Nu introduci niciun cor aici.</strong> Din contul tău vei apăsa „Adaugă cor”, vei completa corul și coriștii, iar reprezentantul zonal le confirmă împreună.</p>
          </aside>
        </div>
      </main>
    </div>
  )
}

// „Profilul meu”, în cadrul platformei.
export function Profil() {
  const { profil } = useAuth()
  return (
    <>
      <PageHeader titlu="Profilul meu" text={etichetaRol(profil.rol)} />
      <Formular prima={false} />
    </>
  )
}
