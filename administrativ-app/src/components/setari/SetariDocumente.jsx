import { useEffect, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { mesajEroare } from '../../lib/format'
import { Btn, Camp, Card, Eroare, INPUT, SeIncarca } from '../ui'

// Datele care apar pe documentele Word: instituția și semnatarii.
export default function SetariDocumente() {
  const [inst, setInst] = useState(null)
  const [sem, setSem] = useState(null)
  const [mesaj, setMesaj] = useState('')
  const [eroare, setEroare] = useState('')

  useEffect(() => {
    supabase.from('adm_setari').select('cheie, valoare').in('cheie', ['institutie', 'semnatari']).then(({ data, error }) => {
      if (error) return setEroare(error.message)
      const s = Object.fromEntries((data || []).map((x) => [x.cheie, x.valoare]))
      setInst({ nume: '', cui: '', adresa: '', ...s.institutie })
      setSem({ gestionar: '', aprobat_nume: '', aprobat_functie: '', ...s.semnatari, comisieText: (s.semnatari?.comisie || []).join(', ') })
    })
  }, [])

  async function salveaza() {
    setEroare(''); setMesaj('')
    const { comisieText, ...restSem } = sem
    const { error } = await supabase.from('adm_setari').upsert([
      { cheie: 'institutie', valoare: inst, updated_at: new Date().toISOString() },
      { cheie: 'semnatari', valoare: { ...restSem, comisie: comisieText.split(',').map((x) => x.trim()).filter(Boolean) }, updated_at: new Date().toISOString() },
    ])
    if (error) return setEroare(mesajEroare(error))
    setMesaj('Salvat. Documentele generate de acum înainte folosesc aceste date.')
  }

  if (!inst || !sem) return eroare ? <Eroare>{eroare}</Eroare> : <SeIncarca />
  const si = (k) => (e) => setInst((x) => ({ ...x, [k]: e.target.value }))
  const ss = (k) => (e) => setSem((x) => ({ ...x, [k]: e.target.value }))

  return (
    <Card className="max-w-3xl space-y-4">
      <div>
        <h2 className="text-[15px] font-medium">Antetul documentelor</h2>
        <p className="text-xs text-[#6B6E75]">Apare pe NIR, bonuri, procese-verbale și raportul magazinului. Până primim modelele contabilității, documentele folosesc un șablon comun.</p>
      </div>
      <Camp eticheta="Instituția"><input className={INPUT} value={inst.nume} onChange={si('nume')} maxLength={200} /></Camp>
      <div className="grid gap-3 sm:grid-cols-2">
        <Camp eticheta="CUI"><input className={INPUT} value={inst.cui} onChange={si('cui')} maxLength={30} /></Camp>
        <Camp eticheta="Adresa"><input className={INPUT} value={inst.adresa} onChange={si('adresa')} maxLength={200} /></Camp>
      </div>
      <h2 className="pt-2 text-[15px] font-medium">Semnatari</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Camp eticheta="Gestionar"><input className={INPUT} value={sem.gestionar} onChange={ss('gestionar')} maxLength={120} /></Camp>
        <Camp eticheta="Aprobă (nume)"><input className={INPUT} value={sem.aprobat_nume} onChange={ss('aprobat_nume')} maxLength={120} /></Camp>
        <Camp eticheta="Aprobă (funcția)"><input className={INPUT} value={sem.aprobat_functie} onChange={ss('aprobat_functie')} maxLength={120} /></Camp>
      </div>
      <Camp eticheta="Comisia de recepție / inventariere" ajutor="Numele, separate prin virgulă"><input className={INPUT} value={sem.comisieText} onChange={ss('comisieText')} maxLength={400} /></Camp>
      <Eroare>{eroare}</Eroare>
      {mesaj && <p className="text-[13px] text-[#217A4B]">{mesaj}</p>}
      <div className="flex justify-end"><Btn variant="primary" onClick={salveaza}>Salvează</Btn></div>
    </Card>
  )
}
