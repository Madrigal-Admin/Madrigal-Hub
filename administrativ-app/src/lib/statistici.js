// Statisticile punctelor de vânzare, calculate din documente (transfer → magazin, închidere, vânzare site).

// docs: documente neanulate cu adm_linii; puncte: adm_puncte (cu eveniment)
export function statisticiPuncte({ docs, puncte, idx }) {
  const peLocMagazin = new Map(puncte.filter((p) => p.tip === 'magazin').map((p) => [p.loc_id, p]))
  const pePunct = new Map(puncte.map((p) => [p.id, { punct: p, plecat: 0, vandut: 0, gratuit: 0, retur: 0, valoare: 0, incasat: 0, peArticol: new Map() }]))
  const peLuna = Array.from({ length: 12 }, () => ({ magazine: 0, site: 0 }))
  const peArticol = new Map()

  for (const d of docs) {
    if (d.anulat) continue
    if (d.tip === 'transfer') {
      const p = peLocMagazin.get(d.in_loc_id)
      if (!p) continue
      for (const l of d.adm_linii || []) pePunct.get(p.id).plecat += Number(l.cantitate)
    }
    if (d.tip === 'inchidere' || d.tip === 'vanzare') {
      const s = pePunct.get(d.punct_id)
      if (!s) continue
      const luna = Number(String(d.data).slice(5, 7)) - 1
      for (const l of d.adm_linii || []) {
        const q = Number(l.cantitate)
        if (l.fel === 'vandut') {
          const v = q * Number(l.pret || 0)
          s.vandut += q
          s.valoare += v
          peLuna[luna][d.tip === 'vanzare' ? 'site' : 'magazine'] += v
          const a = peArticol.get(l.articol_id) || { buc: 0, valoare: 0 }
          a.buc += q; a.valoare += v
          peArticol.set(l.articol_id, a)
          s.peArticol.set(l.articol_id, (s.peArticol.get(l.articol_id) || 0) + q)
        } else if (l.fel === 'gratuit') s.gratuit += q
        else if (l.fel === 'retur') s.retur += q
      }
      s.incasat += Number(d.incasat || 0)
    }
  }

  const lista = [...pePunct.values()]
  const magazineInchise = lista.filter((s) => s.punct.tip === 'magazin' && s.punct.stare === 'inchis')
  const site = lista.find((s) => s.punct.tip === 'site')
  const valoareMagazine = magazineInchise.reduce((x, s) => x + s.valoare, 0)
  const incasatMagazine = magazineInchise.reduce((x, s) => x + Number(s.punct.incasat_numerar || 0) + Number(s.punct.incasat_card || 0), 0)
  const plecatInchise = magazineInchise.reduce((x, s) => x + s.plecat, 0)
  const vandutInchise = magazineInchise.reduce((x, s) => x + s.vandut, 0)
  const top = [...peArticol.entries()]
    .map(([id, x]) => ({ cheie: id, eticheta: idx.art.get(id)?.denumire || '—', ...x }))
    .sort((a, b) => b.valoare - a.valoare)
  const peOras = new Map()
  for (const s of magazineInchise) {
    const o = s.punct.oras || '—'
    peOras.set(o, (peOras.get(o) || 0) + s.valoare)
  }
  return {
    pePunct,
    magazineInchise,
    valoareMagazine,
    incasatMagazine,
    valoareSite: site?.valoare || 0,
    incasatSite: site?.incasat || 0,
    procentVandut: plecatInchise > 0 ? vandutInchise / plecatInchise : null,
    peLuna,
    top,
    peOras: [...peOras.entries()].map(([o, v]) => ({ cheie: o, eticheta: o, valoare: v })).sort((a, b) => b.valoare - a.valoare),
  }
}
