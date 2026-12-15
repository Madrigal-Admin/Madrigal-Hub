import { useState } from 'react'
import { supabase } from '../supabaseClient'
import { mesajEroare } from '../lib/format'
import { Btn, Pill } from './ui'

const AFISARE_LINKURI = 50

function csvCelula(v) {
  const t = String(v ?? '')
  return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

// -------------------------------------------------------------------------
// Linkuri RSVP pentru trimitere manuală
// -------------------------------------------------------------------------
export default function LinkuriManuale({ stare, inchis, onMarcat }) {
  const [doarNetrimisi, setDoarNetrimisi] = useState(true)
  const [afisate, setAfisate] = useState(AFISARE_LINKURI)
  const [copiat, setCopiat] = useState('')
  const [eroare, setEroare] = useState('')

  const lista = (stare?.linkuri || []).filter((l) => !doarNetrimisi || !l.trimis)

  async function copiaza(text, cheie) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiat(cheie)
      setTimeout(() => setCopiat(''), 2000)
    } catch {
      window.prompt('Copiază textul:', text)
    }
  }

  function descarcaCsv() {
    const randuri = ['nume,email,link', ...lista.map((l) => [l.nume, l.email, l.link].map(csvCelula).join(','))]
    const blob = new Blob(['﻿' + randuri.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'linkuri-rsvp.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function marcheaza(ids) {
    if (ids.length === 0) return
    setEroare('')
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase
        .from('invitatii')
        .update({ trimis_la: new Date().toISOString() })
        .in('id', ids.slice(i, i + 200))
      if (error) {
        setEroare(mesajEroare(error))
        return
      }
    }
    onMarcat()
  }

  async function marcheazaToate() {
    if (!confirm(`Marchezi ${lista.length} persoane ca „trimis”? Nu vor mai primi email automat de la sistem.`)) return
    marcheaza(lista.filter((l) => !l.trimis).map((l) => l.id))
  }

  return (
    <div className="rounded-[10px] border border-slate-200 p-4">
      <p className="text-[13px] font-bold text-slate-900">Linkuri RSVP pentru trimitere manuală</p>
      <p className="mb-3 mt-1 text-xs leading-relaxed text-slate-500">
        Fiecare invitat are propriul link. Copiezi linkul unei persoane sau exporți tot într-un fișier.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="small" onClick={descarcaCsv} disabled={lista.length === 0}>Descarcă CSV (nume, email, link)</Btn>
        <Btn variant="small" onClick={() => copiaza(lista.map((l) => `${l.nume}\t${l.email}\t${l.link}`).join('\n'), 'toate')} disabled={lista.length === 0}>
          {copiat === 'toate' ? 'Copiat' : 'Copiază toate'}
        </Btn>
        <label className="flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={doarNetrimisi} onChange={(e) => { setDoarNetrimisi(e.target.checked); setAfisate(AFISARE_LINKURI) }} />
          Doar cei netrimiși
        </label>
      </div>

      {!stare ? (
        <p className="mt-3 text-sm text-slate-400">Se încarcă…</p>
      ) : lista.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Nicio persoană de afișat.</p>
      ) : (
        <div className="mt-3 overflow-hidden rounded-[7px] border border-slate-200">
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_auto] gap-2.5 bg-slate-50 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Nume</span><span>Status</span><span>Link</span>
          </div>
          {lista.slice(0, afisate).map((l) => (
            <div key={l.id} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_auto] items-center gap-2.5 border-t border-slate-100 px-3 py-2 text-[13px]">
              <span className="truncate">{l.nume}</span>
              <span><Pill culoare={l.trimis ? 'albastru' : 'gri'}>{l.trimis ? 'Trimis' : 'Netrimis'}</Pill></span>
              <span className="flex gap-1.5">
                <button type="button" onClick={() => copiaza(l.link, l.id)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-accent hover:bg-slate-50">
                  {copiat === l.id ? 'Copiat' : 'Copiază link'}
                </button>
                {!l.trimis && !inchis && (
                  <button type="button" onClick={() => marcheaza([l.id])} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                    Marchează trimis
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
      {lista.length > afisate && (
        <p className="mt-2 text-xs text-slate-500">
          Se văd primele {afisate} din {lista.length}.{' '}
          <button type="button" onClick={() => setAfisate((a) => a + 100)} className="font-semibold text-accent underline">Arată mai multe</button>
          {' '}CSV-ul și „Copiază toate” le includ pe toate.
        </p>
      )}
      {eroare && <p className="mt-2 text-sm text-rose-600">{eroare}</p>}
      {!inchis && lista.some((l) => !l.trimis) && (
        <div className="mt-3">
          <Btn variant="small" onClick={marcheazaToate}>Marchează toate cele {lista.filter((l) => !l.trimis).length} ca trimise</Btn>
        </div>
      )}
      <div className="mt-3 rounded-[7px] bg-amber-100 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
        Când copiezi un link pentru trimitere manuală, persoana rămâne „Netrimis” până o marchezi tu ca trimisă, ca să nu o pierzi din vedere.
      </div>
    </div>
  )
}
