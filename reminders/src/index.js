// Stedel reminders: "Don't forget your routine" at 12:00 and 20:00, local time.
//
// What this server keeps, and nothing more:
//   - the push address the phone's browser gave us (a random URL at Google, Apple, Mozilla or Microsoft)
//   - the phone's time zone (for example "Europe/Paris"), to know when it's 12:00 there
//   - when the next reminder is due
// No habits, no names, no IP addresses. Request logging is switched off in wrangler.toml.
// Switching reminders off in the app deletes the row.
//
// The push itself is empty: the phone writes the message. So the push services carry no text either.

const ORIGINS = ['https://stedel.app', 'https://www.stedel.app'];
// Push services we accept addresses from (anything else is refused, so the server can't be used to call other sites).
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,               // Chrome, Edge on Android, Samsung Internet, Opera
  /(^|\.)push\.apple\.com$/,              // Safari, iPhone and iPad home-screen apps
  /(^|\.)push\.services\.mozilla\.com$/,  // Firefox
  /\.notify\.windows\.com$/,              // Edge on Windows
];
const TIMES = [12 * 60, 20 * 60]; // reminder times, in minutes after local midnight
const BATCH = 40;                 // pushes per run; the free plan allows 50 outgoing requests per run
const TTL = 7200;                 // a reminder that can't be delivered within 2 hours is dropped
const LATE = 15 * 60 * 1000;      // retry a failed push for up to 15 minutes, then wait for the next slot
const CONTACT = 'mailto:hello@stedel.app';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method === 'GET' && url.pathname === '/key') {
        if (!env.VAPID_JWK) return json({ error: 'not ready' }, 503, cors);
        return json({ key: publicKey(JSON.parse(env.VAPID_JWK)) }, 200, cors);
      }
      if (req.method === 'POST' && url.pathname === '/on') {
        const { endpoint, tz } = await body(req);
        if (!okEndpoint(endpoint) || !okZone(tz)) return json({ error: 'bad request' }, 400, cors);
        const next = nextDue(tz, Date.now());
        // Same phone again (the app checks in when opened): keep its schedule unless the time zone changed.
        await env.DB.prepare(
          'INSERT INTO subs (endpoint, tz, next_at) VALUES (?1, ?2, ?3) ' +
          'ON CONFLICT(endpoint) DO UPDATE SET next_at = CASE WHEN subs.tz = excluded.tz THEN subs.next_at ELSE excluded.next_at END, tz = excluded.tz'
        ).bind(endpoint, tz, next).run();
        return json({ ok: true }, 200, cors);
      }
      if (req.method === 'POST' && url.pathname === '/off') {
        const { endpoint } = await body(req);
        if (typeof endpoint !== 'string' || endpoint.length > 1024) return json({ error: 'bad request' }, 400, cors);
        await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?1').bind(endpoint).run();
        return json({ ok: true }, 200, cors);
      }
      if (req.method === 'GET' && url.pathname === '/stats') {
        // Totals only, so Julien can see whether reminders are used and delivered. No addresses.
        const [on, days] = await env.DB.batch([
          env.DB.prepare('SELECT COUNT(*) AS n FROM subs'),
          env.DB.prepare('SELECT day, sent, gone, failed FROM stats ORDER BY day DESC LIMIT 14'),
        ]);
        return json({ remindersOn: on.results[0].n, days: days.results }, 200, cors);
      }
      return json({ error: 'not found' }, 404, cors);
    } catch (e) {
      return json({ error: 'server error' }, 500, cors);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(send(env, Date.now()));
  },
};

// ---------- sending ----------

