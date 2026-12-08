import { Link } from 'react-router-dom'
import { useSite } from './SiteContext.jsx'

// Bara de sus a paginilor de cont (creare cont, autentificare, „Datele proprii”): sigla și, în dreapta, ce transmite pagina.
export default function BaraSus({ children }) {
  const { settings } = useSite()
  const brand = settings.brand || {}
  return (
    <header className="plx-bara">
      <Link to="/" aria-label={`${brand.nume || 'Cantus Mundi'} – pagina de start`}>
        <img src={brand.logo_url || '/brand/logo-cantus-mundi.png'} alt={brand.nume || 'Cantus Mundi'} />
      </Link>
      <div className="plx-bara-dr">{children}</div>
    </header>
  )
}
