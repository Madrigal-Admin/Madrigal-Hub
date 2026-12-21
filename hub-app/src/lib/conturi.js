// Conturile angajaților în Hub: linkuri personale de activare / parolă nouă și blocarea unui cont.
// Codul din link se vede o singură dată (la generare); baza de date păstrează doar amprenta lui.
import { supabase } from '../supabaseClient'

export const ZILE_VALABIL = { activare: 14, parola: 3 }

export function linkDin(cod) {
  return `${window.location.origin}/activare#${cod}`
}

export function dataRo(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}

export function prenume(nume) {
  return String(nume || '').trim().split(/\s+/)[0] || ''
}

export function mesajWhatsApp(nume, cod, scop, expira) {
  const salut = prenume(nume) ? `Bună, ${prenume(nume)}!` : 'Bună!'
  return scop === 'parola'
    ? `${salut} Acesta e linkul tău pentru o parolă nouă în Madrigal Hub: ${linkDin(cod)}\nÎl deschizi și îți alegi parola nouă. Merge o singură dată, până pe ${dataRo(expira)}. Nu-l trimite altcuiva.`
    : `${salut} Acesta e linkul tău personal pentru Madrigal Hub: ${linkDin(cod)}\nÎl deschizi, îți alegi parola și gata. Merge o singură dată, până pe ${dataRo(expira)}. Nu-l trimite altcuiva.`
}

// Starea contului fiecărui angajat: Map angajat_id -> rând
export async function incarcaStareConturi() {
  const { data, error } = await supabase.rpc('hub_stare_conturi')
  if (error) throw error
  return new Map((data || []).map((r) => [r.angajat_id, r]))
}

// Eticheta de stare a contului, pentru listă
export function stareCont(angajat, s) {
  if (!angajat.activ) return { cod: 'inactiv', text: '—', culoare: 'gri' }
  if (s?.are_cont && s?.blocat) return { cod: 'blocat', text: 'Blocat', culoare: 'rosu', sub: s.link_scop === 'parola' && !s.link_expirat ? `link parolă nouă · expiră ${dataRo(s.link_expira)}` : '' }
  if (s?.are_cont) {
    return {
      cod: 'activ',
      text: 'Cont activ',
      culoare: 'verde',
      sub: s.link_scop === 'parola' && !s.link_expirat
        ? `link parolă nouă · expiră ${dataRo(s.link_expira)}`
        : s.ultima_conectare ? `ultima conectare ${dataRo(s.ultima_conectare)}` : 'nu s-a conectat încă',
    }
  }
  if (!angajat.email) return { cod: 'fara', text: 'Fără email', culoare: 'gri', sub: 'adaugă emailul ca să poată primi link' }
  if (s?.link_scop === 'activare' && !s.link_expirat) return { cod: 'trimis', text: 'Link trimis', culoare: 'galben', sub: `expiră ${dataRo(s.link_expira)}` }
  if (s?.link_scop === 'activare' && s.link_expirat) return { cod: 'expirat', text: 'Link expirat', culoare: 'rosu', sub: `a expirat ${dataRo(s.link_expira)}` }
  return { cod: 'fara', text: 'Fără cont', culoare: 'gri' }
}

export async function genereazaLinkuri(angajatIds, scop) {
  const { data, error } = await supabase.rpc('hub_link_genereaza', { p_angajati: angajatIds, p_scop: scop })
  if (error) throw error
  return data || [] // [{ angajat_id, cod, expira_la }]
}

export async function anuleazaLink(angajatId) {
  const { error } = await supabase.rpc('hub_link_anuleaza', { p_angajat: angajatId })
  if (error) throw error
}

async function catreServer(corp, cuSesiune = false) {
  const antete = { 'Content-Type': 'application/json' }
  if (cuSesiune) {
    const { data } = await supabase.auth.getSession()
    antete.Authorization = `Bearer ${data.session?.access_token || ''}`
  }
  const r = await fetch('/.netlify/functions/cont-link', { method: 'POST', headers: antete, body: JSON.stringify(corp) })
  let raspuns = {}
  try { raspuns = await r.json() } catch { /* răspuns gol */ }
  if (!r.ok) throw new Error(raspuns.error || 'Serverul nu răspunde. Încearcă din nou peste un minut.')
  return raspuns
}

export const infoLink = (cod) => catreServer({ actiune: 'info', cod })
export const seteazaParola = (cod, parola) => catreServer({ actiune: 'seteaza', cod, parola })
export const blocheazaCont = (angajatId) => catreServer({ actiune: 'blocheaza', angajat_id: angajatId }, true)
