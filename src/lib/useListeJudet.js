import { useEffect, useMemo, useState } from 'react'
import { colator, detaliuLocalitate, incarcaInstitutii, incarcaLocalitati } from './liste.js'

// Localitățile și instituțiile unui județ, gata de pus în liste cu căutare.
// localitati === null cât timp se încarcă; faraLista = județ fără localități (ex. Internațional).
export default function useListeJudet(judet, localitateAleasa) {
  const [date, setDate] = useState({ judet: null, localitati: null, institutii: [], eroare: '' })

  useEffect(() => {
    if (!judet) return
    let activ = true
    Promise.all([incarcaLocalitati(judet), incarcaInstitutii(judet)])
      .then(([localitati, institutii]) => activ && setDate({ judet, localitati, institutii, eroare: '' }))
      .catch(() => activ && setDate({ judet, localitati: [], institutii: [], eroare: 'Listele județului nu s-au putut încărca. Reîncarcă pagina.' }))
    return () => {
      activ = false
    }
  }, [judet])

  const actuale = judet && date.judet === judet
  const localitati = actuale ? date.localitati : null

  const itemeLocalitati = useMemo(
    () => (localitati || []).map((l) => ({ key: String(l.siruta), label: l.nume, sub: detaliuLocalitate(l), search: `${l.nume} ${l.nume_parinte || ''}` })),
    [localitati],
  )

  const institutii = actuale ? date.institutii : null
  const itemeInstitutii = useMemo(
    () =>
      (institutii || [])
        .map((i) => ({
          key: i.id,
          label: i.denumire,
          sub: [i.localitati?.nume || i.localitate_text, i.statut === 'AR' && i.denumire_pj ? `structură a ${i.denumire_pj}` : '', i.validata ? '' : 'adăugată de tine, în verificare']
            .filter(Boolean)
            .join(' · '),
          search: `${i.denumire} ${i.denumire_scurta || ''} ${i.denumire_pj || ''} ${i.localitati?.nume || ''}`,
          aici: Boolean(localitateAleasa) && String(i.siruta) === String(localitateAleasa),
        }))
        .sort((a, b) => Number(b.aici) - Number(a.aici) || colator.compare(a.label, b.label)),
    [institutii, localitateAleasa],
  )

  return {
    incarcat: Boolean(localitati),
    faraLista: Boolean(localitati) && localitati.length === 0,
    itemeLocalitati,
    itemeInstitutii,
    eroare: actuale ? date.eroare : '',
  }
}
