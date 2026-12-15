import ApprovalsTab from './ApprovalsTab'
import CertificateRequestsTab from './CertificateRequestsTab'
import ReportsTab from './ReportsTab'

// Cele 3 taburi ale paginii „Aprobări cereri". `numere`: cereri în așteptare pe tab (insigna de lângă nume).
export const SUBTABURI_CERERI = [
  ['concedii', 'Concedii'],
  ['adeverinte', 'Adeverințe'],
  ['rapoarte', 'Rapoarte'],
]

function Comutator({ activ, onAlege, numere }) {
  return (
    <div role="tablist" aria-label="Aprobări cereri" className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[11px] bg-[#E9EAEC] p-[3px] max-sm:flex max-sm:w-full">
      {SUBTABURI_CERERI.map(([cod, eticheta]) => {
        const n = numere?.[cod]
        const activa = activ === cod
        return (
          <button
            key={cod}
            type="button"
            role="tab"
            aria-selected={activa}
            onClick={() => onAlege(cod)}
            className={`flex min-h-[40px] flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-[13.5px] focus-ring max-sm:flex-1 max-sm:px-2 ${
              activa ? 'bg-white font-bold text-ink shadow-[0_1px_2px_rgba(0,0,0,.12)]' : 'text-slate-600 hover:text-ink'
            }`}
          >
            {eticheta}
            {n > 0 && <span className={`inline-block h-[18px] min-w-[18px] rounded-full px-1.5 text-center text-[11px] font-bold leading-[18px] text-white ${activa ? 'bg-[#876B44]' : 'bg-[#B4B7BD]'}`}>{n}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default function CereriTab({ sub, onSub, numere }) {
  const comutator = <Comutator activ={sub} onAlege={onSub} numere={numere} />
  if (sub === 'concedii') return <ApprovalsTab comutator={comutator} />
  return (
    <div>
      <div className="mb-5">{comutator}</div>
      {sub === 'adeverinte' ? <CertificateRequestsTab /> : <ReportsTab />}
    </div>
  )
}
