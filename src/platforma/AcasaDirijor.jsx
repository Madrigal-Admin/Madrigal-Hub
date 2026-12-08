import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { STATUS_COR, incarcaCoruriMele } from '../lib/coruri.js'
import { StatusCor } from './coruri/CoruriMele.jsx'
import { Icon } from './Icon.jsx'

// Pașii dirijorului; „gata” se calculează din corurile lui.
function pasi(coruri) {
  const trimis = coruri.some((c) => c.status !== 'ciorna')
  const confirmat = coruri.some((c) => c.status === 'confirmat')
  return [
    { titlu: 'Contul tău', gata: true },
    { titlu: 'Datele tale', gata: true },
    { titlu: 'Adaugi corul', gata: trimis },
    { titlu: 'Adaugi coriștii', gata: trimis },
    { titlu: 'Reprezentantul confirmă', gata: confirmat },
  ]
}

// Ce spune cardul de sus, după cum stau corurile: ciornă, trimis, clarificări sau confirmat.
function mesajSus(coruri) {
  const dupa = (status) => coruri.find((c) => c.status === status)
  if (dupa('confirmat')) return { titlu: 'Corul tău este confirmat', text: 'Evenimentele, materialele și cursurile se deschid pe măsură ce sunt gata.' }
  const clar = dupa('clarificari')
  if (clar) return { titlu: 'Reprezentantul zonal îți cere clarificări', text: 'Citește mesajul, corectează și retrimite corul.', buton: 'Vezi mesajul', la: `/platforma/coruri/${clar.id}` }
  const asteapta = dupa('in_asteptare')
  if (asteapta)
    return {
      titlu: 'Aproape gata: reprezentantul zonal îți verifică corul',
      text: 'Când confirmă corul și coriștii, se deblochează Evenimentele și Materialele și partiturile.',
      buton: 'Vezi statusul cererii',
      la: `/platforma/coruri/${asteapta.id}`,
    }
  const text = 'Completezi datele corului și lista coriștilor. Reprezentantul zonal le confirmă împreună.'
  if (coruri.length) return { titlu: 'Continuă ciorna corului tău', text, buton: 'Continuă ciorna', la: `/platforma/coruri/${coruri[0].id}/editeaza` }
  return { titlu: 'Adaugă primul tău cor', text, buton: 'Adaugă cor', la: '/platforma/coruri/nou' }
}

