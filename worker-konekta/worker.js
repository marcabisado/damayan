/* Konekta: private family trees, part of Dunong — Cloudflare Worker + D1 + R2.
   Made by Dunong (https://dunong.org). Free to use and share; keep the visible "Made by Dunong" credit.

   Every family is private. There are no passwords: each person who joins gets their own key, kept on their device.
   Only SHA-256 hashes of keys and recovery codes are stored. Keys travel in the Authorization header, never in an address.

   Bindings:  DB (D1 "konekta"), IMG (R2 "konekta-photos"), BACKUP (R2 "konekta-backup")
   Secrets:   CREATE_CODE (needed to start a new family while OPEN is not "1"), BACKUP_KEY, MOD_KEY
   Variables: SITE (default https://damayan.dunong.org), OPEN ("1" lets anyone start a family)
   Cron:      0 19 * * * (3 AM Manila) → backup, empty the 30-day trash, remove photos nobody uses

   Roles: owner (organizer: everything) · editor (changes the tree) · viewer (sees it; their changes wait for approval)

   Routes (Authorization: Bearer FAMILY.KEY unless noted)
     GET    /api/status                          no key → {open}
     POST   /api/families {family,name,sex,code} no key → {fam,key,rec}
     POST   /api/join     {fam,invite,name}      no key → {key,status}
     POST   /api/recover  {rec}                  no key → {fam,key,rec}   a new organizer key; the old recovery code stops working
     GET    /api/tree?rev=N                      {same:1} or the whole tree
     POST   /api/ops      {ops}                  owner/editor: applied · viewer: saved as a suggestion
     POST   /api/photo    (image bytes)          → {key}
     POST   /api/me       {person?,name?}        who I am in the tree
     POST   /api/visit    {person,on}            Christmas visits
     POST   /api/suggest/:id {ok}                owner/editor
     POST   /api/member/:id  {role|ok|remove}    owner
     POST   /api/family   {name?,auto?,invite?,rec?}  owner
     POST   /api/leave
     DELETE /api/family   {confirm}              owner; removes everything the same moment (backups age out)
     GET    /img/FAMILY/RANDOM                   photo (address cannot be guessed)
     GET    /api/backup, POST /api/backup/run    Bearer BACKUP_KEY
     GET    /api/mod, POST /api/mod/:fam {delete:1}  Bearer MOD_KEY (counts only; no names or photos) */