export async function send(env, now, fetcher = fetch) {
  if (!env.VAPID_JWK) return { sent: 0 };
  const due = (await env.DB.prepare('SELECT endpoint, tz, next_at FROM subs WHERE next_at <= ?1 ORDER BY next_at LIMIT ?2')
    .bind(now, BATCH).all()).results;
  if (!due.length) return { sent: 0 };

  const jwk = JSON.parse(env.VAPID_JWK);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const pub = publicKey(jwk);
  const tokens = new Map((await env.DB.prepare('SELECT aud, jwt, exp FROM tokens').all()).results.map(r => [r.aud, r]));
  const fresh = [];
  const token = async aud => {
    const t = tokens.get(aud);
    // Apple asks us not to make a new token more than once an hour: a token lives 12 h and is replaced after 11 h.
    if (t && t.exp * 1000 - now > 3600e3) return t.jwt;
    const made = await makeJwt(key, aud, now);
    tokens.set(aud, made); fresh.push(made);
    return made.jwt;
  };

  const writes = [];
  let sent = 0, gone = 0, failed = 0;
  await Promise.all(due.map(async s => {
    let status = 0;
    try {
      const jwt = await token(new URL(s.endpoint).origin);
      const res = await fetcher(s.endpoint, {
        method: 'POST',
        headers: { TTL: String(TTL), Urgency: 'high', Topic: 'routine', Authorization: `vapid t=${jwt}, k=${pub}`, 'Content-Length': '0' },
      });
      status = res.status;
    } catch (e) { status = 0; }
    if (status >= 200 && status < 300) {
      sent++;
      writes.push(env.DB.prepare('UPDATE subs SET next_at = ?1 WHERE endpoint = ?2').bind(nextDue(s.tz, now), s.endpoint));
    } else if (status === 404 || status === 410) {
      // The phone dropped this address (app removed, notifications blocked, browser data cleared): forget it.
      gone++;
      writes.push(env.DB.prepare('DELETE FROM subs WHERE endpoint = ?1').bind(s.endpoint));
    } else {
      failed++;
      // Busy or broken push service: try again next minute, but give up on this slot after 15 minutes.
      if (now - s.next_at > LATE)
        writes.push(env.DB.prepare('UPDATE subs SET next_at = ?1 WHERE endpoint = ?2').bind(nextDue(s.tz, now), s.endpoint));
    }
  }));

  for (const t of fresh)
    writes.push(env.DB.prepare('INSERT INTO tokens (aud, jwt, exp) VALUES (?1, ?2, ?3) ON CONFLICT(aud) DO UPDATE SET jwt = excluded.jwt, exp = excluded.exp')
      .bind(t.aud, t.jwt, t.exp));
  writes.push(env.DB.prepare(
    'INSERT INTO stats (day, sent, gone, failed) VALUES (?1, ?2, ?3, ?4) ' +
    'ON CONFLICT(day) DO UPDATE SET sent = sent + excluded.sent, gone = gone + excluded.gone, failed = failed + excluded.failed'
  ).bind(new Date(now).toISOString().slice(0, 10), sent, gone, failed));
  await env.DB.batch(writes);
  return { sent, gone, failed };
}

async function makeJwt(key, aud, now) {
  const exp = Math.floor(now / 1000) + 12 * 3600;
  const data = b64u(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64u(enc(JSON.stringify({ aud, exp, sub: CONTACT })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(data)));
  return { aud, jwt: data + '.' + b64u(sig), exp };
}

// ---------- time zones ----------

const fmts = new Map();
function wall(tz, t) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    fmts.set(tz, f);
  }
  const p = {};
  for (const x of f.formatToParts(t)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute };
}
// The UTC moment when it is `minutes` after midnight on local day y-m-d in tz (handles summer time).
function localToUtc(tz, y, m, d, minutes) {
  const target = Date.UTC(y, m - 1, d, 0, minutes);
  let t = target;
  for (let i = 0; i < 3; i++) {
    const w = wall(tz, t);
    const diff = target - Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi);
    if (!diff) break;
    t += diff;
  }
  return t;
}
// The next 12:00 or 20:00 in tz, strictly after `now`.
export function nextDue(tz, now) {
  const w = wall(tz, now);
  for (let add = 0; add < 3; add++)
    for (const mins of TIMES) {
      const t = localToUtc(tz, w.y, w.m, w.d + add, mins);
      if (t > now) return t;
    }
  return now + 12 * 3600e3;
}

// ---------- small helpers ----------

function okEndpoint(e) {
  if (typeof e !== 'string' || e.length > 1024) return false;
  try {
    const u = new URL(e);
    return u.protocol === 'https:' && PUSH_HOSTS.some(r => r.test(u.hostname));
  } catch (_) { return false; }
}
function okZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch (_) { return false; }
}
async function body(req) {
  const t = await req.text();
  if (t.length > 4096) return {};
  try { return JSON.parse(t) || {}; } catch (_) { return {}; }
}
function corsHeaders(req, env) {
  const o = req.headers.get('Origin');
  const allowed = ORIGINS.includes(o) || (env.DEV_ORIGIN && o === env.DEV_ORIGIN);
  return allowed ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' };
}
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
}
function publicKey(jwk) {
  const x = unb64u(jwk.x), y = unb64u(jwk.y), raw = new Uint8Array(65);
  raw[0] = 4; raw.set(x, 1); raw.set(y, 33);
  return b64u(raw);
}
const enc = s => new TextEncoder().encode(s);
function b64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}
