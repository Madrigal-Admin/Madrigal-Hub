import { useAuth } from '../../auth/AuthContext.jsx'
import { InCurand } from '../pages.jsx'
import CoruriMele from './CoruriMele.jsx'
import ListaCereri from '../cereri/ListaCereri.jsx'

// Paginile de editare a corului: doar pentru dirijori.
export function DoarDirijor({ children }) {
  const { profil } = useAuth()
  return profil.rol === 'dirijor' ? children : <InCurand />
}

// „/platforma/coruri”: dirijorul își vede corurile; adminii, toate corurile trimise.
export function Coruri() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <ListaCereri key="coruri" mod="coruri" />
  return profil.rol === 'dirijor' ? <CoruriMele /> : <InCurand />
}