function CardSus({ coruri }) {
  const lista = pasi(coruri)
  const gata = lista.filter((p) => p.gata).length
  const curent = lista.findIndex((p) => !p.gata)
  const m = mesajSus(coruri)
  return (
    <section className="plx-hero" aria-labelledby="sus">
      <img className="plx-hero-dove" src="/brand/porumbel-alb.png" alt="" aria-hidden="true" />
      <div className="plx-hero-text">
        <div className="eyebrow">{curent === -1 ? 'Totul este gata' : `Pasul ${curent + 1} din 5`}</div>
        <h2 id="sus">{m.titlu}</h2>
        <p>{m.text}</p>
        {m.buton && <Link className="btn" to={m.la}>{m.buton}</Link>}
      </div>
      <div className="plx-inel" role="img" aria-label={`${gata} din 5 pași finalizați`}>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="35" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="7" />
          <circle cx="42" cy="42" r="35" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(gata / 5) * 220} 220`} transform="rotate(-90 42 42)" />
        </svg>
        <b>{gata}/5</b>
      </div>
      <ol className="plx-segm" aria-label="Pașii tăi">
        {lista.map((p, i) => (
          <li key={p.titlu} className={p.gata ? 'gata' : i === curent ? 'cur' : ''}>
            <span />
            <div>{p.titlu}{p.gata && <span className="sr-only"> (gata)</span>}</div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function CorurileTale({ coruri }) {
  return (
    <section className="card plx-sectiune" aria-labelledby="corurile">
      <div className="cap-sectiune">
        <h2 id="corurile">Corurile tale</h2>
        <Link className="btn btn-small btn-tint" to="/platforma/coruri/nou"><Icon name="plus" />Adaugă alt cor</Link>
      </div>
      {coruri.length === 0 && <p className="plx-cor-gol muted">Nu ai încă niciun cor. Folosește butonul de mai sus ca să adaugi primul.</p>}
      {coruri.map((c) => (
        <Link key={c.id} className="plx-cor" to={`/platforma/coruri/${c.id}`}>
          <span className="plx-ic"><Icon name="music" className="" /></span>
          <span className="plx-cor-t">
            <strong>{c.denumire}</strong>
            <span>{STATUS_COR[c.status]?.text}</span>
          </span>
          <StatusCor status={c.status} />
          <Icon name="chevron" className="" />
        </Link>
      ))}
    </section>
  )
}

function Reprezentant() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    supabase.rpc('reprezentanti_zonali_ai_mei').then(({ data }) => setRows(data || []))
  }, [])

  return (
    <section className="card plx-sectiune" aria-labelledby="rz">
      <div className="plx-rz-rand">
        <span className="plx-rz-av"><Icon name="user" className="" /></span>
        <h2 id="rz">Reprezentantul tău zonal</h2>
      </div>
      {rows === null && <p className="muted">Se încarcă…</p>}
      {rows?.length === 0 && <p className="muted">Județul tău nu este încă într-o regiune. Un admin îl va atribui.</p>}
      {rows?.map((r, i) =>
        r.nume ? (
          <div key={i} className="plx-rz">
            <strong>{r.nume}</strong>
            <span className="meta">{r.regiune}</span>
            <span>{r.telefon || '—'}</span>
            <a className="lk" href={`mailto:${r.email}`}>{r.email}</a>
          </div>
        ) : (
          <p key={i} className="muted">Regiunea {r.regiune} nu are încă un reprezentant zonal numit.</p>
        ),
      )}
    </section>
  )
}

function Disponibil({ confirmat }) {
  return (
    <section className="card plx-sectiune" aria-labelledby="disp">
      <h2 id="disp">Disponibil acum</h2>
      <ul className="plx-disp">
        <li><span className="b"><Icon name="tick" className="" /></span>Corurile mele</li>
        <li><span className="b"><Icon name="tick" className="" /></span>Cursuri de formare <span className="muted">(în curând)</span></li>
        <li className="off">
          <span className="b"><Icon name={confirmat ? 'clock' : 'lock'} className="" /></span>
          {confirmat ? 'Evenimente și materiale — în curând' : 'Evenimente și materiale — după confirmare'}
        </li>
      </ul>
    </section>
  )
}

// Acasă pentru dirijor: un card cu pasul curent, apoi corurile, reprezentantul zonal și ce este deschis acum.
export default function AcasaDirijor() {
  const { profil } = useAuth()
  const [coruri, setCoruri] = useState(null)
  useEffect(() => {
    document.title = 'Acasă · Cantus Mundi'
    incarcaCoruriMele()
      .then(setCoruri)
      .catch(() => setCoruri([]))
  }, [])
  if (coruri === null) return <p className="muted">Se încarcă…</p>
  // Bannerul e un mic tutorial: dispare definitiv după primul cor confirmat.
  const areConfirmat = coruri.some((c) => c.status === 'confirmat')
  return (
    <>
      <header className="pl-head">
        <div>
          <h1>Bună, {profil.prenume || profil.nume}</h1>
          <p>Contul tău de dirijor este activ.</p>
        </div>
      </header>
      {!areConfirmat && <CardSus coruri={coruri} />}
      <div className="plx-cols">
        <CorurileTale coruri={coruri} />
        <div>
          <Reprezentant />
          <Disponibil confirmat={areConfirmat} />
        </div>
      </div>
    </>
  )
}
