import { useMemo, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { GRUPE, esteDeschis, grupa } from './date'
import TabelTaskuri, { SelectorColoane } from '../taskuri/TabelTaskuri'
import ButonExport from '../taskuri/ButonExport'
import BaraFiltre, { SubsolFiltre } from '../taskuri/BaraFiltre'
import { aplicaFiltre, filtreExport, useFiltre } from '../../lib/taskuri/filtre'
import { useColoane } from '../../lib/taskuri/editare'
import { mesajEroare } from '../../lib/taskuri/ui'
import { valideazaCampuri } from '../../lib/taskuri/solicitari'
import { useTaskuri } from '../taskuri/TaskuriContext'

// Secțiunile listei (constantă, ca tabelul să nu se recalculeze degeaba). Taskurile închise stau la final, separat.
const INCHISE = 'Terminate și anulate'
const GRUPARE = { ordine: [...GRUPE, INCHISE], fn: (t) => (esteDeschis(t) ? grupa(t) : INCHISE) }

// `stare` + `setStare` vin din Dashboard (cifrele rapide de sus aprind aceeași stare ca dropdown-ul „Stare").
export default function TaskuriMele({ taskuri, stare, setStare, ctx, onOpen, vedere = 'atribuite', setVedere, comutator = null }) {
  const { acte } = useTaskuri()
  const [eroare, setEroare] = useState('')
  const f0 = useFiltre({ stareImplicita: 'active' })
  // starea „Stare" e ținută de Dashboard (cifrele rapide de sus o comandă), restul filtrelor sunt ale listei
  const f = { ...f0, stare, setStare, reset: () => { setStare('active'); f0.setTipuri([]); f0.setTaguri([]); f0.setText('') } }
  const sortareImplicita = !f.sortare
  // „Atribuite mie": coloana Responsabil e ascunsă (ești tu); „Deschise de mine": se vede
  const coloaneStare = useColoane(vedere === 'deschise' ? 'tsk-coloane' : 'tsk-coloane-atribuite', vedere === 'deschise' ? {} : { responsabil: false })
  const noi = useMemo(() => taskuri.filter((t) => ctx?.necitite?.[t.id]).length, [taskuri, ctx])
  const farResp = useMemo(() => taskuri.filter((t) => esteDeschis(t) && !t.responsabil_id && t.tip !== 'solicitare').length, [taskuri])
  const stariExtra = [
    ...(vedere === 'atribuite' && (noi > 0 || stare === 'noi') ? ['noi'] : []),
    ...(vedere === 'deschise' && (farResp > 0 || stare === 'fara_resp') ? ['fara_resp'] : []),
  ]
  const vizibile = useMemo(() => aplicaFiltre(taskuri, f, ctx), [taskuri, stare, f.tipuri, f.taguri, f.text, ctx]) // eslint-disable-line react-hooks/exhaustive-deps
  const nume = vedere === 'deschise' ? 'taskuri-deschise-de-mine' : 'taskurile-mele'

  // „+ Adaugă un task…": doar în „Atribuite mie" și doar cine poate crea taskuri.
  const poateAdauga = vedere === 'atribuite' && (ctx.poateOperational || ctx.poateEveniment)
  async function adaugaRapid(titlu) {
    const deschideFormular = () => { acte.taskNou(undefined, { titlu }); return '' }
    if (!ctx.poateOperational) return deschideFormular() // doar PM: taskul de eveniment are nevoie de eveniment
    // câmpuri obligatorii configurate pentru taskurile operaționale => formularul complet
    const categ = ctx.categorieTip('operational')
    if (categ && valideazaCampuri(ctx.campuriCategorie(categ.id), {})) return deschideFormular()
    // departamentul se deduce doar când e un singur răspuns posibil
    const posibile = ctx.grupuri.filter((g) => g.activ && (ctx.admin || ctx.grupuriCoordonate.has(g.id)))
    const alMeu = posibile.filter((g) => ctx.membri.some((m) => m.grup_id === g.id && m.angajat_id === ctx.me.id))
    let grupId = null
    if (alMeu.length === 1) grupId = alMeu[0].id
    else if (!ctx.admin) {
      if (posibile.length === 1) grupId = posibile[0].id
      else return deschideFormular()
    }
    const { error } = await supabase.from('tsk_taskuri').insert({
      tip: 'operational', titlu, descriere: null, responsabil_id: ctx.me.id, termen: null, prioritate: 'medie',
      link_document: null, tag: null, date_campuri: [], grup_id: grupId, eveniment_id: null, creat_de: ctx.me.id,
    })
    if (error) return mesajEroare(error, 'Nu am putut crea taskul. Încearcă din „Task nou".')
    await ctx.reload()
    return ''
  }

  const comutatorEl = comutator && (
    <div role="group" aria-label="Alege lista" className="flex w-full overflow-hidden rounded-[8px] border border-[#DFE0E3] bg-white sm:inline-flex sm:w-auto">
      {[['atribuite', 'Atribuite mie', comutator[0]], ['deschise', 'Deschise de mine', comutator[1]]].map(([k, eticheta, nr]) => (
        <button key={k} type="button" aria-pressed={vedere === k} onClick={() => setVedere(k)} className={`min-h-[40px] flex-1 whitespace-nowrap px-3 text-[13px] sm:min-h-[32px] sm:flex-none ${vedere === k ? 'bg-[#EEEFF1] font-medium text-[#3A3D44]' : 'text-[#6B6E75] hover:bg-[#F8F8F9]'}`}>
          {eticheta} · {nr}
        </button>
      ))}
    </div>
  )

  return (
    <section aria-label="Taskurile mele" className="min-w-0 overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white">
      <div className="px-4 py-3.5 sm:px-[18px]">
        {!comutator && <h2 className="mb-3 text-[14px] font-semibold">Taskurile mele</h2>}
        <BaraFiltre
          f={f}
          baza={taskuri}
          ctx={ctx}
          stariExtra={stariExtra}
          inceput={comutatorEl}
          dreapta={(
            <>
              <span className="hidden sm:block"><SelectorColoane compact coloane={coloaneStare[0]} schimba={coloaneStare[1]} /></span>
              <ButonExport taskuri={vizibile} ctx={ctx} numeFisier={nume} clasa="hidden !min-h-[34px] !rounded-[8px] sm:inline-flex" filtre={[['Listă', vedere === 'deschise' ? 'Deschise de mine' : 'Taskurile mele'], ...filtreExport(f, ctx)]} />
            </>
          )}
        />
      </div>
      {eroare && <p className="px-5 pb-2 text-sm text-rose-600">{eroare}</p>}

      <div className="border-t border-[#E5E6E8]">
        {(vizibile.length > 0 || poateAdauga) && (
          <TabelTaskuri taskuri={vizibile} ctx={ctx} onOpen={onOpen} onEroare={setEroare} arataEveniment grupare={sortareImplicita ? GRUPARE : null} sortare={f.sortare} onSortare={f.setSortare} coloaneStare={coloaneStare} adaugaRapid={poateAdauga ? adaugaRapid : null} />
        )}
        {vizibile.length === 0 && (
          <div className="border-t border-[#F0F0F2] px-5 py-7 text-center text-sm text-[#6B6E75]">
            {taskuri.length === 0 ? 'Nu ai niciun task alocat. Când primești unul, apare aici.' : 'Niciun task pentru filtrele alese.'}
          </div>
        )}
      </div>
      <SubsolFiltre f={f} baza={taskuri} afisate={vizibile.length} ctx={ctx} />
    </section>
  )
}
