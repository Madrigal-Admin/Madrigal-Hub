import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { EVENIMENT_COR, STARE_CORIST, STATUS_COR, formatData, formatDataOra, numeCor, stareCorist, varsta } from '../../lib/coruri.js'
import { incarcaZone } from '../../lib/cereri.js'
import { StatusCor } from '../coruri/CoruriMele.jsx'
import { PageHeader } from '../pages.jsx'

function Rand({ eticheta, children }) {
  return (
    <div className="dl-rand">
      <dt>{eticheta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  )
}

const SELECT =
  '*, judete(nume, regiune_id), localitati(nume), institutii(denumire, validata), coristi(*), istoric_cor(id, tip, text, creat_la), ' +
  'coruri_dirijori(principal, profile(id, nume, prenume, telefon, email, localitate, functie, studii, judete(nume)))'

function Decizie({ cor, onGata }) {
  const [mesaj, setMesaj] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)

  async function decide(decizie) {
    setEroare('')
    if (decizie === 'clarificari' && mesaj.trim().length < 5) return setEroare('Scrie dirijorului ce trebuie clarificat.')
    if (decizie === 'confirmat' && !window.confirm(`Confirmi dirijorul, corul „${cor.denumire}” și cei ${cor.coristi.length} coriști?`)) return
    setOcupat(true)
    const { error } = await supabase.rpc('decide_cor', { p_id: cor.id, p_decizie: decizie, p_mesaj: mesaj.trim() || null })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(decizie === 'confirmat' ? 'Corul a fost confirmat. Dirijorul a primit o notificare.' : 'Ai cerut clarificări. Dirijorul a primit mesajul tău.')
  }

  return (
    <aside className="card plx-decizie" aria-labelledby="decizia">
      <div className="th" id="decizia">Decizia ta</div>
      <div className="camp">
        <label htmlFor="mesaj-decizie">Mesaj către dirijor <span className="opt">· obligatoriu la clarificări</span></label>
        <textarea id="mesaj-decizie" rows={4} value={mesaj} onChange={(e) => setMesaj(e.target.value)} maxLength={2000} placeholder="Ex.: Te rugăm să adaugi e-mailul oficial al școlii." />
      </div>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="decizie-butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={() => decide('confirmat')}>Confirmă dirijorul, corul și coriștii</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={() => decide('clarificari')}>Cere clarificări</button>
      </div>
      <p className="hint">
        La confirmare, coriștii devin confirmați, iar instituția adăugată de dirijor intră în listă. Acordurile GDPR se vor trimite automat într-o etapă următoare.
        La clarificări, dirijorul corectează și retrimite.
      </p>
    </aside>
  )
}

