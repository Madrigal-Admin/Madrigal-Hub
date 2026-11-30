// netlify/functions/push-notificare.js
//
// Trimite ca notificare push (telefon / calculator) o notificare nouă din tabelul `notificari`.
// O apelează baza de date (triggerul `push_dupa_notificare`, prin pg_net) imediat după ce o notificare e creată.
// Nu o apelează niciodată browserul și nu are nevoie de autentificare de utilizator: se identifică prin parola
// comună din antetul `x-push-secret`.
//
// Fără dependențe externe: criptarea Web Push (RFC 8291, aes128gcm) și semnarea VAPID (RFC 8292) se fac cu `node:crypto`.
//
// Variabile de mediu necesare (setate în Netlify, fără prefix VITE_):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY     (existente deja, folosite și de send-brevo)
//   VAPID_PRIVATE_KEY                           cheia privată VAPID (base64url, 32 de octeți)
//   PUSH_WEBHOOK_SECRET                         parola comună cu baza de date (aceeași ca în `push_config.secret`)
//   VAPID_SUBJECT                               opțional, implicit mailto:digitalizare@madrigal.ro

import crypto from 'node:crypto'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TTL_SECUNDE = 24 * 60 * 60 // dacă dispozitivul e oprit, serviciul de push păstrează notificarea cel mult 24 de ore
const LUNGIME_MAX = 180

const b64u = (buf) => Buffer.from(buf).toString('base64url')
const dinB64u = (s) => Buffer.from(s, 'base64url')

function json(status, body) {
  return { statusCode: status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

function scurteaza(t, n = LUNGIME_MAX) {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

// ------------------------------------------------------------------------------------------------------------------
// RFC 8291 — criptarea conținutului (aes128gcm). Parametrii `cheiAs` și `sare` există doar pentru teste.
export function cripteaza(text, p256dhB64u, authB64u, { cheiAs, sare } = {}) {
  const uaPublic = dinB64u(p256dhB64u)
  const authSecret = dinB64u(authB64u)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Cheie p256dh invalidă')
  if (authSecret.length !== 16) throw new Error('Secret auth invalid')

  const as = crypto.createECDH('prime256v1')
  if (cheiAs) as.setPrivateKey(dinB64u(cheiAs))
  else as.generateKeys()
  const asPublic = as.getPublicKey()
  const secretComun = as.computeSecret(uaPublic)

  const infoCheie = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic])
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secretComun, authSecret, infoCheie, 32))

  const salt = sare ? dinB64u(sare) : crypto.randomBytes(16)
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))

  const clar = Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])]) // 0x02 = ultimul (și singurul) record
  const cifru = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const criptat = Buffer.concat([cifru.update(clar), cifru.final(), cifru.getAuthTag()])

  const rs = Buffer.alloc(4)
  rs.writeUInt32BE(4096)
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, criptat])
}

// ------------------------------------------------------------------------------------------------------------------
// RFC 8292 — autorizarea VAPID
export function cheiVapid(privateB64u) {
  const d = dinB64u(privateB64u)
  if (d.length !== 32) throw new Error('VAPID_PRIVATE_KEY trebuie să aibă 32 de octeți (base64url).')
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.setPrivateKey(d)
  const pub = ecdh.getPublicKey()
  const privat = crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: 'jwk',
  })
  return { privat, publicB64u: b64u(pub) }
}

export function antetVapid(endpoint, chei, subiect, acum = Math.floor(Date.now() / 1000)) {
  const aud = new URL(endpoint).origin
  const corp = `${b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64u(JSON.stringify({ aud, exp: acum + 12 * 3600, sub: subiect }))}`
  const semnatura = crypto.sign('sha256', Buffer.from(corp), { key: chei.privat, dsaEncoding: 'ieee-p1363' })
  return `vapid t=${corp}.${b64u(semnatura)}, k=${chei.publicB64u}`
}

// ------------------------------------------------------------------------------------------------------------------
async function rest(cfg, cale, optiuni = {}) {
  const r = await fetch(`${cfg.url}/rest/v1/${cale}`, {
    ...optiuni,
    headers: { apikey: cfg.cheie, Authorization: `Bearer ${cfg.cheie}`, ...(optiuni.headers || {}) },
  })
  return r
}

