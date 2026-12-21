import { useEffect, useState } from 'react'
import { dataRo, linkDin, mesajWhatsApp } from '../../lib/conturi'
import { svgQr, tiparesteFoi } from './foiQr'

// Linkul abia generat pentru un angajat: cod QR, copiere, mesaj WhatsApp, foaie tipărită.
// Linkul întreg se vede doar acum (baza de date păstrează doar amprenta lui).
export default function VedereLink({ angajat, departament, link }) {
  const [qr, setQr] = useState('')
  const [copiat, setCopiat] = useState('')
  const adresa = linkDin(link.cod)
  const mesaj = mesajWhatsApp(angajat.nume_complet, link.cod, link.scop, link.expira_la)

  useEffect(() => {
    let viu = true
    svgQr(adresa).then((s) => viu && setQr(s))
    return () => { viu = false }
  }, [adresa])

  async function copiaza(text, ce) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiat(ce)
      setTimeout(() => setCopiat(''), 2500)
    } catch {
      setCopiat('nu')
    }
  }

  function tipareste() {
    const w = window.open('', '_blank')
    if (!w) return setCopiat('popup')
    tiparesteFoi(w, [{ nume: angajat.nume_complet, departament, email: angajat.email, cod: link.cod, expira_la: link.expira_la, scop: link.scop }])
  }

  const buton = 'inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 hover:bg-slate-50'
  return (
    <div className="flex flex-wrap items-start gap-5 p-4 sm:p-5">
      <div className="w-[200px] flex-none rounded-xl border border-slate-200 bg-white p-2">
        {qr ? <img alt={`Cod QR cu linkul lui ${angajat.nume_complet}`} src={`data:image/svg+xml;utf8,${encodeURIComponent(qr)}`} className="block h-auto w-full" />
          : <div className="aspect-square w-full animate-pulse rounded bg-slate-100" />}
      </div>
      <div className="min-w-[260px] flex-1 space-y-3">
        <p className="text-sm text-slate-500">
          {link.scop === 'parola' ? 'Linkul pentru parolă nouă al lui ' : 'Linkul personal al lui '}
          <span className="font-medium text-slate-800">{angajat.nume_complet}</span> ({angajat.email})
        </p>
        <div className="flex gap-2">
          <input readOnly value={adresa} aria-label="Linkul" onFocus={(e) => e.target.select()}
            className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-600" />
          <button type="button" onClick={() => copiaza(adresa, 'link')} className="inline-flex min-h-[40px] items-center rounded-lg bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover">
            {copiat === 'link' ? 'Copiat' : 'Copiază'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => copiaza(mesaj, 'mesaj')} className={buton}>{copiat === 'mesaj' ? 'Mesaj copiat' : 'Copiază mesajul pentru WhatsApp'}</button>
          <button type="button" onClick={tipareste} className={buton}>Tipărește foaia cu QR</button>
        </div>
        {copiat === 'nu' && <p className="text-sm text-red-600">Browserul n-a lăsat copierea. Selectează linkul și copiază-l manual.</p>}
        {copiat === 'popup' && <p className="text-sm text-red-600">Browserul a blocat fereastra de tipărire. Permite ferestrele noi pentru acest site și încearcă din nou.</p>}
        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
          <span className="font-medium text-slate-800">Merge o singură dată, până pe {dataRo(link.expira_la)}.</span>{' '}
          Linkul întreg se vede doar acum. Dacă îl pierzi, generează altul: cel vechi nu mai merge.
        </p>
        <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600 whitespace-pre-line">
          <span className="font-medium text-slate-800">Mesajul pentru WhatsApp:</span>{'\n'}{mesaj}
        </div>
      </div>
    </div>
  )
}
