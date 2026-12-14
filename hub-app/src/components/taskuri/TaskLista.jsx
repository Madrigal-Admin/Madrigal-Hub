import { useMemo, useState } from 'react'
import { inputCls } from '../../lib/taskuri/ui'
import { aplicaFiltre, filtreExport, useFiltre } from '../../lib/taskuri/filtre'
import { Gol } from './Mici'
import TabelTaskuri, { SelectorColoane } from './TabelTaskuri'
import { useColoane } from '../../lib/taskuri/editare'
import ButonExport from './ButonExport'
import BaraFiltre, { SubsolFiltre } from './BaraFiltre'
import Alegere from '@shared/Alegere'

// Lista de taskuri cu filtre (aceleași reguli ca în „Taskurile mele"). Statusul se schimbă direct din listă.
// `stareImplicita`: ce se vede la deschidere (implicit „Active"; „Toate" în Setări).
export default function TaskLista({ taskuri, ctx, onOpen, arataEveniment = true, arataResponsabil = true, doarCitire = false, numeFisier = 'taskuri', status, onStatus, resp: respExtern, onResp, extraFiltre = null, stareImplicita = 'active' }) {
  const f0 = useFiltre({ stareImplicita })
  // Starea și responsabilul pot fi comandate din exterior (cardurile și graficele din „Echipa mea"); altfel își țin singure starea.
  const stare = status ?? f0.stare
  const setStare = onStatus ?? f0.setStare
  const [respInt, setRespInt] = useState('')
  const resp = respExtern ?? respInt
  const setResp = onResp ?? setRespInt
  const f = { ...f0, stare, setStare, reset: () => { setStare(stareImplicita); setResp(''); f0.setTipuri([]); f0.setTaguri([]); f0.setText('') } }
  const [eroare, setEroare] = useState('')
  const coloaneStare = useColoane()

  const responsabili = useMemo(() => {
    const ids = [...new Set(taskuri.map((t) => t.responsabil_id).filter(Boolean))]
    return ids.map((id) => ({ id, nume: ctx.nume(id) })).sort((a, b) => a.nume.localeCompare(b.nume, 'ro'))
  }, [taskuri, ctx])

  // responsabilul se aplică înainte de restul filtrelor (cifrele din dropdown țin cont de el)
  const baza = useMemo(() => taskuri.filter((t) => (resp === '__nimeni' ? !t.responsabil_id : resp ? t.responsabil_id === resp : true)), [taskuri, resp])
  const vizibile = useMemo(() => aplicaFiltre(baza, f, ctx), [baza, stare, f0.tipuri, f0.taguri, f0.text, ctx]) // eslint-disable-line react-hooks/exhaustive-deps

  const selectResp = arataResponsabil && (
    <Alegere className={`${inputCls} !w-auto !min-h-[34px] !rounded-[8px]`} value={resp} onChange={(e) => setResp(e.target.value)} aria-label="Responsabil">
      <option value="">Toți responsabilii</option>
      <option value="__nimeni">Fără responsabil</option>
      {responsabili.map((r) => <option key={r.id} value={r.id}>{r.nume}</option>)}
    </Alegere>
  )

  return (
    <div>
      <div className="mb-3 rounded-xl border border-[#E5E6E8] bg-white px-4 py-3">
        <BaraFiltre
          f={f}
          baza={baza}
          ctx={ctx}
          dreapta={(
            <>
              {selectResp}
              {extraFiltre}
              {!doarCitire && <span className="hidden sm:block"><SelectorColoane compact coloane={coloaneStare[0]} schimba={coloaneStare[1]} /></span>}
              <ButonExport taskuri={vizibile} ctx={ctx} numeFisier={numeFisier} clasa="!min-h-[34px] !rounded-[8px]" filtre={[...filtreExport(f, ctx), ['Responsabil', resp === '__nimeni' ? 'Fără responsabil' : resp ? ctx.nume(resp) : 'Toți']]} />
            </>
          )}
        />
      </div>

      {eroare && <p className="mb-2 text-sm text-rose-600">{eroare}</p>}

      {vizibile.length === 0 ? (
        <Gol>{taskuri.length === 0 ? 'Nu există taskuri aici încă.' : 'Niciun task pentru filtrele alese.'}</Gol>
      ) : (
        <div className="overflow-hidden rounded-xl bg-white">
          <TabelTaskuri taskuri={vizibile} ctx={ctx} onOpen={onOpen} onEroare={setEroare} arataEveniment={arataEveniment} doarCitire={doarCitire} sortare={f0.sortare} onSortare={f0.setSortare} coloaneStare={doarCitire ? null : coloaneStare} />
        </div>
      )}
      <div className="mt-0 overflow-hidden rounded-b-xl bg-white"><SubsolFiltre f={f} baza={baza} afisate={vizibile.length} ctx={ctx} /></div>
    </div>
  )
}
