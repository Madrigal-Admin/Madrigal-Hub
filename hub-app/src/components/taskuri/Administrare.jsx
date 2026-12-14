import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Eye, Settings } from 'lucide-react'
import { useTaskuri } from './TaskuriContext'
import TaskLista from './TaskLista'
import TabelTaskuri from './TabelTaskuri'
import TaguriAdmin from './TaguriAdmin'
import GrupuriAdmin from './GrupuriAdmin'
import ChecklistAdmin from './ChecklistAdmin'
import StructuraTask from './StructuraTask'
import BandaKpi from './BandaKpi'
import { ChipRisc } from './RiscEvenimente'
import { Gol } from './Mici'
import { riscEveniment } from '../../lib/taskuri/risc'
import { useRaportate } from '../../lib/taskuri/raportLipsa'
import { esteIntarziat, formatData, formatTermen, inputCls } from '../../lib/taskuri/ui'
import { esteDeschis, plusZile } from '../home/date'
import Alegere from '@shared/Alegere'

// „Administrare taskuri" (doar adminul de taskuri), împărțită după scop:
//  URMĂRIRE – ce se întâmplă acum (privire de ansamblu, evenimente, departamente, toate taskurile)
//  SETĂRI   – cum funcționează taskurile (echipe, checklist, taguri, structură); se deschid din butonul „Setări taskuri".
const URMARIRE = [['ansamblu', 'Privire de ansamblu', 'Ansamblu'], ['evenimente', 'Evenimente'], ['departamente', 'Departamente'], ['toate', 'Toate taskurile']]
const SETARI = [['echipe', 'Echipe pe departamente', 'Echipe'], ['checklist', 'Checklist organizare', 'Checklist'], ['taguri', 'Taguri'], ['structura', 'Structură task', 'Structură']]
const DESCRIERI = {
  ansamblu: 'Ce cere atenție acum, în evenimente și în departamente.',
  evenimente: 'Stadiul fiecărui eveniment și cât din checklist e gata, pe secțiuni. Apasă pe un eveniment ca să vezi taskurile lui deschise.',
  departamente: 'Încărcarea departamentelor și a oamenilor lor. Se numără doar taskurile operaționale; cele de eveniment apar separat, ca informație.',
  toate: 'Toate taskurile din Hub, cu filtre. Se pot modifica direct din listă.',
  echipe: 'Cine face parte din fiecare departament și cine îl coordonează.',
  checklist: 'Șablonul din care PM-ul alege taskurile când evenimentul trece în Organizare. Secțiunea devine tagul taskului.',
  taguri: 'Tagurile folosite în taskuri: redenumire și unificare.',
  structura: 'Câmpurile din formularul de task, pe tipuri de task.',
}

const nrText = (n, unu, multe) => `${n} ${n === 1 ? unu : multe}`
const sfarsitEv = (e) => e.data_sfarsit || e.data || ''
const taskuriEv = (ctx, id) => ctx.taskuri.filter((t) => t.eveniment_id === id && t.tip !== 'solicitare' && t.status !== 'anulat')
// Raport lipsă la nivel de organizație: eveniment încheiat (ultimele 120 de zile), fără raport depus.
const faraRaport = (e, ctx, raportate) => !!raportate && ctx.comportament(e.id) === 'finalizat' && !raportate.has(e.id) && sfarsitEv(e) >= plusZile(-120)

function Bara({ procent, rosu = 0, verde = false }) {
  return (
    <div className="flex h-[7px] w-full overflow-hidden rounded-full bg-[#EEEFF1]">
      <i className={`block h-full ${verde ? 'bg-[#2F8F5B]' : 'bg-accent'}`} style={{ width: `${procent}%` }} />
      {rosu > 0 && <i className="block h-full bg-[#C4352B]" style={{ width: `${rosu}%` }} />}
    </div>
  )
}

