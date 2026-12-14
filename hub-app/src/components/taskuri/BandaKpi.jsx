// Banda de cifre de sus (aceeași în „Taskurile mele" și „Echipa mea": aceeași poziție și mărime, se schimbă doar cifrele).
// elemente: [{ cod, eticheta, n, subtitlu, culoare?, ascunsPeTelefon? }]. Fiecare casetă filtrează lista de dedesubt (aria-pressed).
export default function BandaKpi({ elemente, activ = null, onClick }) {
  return (
    <div className="grid grid-cols-4 overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white" role="group" aria-label="Cifre rapide">
      {elemente.map((e, i) => (
        <button
          key={e.cod}
          type="button"
          aria-pressed={activ === e.cod}
          title={activ === e.cod ? 'Apasă din nou ca să scoți filtrul' : 'Filtrează lista de mai jos'}
          onClick={() => onClick?.(e.cod)}
          className={`relative min-w-0 px-2.5 py-2.5 text-left transition-colors hover:bg-[#F8F8F9] sm:px-[18px] sm:py-3.5 ${i < elemente.length - 1 ? 'border-r border-[#E8E9EB]' : ''} ${activ === e.cod ? 'bg-[#F8F8F9] shadow-[inset_0_0_0_2px_#26282D]' : ''}`}
        >
          {activ === e.cod && <span aria-hidden="true" title="Scoate filtrul" className="absolute right-1.5 top-1 text-[15px] leading-none text-[#26282D]">×</span>}
          <div className="truncate text-[11px] text-[#6B6E75] sm:text-xs">{e.scurt ? <><span className="sm:hidden">{e.scurt}</span><span className="hidden sm:inline">{e.eticheta}</span></> : e.eticheta}</div>
          <div className={`text-[19px] font-semibold leading-tight sm:my-1 sm:text-[22px] ${e.culoare || ''}`}>{e.n}</div>
          <div className="hidden text-xs text-[#767A82] sm:block">{e.subtitlu}</div>
        </button>
      ))}
    </div>
  )
}

// Taburile de sub banda de cifre: „Taskurile mele" | „Echipa mea" (a doua apare doar pentru cine coordonează un departament).
export function TaburiAcasa({ activ, onNavigate, arataEchipa, arataEvenimente = false, nrEvenimente = 0 }) {
  if (!arataEchipa && !arataEvenimente) return null
  const tab = (cheie, eticheta, view) => (
    <button
      key={cheie}
      type="button"
      onClick={() => activ !== cheie && onNavigate(view)}
      aria-current={activ === cheie ? 'page' : undefined}
      className={`-mb-px border-b-2 px-0.5 pb-2.5 text-[13px] ${activ === cheie ? 'border-[#876B44] font-medium text-[#26282D]' : 'border-transparent text-[#6B6E75] hover:text-[#26282D]'}`}
    >
      {eticheta}
    </button>
  )
  return (
    <div className="flex flex-wrap gap-[22px] border-b border-[#E8E9EB]" role="navigation" aria-label="Taskuri">
      {tab('mele', 'Taskurile mele', 'dashboard')}
      {arataEchipa && tab('echipa', 'Echipa mea', 'departament')}
      {arataEvenimente && tab('evenimente', nrEvenimente > 0 ? `Evenimentele mele · ${nrEvenimente}` : 'Evenimentele mele', 'evenimente')}
    </div>
  )
}
