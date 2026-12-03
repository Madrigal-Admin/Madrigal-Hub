// Piese de interfață comune (tema Hub: fundal alb, antracit #26282D, colțuri mici)

export function PageHeader({ titlu, descriere, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold tracking-tight text-[#26282D]">{titlu}</h1>
        {descriere && <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[#6B6E75]">{descriere}</p>}
      </div>
      {children}
    </div>
  )
}

const BTN = 'inline-flex items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-medium transition disabled:opacity-50 disabled:cursor-not-allowed'

export function Btn({ variant = 'secondary', className = '', ...props }) {
  const stiluri = {
    primary: 'bg-accent text-white hover:bg-accent-hover border border-accent px-3.5 py-[7px]',
    secondary: 'bg-white text-[#44464B] border border-[#DFE0E3] hover:bg-[#F4F4F5] px-3.5 py-[7px] !font-normal',
    danger: 'bg-white text-[#C4352B] border border-[#F2C9C5] hover:bg-[#FDE9E7] px-3.5 py-[7px]',
    small: 'bg-white text-[#44464B] border border-[#DFE0E3] hover:bg-[#F4F4F5] px-2.5 py-1 text-xs !font-normal',
    smallPrimary: 'bg-accent text-white border border-accent hover:bg-accent-hover px-2.5 py-1 text-xs',
  }
  return <button type="button" className={`${BTN} ${stiluri[variant]} ${className}`} {...props} />
}

const PILL = {
  gri: 'bg-[#F0F0F2] text-[#44464B]',
  albastru: 'bg-[#E6F0F8] text-[#2D5F8A]',
  verde: 'bg-[#E4F5EC] text-[#217A4B]',
  rosu: 'bg-[#FDE9E7] text-[#C4352B]',
  galben: 'bg-[#FFF1D6] text-[#8A5A0B]',
}

export function Pill({ culoare = 'gri', children, className = '' }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-[5px] px-2 py-[3px] text-xs font-normal ${PILL[culoare]} ${className}`}>
      {children}
    </span>
  )
}

export function FilterChip({ activ, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[6px] border px-3 py-1.5 text-[13px] transition ${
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

// Bară de locuri: confirmați (albastru închis) + aprobați (albastru deschis) + în așteptare (galben)
export function BaraLocuri({ locuri, inaltime = 'h-2.5' }) {
  const { confirmati = 0, aprobati = 0, in_asteptare: asteptare = 0, plafon } = locuri
  if (!plafon) return null
  const pct = (n) => Math.min(100, (n / plafon) * 100)
  return (
    <div
      className={`flex ${inaltime} overflow-hidden rounded-full bg-slate-200`}
      role="img"
      aria-label={`${confirmati + aprobati + asteptare} locuri ocupate din ${plafon}`}
    >
      <div className="bg-accent" style={{ width: `${pct(confirmati)}%` }} />
      <div className="bg-[#6b86ad]" style={{ width: `${pct(aprobati)}%` }} />
      <div className="bg-amber-500" style={{ width: `${pct(asteptare)}%` }} />
    </div>
  )
}

export function LegendaLocuri({ locuri }) {
  const { confirmati = 0, aprobati = 0, in_asteptare: asteptare = 0 } = locuri
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-accent" />{confirmati} confirmați (lista fixă)</span>
      <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-[#6b86ad]" />{aprobati} invitați aprobați ai angajaților</span>
      <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] bg-amber-500" />{asteptare} cereri în așteptare</span>
    </div>
  )
}

export function totalLocuri(locuri) {
  return (locuri.confirmati || 0) + (locuri.aprobati || 0) + (locuri.in_asteptare || 0)
}
