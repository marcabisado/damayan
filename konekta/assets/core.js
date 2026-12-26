/* Konekta: the family engine. Works out how people are related, in Tagalog and English, and applies changes.
   No page code here, so it runs in the browser and in the tests. Made by Dunong (https://dunong.org).

   data = { people: { id: {id, name, nick, sex:'f'|'m'|'', born, unsure (year is a guess), ord (place among siblings, 1 = eldest, set by the family), dead, died, town, note, photo, visit} },
            links:  { id: {id, k, a, b, ex} } }
   links: k 'p' a is a parent of b · 's' a and b are spouses (ex:1 = no longer together)
          k 'g' a is ninong/ninang of b · 'f' a and b are family friends */
(function (root) {
  const K = {};
  K.lang = 'tl';
  const t = K.t = (tl, en) => K.lang === 'en' ? en : tl;
  K.MAX_PARENTS = 2;
  K.uid = () => { const a = new Uint8Array(10); crypto.getRandomValues(a); return Array.from(a, x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); };

  /* ---------- changes ---------- */
  const pair = (k, a, b) => (k === 's' || k === 'f') && a > b ? [b, a] : [a, b];
  K.link = (k, a, b, ex) => { const [x, y] = pair(k, a, b); const o = { t: 'link', id: K.uid(), k, a: x, b: y }; if (ex) o.ex = 1; return o; };
  /* '' when the link is fine, otherwise the reason in the chosen language */
  K.linkError = (data, k, a, b) => {
    const P = data.people, L = Object.values(data.links), [x, y] = pair(k, a, b), n = i => K.call(P[i]);
    if (a === b) return t('Pumili ng ibang tao.', 'Choose a different person.');
    if (L.some(l => l.k === k && l.a === x && l.b === y)) return t('Nakalagay na ang koneksyong iyan.', 'That connection is already there.');
    if (k === 'p') {
      if (L.filter(l => l.k === 'p' && l.b === b && P[l.a]).length >= K.MAX_PARENTS) return t(`May dalawang magulang na si ${n(b)}.`, `${n(b)} already has two parents.`);
      const seen = new Set(), q = [a];
      while (q.length) { const c = q.pop(); if (c === b) return t(`Hindi puwede: ninuno na ni ${n(a)} si ${n(b)}.`, `Not possible: ${n(b)} is already an ancestor of ${n(a)}.`); if (!seen.has(c)) { seen.add(c); L.forEach(l => { if (l.k === 'p' && l.b === c) q.push(l.a); }); } }
    }
    return '';
  };
  /* applies ops to data and returns the ops that undo them */
  K.apply = (data, ops) => {
    const undo = [];
    for (const o of ops) {
      if (o.t === 'person') {
        const old = data.people[o.id];
        if (old) { const back = {}; for (const f in o.d) back[f] = old[f] === undefined ? null : old[f]; undo.unshift({ t: 'person', id: o.id, d: back }); }
        else undo.unshift({ t: 'del', id: o.id });
        const p = Object.assign({}, old, o.d, { id: o.id }); for (const f in p) if (p[f] === null || p[f] === '') delete p[f];
        data.people[o.id] = p;
      } else if (o.t === 'link') {
        const same = Object.values(data.links).find(l => l.id === o.id || (l.k === o.k && l.a === o.a && l.b === o.b));
        if (same) { undo.unshift({ t: 'link', id: same.id, k: same.k, a: same.a, b: same.b, ex: same.ex ? 1 : 0 }); data.links[same.id] = Object.assign({}, same, { ex: o.ex ? 1 : 0 }); }
        else { undo.unshift({ t: 'unlink', id: o.id }); data.links[o.id] = { id: o.id, k: o.k, a: o.a, b: o.b, ex: o.ex ? 1 : 0 }; }
      } else if (o.t === 'unlink') {
        const l = data.links[o.id]; if (l) { undo.unshift({ t: 'link', id: l.id, k: l.k, a: l.a, b: l.b, ex: l.ex ? 1 : 0 }); delete data.links[o.id]; }
      } else if (o.t === 'del') {
        const p = data.people[o.id]; if (p) { (data.trash = data.trash || {})[o.id] = p; delete data.people[o.id]; undo.unshift({ t: 'restore', id: o.id }); }
      } else if (o.t === 'restore') {
        const p = (data.trash || {})[o.id]; if (p) { data.people[o.id] = p; delete data.trash[o.id]; undo.unshift({ t: 'del', id: o.id }); }
      }
    }
    return undo;
  };

  /* ---------- names ---------- */
  K.known = p => !!(p && p.name);
  K.name = p => K.known(p) ? p.name : t('Hindi pa alam', 'Not known yet');
  /* the short name: the nickname, or the first name without titles ("Tita Cely Cruz" → Cely, "Ma. Teresa Lim" → Ma. Teresa) */
  const TITLE = /^(tito|tita|lolo|lola|kuya|ate|ninong|ninang|tatay|nanay|aling|mang|dr|dra|atty|engr|ptr|pastor|rev|fr|sis|bro|mr|mrs|ms|gng|bb)\.?$/i;
  const first = n => { const w = n.split(/\s+/); while (w.length > 1 && TITLE.test(w[0])) w.shift(); return /^ma\.?$/i.test(w[0]) && w.length > 2 ? w[0] + ' ' + w[1] : w[0]; };
  K.call = p => K.known(p) ? (p.nick || first(p.name)) : t('Hindi pa alam', 'Not known yet');
  const cap = K.cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'], TLORD = ['', 'pinsang buo', 'pangalawang pinsan', 'pangatlong pinsan', 'pang-apat na pinsan', 'panlimang pinsan'];
  const TIMES = ['', 'once', 'twice', 'three times', 'four times'];
  const uniq = a => [...new Set(a)];

  /* ---------- the engine for one version of the data ---------- */
  K.engine = data => {
    const P = data.people, E = {}, ix = {}, memo = new Map();
    for (const i in P) ix[i] = { par: [], kid: [], sp: [], ex: [], gp: [], gc: [], fr: [] };
    for (const l of Object.values(data.links)) {
      const a = ix[l.a], b = ix[l.b]; if (!a || !b) continue;
      if (l.k === 'p') { a.kid.push(l.b); b.par.push(l.a); }
      else if (l.k === 's') { const f = l.ex ? 'ex' : 'sp'; a[f].push(l.b); b[f].push(l.a); }
      else if (l.k === 'g') { a.gc.push(l.b); b.gp.push(l.a); }
      else if (l.k === 'f') { a.fr.push(l.b); b.fr.push(l.a); }
    }
    /* eldest first. The order the family set wins; anyone without a place is put in by year, or last when there is no year */
    const eldest = list => {
      const w = list.filter(i => P[i].ord).sort((a, b) => P[a].ord - P[b].ord), rest = list.filter(i => !P[i].ord).sort((a, b) => (P[a].born || 9999) - (P[b].born || 9999));
      if (w.length) for (const r of rest) { const n = P[r].born ? w.findIndex(x => P[x].born > P[r].born) : -1; if (n < 0) w.push(r); else w.splice(n, 0, r); }
      return w.length ? w : rest;
    };
    for (const i in ix) ix[i].kid = eldest(uniq(ix[i].kid));
    const sx = (i, m, f, n) => P[i].sex === 'f' ? f : P[i].sex === 'm' ? m : n;
    const N = i => K.call(P[i]);
    E.of = i => ix[i];
    E.sibs = i => eldest(uniq(ix[i].par.flatMap(p => ix[p].kid)).filter(x => x !== i));
    E.line = i => eldest([i, ...E.sibs(i)]);
    /* place among siblings, only when it is certain: the family set the order, or every year is known and sure */
    E.rank = i => {
      const l = E.line(i), n = l.indexOf(i) + 1, year = x => P[x].born && !P[x].unsure; if (l.length < 2 || !(l.every(x => P[x].ord) || l.every(year) && new Set(l.map(x => P[x].born)).size === l.length)) return '';
      const c = l.length, en = n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
      return n === 1 ? t(`Panganay sa ${c} magkakapatid`, `Eldest of ${c} siblings`) : n === c ? t(`Bunso sa ${c} magkakapatid`, `Youngest of ${c} siblings`) : t(`Ika-${n} sa ${c} magkakapatid`, `${en} of ${c} siblings`);
    };
    /* the changes that put `part` (some or all of i's siblings) in a new order; the others keep their places */
    E.reorder = (i, part) => { let k = 0; return E.line(i).map(x => part.includes(x) ? part[k++] : x).map((x, n) => [x, n + 1]).filter(([x, n]) => P[x].ord !== n).map(([x, n]) => ({ t: 'person', id: x, d: { ord: n } })); };
    /* two neighbours whose sure years say the opposite of this order */
    E.clash = l => { const y = l.filter(x => P[x].born && !P[x].unsure); for (let n = 1; n < y.length; n++) if (P[y[n - 1]].born > P[y[n]].born) return [y[n - 1], y[n]]; return null; };
    const anc = i => { if (memo.has(i)) return memo.get(i); const m = new Map([[i, 0]]), q = [i]; while (q.length) { const x = q.shift(); for (const p of ix[x].par) if (!m.has(p)) { m.set(p, m.get(x) + 1); q.push(p); } } memo.set(i, m); return m; };
    const blood = E.blood = (a, b) => { const A = anc(a), B = anc(b); let m = null; for (const [k, d] of A) if (B.has(k) && (!m || d + B.get(k) < m.x + m.y)) m = { k, x: d, y: B.get(k) }; return m; };
    const up = (a, k) => { const r = [a]; while (a !== k) { a = ix[a].par.filter(p => anc(p).has(k)).sort((p, q) => anc(p).get(k) - anc(q).get(k))[0]; r.push(a); } return r; };

    /* what b is to a, for blood relatives: x steps from a up to the shared ancestor, y steps from b */
    const term = ({ x, y }, b) => {
      const s = (m, f, n) => sx(b, m, f, n);
      if (!x) return t(['', 'anak', 'apo', 'apo sa tuhod', 'apo sa talampakan'][y] || 'inapo', [, s('son', 'daughter', 'child'), s('grandson', 'granddaughter', 'grandchild')][y] || (y < 5 ? 'great-'.repeat(y - 2) + s('grandson', 'granddaughter', 'grandchild') : 'descendant'));
      if (!y) { const lo = s('lolo', 'lola', 'lolo o lola'), g = s('grandfather', 'grandmother', 'grandparent'); return t([, s('tatay', 'nanay', 'magulang'), lo, lo + ' sa tuhod', lo + ' sa talampakan'][x] || 'ninuno', [, s('father', 'mother', 'parent'), g][x] || (x < 5 ? 'great-'.repeat(x - 2) + g : 'ancestor')); }
      if (x === 1 && y === 1) return t('kapatid', s('brother', 'sister', 'sibling'));
      if (y === 1) return x === 2 ? t(s('tito', 'tita', 'tito o tita'), s('uncle', 'aunt', 'aunt or uncle')) : t(s('lolo', 'lola', 'lolo o lola'), 'great-'.repeat(x - 2) + s('uncle', 'aunt', 'aunt or uncle'));
      if (x === 1) return y === 2 ? t('pamangkin', s('nephew', 'niece', 'niece or nephew')) : t('apo sa pamangkin', 'great-'.repeat(y - 2) + s('nephew', 'niece', 'niece or nephew'));
      const deg = Math.min(x, y) - 1, gap = Math.abs(x - y), en = (ORD[deg] || deg + 'th') + ' cousin' + (gap ? ' ' + (TIMES[gap] || gap + ' times') + ' removed' : '');
      if (!gap) return t(TLORD[deg] || 'malayong pinsan', en);
      if (x > y) return t(gap === 1 ? s('tito', 'tita', 'tito o tita') : s('lolo', 'lola', 'lolo o lola'), en);
      return t(gap === 1 ? 'pamangkin' : 'apo sa pamangkin', en);
    };
    const bloodWhy = (m, a, b) => {
      if (!m.x || !m.y) return '';
      const u = up(a, m.k), v = up(b, m.k), c = u[u.length - 2], d = v[v.length - 2], both = ix[c].par.filter(p => ix[d].par.includes(p)).filter(p => K.known(P[p]));
      if (m.x === 1 && m.y === 1) return both.length > 1 ? t(`Mga anak sila nina ${N(both[0])} at ${N(both[1])}.`, `They are the children of ${N(both[0])} and ${N(both[1])}.`) : both.length ? t(`Mga anak sila ni ${N(both[0])}.`, `They are both children of ${N(both[0])}.`) : '';
      const of = both.length > 1 ? t(`, mga anak nina ${N(both[0])} at ${N(both[1])}`, `, children of ${N(both[0])} and ${N(both[1])}`) : both.length ? t(`, mga anak ni ${N(both[0])}`, `, children of ${N(both[0])}`) : '';
      return t(`Magkapatid sina ${N(c)} at ${N(d)}${of}.`, `${N(c)} and ${N(d)} are siblings${of}.`);
    };
    E.kumpare = i => uniq([...ix[i].kid.flatMap(c => ix[c].gp), ...ix[i].gc.flatMap(c => ix[c].par)]).filter(x => x !== i && !ix[i].sp.includes(x) && !ix[i].ex.includes(x));
    E.kinakapatid = i => uniq([...ix[i].gp.flatMap(g => ix[g].kid), ...ix[i].par.flatMap(p => ix[p].gc)]).filter(x => x !== i && !ix[x].par.some(p => ix[i].par.includes(p)));

    /* everything b is to a: [{term, why}], the closest first */
    E.rels = (a, b) => {
      const r = [], add = (term, why) => r.push({ term, why: why || '' }); if (a === b || !ix[a] || !ix[b]) return r;
      const m = blood(a, b); if (m) add(term(m, b), bloodWhy(m, a, b));
      if (ix[a].sp.includes(b)) add(t('asawa', sx(b, 'husband', 'wife', 'spouse')));
      else if (ix[a].ex.includes(b)) add(t('dating asawa', sx(b, 'former husband', 'former wife', 'former spouse')));
      else if (!m) {
        let best = null; const take = (rank, term, why) => { if (!best || rank < best.rank) best = { rank, term, why }; };
        for (const s of ix[b].sp) { const k = blood(a, s); if (!k) continue; const { x, y } = k, w = t(`Asawa siya ni ${N(s)}.`, `Married to ${N(s)}.`), en = `${term(k, s)}'s ${sx(b, 'husband', 'wife', 'spouse')}`;
          let v; if (x === 1 && y === 1) v = t(sx(b, 'bayaw', 'hipag', 'bayaw o hipag'), sx(b, 'brother-in-law', 'sister-in-law', 'sibling-in-law'));
          else if (!x && y === 1) v = t('manugang', sx(b, 'son-in-law', 'daughter-in-law', 'child-in-law'));
          else if (y && x > y) v = K.lang === 'en' ? (y === 1 ? term(k, b) : en) : term(k, b);
          else if (!y && x > 1) v = term(k, b);
          else v = t('asawa ng ' + term(k, s), en);
          take(x + y + 1, v, w); }
        for (const s of ix[a].sp) { const k = blood(s, b); if (!k) continue; const { x, y } = k, w = t(`Kamag-anak siya ni ${N(s)}, asawa ni ${N(a)}.`, `Related through ${N(s)}, who is married to ${N(a)}.`);
          let v; if (x === 1 && !y) v = t('biyenan', sx(b, 'father-in-law', 'mother-in-law', 'parent-in-law'));
          else if (x === 1 && y === 1) v = t(sx(b, 'bayaw', 'hipag', 'bayaw o hipag'), sx(b, 'brother-in-law', 'sister-in-law', 'sibling-in-law'));
          else v = t(term(k, b) + ' ng asawa', `${sx(s, 'husband', 'wife', 'spouse')}'s ${term(k, b)}`);
          take(x + y + 1, v, w); }
        if (!best) for (const c of ix[a].kid) for (const s of ix[c].sp) if (ix[s].par.includes(b)) take(3, t('balae', 'balae (their children are married to each other)'), t(`Mag-asawa sina ${N(c)} at ${N(s)}.`, `${N(c)} and ${N(s)} are married.`));
        if (!best) for (const s of ix[a].sp) for (const o of E.sibs(s)) if (ix[o].sp.includes(b)) take(3, t('bilas', "spouse's sibling's " + sx(b, 'husband', 'wife', 'spouse') + ' (bilas)'), t(`Magkapatid ang mga asawa nila, sina ${N(s)} at ${N(o)}.`, `Their spouses, ${N(s)} and ${N(o)}, are siblings.`));
        if (best) add(best.term, best.why);
      }
      if (ix[a].gp.includes(b)) add(t(sx(b, 'ninong', 'ninang', 'ninong o ninang'), sx(b, 'godfather', 'godmother', 'godparent')));
      if (ix[a].gc.includes(b)) add(t('inaanak', sx(b, 'godson', 'goddaughter', 'godchild')));
      if (E.kumpare(a).includes(b)) { const c = ix[a].kid.find(c => ix[c].gp.includes(b)) || ix[a].gc.find(c => ix[c].par.includes(b)); add(t(sx(b, 'kumpare', 'kumare', 'kumpare o kumare'), sx(b, 'kumpare', 'kumare', 'kumpare or kumare')), t(`Dahil sa binyag o kumpil ni ${N(c)}.`, `Through the baptism or confirmation of ${N(c)}.`)); }
      if (E.kinakapatid(a).includes(b)) { const g = ix[a].gp.find(x => ix[x].kid.includes(b)), h = ix[a].par.find(x => ix[x].gc.includes(b));
        add(t('kinakapatid', 'kinakapatid (godsibling)'), g ? t(`${cap(sx(g, 'ninong', 'ninang', 'ninong'))} ni ${N(a)} si ${N(g)}, na magulang ni ${N(b)}.`, `${N(g)}, a parent of ${N(b)}, is ${N(a)}'s ${sx(g, 'godfather', 'godmother', 'godparent')}.`) : t(`${cap(sx(h, 'ninong', 'ninang', 'ninong'))} ni ${N(b)} si ${N(h)}, na magulang ni ${N(a)}.`, `${N(h)}, a parent of ${N(a)}, is ${N(b)}'s ${sx(h, 'godfather', 'godmother', 'godparent')}.`)); }
      if (ix[a].fr.includes(b)) add(t('kaibigan', 'friend'));
      return r;
    };
    E.short = (a, b) => { const r = E.rels(a, b)[0]; return r ? cap(r.term.replace(/ \(.*\)$/, '')) : ''; };
    E.sentence = (a, b, term) => t(`${cap(term)} ni ${N(a)} si ${N(b)}.`, `${N(b)} is ${N(a)}'s ${term}.`);

    /* neighbours: [id, type, what they are to i] */
    E.near = i => { const q = ix[i]; return [
      ...q.par.map(x => [x, 'p', t(sx(x, 'tatay', 'nanay', 'magulang'), sx(x, 'father', 'mother', 'parent'))]),
      ...q.sp.map(x => [x, 's', t('asawa', sx(x, 'husband', 'wife', 'spouse'))]),
      ...q.ex.map(x => [x, 's', t('dating asawa', 'former spouse')]),
      ...q.kid.map(x => [x, 'p', t('anak', sx(x, 'son', 'daughter', 'child'))]),
      ...q.gp.map(x => [x, 'g', t(sx(x, 'ninong', 'ninang', 'ninong o ninang'), sx(x, 'godfather', 'godmother', 'godparent'))]),
      ...q.gc.map(x => [x, 'g', t('inaanak', sx(x, 'godson', 'goddaughter', 'godchild'))]),
      ...q.fr.map(x => [x, 'f', t('kaibigan', 'friend')])]; };
    /* the people between a and b; through blood when there is blood, otherwise the shortest way */
    E.route = (a, b) => {
      const m = blood(a, b); if (m) return [...up(a, m.k), ...up(b, m.k).reverse().slice(1)];
      const from = { [a]: '' }, q = [a]; while (q.length) { const x = q.shift(); if (x === b) break; for (const [y] of E.near(x)) if (!(y in from)) { from[y] = x; q.push(y); } }
      if (!(b in from)) return null; const r = []; for (let x = b; x; x = from[x]) r.unshift(x); return r;
    };
    return E;
  };
  root.Kin = K; if (typeof module !== 'undefined') module.exports = K;
})(typeof self !== 'undefined' ? self : globalThis);
