// netlify/functions/cont-link.js
//
// Conturile angajaților se creează DOAR aici, pe server (înscrierea liberă din Supabase e oprită).
// Adminul Hub generează un link personal (Admin › Angajați); angajatul îl deschide, își alege parola,
// iar această funcție creează contul, îl leagă de fișa lui și îl lasă să intre.
//
// Acțiuni (POST, JSON):
//   { actiune: 'info', cod }            → ce link e acesta (pentru „Bun venit, …”). Fără cont.
//   { actiune: 'seteaza', cod, parola } → creează contul (activare) sau schimbă parola (parolă nouă). Fără cont.
//   { actiune: 'blocheaza', angajat_id } → blochează contul unui angajat. Doar adminul Hub (antet Authorization).
//
// Codul din link nu se păstrează nicăieri: baza de date ține doar amprenta lui (hub_linkuri_cont).
// Un link merge o singură dată, doar pentru omul căruia îi e dat, până la data de expirare.
//
// Variabile de mediu (Netlify, fără prefix VITE_): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COD = /^[A-Za-z0-9_-]{40,60}$/

function json(status, body) {
  return {
    statusCode: status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  }
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' })

  const URL_SB = process.env.SUPABASE_URL
  const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  const ANON_KEY = process.env.SUPABASE_ANON_KEY
  if (!URL_SB || !SERVICE_KEY || !ANON_KEY) return json(500, { error: 'Variabile de mediu lipsă pe server.' })

  let body
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    return json(400, { error: 'Cerere invalidă.' })
  }

  const service = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }

  async function rpc(nume, argumente) {
    const r = await fetch(`${URL_SB}/rest/v1/rpc/${nume}`, { method: 'POST', headers: service, body: JSON.stringify(argumente) })
    const text = await r.text()
    if (!r.ok) throw new Error(`${nume}: ${r.status} ${text.slice(0, 200)}`)
    return text ? JSON.parse(text) : null
  }

  async function auth(metoda, cale, date) {
    const r = await fetch(`${URL_SB}/auth/v1/admin/${cale}`, { method: metoda, headers: service, body: JSON.stringify(date) })
    const text = await r.text()
    let rezultat = {}
    try { rezultat = text ? JSON.parse(text) : {} } catch { /* răspuns gol */ }
    return { ok: r.ok, status: r.status, date: rezultat }
  }

  try {
    if (body.actiune === 'info' || body.actiune === 'seteaza') {
      const cod = String(body.cod || '')
      if (!COD.test(cod)) return json(200, { stare: 'necunoscut' })
      const info = await rpc('hub_link_info', { p_cod: cod })
      if (info?.stare !== 'ok') return json(200, { stare: info?.stare || 'necunoscut' })

      if (body.actiune === 'info') {
        return json(200, { stare: 'ok', scop: info.scop, nume: info.nume, email: info.email, expira_la: info.expira_la })
      }

      // seteaza
      const parola = String(body.parola || '')
      const local = info.email.split('@')[0]
      const prost = parola.length < 10 ? 'Parola trebuie să aibă cel puțin 10 caractere.'
        : parola.length > 72 ? 'Parola poate avea cel mult 72 de caractere.'
        : (local.length >= 4 && parola.toLowerCase().includes(local)) || parola.toLowerCase() === String(info.nume || '').toLowerCase()
          ? 'Parola nu poate conține emailul sau numele tău.'
          : null
      if (prost) return json(400, { error: prost })

      // linkul se rezervă întâi: două cereri simultane nu pot crea două conturi
      const rezervat = await rpc('hub_link_rezerva', { p_link: info.link_id })
      if (!rezervat) return json(200, { stare: 'folosit' })

      let userId = info.user_id
      if (info.scop === 'activare') {
        const creat = await auth('POST', 'users', { email: info.email, password: parola, email_confirm: true })
        if (!creat.ok) {
          await rpc('hub_link_elibereaza', { p_link: info.link_id })
          const exista = creat.status === 422 || /already|exists|registered/i.test(JSON.stringify(creat.date))
          return json(400, {
            error: exista
              ? 'Există deja un cont cu acest email. Scrie la digitalizare@madrigal.ro.'
              : 'Nu am putut crea contul. Încearcă din nou peste un minut.',
          })
        }
        userId = creat.date.id
      } else {
        const schimbat = await auth('PUT', `users/${userId}`, { password: parola, ban_duration: 'none' })
        if (!schimbat.ok) {
          await rpc('hub_link_elibereaza', { p_link: info.link_id })
          return json(400, { error: 'Nu am putut schimba parola. Încearcă din nou peste un minut.' })
        }
      }

      const legat = await rpc('hub_link_leaga', { p_link: info.link_id, p_user: userId })
      if (!legat) {
        if (info.scop === 'activare') await auth('DELETE', `users/${userId}`, {})
        return json(400, { error: 'Contul nu a putut fi legat de fișa ta. Scrie la digitalizare@madrigal.ro.' })
      }
      return json(200, { stare: 'gata', email: info.email })
    }

    if (body.actiune === 'blocheaza') {
      const token = (event.headers.authorization || event.headers.Authorization || '').replace('Bearer ', '')
      if (!token) return json(401, { error: 'Lipsește autentificarea.' })
      if (!UUID.test(String(body.angajat_id || ''))) return json(400, { error: 'Angajat invalid.' })

      // cine cere: trebuie să fie administratorul Hub (verificat cu sesiunea lui, nu cu cheia de serviciu)
      const eAdmin = await fetch(`${URL_SB}/rest/v1/rpc/is_hub_admin`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!eAdmin.ok || (await eAdmin.json()) !== true) return json(403, { error: 'Doar administratorul Hub poate bloca un cont.' })
      const eu = await fetch(`${URL_SB}/rest/v1/rpc/current_angajat_id`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      })
      if ((await eu.json()) === body.angajat_id) return json(400, { error: 'Nu îți poți bloca propriul cont.' })

      const userId = await rpc('hub_cont_blocheaza', { p_angajat: body.angajat_id })
      // în plus, contul nu se mai poate conecta deloc (până la un link de parolă nouă)
      if (userId) await auth('PUT', `users/${userId}`, { ban_duration: '876000h' })
      return json(200, { stare: 'blocat' })
    }

    return json(400, { error: 'Acțiune necunoscută.' })
  } catch (e) {
    console.error('cont-link', e.message)
    return json(500, { error: 'Eroare pe server. Încearcă din nou peste un minut.' })
  }
}
