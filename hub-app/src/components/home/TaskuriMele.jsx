import { useState } from 'react'
import { GRUPE, esteDeschis, grupa } from './date'
import TabelTaskuri from '../taskuri/TabelTaskuri'
import ButonExport from '../taskuri/ButonExport'

// Secțiunile listei (constantă, ca tabelul să nu se recalculeze degeaba)
const GRUPARE = { ordine: GRUPE, fn: grupa }


function trecePrinFiltru(t, filtru, ctx) {
  if (filtru === 'Toate') return true
  if (filtru === 'Fără responsabil') return esteDeschis(t) && !t.responsabil_id && t.tip !== 'solicitare'
  if (filtru === 'Noi') return !!ctx?.necitite?.[t.id]
  if (filtru === 'Terminate') return t.status === 'terminat'
  return esteDeschis(t) && grupa(t) === filtru
}

export default function TaskuriMele({ taskuri, filtru, setFiltru, ctx, onOpen, vedere = 'atribuite', setVedere, comutator = null }) {
  const [eroare, setEroare] = useState('')
  const deschise = taskuri.filter(esteDeschis)
  const farResp = deschise.filter((t) => !t.responsabil_id && t.tip !== 'solicitare').length
  const noi = taskuri.filter((t) => ctx?.necitite?.[t.id]).length
  const numara = (g) => deschise.filter((t) => grupa(t) === g).length
  const taburi = [
    ['Toate', deschise.length],
    ...((noi > 0 && vedere === 'atribuite') || filtru === 'Noi' ? [['Noi', noi]] : []),
    ...(vedere === 'deschise' && (farResp > 0 || filtru === 'Fără responsabil') ? [['Fără responsabil', farResp]] : []),
    ['Întârziate', numara('Întârziate')],
    ['Azi', numara('Azi')],
    ['Următoarele 7 zile', numara('Următoarele 7 zile')],
    ['Terminate', taskuri.filter((t) => t.status === 'terminat').length],
  ]
  const vizibile = taskuri.filter((t) => trecePrinFiltru(t, filtru, ctx))

  return (
    <section aria-label="Taskurile mele" className="min-w-0 overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-[18px]">
        {comutator ? (
          <div role="group" aria-label="Alege lista" className="inline-flex overflow-hidden rounded-[7px] border border-[#DFE0E3] bg-white">
            {[['atribuite', 'Atribuite mie', comutator[0]], ['deschise', 'Deschise de mine', comutator[1]]].map(([k, eticheta, nr]) => (
              <button key={k} type="button" aria-pressed={vedere === k} onClick={() => setVedere(k)} className={`px-3 py-[7px] text-[13px] ${vedere === k ? 'bg-[#EEEFF1] font-medium text-[#3A3D44]' : 'text-[#6B6E75] hover:bg-[#F8F8F9]'}`}>
                {eticheta} · {nr}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="text-[14px] font-semibold">Taskurile mele</h2>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {taburi.map(([nume, nr]) => (
            <button
              key={nume}
              type="button"
              aria-pressed={filtru === nume}
              onClick={() => setFiltru(nume)}
              className={`min-h-[32px] rounded-[6px] border px-3 text-[13px] ${nume === 'Următoarele 7 zile' || nume === 'Terminate' ? 'hidden sm:block' : ''} ${
                filtru === nume ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F8F8F9]'
              }`}
            >
              {nume === 'Următoarele 7 zile' ? '7 zile' : nume} · {nr}
            </button>
          ))}
          <ButonExport taskuri={vizibile} ctx={ctx} numeFisier={vedere === 'deschise' ? 'taskuri-deschise-de-mine' : 'taskurile-mele'} clasa="hidden sm:inline-flex" filtre={[['Listă', vedere === 'deschise' ? 'Deschise de mine' : 'Taskurile mele'], ['Filtru', filtru]]} />
        </div>
      </div>
      {eroare && <p className="px-5 pb-2 text-sm text-rose-600">{eroare}</p>}

      {vizibile.length > 0 ? (
        <div className="border-t border-[#E5E6E8]">
          <TabelTaskuri taskuri={vizibile} ctx={ctx} onOpen={onOpen} onEroare={setEroare} arataEveniment grupare={filtru === 'Terminate' ? null : GRUPARE} />
        </div>
      ) : (
        <div className="border-t border-[#F0F0F2] px-5 py-7 text-center text-sm text-[#6B6E75]">
          {taskuri.length === 0 ? 'Nu ai niciun task alocat. Când primești unul, apare aici.' : 'Niciun task în această categorie.'}
        </div>
      )}
    </section>
  )
}