// Coriștii noi propuși la un cor confirmat: reprezentantul îi confirmă sau cere corecturi (mesaj obligatoriu).
function CoristiNoi({ cor, propusi, onGata }) {
  const [alesi, setAlesi] = useState(() => new Set(propusi.filter((k) => !k.mesaj_corectare).map((k) => k.id)))
  const [mesaj, setMesaj] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const comuta = (id) => setAlesi((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function decide(decizie) {
    setEroare('')
    if (!alesi.size) return setEroare('Bifează cel puțin un corist.')
    if (decizie === 'corectare' && mesaj.trim().length < 5) return setEroare('Scrie dirijorului ce trebuie corectat.')
    setOcupat(true)
    const { error } = await supabase.rpc('decide_coristi', { p_cor: cor.id, p_ids: [...alesi], p_decizie: decizie, p_mesaj: mesaj.trim() || null })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(decizie === 'confirmat'
      ? `${alesi.size === 1 ? 'Coristul a fost confirmat' : `Cei ${alesi.size} coriști au fost confirmați`}. Dirijorul a primit o notificare.`
      : 'Ai cerut corecturi. Dirijorul a primit mesajul tău.')
  }

  return (
    <aside className="card plx-decizie" aria-labelledby="coristi-noi">
      <div className="th" id="coristi-noi">Coriști noi de confirmat ({propusi.length})</div>
      <ul className="plx-noi">
        {propusi.map((k) => {
          const ani = varsta(k.data_nasterii)
          return (
            <li key={k.id}>
              <label>
                <input type="checkbox" checked={alesi.has(k.id)} onChange={() => comuta(k.id)} />
                <span>
                  <strong>{[k.nume, k.prenume].filter(Boolean).join(' ')}</strong>
                  <span className="meta">{ani ?? '—'} ani · {ani !== null && ani < 16 ? `părinte: ${k.nume_parinte || '—'}` : k.email_contact}</span>
                  {k.mesaj_corectare && <span className="meta">Corectură cerută: „{k.mesaj_corectare}”</span>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="camp">
        <label htmlFor="mesaj-coristi">Mesaj către dirijor <span className="opt">· obligatoriu la corecturi</span></label>
        <textarea id="mesaj-coristi" rows={3} value={mesaj} onChange={(e) => setMesaj(e.target.value)} maxLength={2000} placeholder="Ex.: Verifică data nașterii." />
      </div>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="decizie-butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={() => decide('confirmat')}>Confirmă coriștii bifați</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={() => decide('corectare')}>Cere corecturi</button>
      </div>
      <p className="hint">Corul rămâne confirmat. Coriștii confirmați intră în lista pentru acordurile GDPR, care se vor trimite într-o etapă următoare.</p>
    </aside>
  )
}

// Detaliul unei cereri (macheta R2): dirijor, cor, coriști, verificări automate, cronologie și decizie.
export default function DetaliuCerere() {
  const { id } = useParams()
  const { profil, esteAdmin } = useAuth()
  const [cor, setCor] = useState(null)
  const [verificari, setVerificari] = useState([])
  const [zone, setZone] = useState(null)
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')

  const incarca = useCallback(async () => {
    const [c, v, z] = await Promise.all([
      supabase.from('coruri').select(SELECT).eq('id', id).maybeSingle(),
      supabase.rpc('verificari_cor', { p_id: id }),
      incarcaZone(profil, esteAdmin),
    ])
    if (c.error || !c.data) return setEroare('Cererea nu există sau nu ai acces la ea.')
    c.data.coristi = (c.data.coristi || []).filter((k) => k.stare !== 'scos').sort((a, b) => (a.adaugat_la < b.adaugat_la ? -1 : 1))
    c.data.istoric_cor = (c.data.istoric_cor || []).sort((a, b) => a.id - b.id)
    setCor(c.data)
    setVerificari(v.data || [])
    setZone(z)
  }, [id, profil, esteAdmin])

  useEffect(() => {
    incarca().catch(() => setEroare('Cererea nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  if (eroare && !cor) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!cor || !zone) return <p className="muted">Se încarcă…</p>

  const gestionez = zone.judeteMele.has(cor.judet_id)
  const dirijor = cor.coruri_dirijori.find((d) => d.principal)?.profile
  const secundari = cor.coruri_dirijori.filter((d) => !d.principal && d.profile).map((d) => [d.profile.prenume, d.profile.nume].filter(Boolean).join(' '))
  const propusi = cor.status === 'confirmat' ? cor.coristi.filter((k) => k.stare === 'propus') : []
  const regiune = zone.regiuni.find((r) => r.id === cor.judete?.regiune_id)?.nume
  const sub16 = cor.coristi.filter((k) => (varsta(k.data_nasterii) ?? 99) < 16).length
  const localitate = cor.localitati?.nume || cor.localitate_text

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/cereri">Cereri de confirmat</Link> › {cor.denumire}</div>
      <PageHeader
        titlu={`${dirijor ? [dirijor.prenume, dirijor.nume].filter(Boolean).join(' ') + ' · ' : ''}${numeCor(cor.tip_formatie, cor.denumire)}`}
        text={`Județ ${cor.judete?.nume || '—'} → ${regiune ? `regiunea ${regiune}` : 'fără regiune'}${gestionez ? '' : ' · doar citire'}${cor.trimis_la ? ` · trimis la ${formatDataOra(cor.trimis_la)}` : ''}`}
      >
        <StatusCor status={cor.status} />
      </PageHeader>
      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}

      <div className="plx-prima-rand">
        <div className="plx-formular formular-lat">
          <div className="plx-doua">
            <section className="card plx-sectiune">
              <h2>Dirijor</h2>
              {dirijor ? (
                <dl className="dl">
                  <Rand eticheta="Nume">{[dirijor.prenume, dirijor.nume].filter(Boolean).join(' ')}</Rand>
                  <Rand eticheta="Telefon">{dirijor.telefon && <a className="lk" href={`tel:${dirijor.telefon}`}>{dirijor.telefon}</a>}</Rand>
                  <Rand eticheta="E-mail">{dirijor.email && <a className="lk" href={`mailto:${dirijor.email}`}>{dirijor.email}</a>}</Rand>
                  <Rand eticheta="Localitate">{[dirijor.localitate, dirijor.judete?.nume].filter(Boolean).join(', ')}</Rand>
                  <Rand eticheta="Funcție">{dirijor.functie}</Rand>
                  <Rand eticheta="Studii">{dirijor.studii}</Rand>
                  {secundari.length > 0 && <Rand eticheta="Dirijori secundari">{secundari.join(', ')}</Rand>}
                </dl>
              ) : (
                <p className="muted">Datele dirijorului nu sunt disponibile.</p>
              )}
            </section>
            <section className="card plx-sectiune">
              <h2>Cor</h2>
              <dl className="dl">
                <Rand eticheta="Tip">{[cor.tip_formatie, cor.structura_vocala].filter(Boolean).join(', ')}</Rand>
                <Rand eticheta="Localitate">{localitate && `${localitate}${cor.mediu ? ` (${cor.mediu})` : ''}`}</Rand>
                <Rand eticheta="Instituție">{cor.institutii && `${cor.institutii.denumire}${cor.institutii.validata ? '' : ' (adăugată de dirijor)'}`}</Rand>
                <Rand eticheta="E-mail instituție">{cor.email_institutie}</Rand>
                <Rand eticheta="Categorii de vârstă">{cor.categorii_varsta.join(', ')}</Rand>
                <Rand eticheta="Repertoriu">{cor.repertoriu.join(', ')}</Rand>
                <Rand eticheta="Nivel / repetiții">{[cor.nivel, cor.repetitii].filter(Boolean).join(' · ')}</Rand>
                <Rand eticheta="Descriere">{cor.descriere}</Rand>
              </dl>
            </section>
          </div>

          <section className="card plx-sectiune">
            <h2>Componența corului</h2>
            {!gestionez ? (
              <p className="muted">Datele coriștilor le vede doar reprezentantul regiunii corului.</p>
            ) : (
              <>
                <div className="coristi-cap">
                  <span className="st st-gri">{cor.coristi.length} coriști</span>
                  <span className="st st-galben">{sub16} sub 16 ani</span>
                  <span className="st st-gri">{cor.coristi.length - sub16} de 16 ani sau mai mult</span>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Nume</th><th>Data nașterii</th><th>Vârstă</th><th>Acord GDPR de la</th><th>E-mail</th><th>Clasa</th>{cor.status === 'confirmat' && <th>Stare</th>}</tr>
                    </thead>
                    <tbody>
                      {cor.coristi.map((k) => {
                        const ani = varsta(k.data_nasterii)
                        return (
                          <tr key={k.id}>
                            <td><strong>{[k.nume, k.prenume].filter(Boolean).join(' ')}</strong></td>
                            <td>{formatData(k.data_nasterii)}</td>
                            <td>{ani ?? '—'} ani</td>
                            <td>{ani !== null && ani < 16 ? `părinte: ${k.nume_parinte || '—'}` : 'corist'}</td>
                            <td>{k.email_contact}</td>
                            <td>{k.clasa || '—'}</td>
                            {cor.status === 'confirmat' && (
                              <td><span className={`st ${STARE_CORIST[stareCorist(k)]?.clasa || 'st-gri'}`}>{STARE_CORIST[stareCorist(k)]?.eticheta || k.stare}</span></td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <div className="plx-doua">
            <section className="card plx-sectiune">
              <h2>Verificări automate</h2>
              <ul className="verificari">
                {verificari.map((v) => (
                  <li key={v.cod} className={v.ok ? 'ok' : 'atentie'}>
                    <span className="ic" aria-hidden="true">{v.ok ? '✓' : '!'}</span>
                    <div>
                      <strong>{v.titlu}</strong>
                      {v.detaliu && <div className="meta">{v.detaliu}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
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

        {cor.status === 'in_asteptare' && gestionez ? (
          <Decizie cor={cor} onGata={(m) => { setMesaj(m); incarca() }} />
        ) : propusi.length > 0 && gestionez ? (
          <CoristiNoi key={propusi.map((k) => k.id + (k.mesaj_corectare || '')).join()} cor={cor} propusi={propusi} onGata={(m) => { setMesaj(m); incarca() }} />
        ) : (
          <aside className="card plx-decizie">
            <div className="th">Decizie</div>
            <p>
              {cor.status === 'in_asteptare'
                ? `Decide reprezentantul regiunii ${regiune || 'corului'}.`
                : STATUS_COR[cor.status]?.text}
            </p>
            {cor.decis_la && <p className="meta">Decis la {formatDataOra(cor.decis_la)}</p>}
            {cor.mesaj_decizie && <p className="citat">„{cor.mesaj_decizie}”</p>}
          </aside>
        )}
      </div>
    </>
  )
}
