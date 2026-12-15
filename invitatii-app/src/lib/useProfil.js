import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'

// Conținutul e-mailului pentru un eveniment (subiect, mesaj, afiș), citit proaspăt din baza de date.
// Pașii 2 și 3 din fereastra evenimentului îl citesc de fiecare dată când se deschid, ca să nu rămână o versiune veche.
export function useProfil(evenimentId) {
  const [profil, setProfil] = useState(undefined) // undefined = se încarcă; null = încă nu există
  useEffect(() => {
    let anulat = false
    supabase
      .from('invitatii_profil_eveniment')
      .select('subiect_email, mesaj_intro, afis_url')
      .eq('eveniment_id', evenimentId)
      .maybeSingle()
      .then(({ data }) => {
        if (!anulat) setProfil(data || null)
      })
    return () => {
      anulat = true
    }
  }, [evenimentId])
  return profil
}
