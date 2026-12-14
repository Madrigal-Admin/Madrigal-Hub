// Fila („tab-ul") standard din tot Hub-ul: stilul din HR › Panou Admin.
// Text de 13 px, 22 px între file, linia aurie cât textul, sub fila activă; separatorul gri sub toate filele.
// Reguli: docs/REGULI-UI.md, secțiunea 8. Nu se mai scriu file „de mână": se folosește <Taburi> sau, pentru
// meniuri cu comportament propriu (ex. cu listă derulantă), `clasaTab(activ)` + `CLASA_BARA_TABURI`.

export const CLASA_BARA_TABURI = 'flex flex-wrap gap-[22px] border-b border-[#E8E9EB]'

export const clasaTab = (activ) =>
  `-mb-px shrink-0 appearance-none whitespace-nowrap rounded-none border-b-2 px-0.5 pb-2.5 text-[13px] transition focus-ring ${
    activ ? 'border-[#876B44] font-medium text-[#26282D]' : 'border-transparent text-[#6B6E75] hover:text-[#26282D]'
  }`

// taburi: [[cod, eticheta, etichetaScurta?], ...]  ·  `className`: completări pentru bară (ex. padding într-o fereastră)
// `pilulePeTelefon`: pe telefon filele devin butoane rotunjite care se derulează orizontal (folosit în Administrare taskuri).
export default function Taburi({ taburi, activ, onAlege, eticheta, className = '', pilulePeTelefon = false }) {
  if (pilulePeTelefon) {
    return (
      <div role="tablist" aria-label={eticheta} className={`-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:gap-[22px] sm:overflow-visible sm:border-b sm:border-[#E8E9EB] sm:px-0 sm:pb-0 ${className}`}>
        {taburi.map(([cod, lung, scurt]) => (
          <button
            key={cod}
            type="button"
            role="tab"
            aria-selected={activ === cod}
            onClick={() => onAlege(cod)}
            className={`${clasaTab(activ === cod)} max-sm:min-h-[36px] max-sm:rounded-full max-sm:border max-sm:px-3.5 max-sm:pb-0 ${
              activ === cod ? 'max-sm:border-[#26282D] max-sm:bg-[#26282D] max-sm:!text-white' : 'max-sm:border-[#DFE0E3] max-sm:bg-white max-sm:text-[#44464B]'
            }`}
          >
            {scurt ? <><span className="sm:hidden">{scurt}</span><span className="hidden sm:inline">{lung}</span></> : lung}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div role="tablist" aria-label={eticheta} className={`${CLASA_BARA_TABURI} overflow-x-auto sm:overflow-visible ${className}`}>
      {taburi.map(([cod, lung]) => (
        <button key={cod} type="button" role="tab" aria-selected={activ === cod} onClick={() => onAlege(cod)} className={clasaTab(activ === cod)}>
          {lung}
        </button>
      ))}
    </div>
  )
}
