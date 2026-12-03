import { useEffect, useMemo, useRef } from 'react'
import { ZILE_SAPT, ymd, zileEveniment, culoareText, formatOra } from '../lib/evenimente'

const PX_ORA = 46
const CULOARE_NECUNOSCUT = '#767A82'

const minute = (hhmm) => {
  if (!hhmm) return null
  const [h, m] = String(hhmm).split(':')
  const v = Number(h) * 60 + Number(m || 0)
  return Number.isFinite(v) ? v : null
}

// Aranjează evenimentele care se suprapun pe aceeași zi în „benzi" una lângă alta.
function aranjeaza(lista) {
  const sortate = [...lista].sort((a, b) => a.start - b.start || b.sfarsit - a.sfarsit)
  const benzi = []
  for (const ev of sortate) {
    let i = benzi.findIndex((sfarsit) => sfarsit <= ev.start)
    if (i === -1) { i = benzi.length; benzi.push(0) }
    benzi[i] = ev.sfarsit
    ev.banda = i
  }
  const nr = Math.max(1, benzi.length)
  sortate.forEach((e) => { e.nrBenzi = nr })
  return sortate
}

// Vizualizările „Săptămână" și „Zi": coloane de zile, evenimentele fără oră sau pe mai multe zile sus („Toată ziua"),
// restul pe ore. Click pe un eveniment îl evidențiază în lista din dreapta.
export default function CalendarVederi({ zile, evenimente, tipDupaCod, statusDupaCod, numeAngajat, azi, onEveniment, evidentiat }) {
  const zi = zile.length === 1
  const dataZile = zile.map(ymd)

  const { pePerZi, intreaga, ora0, ora1 } = useMemo(() => {
    const pePerZi = {}
    const intreaga = {}
    let min = 8 * 60
    let max = 20 * 60
    for (const d of dataZile) { pePerZi[d] = []; intreaga[d] = [] }
    for (const e of evenimente) {
      const zileE = zileEveniment(e)
      const multi = e.data_sfarsit && e.data_sfarsit > e.data
      const s = minute(e.ora_inceput)
      for (const d of dataZile) {
        if (!zileE.includes(d)) continue
        if (s == null || multi) { intreaga[d].push(e); continue }
        let f = minute(e.ora_sfarsit)
        if (f == null || f <= s) f = s + 60
        min = Math.min(min, Math.floor(s / 60) * 60)
        max = Math.max(max, Math.ceil(f / 60) * 60)
        pePerZi[d].push({ e, start: s, sfarsit: f })
      }
    }
    for (const d of dataZile) pePerZi[d] = aranjeaza(pePerZi[d])
    return { pePerZi, intreaga, ora0: min / 60, ora1: Math.min(24, max / 60) }
  }, [evenimente, dataZile.join('|')])

  const ore = Array.from({ length: ora1 - ora0 }, (_, i) => ora0 + i)
  const inaltime = (ora1 - ora0) * PX_ORA
  const acum = new Date()
  const minAcum = acum.getHours() * 60 + acum.getMinutes()
  const defil = useRef(null)
  useEffect(() => {
    if (defil.current) defil.current.scrollTop = Math.max(0, (Math.min(...[8, ora1 - 1]) - ora0) * PX_ORA - 4)
  }, [dataZile.join('|')])

  const culoare = (e) => tipDupaCod[e.tipuri?.[0]]?.culoare || CULOARE_NECUNOSCUT
  const anulat = (e) => statusDupaCod[e.status]?.comportament === 'anulat'
  const cols = `46px repeat(${zile.length}, minmax(0, 1fr))`

  const Bloc = ({ e, stil, className = '' }) => {
    const c = culoare(e)
    const pm = (e.pm || []).map((id) => numeAngajat[id]).filter(Boolean)
    return (
      <button
        type="button"
        onClick={() => onEveniment(e)}
        title={e.nume}
        className={`absolute overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left text-[11px] font-semibold leading-tight transition hover:brightness-95 ${evidentiat === e.id ? 'ring-2 ring-accent' : ''} ${anulat(e) ? 'line-through opacity-60' : ''} ${className}`}
        style={{ ...stil, backgroundColor: `${c}26`, color: culoareText(c), borderLeftColor: c }}
      >
        <span className="block truncate">{e.nume}</span>
        <span className="block truncate font-medium opacity-80">{formatOra(e)}{zi && e.locatie ? ` · ${e.locatie}` : ''}</span>
        {zi && pm.length > 0 && <span className="block truncate font-medium opacity-80">PM: {pm.join(', ')}</span>}
      </button>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E5E6E8]">
      <div className="grid border-b border-[#E5E6E8] bg-[#F8FAFB]" style={{ gridTemplateColumns: cols }}>
        <div />
        {zile.map((z) => {
          const d = ymd(z)
          const esteAzi = d === azi
          return (
            <div key={d} className="py-2 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B6E75]">{ZILE_SAPT[(z.getDay() + 6) % 7]}</p>
              <p className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-base font-bold ${esteAzi ? 'bg-accent text-white' : 'text-[#26282D]'}`}>{z.getDate()}</p>
            </div>
          )
        })}
      </div>

      {dataZile.some((d) => intreaga[d].length > 0) && (
        <div className="grid border-b border-[#E5E6E8]" style={{ gridTemplateColumns: cols }}>
          <p className="px-1 pt-2 text-right text-[10px] leading-tight text-[#767A82]">toată ziua</p>
          {dataZile.map((d) => (
            <div key={d} className="space-y-1 border-l border-[#EEEFF1] p-1">
              {intreaga[d].map((e) => {
                const c = culoare(e)
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onEveniment(e)}
                    title={e.nume}
                    className={`block w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] font-semibold ${evidentiat === e.id ? 'ring-2 ring-accent' : ''} ${anulat(e) ? 'line-through opacity-60' : ''}`}
                    style={{ backgroundColor: `${c}26`, color: culoareText(c) }}
                  >
                    {e.nume}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}

      <div ref={defil} className="max-h-[560px] overflow-y-auto">
        <div className="grid" style={{ gridTemplateColumns: cols }}>
          <div>
            {ore.map((h, i) => (
              <div key={h} style={{ height: PX_ORA }} className="pr-1.5 text-right text-[10.5px] text-[#767A82]"><span className={`relative ${i === 0 ? 'top-0.5' : '-top-1.5'}`}>{String(h).padStart(2, '0')}:00</span></div>
            ))}
          </div>
          {dataZile.map((d) => (
            <div key={d} className={`relative border-l border-[#EEEFF1] ${d === azi ? 'bg-[#F5F8FD]' : ''}`} style={{ height: inaltime }}>
              {ore.map((h, i) => (
                <div key={h} className="absolute inset-x-0 border-t border-[#F0F3F6]" style={{ top: i * PX_ORA }} />
              ))}
              {d === azi && minAcum >= ora0 * 60 && minAcum <= ora1 * 60 && (
                <div className="absolute inset-x-0 z-[2] border-t-2 border-[#C4352B]" style={{ top: ((minAcum - ora0 * 60) / 60) * PX_ORA }}>
                  <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-[#C4352B]" />
                </div>
              )}
              {pePerZi[d].map((x) => (
                <Bloc
                  key={x.e.id}
                  e={x.e}
                  stil={{
                    top: ((x.start - ora0 * 60) / 60) * PX_ORA + 1,
                    height: Math.max(24, ((x.sfarsit - x.start) / 60) * PX_ORA - 2),
                    left: `calc(${(x.banda / x.nrBenzi) * 100}% + 2px)`,
                    width: `calc(${100 / x.nrBenzi}% - 4px)`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
