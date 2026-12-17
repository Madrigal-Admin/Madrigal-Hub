import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { toate } from '../../lib/gestiune'
import { incarcaAngajati } from '../../lib/angajati'
import { data, lei, lei2, nr } from '../../lib/format'
import { Btn, Cifra, Cifre, CutieTabel, Eroare, Gol, Pill, SeIncarca, TABEL, TD, TH } from '../ui'
import DocumentForm from '../gestiune/DocumentForm'
import { DocumentDetaliu } from '../gestiune/DocumenteLista'

// Vânzările de pe site: fiecare comandă (sau total pe o perioadă) e un document care scade din Magazie.
export default function SitePagina({ idx, punct, onInapoi, onSchimbare }) {
  const [docs, setDocs] = useState(null)
  const [angajati, setAngajati] = useState([])
  const [nou, setNou] = useState(false)
  const [deschis, setDeschis] = useState(null)
  const [eroare, setEroare] = useState('')

  const incarca = useCallback(() => {
    Promise.all([
      toate(() => supabase.from('adm_documente').select('*, adm_linii(cantitate, pret)').eq('tip', 'vanzare').order('data', { ascending: false })),
      incarcaAngajati(supabase),
    ]).then(([d, a]) => { setDocs(d); setAngajati(a) }).catch((e) => setEroare(e.message))
  }, [])
  useEffect(() => { incarca() }, [incarca])

  const valabile = (docs || []).filter((d) => !d.anulat)
  const valoare = (d) => (d.adm_linii || []).reduce((s, l) => s + Number(l.cantitate) * Number(l.pret || 0), 0)
  const buc = (d) => (d.adm_linii || []).reduce((s, l) => s + Number(l.cantitate), 0)
  const total = valabile.reduce((s, d) => s + valoare(d), 0)
  const reincarca = () => { incarca(); onSchimbare() }

  return (
    <div>
      <button type="button" onClick={onInapoi} className="mb-1 text-[13px] text-[#6B6E75] hover:underline">← Puncte de vânzare</button>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Site</h1>
          <p className="mt-1 text-[13px] text-[#6B6E75]">Comenzile de pe site, introduse de mână deocamdată. Scad direct din Magazie. Legătura automată cu magazinul online se poate adăuga mai târziu.</p>
        </div>
        <Btn variant="primary" onClick={() => setNou(true)}>+ Vânzare de pe site</Btn>
      </div>
      <Eroare>{eroare}</Eroare>
      {!docs ? <SeIncarca /> : (
        <>
          <Cifre>
            <Cifra eticheta="Comenzi" valoare={valabile.length} />
            <Cifra eticheta="Bucăți vândute" valoare={nr(valabile.reduce((s, d) => s + buc(d), 0))} />
            <Cifra eticheta="Valoare" valoare={lei(total)} />
            <Cifra eticheta="Încasat" valoare={lei(valabile.reduce((s, d) => s + Number(d.incasat || 0), 0))} />
          </Cifre>
          {docs.length === 0 ? <Gol>Încă nu ai introdus vânzări de pe site.</Gol> : (
            <CutieTabel>
              <table className={TABEL}>
                <thead><tr>
                  <th scope="col" className={TH}>Document</th>
                  <th scope="col" className={TH}>Data</th>
                  <th scope="col" className={TH}>Comanda</th>
                  <th scope="col" className={`${TH} text-right`}>Bucăți</th>
                  <th scope="col" className={`${TH} text-right`}>Valoare</th>
                  <th scope="col" className={`${TH} text-right`}>Încasat</th>
                </tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id} className={`cursor-pointer hover:bg-[#FAFAFB] ${d.anulat ? 'text-[#A0A3AA] line-through' : ''}`} onClick={() => setDeschis(d)}>
                      <td className={`${TD} font-medium`}>{d.cod} {d.anulat && <Pill culoare="rosu">Anulat</Pill>}</td>
                      <td className={TD}>{data(d.data)}</td>
                      <td className={TD}>{d.referinta || '—'}</td>
                      <td className={`${TD} text-right`}>{nr(buc(d))}</td>
                      <td className={`${TD} text-right`}>{lei2(valoare(d))}</td>
                      <td className={`${TD} text-right`}>{d.incasat != null ? lei2(d.incasat) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CutieTabel>
          )}
        </>
      )}
      {nou && <DocumentForm idx={idx} preset={{ tip: 'vanzare', punct_id: punct.id, blocat: true }} titlu="Vânzare de pe site" onClose={() => setNou(false)} onSalvat={reincarca} />}
      {deschis && <DocumentDetaliu idx={idx} doc={deschis} angajati={angajati} onClose={() => setDeschis(null)} onSchimbare={() => { setDeschis(null); reincarca() }} />}
    </div>
  )
}