async function citeste(cfg, cale) {
  const r = await rest(cfg, cale)
  if (!r.ok) throw new Error(`Supabase ${r.status} la ${cale.split('?')[0]}`)
  return r.json()
}

async function trimiteLa(abonare, corp, chei, subiect) {
  const body = cripteaza(corp, abonare.p256dh, abonare.auth)
  const r = await fetch(abonare.endpoint, {
    method: 'POST',
    headers: {
      Authorization: antetVapid(abonare.endpoint, chei, subiect),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(body.length),
      TTL: String(TTL_SECUNDE),
      Urgency: 'high',
    },
    body,
  })
  return r.status
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' })

  const SECRET = process.env.PUSH_WEBHOOK_SECRET
  const primit = event.headers['x-push-secret'] || event.headers['X-Push-Secret'] || ''
  const a = Buffer.from(String(primit))
  const b = Buffer.from(String(SECRET || ''))
  if (!SECRET || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json(401, { error: 'Neautorizat.' })

  const cfg = { url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), cheie: process.env.SUPABASE_SERVICE_ROLE_KEY }
  if (!cfg.url || !cfg.cheie || !process.env.VAPID_PRIVATE_KEY) return json(500, { error: 'Configurare incompletă pe server.' })

  let id
  try { id = JSON.parse(event.body || '{}').id } catch { /* corp invalid */ }
  if (!UUID.test(String(id))) return json(400, { error: 'Identificator invalid.' })

  try {
    const chei = cheiVapid(process.env.VAPID_PRIVATE_KEY)
    const subiect = process.env.VAPID_SUBJECT || 'mailto:digitalizare@madrigal.ro'

    const [n] = await citeste(cfg, `notificari?id=eq.${id}&select=id,angajat_id,tip,titlu,mesaj,link`)
    if (!n) return json(404, { error: 'Notificarea nu există.' })

    const [pref] = await citeste(cfg, `push_preferinte?angajat_id=eq.${n.angajat_id}&select=tipuri_oprite`)
    if (pref && (pref.tipuri_oprite || []).includes(n.tip)) return json(200, { trimise: 0, omis: 'preferinta' })

    const abonari = await citeste(cfg, `push_abonari?angajat_id=eq.${n.angajat_id}&select=id,endpoint,p256dh,auth`)
    if (abonari.length === 0) return json(200, { trimise: 0, omis: 'fara_dispozitive' })

    // numărul de necitite, pentru insigna de pe pictograma aplicației
    const rc = await rest(cfg, `notificari?angajat_id=eq.${n.angajat_id}&citit=eq.false&select=id`, { headers: { Prefer: 'count=exact', Range: '0-0' } })
    const total = Number((rc.headers.get('content-range') || '').split('/')[1])
    const necitite = Number.isFinite(total) ? total : 1

    const corp = JSON.stringify({
      id: n.id,
      tip: n.tip,
      titlu: scurteaza(n.titlu, 80),
      mesaj: scurteaza(n.mesaj),
      url: n.link && n.link.startsWith('/') ? n.link : '/',
      necitite,
    })

    let trimise = 0
    let sterse = 0
    let esuate = 0
    await Promise.all(
      abonari.map(async (ab) => {
        try {
          const status = await trimiteLa(ab, corp, chei, subiect)
          if (status >= 200 && status < 300) trimise += 1
          else if (status === 404 || status === 410) {
            // abonarea a expirat sau utilizatorul a revocat permisiunea: o ștergem
            await rest(cfg, `push_abonari?id=eq.${ab.id}`, { method: 'DELETE' })
            sterse += 1
          } else {
            esuate += 1
            console.warn('push: răspuns', status, new URL(ab.endpoint).origin)
          }
        } catch (e) {
          esuate += 1
          console.warn('push: eroare la trimitere', e.message)
        }
      }),
    )
    return json(200, { trimise, sterse, esuate })
  } catch (e) {
    console.error('push-notificare:', e.message)
    return json(500, { error: 'Eroare la trimitere.' })
  }
}
