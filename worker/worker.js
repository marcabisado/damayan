/* Damayan: Burol & Abuloy page (Dunong) — Cloudflare Worker + D1 + R2.
   Made by Dunong (https://dunong.org). Free to use and share; keep the visible "Made by Dunong" credit.

   The app NEVER holds or moves money. The family's own GCash/Maya QR image is shown as uploaded;
   mourners pay inside their own wallet app. This worker only stores the page, the schedule,
   condolence messages, "I sent" notices (which the family confirms against their wallet), and reports.

   Bindings:  DB (D1 database "damayan"), IMG (R2 bucket "damayan-photos"), BACKUP (R2 bucket, optional)
   Secrets:   MOD_KEY (moderator page), BACKUP_KEY (backups), TURNSTILE_SECRET (optional; without it, no bot check)
   Variables: SITE (default https://damayan.dunong.org), REPORT_EMAIL (optional, for the moderator summary)
   Cron:      0 19 * * *  (3 AM Manila) → releases old duplicate holds, closes abuloy after the burial, backup.

   Routes
     GET  /p/:id                       (route on damayan.dunong.org/p/*) the public page with the deceased's name and photo
                                        in the link preview; the HTML itself comes from GitHub Pages (/p/index.html)
     POST /api/pages                   create a page → {id, admin, url, adminUrl}
     GET  /api/p/:id                   public data (never amounts, never the phone unless the family allows it)
     POST /api/p/:id/messages          {name, text}            condolence (Pakikiramay) message
     POST /api/p/:id/gifts             {name, show, ref, note, amount?}   "Ipaalam sa pamilya na nagpadala ako" → pending
     POST /api/p/:id/report            {reason, details}
     GET  /api/p/:id/ics               calendar file of the schedule
     POST /api/recover                 {phone, pin}             lost admin link → new admin link. 5 wrong PINs lock a page's recovery for 24 h.
                                        After a recovery, the QR, contact number and delete are frozen for 24 h.
     GET  /img/:key                    photo or QR image from R2
   Family (Authorization: Bearer ADMIN_TOKEN, X-Pin: PIN)
     GET    /api/a/:id                 everything, including pending notices and duplicate alerts
     PUT    /api/a/:id                 change details
     PUT    /api/a/:id/sched           [{kind,title,date,time,place}]
     PUT    /api/a/:id/img/:kind       raw image bytes (kind: photo | qr), ≤ 1.5 MB, JPEG/PNG/WebP
     DELETE /api/a/:id/img/:kind
     POST   /api/a/:id/gifts           {name, amount?, note, source:"cash"}   cash received at the wake
     POST   /api/a/:id/gifts/:gid      {status: "confirmed"|"deleted"}
     POST   /api/a/:id/messages/:mid   {hidden: 0|1}
     POST   /api/a/:id/status          {status: "wake"|"memorial"|"hidden"}
     POST   /api/a/:id/pin             {pin}                    new PIN
     POST   /api/a/:id/dup             {id, ours: true|false}   answer a duplicate alert
     GET    /api/a/:id/thankyou.csv    confirmed givers (names, source, amount, date)
     DELETE /api/a/:id                 {confirm:"BURAHIN"}      delete the page and its images
   Moderator (Authorization: Bearer MOD_KEY)
     GET  /api/mod                     held duplicates, reported pages, totals
     POST /api/mod/:id                 {action: "release"|"hide"|"unhide"|"clear"|"delete"|"verify"|"unlock", by?}
   Backups (Authorization: Bearer BACKUP_KEY): GET /api/backup, POST /api/backup/run
*/

