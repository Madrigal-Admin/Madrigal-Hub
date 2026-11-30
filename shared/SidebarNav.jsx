import Icon from './Icons'

// Meniul din stânga, comun tuturor tool-urilor (același aspect peste tot).
// grupuri: [{ titlu?: 'Rapoarte', items: [{ key, label, icon?, badge? }] }]
// Pe telefon devine o bandă orizontală de „chip-uri" derulabilă, sub antet.
export default function SidebarNav({ grupuri, activ, onSelect, ariaLabel = 'Meniul tool-ului' }) {
  return (
    <aside className="flex-shrink-0 border-b border-[#E4E8EC] bg-white md:w-60 md:border-b-0 md:border-r">
      <nav aria-label={ariaLabel} className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3">
        {grupuri.map((g, gi) => (
          <div key={g.titlu || gi} className="flex gap-1 md:flex-col">
            {g.titlu && (
              <p className="hidden px-2.5 pb-1 pt-4 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#9AA3B0] first:pt-1 md:block">{g.titlu}</p>
            )}
            {g.items.map((s) => {
              const on = activ === s.key
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => onSelect(s.key)}
                  aria-current={on ? 'page' : undefined}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-2 text-left text-[13.5px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2F5DA8] ${
                    on ? 'bg-[#E7EDF8] font-bold text-[#2F5DA8]' : 'font-medium text-[#64707F] hover:bg-[#F1F4F7]'
                  }`}
                >
                  {s.icon && <Icon name={s.icon} size={17} strokeWidth={on ? 2.1 : 1.8} />}
                  <span>{s.label}</span>
                  {s.badge > 0 && <span className="ml-auto rounded-full bg-[#D23B33] px-[7px] py-px text-[10.5px] font-bold text-white">{s.badge}</span>}
                </button>
              )
            })}
          </div>
        ))}
      </nav>
    </aside>
  )
}
