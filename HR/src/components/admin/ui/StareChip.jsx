import { STARI } from '../../../lib/istoricHr'

// Pastila de stare (La zi / În lucru / Întârziat), cu o explicație scurtă dedesubt.
export default function StareChip({ stare, sub }) {
  const s = STARI[stare]
  if (!s) return null
  return (
    <span className="block">
      <span className={`inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold ${s.chip}`}>
        <i className={`inline-block h-[7px] w-[7px] rounded-full ${s.punct}`} />
        {s.eticheta}
      </span>
      {sub && <span className="mt-0.5 block text-[11.5px] leading-snug text-slate-500">{sub}</span>}
    </span>
  )
}
