import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import Alegere from '@shared/Alegere'
import { STARI } from '../../../lib/istoricHr'

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Tiparul unic al listelor de angajați din HR (Recuperări, Vechime, Medicina muncii, Evaluări):
 * titlu + descriere + acțiuni, căutare, filtru de departament, (filtru de stare, dacă rândurile au `stare`),
 * tabel pe tot ecranul (web) sau carduri (telefon). Click pe un rând = `onAlege(rand)`.
 *
 * randuri: [{ id, nume, departament, stare?, ...ce-ți trebuie în coloane }]
 * coloane (după Angajat și Departament): [{ antet, celula: (rand) => nod, dreapta?: bool, clasa?: string }]
 * telefon: { secundar: (rand) => text, dreapta: (rand) => nod }
 */
export default function ListaAngajati({ titlu, descriere, actiuni, randuri, coloane, telefon, onAlege, eticheta, incarca }) {
  const [cauta, setCauta] = useState('')
  const [dept, setDept] = useState('')
  const [stare, setStare] = useState('')

  const departamente = useMemo(() => [...new Set(randuri.map((r) => r.departament).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ro')), [randuri])
  const cuStari = randuri.some((r) => r.stare)
  const dupaCautare = useMemo(() => {
    const q = norm(cauta.trim())
    return randuri.filter((r) => (!q || norm(r.nume).includes(q)) && (!dept || r.departament === dept))
  }, [randuri, cauta, dept])
  const numara = (s) => dupaCautare.filter((r) => r.stare === s).length
  const vizibile = stare ? dupaCautare.filter((r) => r.stare === stare) : dupaCautare

  return (
    <div>
      <div className="mb-3.5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[19px] font-semibold text-ink">{titlu}</h2>
          {descriere && <p className="mt-0.5 text-[13px] text-slate-500">{descriere}</p>}
        </div>
        {actiuni && <div className="flex flex-wrap items-center gap-2">{actiuni}</div>}
      </div>

      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-[340px]">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={cauta}
            onChange={(e) => setCauta(e.target.value)}
            placeholder="Caută după nume…"
            aria-label="Caută după nume"
            className="h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus-ring sm:h-[38px]"
          />
        </div>
        {departamente.length > 1 && (
          <Alegere value={dept} onChange={(e) => setDept(e.target.value)} className="h-[42px] min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-ring sm:h-[38px]">
            <option value="">Toate departamentele</option>
            {departamente.map((d) => <option key={d} value={d}>{d}</option>)}
          </Alegere>
        )}
        {cuStari && (
          <div className="flex max-w-full gap-1.5 overflow-x-auto sm:gap-0 sm:overflow-hidden sm:rounded-lg sm:border sm:border-slate-300 sm:bg-white">
            {[['', 'Toate', dupaCautare.length], ...Object.entries(STARI).map(([k, v]) => [k, v.eticheta, numara(k)])].map(([k, e, n]) => (
              <button
                key={k || 'toate'}
                type="button"
                aria-pressed={stare === k}
                onClick={() => setStare(k)}
                className={`min-h-[36px] flex-none whitespace-nowrap px-3.5 text-[13px] focus-ring max-sm:rounded-full max-sm:border ${
                  stare === k ? 'bg-[#EEEFF1] font-bold text-ink max-sm:border-[#26282D]' : 'text-slate-600 max-sm:border-[#DFE0E3] max-sm:bg-white'
                }`}
              >
                {e} <span className="font-medium text-slate-500">{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {incarca ? (
        <p className="text-sm text-slate-500">Se încarcă…</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-3.5 py-2.5">Angajat</th>
                  <th className="px-3.5 py-2.5">Departament</th>
                  {coloane.map((c) => <th key={c.antet} className={`px-3.5 py-2.5 ${c.dreapta ? 'text-right' : ''}`}>{c.antet}</th>)}
                  <th className="w-10 px-3" />
                </tr>
              </thead>
              <tbody>
                {vizibile.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => onAlege(r)}
                    onKeyDown={(e) => e.key === 'Enter' && onAlege(r)}
                    tabIndex={0}
                    aria-label={`${eticheta || 'Detalii'}, ${r.nume}`}
                    className="group cursor-pointer border-t border-slate-100 hover:bg-slate-50 focus-ring"
                  >
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-ink">{r.nume}</td>
                    <td className="px-3.5 py-2.5 text-slate-600">{r.departament || '—'}</td>
                    {coloane.map((c) => <td key={c.antet} className={`px-3.5 py-2.5 align-middle text-slate-600 ${c.dreapta ? 'text-right' : ''} ${c.clasa || ''}`}>{c.celula(r)}</td>)}
                    <td className="px-3 text-slate-300 group-hover:text-[#876B44]"><ChevronRight size={16} /></td>
                  </tr>
                ))}
                {vizibile.length === 0 && (
                  <tr><td colSpan={coloane.length + 3} className="px-4 py-6 text-center text-sm text-slate-400">Niciun angajat găsit.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white sm:hidden">
            {vizibile.map((r) => (
              <button key={r.id} type="button" onClick={() => onAlege(r)} className="flex min-h-[62px] w-full items-center gap-2.5 border-b border-slate-100 px-3.5 py-2 text-left last:border-0 focus-ring">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold text-ink">{r.nume}</span>
                  <span className="block text-[13px] text-slate-500">{telefon.secundar(r)}</span>
                </span>
                <span className="flex-none text-right">{telefon.dreapta(r)}</span>
                <ChevronRight size={16} className="flex-none text-slate-300" />
              </button>
            ))}
            {vizibile.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">Niciun angajat găsit.</p>}
          </div>
        </>
      )}
    </div>
  )
}
