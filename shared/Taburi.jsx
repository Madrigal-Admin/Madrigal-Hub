// Fila („tab-ul") standard din tot Hub-ul: stilul din HR › Panou Admin.
// Text de 13 px, 22 px între file, linia aurie cât textul, sub fila activă; separatorul gri sub toate filele.
// Reguli: docs/REGULI-UI.md, secțiunea 8. Nu se mai scriu file „de mână": se folosește <Taburi> sau, pentru
// meniuri cu comportament propriu (ex. cu listă derulantă), `clasaTab(activ)` + `CLASA_BARA_TABURI`.

export const CLASA_BARA_TABURI = 'flex flex-wrap gap-[22px] border-b border-[#E8E9EB]'

export const clasaTab = (activ) =>
  `-mb-px shrink-0 whitespace-nowrap border-b-2 px-0.5 pb-2.5 text-[13px] transition focus-ring ${
    activ ? 'border-[#876B44] font-medium text-[#26282D]' : 'border-transparent text-[#6B6E75] hover:text-[#26282D]'
  }`

// taburi: [[cod, eticheta, etichetaScurta?], ...]  ·  `className`: completări pentru bară (ex. padding într-o fereastră)
// `pilulePeTelefon`: pe telefon filele devin butoane rotunjite care se derulează orizontal (folosit în Administrare taskuri).
export default function Taburi({ taburi, activ, onAlege, eticheta, className = '', pilulePeTelefon = false }) {
  const bara = (
    <div role="tablist" aria-label={eticheta} className={`${CLASA_BARA_TABURI} overflow-x-auto sm:overflow-visible ${className}`}>
      {taburi.map(([cod, lung]) => (
        <button key={cod} type="button" role="tab" aria-selected={activ === cod} onClick={() => onAlege(cod)} className={clasaTab(activ === cod)}>
          {lung}
        </button>
      ))}
    </div>
  )
  if (!pilulePeTelefon) return bara
  // Două bare separate: pe web aceeași bară ca peste tot; pe telefon pastilele.
  // Atenție: tema-shared.css dă 7px oricărui buton care are „rounded-full" în clasă,
  // deci clasele de pastilă nu au voie să ajungă pe butoanele de pe web.
  return (
    <>
      <div role="tablist" aria-label={eticheta} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:hidden">
        {taburi.map(([cod, lung, scurt]) => (
          <button
            key={cod}
            type="button"
            role="tab"
            aria-selected={activ === cod}
            onClick={() => onAlege(cod)}
            className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] transition focus-ring ${
              activ === cod ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B]'
            }`}
          >
            {scurt || lung}
          </button>
        ))}
      </div>
      <div className="hidden sm:block">{bara}</div>
    </>
  )
}
