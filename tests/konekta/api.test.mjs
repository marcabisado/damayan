/* Start the server first: npx wrangler dev --local --port 8787 (inside worker/). Then: node tests/api.test.mjs */
import assert from 'assert';
const B = process.env.API || 'http://127.0.0.1:8787';
const call = async (path, key, b, method) => { const r = await fetch(B + path, { method: method || (b ? 'POST' : 'GET'), headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' }, body: b && (b instanceof Uint8Array ? b : JSON.stringify(b)) }); const j = await r.json(); return { s: r.status, ...j }; };
const id = () => Math.random().toString(36).slice(2, 12).padEnd(10, 'a');
assert.equal((await call('/api/families', 0, { family: 'A', name: 'B', code: 'no' })).error, 'code');
const f = await call('/api/families', 0, { family: 'Pamilya Reyes', name: 'Ana Reyes', sex: 'f', code: 'test-code' }); assert.ok(f.key);
const own = f.fam + '.' + f.key; let t = await call('/api/tree', own); assert.equal(t.people.length, 1); assert.equal(t.people[0][1].name, 'Ana Reyes'); assert.equal(t.me.role, 'owner');
assert.equal((await call('/api/tree?rev=' + t.rev, own)).same, 1);
const ana = t.people[0][0], x = id(), y = id(), z = id();
let r = await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { name: 'Ben <script>', sex: 'm', born: 1950, junk: 'q' } }, { t: 'link', id: id(), k: 'p', a: x, b: ana }] }); assert.ok(r.rev);
assert.equal((await call('/api/ops', own, { ops: [{ t: 'link', id: id(), k: 'p', a: ana, b: x }] })).error, 'loop');
r = await call('/api/ops', own, { ops: [{ t: 'person', id: y, d: { name: 'C' } }, { t: 'person', id: z, d: { name: 'D' } }, { t: 'link', id: id(), k: 'p', a: y, b: ana }, { t: 'link', id: id(), k: 'p', a: z, b: ana }] }); assert.equal(r.error, 'parents');
t = await call('/api/tree', own); assert.equal(t.people.length, 2, 'a refused change must leave nothing behind'); assert.equal(t.people.find(p => p[0] === x)[1].junk, undefined);
await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { born: null, town: 'Guagua' } }] }); t = await call('/api/tree', own); const ben = t.people.find(p => p[0] === x)[1]; assert.ok(!('born' in ben) && ben.town === 'Guagua' && ben.sex === 'm');
r = await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { ord: 2, unsure: 1 } }] }); t = await call('/api/tree', own); { const p = t.people.find(p => p[0] === x)[1]; assert.ok(p.ord === 2 && p.unsure === 1); } await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { ord: null, unsure: null } }] });
/* joining waits for approval */
assert.equal((await call('/api/join', 0, { fam: f.fam, invite: 'wrong', name: 'V' })).error, 'invite');
const j = await call('/api/join', 0, { fam: f.fam, invite: t.fam.invite, name: 'Vic' }), vic = f.fam + '.' + j.key; assert.equal(j.status, 'pending');
let v = await call('/api/tree', vic); assert.ok(v.pending && !v.people && !v.fam); assert.equal((await call('/api/ops', vic, { ops: [{ t: 'del', id: x }] })).error, 'pending');
t = await call('/api/tree', own); const vm = t.members.find(m => m.name === 'Vic'); await call('/api/member/' + vm.id, own, { ok: 1 });
v = await call('/api/tree', vic); assert.equal(v.people.length, 2); assert.equal(v.members, undefined); assert.equal(v.fam.invite, undefined);
/* a viewer's change is only a suggestion */
r = await call('/api/ops', vic, { ops: [{ t: 'person', id: x, d: { nick: 'Benny' } }] }); assert.equal(r.suggested, 1); t = await call('/api/tree', own); assert.ok(!t.people.find(p => p[0] === x)[1].nick); assert.equal(t.sug.length, 1);
for (const [p, b, m] of [['/api/suggest/' + t.sug[0].id, { ok: 1 }], ['/api/member/' + vm.id, { role: 'owner' }], ['/api/family', { name: 'H' }], ['/api/family', { confirm: 'Pamilya Reyes' }, 'DELETE']]) assert.equal((await call(p, vic, b, m)).error, 'role');
await call('/api/suggest/' + t.sug[0].id, own, { ok: 1 }); t = await call('/api/tree', own); assert.equal(t.people.find(p => p[0] === x)[1].nick, 'Benny'); assert.equal(t.sug.length, 0);
/* photos */
const jpg = new Uint8Array(2000); jpg.set([0xFF, 0xD8, 0xFF]); const ph = await call('/api/photo', vic, jpg); assert.ok(ph.key); assert.equal((await fetch(B + '/img/' + ph.key)).status, 200); assert.equal((await call('/api/photo', vic, new Uint8Array(50))).error, 'photo');
assert.equal((await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { photo: 'otherfam12/' + 'a'.repeat(28) } }] })).error, 'photo'); assert.ok((await call('/api/ops', own, { ops: [{ t: 'person', id: x, d: { photo: ph.key } }] })).rev);
/* another family cannot reach this one */
const g = await call('/api/families', 0, { family: 'Iba', name: 'Z', code: 'test-code' }); assert.equal((await call('/api/tree', f.fam + '.' + g.key)).error, 'key');
assert.equal((await call('/api/ops', g.fam + '.' + g.key, { ops: [{ t: 'link', id: id(), k: 'f', a: x, b: ana }] })).error, 'gone');
/* visits, trash */
await call('/api/visit', vic, { person: x, on: 1 }); t = await call('/api/tree', own); assert.deepEqual(t.visits, [[x, vm.id, 'Vic']]);
await call('/api/ops', own, { ops: [{ t: 'del', id: x }] }); t = await call('/api/tree', own); assert.equal(t.people.length, 1); assert.equal(t.trash.length, 1); await call('/api/ops', own, { ops: [{ t: 'restore', id: x }] }); assert.equal((await call('/api/tree', own)).people.length, 2);
/* last organizer, recovery, new invite, removal */
const om = t.members.find(m => m.role === 'owner'); assert.equal((await call('/api/member/' + om.id, own, { role: 'viewer' })).error, 'last'); assert.equal((await call('/api/leave', own, {})).error, 'last');
const rc = await call('/api/recover', 0, { rec: f.rec.toUpperCase().replace(/(.{4})/g, '$1-') }); assert.ok(rc.key); assert.equal((await call('/api/recover', 0, { rec: f.rec })).error, 'rec'); assert.equal((await call('/api/tree', rc.fam + '.' + rc.key)).me.role, 'owner');
await call('/api/family', own, { invite: 1, auto: 1 }); assert.equal((await call('/api/join', 0, { fam: f.fam, invite: t.fam.invite, name: 'Q' })).error, 'invite');
await call('/api/member/' + vm.id, own, { remove: 1 }); assert.equal((await call('/api/tree', vic)).error, 'key');
/* backup and delete */
assert.equal((await call('/api/backup/run', 'nope', {})).error, 'key'); assert.ok((await call('/api/backup/run', 'test-backup', {})).n.people >= 2);
assert.equal((await fetch(B + '/cdn-cgi/handler/scheduled')).status, 200);
assert.equal((await call('/api/family', own, { confirm: 'x' }, 'DELETE')).error, 'confirm'); assert.equal((await call('/api/family', own, { confirm: 'Pamilya Reyes' }, 'DELETE')).ok, 1); assert.equal((await call('/api/tree', own)).error, 'key'); assert.equal((await fetch(B + '/img/' + ph.key)).status, 404);
console.log('server: all checks passed');
