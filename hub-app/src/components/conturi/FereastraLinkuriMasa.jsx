import { useState } from 'react'
import Fereastra from '@shared/Fereastra'
import Alegere from '@shared/Alegere'
import { dataRo, genereazaLinkuri, stareCont } from '../../lib/conturi'
import { descarcaCsv, tiparesteFoi } from './foiQr'

// Linkuri de activare pentru toți angajații activi fără cont, în doi pași: pe cine, apoi cum le împarți
// (foi A4 cu cod QR, câte una pe om, sau lista CSV pentru Excel / WhatsApp).
export default function FereastraLinkuriMasa({ angajati, stari, departments, onClose, onSchimbare }) {
  const [departament, setDepartament] = useState('')
  const [siCuLink, setSiCuLink] = useState(false)
  const [alese, setAlese] = useState(null) // Set; null = toți cei afișați
  const [rezultat, setRezultat] = useState(null)
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')

  const numeDep = (id) => departments.find((d) => d.id === id)?.name || ''
  const candidati = angajati
    .filter((a) => a.activ && a.email && !stari.get(a.id)?.are_cont)
    .filter((a) => !departament || a.departament_id === departament)
    .sort((a, b) => numeDep(a.departament_id).localeCompare(numeDep(b.departament_id), 'ro') || a.nume_complet.localeCompare(b.nume_complet, 'ro'))
  const areLink = (a) => stareCont(a, stari.get(a.id)).cod === 'trimis'
  const eligibili = candidati.filter((a) => siCuLink || !areLink(a))
  const selectie = alese ?? new Set(eligibili.map((a) => a.id))
  const numarAlesi = eligibili.filter((a) => selectie.has(a.id)).length

  function comuta(id, da) {
    const n = new Set(selectie)
    if (da) n.add(id); else n.delete(id)
    setAlese(n)
  }

  async function genereaza() {
    setEroare(''); setLucru(true)
    try {
      const ids = eligibili.filter((a) => selectie.has(a.id)).map((a) => a.id)
      const rez = await genereazaLinkuri(ids, 'activare')
      const dupaId = new Map(angajati.map((a) => [a.id, a]))
      setRezultat(rez.map((r) => {
        const a = dupaId.get(r.angajat_id)
        return { nume: a.nume_complet, departament: numeDep(a.departament_id), email: a.email, cod: r.cod, expira_la: r.expira_la, scop: 'activare' }
      }).sort((x, y) => x.departament.localeCompare(y.departament, 'ro') || x.nume.localeCompare(y.nume, 'ro')))
      onSchimbare()
    } catch (e) {
      setEroare(e.message)
    }
    setLucru(false)
  }

  function tipareste() {
    const w = window.open('', '_blank')
    if (!w) return setEroare('Browserul a blocat fereastra de tipărire. Permite ferestrele noi pentru acest site și încearcă din nou.')
    tiparesteFoi(w, rezultat)
  }

  function inchide() {
    if (rezultat && !window.confirm('Ai tipărit foile sau ai descărcat lista? După ce închizi, linkurile nu se mai pot vedea (doar genera altele).')) return
    onClose()
  }

  const buton = 'inline-flex min-h-[40px] items-center rounded-lg px-4 text-sm font-medium disabled:opacity-50'

  if (rezultat) {
    return (
      <Fereastra titlu="Linkuri pentru toți fără cont" subtitlu="Pasul 2 din 2 · cum le împarți" onClose={inchide} latime="max-w-[860px]"
        subsol={<button type="button" onClick={inchide} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>Închide</button>}>
        <div className="space-y-4 p-4 sm:p-5">
          <p className="rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-800">
            <span className="font-medium">Gata: {rezultat.length} linkuri noi, valabile până pe {dataRo(rezultat[0]?.expira_la)}.</span>{' '}
            Linkurile întregi se văd doar acum. Poți folosi ambele variante.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Varianta titlu="Foi tipărite cu QR" text="Câte o pagină A4 pe angajat, ordonate pe departamente. Le împarți în plic sau la repetiție.">
              <button type="button" onClick={tipareste} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>Tipărește {rezultat.length} foi</button>
            </Varianta>
            <Varianta titlu="Lista pentru Excel" text="Nume, departament, email, link și mesajul gata scris pentru WhatsApp. Fișierul e confidențial: șterge-l după ce trimiți.">
              <button type="button" onClick={() => descarcaCsv(rezultat)} className={`${buton} border border-slate-300 text-slate-800 hover:bg-slate-50`}>Descarcă lista</button>
            </Varianta>
          </div>
          <p className="text-sm text-slate-500">În lista de angajați apare acum „Link trimis” și data la care expiră. Pentru un singur om poți genera oricând altul.</p>
          {eroare && <p className="text-sm text-red-600">{eroare}</p>}
        </div>
      </Fereastra>
    )
  }

  return (
    <Fereastra titlu="Linkuri pentru toți fără cont" subtitlu="Pasul 1 din 2 · pe cine" onClose={onClose} latime="max-w-[760px]"
      subsol={<>
        <button type="button" onClick={onClose} className={`${buton} border border-slate-300 text-slate-800 hover:bg-slate-50`}>Anulează</button>
        <button type="button" disabled={lucru || numarAlesi === 0} onClick={genereaza} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>
          {lucru ? 'Se generează...' : `Generează ${numarAlesi} ${numarAlesi === 1 ? 'link' : 'linkuri'}`}
        </button>
      </>}>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-60">
            <Alegere value={departament} onChange={(e) => { setDepartament(e.target.value); setAlese(null) }} aria-label="Departament"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Toate departamentele</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Alegere>
          </div>
          <label className="flex min-h-[40px] items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={siCuLink} onChange={(e) => { setSiCuLink(e.target.checked); setAlese(null) }} />
            Și cei care au deja un link valabil (primesc unul nou, cel vechi nu mai merge)
          </label>
        </div>
        <div className="max-h-[46vh] overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input type="checkbox" aria-label="Alege toți" checked={eligibili.length > 0 && eligibili.every((a) => selectie.has(a.id))}
                    onChange={(e) => setAlese(new Set(e.target.checked ? eligibili.map((a) => a.id) : []))} />
                </th>
                <th className="px-3 py-2 font-medium">Nume</th>
                <th className="px-3 py-2 font-medium">Departament</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {candidati.map((a) => {
                const blocat = !siCuLink && areLink(a)
                return (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <input type="checkbox" disabled={blocat} aria-label={`Alege ${a.nume_complet}`} checked={!blocat && selectie.has(a.id)} onChange={(e) => comuta(a.id, e.target.checked)} />
                    </td>
                    <td className={`px-3 py-2 ${blocat ? 'text-slate-400' : 'text-slate-800'}`}>{a.nume_complet}</td>
                    <td className="px-3 py-2 text-slate-500">{numeDep(a.departament_id) || '—'}</td>
                    <td className="px-3 py-2 text-xs text-amber-800">{areLink(a) ? `are deja un link valabil (expiră ${dataRo(stari.get(a.id)?.link_expira)})` : ''}</td>
                  </tr>
                )
              })}
              {candidati.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-500">Toți angajații activi din selecție au deja cont.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-slate-500">Alese: <span className="font-medium text-slate-800">{numarAlesi}</span> din {candidati.length} angajați activi fără cont. Linkurile merg 14 zile.</p>
        {eroare && <p className="text-sm text-red-600">{eroare}</p>}
      </div>
    </Fereastra>
  )
}

function Varianta({ titlu, text, children }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4">
      <p className="text-base font-medium text-slate-800">{titlu}</p>
      <p className="flex-1 text-sm text-slate-500">{text}</p>
      <div>{children}</div>
    </div>
  )
}
