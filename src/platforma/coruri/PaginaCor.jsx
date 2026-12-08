import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import {
  EVENIMENT_COR, STARE_CORIST, STATUS_COR, coristPentruSalvare, editabil, formatData, formatDataOra,
  incarcaCor, incarcaDirijori, numeCor, stareCorist, sub16,
} from '../../lib/coruri.js'
import { StatusCor } from './CoruriMele.jsx'
import TabelCoristi, { coristGol, randGol } from './TabelCoristi.jsx'
import { PageHeader } from '../pages.jsx'

function Rand({ eticheta, children }) {
  return (
    <div className="dl-rand">
      <dt>{eticheta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  )
}

const numeComplet = (p) => [p.prenume, p.nume].filter(Boolean).join(' ') || p.email

// Coriști noi (sau corecturi la cei încă propuși) pentru un cor confirmat. Merg la reprezentant pentru confirmare.
function EditorCoristi({ cor, initial, onGata, onRenunta }) {
  const [randuri, setRanduri] = useState(initial)
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const ref = useRef(null)
  // Acoladele contează: în Chrome nou, scrollIntoView întoarce o promisiune, iar React ar lua-o drept funcție de curățare.
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  async function trimite() {
    setEroare('')
    const pline = randuri.filter((c) => !randGol(c))
    if (!pline.length) return setEroare('Completează cel puțin un corist.')
    setOcupat(true)
    const { error } = await supabase.rpc('propune_coristi', { p_cor: cor.id, p_coristi: pline.map(coristPentruSalvare) })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(
      pline.length === 1
        ? 'Coristul a fost trimis reprezentantului zonal pentru confirmare.'
        : `Cei ${pline.length} coriști au fost trimiși reprezentantului zonal pentru confirmare.`,
    )
  }

  return (
    <section className="card plx-sectiune" ref={ref} aria-labelledby="coristi-noi">
      <h2 id="coristi-noi">Coriști noi</h2>
      <p className="muted">Corul rămâne confirmat. Coriștii noi apar ca „așteaptă confirmarea” până îi confirmă reprezentantul zonal.</p>
      <TabelCoristi coristi={randuri} onChange={setRanduri} />
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={trimite}>Trimite la confirmare</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={onRenunta}>Renunță</button>
      </div>
    </section>
  )
}

// Confirmarea scoaterii unui corist confirmat: se aplică imediat, reprezentantul primește o notificare.
function ScoateCorist({ corist, onGata, onRenunta }) {
  const [motiv, setMotiv] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const nume = [corist.nume, corist.prenume].filter(Boolean).join(' ')

  async function scoate() {
    setEroare('')
    setOcupat(true)
    const { error } = await supabase.rpc('scoate_corist', { p_corist: corist.id, p_motiv: motiv.trim() || null })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(`${nume} a fost scos din cor. Reprezentantul zonal a primit o notificare.`)
  }

  return (
    <section className="card plx-sectiune plx-scoate" aria-labelledby="scoate-titlu">
      <h2 id="scoate-titlu">Scoți pe {nume} din cor?</h2>
      <p className="muted">Se aplică imediat. Coristul rămâne în istoricul corului, iar reprezentantul zonal primește o notificare.</p>
      <div className="camp">
        <label htmlFor="motiv-scoatere">Motiv <span className="opt">· opțional</span></label>
        <input id="motiv-scoatere" value={motiv} onChange={(e) => setMotiv(e.target.value)} maxLength={500} placeholder="Ex.: s-a mutat în alt oraș" />
      </div>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={scoate}>Scoate din cor</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={onRenunta}>Renunță</button>
      </div>
    </section>
  )
}

// Dirijorii corului: principalul adaugă sau scoate secundari; un secundar poate renunța.
function Dirijori({ cor, dirijori, eu, onSchimbare, onPlecat }) {
  const [email, setEmail] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const suntPrincipal = dirijori.some((d) => d.principal && d.profil_id === eu)
  const secundari = dirijori.filter((d) => !d.principal).length

  async function adauga(e) {
    e.preventDefault()
    setEroare('')
    if (!email.trim()) return setEroare('Scrie e-mailul dirijorului.')
    setOcupat(true)
    const { error } = await supabase.rpc('adauga_dirijor_secundar', { p_cor: cor.id, p_email: email.trim() })
    setOcupat(false)
    if (error) return setEroare(error.message)
    setEmail('')
    onSchimbare('Dirijorul secundar a fost adăugat și a primit o notificare.')
  }

  async function scoate(d) {
    const euPlec = d.profil_id === eu
    const intrebare = euPlec
      ? `Renunți la rolul de dirijor secundar la „${cor.denumire}”? Nu vei mai vedea corul și coriștii lui.`
      : `Scoți pe ${numeComplet(d)} din dirijorii corului? Nu va mai vedea corul și coriștii lui.`
    if (!window.confirm(intrebare)) return
    setEroare('')
    setOcupat(true)
    const { error } = await supabase.rpc('scoate_dirijor_secundar', { p_cor: cor.id, p_profil: d.profil_id })
    setOcupat(false)
    if (error) return setEroare(error.message)
    if (euPlec) onPlecat()
    else onSchimbare(`${numeComplet(d)} nu mai este dirijor al corului.`)
  }

  return (
    <section className="card plx-sectiune" aria-labelledby="dirijori-titlu">
      <h2 id="dirijori-titlu">Dirijori</h2>
      <ul className="plx-dirijori">
        {dirijori.map((d) => (
          <li key={d.profil_id}>
            <span className="cor-av" aria-hidden="true">{(d.prenume || d.nume || d.email || '?')[0].toUpperCase()}</span>
            <div className="plx-dirijor-nume">
              <strong title={numeComplet(d)}>{numeComplet(d)}{d.profil_id === eu ? ' (tu)' : ''}</strong>
              <span className="meta" title={d.email}>{d.email}</span>
            </div>
            <span className={`st ${d.principal ? 'st-verde' : 'st-gri'}`}>{d.principal ? 'Principal' : 'Secundar'}</span>
            {!d.principal && (suntPrincipal || d.profil_id === eu) && (
              <button className="btn btn-outline btn-small" disabled={ocupat} onClick={() => scoate(d)}>
                {d.profil_id === eu ? 'Renunț' : 'Scoate'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {suntPrincipal && secundari < 2 && (
        <form className="plx-dirijor-nou" onSubmit={adauga}>
          <div className="camp">
            <label htmlFor="email-secundar">Adaugă dirijor secundar</label>
            <input id="email-secundar" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e-mailul contului lui de dirijor" autoComplete="off" />
          </div>
          <button className="btn btn-tint" type="submit" disabled={ocupat}>Adaugă</button>
        </form>
      )}
      {suntPrincipal && (
        <p className="hint">
          {secundari < 2 ? 'Persoana trebuie să aibă deja cont de dirijor, cu datele completate. ' : 'Corul are deja 2 dirijori secundari. '}
          Un dirijor secundar vede corul și coriștii și poate propune sau scoate coriști.
        </p>
      )}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
    </section>
  )
}

// Pagina unui cor: statusul cererii, datele, dirijorii, coriștii și cronologia, cu acțiunile permise în starea curentă.
export default function PaginaCor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { profil } = useAuth()
  const [cor, setCor] = useState(null)
  const [dirijori, setDirijori] = useState([])
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState(state?.mesaj || '')
  const [ocupat, setOcupat] = useState(false)
  const [editor, setEditor] = useState(null) // rândurile din editorul de coriști noi, sau null
  const [deScos, setDeScos] = useState(null)

  const incarca = useCallback(
    () =>
      Promise.all([incarcaCor(id), incarcaDirijori(id).catch(() => [])])
        .then(([c, d]) => {
          setCor(c || false)
          setDirijori(d)
        })
        .catch(() => setEroare('Corul nu s-a putut încărca. Reîncarcă pagina.')),
    [id],
  )
  useEffect(() => {
    incarca()
  }, [incarca])

  if (cor === false) return <Navigate to="/platforma/coruri" replace />
  if (cor === null) return eroare ? <div className="alert alert-err" role="alert">{eroare}</div> : <p className="muted">Se încarcă…</p>

  const gata = (m) => {
    setEditor(null)
    setDeScos(null)
    setEroare('')
    setMesaj(m)
    incarca()
  }

  async function actiune(rpc, confirmare, dupa) {
    if (!window.confirm(confirmare)) return
    setEroare('')
    setMesaj('')
    setOcupat(true)
    const { error } = await supabase.rpc(rpc, { p_id: cor.id })
    setOcupat(false)
    if (error) return setEroare(error.message)
    dupa()
  }

  async function retrageCorist(k) {
    if (!window.confirm(`Retragi propunerea pentru ${[k.nume, k.prenume].filter(Boolean).join(' ')}? Coristul nu a fost încă confirmat și se șterge.`)) return
    setEroare('')
    setMesaj('')
    const { error } = await supabase.rpc('retrage_corist', { p_corist: k.id })
    if (error) return setEroare(error.message)
    gata('Propunerea a fost retrasă.')
  }

  const retrage = () =>
    actiune('retrage_cor', 'Retragi cererea? Corul revine în ciornă, îl poți corecta și trimite din nou.', () => {
      setMesaj('Cererea a fost retrasă. Corul este din nou ciornă.')
      incarca()
    })
  const sterge = () =>
    actiune('sterge_cor', `Ștergi ciorna „${cor.denumire}” cu toți coriștii ei? Nu se poate anula.`, () => navigate('/platforma/coruri', { replace: true }))

  const st = STATUS_COR[cor.status]
  const localitate = cor.localitati?.nume || cor.localitate_text
  const confirmat = cor.status === 'confirmat'
  const suntPrincipal = dirijori.some((d) => d.principal && d.profil_id === profil.id)
  const confirmati = cor.coristi.filter((k) => k.stare === 'confirmat').length
  const deschideEditor = (randuri) => {
    setDeScos(null)
    setMesaj('')
    setEditor(randuri)
  }
  const randDin = (k) => ({
    cheie: k.id, id: k.id, nume: k.nume || '', prenume: k.prenume || '', data_nasterii: k.data_nasterii || '',
    email_contact: k.email_contact || '', nume_parinte: k.nume_parinte || '', clasa: k.clasa || '',
  })

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/coruri">Corurile mele</Link> › {cor.denumire}</div>
      <PageHeader titlu={numeCor(cor.tip_formatie, cor.denumire) || cor.denumire} text={[localitate, cor.judete?.nume].filter(Boolean).join(', ')}>
        <div className="butoane">
          {editabil(cor.status) && <Link className="btn btn-primary" to={`/platforma/coruri/${cor.id}/editeaza`}>{cor.status === 'clarificari' ? 'Corectează și retrimite' : 'Editează și trimite'}</Link>}
          {confirmat && !editor && <button className="btn btn-primary" onClick={() => deschideEditor([coristGol()])}>Adaugă coriști</button>}
          {cor.status === 'in_asteptare' && <button className="btn btn-outline" disabled={ocupat} onClick={retrage}>Retrage cererea</button>}
          {cor.status === 'ciorna' && suntPrincipal && <button className="btn btn-outline danger" disabled={ocupat} onClick={sterge}>Șterge ciorna</button>}
        </div>
      </PageHeader>

      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}

      <section className={`card plx-stare ${st.clasa}`}>
        <StatusCor status={cor.status} />
        <p>{cor.mesaj_decizie && cor.status === 'clarificari' ? cor.mesaj_decizie : st.text}</p>
        {cor.trimis_la && <span className="meta">Trimis la {formatDataOra(cor.trimis_la)}</span>}
      </section>

      {editor && <EditorCoristi key={editor.map((r) => r.cheie).join()} cor={cor} initial={editor} onGata={gata} onRenunta={() => setEditor(null)} />}
      {deScos && <ScoateCorist key={deScos.id} corist={deScos} onGata={gata} onRenunta={() => setDeScos(null)} />}

      <section className="card plx-sectiune">
        <h2>Coriștii ({cor.coristi.length})</h2>
        {cor.coristi.length === 0 ? (
          <p className="muted">Niciun corist adăugat încă.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Nume</th><th>Data nașterii</th><th>E-mail</th><th>Părinte</th><th>Clasa</th>
                  {confirmat && <><th>Stare</th><th><span className="sr-only">Acțiuni</span></th></>}
                </tr>
              </thead>
              <tbody>
                {cor.coristi.map((k) => {
                  const s = STARE_CORIST[stareCorist(k)]
                  return (
                    <tr key={k.id}>
                      <td><strong>{[k.nume, k.prenume].filter(Boolean).join(' ') || '—'}</strong></td>
                      <td>{formatData(k.data_nasterii) || '—'}{sub16(k.data_nasterii) && <div className="meta">sub 16 ani</div>}</td>
                      <td>{k.email_contact || '—'}</td>
                      <td>{k.nume_parinte || '—'}</td>
                      <td>{k.clasa || '—'}</td>
                      {confirmat && (
                        <>
                          <td>
                            {s && <span className={`st ${s.clasa}`}>{s.eticheta}</span>}
                            {k.mesaj_corectare && <div className="meta">„{k.mesaj_corectare}”</div>}
                          </td>
                          <td className="plx-act">
                            {k.stare === 'confirmat' && confirmati > 1 && (
                              <button className="btn btn-outline btn-small" onClick={() => { setEditor(null); setMesaj(''); setDeScos(k) }}>Scoate</button>
                            )}
                            {k.stare === 'propus' && (
                              <>
                                <button className="btn btn-outline btn-small" onClick={() => deschideEditor([randDin(k)])}>Corectează</button>
                                <button className="btn btn-outline btn-small" onClick={() => retrageCorist(k)}>Retrage</button>
                              </>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {confirmat && confirmati === 1 && <p className="hint">Corul trebuie să rămână cu cel puțin un corist confirmat.</p>}
      </section>

      <div className="plx-doua">
        <section className="card plx-sectiune">
          <h2>Despre formație</h2>
          <dl className="dl">
            <Rand eticheta="Tip formație">{cor.tip_formatie}</Rand>
            <Rand eticheta="Localitate">{localitate && `${localitate}${cor.mediu ? ` (${cor.mediu})` : ''}`}</Rand>
            <Rand eticheta="Structură vocală">{cor.structura_vocala}</Rand>
            <Rand eticheta="Nivel">{cor.nivel}</Rand>
            <Rand eticheta="Repetiții">{cor.repetitii}</Rand>
            <Rand eticheta="Categorii de vârstă">{cor.categorii_varsta.join(', ')}</Rand>
            <Rand eticheta="Repertoriu">{cor.repertoriu.join(', ')}</Rand>
            <Rand eticheta="Instituție">{cor.institutii && `${cor.institutii.denumire}${cor.institutii.validata ? '' : ' (în verificare)'}`}</Rand>
            <Rand eticheta="E-mail instituție">{cor.email_institutie}</Rand>
            <Rand eticheta="Descriere">{cor.descriere}</Rand>
          </dl>
        </section>
        <div className="plx-stiva">
          <Dirijori
            cor={cor}
            dirijori={dirijori}
            eu={profil.id}
            onSchimbare={gata}
            onPlecat={() => navigate('/platforma/coruri', { replace: true, state: { mesaj: `Nu mai ești dirijor la „${cor.denumire}”.` } })}
          />
          <section className="card plx-sectiune">
            <h2>Cronologie</h2>
            <ol className="cronologie">
              {cor.istoric_cor.map((e) => (
                <li key={e.id}>
                  <strong>{EVENIMENT_COR[e.tip] || e.tip}</strong>
                  <span className="meta">{formatDataOra(e.creat_la)}</span>
                  {e.text && <p>{e.text}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  )
}
