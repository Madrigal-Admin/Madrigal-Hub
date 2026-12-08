import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth, ROLURI, STATUSURI } from '../auth/AuthContext.jsx'
import { numeAfisat } from '../lib/nume.js'
import { incarcaZone } from '../lib/cereri.js'
import { PageHeader } from './pages.jsx'
import { SITE_URL } from '../lib/config.js'

const TIPURI_ADMIN = ['admin_general', 'reprezentant_zonal']

function Ajutor() {
  return (
    <details className="pl-help">
      <summary>Cine este Admin și cine este Utilizator?</summary>
      <p><strong>Adminii</strong> sunt angajații care gestionează platforma: <strong>Admin General</strong> (vede și gestionează tot, inclusiv site-ul public) și <strong>Reprezentant Zonal</strong> (aprobă conturi și lucrează cu regiunile lui).</p>
      <p><strong>Utilizatorii</strong> sunt <strong>Dirijorii</strong> (își înregistrează corurile și coriștii) și <strong>Coriștii</strong>. Dirijorii își creează singuri cont pe site și intră imediat, fără aprobare; reprezentantul regiunii confirmă mai târziu corul, împreună cu coriștii.</p>
    </details>
  )
}

function useReincarcare(incarca) {
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  async function ruleaza(promise) {
    setEroare('')
    setOcupat(true)
    const { error } = await promise
    setOcupat(false)
    if (error) setEroare(error.message)
    await incarca()
    return !error
  }
  return { eroare, ocupat, ruleaza }
}

