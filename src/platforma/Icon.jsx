import { ICONS } from './menu.js'

// Icoană din setul comun (căile sunt în menu.js). Mărimea se stabilește din CSS, prin clasa primită.
export function Icon({ name, className = 'pl-ic', label }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : 'true'} aria-label={label} role={label ? 'img' : undefined}>
      <path d={ICONS[name]} />
    </svg>
  )
}
