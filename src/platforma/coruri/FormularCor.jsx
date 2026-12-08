import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { Bife, Camp, Select, dinListe } from '../../components/Campuri.jsx'
import { ALTA, CampInstitutie, CampLocalitate } from '../../components/CampuriLoc.jsx'
import { incarcaJudete, incarcaListe } from '../../lib/liste.js'
import useListeJudet from '../../lib/useListeJudet.js'
import { STATUS_COR, editabil, incarcaCor, numeCor } from '../../lib/coruri.js'
import TabelCoristi, { coristGol, randGol } from './TabelCoristi.jsx'
import { PageHeader } from '../pages.jsx'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function dinCor(cor) {
  return {
    tip_formatie: cor.tip_formatie || '',
    denumire: cor.denumire || '',
    judet: cor.judet_id ? String(cor.judet_id) : '',
    localitate: cor.localitate_siruta ? String(cor.localitate_siruta) : '',
    localitateText: cor.localitate_text || '',
    structura_vocala: cor.structura_vocala || '',
    nivel: cor.nivel || '',
    repetitii: cor.repetitii || '',
    categorii_varsta: cor.categorii_varsta || [],
    repertoriu: cor.repertoriu || [],
    institutie: cor.institutie_id || '',
    instDen: '',
    instTip: '',
    email_institutie: cor.email_institutie || '',
    descriere: cor.descriere || '',
  }
}

// Un cor nou pornește din datele dirijorului: același județ, localitate și instituție.
function dinProfil(profil) {
  return dinCor({
    judet_id: profil.judet_id,
    localitate_siruta: profil.localitate_siruta,
    localitate_text: profil.localitate_siruta ? '' : profil.localitate,
    institutie_id: profil.institutie_id,
    tip_formatie: 'Cor',
  })
}

const coristiDin = (lista) =>
  lista.map((c) => ({
    cheie: c.id,
    id: c.id,
    nume: c.nume || '',
    prenume: c.prenume || '',
    data_nasterii: c.data_nasterii || '',
    email_contact: c.email_contact || '',
    nume_parinte: c.nume_parinte || '',
    clasa: c.clasa || '',
  }))

