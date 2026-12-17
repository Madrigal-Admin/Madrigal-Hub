// Piese de interfață comune Administrativului (tema Hub: fundal alb, antracit #26282D, colțuri mici).
// Același aspect ca în Invitații: butoane, etichete colorate, chipuri de filtru, cifre de sus.

export function PageHeader({ titlu, descriere, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold tracking-tight text-[#26282D]">{titlu}</h1>
        {descriere && <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[#6B6E75]">{descriere}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

const BTN = 'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50'

export function Btn({ variant = 'secondary', className = '', ...props }) {
  const stiluri = {
    primary: 'bg-accent text-white hover:bg-accent-hover border border-accent px-3.5 py-[7px]',
    secondary: 'bg-white text-[#44464B] border border-[#DFE0E3] hover:bg-[#F4F4F5] px-3.5 py-[7px] !font-normal',
    danger: 'bg-white text-[#C4352B] border border-[#F2C9C5] hover:bg-[#FDE9E7] px-3.5 py-[7px]',
    small: '!min-h-[30px] bg-white text-[#44464B] border border-[#DFE0E3] hover:bg-[#F4F4F5] px-2.5 py-1 text-xs !font-normal',
    link: '!min-h-0 px-1 text-[13px] !font-normal text-[#44464B] underline-offset-2 hover:underline',
  }
  return <button type="button" className={`${BTN} ${stiluri[variant]} ${className}`} {...props} />
}

const PILL = {
  gri: 'bg-[#F0F0F2] text-[#44464B]',
  albastru: 'bg-[#E6F0F8] text-[#2D5F8A]',
  verde: 'bg-[#E4F5EC] text-[#217A4B]',
  rosu: 'bg-[#FDE9E7] text-[#C4352B]',
  galben: 'bg-[#FFF1D6] text-[#8A5A0B]',
  bronz: 'bg-[#F3EDE3] text-[#6E5530]',
  mov: 'bg-[#EEEAF6] text-[#584A86]',
}

export function Pill({ culoare = 'gri', children, className = '' }) {
  return <span className={`inline-block whitespace-nowrap rounded-[5px] px-2 py-[3px] text-xs font-normal ${PILL[culoare] || PILL.gri} ${className}`}>{children}</span>
}

export function FilterChip({ activ, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[34px] rounded-[6px] border px-3 py-1.5 text-[13px] transition ${
        activ ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F4F4F5]'
      }`}
    >
      {children}
    </button>
  )
}

export function Card({ className = '', children }) {
  return <div className={`rounded-[10px] border border-[#E5E6E8] bg-white p-4 ${className}`}>{children}</div>
}

// Cifrele de sus: un rând de 4 (pe telefon 2 × 2)
export function Cifre({ children }) {
  return <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}
export function Cifra({ eticheta, valoare, nota, culoare = '', onClick, activ }) {
  const continut = (
    <>
      <div className="text-xs text-[#6B6E75]">{eticheta}</div>
      <div className={`mt-0.5 text-[22px] font-medium leading-7 ${culoare}`}>{valoare}</div>
      {nota && <div className="hidden text-xs text-[#6B6E75] sm:block">{nota}</div>}
    </>
  )
  const clasa = `rounded-[10px] border bg-white px-3.5 py-3 text-left ${activ ? 'border-[#26282D]' : 'border-[#E5E6E8]'}`
  return onClick ? <button type="button" onClick={onClick} className={`${clasa} hover:border-[#A0A3AA]`}>{continut}</button> : <div className={clasa}>{continut}</div>
}

export const INPUT = 'w-full rounded-[7px] border border-[#DFE0E3] bg-white px-3 py-2 text-[13px] text-[#26282D] focus:border-[#26282D] focus:outline-none'

export function Camp({ eticheta, children, className = '', ajutor }) {
  return (
    <label className={`block text-xs text-[#6B6E75] ${className}`}>
      <span className="mb-1.5 block font-medium">{eticheta}</span>
      {children}
      {ajutor && <span className="mt-1 block text-[11.5px] text-[#8A8D93]">{ajutor}</span>}
    </label>
  )
}

export function Eroare({ children }) {
  if (!children) return null
  return <p role="alert" className="rounded-[7px] bg-[#FDE9E7] px-3 py-2 text-[13px] text-[#C4352B]">{children}</p>
}

export function Gol({ children }) {
  return <p className="rounded-[10px] border border-dashed border-[#DFE0E3] px-4 py-8 text-center text-[13px] text-[#6B6E75]">{children}</p>
}

export function SeIncarca() {
  return <p className="py-10 text-center text-[13px] text-[#6B6E75]">Se încarcă…</p>
}

// Tabel: aceleași clase peste tot (cap gri mic, rânduri cu linie fină)
export const TABEL = 'w-full border-separate border-spacing-0 text-[13px]'
export const TH = 'whitespace-nowrap border-b border-[#E5E6E8] bg-[#F4F4F5] px-3 py-2 text-left text-xs font-medium text-[#6B6E75]'
export const TD = 'border-b border-[#EEEFF1] px-3 py-2.5 align-middle'

export function CutieTabel({ children }) {
  return <div className="overflow-x-auto rounded-[10px] border border-[#E5E6E8] bg-white">{children}</div>
}

// Bare orizontale simple pentru statistici
export function Bare({ randuri, format = (v) => v, gol = 'Încă nu sunt date.' }) {
  const max = Math.max(...randuri.map((r) => r.valoare), 0)
  if (!randuri.length || max <= 0) return <p className="text-[13px] text-[#6B6E75]">{gol}</p>
  return (
    <div className="space-y-2">
      {randuri.map((r) => (
        <div key={r.cheie || r.eticheta} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-2 text-[13px]">
          <span className="truncate" title={r.eticheta}>{r.eticheta}</span>
          <span className="h-2.5 rounded-[3px] bg-[#E5E6E8]">
            <span className="block h-full rounded-[3px] bg-[#26282D]" style={{ width: `${Math.max(3, (r.valoare / max) * 100)}%` }} />
          </span>
          <span className="whitespace-nowrap font-medium">{format(r.valoare)}</span>
        </div>
      ))}
    </div>
  )
}
