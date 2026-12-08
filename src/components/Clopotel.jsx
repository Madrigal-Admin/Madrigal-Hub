import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { formatDataOra } from '../lib/coruri.js'
import { esteRolAdmin, useAuth } from '../auth/AuthContext.jsx'

// Unde duce o notificare: adminii (reprezentant, Admin General) la cerere, dirijorul la pagina corului.
const destinatie = (n, admin) => (admin ? `/platforma/cereri/${n.cor_id}` : `/platforma/coruri/${n.cor_id}`)

// Clopoțelul din bara de sus: ultimele notificări, cu cele necitite marcate.
export default function Clopotel() {
  const { profil } = useAuth()
  const admin = esteRolAdmin(profil?.rol)
  const [lista, setLista] = useState([])
  const [deschis, setDeschis] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ref = useRef(null)

  const incarca = useCallback(async () => {
    const { data } = await supabase.from('notificari').select('id, tip, cor_id, text, citita, creat_la').order('creat_la', { ascending: false }).limit(20)
    setLista(data || [])
  }, [])

  useEffect(() => {
    incarca()
  }, [incarca, pathname])
  useEffect(() => {
    const t = setInterval(incarca, 60000)
    return () => clearInterval(t)
  }, [incarca])
  useEffect(() => {
    if (!deschis) return
    const inchide = (e) => !ref.current?.contains(e.target) && setDeschis(false)
    const esc = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', inchide)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', inchide)
      document.removeEventListener('keydown', esc)
    }
  }, [deschis])

  const necitite = lista.filter((n) => !n.citita).length

  async function deschide(n) {
    setDeschis(false)
    if (!n.citita) await supabase.rpc('marcheaza_notificari', { p_ids: [n.id] })
    if (n.cor_id) navigate(destinatie(n, admin))
    incarca()
  }

  async function toateCitite() {
    await supabase.rpc('marcheaza_notificari', { p_ids: null })
    incarca()
  }

  return (
    <div className="clopotel" ref={ref}>
      <button className="clopotel-btn" aria-expanded={deschis} aria-label={`Notificări${necitite ? `, ${necitite} necitite` : ''}`} onClick={() => setDeschis(!deschis)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4zM10 21h4" />
        </svg>
        {necitite > 0 && <span className="clopotel-nr">{necitite}</span>}
      </button>
      {deschis && (
        <div className="clopotel-panou">
          <div className="clopotel-cap">
            <strong>Notificări</strong>
            {necitite > 0 && <button className="link-btn" onClick={toateCitite}>Marchează toate ca citite</button>}
          </div>
          {lista.length === 0 && <p className="muted">Nu ai notificări.</p>}
          <ul>
            {lista.map((n) => (
              <li key={n.id}>
                <button className={n.citita ? '' : 'noua'} onClick={() => deschide(n)}>
                  <span>{n.text}</span>
                  <span className="meta">{formatDataOra(n.creat_la)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
