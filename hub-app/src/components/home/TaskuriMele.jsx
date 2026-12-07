import { useMemo, useState } from 'react'
import { GRUPE, esteDeschis, grupa } from './date'
import TabelTaskuri from '../taskuri/TabelTaskuri'
import ButonExport from '../taskuri/ButonExport'
import BaraFiltre, { SubsolFiltre } from '../taskuri/BaraFiltre'
import { aplicaFiltre, filtreExport, useFiltre } from '../../lib/taskuri/filtre'

// Secțiunile listei (constantă, ca tabelul să nu se recalculeze degeaba). Taskurile închise stau la final, separat.
const INCHISE = 'Terminate și anulate'
const GRUPARE = { ordine: [...GRUPE, INCHISE], fn: (t) => (esteDeschis(t) ? grupa(t) : INCHISE) }

// `stare` + `setStare` vin din Dashboard (cifrele rapide de sus aprind aceeași stare ca dropdown-ul „Stare").
export default function TaskuriMele({ taskuri, stare, setStare, ctx, onOpen, vedere = 'atribuite', setVedere, comutator = null }) {
  const [eroare, setEroare] = useState('')
  const f0 = useFiltre({ stareImplicita: 'active' })
  // starea „Stare" e ținută de Dashboard (cifrele rapide de sus o comandă), restul filtrelor sunt ale listei
  const f = { ...f0, stare, setStare, reset: () => { setStare('active'); f0.setTipuri([]); f0.setTaguri([]); f0.setText('') } }
  const sortareImplicita = !f.sortare
  const noi = useMemo(() => taskuri.filter((t) => ctx?.necitite?.[t.id]).length, [taskuri, ctx])
  const farResp = useMemo(() => taskuri.filter((t) => esteDeschis(t) && !t.responsabil_id && t.tip !== 'solicitare').length, [taskuri])
  const stariExtra = [
    ...(vedere === 'atribuite' && (noi > 0 || stare === 'noi') ? ['noi'] : []),
    ...(vedere === 'deschise' && (farResp > 0 || stare === 'fara_resp') ? ['fara_resp'] : []),
  ]
  const vizibile = useMemo(() => aplicaFiltre(taskuri, f, ctx), [taskuri, stare, f.tipuri, f.taguri, f.text, ctx]) // eslint-disable-line react-hooks/exhaustive-deps
  const nume = vedere === 'deschise' ? 'taskuri-deschise-de-mine' : 'taskurile-mele'

  return (
    <section aria-label="Taskurile mele" className="min-w-0 overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white">
      <div className="px-4 py-3.5 sm:px-[18px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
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
          <ButonExport taskuri={vizibile} ctx={ctx} numeFisier={nume} clasa="hidden sm:inline-flex" filtre={[['Listă', vedere === 'deschise' ? 'Deschise de mine' : 'Taskurile mele'], ...filtreExport(f, ctx)]} />
        </div>
        <BaraFiltre f={f} baza={taskuri} ctx={ctx} stariExtra={stariExtra} />
      </div>
      {eroare && <p className="px-5 pb-2 text-sm text-rose-600">{eroare}</p>}

      {vizibile.length > 0 ? (
        <div className="border-t border-[#E5E6E8]">
          <TabelTaskuri taskuri={vizibile} ctx={ctx} onOpen={onOpen} onEroare={setEroare} arataEveniment grupare={sortareImplicita ? GRUPARE : null} sortare={f.sortare} onSortare={f.setSortare} />
        </div>
      ) : (
        <div className="border-t border-[#F0F0F2] px-5 py-7 text-center text-sm text-[#6B6E75]">
          {taskuri.length === 0 ? 'Nu ai niciun task alocat. Când primești unul, apare aici.' : 'Niciun task pentru filtrele alese.'}
        </div>
      )}
      <SubsolFiltre f={f} baza={taskuri} afisate={vizibile.length} ctx={ctx} />
    </section>
  )
}
