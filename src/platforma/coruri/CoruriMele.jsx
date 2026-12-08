import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PageHeader } from '../pages.jsx'
import { STATUS_COR, formatData, incarcaCoruriMele } from '../../lib/coruri.js'

export function StatusCor({ status }) {
  const s = STATUS_COR[status] || { eticheta: status, clasa: 'st-gri' }
  return <span className={`st ${s.clasa}`}>{s.eticheta}</span>
}

// „Corurile mele”: lista corurilor dirijorului, cu statusul fiecăruia.
export default function CoruriMele() {
  const [coruri, setCoruri] = useState(null)
  const [eroare, setEroare] = useState('')
  const { state } = useLocation()

  useEffect(() => {
    incarcaCoruriMele()
      .then(setCoruri)
      .catch(() => setEroare('Corurile nu s-au putut încărca. Reîncarcă pagina.'))
  }, [])

  return (
    <>
      <PageHeader titlu="Corurile mele" text="Corurile tale și stadiul fiecărei cereri de confirmare.">
        <Link className="btn btn-primary" to="/platforma/coruri/nou">Adaugă cor</Link>
      </PageHeader>
      {state?.mesaj && <div className="alert alert-ok" role="status">{state.mesaj}</div>}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {coruri === null && !eroare && <p className="muted">Se încarcă…</p>}
      {coruri?.length === 0 && (
        <section className="card plx-primul">
          <div>
            <h2>Nu ai încă niciun cor</h2>
            <p>Completezi datele corului și lista coriștilor într-o singură cerere. Poți salva ciorna și reveni oricând.</p>
          </div>
          <Link className="btn btn-primary" to="/platforma/coruri/nou">Adaugă primul cor</Link>
        </section>
      )}
      {coruri?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Cor</th><th>Localitate</th><th>Coriști</th><th>Status</th><th>Ultima modificare</th></tr>
            </thead>
            <tbody>
              {coruri.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link className="lk" to={`/platforma/coruri/${c.id}`}>{c.denumire}</Link>
                    <div className="meta">{c.tip_formatie || 'Tip neales'}</div>
                  </td>
                  <td>{c.localitati?.nume || c.localitate_text || '—'}<div className="meta">{c.judete?.nume}</div></td>
                  <td>{c.coristi?.[0]?.count ?? 0}</td>
                  <td><StatusCor status={c.status} /></td>
                  <td>{formatData(c.actualizat_la)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