function Utilizatori() {
  const { user, profil, esteAdmin } = useAuth()
  const [judeteMele, setJudeteMele] = useState(null)
  const [rows, setRows] = useState([])
  const [judete, setJudete] = useState({})
  const [filtru, setFiltru] = useState('toate')
  const [eroareIncarcare, setEroareIncarcare] = useState('')

  const incarca = useCallback(async () => {
    const [p, j] = await Promise.all([
      supabase.from('profile').select('*, institutii!institutie_id(denumire), localitati!localitate_siruta(nume)').in('rol', ['dirijor', 'corist']).order('creat_la', { ascending: false }),
      supabase.from('judete').select('id, nume'),
    ])
    setEroareIncarcare(p.error ? p.error.message : '')
    setRows(p.data || [])
    setJudete(Object.fromEntries((j.data || []).map((x) => [x.id, x.nume])))
  }, [])
  useEffect(() => {
    incarca()
  }, [incarca])
  // Reprezentantul vede dirijorii din toată țara, dar modifică doar conturile din regiunile lui.
  useEffect(() => {
    incarcaZone(profil, esteAdmin)
      .then((z) => setJudeteMele(z.judeteMele))
      .catch(() => setJudeteMele(new Set()))
  }, [profil, esteAdmin])
  const pot = (r) => esteAdmin || Boolean(judeteMele?.has(r.judet_id))
  const { eroare, ocupat, ruleaza } = useReincarcare(incarca)
  const seteaza = (id, status) => ruleaza(supabase.rpc('seteaza_status', { p_profil: id, p_status: status }))

  const vizibile = rows.filter((r) => filtru === 'toate' || r.status === filtru)
  return (
    <>
      <div className="filters">
        {['toate', 'aprobat', 'inactiv', 'in_asteptare', 'respins'].map((s) => (
          <button key={s} className={`chip ${filtru === s ? 'on' : ''}`} onClick={() => setFiltru(s)}>
            {s === 'toate' ? 'Toate' : STATUSURI[s]} ({s === 'toate' ? rows.length : rows.filter((r) => r.status === s).length})
          </button>
        ))}
      </div>
      {(eroare || eroareIncarcare) && <div className="alert alert-err" role="alert">{eroare || eroareIncarcare}</div>}
      {vizibile.length === 0 && <p className="muted">Nu există utilizatori în această categorie.</p>}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Nume</th><th>Contact</th><th>Județ / localitate</th><th>Rol</th><th>Status</th><th>Acțiuni</th></tr>
          </thead>
          <tbody>
            {vizibile.map((r) => (
              <tr key={r.id}>
                <td><strong>{numeAfisat(r) || '—'}</strong><div className="meta">{r.institutii?.denumire}</div></td>
                <td>{r.email}<div className="meta">{r.telefon}</div></td>
                <td>{judete[r.judet_id] || '—'}<div className="meta">{r.localitati?.nume || r.localitate}</div></td>
                <td>{ROLURI[r.rol]}</td>
                <td><span className={`badge badge-${r.status}`}>{STATUSURI[r.status]}</span></td>
                <td className="row-actions">
                  {!pot(r) && <span className="meta">altă regiune</span>}
                  {pot(r) && r.status !== 'aprobat' && <button className="btn btn-small btn-primary" disabled={ocupat} onClick={() => seteaza(r.id, 'aprobat')}>{r.status === 'in_asteptare' ? 'Aprobă' : 'Reactivează'}</button>}
                  {pot(r) && r.status === 'in_asteptare' && <button className="btn btn-small btn-outline" disabled={ocupat} onClick={() => seteaza(r.id, 'respins')}>Respinge</button>}
                  {pot(r) && r.status === 'aprobat' && r.id !== user.id && <button className="btn btn-small btn-outline" disabled={ocupat} onClick={() => seteaza(r.id, 'inactiv')}>Dezactivează</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Admini() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [regiuni, setRegiuni] = useState([])
  const [legaturi, setLegaturi] = useState([])
  const [editat, setEditat] = useState(null) // { id, selectate: Set }
  const [invitatii, setInvitatii] = useState([])
  const [inv, setInv] = useState({ nume: '', email: '', rol: 'reprezentant_zonal', functie: '', regiuni: new Set() })
  const [codNou, setCodNou] = useState(null) // { nume, email, cod } — codul se vede o singură dată
  const [copiat, setCopiat] = useState(false)

  const incarca = useCallback(async () => {
    const [p, r, l, i] = await Promise.all([
      supabase.from('profile').select('*').in('rol', TIPURI_ADMIN).eq('status', 'aprobat').order('nume'),
      supabase.from('regiuni').select('id, nume').order('nume'),
      supabase.from('reprezentanti_regiuni').select('*'),
      supabase.from('invitatii_admini').select('id, email, nume, rol, regiuni, functie, stare, creat_la, expira_la, folosita_la, incercari').order('creat_la', { ascending: false }).limit(50),
    ])
    setInvitatii(i.data || [])
    setRows(p.data || [])
    setRegiuni(r.data || [])
    setLegaturi(l.data || [])
  }, [])
  useEffect(() => {
    incarca()
  }, [incarca])
  const { eroare, ocupat, ruleaza } = useReincarcare(incarca)

  const numeRegiuni = (id) =>
    legaturi.filter((l) => l.profil_id === id).map((l) => regiuni.find((r) => r.id === l.regiune_id)?.nume).filter(Boolean)

  async function invita(e) {
    e.preventDefault()
    setCopiat(false)
    setCodNou(null)
    const { data, error } = await supabase.rpc('invita_admin', {
      p_nume: inv.nume, p_email: inv.email, p_rol: inv.rol, p_regiuni: inv.rol === 'reprezentant_zonal' ? [...inv.regiuni] : [], p_functie: inv.functie || null,
    })
    if (error) return ruleaza(Promise.resolve({ error }))
    setCodNou({ nume: inv.nume.trim(), email: inv.email.trim().toLowerCase(), cod: data })
    setInv({ nume: '', email: '', rol: inv.rol, functie: '', regiuni: new Set() })
    await incarca()
  }
  async function codNouPentru(i) {
    setCopiat(false)
    setCodNou(null)
    const { data, error } = await supabase.rpc('regenereaza_cod_invitatie', { p_id: i.id })
    if (error) return ruleaza(Promise.resolve({ error }))
    setCodNou({ nume: i.nume, email: i.email, cod: data })
    await incarca()
  }
  function bifeazaInv(rid) {
    const s = new Set(inv.regiuni)
    s.has(rid) ? s.delete(rid) : s.add(rid)
    setInv({ ...inv, regiuni: s })
  }
  const mesajInvitatie = codNou && `Bună, ${codNou.nume}! Ai fost invitat în platforma Cantus Mundi. Intră pe ${SITE_URL}/cont/invitatie, scrie adresa ${codNou.email} și codul ${codNou.cod}, apoi alege-ți parola.`
  async function copiaza() {
    try {
      await navigator.clipboard.writeText(mesajInvitatie)
      setCopiat(true)
    } catch {
      setCopiat(false)
    }
  }
  const stareInvitatie = (i) => {
    if (i.stare === 'folosita') return ['Folosită', 'ok']
    if (i.stare === 'anulata') return ['Anulată', 'off']
    if (new Date(i.expira_la) <= new Date()) return ['Expirată', 'off']
    if (i.incercari >= 5) return ['Blocată (coduri greșite)', 'off']
    return ['În așteptare', 'wait']
  }
  function deschide(a) {
    setEditat({ id: a.id, selectate: new Set(legaturi.filter((l) => l.profil_id === a.id).map((l) => l.regiune_id)) })
  }
  function bifeaza(rid) {
    const s = new Set(editat.selectate)
    s.has(rid) ? s.delete(rid) : s.add(rid)
    setEditat({ ...editat, selectate: s })
  }
  async function salveaza() {
    if (await ruleaza(supabase.rpc('seteaza_regiuni_admin', { p_profil: editat.id, p_regiuni: [...editat.selectate] }))) setEditat(null)
  }

  return (
    <>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <section className="plx-invitatie">
        <h3>Invită un admin nou</h3>
        <p className="note">Introdu numele și e-mailul. Primești un cod pe care i-l dai persoanei; ea își alege singură parola pe pagina de invitație.</p>
        <form onSubmit={invita}>
          <div className="plx-invitatie-camp">
            <input value={inv.nume} onChange={(e) => setInv({ ...inv, nume: e.target.value })} required placeholder="Nume și prenume" aria-label="Numele persoanei invitate" />
            <input type="email" required value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} placeholder="E-mail" aria-label="E-mailul persoanei invitate" />
            <select value={inv.rol} onChange={(e) => setInv({ ...inv, rol: e.target.value })} aria-label="Tipul de admin">
              {TIPURI_ADMIN.map((t) => (<option key={t} value={t}>{ROLURI[t]}</option>))}
            </select>
            <input value={inv.functie} onChange={(e) => setInv({ ...inv, functie: e.target.value })} placeholder="Funcția (opțional)" aria-label="Funcția în instituție" />
          </div>
          {inv.rol === 'reprezentant_zonal' && (
            <div className="checks plx-invitatie-reg">
              <span className="meta">Regiuni:</span>
              {regiuni.map((r) => (
                <label key={r.id} className="check"><input type="checkbox" checked={inv.regiuni.has(r.id)} onChange={() => bifeazaInv(r.id)} />{r.nume}</label>
              ))}
              {regiuni.length === 0 && <span className="meta">Nu există regiuni încă. Le poți atribui și mai târziu.</span>}
            </div>
          )}
          <button className="btn btn-primary btn-small" disabled={ocupat}>Creează invitația</button>
        </form>
        {codNou && (
          <div className="plx-cod" role="status">
            <div className="plx-cod-sus">Invitație pentru <strong>{codNou.nume}</strong> ({codNou.email}). Codul se vede doar acum.</div>
            <div className="plx-cod-val">{codNou.cod}</div>
            <p className="plx-cod-mesaj">{mesajInvitatie}</p>
            <div className="row-actions">
              <button type="button" className="btn btn-small btn-primary" onClick={copiaza}>{copiat ? 'Copiat' : 'Copiază mesajul'}</button>
              <button type="button" className="btn btn-small btn-outline" onClick={() => setCodNou(null)}>Închide</button>
            </div>
          </div>
        )}
      </section>

      {invitatii.length > 0 && (
        <section className="plx-invitatie">
          <h3>Invitații trimise</h3>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Persoana</th><th>Tip</th><th>Stare</th><th>Valabilă până</th><th>Acțiuni</th></tr></thead>
              <tbody>
                {invitatii.map((i) => {
                  const [eticheta, ton] = stareInvitatie(i)
                  const activa = i.stare === 'in_asteptare'
                  return (
                    <tr key={i.id}>
                      <td><strong>{i.nume}</strong><div className="meta">{i.email}</div></td>
                      <td>{ROLURI[i.rol]}</td>
                      <td><span className={`plx-stare plx-stare-${ton}`}>{eticheta}</span></td>
                      <td>{i.stare === 'folosita' ? `folosită pe ${new Date(i.folosita_la).toLocaleDateString('ro-RO')}` : new Date(i.expira_la).toLocaleDateString('ro-RO')}</td>
                      <td className="row-actions">
                        {activa && <button className="btn btn-small btn-outline" disabled={ocupat} onClick={() => codNouPentru(i)}>Cod nou</button>}
                        {activa && (
                          <button className="btn btn-small btn-outline" disabled={ocupat}
                            onClick={() => window.confirm(`Anulezi invitația pentru ${i.nume}?`) && ruleaza(supabase.rpc('anuleaza_invitatie', { p_id: i.id }))}>
                            Anulează
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <h3 className="plx-invitatie-titlu">Adminii activi</h3>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Nume</th><th>E-mail</th><th>Tip de admin</th><th>Regiuni</th><th>Acțiuni</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td><strong>{numeAfisat(a) || '—'}</strong></td>
                <td>{a.email}</td>
                <td>
                  <select value={a.rol} disabled={ocupat || a.id === user.id} aria-label={`Tipul de admin pentru ${a.nume || a.email}`}
                    onChange={(e) => ruleaza(supabase.rpc('schimba_tip_admin', { p_profil: a.id, p_rol: e.target.value }))}>
                    {TIPURI_ADMIN.map((t) => (<option key={t} value={t}>{ROLURI[t]}</option>))}
                  </select>
                </td>
                <td>
                  {a.rol === 'admin_general' ? 'Toate' : editat?.id === a.id ? (
                    <div className="checks">
                      {regiuni.map((r) => (
                        <label key={r.id} className="check"><input type="checkbox" checked={editat.selectate.has(r.id)} onChange={() => bifeaza(r.id)} />{r.nume}</label>
                      ))}
                      {regiuni.length === 0 && <span className="meta">Nu există regiuni încă.</span>}
                    </div>
                  ) : (numeRegiuni(a.id).join(', ') || <span className="meta">nicio regiune</span>)}
                </td>
                <td className="row-actions">
                  {a.rol === 'reprezentant_zonal' && (editat?.id === a.id ? (
                    <>
                      <button className="btn btn-small btn-primary" disabled={ocupat} onClick={salveaza}>Salvează</button>
                      <button className="btn btn-small btn-outline" onClick={() => setEditat(null)}>Renunță</button>
                    </>
                  ) : (
                    <button className="btn btn-small btn-outline" onClick={() => deschide(a)}>Alege regiuni</button>
                  ))}
                  {a.id !== user.id && (
                    <button className="btn btn-small btn-outline" disabled={ocupat}
                      onClick={() => window.confirm(`Retragi drepturile de admin pentru ${a.nume || a.email}? Contul devine inactiv.`) && ruleaza(supabase.rpc('retrage_admin', { p_profil: a.id }))}>
                      Retrage drepturile
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function Conturi() {
  const { esteAdmin } = useAuth()
  const [tab, setTab] = useState('utilizatori')
  return (
    <>
      <PageHeader
        titlu="Conturi și aprobări"
        text={esteAdmin ? 'Adminii și utilizatorii platformei: numiri și dezactivări.' : 'Dirijorii din toată țara. Poți modifica doar conturile din regiunile tale.'}
      />
      <Ajutor />
      {esteAdmin && (
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'utilizatori'} className={tab === 'utilizatori' ? 'on' : ''} onClick={() => setTab('utilizatori')}>Utilizatori</button>
          <button role="tab" aria-selected={tab === 'admini'} className={tab === 'admini' ? 'on' : ''} onClick={() => setTab('admini')}>Admini</button>
        </div>
      )}
      {tab === 'admini' && esteAdmin ? <Admini /> : <Utilizatori />}
    </>
  )
}