const VERSION = '2026-12-26b';
const DEFAULT_SITE = 'https://damayan.dunong.org';
const MAX = { people: 3000, links: 12000, ops: 60, members: 400, sug: 200, img: 700000, photosDay: 400 };
const TRASH_DAYS = 30, KEEP_BACKUPS = 35, DAY = 86400e3;
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS fams (id TEXT PRIMARY KEY, name TEXT NOT NULL, invite TEXT NOT NULL, rec TEXT NOT NULL, auto INTEGER DEFAULT 0, rev INTEGER DEFAULT 1, created INTEGER, updated INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS fams_rec ON fams (rec)`,
  `CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, fam TEXT NOT NULL, key TEXT NOT NULL, name TEXT, role TEXT DEFAULT 'viewer', status TEXT DEFAULT 'ok', person TEXT, created INTEGER, seen INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS members_key ON members (key)`,
  `CREATE INDEX IF NOT EXISTS members_fam ON members (fam)`,
  `CREATE TABLE IF NOT EXISTS people (fam TEXT NOT NULL, id TEXT NOT NULL, d TEXT NOT NULL, deleted INTEGER, by TEXT, updated INTEGER, PRIMARY KEY (fam, id))`,
  `CREATE TABLE IF NOT EXISTS links (fam TEXT NOT NULL, id TEXT NOT NULL, k TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, ex INTEGER DEFAULT 0, PRIMARY KEY (fam, id))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS links_one ON links (fam, k, a, b)`,
  `CREATE TABLE IF NOT EXISTS sug (id TEXT PRIMARY KEY, fam TEXT NOT NULL, member TEXT, who TEXT, ops TEXT NOT NULL, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS sug_fam ON sug (fam)`,
  `CREATE TABLE IF NOT EXISTS visits (fam TEXT NOT NULL, season INTEGER NOT NULL, person TEXT NOT NULL, member TEXT NOT NULL, PRIMARY KEY (fam, season, person, member))`,
  `CREATE TABLE IF NOT EXISTS photos (key TEXT PRIMARY KEY, fam TEXT NOT NULL, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS photos_fam ON photos (fam)`,
  `CREATE TABLE IF NOT EXISTS rate (who TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER, PRIMARY KEY (who, day, kind))`,
];
const TABLES = ['fams', 'members', 'people', 'links', 'sug', 'visits', 'photos'];
let ready = false;
async function ensure(db) { if (!ready) { await db.batch(SCHEMA.map(q => db.prepare(q))); ready = true; } }

/* ---------- helpers ---------- */
class Oops extends Error { constructor(code, status = 400) { super(code); this.status = status; } }
const site = env => (env.SITE || DEFAULT_SITE).replace(/\/$/, '');
const cors = (req, env) => { const o = req.headers.get('Origin') || '', ok = o === site(env) || (env.DEV === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)); return { 'Access-Control-Allow-Origin': ok ? o : site(env), 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' }; };
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const rnd = n => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < 248 && s.length < n) s += ABC[x % 31]; return s; };
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const str = (v, n) => (v == null ? '' : String(v)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]/g, '').trim().slice(0, n);
const isId = v => typeof v === 'string' && /^[a-z0-9]{6,20}$/.test(v);
const cleanRec = v => str(v, 60).toLowerCase().replace(/[^a-z0-9]/g, '');
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
/* one Christmas season runs from July to June, so a visit on January 2 still counts for the Christmas before it */
const season = () => { const d = new Date(Date.now() + 8 * 3600e3); return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; };
async function limit(db, req, kind, n, who) {
  const w = who || (await sha('ip:' + (req.headers.get('CF-Connecting-IP') || '0'))).slice(0, 24);
  const r = await db.prepare('INSERT INTO rate (who, day, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT (who, day, kind) DO UPDATE SET n = n + 1 RETURNING n').bind(w, today(), kind).first();
  if (r.n > n) throw new Oops('limit', 429);
}
async function body(req) { const x = await req.text(); if (x.length > 200000) throw new Oops('big', 413); try { const j = JSON.parse(x || '{}'); if (j && typeof j === 'object') return j; } catch (e) {} throw new Oops('bad'); }

async function auth(db, req, need) {
  const m = /^Bearer ([a-z0-9]{10})\.([a-z0-9]{32})$/.exec(req.headers.get('Authorization') || ''); if (!m) throw new Oops('key', 401);
  const r = await db.prepare('SELECT m.id, m.fam, m.name, m.role, m.status, m.person, m.seen, f.name fname, f.invite, f.auto, f.rev FROM members m JOIN fams f ON f.id = m.fam WHERE m.key = ? AND m.fam = ?').bind(await sha('key:' + m[2]), m[1]).first();
  if (!r) throw new Oops('key', 401);
  if (r.status !== 'ok' && need !== 'any') throw new Oops('pending', 403);
  if (need === 'editor' && r.role === 'viewer' || need === 'owner' && r.role !== 'owner') throw new Oops('role', 403);
  return r;
}
const bump = (db, fam) => db.prepare('UPDATE fams SET rev = rev + 1, updated = ? WHERE id = ? RETURNING rev').bind(Date.now(), fam);
async function commit(db, fam, list) { const r = await db.batch([...list, bump(db, fam)]); return r[r.length - 1].results[0].rev; }
async function addMember(db, fam, name, role, status) {
  const id = rnd(10), key = rnd(32), now = Date.now();
  return { id, key, q: db.prepare('INSERT INTO members (id, fam, key, name, role, status, created, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, fam, await sha('key:' + key), name, role, status, now, now) };
}

/* ---------- changes to the tree ---------- */
const YEAR = v => { const n = Math.trunc(Number(v)); return n >= 1700 && n <= 2100 ? n : null; };
function cleanPerson(fam, d) {
  const o = {}; if (!d || typeof d !== 'object') throw new Oops('bad');
  const text = { name: 80, nick: 40, town: 80, note: 2000 };
  for (const f in text) if (f in d) o[f] = str(d[f], text[f]) || null;
  if ('sex' in d) o.sex = d.sex === 'f' || d.sex === 'm' ? d.sex : null;
  for (const f of ['born', 'died']) if (f in d) o[f] = d[f] ? YEAR(d[f]) : null;
  if ('ord' in d) { const n = Math.trunc(Number(d.ord)); o.ord = n >= 1 && n <= 60 ? n : null; }
  for (const f of ['dead', 'visit', 'unsure']) if (f in d) o[f] = d[f] ? 1 : null;
  if ('photo' in d) { if (d.photo && !new RegExp('^' + fam + '/[a-z0-9]{28}$').test(d.photo)) throw new Oops('photo'); o.photo = d.photo || null; }
  return o;
}
function cleanOps(fam, ops) {
  if (!Array.isArray(ops) || !ops.length || ops.length > MAX.ops) throw new Oops('bad');
  return ops.map(o => {
    if (!o || !isId(o.id)) throw new Oops('bad');
    if (o.t === 'person') return { t: 'person', id: o.id, d: cleanPerson(fam, o.d) };
    if (o.t === 'link') { if (!['p', 's', 'g', 'f'].includes(o.k) || !isId(o.a) || !isId(o.b) || o.a === o.b) throw new Oops('bad'); const sw = (o.k === 's' || o.k === 'f') && o.a > o.b; return { t: 'link', id: o.id, k: o.k, a: sw ? o.b : o.a, b: sw ? o.a : o.b, ex: o.k === 's' && o.ex ? 1 : 0 }; }
    if (['unlink', 'del', 'restore'].includes(o.t)) return { t: o.t, id: o.id };
    throw new Oops('bad');
  });
}
/* checks the ops against what is saved, then returns the statements; one batch, so all of them happen or none */
async function plan(db, fam, by, ops) {
  const now = Date.now(), out = [], people = new Map(), links = new Map();
  (await db.prepare('SELECT id, deleted FROM people WHERE fam = ?').bind(fam).all()).results.forEach(r => people.set(r.id, !r.deleted));
  if (ops.some(o => o.t === 'link' || o.t === 'unlink')) (await db.prepare('SELECT id, k, a, b FROM links WHERE fam = ?').bind(fam).all()).results.forEach(r => links.set(r.id, r));
  for (const o of ops) {
    if (o.t === 'person') {
      if (!people.has(o.id) && people.size >= MAX.people) throw new Oops('full');
      people.set(o.id, people.get(o.id) !== false);
      const fresh = {}; for (const f in o.d) if (o.d[f] !== null) fresh[f] = o.d[f];
      out.push(db.prepare('INSERT INTO people (fam, id, d, by, updated) VALUES (?1, ?2, ?3, ?5, ?6) ON CONFLICT (fam, id) DO UPDATE SET d = json_patch(people.d, ?4), by = ?5, updated = ?6').bind(fam, o.id, JSON.stringify(fresh), JSON.stringify(o.d), by, now));
    } else if (o.t === 'link') {
      if (!people.get(o.a) || !people.get(o.b)) throw new Oops('gone', 409);
      const same = [...links.values()].find(l => l.k === o.k && l.a === o.a && l.b === o.b);
      if (!same) {
        if (links.size >= MAX.links) throw new Oops('full');
        if (links.has(o.id)) throw new Oops('bad');
        if (o.k === 'p') {
          const par = {}; let n = 0; for (const l of links.values()) if (l.k === 'p') { (par[l.b] = par[l.b] || []).push(l.a); if (l.b === o.b && people.get(l.a)) n++; }
          if (n >= 2) throw new Oops('parents', 409);
          const seen = new Set(), q = [o.a]; while (q.length) { const c = q.pop(); if (c === o.b) throw new Oops('loop', 409); if (!seen.has(c)) { seen.add(c); q.push(...(par[c] || [])); } }
        }
        links.set(o.id, o);
      }
      out.push(db.prepare('INSERT INTO links (fam, id, k, a, b, ex) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (fam, k, a, b) DO UPDATE SET ex = excluded.ex').bind(fam, o.id, o.k, o.a, o.b, o.ex));
    } else if (o.t === 'unlink') { links.delete(o.id); out.push(db.prepare('DELETE FROM links WHERE fam = ? AND id = ?').bind(fam, o.id)); }
    else { people.set(o.id, o.t === 'restore'); out.push(db.prepare('UPDATE people SET deleted = ?, by = ?, updated = ? WHERE fam = ? AND id = ?').bind(o.t === 'del' ? now : null, by, now, fam, o.id)); }
  }
  return out;
}

async function tree(db, me) {
  const q = [
    db.prepare('SELECT id, d FROM people WHERE fam = ? AND deleted IS NULL').bind(me.fam),
    db.prepare('SELECT id, k, a, b, ex FROM links WHERE fam = ?').bind(me.fam),
    db.prepare('SELECT v.person, v.member, m.name FROM visits v JOIN members m ON m.id = v.member WHERE v.fam = ? AND v.season = ?').bind(me.fam, season()),
  ];
  const boss = me.role !== 'viewer', own = me.role === 'owner';
  q.push(boss ? db.prepare('SELECT id, who, ops, created FROM sug WHERE fam = ? ORDER BY created').bind(me.fam) : db.prepare('SELECT id, who, ops, created FROM sug WHERE fam = ? AND member = ? ORDER BY created').bind(me.fam, me.id));
  if (boss) q.push(db.prepare('SELECT id, d, deleted FROM people WHERE fam = ? AND deleted IS NOT NULL ORDER BY deleted DESC LIMIT 100').bind(me.fam));
  if (own) q.push(db.prepare('SELECT id, name, role, status, person, created, seen FROM members WHERE fam = ? ORDER BY status DESC, created').bind(me.fam));
  const r = (await db.batch(q)).map(x => x.results);
  /* people are already JSON text, so they are joined instead of parsed: keeps big families inside the free plan's CPU limit */
  const rows = l => '[' + l.map(p => '["' + p.id + '",' + p.d + ']').join(',') + ']';
  const rest = JSON.stringify({ rev: me.rev, season: season(), fam: { id: me.fam, name: me.fname, auto: me.auto, invite: boss ? me.invite : undefined }, me: { id: me.id, name: me.name, role: me.role, person: me.person }, links: r[1].map(l => [l.id, l.k, l.a, l.b, l.ex]), visits: r[2].map(v => [v.person, v.member, v.name]), sug: r[3].map(s => ({ id: s.id, who: s.who, ops: JSON.parse(s.ops), created: s.created })), members: own ? r[5] : undefined });
  return rest.slice(0, -1) + ',"people":' + rows(r[0]) + ',"trash":' + (boss ? rows(r[4]) : '[]') + '}';
}

/* ---------- photos ---------- */
const isImage = b => (b[0] === 0xFF && b[1] === 0xD8 && 'image/jpeg') || (b[0] === 0x89 && b[1] === 0x50 && 'image/png') || (b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 && 'image/webp') || '';
async function dropPhotos(env, db, keys) { for (let i = 0; i < keys.length; i += 90) { const part = keys.slice(i, i + 90); await env.IMG.delete(part); await db.prepare(`DELETE FROM photos WHERE key IN (${part.map(() => '?').join(',')})`).bind(...part).run(); } }
async function wipe(env, db, fam) {
  const keys = (await db.prepare('SELECT key FROM photos WHERE fam = ?').bind(fam).all()).results.map(r => r.key);
  await dropPhotos(env, db, keys);
  await db.batch([...TABLES.filter(x => x !== 'fams').map(x => db.prepare(`DELETE FROM ${x} WHERE fam = ?`).bind(fam)), db.prepare('DELETE FROM fams WHERE id = ?').bind(fam)]);
}

/* ---------- nightly ---------- */
async function backup(env, db) {
  if (!env.BACKUP) return { skipped: 'no BACKUP bucket' };
  const at = new Date().toISOString(), dir = 'backups/' + at.slice(0, 10) + '/' + at.slice(11, 16).replace(':', '') + '/', n = {};
  for (const tb of TABLES) { let last = 0, part = 0; n[tb] = 0; for (;;) { const r = (await db.prepare(`SELECT rowid _r, * FROM ${tb} WHERE rowid > ? ORDER BY rowid LIMIT 2000`).bind(last).all()).results; if (!r.length) break; last = r[r.length - 1]._r; n[tb] += r.length; await env.BACKUP.put(dir + tb + (part ? '-' + part : '') + '.jsonl', r.map(x => { delete x._r; return JSON.stringify(x); }).join('\n')); part++; if (r.length < 2000) break; } }
  await env.BACKUP.put(dir + 'done.json', JSON.stringify({ at, n }));
  const days = (await env.BACKUP.list({ prefix: 'backups/', delimiter: '/' })).delimitedPrefixes.sort();
  for (const d of days.slice(0, Math.max(0, days.length - KEEP_BACKUPS))) { const l = await env.BACKUP.list({ prefix: d }); if (l.objects.length) await env.BACKUP.delete(l.objects.map(o => o.key)); }
  return { dir, n };
}
async function nightly(env) {
  const db = env.DB, now = Date.now(); await ensure(db); await backup(env, db);
  await db.batch([
    db.prepare('DELETE FROM people WHERE deleted IS NOT NULL AND deleted < ?').bind(now - TRASH_DAYS * DAY),
    db.prepare('DELETE FROM links WHERE NOT EXISTS (SELECT 1 FROM people p WHERE p.fam = links.fam AND p.id = links.a) OR NOT EXISTS (SELECT 1 FROM people p WHERE p.fam = links.fam AND p.id = links.b)'),
    db.prepare('DELETE FROM rate WHERE day < ?').bind(today()),
    db.prepare(`DELETE FROM members WHERE status = 'pending' AND created < ?`).bind(now - 30 * DAY),
  ]);
  const old = (await db.prepare(`SELECT key FROM photos WHERE created < ? AND key NOT IN (SELECT json_extract(d, '$.photo') FROM people WHERE json_extract(d, '$.photo') IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM sug s WHERE s.fam = photos.fam AND instr(s.ops, photos.key) > 0) LIMIT 900`).bind(now - 2 * DAY).all()).results.map(r => r.key);
  await dropPhotos(env, db, old);
}

/* ---------- routes ---------- */
async function route(req, env, url) {
  const p = url.pathname.split('/').filter(Boolean), db = env.DB, M = req.method, now = Date.now();
  if (p[0] === 'img' && p.length === 3 && M === 'GET') {
    const o = await env.IMG.get(p[1] + '/' + p[2]); if (!o) throw new Oops('gone', 404);
    return new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=2592000, immutable', 'X-Robots-Tag': 'noindex, noimageindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } });
  }
  if (p[0] !== 'api') return { app: 'Konekta', by: 'Dunong', ok: true, version: VERSION };
  await ensure(db);
  const r = p[1], id = p[2], at = (m, name, n = 2) => M === m && r === name && p.length === n;

  if (at('GET', 'status')) return { open: env.OPEN === '1' };
  if (at('POST', 'families')) {
    const b = await body(req), family = str(b.family, 60), name = str(b.name, 80);
    await limit(db, req, 'create', 10);
    if (env.OPEN !== '1' && (!env.CREATE_CODE || await sha('c:' + str(b.code, 80)) !== await sha('c:' + env.CREATE_CODE.trim()))) throw new Oops('code', 403);
    if (!family || !name) throw new Oops('name');
    const fam = rnd(10), rec = rnd(16), person = rnd(10), m = await addMember(db, fam, name, 'owner', 'ok');
    await db.batch([
      db.prepare('INSERT INTO fams (id, name, invite, rec, created, updated) VALUES (?, ?, ?, ?, ?, ?)').bind(fam, family, rnd(16), await sha('rec:' + rec), now, now), m.q,
      db.prepare('INSERT INTO people (fam, id, d, by, updated) VALUES (?, ?, ?, ?, ?)').bind(fam, person, JSON.stringify(b.sex === 'f' || b.sex === 'm' ? { name, sex: b.sex } : { name }), m.id, now),
      db.prepare('UPDATE members SET person = ? WHERE id = ?').bind(person, m.id)]);
    return { fam, key: m.key, rec };
  }
  if (at('POST', 'join')) {
    const b = await body(req), name = str(b.name, 80); await limit(db, req, 'join', 60);
    if (!name) throw new Oops('name');
    const f = isId(b.fam) && await db.prepare('SELECT id, auto FROM fams WHERE id = ? AND invite = ?').bind(b.fam, str(b.invite, 40)).first(); if (!f) throw new Oops('invite', 404);
    if ((await db.prepare('SELECT COUNT(*) n FROM members WHERE fam = ?').bind(f.id).first()).n >= MAX.members) throw new Oops('full');
    const status = f.auto ? 'ok' : 'pending', m = await addMember(db, f.id, name, 'viewer', status);
    await commit(db, f.id, [m.q]); return { key: m.key, status };
  }
  if (at('POST', 'recover')) {
    const b = await body(req), c = cleanRec(b.rec); await limit(db, req, 'recover', 15);
    const f = c.length === 16 && await db.prepare('SELECT id FROM fams WHERE rec = ?').bind(await sha('rec:' + c)).first(); if (!f) throw new Oops('rec', 404);
    const rec = rnd(16), m = await addMember(db, f.id, 'Organizer', 'owner', 'ok');
    await commit(db, f.id, [db.prepare('UPDATE fams SET rec = ? WHERE id = ?').bind(await sha('rec:' + rec), f.id), m.q]); return { fam: f.id, key: m.key, rec };
  }
  if (r === 'backup' || r === 'mod') {
    const k = r === 'mod' ? env.MOD_KEY : env.BACKUP_KEY; if (!k || await sha(req.headers.get('Authorization') || '') !== await sha('Bearer ' + k)) throw new Oops('key', 401);
    if (r === 'backup') return M === 'POST' ? backup(env, db) : { days: (await env.BACKUP.list({ prefix: 'backups/', delimiter: '/' })).delimitedPrefixes };
    if (M === 'POST' && isId(id)) { if ((await body(req)).delete !== 1) throw new Oops('bad'); await wipe(env, db, id); return { ok: 1 }; }
    return { families: (await db.prepare('SELECT f.id, f.created, f.updated, (SELECT COUNT(*) FROM people p WHERE p.fam = f.id) people, (SELECT COUNT(*) FROM members m WHERE m.fam = f.id) members, (SELECT COUNT(*) FROM photos h WHERE h.fam = f.id) photos FROM fams f ORDER BY f.updated DESC LIMIT 500').all()).results };
  }

  if (at('GET', 'tree')) {
    const me = await auth(db, req, 'any');
    if (me.status !== 'ok') return { pending: 1, me: { name: me.name } };
    if (now - (me.seen || 0) > DAY) await db.prepare('UPDATE members SET seen = ? WHERE id = ?').bind(now, me.id).run();
    if (Number(url.searchParams.get('rev')) === me.rev) return { same: 1 };
    return tree(db, me);
  }
  if (at('POST', 'ops')) {
    const me = await auth(db, req), ops = cleanOps(me.fam, (await body(req)).ops), list = await plan(db, me.fam, me.id, ops);
    if (me.role !== 'viewer') return { rev: await commit(db, me.fam, list) };
    if ((await db.prepare('SELECT COUNT(*) n FROM sug WHERE fam = ?').bind(me.fam).first()).n >= MAX.sug) throw new Oops('full');
    return { rev: await commit(db, me.fam, [db.prepare('INSERT INTO sug (id, fam, member, who, ops, created) VALUES (?, ?, ?, ?, ?, ?)').bind(rnd(10), me.fam, me.id, me.name, JSON.stringify(ops), now)]), suggested: 1 };
  }
  if (at('POST', 'photo')) {
    const me = await auth(db, req); await limit(db, req, 'photo', MAX.photosDay, me.id);
    if (Number(req.headers.get('Content-Length')) > MAX.img) throw new Oops('photo', 413);
    const buf = await req.arrayBuffer(), type = isImage(new Uint8Array(buf.slice(0, 12))); if (!type || buf.byteLength > MAX.img) throw new Oops('photo', 413);
    const key = me.fam + '/' + rnd(28); await db.prepare('INSERT INTO photos (key, fam, created) VALUES (?, ?, ?)').bind(key, me.fam, now).run();
    await env.IMG.put(key, buf, { httpMetadata: { contentType: type } }); return { key };
  }
  if (at('POST', 'me')) {
    const me = await auth(db, req), b = await body(req), person = 'person' in b ? (isId(b.person) ? b.person : null) : me.person, name = str(b.name, 80) || me.name;
    return { rev: await commit(db, me.fam, [db.prepare('UPDATE members SET person = ?, name = ? WHERE id = ?').bind(person, name, me.id)]) };
  }
  if (at('POST', 'visit')) {
    const me = await auth(db, req), b = await body(req); if (!isId(b.person)) throw new Oops('bad');
    return { rev: await commit(db, me.fam, [b.on ? db.prepare('INSERT OR IGNORE INTO visits (fam, season, person, member) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people WHERE fam = ?1 AND id = ?3)').bind(me.fam, season(), b.person, me.id) : db.prepare('DELETE FROM visits WHERE fam = ? AND season = ? AND person = ? AND member = ?').bind(me.fam, season(), b.person, me.id)]) };
  }
  if (at('POST', 'suggest', 3)) {
    const me = await auth(db, req, 'editor'), b = await body(req), g = await db.prepare('SELECT ops, member FROM sug WHERE id = ? AND fam = ?').bind(str(id, 20), me.fam).first(); if (!g) throw new Oops('gone', 404);
    const list = b.ok ? await plan(db, me.fam, g.member, cleanOps(me.fam, JSON.parse(g.ops))) : [];
    return { rev: await commit(db, me.fam, [...list, db.prepare('DELETE FROM sug WHERE id = ?').bind(id)]) };
  }
  if (at('POST', 'member', 3)) {
    const me = await auth(db, req, 'owner'), b = await body(req), m = await db.prepare('SELECT id, role FROM members WHERE id = ? AND fam = ?').bind(str(id, 20), me.fam).first(); if (!m) throw new Oops('gone', 404);
    if (m.role === 'owner' && (b.remove || (b.role && b.role !== 'owner')) && (await db.prepare(`SELECT COUNT(*) n FROM members WHERE fam = ? AND role = 'owner'`).bind(me.fam).first()).n < 2) throw new Oops('last', 409);
    const q = b.remove ? [db.prepare('DELETE FROM visits WHERE member = ?').bind(m.id), db.prepare('DELETE FROM sug WHERE member = ?').bind(m.id), db.prepare('DELETE FROM members WHERE id = ?').bind(m.id)]
      : b.ok ? [db.prepare(`UPDATE members SET status = 'ok' WHERE id = ?`).bind(m.id)] : ['owner', 'editor', 'viewer'].includes(b.role) ? [db.prepare('UPDATE members SET role = ? WHERE id = ?').bind(b.role, m.id)] : null;
    if (!q) throw new Oops('bad'); return { rev: await commit(db, me.fam, q) };
  }
  if (at('POST', 'family')) {
    const me = await auth(db, req, 'owner'), b = await body(req), q = [], out = {};
    if (str(b.name, 60)) q.push(db.prepare('UPDATE fams SET name = ? WHERE id = ?').bind(str(b.name, 60), me.fam));
    if ('auto' in b) q.push(db.prepare('UPDATE fams SET auto = ? WHERE id = ?').bind(b.auto ? 1 : 0, me.fam));
    if (b.invite) q.push(db.prepare('UPDATE fams SET invite = ? WHERE id = ?').bind(rnd(16), me.fam));
    if (b.rec) { out.rec = rnd(16); q.push(db.prepare('UPDATE fams SET rec = ? WHERE id = ?').bind(await sha('rec:' + out.rec), me.fam)); }
    if (!q.length) throw new Oops('bad'); out.rev = await commit(db, me.fam, q); return out;
  }
  if (at('POST', 'leave')) {
    const me = await auth(db, req, 'any');
    if (me.role === 'owner' && (await db.prepare(`SELECT COUNT(*) n FROM members WHERE fam = ? AND role = 'owner'`).bind(me.fam).first()).n < 2) throw new Oops('last', 409);
    await commit(db, me.fam, [db.prepare('DELETE FROM visits WHERE member = ?').bind(me.id), db.prepare('DELETE FROM sug WHERE member = ?').bind(me.id), db.prepare('DELETE FROM members WHERE id = ?').bind(me.id)]); return { ok: 1 };
  }
  if (at('DELETE', 'family')) { const me = await auth(db, req, 'owner'); if (str((await body(req)).confirm, 80) !== me.fname) throw new Oops('confirm'); await wipe(env, db, me.fam); return { ok: 1 }; }
  throw new Oops('gone', 404);
}

export default {
  async fetch(req, env) {
    const h = cors(req, env); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const out = (x, status = 200) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...h } });
    try { const r = await route(req, env, new URL(req.url)); if (r instanceof Response) { const c = new Headers(r.headers); for (const k in h) c.set(k, h[k]); return new Response(r.body, { headers: c }); } return out(r); }
    catch (e) { if (e instanceof Oops) return out({ error: e.message }, e.status); console.error(e.stack || e); return out({ error: 'server' }, 500); }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(nightly(env)); },
};
