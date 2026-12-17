// Lista angajaților (nume), încărcată o singură dată pe sesiune.
let promisiune = null

export function incarcaAngajati(supabase) {
  if (!promisiune) {
    promisiune = supabase
      .from('angajati')
      .select('id, nume_complet, activ')
      .order('nume_complet')
      .then(({ data }) => data || [])
  }
  return promisiune
}

export const numeAngajat = (lista, id) => lista.find((a) => a.id === id)?.nume_complet || '—'

// „Ana Popescu" → „Ana P."
export const numeScurt = (nume) => {
  const p = String(nume || '').trim().split(/\s+/)
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || '—'
}
