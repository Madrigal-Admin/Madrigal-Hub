import { supabase } from '../../supabaseClient'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { incarcaTaskuri } from '../../lib/taskuri/date'
import { construiesteCtx } from '../../lib/taskuri/drepturi'
import TaskDetaliu from './TaskDetaliu'
import TaskForm from './TaskForm'
import ChecklistAlege from './ChecklistAlege'
import UndoHost from './UndoHost'

const Ctx = createContext(null)
export const useTaskuri = () => useContext(Ctx)

// Încarcă o singură dată datele de taskuri/evenimente pentru tot Hub-ul și ține ferestrele pop-up
// (task nou, detaliu task, checklist) deasupra oricărei pagini — pagina din fundal nu se schimbă.
export function TaskuriProvider({ angajat, accesTooluri, children }) {
  const rol = accesTooluri.find((a) => a.tool === 'taskuri')?.rol || null
  const [date, setDate] = useState(null)
  const [eroare, setEroare] = useState('')
  const [fereastra, setFereastra] = useState(null) // { tip: 'detaliu'|'form'|'checklist', ... }

  const reload = useCallback(async () => {
    try {
      setDate(await incarcaTaskuri())
      setEroare('')
    } catch {
      setEroare('Nu am putut încărca datele. Reîncarcă pagina; dacă persistă, anunță administratorul.')
    }
  }, [])
  useEffect(() => { reload() }, [reload])

  // Sincronizare automată ușoară: la 30 de secunde (cât fila e vizibilă) și când revii pe filă, verificăm doar lista
  // mea de notificări (tsk_necitite, foarte mică). Dacă s-a schimbat (task nou atribuit, mențiune, actualizare), reîncărcăm datele.
  const necititeRef = useRef(null)
  const pmRef = useRef(null) // semnătura evenimentelor în care sunt PM
  useEffect(() => {
    necititeRef.current = date ? date.necitite : null
    pmRef.current = date ? date.evenimente.filter((e) => (e.pm || []).includes(angajat.id)).map((e) => e.id).sort().join('|') : null
  }, [date, angajat.id])
  useEffect(() => {
    const semn = (obiect) => Object.entries(obiect).map(([k, v]) => `${k}:${v}`).sort().join('|')
    let ocupat = false
    const verifica = async () => {
      if (ocupat || document.visibilityState !== 'visible' || !necititeRef.current) return
      ocupat = true
      try {
        const { data, error } = await supabase.from('tsk_necitite').select('task_id, motiv')
        if (error || !data) return
        const acum = Object.fromEntries(data.map((r) => [r.task_id, r.motiv]))
        let schimbat = semn(acum) !== semn(necititeRef.current)
        // Evenimentele la care ești PM: dacă ai fost desemnat (sau scos), reîncărcăm și anunțăm calendarul, fără refresh manual.
        const { data: pm } = await supabase.from('eveniment_pm').select('eveniment_id').eq('angajat_id', angajat.id)
        if (pm && pmRef.current !== null) {
          const semnPm = pm.map((r) => r.eveniment_id).sort().join('|')
          if (semnPm !== pmRef.current) { schimbat = true; window.dispatchEvent(new Event('hub-evenimente-actualizate')) }
        }
        if (schimbat) await reload()
      } finally {
        ocupat = false
      }
    }
    const timer = setInterval(verifica, 30000)
    document.addEventListener('visibilitychange', verifica)
    window.addEventListener('focus', verifica)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', verifica)
      window.removeEventListener('focus', verifica)
    }
  }, [reload, angajat.id])

  // Deschiderea unui task citește eticheta Nou: o scoatem din listă imediat și din baza de date.
  const marcheazaCitit = useCallback(
    async (taskId) => {
      setDate((d) => {
        if (!d || !d.necitite[taskId]) return d
        const { [taskId]: _scos, ...rest } = d.necitite
        return { ...d, necitite: rest }
      })
      await supabase.from('tsk_necitite').delete().eq('task_id', taskId).eq('angajat_id', angajat.id)
    },
    [angajat.id]
  )

  const ctx = useMemo(() => (date ? { ...construiesteCtx(date, angajat, rol), reload, marcheazaCitit } : null), [date, angajat, rol, reload, marcheazaCitit])

  const acte = useMemo(
    () => ({
      deschideTask: (id) => setFereastra({ tip: 'detaliu', id }),
      taskNou: (eveniment, initial) => setFereastra({ tip: 'form', eveniment, initial }),
      checklist: (mod, eveniment) => setFereastra({ tip: 'checklist', mod, eveniment }),
      inchide: () => setFereastra(null),
    }),
    []
  )

  const valoare = useMemo(() => ({ ctx, acte, eroare, areTaskuri: !!rol, areRapoarte: accesTooluri.some((a) => a.tool === 'rapoarte') }), [ctx, acte, eroare, rol, accesTooluri])

  return (
    <Ctx.Provider value={valoare}>
      {children}
      <UndoHost />
      {ctx && fereastra?.tip === 'detaliu' && (
        <TaskDetaliu taskId={fereastra.id} ctx={ctx} onClose={acte.inchide} />
      )}
      {ctx && fereastra?.tip === 'form' && (
        <TaskForm
          ctx={ctx}
          evenimentImplicit={fereastra.eveniment}
          initial={fereastra.initial}
          onClose={acte.inchide}
          onSaved={async () => {
            await reload()
            setFereastra(null)
          }}
        />
      )}
      {ctx && fereastra?.tip === 'checklist' && (
        <ChecklistAlege
          mod={fereastra.mod}
          eveniment={fereastra.eveniment}
          ctx={ctx}
          onClose={acte.inchide}
          onDone={async () => { await reload(); setFereastra(null) }}
        />
      )}
    </Ctx.Provider>
  )
}