const Card = ({ titlu, subtitlu, actiune, children, className = '' }) => (
  <section className={`overflow-hidden rounded-[10px] border border-[#E5E6E8] bg-white ${className}`}>
    {titlu && (
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pb-2.5 pt-4 sm:px-5">
        <div>
          <h2 className="text-[15px] font-extrabold text-[#26282D]">{titlu}</h2>
          {subtitlu && <p className="text-[12.5px] text-[#6B6E75]">{subtitlu}</p>}
        </div>
        {actiune}
      </div>
    )}
    {children}
  </section>
)

const LinkTab = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className="text-[13px] font-semibold text-accent hover:underline">{children} →</button>
)

const ChipStadiu = ({ ctx, e }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${ctx.comportament(e.id) === 'organizare' ? 'bg-[#F3EEE6] text-[#6B5434]' : 'bg-[#EEEFF1] text-[#44464B]'}`}>
    {ctx.statusMap[e.status]?.nume || e.status}
  </span>
)

const dataEv = (e) => (e.data ? `${formatData(e.data)}${e.data_sfarsit && e.data_sfarsit !== e.data ? ` – ${formatData(e.data_sfarsit)}` : ''}` : 'fără dată')
const detaliiEv = (e, ctx) => [dataEv(e), e.localitate, e.pm.length ? `PM ${e.pm.map((id) => ctx.nume(id)).join(', ')}` : 'fără PM'].filter(Boolean).join(' · ')

// ---------------------------------------------------------------- Privire de ansamblu
function Ansamblu({ ctx, acte, raportate, mergiLa }) {
  const deschise = ctx.taskuri.filter((t) => esteDeschis(t) && t.tip !== 'solicitare')
  const evActive = ctx.evenimente.filter((e) => ctx.comportament(e.id) !== 'anulat')
  const nrOrganizare = evActive.filter((e) => ctx.comportament(e.id) === 'organizare').length
  const nrIntarziate = deschise.filter(esteIntarziat).length
  const nrFaraResp = deschise.filter((t) => !t.responsabil_id).length
  const nrRaport = raportate ? evActive.filter((e) => faraRaport(e, ctx, raportate)).length : '–'

  const urmatoare = evActive
    .filter((e) => ['deschis', 'organizare'].includes(ctx.comportament(e.id)) && sfarsitEv(e) >= plusZile(0) && (e.data || '') <= plusZile(60))
    .sort((a, b) => (a.data || '').localeCompare(b.data || ''))
  const atentie = deschise
    .filter((t) => esteIntarziat(t) || !t.responsabil_id)
    .sort((a, b) => esteIntarziat(b) - esteIntarziat(a) || (a.termen || '9').localeCompare(b.termen || '9'))
  const departamente = ctx.grupuri
    .filter((g) => g.activ)
    .map((g) => {
      const t = deschise.filter((x) => x.grup_id === g.id)
      return { g, n: t.length, intarziate: t.filter(esteIntarziat).length, oameni: ctx.membri.filter((m) => m.grup_id === g.id).length }
    })
    .sort((a, b) => b.n - a.n)
  const maxim = Math.max(1, ...departamente.map((d) => d.n))

  const casete = [
    { cod: 'organizare', eticheta: 'Evenimente în organizare', scurt: 'Organizare', n: nrOrganizare, subtitlu: 'cu checklist pornit' },
    { cod: 'intarziate', eticheta: 'Taskuri întârziate', scurt: 'Întârziate', n: nrIntarziate, subtitlu: 'în toată organizația', culoare: nrIntarziate ? 'text-[#C4352B]' : '' },
    { cod: 'faraResp', eticheta: 'Fără responsabil', scurt: 'Fără resp.', n: nrFaraResp, subtitlu: 'taskuri deschise' },
    { cod: 'raport', eticheta: 'Rapoarte lipsă', scurt: 'Rapoarte', n: nrRaport, subtitlu: 'evenimente încheiate', culoare: nrRaport ? 'text-[#C4352B]' : '' },
  ]
  const laKpi = (cod) => (cod === 'organizare' || cod === 'raport' ? mergiLa('evenimente', cod) : mergiLa('toate', cod === 'intarziate' ? 'intarziate' : null))

  return (
    <div className="space-y-5">
      <BandaKpi elemente={casete} onClick={laKpi} />
      <div className="flex flex-wrap items-start gap-5">
        <Card titlu="Evenimente în următoarele 60 de zile" subtitlu="stadiul și progresul taskurilor" actiune={<LinkTab onClick={() => mergiLa('evenimente')}>Toate evenimentele</LinkTab>} className="min-w-0 flex-[999_1_520px]">
          {urmatoare.length === 0 && <p className="border-t border-[#E5E6E8] px-5 py-6 text-center text-sm text-[#6B6E75]">Niciun eveniment în următoarele 60 de zile.</p>}
          {urmatoare.map((e) => {
            const t = taskuriEv(ctx, e.id)
            const gata = t.filter((x) => x.status === 'terminat').length
            return (
              <button key={e.id} type="button" onClick={() => mergiLa('evenimente', null, e.id)} className="grid w-full gap-x-3 gap-y-1.5 border-t border-[#E5E6E8] px-4 py-3 text-left hover:bg-[#F8F8F9] sm:grid-cols-[minmax(0,1fr)_120px_150px_100px] sm:items-center sm:px-5">
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-bold text-[#26282D]">{e.nume}</span>
                  <span className="block text-[12.5px] text-[#6B6E75]">{detaliiEv(e, ctx)}</span>
                </span>
                <span><ChipStadiu ctx={ctx} e={e} /></span>
                <span className="flex items-center gap-2">
                  {t.length ? <><span className="w-[90px]"><Bara procent={Math.round((gata / t.length) * 100)} /></span><span className="text-[12.5px] text-[#6B6E75]">{gata}/{t.length}</span></> : <span className="text-[12.5px] text-[#6B6E75]">niciun task încă</span>}
                </span>
                <span><ChipRisc nivel={riscEveniment(e, ctx.taskuri).nivel} mic /></span>
              </button>
            )
          })}
        </Card>
        <Card titlu="Cer atenție" subtitlu="întârziate și fără responsabil" className="min-w-0 flex-[1_1_300px]">
          {atentie.length === 0 && <p className="border-t border-[#E5E6E8] px-5 py-6 text-center text-sm text-[#6B6E75]">Nimic întârziat, totul are responsabil.</p>}
          {atentie.slice(0, 8).map((t) => (
            <button key={t.id} type="button" onClick={() => acte.deschideTask(t.id)} className="block w-full border-t border-[#E5E6E8] px-4 py-2.5 text-left hover:bg-[#F8F8F9] sm:px-5">
              <span className="block text-[13.5px] font-semibold text-[#26282D]">{t.titlu}</span>
              <span className="block text-[12.5px] text-[#6B6E75]">{[t.tip === 'eveniment' ? ctx.evMap[t.eveniment_id]?.nume : ctx.grupMap?.[t.grup_id]?.nume, t.responsabil_id ? ctx.nume(t.responsabil_id) : null].filter(Boolean).join(' · ')}</span>
              <span className="block text-[12.5px] font-bold text-[#C4352B]">{esteIntarziat(t) ? `întârziat · termen ${formatTermen(t.termen)}` : 'fără responsabil'}</span>
            </button>
          ))}
          {atentie.length > 8 && <div className="border-t border-[#E5E6E8] px-5 py-2.5"><LinkTab onClick={() => mergiLa('toate')}>Încă {atentie.length - 8} în Toate taskurile</LinkTab></div>}
        </Card>
      </div>
      <Card titlu="Taskuri operaționale pe departamente" subtitlu="doar taskurile de departament; cele de eveniment sunt la Evenimente" actiune={<LinkTab onClick={() => mergiLa('departamente')}>Detalii pe departamente</LinkTab>}>
        {departamente.length === 0 && <p className="border-t border-[#E5E6E8] px-5 py-6 text-center text-sm text-[#6B6E75]">Niciun departament activ.</p>}
        {departamente.map(({ g, n, intarziate, oameni }) => (
          <button key={g.id} type="button" onClick={() => mergiLa('departamente', null, g.id)} className="grid w-full items-center gap-x-4 gap-y-1.5 border-t border-[#E5E6E8] px-4 py-3 text-left hover:bg-[#F8F8F9] sm:grid-cols-[170px_minmax(0,1fr)_230px] sm:px-5">
            <span className="text-[13.5px] font-bold text-[#26282D]">{g.nume}</span>
            <Bara procent={Math.round(((n - intarziate) / maxim) * 100)} rosu={Math.round((intarziate / maxim) * 100)} />
            <span className="text-[12.5px] text-[#6B6E75] sm:text-right">
              {nrText(n, 'deschis', 'deschise')} · {nrText(oameni, 'om', 'oameni')}
              {intarziate > 0 && <> · <b className="text-[#C4352B]">{nrText(intarziate, 'întârziat', 'întârziate')}</b></>}
            </span>
          </button>
        ))}
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- Evenimente
const FILTRE_EV = [['organizare', 'În organizare'], ['deschis', 'Deschise'], ['raport', 'Încheiate fără raport'], ['toate', 'Toate']]

function ProgresSectiuni({ ctx, taskuri }) {
  const randuri = useMemo(() => {
    const ordine = ctx.sectiuni.map((s) => s.nume)
    const m = new Map()
    for (const t of taskuri) {
      const k = t.tag && ordine.includes(t.tag) ? t.tag : 'Alte taskuri'
      const x = m.get(k) || { nume: k, gata: 0, total: 0, intarziate: 0 }
      x.total++
      if (t.status === 'terminat') x.gata++
      if (esteIntarziat(t)) x.intarziate++
      m.set(k, x)
    }
    return [...m.values()].sort((a, b) => (ordine.indexOf(a.nume) + 1 || 999) - (ordine.indexOf(b.nume) + 1 || 999))
  }, [ctx.sectiuni, taskuri])
  if (!randuri.length) return <span className="text-[12.5px] text-[#6B6E75]">checklist nepornit, niciun task</span>
  return (
    <span className="flex flex-col gap-1">
      {randuri.map((r) => (
        <span key={r.nume} className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_38px] items-center gap-2 text-[11.5px] text-[#6B6E75]">
          <span className="truncate" title={r.nume}>{r.nume}</span>
          <Bara procent={Math.round((r.gata / r.total) * 100)} rosu={Math.round((r.intarziate / r.total) * 100)} verde={r.gata === r.total} />
          <span className="text-right">{r.gata}/{r.total}</span>
        </span>
      ))}
    </span>
  )
}

function EvenimenteAdmin({ ctx, acte, raportate, filtruInitial, deschisInitial }) {
  const [filtru, setFiltru] = useState(filtruInitial || 'organizare')
  const [pm, setPm] = useState('')
  const [deschis, setDeschis] = useState(() => new Set(deschisInitial ? [deschisInitial] : []))
  const evActive = ctx.evenimente.filter((e) => ctx.comportament(e.id) !== 'anulat')
  const potriviri = {
    organizare: (e) => ctx.comportament(e.id) === 'organizare',
    deschis: (e) => ctx.comportament(e.id) === 'deschis',
    raport: (e) => faraRaport(e, ctx, raportate),
    toate: () => true,
  }
  const numar = (k) => evActive.filter(potriviri[k]).length
  const pmuri = [...new Set(evActive.flatMap((e) => e.pm))].map((id) => [id, ctx.nume(id)]).sort((a, b) => a[1].localeCompare(b[1], 'ro'))
  const lista = evActive
    .filter(potriviri[filtru])
    .filter((e) => !pm || e.pm.includes(pm))
    .sort((a, b) => (['toate', 'raport'].includes(filtru) ? (b.data || '').localeCompare(a.data || '') : (a.data || '').localeCompare(b.data || '')))
  const comuta = (id) => setDeschis((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E6E8] px-4 py-3 sm:px-5">
        {FILTRE_EV.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filtru === k} onClick={() => setFiltru(k)} className={`min-h-[34px] rounded-[6px] border px-3 text-[13px] ${filtru === k ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F8F8F9]'}`}>
            {l}{k !== 'raport' || raportate ? ` · ${numar(k)}` : ''}
          </button>
        ))}
        <span className="hidden flex-1 sm:block" />
        <Alegere className={`${inputCls} !w-auto`} value={pm} onChange={(e) => setPm(e.target.value)} aria-label="Filtru PM">
          <option value="">PM: toți</option>
          {pmuri.map(([id, nume]) => <option key={id} value={id}>{nume}</option>)}
        </Alegere>
      </div>
      <div className="hidden grid-cols-[minmax(0,1fr)_320px_110px_110px] gap-4 bg-[#F4F4F5] px-5 py-2 text-xs font-bold text-[#6B6E75] xl:grid">
        <span>Eveniment</span><span>Progres pe secțiunile checklistului</span><span>Probleme</span><span>Risc</span>
      </div>
      {lista.length === 0 && <p className="px-5 py-7 text-center text-sm text-[#6B6E75]">{filtru === 'raport' && !raportate ? 'Nu am acces la rapoarte, deci nu pot spune care lipsesc.' : 'Niciun eveniment pentru filtrul ales.'}</p>}
      {lista.map((e) => {
        const t = taskuriEv(ctx, e.id)
        const r = riscEveniment(e, ctx.taskuri)
        const eDeschis = deschis.has(e.id)
        const deschiseEv = ctx.taskuri.filter((x) => x.eveniment_id === e.id && esteDeschis(x))
        const probleme = [r.intarziate ? nrText(r.intarziate, 'întârziat', 'întârziate') : '', r.faraResp ? `${r.faraResp} fără resp.` : ''].filter(Boolean)
        return (
          <div key={e.id} className={`border-t border-[#E5E6E8] ${eDeschis ? 'bg-[#FBFAF8]' : ''}`}>
            <button type="button" aria-expanded={eDeschis} onClick={() => comuta(e.id)} className="grid w-full gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-[#F8F8F9] sm:px-5 xl:grid-cols-[minmax(0,1fr)_320px_110px_110px] xl:items-center">
              <span className="flex min-w-0 gap-1.5">
                {eDeschis ? <ChevronDown size={16} className="mt-0.5 shrink-0 text-[#6B6E75]" aria-hidden="true" /> : <ChevronRight size={16} className="mt-0.5 shrink-0 text-[#6B6E75]" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block text-[14px] font-bold text-[#26282D]">{e.nume} <span className="ml-1 align-middle"><ChipStadiu ctx={ctx} e={e} /></span></span>
                  <span className="block text-[12.5px] text-[#6B6E75]">{detaliiEv(e, ctx)}</span>
                </span>
              </span>
              <ProgresSectiuni ctx={ctx} taskuri={t} />
              <span className={`text-[12.5px] font-semibold ${probleme.length ? 'text-[#C4352B]' : 'text-[#6B6E75]'}`}>{probleme.join(' · ') || '—'}</span>
              <span>{['deschis', 'organizare'].includes(ctx.comportament(e.id)) && <ChipRisc nivel={r.nivel} mic />}</span>
            </button>
            {eDeschis && (
              <div className="px-4 pb-4 sm:pl-11 sm:pr-5">
                <p className="pb-1.5 text-xs font-bold text-[#6B6E75]">Taskurile deschise ale evenimentului · {deschiseEv.length} din {t.length}</p>
                {deschiseEv.length === 0 ? (
                  <p className="text-[13px] text-[#6B6E75]">Niciun task deschis.</p>
                ) : (
                  <div className="overflow-hidden rounded-[8px] border border-[#E5E6E8] bg-white">
                    <TabelTaskuri taskuri={deschiseEv} ctx={ctx} onOpen={(x) => acte.deschideTask(x.id)} bara={false} coloaneFixe={['deadline', 'responsabil', 'prioritate']} />
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
      <p className="border-t border-[#E5E6E8] px-5 py-3 text-[12.5px] text-[#6B6E75]">Bara se umple cu taskurile terminate; roșul arată cele întârziate. Secțiunile vin din Setări taskuri › Checklist organizare. Taskurile Media nu intră în progres.</p>
    </Card>
  )
}

// ---------------------------------------------------------------- Departamente
function DepartamenteAdmin({ ctx, acte, grupInitial }) {
  const grupuri = ctx.grupuri.filter((g) => g.activ)
  const [ales, setAles] = useState(grupInitial && grupuri.some((g) => g.id === grupInitial) ? grupInitial : '')
  const [lista, setLista] = useState(() => new Set())
  const deschise = ctx.taskuri.filter(esteDeschis)
  const deAfisat = ales ? grupuri.filter((g) => g.id === ales) : grupuri
  const comuta = (id) => setLista((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  if (!grupuri.length) return <Gol>Niciun departament activ. Le poți crea din Setări taskuri › Echipe pe departamente.</Gol>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Departament">
        {[['', 'Toate departamentele'], ...grupuri.map((g) => [g.id, `${g.nume} · ${deschise.filter((t) => t.grup_id === g.id).length}`])].map(([id, nume]) => (
          <button key={id || 'toate'} type="button" aria-pressed={ales === id} onClick={() => setAles(id)} className={`min-h-[34px] rounded-[6px] border px-3 text-[13px] ${ales === id ? 'border-[#26282D] bg-[#26282D] font-medium text-white' : 'border-[#DFE0E3] bg-white text-[#44464B] hover:bg-[#F8F8F9]'}`}>
            {nume}
          </button>
        ))}
      </div>
      {deAfisat.map((g) => {
        const t = deschise.filter((x) => x.grup_id === g.id)
        const membri = ctx.membri.filter((m) => m.grup_id === g.id)
        const coordonatori = membri.filter((m) => m.e_coordonator).map((m) => ctx.nume(m.angajat_id))
        const terminate30 = ctx.taskuri.filter((x) => x.grup_id === g.id && x.status === 'terminat' && (x.terminat_la || '').slice(0, 10) >= plusZile(-30)).length
        const oameni = membri
          .map((m) => {
            const aici = t.filter((x) => x.responsabil_id === m.angajat_id)
            return { id: m.angajat_id, nume: ctx.nume(m.angajat_id), n: aici.length, intarziate: aici.filter(esteIntarziat).length, ev: deschise.filter((x) => x.tip === 'eveniment' && x.responsabil_id === m.angajat_id).length }
          })
          .sort((a, b) => b.n - a.n || a.nume.localeCompare(b.nume, 'ro'))
        const faraResp = t.filter((x) => !x.responsabil_id).length
        const maxim = Math.max(1, ...oameni.map((o) => o.n))
        const nrLucru = t.filter((x) => x.status === 'in_lucru').length
        const nrIntarziate = t.filter(esteIntarziat).length
        return (
          <Card key={g.id}>
            <div className="px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div>
                  <h2 className="text-[15px] font-extrabold text-[#26282D]">{g.nume}</h2>
                  <p className="text-[12.5px] text-[#6B6E75]">{coordonatori.length ? `Coordonator: ${coordonatori.join(', ')}` : 'Fără coordonator'}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className="rounded-full bg-[#EEEFF1] px-2.5 py-1 text-[#44464B]">{nrText(t.length, 'deschis', 'deschise')}</span>
                  {nrLucru > 0 && <span className="rounded-full bg-[#FFF1D6] px-2.5 py-1 text-[#7A4F06]">{nrLucru} în lucru</span>}
                  {nrIntarziate > 0 && <span className="rounded-full bg-[#FDE9E7] px-2.5 py-1 text-[#B42318]">{nrText(nrIntarziate, 'întârziat', 'întârziate')}</span>}
                  <span className="rounded-full bg-[#E4F5EC] px-2.5 py-1 text-[#1F6E4A]">{terminate30} terminate în 30 de zile</span>
                </div>
              </div>
              <div className="mt-3 border-t border-[#E5E6E8] pt-1.5">
                {oameni.length === 0 && <p className="py-2 text-[13px] text-[#6B6E75]">Niciun om în departament.</p>}
                {oameni.map((o) => (
                  <div key={o.id} className="grid items-center gap-x-3 gap-y-1 py-1.5 text-[13px] sm:grid-cols-[170px_minmax(0,1fr)_190px]">
                    <span className="font-semibold text-[#26282D]">{o.nume}</span>
                    <Bara procent={Math.round(((o.n - o.intarziate) / maxim) * 100)} rosu={Math.round((o.intarziate / maxim) * 100)} />
                    <span className="text-[12.5px] text-[#6B6E75] sm:text-right">
                      {o.n} aici{o.intarziate > 0 && <b className="text-[#C4352B]"> · {o.intarziate} întârz.</b>}{o.ev > 0 && ` · +${o.ev} în evenimente`}
                    </span>
                  </div>
                ))}
                {faraResp > 0 && <p className="py-1.5 text-[12.5px] font-semibold text-[#C4352B]">{nrText(faraResp, 'task fără responsabil', 'taskuri fără responsabil')}</p>}
              </div>
              <button type="button" aria-expanded={lista.has(g.id)} onClick={() => comuta(g.id)} className="mt-2 text-[13px] font-semibold text-accent hover:underline">
                {lista.has(g.id) ? 'Ascunde taskurile' : 'Vezi taskurile deschise ale departamentului'}
              </button>
            </div>
            {lista.has(g.id) && (t.length ? <TabelTaskuri taskuri={t} ctx={ctx} onOpen={(x) => acte.deschideTask(x.id)} bara={false} coloaneFixe={['deadline', 'responsabil', 'prioritate']} /> : <p className="border-t border-[#E5E6E8] px-5 py-4 text-sm text-[#6B6E75]">Niciun task deschis.</p>)}
          </Card>
        )
      })}
      <p className="text-[12.5px] text-[#6B6E75]">„+ în evenimente" arată câte taskuri de eveniment mai are aceeași persoană, ca să se vadă încărcarea reală. Bara: taskurile deschise, cu roșu cele întârziate.</p>
    </div>
  )
}

// ---------------------------------------------------------------- Pagina
function Taburi({ taburi, activ, onAlege, eticheta }) {
  return (
    <div role="tablist" aria-label={eticheta} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:gap-1 sm:overflow-visible sm:border-b sm:border-[#E5E6E8] sm:px-0 sm:pb-0">
      {taburi.map(([k, lung, scurt]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={activ === k}
          onClick={() => onAlege(k)}
          className={`shrink-0 whitespace-nowrap text-[13px] sm:-mb-px sm:min-h-[38px] sm:rounded-none sm:border-0 sm:border-b-2 sm:bg-transparent sm:px-4 sm:text-[13.5px] min-h-[36px] rounded-full border px-3.5 ${
            activ === k ? 'border-[#26282D] bg-[#26282D] font-bold text-white sm:border-[#876B44] sm:font-extrabold sm:text-[#26282D]' : 'border-[#DFE0E3] bg-white text-[#44464B] sm:border-transparent sm:text-[#6B6E75] sm:hover:text-[#26282D]'
          }`}
        >
          {scurt ? <><span className="sm:hidden">{scurt}</span><span className="hidden sm:inline">{lung}</span></> : lung}
        </button>
      ))}
    </div>
  )
}

export default function PaginaAdministrare() {
  const { ctx, acte, areRapoarte } = useTaskuri()
  const [zona, setZona] = useState('urmarire') // urmarire | setari
  const [tab, setTab] = useState('ansamblu')
  const [tabSetari, setTabSetari] = useState('echipe')
  const [tinta, setTinta] = useState({}) // de unde ai venit: filtru inițial / eveniment / departament deschis
  const raportate = useRaportate(!!areRapoarte)
  if (!ctx) return <p className="px-8 py-6 text-sm text-slate-500">Se încarcă…</p>
  if (!ctx.admin) return <main className="px-8 py-6 text-sm text-slate-500">Nu ai acces la această pagină.</main>

  const mergiLa = (t, filtru = null, id = null) => {
    setTinta({ filtru, id, cheie: Date.now() })
    setTab(t)
    window.scrollTo?.({ top: 0 })
  }
  const inSetari = zona === 'setari'
  const curent = inSetari ? tabSetari : tab
  const titlu = (inSetari ? SETARI : URMARIRE).find(([k]) => k === curent)[1]

  return (
    <main className="w-full flex-1 px-4 pb-10 pt-6 sm:px-8">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#6B6E75]">{inSetari ? 'Administrare taskuri › Setări' : 'Administrare taskuri'}</p>
          <h1 className="text-[20px] font-semibold tracking-tight">{titlu}</h1>
        </div>
        <button
          type="button"
          onClick={() => setZona(inSetari ? 'urmarire' : 'setari')}
          aria-label={inSetari ? 'Înapoi la urmărire' : 'Setări taskuri'}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[7px] border border-[#DFE0E3] bg-white px-3 text-[13px] font-medium text-[#44464B] hover:bg-[#F4F4F5] sm:h-[34px] sm:px-3.5"
        >
          {inSetari ? <Eye size={16} aria-hidden="true" /> : <Settings size={16} aria-hidden="true" />}
          <span className="hidden sm:inline">{inSetari ? 'Înapoi la urmărire' : 'Setări taskuri'}</span>
        </button>
      </div>
      <div className="mb-4">
        {inSetari ? <Taburi taburi={SETARI} activ={tabSetari} onAlege={setTabSetari} eticheta="Setări taskuri" /> : <Taburi taburi={URMARIRE} activ={tab} onAlege={(k) => mergiLa(k)} eticheta="Urmărire" />}
      </div>
      <p className="mb-5 text-[13px] text-[#6B6E75]">{DESCRIERI[curent]}</p>

      {!inSetari && tab === 'ansamblu' && <Ansamblu ctx={ctx} acte={acte} raportate={raportate} mergiLa={mergiLa} />}
      {!inSetari && tab === 'evenimente' && <EvenimenteAdmin key={tinta.cheie} ctx={ctx} acte={acte} raportate={raportate} filtruInitial={tinta.filtru} deschisInitial={tinta.id} />}
      {!inSetari && tab === 'departamente' && <DepartamenteAdmin key={tinta.cheie} ctx={ctx} acte={acte} grupInitial={tinta.id} />}
      {!inSetari && tab === 'toate' && <TaskLista key={tinta.cheie} taskuri={ctx.taskuri} ctx={ctx} onOpen={(t) => acte.deschideTask(t.id)} stareImplicita={tinta.filtru || 'active'} numeFisier="toate-taskurile" />}
      {inSetari && tabSetari === 'echipe' && <GrupuriAdmin ctx={ctx} />}
      {inSetari && tabSetari === 'checklist' && <ChecklistAdmin ctx={ctx} />}
      {inSetari && tabSetari === 'taguri' && <TaguriAdmin ctx={ctx} onChecklist={() => setTabSetari('checklist')} />}
      {inSetari && tabSetari === 'structura' && <StructuraTask ctx={ctx} />}
    </main>
  )
}
