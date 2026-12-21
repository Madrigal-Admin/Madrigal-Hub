import { useState } from 'react'
import Fereastra from '@shared/Fereastra'
import { anuleazaLink, blocheazaCont, dataRo, genereazaLinkuri, stareCont } from '../../lib/conturi'
import VedereLink from './VedereLink'

// Fereastra contului unui angajat (Admin › Angajați):
//  - fără cont: generează linkul de activare (sau unul nou, dacă cel trimis s-a pierdut / a expirat), anulează linkul;
//  - cu cont: link pentru parolă nouă, blocarea contului.
export default function FereastraCont({ angajat, departament, stare, generatDeja, onClose, onSchimbare }) {
  const [link, setLink] = useState(generatDeja || null) // { cod, expira_la, scop } abia generat
  const [lucru, setLucru] = useState(false)
  const [eroare, setEroare] = useState('')
  const s = stareCont(angajat, stare)
  const areCont = !!stare?.are_cont

  async function genereaza(scop) {
    if (stare?.link_scop && !stare.link_expirat && !window.confirm('Linkul trimis deja nu va mai merge. Generezi unul nou?')) return
    setEroare(''); setLucru(true)
    try {
      const [rez] = await genereazaLinkuri([angajat.id], scop)
      if (!rez) throw new Error(scop === 'activare' ? 'Angajatul are deja cont sau nu are email.' : 'Angajatul nu are încă un cont.')
      setLink({ cod: rez.cod, expira_la: rez.expira_la, scop })
      onSchimbare()
    } catch (e) {
      setEroare(e.message)
    }
    setLucru(false)
  }

  async function anuleaza() {
    if (!window.confirm('Anulezi linkul? Nu va mai merge.')) return
    setEroare(''); setLucru(true)
    try {
      await anuleazaLink(angajat.id)
      setLink(null)
      onSchimbare()
    } catch (e) {
      setEroare(e.message)
    }
    setLucru(false)
  }

  async function blocheaza() {
    if (!window.confirm(`Blochezi contul lui ${angajat.nume_complet}? Nu mai poate folosi Hub-ul până îi generezi un link pentru parolă nouă.`)) return
    setEroare(''); setLucru(true)
    try {
      await blocheazaCont(angajat.id)
      onSchimbare()
      onClose()
    } catch (e) {
      setEroare(e.message)
      setLucru(false)
    }
  }

  const titlu = link ? (link.scop === 'parola' ? `Link pentru parolă nouă · ${angajat.nume_complet}` : `Link de activare · ${angajat.nume_complet}`)
    : `Cont în Hub · ${angajat.nume_complet}`
  const buton = 'inline-flex min-h-[40px] items-center rounded-lg px-4 text-sm font-medium disabled:opacity-50'

  return (
    <Fereastra
      titlu={titlu}
      subtitlu={link ? `Generat acum · merge până pe ${dataRo(link.expira_la)}` : `${angajat.email || 'fără email'} · ${s.text.toLowerCase()}`}
      onClose={onClose}
      latime="max-w-[820px]"
      subsol={
        <>
          {link && <button type="button" disabled={lucru} onClick={anuleaza} className={`${buton} mr-auto text-red-600 hover:bg-red-50`}>Anulează linkul</button>}
          {link && <button type="button" disabled={lucru} onClick={() => genereaza(link.scop)} className={`${buton} border border-slate-300 text-slate-800 hover:bg-slate-50`}>Generează altul</button>}
          <button type="button" onClick={onClose} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>{link ? 'Gata' : 'Închide'}</button>
        </>
      }
    >
      {link ? (
        <VedereLink angajat={angajat} departament={departament} link={link} />
      ) : (
        <div className="space-y-4 p-4 sm:p-5">
          {areCont && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Cifra eticheta="Cont creat" valoare={dataRo(stare.cont_creat) || '—'} />
              <Cifra eticheta="Ultima conectare" valoare={stare.ultima_conectare ? dataRo(stare.ultima_conectare) : 'nu s-a conectat încă'} />
            </div>
          )}
          {areCont ? (
            <>
              {stare.blocat && <p className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">Contul e blocat. Ca să-l deblochezi, generează un link pentru parolă nouă și dă-i-l omului.</p>}
              <Actiune titlu="Link pentru parolă nouă" text="Pentru cine și-a uitat parola sau are contul blocat. Merge o singură dată, 3 zile. Parola veche rămâne valabilă până o schimbă.">
                <button type="button" disabled={lucru} onClick={() => genereaza('parola')} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>Generează</button>
              </Actiune>
              {!stare.blocat && (
                <Actiune rosu titlu="Blochează contul" text="Dacă bănuiești că altcineva îl folosește. Accesul se oprește imediat; omul revine doar cu un link pentru parolă nouă de la tine. Când treci angajatul la „inactiv”, accesul se oprește singur.">
                  <button type="button" disabled={lucru} onClick={blocheaza} className={`${buton} border border-red-200 text-red-700 hover:bg-red-50`}>Blochează</button>
                </Actiune>
              )}
            </>
          ) : (
            <Actiune titlu={s.cod === 'trimis' ? 'Link de activare nou' : 'Link de activare'}
              text={s.cod === 'trimis' ? `Are deja un link, care merge până pe ${dataRo(stare.link_expira)}. Generează altul doar dacă cel trimis s-a pierdut; cel vechi nu va mai merge.` : 'Angajatul deschide linkul (sau scanează codul QR), își alege parola și intră. Merge o singură dată, 14 zile.'}>
              <button type="button" disabled={lucru || !angajat.email} onClick={() => genereaza('activare')} className={`${buton} bg-accent text-white hover:bg-accent-hover`}>Generează</button>
            </Actiune>
          )}
          {!areCont && s.cod === 'trimis' && (
            <button type="button" disabled={lucru} onClick={anuleaza} className="text-sm text-red-600 hover:underline">Anulează linkul trimis</button>
          )}
        </div>
      )}
      {eroare && <p className="px-4 pb-4 text-sm text-red-600 sm:px-5">{eroare}</p>}
    </Fereastra>
  )
}

function Cifra({ eticheta, valoare }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3.5 py-3">
      <p className="text-xs text-slate-500">{eticheta}</p>
      <p className="text-base text-slate-800">{valoare}</p>
    </div>
  )
}

function Actiune({ titlu, text, rosu, children }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${rosu ? 'border-red-200' : 'border-slate-200'}`}>
      <div className="min-w-[220px] flex-1">
        <p className="text-base font-medium text-slate-800">{titlu}</p>
        <p className="text-sm text-slate-500">{text}</p>
      </div>
      {children}
    </div>
  )
}