const DEFAULT_SITE = 'https://damayan.dunong.org', DEFAULT_API = 'https://damayan-api.dunong.org';
const apiBase = env => (env.API_ORIGIN || DEFAULT_API).replace(/\/$/, '');
const ORIGINS = ['https://damayan.dunong.org', 'https://agapay.dunong.org', 'http://localhost:8788', 'http://127.0.0.1:8788'];
const MAX_FAILS = 5, REC_LOCK_MS = 24 * 3600e3, PIN_LOCK_MS = 15 * 60e3, FREEZE_MS = 24 * 3600e3;
const MAX_IMG = 1600000, HOLD_HOURS = 48, REPORTS_TO_HIDE = 3, PAGES_PER_IP_DAY = 30, POSTS_PER_IP_DAY = 300, RECOVER_PER_IP_DAY = 20;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS pages (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, nick TEXT, photo TEXT, born TEXT, died TEXT NOT NULL, obit TEXT,
     addr TEXT, lat REAL, lng REAL, addr_note TEXT, show_map INTEGER DEFAULT 1,
     contact_name TEXT, contact_rel TEXT, contact_phone TEXT, show_phone INTEGER DEFAULT 1, contact_fb TEXT,
     creator_name TEXT, creator_rel TEXT,
     qr TEXT, qr_name TEXT, qr_wallet TEXT, qr_acct TEXT, qr_hold INTEGER DEFAULT 0, qr_updated INTEGER,
     admin_hash TEXT NOT NULL, pin_hash TEXT NOT NULL, recovery_hash TEXT,
     pin_fails INTEGER DEFAULT 0, pin_lock INTEGER DEFAULT 0, rec_fails INTEGER DEFAULT 0, rec_lock INTEGER DEFAULT 0, recovered_at INTEGER DEFAULT 0,
     status TEXT DEFAULT 'wake', interred TEXT, verified_by TEXT, dup_of TEXT, dup_answer TEXT, reports INTEGER DEFAULT 0,
     created INTEGER, updated INTEGER)`,
  `CREATE INDEX IF NOT EXISTS pages_dup ON pages (died, name)`,
  `CREATE INDEX IF NOT EXISTS pages_rec ON pages (recovery_hash)`,
  `CREATE INDEX IF NOT EXISTS pages_phone ON pages (contact_phone)`,
  `CREATE TABLE IF NOT EXISTS sched (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, kind TEXT, title TEXT, date TEXT, time TEXT, place TEXT, sort INTEGER)`,
  `CREATE INDEX IF NOT EXISTS sched_page ON sched (page)`,
  `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, name TEXT, text TEXT, hidden INTEGER DEFAULT 0, ip TEXT, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS messages_page ON messages (page)`,
  `CREATE TABLE IF NOT EXISTS gifts (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, name TEXT, show INTEGER DEFAULT 0, ref TEXT, amount REAL, note TEXT, source TEXT, status TEXT DEFAULT 'pending', ip TEXT, created INTEGER, confirmed INTEGER)`,
  `CREATE INDEX IF NOT EXISTS gifts_page ON gifts (page)`,
  `CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, reason TEXT, details TEXT, ip TEXT, created INTEGER, done INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS rate (ip TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER, PRIMARY KEY (ip, day, kind))`,
];
/* columns added after the first version; each ALTER fails harmlessly once the column exists */
const MIGRATIONS = ['pin_fails', 'pin_lock', 'rec_fails', 'rec_lock', 'recovered_at'].map(c => `ALTER TABLE pages ADD COLUMN ${c} INTEGER DEFAULT 0`);
let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch(SCHEMA.filter(q => !/pages_phone/.test(q)).map(q => db.prepare(q)));
  for (const m of MIGRATIONS) { try { await db.prepare(m).run(); } catch (e) {} }
  await db.prepare(SCHEMA.find(q => /pages_phone/.test(q))).run();
  schemaReady = true;
}

/* ---------------- helpers ---------------- */
function cors(req) {
  const o = req.headers.get('Origin') || '';
  const ok = ORIGINS.includes(o) ? o : ORIGINS[0];
  return { 'Access-Control-Allow-Origin': ok, 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Pin', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
}
const json = (req, data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req), ...extra } });
const fail = (req, error, status = 400) => json(req, { error }, status);
async function sha(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
function rand(n = 24) { const a = new Uint8Array(n); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function shortCode(n = 4) { const c = 'abcdefghjkmnpqrstuvwxyz23456789', a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => c[b % c.length]).join(''); }
const s = (v, max = 400) => (v == null ? '' : String(v)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const ip = req => req.headers.get('CF-Connecting-IP') || '0';
const day = () => new Date().toISOString().slice(0, 10);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const normName = v => s(v, 120).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const normPhone = v => s(v, 30).replace(/\D/g, '').replace(/^63/, '0').replace(/^9(\d{9})$/, '09$1');
function slugify(name) { const b = normName(name).replace(/ /g, '-').slice(0, 40).replace(/-+$/, ''); return (b || 'alaala') + '-' + shortCode(4); }

async function rateHit(db, req, kind, limit) {
  const r = await db.prepare('INSERT INTO rate (ip, day, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT (ip, day, kind) DO UPDATE SET n = n + 1 RETURNING n').bind(ip(req), day(), kind).first();
  return (r && r.n) > limit;
}
async function turnstile(env, req, token) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip(req) }) });
    return !!(await r.json()).success;
  } catch (e) { return false; }
}
async function readJSON(req) { try { return await req.json(); } catch (e) { return null; } }
const site = env => (env.SITE || DEFAULT_SITE).replace(/\/$/, '');

/* PIN and admin token: only hashes are stored. The PIN is salted with the page id. */
const pinHash = (id, pin) => sha('pin:' + id + ':' + pin);
const adminHash = tok => sha('adm:' + tok);
const recoveryHash = (phone, pin) => sha('rec:' + normPhone(phone) + ':' + pin);
const validPin = p => /^\d{6}$/.test(p || '');
function weakPin(p) {
  if (/^(\d)\1+$/.test(p)) return true;                                   /* 000000, 111111 */
  const d = p.split('').map(Number), up = d.every((v, i) => !i || v === (d[i - 1] + 1) % 10), down = d.every((v, i) => !i || v === (d[i - 1] + 9) % 10);
  if (up || down) return true;                                             /* 123456, 654321 */
  return /^(\d\d)\1\1$|^(\d\d\d)\2$/.test(p);                          /* 121212, 123123 */
}
const PIN_MSG = 'Ang PIN ay 6 na numero, at hindi madaling hulaan (hindi 123456, 111111 o 121212).';

/* ---------------- shapes ---------------- */
const PUBLIC_COLS = 'id, name, nick, photo, born, died, obit, addr, lat, lng, addr_note, show_map, contact_name, contact_rel, contact_phone, show_phone, contact_fb, creator_name, creator_rel, qr, qr_name, qr_wallet, qr_acct, qr_hold, qr_updated, status, interred, verified_by, dup_of, dup_answer, reports, created, updated';
function abuloyOpen(p) {
  if (p.status !== 'wake') return false;
  if (p.interred && new Date(p.interred + 'T23:59:59+08:00').getTime() + 2 * 86400e3 < Date.now()) return false;
  return true;
}
function publicView(p, sched, msgs, givers) {
  const open = abuloyOpen(p), showQr = open && p.qr && !p.qr_hold;
  return {
    id: p.id, name: p.name, nick: p.nick, photo: p.photo, born: p.born, died: p.died, obit: p.obit,
    addr: p.addr, lat: p.show_map ? p.lat : null, lng: p.show_map ? p.lng : null, addr_note: p.addr_note, show_map: !!p.show_map,
    contact_name: p.contact_name, contact_rel: p.contact_rel, contact_phone: p.show_phone ? p.contact_phone : null, contact_fb: p.contact_fb,
    creator_name: p.creator_name, creator_rel: p.creator_rel,
    qr: showQr ? p.qr : null, qr_name: showQr ? p.qr_name : null, qr_wallet: showQr ? p.qr_wallet : null, qr_acct: showQr ? p.qr_acct : null,
    qr_hold: !!(open && p.qr && p.qr_hold), qr_updated: p.qr_updated, qr_changed: !!(p.qr_updated && p.qr_updated - p.created > 15 * 60e3), abuloy_open: open,
    status: p.status, interred: p.interred, verified_by: p.verified_by, dup_flag: !!p.dup_of && p.dup_answer !== 'ours',
    created: p.created, sched, messages: msgs, givers,
  };
}

/* ---------------- images (R2) ---------------- */
function imgType(buf) {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0xFF && b[1] === 0xD8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return '';
}
async function putImage(env, pageId, kind, buf) {
  const type = imgType(buf); if (!type) throw new Error('JPEG, PNG o WebP lang ang tinatanggap.');
  if (buf.byteLength > MAX_IMG) throw new Error('Masyadong malaki ang larawan (hanggang 1.5 MB).');
  const key = pageId + '/' + kind + '-' + shortCode(6) + (type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg');
  await env.IMG.put(key, buf, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
  return key;
}
async function delImage(env, key) { if (key) { try { await env.IMG.delete(key); } catch (e) {} } }

/* ---------------- duplicates ---------------- */
async function findDuplicate(db, name, died, exceptId) {
  const n = normName(name); if (!n || !isDate(died)) return null;
  const d = new Date(died + 'T00:00:00Z').getTime();
  const lo = new Date(d - 2 * 86400e3).toISOString().slice(0, 10), hi = new Date(d + 2 * 86400e3).toISOString().slice(0, 10);
  const rows = (await db.prepare(`SELECT id, name, died, creator_name, creator_rel, created FROM pages WHERE died BETWEEN ? AND ? AND status != 'deleted' AND id != ? ORDER BY created LIMIT 50`).bind(lo, hi, exceptId || '').all()).results;
  return rows.find(r => normName(r.name) === n) || null;
}

/* ---------------- auth ---------------- */
async function authFamily(req, db, id) {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const pin = (req.headers.get('X-Pin') || '').trim();
  if (!tok || !pin) return null;
  const p = await db.prepare('SELECT * FROM pages WHERE id = ?').bind(id).first();
  if (!p || p.status === 'deleted') return null;
  if (p.admin_hash !== await adminHash(tok)) return null;
  const now = Date.now();
  if (p.pin_lock > now) return { locked: p.pin_lock };
  if (p.pin_hash !== await pinHash(id, pin)) {
    const n = (p.pin_fails || 0) + 1;
    if (n >= MAX_FAILS) await db.prepare('UPDATE pages SET pin_fails = 0, pin_lock = ? WHERE id = ?').bind(now + PIN_LOCK_MS, id).run();
    else await db.prepare('UPDATE pages SET pin_fails = ? WHERE id = ?').bind(n, id).run();
    return 'pin';
  }
  if (p.pin_fails) await db.prepare('UPDATE pages SET pin_fails = 0 WHERE id = ?').bind(id).run();
  return p;
}
const bearer = req => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();

/* ---------------- calendar ---------------- */
function ics(p, sched, siteUrl) {
  const esc = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dunong//Damayan//TL', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + esc('Lamay ni ' + p.name)];
  for (const r of sched) {
    if (!isDate(r.date)) continue;
    const t = /^\d{2}:\d{2}$/.test(r.time || '') ? r.time.replace(':', '') + '00' : null;
    lines.push('BEGIN:VEVENT', 'UID:' + p.id + '-' + r.id + '@damayan.dunong.org', 'DTSTAMP:' + stamp,
      t ? 'DTSTART;TZID=Asia/Manila:' + r.date.replace(/-/g, '') + 'T' + t : 'DTSTART;VALUE=DATE:' + r.date.replace(/-/g, ''),
      'SUMMARY:' + esc((r.title || kindLabel(r.kind)) + ' · ' + p.name), 'LOCATION:' + esc(r.place || p.addr), 'URL:' + siteUrl + '/p/' + p.id, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
const KINDS = { lamay: 'Lamay', prayer: 'Prayer service / Misa', last: 'Huling gabi', interment: 'Libing', other: 'Iba pa' };
const kindLabel = k => KINDS[k] || 'Lamay';

/* ---------------- public page with link preview (route /p/*) ---------------- */
async function servePage(req, env, id) {
  const url = new URL(req.url);
  const origin = new Request(new URL('/p/index.html', url.origin), { headers: { 'Accept': 'text/html' } });
  const res = await fetch(origin, { cf: { cacheTtl: 300 } });
  if (!res.ok) return res;
  let p = null;
  try { await ensureSchema(env.DB); p = await env.DB.prepare('SELECT id, name, nick, photo, born, died, status FROM pages WHERE id = ?').bind(id).first(); } catch (e) {}
  const live = p && p.status !== 'deleted' && p.status !== 'hidden';
  const esc = v => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const title = live ? (p.status === 'memorial' ? 'Sa alaala ni ' + p.name : 'Lamay ni ' + p.name) + ' · Damayan' : 'Damayan';
  const desc = live ? (p.status === 'memorial' ? 'Alaala at pasasalamat.' : 'Schedule ng lamay, direksyon, pakikiramay at abuloy. Diretso sa pamilya ang abuloy.') : 'Burol & Abuloy page para sa pamilya.';
  const img = live && p.photo ? apiBase(env) + '/img/' + p.photo : site(env) + '/assets/og.png';
  const headTags = `<title>${esc(title)}</title><meta name="robots" content="noindex,nofollow"><meta property="og:type" content="website"><meta property="og:site_name" content="Damayan"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(site(env) + '/p/' + id)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">`;
  const rw = new HTMLRewriter()
    .on('title', { element(e) { e.remove(); } })
    .on('meta[property^="og:"], meta[name="twitter:card"], meta[name="robots"]', { element(e) { e.remove(); } })
    .on('head', { element(e) { e.append(headTags, { html: true }); } });
  const out = rw.transform(new Response(res.body, res));
  return new Response(out.body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

/* ---------------- nightly jobs ---------------- */
async function nightly(env) {
  const db = env.DB; await ensureSchema(db);
  const cutoff = Date.now() - HOLD_HOURS * 3600e3;
  /* release duplicate holds nobody objected to */
  await db.prepare(`UPDATE pages SET qr_hold = 0, dup_answer = COALESCE(dup_answer, 'auto') WHERE qr_hold = 1 AND dup_of IS NOT NULL AND dup_answer IS NULL AND reports = 0 AND created < ?`).bind(cutoff).run();
  /* a wake page whose burial was more than 7 days ago becomes a memorial page */
  const wk = new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 10);
  await db.prepare(`UPDATE pages SET status = 'memorial', updated = ? WHERE status = 'wake' AND interred IS NOT NULL AND interred != '' AND interred < ?`).bind(Date.now(), wk).run();
  /* old rate rows */
  await db.prepare('DELETE FROM rate WHERE day < ?').bind(new Date(Date.now() - 3 * 86400e3).toISOString().slice(0, 10)).run();
  if (env.BACKUP) await runBackup(env);
}
const BACKUP_TABLES = ['pages', 'sched', 'messages', 'gifts', 'reports'];
async function runBackup(env) {
  const prefix = 'backups/' + new Date().toISOString().slice(0, 10) + '/' + new Date().toISOString().slice(11, 16).replace(':', '') + '/', out = {};
  for (const t of BACKUP_TABLES) {
    const rows = (await env.DB.prepare('SELECT * FROM ' + t).all()).results;
    await env.BACKUP.put(prefix + t + '.jsonl', rows.map(r => JSON.stringify(r)).join('\n'));
    out[t] = rows.length;
  }
  await env.BACKUP.put(prefix + 'done.json', JSON.stringify({ at: Date.now(), tables: out }));
  /* keep the last 35 runs */
  const list = await env.BACKUP.list({ prefix: 'backups/', delimiter: '/' });
  const days = (list.delimitedPrefixes || []).sort();
  for (const d of days.slice(0, Math.max(0, days.length - 35))) { const l = await env.BACKUP.list({ prefix: d }); for (const o of l.objects) await env.BACKUP.delete(o.key); }
  return { prefix, tables: out };
}