// Formularul „Adaugă cor” / „Editează cor”: datele corului și coriștii, într-o singură cerere.
export default function FormularCor() {
  const { id: idRuta } = useParams()
  const { profil } = useAuth()
  const navigate = useNavigate()
  const [cor, setCor] = useState(idRuta ? null : { status: 'ciorna' })
  const [f, setF] = useState(() => dinProfil(profil))
  const [coristi, setCoristi] = useState(() => [coristGol()])
  const [judete, setJudete] = useState([])
  const [liste, setListe] = useState({})
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const listeJudet = useListeJudet(f.judet, f.localitate)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    Promise.all([incarcaJudete(), incarcaListe()])
      .then(([j, l]) => {
        setJudete(j)
        setListe(l)
      })
      .catch(() => setEroare('Listele nu s-au putut încărca. Reîncarcă pagina.'))
  }, [])

  useEffect(() => {
    if (!idRuta) return
    incarcaCor(idRuta)
      .then((c) => {
        if (!c) return setCor(false)
        setCor(c)
        setF(dinCor(c))
        setCoristi(c.coristi.length ? coristiDin(c.coristi) : [coristGol()])
      })
      .catch(() => setEroare('Corul nu s-a putut încărca. Reîncarcă pagina.'))
  }, [idRuta])

  useEffect(() => {
    document.title = `${idRuta ? 'Editează corul' : 'Adaugă cor'} · Cantus Mundi`
  }, [idRuta])

  if (cor === false) return <Navigate to="/platforma/coruri" replace />
  if (cor === null) return <p className="muted">Se încarcă…</p>
  if (!editabil(cor.status)) return <Navigate to={`/platforma/coruri/${cor.id}`} replace />

  const schimbaJudet = (v) => setF((s) => ({ ...s, judet: v, localitate: '', localitateText: '', institutie: '', instDen: '', instTip: '' }))

  function verifica(trimite) {
    if (f.denumire.trim().length < 2) return 'Scrie denumirea corului.'
    if (f.email_institutie.trim() && !EMAIL.test(f.email_institutie.trim())) return 'E-mailul instituției nu pare valid.'
    if (f.institutie === ALTA && (f.instDen.trim().length < 3 || !f.instTip)) return 'Completează denumirea și tipul instituției.'
    const rau = coristi.find((c) => !randGol(c) && c.email_contact.trim() && !EMAIL.test(c.email_contact.trim()))
    if (rau) return `E-mailul coristului ${rau.nume} ${rau.prenume} nu pare valid.`
    if (trimite && !coristi.some((c) => !randGol(c))) return 'Adaugă cel puțin un corist înainte de trimitere.'
    return ''
  }

  async function salveaza(trimite) {
    setEroare('')
    setMesaj('')
    const problema = verifica(trimite)
    if (problema) return setEroare(problema)
    if (trimite && !window.confirm('Trimiți corul la confirmare? Cât timp cererea este în așteptare nu o mai poți modifica (o poți retrage).')) return

    const p_cor = {
      tip_formatie: f.tip_formatie,
      denumire: f.denumire,
      judet_id: f.judet || null,
      localitate_siruta: listeJudet.faraLista ? null : f.localitate || null,
      localitate_text: listeJudet.faraLista ? f.localitateText : null,
      structura_vocala: f.structura_vocala,
      nivel: f.nivel,
      repetitii: f.repetitii,
      categorii_varsta: f.categorii_varsta,
      repertoriu: f.repertoriu,
      institutie_id: f.institutie && f.institutie !== ALTA ? f.institutie : null,
      institutie_denumire: f.institutie === ALTA ? f.instDen : null,
      institutie_tip: f.institutie === ALTA ? f.instTip : null,
      email_institutie: f.email_institutie,
      descriere: f.descriere,
    }
    const p_coristi = coristi.filter((c) => !randGol(c)).map(({ id, nume, prenume, data_nasterii, email_contact, nume_parinte, clasa }) => ({
      id, nume, prenume, data_nasterii, email_contact, nume_parinte, clasa,
    }))

    setOcupat(true)
    const { data: idCor, error } = await supabase.rpc('salveaza_cor', { p_id: cor.id || null, p_cor, p_coristi })
    if (error) {
      setOcupat(false)
      return setEroare(error.message)
    }
    if (trimite) {
      const { error: e2 } = await supabase.rpc('trimite_cor', { p_id: idCor })
      if (!e2) return navigate(`/platforma/coruri/${idCor}`, { state: { mesaj: 'Corul a fost trimis la confirmare.' } })
      setEroare(`Ciorna a fost salvată, dar nu s-a putut trimite: ${e2.message}`)
    } else {
      setMesaj('Ciorna a fost salvată. Poți reveni oricând din „Corurile mele”.')
    }
    // Reîncărcăm din baza de date: coriștii noi primesc id, iar „Altă instituție” devine instituție din listă.
    const proaspat = await incarcaCor(idCor)
    setCor(proaspat)
    setF(dinCor(proaspat))
    setCoristi(proaspat.coristi.length ? coristiDin(proaspat.coristi) : [coristGol()])
    setOcupat(false)
    if (!cor.id) navigate(`/platforma/coruri/${idCor}/editeaza`, { replace: true })
  }

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/coruri">Corurile mele</Link> › {cor.id ? f.denumire || 'Cor' : 'Adaugă cor'}</div>
      <PageHeader
        titlu={cor.id ? 'Editează corul și coriștii' : 'Adaugă corul și coriștii'}
        text="Completezi o singură dată, într-o singură cerere. Reprezentantul zonal confirmă dirijorul, corul și lista de coriști împreună."
      />
      {cor.status === 'clarificari' && (
        <div className="alert alert-info">
          <strong>{STATUS_COR.clarificari.eticheta}.</strong> {cor.mesaj_decizie || STATUS_COR.clarificari.text}
        </div>
      )}

      <div className="plx-prima-rand">
        <form className="plx-formular formular-lat" onSubmit={(e) => e.preventDefault()}>
          <section className="card plx-sectiune">
            <h2>Despre formație</h2>
            <p className="sub">Datele după care reprezentantul recunoaște corul.</p>
            <div className="rand">
              <Camp label="Tip formație" obligatoriu>
                {(id) => <Select id={id} value={f.tip_formatie} onChange={set('tip_formatie')} optiuni={dinListe(liste.tip_formatie)} />}
              </Camp>
              <Camp label="Denumire" obligatoriu hint={f.denumire.trim() ? `Se afișează ca: ${numeCor(f.tip_formatie, f.denumire.trim())}.` : 'Doar numele, fără „Corul”.'}>
                {(id) => <input id={id} value={f.denumire} onChange={(e) => set('denumire')(e.target.value)} maxLength={150} />}
              </Camp>
            </div>
            <div className="rand">
              <Camp label="Județ" obligatoriu hint="Stabilește reprezentantul zonal care confirmă corul.">
                {(id) => <Select id={id} value={f.judet} onChange={schimbaJudet} optiuni={judete.map((j) => ({ value: String(j.id), label: j.nume }))} gol="Alege județul" />}
              </Camp>
              <CampLocalitate
                judet={f.judet}
                liste={listeJudet}
                value={f.localitate}
                text={f.localitateText}
                onChange={set('localitate')}
                onText={set('localitateText')}
                hint="Mediul (urban sau rural) se completează automat din localitate."
              />
            </div>
            <div className="rand">
              <Camp label="Structură vocală" obligatoriu>
                {(id) => <Select id={id} value={f.structura_vocala} onChange={set('structura_vocala')} optiuni={dinListe(liste.structura_vocala)} />}
              </Camp>
              <Camp label="Nivel de pregătire" optional>
                {(id) => <Select id={id} value={f.nivel} onChange={set('nivel')} optiuni={dinListe(liste.nivel)} gol="Nu precizez" />}
              </Camp>
              <Camp label="Repetiții" optional>
                {(id) => <Select id={id} value={f.repetitii} onChange={set('repetitii')} optiuni={dinListe(liste.repetitii)} gol="Nu precizez" />}
              </Camp>
            </div>
            <Bife legend="Categorie de vârstă / ciclu școlar" obligatoriu optiuni={liste.categorie_varsta} valori={f.categorii_varsta} onChange={set('categorii_varsta')} />
            <Bife legend="Repertoriu abordat" obligatoriu optiuni={liste.repertoriu} valori={f.repertoriu} onChange={set('repertoriu')} hint="Piesele concrete se completează mai târziu, la evenimente." />
          </section>

          <section className="card plx-sectiune">
            <h2>Instituția și contact</h2>
            <p className="sub">Necesare pentru invitații oficiale și pentru protocolul de colaborare.</p>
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
              label="Instituție"
              hint="Din lista unităților de învățământ din județ. Dacă lipsește: „Altă instituție” (parohie, asociație, casă de cultură)."
            />
            <Camp label="E-mail instituție" obligatoriu hint="Aici se trimit invitațiile la evenimente.">
              {(id) => <input id={id} type="email" value={f.email_institutie} onChange={(e) => set('email_institutie')(e.target.value)} maxLength={200} />}
            </Camp>
          </section>

          <section className="card plx-sectiune">
            <h2>Coriștii</h2>
            <p className="sub">Corul se poate trimite doar cu cel puțin un corist.</p>
            <TabelCoristi coristi={coristi} onChange={setCoristi} />
            <div className="alert alert-info">Acordurile GDPR nu se trimit acum. Se trimit automat după ce reprezentantul zonal confirmă corul.</div>
          </section>

          <section className="card plx-sectiune">
            <h2>Prezentare</h2>
            <p className="sub">Se folosește când corul este invitat la evenimente.</p>
            <Camp label="Descriere scurtă" optional>
              {(id) => <textarea id={id} rows={3} value={f.descriere} onChange={(e) => set('descriere')(e.target.value)} maxLength={1000} />}
            </Camp>
            <p className="hint">Logo și fotografie: în curând.</p>
          </section>

          {(eroare || listeJudet.eroare) && <div className="alert alert-err" role="alert">{eroare || listeJudet.eroare}</div>}
          {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}
          <div className="butoane">
            <button type="button" className="btn btn-primary" disabled={ocupat} onClick={() => salveaza(true)}>
              {cor.status === 'clarificari' ? 'Retrimite la confirmare' : 'Trimite la confirmare'}
            </button>
            <button type="button" className="btn btn-outline" disabled={ocupat} onClick={() => salveaza(false)}>{ocupat ? 'Se salvează…' : 'Salvează ciorna'}</button>
            <span className="muted">Se poate trimite doar cu cel puțin un corist.</span>
          </div>
        </form>

        <aside className="card plx-urmeaza" aria-label="După ce trimiți">
          <div className="th">După ce trimiți</div>
          <ul>
            <li><span className="nr" aria-hidden="true">1</span>Reprezentantul zonal al județului primește o alertă.</li>
            <li><span className="nr" aria-hidden="true">2</span>Verifică dirijorul, corul și lista de coriști.</li>
            <li><span className="nr" aria-hidden="true">3</span>Vezi statusul în „Corurile mele”.</li>
            <li><span className="nr" aria-hidden="true">4</span>După confirmare se trimit acordurile GDPR și se deschid evenimentele.</li>
          </ul>
          <p className="nota">Poți salva ciorna și continua mai târziu. Ciorna nu e vizibilă reprezentantului.</p>
        </aside>
      </div>
    </>
  )
}
