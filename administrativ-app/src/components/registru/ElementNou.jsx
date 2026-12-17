import Fereastra from '@shared/Fereastra'
import ElementCampuri from './ElementCampuri'

export default function ElementNou({ r, angajati, onClose, onCreat }) {
  return (
    <Fereastra titlu="Element nou în registru" subtitlu="Un echipament, un vehicul, un contract sau un serviciu IT." onClose={onClose} latime="max-w-[680px]">
      <div className="p-4 sm:p-5">
        <ElementCampuri r={r} angajati={angajati} onAnuleaza={onClose} onSalvat={(e) => onCreat(e.id)} />
      </div>
    </Fereastra>
  )
}
