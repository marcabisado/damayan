/* node tests/konekta/core.test.js */
const K = require('../../konekta/assets/core.js'), assert = require('assert');
const people = {}, links = {}; const P = (id, sex, nick) => people[id] = { id, name: nick + ' Reyes', nick, sex };
const L = (k, a, b, ex) => { const o = K.link(k, a, b, ex); links[o.id] = o; };
'gpa m Pa|gma f Ma|kk m Kiko|lil f Lila|dad m Dan|mom f Mimi|unc m Ute|auw f Aida|me f Mia|bro m Ben|cz m Caloy|czk f Cely|gun m Gus|gsc m Seb|gsk f Sol|hub m Hugo|hfa m Hector|hsi f Hilda|hsh m Hal|ng m Nonoy|ngk f Nina|ex m Exo|kd m Kid|kds f Kikay|kdp m Karlo|un  Unk'.split('|').forEach(r => { const [i, s, n] = r.split(' '); P(i, s, n); });
[['gpa','kk'],['gma','kk'],['gpa','gun'],['gma','gun'],['kk','dad'],['lil','dad'],['kk','unc'],['lil','unc'],['dad','me'],['mom','me'],['dad','bro'],['mom','bro'],['unc','cz'],['auw','cz'],['cz','czk'],['gun','gsc'],['gsc','gsk'],['hfa','hub'],['hfa','hsi'],['ng','ngk'],['me','kd'],['hub','kd'],['kdp','kds']].forEach(r => L('p', ...r));
[['gpa','gma'],['kk','lil'],['dad','mom'],['unc','auw'],['me','hub'],['hsi','hsh'],['kd','kds']].forEach(r => L('s', ...r)); L('s', 'me', 'ex', 1);
L('g', 'ng', 'me'); L('g', 'dad', 'cz'); L('f', 'mom', 'ngk');
const data = { people, links }, one = (a, b) => K.engine(data).rels(a, b).map(r => r.term).join(' + ');
const T = [
 ['me','dad','tatay','father'],['me','kk','lolo','grandfather'],['me','gma','lola sa tuhod','great-grandmother'],['dad','me','anak','daughter'],['kk','me','apo','granddaughter'],['gpa','kd','apo sa talampakan','great-great-grandson'],
 ['me','bro','kapatid','brother'],['me','unc','tito','uncle'],['unc','me','pamangkin','niece'],['me','gun','lolo','great-uncle'],['gun','me','apo sa pamangkin','great-niece'],
 ['me','cz','pinsang buo + kinakapatid','first cousin + kinakapatid (godsibling)'],['me','gsk','pangalawang pinsan','second cousin'],['me','gsc','tito','first cousin once removed'],['gsc','me','pamangkin','first cousin once removed'],['me','czk','pamangkin','first cousin once removed'],
 ['me','auw','tita','aunt'],['auw','me','pamangkin ng asawa',"husband's niece"],['me','hub','asawa','husband'],['me','hfa','biyenan','father-in-law'],['hfa','me','manugang','daughter-in-law'],['me','hsi','hipag','sister-in-law'],['bro','hub','bayaw','brother-in-law'],
 ['me','hsh','bilas',"spouse's sibling's husband (bilas)"],['me','kdp','balae','balae (their children are married to each other)'],['me','ex','dating asawa','former husband'],['me','ng','ninong','godfather'],['ng','me','inaanak','goddaughter'],['dad','ng','kumpare','kumpare'],['me','ngk','kinakapatid','kinakapatid (godsibling)'],
 ['mom','ngk','kaibigan','friend'],['dad','cz','pamangkin + inaanak','nephew + godson'],['un','me','','']];
let bad = 0;
for (const [a, b, tl, en] of T) { K.lang = 'tl'; const x = one(a, b); K.lang = 'en'; const y = one(a, b); if (x !== tl || y !== en) { bad++; console.log('FAIL', a, b, '|', x, '|', y); } }
K.lang = 'en';
assert.equal(K.linkError(data, 'p', 'me', 'gpa') !== '', true); assert.equal(K.linkError(data, 'p', 'ng', 'me'), 'Mia already has two parents.'); assert.equal(K.linkError(data, 'g', 'unc', 'me'), '');
/* undo restores the data exactly */
const copy = JSON.parse(JSON.stringify({ people, links })), work = JSON.parse(JSON.stringify(copy));
const back = K.apply(work, [{ t: 'person', id: 'newone', d: { name: 'X' } }, K.link('p', 'me', 'newone'), { t: 'person', id: 'me', d: { town: 'Guagua', nick: null } }, { t: 'del', id: 'bro' }]);
K.apply(work, back); assert.deepEqual(work.links, copy.links); assert.deepEqual(work.people.me, copy.people.me); assert.ok(work.people.bro && !work.people.newone);
const E = K.engine(data); assert.deepEqual(E.route('me', 'gsk'), ['me', 'dad', 'kk', E.route('me','gsk')[3], 'gun', 'gsc', 'gsk']); assert.equal(E.route('un', 'me'), null);
/* order of siblings */
{ const D = { people: {}, links: {} }; const add = (id, born, ord, unsure) => { D.people[id] = { id, name: id, sex: 'f', ...(born && { born }), ...(ord && { ord }), ...(unsure && { unsure }) }; if (id !== 'pa') { const l = K.link('p', 'pa', id); D.links[l.id] = l; } };
  add('pa'); add('a', 1950); add('b'); add('c', 1945); let e = K.engine(D); assert.deepEqual(e.of('pa').kid, ['c', 'a', 'b']); assert.equal(e.rank('c'), '');
  K.apply(D, e.reorder('a', ['b', 'c', 'a'])); e = K.engine(D); assert.deepEqual(e.line('a'), ['b', 'c', 'a']); assert.equal(e.rank('b'), 'Eldest of 3 siblings'); assert.equal(e.rank('c'), '2nd of 3 siblings');
  add('d', 1947); e = K.engine(D); assert.deepEqual(e.line('a'), ['b', 'c', 'd', 'a']); assert.equal(e.rank('a'), ''); assert.deepEqual(e.sibs('c'), ['b', 'd', 'a']);
  assert.deepEqual(e.clash(['a', 'b', 'c']), ['a', 'c']); D.people.a.unsure = 1; assert.equal(K.engine(D).clash(['a', 'b', 'c']), null);
  K.apply(D, e.reorder('a', ['a', 'c'])); assert.deepEqual(K.engine(D).line('b'), ['b', 'a', 'd', 'c']); }
console.log(bad ? bad + ' FAILED' : T.length + ' relationships right in both languages; links, undo and routes right'); process.exit(bad ? 1 : 0);