/* ---------------- main ---------------- */
export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(nightly(env)); },

  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/', p = path.split('/').filter(Boolean);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });

    /* the public page on the site's own address (Worker route damayan.dunong.org/p/*) */
    if (p[0] === 'p' && p[1] && !url.hostname.endsWith('api.dunong.org') && !url.hostname.includes('workers.dev')) return servePage(req, env, s(p[1], 80));

    /* images */
    if (p[0] === 'img' && p.length >= 2) {
      const key = p.slice(1).join('/');
      const obj = await env.IMG.get(key);
      if (!obj) return new Response('Not found', { status: 404 });
      return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=86400', ...cors(req) } });
    }

    if (p[0] !== 'api') return json(req, { app: 'Damayan', ok: true });
    const db = env.DB;
    try {
      await ensureSchema(db);
      const now = Date.now();

      /* ---- create a page ---- */
      if (p.length === 2 && p[1] === 'pages' && req.method === 'POST') {
        const b = await readJSON(req); if (!b) return fail(req, 'Walang laman.');
        if (!await turnstile(env, req, b.turnstile)) return fail(req, 'Hindi na-verify na tao ang gumagawa. I-refresh at subukan ulit.', 403);
        if (await rateHit(db, req, 'page', PAGES_PER_IP_DAY)) return fail(req, 'Marami nang page ang ginawa mula sa koneksyong ito ngayong araw. Subukan bukas.', 429);
        const name = s(b.name, 120), died = s(b.died, 10), pin = s(b.pin, 6);
        if (!name) return fail(req, 'Kailangan ang pangalan ng pumanaw.');
        if (!isDate(died)) return fail(req, 'Kailangan ang petsa ng pagpanaw.');
        if (!validPin(pin) || weakPin(pin)) return fail(req, PIN_MSG);
        if (!s(b.creator_name, 80)) return fail(req, 'Kailangan ang pangalan mo (ang gumagawa ng page).');
        if (!s(b.contact_name, 80) || !normPhone(b.contact_phone)) return fail(req, 'Kailangan ang contact person at ang numero niya.');
        let id = slugify(name); for (let i = 0; i < 5 && await db.prepare('SELECT 1 FROM pages WHERE id = ?').bind(id).first(); i++) id = slugify(name);
        const admin = rand(24);
        const dup = await findDuplicate(db, name, died, id);
        const sched = Array.isArray(b.sched) ? b.sched.slice(0, 30) : [];
        await db.batch([
          db.prepare(`INSERT INTO pages (id, name, nick, born, died, obit, addr, lat, lng, addr_note, show_map, contact_name, contact_rel, contact_phone, show_phone, contact_fb, creator_name, creator_rel, qr_wallet, qr_acct, admin_hash, pin_hash, recovery_hash, status, interred, dup_of, qr_hold, created, updated)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'wake', ?, ?, ?, ?, ?)`)
            .bind(id, name, s(b.nick, 60), isDate(b.born) ? b.born : null, died, s(b.obit, 2000), s(b.addr, 300), Number(b.lat) || null, Number(b.lng) || null, s(b.addr_note, 300), b.show_map === false ? 0 : 1,
              s(b.contact_name, 80), s(b.contact_rel, 60), normPhone(b.contact_phone), b.show_phone === false ? 0 : 1, s(b.contact_fb, 200),
              s(b.creator_name, 80), s(b.creator_rel, 60), s(b.qr_wallet, 20), s(b.qr_acct, 80),
              await adminHash(admin), await pinHash(id, pin), await recoveryHash(b.contact_phone, pin), isDate(b.interred) ? b.interred : null, dup ? dup.id : null, dup ? 1 : 0, now, now),
          ...sched.filter(r => r && isDate(r.date)).map((r, i) => db.prepare('INSERT INTO sched (page, kind, title, date, time, place, sort) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, KINDS[r.kind] ? r.kind : 'other', s(r.title, 80), r.date, /^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '', s(r.place, 200), i)),
        ]);
        return json(req, { id, admin, url: site(env) + '/p/' + id, adminUrl: site(env) + '/admin/#' + id + '.' + admin, duplicate: dup ? { id: dup.id, creator_name: dup.creator_name, creator_rel: dup.creator_rel, created: dup.created } : null });
      }

      /* ---- check for an existing page before creating (the wizard asks first) ---- */
      if (p.length === 2 && p[1] === 'exists' && req.method === 'POST') {
        const b = await readJSON(req) || {};
        const dup = await findDuplicate(db, b.name, b.died, '');
        return json(req, { duplicate: dup ? { id: dup.id, creator_name: dup.creator_name, creator_rel: dup.creator_rel, created: dup.created } : null });
      }

      /* ---- lost admin link ---- */
      if (p.length === 2 && p[1] === 'recover' && req.method === 'POST') {
        const b = await readJSON(req) || {};
        if (await rateHit(db, req, 'recover', RECOVER_PER_IP_DAY)) return fail(req, 'Masyadong maraming pagsubok. Subukan bukas.', 429);
        if (!await turnstile(env, req, b.turnstile)) return fail(req, 'Hindi na-verify. I-refresh at subukan ulit.', 403);
        if (!normPhone(b.phone) || !validPin(s(b.pin, 6))) return fail(req, 'Ilagay ang contact number at ang PIN.');
        const want = await recoveryHash(b.phone, s(b.pin, 6));
        const rows = (await db.prepare(`SELECT id, name, recovery_hash, rec_fails, rec_lock FROM pages WHERE contact_phone = ? AND status != 'deleted'`).bind(normPhone(b.phone)).all()).results;
        const out = []; let locked = 0;
        for (const r of rows) {
          if (r.rec_lock > now) { locked++; continue; }
          if (r.recovery_hash && r.recovery_hash === want) {
            const admin = rand(24);
            await db.prepare('UPDATE pages SET admin_hash = ?, rec_fails = 0, recovered_at = ?, updated = ? WHERE id = ?').bind(await adminHash(admin), now, now, r.id).run();
            out.push({ id: r.id, name: r.name, adminUrl: site(env) + '/admin/#' + r.id + '.' + admin });
          } else {
            const n = (r.rec_fails || 0) + 1;
            if (n >= MAX_FAILS) { await db.prepare('UPDATE pages SET rec_fails = 0, rec_lock = ? WHERE id = ?').bind(now + REC_LOCK_MS, r.id).run(); locked++; }
            else await db.prepare('UPDATE pages SET rec_fails = ? WHERE id = ?').bind(n, r.id).run();
          }
        }
        if (out.length) return json(req, { pages: out, frozenUntil: now + FREEZE_MS });
        if (locked) return fail(req, 'Naka-lock nang 24 oras ang "Nawala ang admin link" para sa page na ito dahil sa maraming maling PIN. Kung kayo ang pamilya at kailangan agad, mag-message sa Dunong.', 423);
        return fail(req, 'Walang page na tugma sa numero at PIN na iyan. Pagkatapos ng 5 maling subok, naka-lock ito nang 24 oras.', 404);
      }

      /* ---- public ---- */
      if (p[1] === 'p' && p[2]) {
        const id = s(p[2], 80);
        const pg = await db.prepare('SELECT ' + PUBLIC_COLS + ' FROM pages WHERE id = ?').bind(id).first();
        if (!pg || pg.status === 'deleted') return fail(req, 'Wala ang page na ito.', 404);
        if (p.length === 3 && req.method === 'GET') {
          if (pg.status === 'hidden') return json(req, { hidden: true, name: pg.name }, 200);
          const [sched, msgs, givers] = await Promise.all([
            db.prepare('SELECT id, kind, title, date, time, place FROM sched WHERE page = ? ORDER BY date, time, sort').bind(id).all(),
            db.prepare('SELECT id, name, text, created FROM messages WHERE page = ? AND hidden = 0 ORDER BY created DESC LIMIT 300').bind(id).all(),
            db.prepare(`SELECT name FROM gifts WHERE page = ? AND status = 'confirmed' AND show = 1 ORDER BY confirmed DESC LIMIT 300`).bind(id).all(),
          ]);
          return json(req, publicView(pg, sched.results, msgs.results, givers.results.map(g => g.name)));
        }
        if (p.length === 4 && p[3] === 'ics' && req.method === 'GET') {
          const sched = (await db.prepare('SELECT * FROM sched WHERE page = ? ORDER BY date, time, sort').bind(id).all()).results;
          return new Response(ics(pg, sched, site(env)), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="lamay.ics"', ...cors(req) } });
        }
        if (req.method !== 'POST') return fail(req, 'Hindi kilala.', 404);
        if (pg.status === 'hidden') return fail(req, 'Nakatago ang page na ito.', 403);
        const b = await readJSON(req) || {};
        if (!await turnstile(env, req, b.turnstile)) return fail(req, 'Hindi na-verify. I-refresh at subukan ulit.', 403);
        if (await rateHit(db, req, 'post', POSTS_PER_IP_DAY)) return fail(req, 'Masyadong marami ngayong araw. Subukan mamaya.', 429);
        if (p[3] === 'messages') {
          const name = s(b.name, 60), text = s(b.text, 600);
          if (!name || !text) return fail(req, 'Ilagay ang pangalan mo at ang mensahe.');
          const r = await db.prepare('INSERT INTO messages (page, name, text, ip, created) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(id, name, text, ip(req), now).first();
          return json(req, { id: r.id, created: now });
        }
        if (p[3] === 'gifts') {
          if (!abuloyOpen(pg)) return fail(req, 'Sarado na ang abuloy sa page na ito.', 403);
          const name = s(b.name, 60); if (!name) return fail(req, 'Ilagay ang pangalan mo para makilala ng pamilya.');
          const amount = b.amount === '' || b.amount == null ? null : Math.max(0, Math.min(10000000, Number(b.amount) || 0));
          await db.prepare(`INSERT INTO gifts (page, name, show, ref, amount, note, source, status, ip, created) VALUES (?, ?, ?, ?, ?, ?, 'ewallet', 'pending', ?, ?)`).bind(id, name, b.show ? 1 : 0, s(b.ref, 40), amount, s(b.note, 300), ip(req), now).run();
          return json(req, { ok: true });
        }
        if (p[3] === 'report') {
          const reason = s(b.reason, 60), details = s(b.details, 600);
          if (!reason) return fail(req, 'Piliin ang dahilan.');
          const dupIp = await db.prepare('SELECT 1 FROM reports WHERE page = ? AND ip = ? AND created > ?').bind(id, ip(req), now - 86400e3).first();
          await db.prepare('INSERT INTO reports (page, reason, details, ip, created) VALUES (?, ?, ?, ?, ?)').bind(id, reason, details, ip(req), now).run();
          if (!dupIp) {
            const r = await db.prepare('UPDATE pages SET reports = reports + 1 WHERE id = ? RETURNING reports').bind(id).first();
            if (r && r.reports >= REPORTS_TO_HIDE && pg.status !== 'hidden') await db.prepare(`UPDATE pages SET status = 'hidden', updated = ? WHERE id = ?`).bind(now, id).run();
          }
          return json(req, { ok: true });
        }
        return fail(req, 'Hindi kilala.', 404);
      }

      /* ---- family (admin) ---- */
      if (p[1] === 'a' && p[2]) {
        const id = s(p[2], 80);
        const pg = await authFamily(req, db, id);
        if (pg === 'pin') return fail(req, 'Maling PIN. Pagkatapos ng 5 maling subok, naka-lock nang 15 minuto.', 401);
        if (pg && pg.locked) return fail(req, 'Naka-lock muna dahil sa maraming maling PIN. Subukan ulit pagkalipas ng 15 minuto.', 423);
        if (!pg) return fail(req, 'Hindi tama ang admin link.', 401);
        const sub = p[3];
        const frozen = pg.recovered_at && now - pg.recovered_at < FREEZE_MS;
        const frozenMsg = what => 'Para sa kaligtasan ng pamilya, hindi muna mapapalitan ' + what + ' sa loob ng 24 oras pagkatapos makakuha ng bagong admin link (hanggang ' + new Date(pg.recovered_at + FREEZE_MS).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) + ').';
        if (!sub && req.method === 'GET') {
          const [sched, msgs, gifts, dupAlerts, dupParent] = await Promise.all([
            db.prepare('SELECT id, kind, title, date, time, place FROM sched WHERE page = ? ORDER BY date, time, sort').bind(id).all(),
            db.prepare('SELECT id, name, text, hidden, created FROM messages WHERE page = ? ORDER BY created DESC LIMIT 500').bind(id).all(),
            db.prepare('SELECT id, name, show, ref, amount, note, source, status, created, confirmed FROM gifts WHERE page = ? AND status != ? ORDER BY created DESC LIMIT 1000').bind(id, 'deleted').all(),
            db.prepare(`SELECT id, creator_name, creator_rel, created, qr_hold, dup_answer FROM pages WHERE dup_of = ? AND status != 'deleted'`).bind(id).all(),
            pg.dup_of ? db.prepare('SELECT id, creator_name, creator_rel FROM pages WHERE id = ?').bind(pg.dup_of).first() : null,
          ]);
          const { admin_hash, pin_hash, recovery_hash, ...safe } = pg;
          return json(req, { ...safe, abuloy_open: abuloyOpen(pg), sched: sched.results, messages: msgs.results, gifts: gifts.results, dup_alerts: dupAlerts.results, dup_parent: dupParent, url: site(env) + '/p/' + id });
        }
        if (!sub && req.method === 'PUT') {
          const b = await readJSON(req) || {};
          const F = { name: v => s(v, 120), nick: v => s(v, 60), born: v => isDate(v) ? v : null, died: v => isDate(v) ? v : pg.died, obit: v => s(v, 2000), addr: v => s(v, 300), lat: v => Number(v) || null, lng: v => Number(v) || null, addr_note: v => s(v, 300), show_map: v => v ? 1 : 0,
            contact_name: v => s(v, 80), contact_rel: v => s(v, 60), contact_phone: v => normPhone(v), show_phone: v => v ? 1 : 0, contact_fb: v => s(v, 200), creator_name: v => s(v, 80), creator_rel: v => s(v, 60), qr_wallet: v => s(v, 20), qr_acct: v => s(v, 80), interred: v => isDate(v) ? v : null };
          const sets = [], vals = [];
          for (const k of Object.keys(F)) if (k in b) { sets.push(k + ' = ?'); vals.push(F[k](b[k])); }
          if (!sets.length) return fail(req, 'Walang babaguhin.');
          if (frozen && 'contact_phone' in b && normPhone(b.contact_phone) !== pg.contact_phone) return fail(req, frozenMsg('ang contact number'), 423);
          if ('name' in b && !F.name(b.name)) return fail(req, 'Kailangan ang pangalan.');
          sets.push('updated = ?'); vals.push(now);
          await db.prepare('UPDATE pages SET ' + sets.join(', ') + ' WHERE id = ?').bind(...vals, id).run();
          if ('contact_phone' in b) {
            /* the recovery hash is phone + PIN; the PIN is known only as a hash, so recovery is re-keyed when the PIN is next set */
            await db.prepare('UPDATE pages SET recovery_hash = NULL WHERE id = ?').bind(id).run();
            return json(req, { ok: true, note: 'Nagbago ang contact number: i-set ulit ang PIN para gumana ang "Nawala ang admin link".' });
          }
          return json(req, { ok: true });
        }
        if (sub === 'sched' && req.method === 'PUT') {
          const rows = await readJSON(req); if (!Array.isArray(rows)) return fail(req, 'Listahan ang kailangan.');
          await db.batch([db.prepare('DELETE FROM sched WHERE page = ?').bind(id), ...rows.slice(0, 40).filter(r => r && isDate(r.date)).map((r, i) => db.prepare('INSERT INTO sched (page, kind, title, date, time, place, sort) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, KINDS[r.kind] ? r.kind : 'other', s(r.title, 80), r.date, /^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '', s(r.place, 200), i))]);
          return json(req, { ok: true });
        }
        if (sub === 'img' && (p[4] === 'photo' || p[4] === 'qr')) {
          const col = p[4];
          if (col === 'qr' && frozen) return fail(req, frozenMsg('ang QR'), 423);
          if (req.method === 'DELETE') { await delImage(env, pg[col]); await db.prepare('UPDATE pages SET ' + col + ' = NULL' + (col === 'qr' ? ', qr_name = NULL' : '') + ', updated = ? WHERE id = ?').bind(now, id).run(); return json(req, { ok: true }); }
          if (req.method !== 'PUT') return fail(req, 'Hindi kilala.', 404);
          let key; try { key = await putImage(env, id, col, await req.arrayBuffer()); } catch (e) { return fail(req, e.message); }
          await delImage(env, pg[col]);
          const qrName = col === 'qr' ? s(url.searchParams.get('name'), 80) : null;
          if (col === 'qr') await db.prepare('UPDATE pages SET qr = ?, qr_name = ?, qr_updated = ?, updated = ? WHERE id = ?').bind(key, qrName, now, now, id).run();
          else await db.prepare('UPDATE pages SET photo = ?, updated = ? WHERE id = ?').bind(key, now, id).run();
          return json(req, { key, url: apiBase(env) + '/img/' + key });
        }
        if (sub === 'gifts' && req.method === 'POST' && !p[4]) {
          const b = await readJSON(req) || {}; const name = s(b.name, 60); if (!name) return fail(req, 'Ilagay ang pangalan.');
          const amount = b.amount === '' || b.amount == null ? null : Math.max(0, Math.min(10000000, Number(b.amount) || 0));
          await db.prepare(`INSERT INTO gifts (page, name, show, ref, amount, note, source, status, created, confirmed) VALUES (?, ?, ?, '', ?, ?, 'cash', 'confirmed', ?, ?)`).bind(id, name, b.show ? 1 : 0, amount, s(b.note, 300), now, now).run();
          return json(req, { ok: true });
        }
        if (sub === 'gifts' && p[4] && req.method === 'POST') {
          const b = await readJSON(req) || {}; const st = b.status === 'confirmed' ? 'confirmed' : b.status === 'deleted' ? 'deleted' : b.status === 'pending' ? 'pending' : null;
          if (!st) return fail(req, 'Status?');
          const sets = ['status = ?'], vals = [st]; if (st === 'confirmed') { sets.push('confirmed = ?'); vals.push(now); }
          if ('amount' in b) { sets.push('amount = ?'); vals.push(b.amount === '' || b.amount == null ? null : Math.max(0, Number(b.amount) || 0)); }
          if ('show' in b) { sets.push('show = ?'); vals.push(b.show ? 1 : 0); }
          await db.prepare('UPDATE gifts SET ' + sets.join(', ') + ' WHERE id = ? AND page = ?').bind(...vals, Number(p[4]), id).run();
          return json(req, { ok: true });
        }
        if (sub === 'messages' && p[4] && req.method === 'POST') {
          const b = await readJSON(req) || {};
          await db.prepare('UPDATE messages SET hidden = ? WHERE id = ? AND page = ?').bind(b.hidden ? 1 : 0, Number(p[4]), id).run();
          return json(req, { ok: true });
        }
        if (sub === 'status' && req.method === 'POST') {
          const b = await readJSON(req) || {}; const st = ['wake', 'memorial', 'hidden'].includes(b.status) ? b.status : null;
          if (!st) return fail(req, 'Status?');
          const interred = isDate(b.interred) ? b.interred : pg.interred;
          await db.prepare('UPDATE pages SET status = ?, interred = ?, updated = ? WHERE id = ?').bind(st, st === 'memorial' && !interred ? day() : interred, now, id).run();
          return json(req, { ok: true });
        }
        if (sub === 'pin' && req.method === 'POST') {
          const b = await readJSON(req) || {}; const pin = s(b.pin, 6); if (!validPin(pin) || weakPin(pin)) return fail(req, PIN_MSG);
          await db.prepare('UPDATE pages SET pin_hash = ?, recovery_hash = ?, updated = ? WHERE id = ?').bind(await pinHash(id, pin), await recoveryHash(pg.contact_phone, pin), now, id).run();
          return json(req, { ok: true });
        }
        if (sub === 'dup' && req.method === 'POST') {
          const b = await readJSON(req) || {}; const other = s(b.id, 80);
          const o = await db.prepare('SELECT id FROM pages WHERE id = ? AND dup_of = ?').bind(other, id).first();
          if (!o) return fail(req, 'Walang ganyang alert.', 404);
          if (b.ours) await db.prepare(`UPDATE pages SET qr_hold = 0, dup_answer = 'ours', updated = ? WHERE id = ?`).bind(now, other).run();
          else {
            await db.prepare(`UPDATE pages SET dup_answer = 'notours', status = 'hidden', reports = reports + 1, updated = ? WHERE id = ?`).bind(now, other).run();
            await db.prepare('INSERT INTO reports (page, reason, details, ip, created) VALUES (?, ?, ?, ?, ?)').bind(other, 'duplicate', 'Sinabi ng pamilya ng page ' + id + ' na hindi kanila ang page na ito.', ip(req), now).run();
          }
          return json(req, { ok: true });
        }
        if (sub === 'thankyou.csv' && req.method === 'GET') {
          const rows = (await db.prepare(`SELECT name, source, amount, note, confirmed FROM gifts WHERE page = ? AND status = 'confirmed' ORDER BY confirmed`).bind(id).all()).results;
          const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
          const csv = '\ufeffPangalan,Paraan,Halaga,Note,Petsa\n' + rows.map(r => [q(r.name), q(r.source === 'cash' ? 'Cash sa lamay' : 'E-wallet'), q(r.amount == null ? '' : r.amount), q(r.note), q(new Date(r.confirmed || 0).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' }))].join(',')).join('\n');
          return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="pasasalamat.csv"', ...cors(req) } });
        }
        if (!sub && req.method === 'DELETE') {
          const b = await readJSON(req) || {}; if (b.confirm !== 'BURAHIN') return fail(req, 'I-type ang BURAHIN para kumpirmahin.');
          if (frozen) return fail(req, frozenMsg('o mabubura ang page'), 423);
          await delImage(env, pg.photo); await delImage(env, pg.qr);
          await db.batch([db.prepare('DELETE FROM sched WHERE page = ?').bind(id), db.prepare('DELETE FROM messages WHERE page = ?').bind(id), db.prepare('DELETE FROM gifts WHERE page = ?').bind(id), db.prepare('DELETE FROM reports WHERE page = ?').bind(id),
            db.prepare(`UPDATE pages SET status = 'deleted', name = 'Binura', nick = NULL, photo = NULL, obit = NULL, addr = NULL, lat = NULL, lng = NULL, addr_note = NULL, contact_name = NULL, contact_phone = NULL, contact_fb = NULL, qr = NULL, qr_name = NULL, qr_acct = NULL, recovery_hash = NULL, updated = ? WHERE id = ?`).bind(now, id)]);
          return json(req, { ok: true });
        }
        return fail(req, 'Hindi kilala.', 404);
      }

      /* ---- moderator ---- */
      if (p[1] === 'mod') {
        if (!env.MOD_KEY || bearer(req) !== env.MOD_KEY) return fail(req, 'Hindi pinapayagan.', 401);
        if (p.length === 2 && req.method === 'GET') {
          const [held, reported, totals] = await Promise.all([
            db.prepare(`SELECT a.id, a.name, a.died, a.creator_name, a.creator_rel, a.created, a.dup_of, a.dup_answer, a.status, b.creator_name AS orig_creator, b.creator_rel AS orig_rel, b.created AS orig_created FROM pages a LEFT JOIN pages b ON b.id = a.dup_of WHERE a.qr_hold = 1 AND a.status != 'deleted' ORDER BY a.created DESC LIMIT 100`).all(),
            db.prepare(`SELECT id, name, died, creator_name, creator_rel, status, reports, created FROM pages WHERE reports > 0 AND status != 'deleted' ORDER BY reports DESC, created DESC LIMIT 100`).all(),
            db.prepare(`SELECT COUNT(*) n, SUM(status = 'wake') wake, SUM(status = 'memorial') memorial, SUM(status = 'hidden') hidden FROM pages WHERE status != 'deleted'`).first(),
          ]);
          const reps = (await db.prepare('SELECT page, reason, details, created FROM reports WHERE done = 0 ORDER BY created DESC LIMIT 300').all()).results;
          return json(req, { held: held.results, reported: reported.results.map(r => ({ ...r, reasons: reps.filter(x => x.page === r.id) })), totals });
        }
        if (p.length === 3 && req.method === 'POST') {
          const id = s(p[2], 80), b = await readJSON(req) || {}, a = b.action;
          const pg = await db.prepare('SELECT * FROM pages WHERE id = ?').bind(id).first(); if (!pg) return fail(req, 'Wala.', 404);
          if (a === 'release') await db.prepare(`UPDATE pages SET qr_hold = 0, dup_answer = COALESCE(dup_answer, 'mod'), updated = ? WHERE id = ?`).bind(now, id).run();
          else if (a === 'hide') await db.prepare(`UPDATE pages SET status = 'hidden', updated = ? WHERE id = ?`).bind(now, id).run();
          else if (a === 'unhide') await db.prepare(`UPDATE pages SET status = CASE WHEN interred IS NOT NULL AND interred < ? THEN 'memorial' ELSE 'wake' END, reports = 0, updated = ? WHERE id = ?`).bind(day(), now, id).run();
          else if (a === 'clear') await db.batch([db.prepare('UPDATE reports SET done = 1 WHERE page = ?').bind(id), db.prepare('UPDATE pages SET reports = 0 WHERE id = ?').bind(id)]);
          else if (a === 'unlock') await db.prepare('UPDATE pages SET pin_fails = 0, pin_lock = 0, rec_fails = 0, rec_lock = 0 WHERE id = ?').bind(id).run();
          else if (a === 'verify') await db.prepare('UPDATE pages SET verified_by = ?, updated = ? WHERE id = ?').bind(s(b.by, 80) || null, now, id).run();
          else if (a === 'delete') {
            await delImage(env, pg.photo); await delImage(env, pg.qr);
            await db.batch([db.prepare('DELETE FROM sched WHERE page = ?').bind(id), db.prepare('DELETE FROM messages WHERE page = ?').bind(id), db.prepare('DELETE FROM gifts WHERE page = ?').bind(id), db.prepare('UPDATE reports SET done = 1 WHERE page = ?').bind(id),
              db.prepare(`UPDATE pages SET status = 'deleted', name = 'Binura', photo = NULL, obit = NULL, addr = NULL, contact_phone = NULL, contact_fb = NULL, qr = NULL, qr_name = NULL, qr_acct = NULL, recovery_hash = NULL, updated = ? WHERE id = ?`).bind(now, id)]);
          } else return fail(req, 'Action?');
          return json(req, { ok: true });
        }
      }

      /* ---- backups ---- */
      if (p[1] === 'backup') {
        if (!env.BACKUP_KEY || bearer(req) !== env.BACKUP_KEY) return fail(req, 'Hindi pinapayagan.', 401);
        if (!env.BACKUP) return fail(req, 'Walang R2 bucket na naka-bind bilang BACKUP.', 500);
        if (p.length === 2 && req.method === 'GET') { const l = await env.BACKUP.list({ prefix: 'backups/', delimiter: '/' }); return json(req, { days: l.delimitedPrefixes }); }
        if (p[2] === 'run' && req.method === 'POST') return json(req, await runBackup(env));
      }
      if (p[1] === 'stats' && req.method === 'GET') {
        const t = await db.prepare(`SELECT COUNT(*) n, SUM(status = 'wake') wake, SUM(status = 'memorial') memorial FROM pages WHERE status != 'deleted'`).first();
        return json(req, t, 200, { 'Cache-Control': 'public, max-age=600' });
      }
      return fail(req, 'Hindi kilala.', 404);
    } catch (e) {
      return fail(req, 'May problema sa server: ' + (e && e.message || e), 500);
    }
  },
};
