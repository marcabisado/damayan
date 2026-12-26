/* Konekta app. Made by Dunong (https://dunong.org). */
(() => {
const K = window.Kin, C = window.KONEKTA, t = K.t, cap = K.cap;
const $ = (q, r) => (r || document).querySelector(q), $$ = (q, r) => [...(r || document).querySelectorAll(q)];
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { const v = localStorage.getItem('konekta.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { v === undefined ? localStorage.removeItem('konekta.' + k) : localStorage.setItem('konekta.' + k, JSON.stringify(v)); } catch (e) {} } };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const q0 = /[?&]lang=(en|tl)\b/.exec(location.search); /* the language choice is shared with the rest of Damayan */
const langKey = v => { try { if (v) localStorage.setItem('damayan.lang', v); return localStorage.getItem('damayan.lang'); } catch (e) { return null; } };
K.lang = langKey() || (q0 ? q0[1] : 'tl'); if (q0) langKey(K.lang);

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = { tree: svg('<rect x="9" y="3" width="6" height="5" rx="1.500"/><rect x="3" y="16" width="6" height="5" rx="1.500"/><rect x="15" y="16" width="6" height="5" rx="1.500"/><path d="M12 8v4M6 16v-4h12v4"/>'), link: svg('<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><circle cx="12" cy="6" r="3"/><path d="M10.500 8.700 7.500 14.300M13.500 8.700l3 5.600"/>'), home: svg('<path d="M4 11 12 4l8 7M6 10v10h12V10"/><path d="m9.500 15 2 2 3.500-4"/>'), gear: svg('<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.800 3 5.500"/>'), find: svg('<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'), fit: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), x: svg('<path d="m6 6 12 12M18 6 6 18"/>'), edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), cam: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>'), me: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>') };

const S = { fams: store.get('fams', []), fam: null, d: null, E: null, sel: '', root: '', view: store.get('view', 'tree'), tab: 'home', on: { p: 1, s: 1, g: 1, f: 1 }, a: '', b: '', busy: 0, old: {}, pan: null };
const demo = () => S.fam && S.fam.id === 'demo', boss = () => S.d && S.d.me.role !== 'viewer', owner = () => S.d && S.d.me.role === 'owner';
const P = i => S.d.people[i], N = i => K.call(P(i)), me = () => S.d.me.person && P(S.d.me.person) ? S.d.me.person : '';

/* ---------- server ---------- */
const ERR = () => ({ limit: t('Marami na ang subok ngayong araw. Subukan ulit bukas.', 'Too many tries today. Please try again tomorrow.'), code: t('Hindi tama ang code.', "That code isn't right."), name: t('Ilagay ang pangalan.', 'Enter a name.'), invite: t('Hindi na gumagana ang link na ito. Humingi ng bago sa kamag-anak mo.', 'This link no longer works. Ask your relative for a new one.'), rec: t('Hindi tama ang recovery code, o nagamit na ito.', "That recovery code isn't right, or it was already used."), full: t('Puno na. Mag-message sa Dunong.', 'This is full. Please message Dunong.'), gone: t('Wala na ito. Baka binago ng iba.', 'This is no longer there. Someone may have changed it.'), role: t('Hindi ito kasama sa access mo.', "Your access doesn't include this."), parents: t('May dalawang magulang na siya.', 'This person already has two parents.'), loop: t('Hindi puwede: magiging ninuno siya ng sarili niya.', 'Not possible: this person would become their own ancestor.'), photo: t('Hindi mabasa ang litrato. Subukan ang ibang file.', "This photo can't be read. Try another file."), last: t('Ikaw lang ang organizer. Gawing organizer muna ang iba.', 'You are the only organizer. Make someone else an organizer first.'), confirm: t('Hindi tugma ang pangalan ng pamilya.', "The family name doesn't match."), key: t('Wala ka nang access sa pamilyang ito.', 'You no longer have access to this family.'), net: t('Walang koneksyon. Tingnan ang internet at subukan ulit.', 'No connection. Check your internet and try again.') });
const says = e => ERR()[e.code] || t('May problema sa server. Subukan ulit mamaya.', 'Something went wrong on the server. Please try again later.');
async function call(path, b, o = {}) {
  const h = {}; const f = o.fam || S.fam; if (f && !o.open) h.Authorization = `Bearer ${f.id}.${f.key}`; if (b && !(b instanceof Blob)) { h['Content-Type'] = 'application/json'; b = JSON.stringify(b); }
  let r, j; try { r = await fetch(C.api + path, { method: o.method || (b ? 'POST' : 'GET'), headers: h, body: b }); j = await r.json(); } catch (e) { throw Object.assign(new Error('net'), { code: 'net' }); }
  if (!r.ok) throw Object.assign(new Error(j.error), { code: j.error }); return j;
}
const saveFams = () => store.set('fams', S.fams);
function take(raw) {
  const d = { ...raw, people: {}, links: {}, trash: {} }; raw.people.forEach(([i, p]) => d.people[i] = { ...p, id: i }); raw.trash.forEach(([i, p]) => d.trash[i] = { ...p, id: i }); raw.links.forEach(([id, k, a, b, ex]) => d.links[id] = { id, k, a, b, ex });
  S.d = d; fresh();
}
function fresh() {
  S.E = K.engine(S.d); const any = () => me() || Object.keys(S.d.people)[0] || '';
  if (!P(S.sel)) S.sel = any(); if (!P(S.root)) S.root = ''; if (!P(S.a)) S.a = me() || any(); if (!P(S.b)) S.b = '';
}
async function pull(quiet) {
  if (demo() || !S.fam || S.busy) return; const f = S.fam;
  try {
    const r = await call('/api/tree' + (S.d && S.d.rev ? '?rev=' + S.d.rev : '')); if (S.fam !== f || S.busy) return;
    if (r.same) return; if (r.pending) { S.d = null; S.wait = r; return render(); }
    S.wait = null; store.set('t.' + f.id, r); if (f.name !== r.fam.name) { f.name = r.fam.name; saveFams(); } take(r); if ($('dialog[open]') || S.lift) S.late = 1; else render();
  } catch (e) {
    if (e.code === 'key') { store.set('t.' + f.id); S.fams = S.fams.filter(x => x !== f); saveFams(); S.fam = S.d = S.wait = null; if (S.fams[0]) open(S.fams[0]); else render(); toast(says(e)); }
    else if (!quiet || !S.d) { toast(says(e)); if (!S.d) { S.wait = { off: 1 }; render(); } }
  }
}
function open(f) { S.fam = f; S.d = S.wait = null; S.sel = S.root = S.a = S.b = ''; S.old = {}; S.pan = null; if (f.id !== 'demo') { S.fams = [f, ...S.fams.filter(x => x.id !== f.id)]; saveFams(); const c = store.get('t.' + f.id); if (c) take(c); } render(); pull(); }

/* every change goes through here: shown at once, sent after, and taken back if the server refuses */
let line = Promise.resolve();
function act(ops, msg, o = {}) {
  if (!ops.length) return Promise.resolve(true);
  if (!boss()) return call('/api/ops', { ops }).then(() => { toast(t('Naipadala. Lalabas ito kapag naaprubahan ng editor.', 'Sent. It will appear once an editor approves it.')); pull(1); return true; }, e => { toast(says(e)); return false; });
  const undo = K.apply(S.d, ops), old = S.d; fresh(); render(); S.busy++;
  const done = () => { if (msg) toast(msg, o.noUndo ? null : [t('Ibalik', 'Undo'), () => act(undo, t('Naibalik.', 'Undone.'), { noUndo: 1 })]); };
  if (demo()) { S.busy--; done(); return Promise.resolve(true); }
  const run = line.then(() => call('/api/ops', { ops })).then(r => { S.busy--; if (S.d === old) { if (r.rev === S.d.rev + 1) S.d.rev = r.rev; else S.d.rev = 0; } done(); if (!S.busy) pull(1); return true; }, e => { S.busy--; if (S.d === old) { K.apply(S.d, undo); fresh(); render(); S.d.rev = 0; } toast(says(e)); pull(1); return false; });
  line = run.then(() => 0); return run;
}
/* settings, members, visits: send, then load the result */
async function send(path, b, msg, o) { try { const r = await call(path, b, o); if (msg) toast(msg); await pull(1); return r; } catch (e) { toast(says(e)); await pull(1); return null; } }

/* ---------- small parts ---------- */
let tt = 0; function toast(m, act) { let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; e.setAttribute('role', 'status'); } const top = $$('dialog[open]').pop() || document.body; top.append(e); e.textContent = m; if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { e.remove(); act[1](); }; e.append(b); } clearTimeout(tt); tt = setTimeout(() => e.remove(), act ? 7000 : 4000); }
const COL = ['#f6c6d3', '#f7dd9a', '#b9e3dc', '#f7c7a6', '#d8e2a0', '#cfd3f2', '#e8c8ea', '#bfe0f2'], tone = p => { const s = (p.name || '?').split(/\s+/).pop().toLowerCase(); let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COL[h % 8]; };
const ini = p => K.known(p) ? p.name.split(/\s+/).filter(Boolean).map(w => [...w][0]).filter((c, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase() : '?';
const src = p => !p.photo ? '' : p.photo.startsWith('data:image/') ? p.photo : C.api + '/img/' + p.photo;
const av = (p, z) => `<span class="av${p.dead ? ' rip' : ''}" style="background:${tone(p)}${z ? ';--z:' + z + 'px' : ''}">${p.photo ? `<img src="${esc(src(p))}" alt="" loading="lazy">` : esc(ini(p))}</span>`;
const pc = i => `<button class="pc" data-go="${i}">${av(P(i))}<span>${esc(N(i))}</span></button>`;
const rel = i => i === me() ? t('Ikaw', 'You') : me() ? S.E.short(me(), i) : '';
const year = p => p.born ? (p.unsure ? t('mga ', 'about ') : '') + p.born : '';
const clip = (s, n) => [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s;
const LINES = () => ({ p: t('Kadugo', 'Blood'), s: t('Mag-asawa', 'Marriage'), g: t('Ninong at ninang', 'Godparents'), f: t('Kaibigan', 'Friends') }), DASH = { p: '', s: '', g: '0.1 9', f: '8 7' };
const copy = async (x, m) => { try { await navigator.clipboard.writeText(x); toast(m || t('Nakopya.', 'Copied.')); } catch (e) { dialog(t('Kopyahin ito', 'Copy this'), `<textarea readonly rows="4">${esc(x)}</textarea>`, '', d => $('textarea', d).select()); } };
const share = (text, url) => navigator.share ? navigator.share({ text, url }).catch(() => {}) : copy(text + '\n' + url, t('Nakopya. I-paste sa Messenger.', 'Copied. Paste it in Messenger.'));
const when = ms => new Date(ms).toLocaleDateString(K.lang === 'en' ? 'en-PH' : 'fil-PH', { month: 'short', day: 'numeric', year: 'numeric' });

/* a dialog; resolves with what close(value) was given */
function dialog(title, body, foot, setup) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.setAttribute('aria-label', title);
    d.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button data-x aria-label="${t('Isara', 'Close')}">${IC.x}</button></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ''}`;
    let v; const close = x => { v = x; d.close(); }; d.addEventListener('close', () => { const te = $('#toast', d); if (te) document.body.append(te); d.remove(); if (S.late && !$('dialog[open]')) { S.late = 0; render(); } res(v); });
    document.body.append(d); $('[data-x]', d).onclick = () => close(); if (setup) setup(d, close); d.showModal();
  });
}
const ask = (title, text, yes, bad) => dialog(title, `<p>${text}</p>`, `<button class="btn" data-n>${t('Huwag muna', 'Not now')}</button><button class="btn ${bad ? 'bad' : 'pri'}" data-y>${yes}</button>`, (d, c) => { $('[data-n]', d).onclick = () => c(false); $('[data-y]', d).onclick = () => c(true); });

const fold = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function pick(title, o = {}) {
  const all = Object.values(S.d.people).filter(p => K.known(p) && !(o.not || []).includes(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  return dialog(title, `<input type="search" id="pq" placeholder="${t('Hanapin ang pangalan', 'Search a name')}" aria-label="${t('Hanapin ang pangalan', 'Search a name')}" autocomplete="off"><div class="found"></div>`, '', (d, close) => {
    const inp = $('input', d), out = $('.found', d), draw = () => { const w = fold(inp.value).split(/\s+/).filter(Boolean), l = all.filter(p => { const s = fold(p.name + ' ' + (p.nick || '')); return w.every(x => s.includes(x)); }); const par = p => S.E.of(p.id).par.filter(x => K.known(P(x))).map(N).join(t(' at ', ' and ')); out.innerHTML = l.slice(0, 80).map(p => `<button data-i="${p.id}">${av(p)}<span><b>${esc(p.name)}${p.nick ? ` (${esc(p.nick)})` : ''}</b><small>${esc(rel(p.id) || (par(p) ? t('Anak ng: ', 'Child of ') + par(p) : ''))}</small></span></button>`).join('') || `<p class="soft">${t('Walang nahanap.', 'No one found.')}</p>`; };
    inp.oninput = draw; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('button', out); if (b) close(b.dataset.i); } }; out.onclick = e => { const b = e.target.closest('button'); if (b) close(b.dataset.i); }; draw();
  });
}

/* ---------- photo ---------- */
async function cropPhoto(file) {
  let im; try { im = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { toast(ERR().photo); return null; }
  return dialog(t('Ayusin ang litrato', 'Adjust the photo'), `<canvas class="crop" width="512" height="512"></canvas><label class="f">${t('Lapit', 'Zoom')}<input type="range" id="cz" min="1" max="8" step="0.01" value="1" style="accent-color:var(--fill);min-height:44px"></label><p class="soft sm">${t('I-drag ang litrato hanggang nasa gitna ang mukha. Puwede ring galing sa group photo: lumapit lang sa mukha niya.', 'Drag until the face is in the middle. A group photo works too: just zoom in on the face.')}</p>`, `<button class="btn pri" data-y>${t('Gamitin', 'Use photo')}</button>`, (d, close) => {
    const cv = $('canvas', d), x = cv.getContext('2d'), z = $('#cz', d), min = Math.min(im.width, im.height); let k = 1, cx = im.width / 2, cy = im.height / 2; const pts = new Map(); let gap = 0;
    const draw = () => { const w = min / k; cx = Math.max(w / 2, Math.min(im.width - w / 2, cx)); cy = Math.max(w / 2, Math.min(im.height - w / 2, cy)); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); x.imageSmoothingQuality = 'high'; x.drawImage(im, cx - w / 2, cy - w / 2, w, w, 0, 0, 512, 512); z.value = k; };
    z.oninput = () => { k = +z.value; draw(); }; cv.onwheel = e => { e.preventDefault(); k = Math.max(1, Math.min(8, k * Math.exp(-e.deltaY / 500))); draw(); };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; }; cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); gap = 0; };
    cv.onpointermove = e => { const o = pts.get(e.pointerId); if (!o) return; const u = min / k / cv.clientWidth; if (pts.size === 1) { cx -= (e.clientX - o[0]) * u; cy -= (e.clientY - o[1]) * u; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) k = Math.max(1, Math.min(8, k * g / gap)); gap = g; } draw(); };
    $('[data-y]', d).onclick = () => cv.toBlob(b => close(b), 'image/jpeg', 0.86); draw();
  });
}
const chooseFile = () => new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => r(i.files[0]); i.addEventListener('cancel', () => r(null)); i.click(); });
async function upload(blob) { if (demo()) return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); return (await call('/api/photo', blob)).key; }
async function setPhoto(i) { const f = await chooseFile(); if (!f) return; const b = await cropPhoto(f); if (!b) return; try { const photo = await upload(b); await act([{ t: 'person', id: i, d: { photo } }], t('Nailagay ang litrato.', 'Photo added.')); } catch (e) { toast(says(e)); } }

/* ---------- add and edit ---------- */
const fields = (p, o = {}) => `
<label class="f">${t('Buong pangalan', 'Full name')}<input type="text" id="fn" maxlength="80" value="${esc(p.name)}" autocomplete="off" required></label>
<label class="f">${t('Palayaw', 'Nickname')}<input type="text" id="fk" maxlength="40" value="${esc(p.nick)}" autocomplete="off"></label>
<fieldset><legend>${t('Kasarian', 'Sex')}</legend><div class="rad"><label><input type="radio" name="fs" value="f" ${p.sex === 'f' ? 'checked' : ''}>${t('Babae', 'Female')}</label><label><input type="radio" name="fs" value="m" ${p.sex === 'm' ? 'checked' : ''}>${t('Lalaki', 'Male')}</label></div></fieldset>
${o.photo === false ? '' : `<div class="row"><span id="fav">${av({ ...p, name: p.name || '?' }, 60)}</span><button type="button" class="btn" id="fp">${IC.cam}${t('Pumili ng litrato', 'Choose a photo')}</button>${p.photo ? `<button type="button" class="txt" id="fpx">${t('Alisin ang litrato', 'Remove photo')}</button>` : ''}</div>`}
<details ${o.open ? 'open' : ''}><summary>${t('Iba pang detalye', 'More details')}</summary><div>
<label class="ck"><input type="checkbox" id="fd" ${p.dead ? 'checked' : ''}>${t('Yumao na', 'Passed away')}</label>
<div class="two" style="margin:0"><label class="f">${t('Taon ng kapanganakan', 'Year of birth')}<input type="number" id="fb" min="1700" max="2100" inputmode="numeric" value="${esc(p.born)}"></label><label class="f" id="fyw" ${p.dead ? '' : 'hidden'}>${t('Taon ng pagpanaw', 'Year of passing')}<input type="number" id="fy" min="1700" max="2100" inputmode="numeric" value="${esc(p.died)}"></label></div><label class="ck"><input type="checkbox" id="fu" ${p.unsure ? 'checked' : ''}>${t('Hindi sigurado ang taon ng kapanganakan', 'The year of birth is a guess')}</label>
<label class="f">${t('Bayan kung saan nakatira', 'Town where they live')}<input type="text" id="ft" maxlength="80" value="${esc(p.town)}" autocomplete="off"><small>${t('Bayan lang. Huwag ilagay ang buong address.', 'Town only. Leave out the full address.')}</small></label>
<label class="ck"><input type="checkbox" id="fv" ${p.visit ? 'checked' : ''}>${t('Binibisita tuwing Pasko', 'Visited at Christmas')}</label>
<label class="f">${t('Kuwento o alaala', 'Story or memory')}<textarea id="fo" maxlength="2000">${esc(p.note)}</textarea></label></div></details>`;
function readFields(d, p) {
  const v = q => { const e = $(q, d); return e ? e.value.trim() : ''; }, dead = $('#fd', d).checked, n = { name: v('#fn'), nick: v('#fk'), sex: ($('[name=fs]:checked', d) || {}).value || '', born: +v('#fb') || '', unsure: v('#fb') && $('#fu', d).checked ? 1 : '', dead: dead ? 1 : '', died: dead ? +v('#fy') || '' : '', town: v('#ft'), visit: $('#fv', d).checked ? 1 : '', note: v('#fo') }, o = {};
  for (const f in n) if ((p[f] || '') !== n[f]) o[f] = n[f] === '' ? null : n[f]; return o;
}
function wireFields(d, st) {
  $('#fd', d).onchange = e => $('#fyw', d).hidden = !e.target.checked;
  if ($('#fp', d)) $('#fp', d).onclick = async () => { const f = await chooseFile(); const b = f && await cropPhoto(f); if (b) { st.blob = b; st.drop = 0; $('#fav', d).innerHTML = `<span class="av" style="--z:60px"><img alt="" src="${URL.createObjectURL(b)}"></span>`; } };
  if ($('#fpx', d)) $('#fpx', d).onclick = () => { st.blob = null; st.drop = 1; $('#fav', d).innerHTML = av({ name: $('#fn', d).value || '?' }, 60); };
}
const badYear = d => ['#fb', '#fy'].some(q => { const v = $(q, d).value; return v && !(+v >= 1700 && +v <= 2100); });
const wait = () => boss() ? '' : `<p class="why">${t('Titingnan muna ng editor ang idadagdag mo bago ito lumabas.', 'An editor will check what you add before it appears.')}</p>`;

async function editPerson(i) {
  const p = P(i), st = {}, E = S.E, cons = Object.values(S.d.links).filter(l => (l.a === i || l.b === i) && P(l.a) && P(l.b));
  const what = l => { const o = l.a === i ? l.b : l.a; return E.near(i).find(n => n[0] === o && n[1] === l.k)?.[2] || ''; };
  const r = await dialog(K.known(p) ? p.name : t('Kumpletuhin ang tao', 'Fill in this person'), wait() + fields(p, { open: true }) + (cons.length ? `<details><summary>${t('Ayusin ang mga koneksyon', 'Fix connections')}</summary><ul class="list" style="margin:0">${cons.map(l => { const o = l.a === i ? l.b : l.a; return `<li data-l="${l.id}">${av(P(o), 36)}<span class="g"><b>${esc(K.name(P(o)))}</b><span class="soft sm">${esc(what(l))}</span></span>${l.k === 's' ? `<label class="ck sm"><input type="checkbox" data-ex ${l.ex ? 'checked' : ''}>${t('Hiwalay na', 'Separated')}</label>` : ''}<label class="ck sm"><input type="checkbox" data-rm>${t('Alisin', 'Remove')}</label></li>`; }).join('')}</ul></details>` : '') + '<p class="err" role="alert"></p>',
    `<button class="btn bad" data-d style="margin-right:auto">${t('Burahin ang tao', 'Delete person')}</button><button class="btn pri" data-y>${t('I-save', 'Save')}</button>`, (d, close) => {
      wireFields(d, st); $('[data-d]', d).onclick = () => close('del');
      $('[data-y]', d).onclick = async e => { const o = readFields(d, p), err = $('.err', d); if (o.name === null || (!p.name && !o.name)) return err.textContent = ERR().name; if (badYear(d)) return err.textContent = t('Tingnan ang taon.', 'Check the year.'); e.target.disabled = true;
        try { if (st.blob) o.photo = await upload(st.blob); else if (st.drop) o.photo = null; } catch (x) { e.target.disabled = false; return err.textContent = says(x); }
        const ops = Object.keys(o).length ? [{ t: 'person', id: i, d: o }] : []; $$('[data-l]', d).forEach(li => { const l = S.d.links[li.dataset.l]; if (!l) return; if ($('[data-rm]', li).checked) ops.push({ t: 'unlink', id: l.id }); else { const x = $('[data-ex]', li); if (x && +x.checked !== (l.ex || 0)) ops.push({ t: 'link', id: l.id, k: 's', a: l.a, b: l.b, ex: +x.checked }); } }); close(ops); };
    });
  if (r === 'del') { if (await ask(t('Burahin?', 'Delete?'), t(`Mawawala si <b>${esc(K.name(p))}</b> sa tree. Maibabalik pa siya sa loob ng 30 araw mula sa Pamamahala.`, `<b>${esc(K.name(p))}</b> will leave the tree. You can bring them back within 30 days from Manage.`), t('Burahin', 'Delete'), 1)) act([{ t: 'del', id: i }], t('Nabura.', 'Deleted.')); }
  else if (r) act(r, t('Na-save.', 'Saved.'));
}

const KINDS = () => ({ parent: t('Magulang', 'Parent'), spouse: t('Asawa', 'Spouse'), child: t('Anak', 'Child'), sib: t('Kapatid', 'Sibling'), god: t('Ninong o ninang', 'Godparent'), godchild: t('Inaanak', 'Godchild'), friend: t('Kaibigan ng pamilya', 'Family friend') });
async function addTo(i) {
  const k = await dialog(t(`Magdagdag kay ${N(i)}`, `Add to ${N(i)}`), `<p>${t('Kaano-ano ni', 'Who are they to')} <b>${esc(N(i))}</b>${t(' ang idadagdag mo?', '?')}</p><div class="kinds">${Object.entries(KINDS()).map(([a, b]) => `<button class="btn" data-k="${a}">${b}</button>`).join('')}</div>`, '', (d, c) => d.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) c(b.dataset.k); }));
  if (k) addRel(i, k);
}
/* the links that make `x` a parent/spouse/... of `i`, with the extra ones the person ticked */
function relOps(i, k, x, o) {
  const E = S.E, q = E.of(i), out = [], put = (kind, a, b) => out.push([kind, a, b]);
  if (k === 'parent') { put('p', x, i); if (o.wed) put('s', x, o.wed); (o.sibs || []).forEach(s => put('p', x, s)); }
  if (k === 'spouse') { put('s', i, x); (o.kids || []).forEach(c => put('p', x, c)); }
  if (k === 'child') { put('p', i, x); if (o.other) put('p', o.other, x); }
  if (k === 'sib') { if (q.par.length) (o.par ? [o.par] : q.par).forEach(p => put('p', p, x)); else { const u = K.uid(); out.unk = u; put('p', u, i); put('p', u, x); } }
  if (k === 'god') put('g', x, i); if (k === 'godchild') put('g', i, x); if (k === 'friend') put('f', i, x);
  return out;
}
async function addRel(i, k) {
  const E = S.E, q = E.of(i), n = esc(N(i)), list = a => a.map(x => esc(N(x))).join(', ');
  const one = q.par.length === 1 ? q.par[0] : '', sibs = one ? E.sibs(i).filter(s => E.of(s).par.length < 2 && E.of(s).par.includes(one)) : [], solo = q.kid.filter(c => E.of(c).par.length === 1), mates = [...q.sp, ...q.ex];
  if (k === 'parent' && q.par.length > 1) { const u = q.par.find(p => !K.known(P(p))); if (u) return editPerson(u); return toast(ERR().parents); }
  const extra = k === 'parent' && one ? `<label class="ck"><input type="checkbox" id="xw" checked>${K.known(P(one)) ? t(`Mag-asawa sila ni ${esc(N(one))}`, `Married to ${esc(N(one))}`) : t('Mag-asawa ang mga magulang', 'The parents are married')}</label>${sibs.length ? `<label class="ck"><input type="checkbox" id="xs" checked>${t('Magulang din ng: ', 'Also the parent of: ')}${list(sibs)}</label>` : ''}`
    : k === 'spouse' && solo.length ? `<label class="ck"><input type="checkbox" id="xk" checked>${t('Magulang din ng: ', 'Also the parent of: ')}${list(solo)}</label>`
    : k === 'child' && mates.length ? `<label class="f">${t('Ang isa pang magulang', 'The other parent')}<select id="xo">${mates.map(m => `<option value="${m}">${esc(K.name(P(m)))}</option>`).join('')}<option value="">${t('Iba, o hindi ilalagay', 'Someone else, or leave out')}</option></select></label>`
    : k === 'sib' && q.par.length > 1 ? `<label class="f">${t('Magulang nila', 'Shared parents')}<select id="xp"><option value="">${t('Parehong magulang', 'Both parents')}: ${list(q.par)}</option>${q.par.map(p => `<option value="${p}">${t('Kay ', 'Only ')}${esc(N(p))}${t(' lang', '')}</option>`).join('')}</select></label>` : '';
  const st = { mode: 'new', old: '' };
  const r = await dialog(`${KINDS()[k]} ${t('ni', 'of')} ${N(i)}`, `${wait()}<div class="seg" role="group"><button data-m="new" aria-pressed="true">${t('Bagong tao', 'New person')}</button><button data-m="old" aria-pressed="false">${t('Nasa tree na', 'Already in the tree')}</button></div>
    <div data-new style="display:grid;gap:14px">${fields({})}</div><div data-old hidden><button class="pickb" id="xi">${t('Pumili ng tao', 'Choose a person')}</button></div>${extra}<p class="err" role="alert"></p>`,
    `<button class="btn" data-more>${t('I-save at magdagdag pa', 'Save and add another')}</button><button class="btn pri" data-y>${t('I-save', 'Save')}</button>`, (d, close) => {
      wireFields(d, st); const err = $('.err', d);
      $$('[data-m]', d).forEach(b => b.onclick = () => { st.mode = b.dataset.m; $$('[data-m]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); $('[data-new]', d).hidden = st.mode !== 'new'; $('[data-old]', d).hidden = st.mode === 'new'; $('[data-new]', d).style.display = st.mode === 'new' ? 'grid' : 'none'; err.textContent = ''; });
      $('#xi', d).onclick = async () => { const x = await pick(KINDS()[k] + ' ' + t('ni', 'of') + ' ' + N(i), { not: [i] }); if (x) { st.old = x; $('#xi', d).innerHTML = av(P(x)) + `<span>${esc(K.name(P(x)))}</span>`; } };
      const go = more => async e => {
        err.textContent = ''; const ops = []; let x = st.old;
        const o = { wed: $('#xw', d)?.checked && one, sibs: $('#xs', d)?.checked ? sibs : [], kids: $('#xk', d)?.checked ? solo : [], other: $('#xo', d)?.value, par: $('#xp', d)?.value };
        if (st.mode === 'new') { const f = readFields(d, {}); if (!f.name) return err.textContent = ERR().name; if (!f.sex) return err.textContent = t('Piliin kung babae o lalaki, para tama ang tawag sa kanya.', 'Choose female or male, so the right term is used.'); if (badYear(d)) return err.textContent = t('Tingnan ang taon.', 'Check the year.'); x = K.uid(); for (const y in f) if (f[y] === null) delete f[y];
          const twin = Object.values(S.d.people).find(p => fold(p.name) === fold(f.name)); if (twin && !st.sure) { st.sure = 1; return err.textContent = t(`May ${twin.name} na sa tree. Kung siya iyon, piliin ang "Nasa tree na". Kung ibang tao, i-save ulit.`, `${twin.name} is already in the tree. If it's the same person, choose "Already in the tree". If not, save again.`); }
          e.target.disabled = true; try { if (st.blob) f.photo = await upload(st.blob); } catch (z) { e.target.disabled = false; return err.textContent = says(z); } ops.push({ t: 'person', id: x, d: f }); }
        else if (!x) return err.textContent = t('Pumili muna ng tao.', 'Choose a person first.');
        const L = relOps(i, k, x, o); if (L.unk) ops.unshift({ t: 'person', id: L.unk, d: {} });
        const trial = JSON.parse(JSON.stringify({ people: S.d.people, links: S.d.links })); K.apply(trial, ops);
        for (const [n2, [kk, a, b]] of L.entries()) { const bad = K.linkError(trial, kk, a, b); if (bad) { if (n2 === 0) { e.target.disabled = false; return err.textContent = bad; } continue; } const op = K.link(kk, a, b); K.apply(trial, [op]); ops.push(op); }
        close({ ops, x, more, name: st.mode === 'new' ? ops.find(z => z.id === x).d.name : P(x).name });
      };
      $('[data-y]', d).onclick = go(0); $('[data-more]', d).onclick = go(1);
    });
  if (!r) return; await act(r.ops, t(`Naidagdag si ${r.name}.`, `${r.name} added.`)); if (r.more && P(i)) addRel(i, k);
}

/* ---------- moving around the picture ---------- */
function stageOf(el, o = {}) {
  const v = { x: 0, y: 0, k: 1 }, g = $('.vp', el), pts = new Map(); let moved = 0, gap = 0, raf = 0;
  const put = () => { g.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`); S.pan = { ...v, key: o.key }; };
  const to = (x, y, k, now) => { cancelAnimationFrame(raf); const a = { ...v }, t0 = performance.now(); if (now || calm()) { Object.assign(v, { x, y, k }); return put(); } const step = n => { const u = Math.min(1, (n - t0) / 380), e = 1 - (1 - u) ** 3; v.x = a.x + (x - a.x) * e; v.y = a.y + (y - a.y) * e; v.k = a.k + (k - a.k) * e; put(); if (u < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  const zoom = (f, cx, cy, smooth) => { const k = Math.max(.15, Math.min(2.5, v.k * f)), r = k / v.k, x = cx - (cx - v.x) * r, y = cy - (cy - v.y) * r; smooth ? to(x, y, k) : to(x, y, k, 1); };
  const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e); if (e.ctrlKey || Math.abs(e.deltaY) >= 40 && !e.deltaX) zoom(Math.exp(-e.deltaY / (e.ctrlKey ? 120 : 500)), x, y); else to(v.x - e.deltaX, v.y - e.deltaY, v.k, 1); }, { passive: false });
  /* cards that can be moved: at once with a mouse, after a short press with a finger (so a swipe still moves the picture) */
  let arm = '', timer = 0, held = false; const drop = ok => { clearTimeout(timer); arm = ''; if (held) { held = false; el.classList.remove('lifting'); o.lift.end(ok); } };
  const start = (id, c) => { held = true; moved = 99; el.setPointerCapture(id); el.classList.add('lifting'); o.lift.start(arm); o.lift.move((c[0] - v.x) / v.k); };
  el.addEventListener('contextmenu', e => { if (e.target.closest('.nd')) e.preventDefault(); });
  el.addEventListener('pointerdown', e => {
    cancelAnimationFrame(raf); pts.set(e.pointerId, at(e)); gap = 0; if (pts.size > 1) return drop(false); moved = 0;
    const n = o.lift && e.button === 0 && e.target.closest('.nd[data-sib]'); if (!n) return; arm = n.dataset.i;
    if (e.pointerType !== 'mouse') timer = setTimeout(() => { if (arm && moved < 7 && pts.has(e.pointerId)) { if (navigator.vibrate) navigator.vibrate(15); start(e.pointerId, pts.get(e.pointerId)); } }, 380);
  });
  el.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const c = at(e);
    if (held) { pts.set(e.pointerId, c); const w = el.clientWidth; if (c[0] < 36) { v.x += 10; put(); } else if (c[0] > w - 36) { v.x -= 10; put(); } return o.lift.move((c[0] - v.x) / v.k); }
    if (arm && moved + Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1]) >= 7) { if (e.pointerType === 'mouse') return start(e.pointerId, c); clearTimeout(timer); arm = ''; }
    if (pts.size === 1) { moved += Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1]); if (moved < 7) return pts.set(e.pointerId, c); if (!el.hasPointerCapture(e.pointerId)) { el.setPointerCapture(e.pointerId); el.classList.add('drag'); } v.x += c[0] - p[0]; v.y += c[1] - p[1]; put(); pts.set(e.pointerId, c); } else { pts.set(e.pointerId, c); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; moved = 99; } });
  const end = e => { pts.delete(e.pointerId); gap = 0; el.classList.remove('drag'); drop(e.type === 'pointerup'); }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', e => { if (!el.hasPointerCapture(e.pointerId)) end(e); });
  return { v, to, zoom: f => zoom(f, el.clientWidth / 2, el.clientHeight / 2, 1), dragged: () => moved >= 7,
    fit(b, now) { const W = el.clientWidth, H = el.clientHeight, top = 68, low = S.view === 'web' ? (W < 600 ? 122 : 68) : W < 600 ? 16 : 40, k = Math.min(1.15, (W - 32) / b.w, (H - top - low) / b.h); to((W - b.w * k) / 2 - b.x * k, top + (H - top - low - b.h * k) / 2 - b.y * k, k, now); },
    see(p, now, k) { k = k || v.k; to(el.clientWidth / 2 - p.x * k, el.clientHeight / 2 - p.y * k, k, now); } };
}

/* ---------- the straight family tree ---------- */
const W = 116, H = 138, CG = 30, SG = 18, LV = 66;
const climb = i => { const q = S.E.of(i); return q.par.slice().sort((a, b) => S.E.of(b).par.length - S.E.of(a).par.length || K.known(P(b)) - K.known(P(a)))[0]; };
const rootFor = (i, n = 2) => { let r = i; while (n-- > 0) { const p = climb(r); if (!p) break; r = p; } return r; };
function treeLayout(root) {
  const E = S.E, seen = new Set(), pos = {}, lines = [], sib = {};
  const make = i => { seen.add(i); const q = E.of(i), mates = []; const add = (m, k) => { if (!seen.has(m) && !mates.some(x => x.i === m)) mates.push({ i: m, k }); }; q.sp.forEach(m => add(m, 's')); q.ex.forEach(m => add(m, 'x')); q.kid.forEach(c => E.of(c).par.forEach(m => m !== i && add(m, 'c'))); mates.forEach(m => seen.add(m.i));
    const groups = [{ m: null, kids: [] }, ...mates.map(m => ({ m, kids: [] }))]; q.kid.forEach(c => { if (seen.has(c)) return; const g = groups.find(g => g.m && E.of(c).par.includes(g.m.i)) || groups[0]; g.kids.push(make(c)); });
    groups.forEach(g => { if (g.kids.length > 1) { const l = g.kids.map(c => c.i); l.forEach(x => sib[x] = l); } });
    /* second partner stands on the left, so neither line crosses a card */
    const order = mates.length > 1 ? [mates[1], { i }, mates[0], ...mates.slice(2)] : [{ i }, ...mates]; const gs = (mates.length > 1 ? [groups[2], groups[0], groups[1], ...groups.slice(3)] : groups).filter(g => g.kids.length), all = gs.flatMap(g => g.kids);
    const uw = order.length * W + (order.length - 1) * CG, gapOf = (a, b) => SG + (a.all.length || b.all.length ? 18 : 0), kw = all.reduce((s, u, n) => s + u.w + (n ? gapOf(all[n - 1], u) : 0), 0);
    return { i, order, gs, all, uw, kw, gapOf, w: Math.max(uw, kw) }; };
  const place = (u, x, y) => {
    let cx = x + (u.w - u.uw) / 2; u.order.forEach(o => { pos[o.i] = { x: cx + W / 2, y: y + H / 2, blood: o.i === u.i }; cx += W + CG; }); const me0 = pos[u.i].x, my = y + 38;
    u.order.forEach(o => { if (o.i === u.i) return; const a = Math.min(me0, pos[o.i].x), b = Math.max(me0, pos[o.i].x); lines.push(o.k === 'c' ? ['p', `M${a} ${my}H${b}`, '4 6'] : ['s', `M${a} ${my}H${b}`, o.k === 'x' ? '4 6' : '']); });
    let kx = x + (u.w - u.kw) / 2, n = 0; const ky = y + H + LV; u.all.forEach((c, j) => { if (j) kx += u.gapOf(u.all[j - 1], c); place(c, kx, ky); kx += c.w; });
    u.gs.forEach(g => { const mx = g.m ? pos[g.m.i].x + (pos[g.m.i].x > me0 ? -1 : 1) * (W + CG) / 2 : me0, from = g.m ? my : y + H, by = y + H + LV / 2 + (n - (u.gs.length - 1) / 2) * 11; n++; g.kids.forEach(c => { const kx2 = pos[c.i].x; lines.push(['p', Math.abs(kx2 - mx) < 1 ? `M${mx} ${from}V${ky}` : `M${mx} ${from}V${by - 0}H${kx2}V${ky}`, '']); }); });
  };
  place(make(root), 0, 0); return { pos, lines, sib };
}
const bounds = pos => { const v = Object.values(pos), x = Math.min(...v.map(p => p.x)) - W / 2, y = Math.min(...v.map(p => p.y)) - H / 2 - 16; return { x, y, w: Math.max(...v.map(p => p.x)) + W / 2 - x, h: Math.max(...v.map(p => p.y)) + H / 2 - y }; };
const circ = (p, r) => `<g transform="scale(${r / 50})"${p.dead ? ' style="filter:grayscale(1)"' : ''}><circle r="50" fill="${tone(p)}"/>${p.photo ? `<image href="${esc(src(p))}" x="-50" y="-50" width="100" height="100" preserveAspectRatio="xMidYMid slice" clip-path="url(#cp)"/>` : `<text y="13" style="font-size:36px;font-weight:600;fill:#2b1a20">${esc(ini(p))}</text>`}</g>`;
const DEFS = '<defs><clipPath id="cp"><circle r="50"/></clipPath></defs>';
const node = (i, p, inner, lab, sib) => `<g class="nd${i === S.sel ? ' sel' : ''}" data-i="${i}"${sib ? ' data-sib' : ''} tabindex="0" role="button" aria-label="${esc(K.name(P(i)) + (lab ? ', ' + lab : ''))}" style="transform:translate(${p.x}px,${p.y}px)">${inner}</g>`;
/* a label on at most two lines */
const two = s => { if ([...s].length <= 16) return s ? [s] : []; const w = s.split(' '); let a = w.shift(); while (w.length && (a + ' ' + w[0]).length <= 16) a += ' ' + w.shift(); return [clip(a, 16), clip(w.join(' '), 15)].filter(Boolean); };
const card = (i, p, pos, sib) => { const q = P(i), r = rel(i), hid = S.E.of(i).par.some(x => !pos[x]); return node(i, p, `<rect class="cd" x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" rx="12"/><g transform="translate(0 ${-H / 2 + 40})">${circ(q, 28)}</g><text class="n1" y="${-H / 2 + 88}">${esc(clip(K.known(q) ? N(i) : '?', 12))}</text>${two(r || (K.known(q) ? '' : t('Hindi pa alam', 'Not known yet'))).map((x, n) => `<text class="n2" y="${-H / 2 + 107 + n * 16}">${esc(x)}</text>`).join('')}`, r, sib) + (hid ? `<g class="up" data-up="${i}" tabindex="0" role="button" aria-label="${esc(t('Ipakita ang mga magulang ni ', 'Show the parents of ') + N(i))}" transform="translate(${p.x} ${p.y - H / 2})"><circle r="22" style="fill:transparent;stroke:none"/><circle r="13"/><path d="M0 5V-5M-4.500-1 0-5.500 4.500-1"/></g>` : ''); };

/* ---------- the web ---------- */
function webLayout(cur, w, h, small) {
  const E = S.E, on = S.on, near = i => E.near(i).filter(e => on[e[1]]), pos = { [cur]: { x: w / 2, y: h / 2, r: small ? 38 : 46 } }, lab = {}; let more = 0;
  const r1 = near(cur).filter((e, k, a) => a.findIndex(f => f[0] === e[0]) === k); r1.forEach(e => lab[e[0]] = cap(e[2]));
  const seen = new Set([cur, ...r1.map(e => e[0])]), ch = {}; let left = (small ? 13 : 22) - r1.length; r1.forEach(e => ch[e[0]] = []); const pool = r1.map(e => near(e[0]));
  for (let k = 0; k < 40; k++) r1.forEach((e, j) => { const f = pool[j][k]; if (f && !seen.has(f[0])) { seen.add(f[0]); if (left-- > 0) ch[e[0]].push(f); else more++; } });
  const tot = r1.reduce((s, e) => s + 1.3 + ch[e[0]].length, 0); let a = -Math.PI * .8;
  r1.forEach(e => { const c = ch[e[0]], z = (1.3 + c.length) / tot * 2 * Math.PI, q = a + z / 2; pos[e[0]] = { x: w / 2 + Math.cos(q) * w * .26, y: h / 2 + Math.sin(q) * h * .27, r: small ? 27 : 32 }; c.forEach((f, j) => { const b = a + z * (j + .5) / c.length; pos[f[0]] = { x: w / 2 + Math.cos(b) * w * .45, y: h / 2 + Math.sin(b) * h * .44, r: small ? 21 : 25 }; }); a += z; });
  const ids = Object.keys(pos), mx = small ? 74 : 94, my = small ? 78 : 94;
  for (let n = 0; n < 220; n++) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const p = pos[ids[i]], q = pos[ids[j]], c = ids[i] === cur || ids[j] === cur, X = mx + (c ? 14 : 0), Y = my + (c ? 26 : 0), dx = q.x - p.x, dy = q.y - p.y, ox = X - Math.abs(dx), oy = Y - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; const s = ox < oy ? [(dx < 0 ? -1 : 1) * ox * .35, 0] : [0, (dy < 0 ? -1 : 1) * oy * .35]; if (ids[j] !== cur) { q.x += s[0]; q.y += s[1]; } if (ids[i] !== cur) { p.x -= s[0]; p.y -= s[1]; } }
  const L = [], done = new Set(); ids.forEach(i => near(i).forEach(([j, k]) => { const key = [i, j].sort().join() + k; if (pos[j] && !done.has(key)) { done.add(key); L.push([i, j, k, i === cur || j === cur ? 4.5 : 2.2]); } }));
  return { pos, lab, L, more };
}
const straight = (pos, L) => L.map(([a, b, k, w]) => `<line class="ln l${k}" x1="${pos[a].x}" y1="${pos[a].y}" x2="${pos[b].x}" y2="${pos[b].y}" stroke-width="${w + (k === 'g' ? 1.5 : 0)}" stroke-dasharray="${DASH[k]}"/>`).join('');
const dot = (i, p, lab) => node(i, p, `<circle class="rg" r="${p.r + 3}"/>${circ(P(i), p.r)}<text class="n1 halo" y="${p.r + 20}">${esc(clip(N(i), 13))}</text>${lab ? `<text class="n2 halo" y="${p.r + 36}">${esc(clip(lab, 18))}</text>` : ''}`, lab);

/* moving a sibling's card left or right: eldest on the left */
function lifter() {
  let i, g, bar, others, at0, to;
  return {
    start(x) { i = S.lift = x; g = $(`#stage .nd[data-i="${i}"]`); others = S.sib[i].filter(k => k !== i); at0 = to = S.sib[i].indexOf(i); g.classList.add('lift'); g.parentNode.append(g); bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); bar.setAttribute('class', 'slot'); bar.setAttribute('width', 6); bar.setAttribute('height', H + 12); bar.setAttribute('rx', 3); g.before(bar); },
    move(x) { const y = S.pos[i].y; this.x = x; g.style.transform = `translate(${x}px,${y - 8}px)`; to = others.filter(k => S.pos[k].x < x).length; const a = others[to - 1], b = others[to], e = W / 2 + SG / 2, bx = a && b ? (S.pos[a].x + S.pos[b].x) / 2 : a ? S.pos[a].x + e : S.pos[b].x - e; bar.setAttribute('x', bx - 3); bar.setAttribute('y', y - H / 2 - 6); },
    end(ok) { const y = S.pos[i].y, id = i; S.lift = ''; if (!ok || to === at0) { S.late = 0; S.old = { ...S.pos, [id]: { x: this.x, y } }; return drawHome(1); } S.old = { ...S.pos, [id]: { x: this.x, y: y - 8 } }; const l = others.slice(); l.splice(to, 0, id); if (!boss()) drawHome(1); setOrder(id, l); }
  };
}
function setOrder(i, l) {
  const ops = S.E.reorder(i, l), full = [...S.E.line(i)]; let k = 0; const now = full.map(x => l.includes(x) ? l[k++] : x), c = S.E.clash(now);
  return act(ops, c ? t(`Na-save. Pero ayon sa taon, mas matanda si ${N(c[1])} kaysa kay ${N(c[0])}. Pakitingnan.`, `Saved. But by year, ${N(c[1])} is older than ${N(c[0])}. Please check.`) : t(`Na-save. Panganay si ${N(now[0])}.`, `Saved. ${N(now[0])} is the eldest.`));
}
/* the same thing as a list, for phones, keyboards and siblings who are not on screen */
async function orderList(i) {
  let l = S.E.line(i).slice(); const was = l.join(), set = l.some(x => P(x).ord);
  const r = await dialog(t('Sino ang panganay?', 'Who is the eldest?'), `${wait()}<p>${t('Ilagay ang panganay sa itaas at ang bunso sa ibaba. I-drag ang pangalan o gamitin ang mga arrow.', 'Put the eldest at the top and the youngest at the bottom. Drag a name or use the arrows.')}</p><ol class="ord"></ol>${set ? `<button class="txt" data-yr>${t('Bumalik sa pagkakasunod ayon sa taon', 'Go back to ordering by year')}</button>` : ''}`, `<button class="btn pri" data-y>${t('I-save', 'Save')}</button>`, (d, close) => {
    const ol = $('.ord', d), draw = f => { ol.innerHTML = l.map((x, n) => `<li data-x="${x}"><span class="grip" aria-hidden="true"><svg viewBox="0 0 12 20" width="12" height="20" fill="currentColor"><circle cx="3" cy="4" r="1.7"/><circle cx="9" cy="4" r="1.7"/><circle cx="3" cy="10" r="1.7"/><circle cx="9" cy="10" r="1.7"/><circle cx="3" cy="16" r="1.7"/><circle cx="9" cy="16" r="1.7"/></svg></span>${av(P(x), 42)}<span class="g"><b>${esc(K.name(P(x)))}</b><small>${[n === 0 ? t('Panganay', 'Eldest') : n === l.length - 1 ? t('Bunso', 'Youngest') : '', year(P(x)) || t('Walang taon', 'No year')].filter(Boolean).join(' · ')}</small></span><button data-mv="-1" ${n ? '' : 'disabled'} aria-label="${esc(t('Itaas si ', 'Move up ') + N(x))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button><button data-mv="1" ${n < l.length - 1 ? '' : 'disabled'} aria-label="${esc(t('Ibaba si ', 'Move down ') + N(x))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button></li>`).join(''); if (f) { const li = $(`[data-x="${f[0]}"]`, ol), b = $(`[data-mv="${f[1]}"]:not(:disabled)`, li) || $('[data-mv]:not(:disabled)', li); if (b) b.focus(); } };
    ol.onclick = e => { const b = e.target.closest('[data-mv]'); if (!b) return; const x = b.closest('li').dataset.x, n = l.indexOf(x), m = n + +b.dataset.mv; [l[n], l[m]] = [l[m], l[n]]; draw([x, b.dataset.mv]); };
    let hold = '';
    ol.onpointerdown = e => { const li = e.target.closest('li'); if (!li || e.target.closest('button') || e.button) return; if (e.pointerType !== 'mouse' && !e.target.closest('.grip,.av')) return; e.preventDefault(); hold = li.dataset.x; li.classList.add('on'); ol.setPointerCapture(e.pointerId); };
    ol.onpointermove = e => { if (!hold) return; const rows = $$('li', ol), n = l.indexOf(hold); let m = rows.findIndex(r => e.clientY < r.getBoundingClientRect().bottom); if (m < 0) m = rows.length - 1; if (m === n) return; l.splice(n, 1); l.splice(m, 0, hold); draw(); $(`[data-x="${hold}"]`, ol).classList.add('on'); };
    ol.onpointerup = ol.onpointercancel = () => { if (hold) { hold = ''; draw(); } };
    if (set) $('[data-yr]', d).onclick = () => close('year'); $('[data-y]', d).onclick = () => close('save'); draw();
  });
  if (r === 'year') act(S.E.line(i).filter(x => P(x).ord).map(x => ({ t: 'person', id: x, d: { ord: null } })), t('Ayon na sa taon ang pagkakasunod.', 'Now ordered by year.'));
  else if (r === 'save' && (l.join() !== was || !l.every(x => P(x).ord))) setOrder(i, l);
}

function drawHome(keep) {
  const el = $('#stage'); if (!el || !S.sel) return; const w = el.clientWidth, h = el.clientHeight; if (!w) return;
  let pos, body, key;
  if (S.view === 'tree') {
    if (!S.root) S.root = rootFor(S.sel); let T = treeLayout(S.root); if (!T.pos[S.sel]) { S.root = rootFor(S.sel); T = treeLayout(S.root); }
    pos = T.pos; key = 'tree' + S.root; body = T.lines.map(([k, d, s]) => `<path class="ln l${k}" d="${d}" stroke-width="2.200" stroke-dasharray="${s}"/>`).join('') + '</g>' + Object.keys(pos).map(i => card(i, pos[i], pos, T.sib[i])).join(''); S.sib = T.sib; S.pos = pos;
    $('#more').textContent = '';
  } else { const T = webLayout(S.sel, w, h - (w < 600 ? 190 : 136), w < 600); pos = T.pos; key = 'web'; body = straight(pos, T.L) + '</g>' + Object.keys(pos).map(i => dot(i, pos[i], T.lab[i])).join(''); $('#more').textContent = T.more ? t(`May ${T.more} pang koneksyon. I-tap ang ibang tao para makita sila.`, `${T.more} more connections. Tap other people to see them.`) : ''; }
  $('.vp', el).innerHTML = DEFS + '<g class="lines">' + body;
  const pz = el._pz, same = S.pan && S.pan.key === key, b = S.view === 'web' ? { x: Math.min(...Object.values(pos).map(p => p.x)) - 46, y: Math.min(...Object.values(pos).map(p => p.y)) - 50, w: 0, h: 0 } : bounds(pos);
  if (S.view === 'web') { b.w = Math.max(...Object.values(pos).map(p => p.x)) + 46 - b.x; b.h = Math.max(...Object.values(pos).map(p => p.y)) + 66 - b.y; }
  el._b = b; pz.key(key);
  if (S.view === 'web') pz.fit(b, 1);
  else if (same) { if (!keep) { const p = pos[S.sel], x = p.x * pz.v.k + pz.v.x, y = p.y * pz.v.k + pz.v.y; if (x < 70 || x > w - 70 || y < 130 || y > h - 130) pz.see(p); } }
  else { const k = Math.min(1.15, (w - 32) / b.w, (h - 140) / b.h); if (k >= .62) pz.fit(b, 1); else { pz.see(pos[S.sel], 1, w < 600 ? .78 : .9); } }
  /* people already on screen glide to their new place */
  if (!calm()) { let moved = 0; $$('.nd', el).forEach(g => { const o = S.old[g.dataset.i], p = pos[g.dataset.i], end = `translate(${p.x}px,${p.y}px)`; if (S.oldKey && o && S.oldKey.slice(0, 3) === key.slice(0, 3)) { if (Math.abs(o.x - p.x) + Math.abs(o.y - p.y) > 1) { moved = 1; g.animate([{ transform: `translate(${o.x}px,${o.y}px)` }, { transform: end }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' }); } } else g.animate([{ opacity: 0 }, { opacity: 1 }], 300); }); if (moved || S.oldKey !== key) $('.lines', el).animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], 560); }
  S.old = pos; S.oldKey = key;
}

/* ---------- screens ---------- */
const T0 = () => ({ home: [IC.tree, t('Pamilya', 'Family')], how: [IC.link, t('Ugnayan', 'How related')], pasko: [IC.home, t('Dalaw', 'Visits')], admin: [IC.gear, t('Pamamahala', 'Manage')] });
const todo = () => boss() ? S.d.sug.length + (S.d.members || []).filter(m => m.status !== 'ok').length : 0;
function render() {
  const app = $('#app'), d = S.d; document.documentElement.lang = K.lang === 'en' ? 'en' : 'fil'; document.documentElement.dataset.l = K.lang; document.body.classList.toggle('app', !!d);
  const y = scrollY, foc = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.i : '';
  app.innerHTML = `<header id="bar"><img src="${window.KONEKTA_PREVIEW || '/konekta/assets/icon.svg'}" alt=""><div class="nm"><b>${esc(d ? d.fam.name : 'Konekta')}</b><span>${d ? 'Konekta' : t('Family tree ng pamilyang Pilipino', 'Family trees for Filipino families')}</span></div>${d ? `<nav id="tabs" aria-label="${t('Mga bahagi', 'Sections')}">${Object.entries(T0()).map(([k, v]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${v[0]}<span>${v[1]}</span>${k === 'admin' && todo() ? `<i aria-label="${todo()} ${t('naghihintay', 'waiting')}">${todo()}</i>` : ''}</button>`).join('')}</nav>` : ''}<div class="lsw" role="group" aria-label="Wika / Language"><button data-lang="tl" lang="fil" aria-pressed="${K.lang !== 'en'}">Tagalog</button><button data-lang="en" lang="en" aria-pressed="${K.lang === 'en'}">English</button></div></header>
  ${demo() ? `<div class="note"><span>${t('Sample ito. Gawa-gawa ang pamilya at hindi nase-save ang mga pagbabago.', 'This is a sample. The family is made up and changes are not saved.')}</span>${window.KONEKTA_PREVIEW ? '' : `<a href="/konekta/app/#new">${t('Gumawa ng sariling tree', 'Make your own tree')}</a>`}</div>` : ''}<main id="main"></main>`;
  const m = $('#main'); if (!d) return S.wait ? waiting(m) : S.fam ? (m.innerHTML = `<p class="start soft">${t('Binubuksan…', 'Opening…')}</p>`) : start(m);
  ({ home, how, pasko, admin })[S.tab](m); scrollTo(0, y); if (foc) { const f = $(`[data-i="${foc}"]`); if (f) f.focus({ preventScroll: true }); }
}
function select(i, jump) { S.sel = i; if (S.tab !== 'home') { S.tab = 'home'; S.pan = null; render(); scrollTo(0, 0); } else { drawHome(); side(); } if (jump) $('.side')?.scrollTo(0, 0); }

function home(m) {
  m.innerHTML = `<div class="home${demo() ? ' demo' : ''}"><div class="stagebox"><svg class="stage" id="stage" role="group" aria-label="${t('Family tree', 'Family tree')}"><g class="vp"></g></svg>
  <div class="tools"><div class="seg" role="group" aria-label="${t('Ayos', 'Layout')}"><button data-view="tree" aria-pressed="${S.view === 'tree'}">Tree</button><button data-view="web" aria-pressed="${S.view === 'web'}">Web</button></div><button class="btn" data-find>${IC.find}<span>${t('Hanapin', 'Find')}</span></button>${me() && S.sel !== me() ? `<button class="btn" data-go="${me()}">${IC.me}<span>${t('Ako', 'Me')}</span></button>` : ''}</div>
  ${S.view === 'web' ? `<div class="key" role="group" aria-label="${t('Mga koneksyon', 'Connections')}">${Object.entries(LINES()).map(([k, v]) => `<button data-on="${k}" aria-pressed="${!!S.on[k]}"><svg width="26" height="8" aria-hidden="true"><line class="ln l${k}" x1="3" y1="4" x2="23" y2="4" stroke-width="${k === 'g' ? 5 : 3.5}" stroke-dasharray="${k === 'g' ? '0.1 7' : k === 'f' ? '6 6' : ''}"/></svg>${v}</button>`).join('')}</div>` : ''}
  <div class="zoom"><button data-z="1.3" aria-label="${t('Lumapit', 'Zoom in')}">${IC.plus}</button><button data-z="0.77" aria-label="${t('Lumayo', 'Zoom out')}">${IC.minus}</button><button data-z="fit" aria-label="${t('Ipakita lahat', 'Show all')}">${IC.fit}</button></div></div><aside class="side" aria-live="polite"></aside></div><p id="more" class="soft sm" style="padding:8px 16px" hidden></p>`;
  const el = $('#stage'), o = { lift: lifter() }, keep = S.pan, pz = stageOf(el, o); el._pz = pz; pz.key = k => { o.key = k; if (keep && keep.key === k && !el._once) { el._once = 1; pz.to(keep.x, keep.y, keep.k, 1); S.pan.key = k; } };
  el.addEventListener('click', e => { if (pz.dragged()) return; const u = e.target.closest('.up'), g = e.target.closest('.nd'); if (u) goUp(u.dataset.up); else if (g) select(g.dataset.i, 1); });
  el.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const u = e.target.closest('.up'), g = e.target.closest('.nd'); if (u || g) { e.preventDefault(); u ? goUp(u.dataset.up) : select(g.dataset.i, 1); const f = $(`.nd[data-i="${S.sel}"]`); if (f) f.focus({ preventScroll: true }); } });
  drawHome(1); side(); let lw = el.clientWidth, lh = el.clientHeight; if (S.ro) S.ro.disconnect(); S.ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - lw) > 1 || Math.abs(el.clientHeight - lh) > 80) { lw = el.clientWidth; lh = el.clientHeight; drawHome(1); } }); S.ro.observe(el);
}
const goUp = i => { S.sel = i; S.root = rootFor(i); drawHome(); side(); };

function side() {
  const e = $('.side'), i = S.sel; if (!e) return; if (!i) { e.innerHTML = `<p>${t('Wala pang tao rito.', 'No one here yet.')}</p>`; return; }
  const p = P(i), q = S.E.of(i), r = me() && i !== me() ? S.E.rels(me(), i) : [], G = [[t('Magulang', 'Parents'), q.par], [t('Kapatid, panganay muna', 'Siblings, eldest first'), S.E.sibs(i), 1], [t('Asawa', 'Spouse'), q.sp], [t('Dating asawa', 'Former spouse'), q.ex], [t('Anak', 'Children'), q.kid], [t('Ninong at ninang', 'Godparents'), q.gp], [t('Inaanak', 'Godchildren'), q.gc], [t('Kumpare at kumare', 'Kumpare and kumare'), S.E.kumpare(i)], [t('Kinakapatid', 'Kinakapatid (godsiblings)'), S.E.kinakapatid(i)], [t('Kaibigan', 'Friends'), q.fr]].filter(g => g[1].length);
  const yrs = p.dead ? (p.born || p.died ? `${year(p) || '?'}–${p.died || '?'}` : '') : p.born ? t('Ipinanganak ', 'Born ') + (p.unsure ? t('mga ', 'about ') : '') + p.born : '', n = Object.keys(S.d.people).length;
  e.innerHTML = `<div class="who"><button class="av${p.dead ? ' rip' : ''}" style="background:${tone(p)}" data-photo aria-label="${t('Palitan ang litrato', 'Change photo')}">${p.photo ? `<img src="${esc(src(p))}" alt="">` : esc(ini(p))}</button><div><h2>${esc(K.name(p))}</h2><p class="soft">${[p.nick && p.name ? esc(p.nick) : '', i === me() ? t('Ikaw ito', 'This is you') : '', p.dead ? t('Yumao na', 'Passed away') : ''].filter(Boolean).join(' · ')}</p>${S.E.rank(i) ? `<p class="soft">${S.E.rank(i)}</p>` : ''}</div></div>
  ${r.length ? `<div class="why">${r.map(x => `<p><b>${esc(S.E.sentence(me(), i, x.term))}</b> ${esc(x.why)}</p>`).join('')}</div>` : ''}
  ${yrs || p.town ? `<p style="margin-top:12px">${[yrs, p.town && !p.dead ? t('Taga-', 'Lives in ') + esc(p.town) : esc(p.town)].filter(Boolean).join(' · ')}</p>` : ''}${p.note ? `<p class="txtn" style="margin-top:10px">${esc(p.note)}</p>` : ''}
  <div class="acts"><button class="btn pri wide" data-add>${IC.plus}${t('Magdagdag ng kamag-anak', 'Add a relative')}</button><button class="btn" data-edit>${IC.edit}${t('I-edit', 'Edit')}</button><button class="btn" data-photo>${IC.cam}${t('Litrato', 'Photo')}</button>${me() && i !== me() && K.known(p) ? `<button class="btn wide" data-how>${IC.link}${t('Paano kami konektado?', 'How are we connected?')}</button>` : ''}</div>
  ${!me() ? `<p class="why">${t('Sino ka sa tree?', 'Who are you in the tree?')} <button class="txt" data-iam>${t('Piliin ang sarili', 'Choose yourself')}</button></p>` : n < 4 ? `<p class="why">${t('Simulan sa mga magulang mo, tapos ang mga lolo at lola. Kapag nandoon na sila, mas madali nang idagdag ang mga tito, tita at pinsan.', 'Start with your parents, then your grandparents. Once they are in, adding aunts, uncles and cousins is easy.')}</p>` : ''}
  ${G.map(g => `<div class="grp"><h3>${g[0]}</h3><div class="ppl">${g[1].map(pc).join('')}</div>${g[2] ? `<button class="txt" data-order>${t('Ayusin kung sino ang panganay', 'Set who is the eldest')}</button><p class="soft sm">${t('Puwede ring i-drag ang card sa tree. Sa phone, pindutin muna nang matagal.', 'You can also drag a card in the tree. On a phone, press and hold it first.')}</p>` : ''}</div>`).join('')}`;
  const more = $('#more'); if (more) more.hidden = !more.textContent; const ako = $('.tools [data-go]'); if (me() && !ako && i !== me()) $('.tools').insertAdjacentHTML('beforeend', `<button class="btn" data-go="${me()}">${IC.me}<span>${t('Ako', 'Me')}</span></button>`); else if (ako && i === me()) ako.remove();
}

function how(m) {
  const pb = (k, i) => `<button class="pickb" data-pick="${k}">${i ? av(P(i)) + `<span><small>${k === 'a' ? t('Si', 'First person') : t('at si', 'Second person')}</small>${esc(K.name(P(i)))}</span>` : `<span class="av" style="background:var(--tint);color:var(--wine)">${IC.plus.replace('<svg', '<svg width="20"')}</span><span>${t('Pumili ng tao', 'Choose a person')}</span>`}</button>`;
  m.innerHTML = `<div class="page"><h2>${t('Magkaano-ano sila?', 'How are they related?')}</h2><p class="soft">${t('Pumili ng dalawang tao para makita kung paano sila konektado.', 'Choose two people to see how they are connected.')}</p><div class="two">${pb('a', S.a)}${pb('b', S.b)}</div><div id="ans"></div></div>`;
  if (!S.a || !S.b) return; const out = $('#ans');
  if (S.a === S.b) { out.innerHTML = `<p class="why" style="margin-top:22px">${t('Iisang tao lang ito. Pumili ng iba.', 'This is the same person. Choose someone else.')}</p>`; return; }
  const E = S.E, r = E.rels(S.a, S.b), path = E.route(S.a, S.b), a = esc(N(S.a)), b = esc(N(S.b));
  if (!path) { out.innerHTML = `<p class="why" style="margin-top:22px">${t(`Wala pang koneksyon sina ${a} at ${b} sa tree. Baka may kulang pang tao sa pagitan nila.`, `${a} and ${b} have no connection in the tree yet. Someone between them may be missing.`)}</p>`; return; }
  out.innerHTML = `<section class="ans"><div class="top"><h2>${r.length ? esc(E.sentence(S.a, S.b, r[0].term)) : t(`Konektado sina ${a} at ${b} sa ${path.length - 1} hakbang.`, `${a} and ${b} are ${path.length - 1} steps apart.`)}</h2>${r.length && r[0].why ? `<p style="margin-top:6px">${esc(r[0].why)}</p>` : ''}${r.slice(1).map(x => `<p style="margin-top:6px"><b>${esc(E.sentence(S.a, S.b, x.term))}</b> ${esc(x.why)}</p>`).join('')}</div><div class="stagebox"><svg class="stage" id="pst" role="img" aria-label="${t('Daan sa pagitan nila', 'The path between them')}"></svg></div><ol class="steps">${path.map((i, n) => `<li>${av(P(i))}<span><b>${esc(K.name(P(i)))}</b>${n ? `<small>${esc(E.near(path[n - 1]).find(e => e[0] === i)[2])} ${t('ni', 'of')} ${esc(N(path[n - 1]))}</small>` : ''}</span></li>`).join('')}</ol></section>`;
  const el = $('#pst'), draw = () => { const w = el.clientWidth, h = el.clientHeight, n = path.length, bl = E.blood(S.a, S.b), top = bl ? Math.max(bl.x, bl.y, 1) : 1, rr = Math.min(32, Math.max(17, (w - 60) / n / 2.6)), pos = {}; path.forEach((i, k) => { const lv = bl ? Math.abs(k - bl.x) : k % 2; pos[i] = { x: 52 + (w - 104) * k / (n - 1), y: bl ? 48 + (h - 130) * lv / top : h / 2 - 60 + lv * 100, r: rr }; }); if (bl && (!bl.x || !bl.y)) path.forEach((i, k) => pos[i].y = 48 + (h - 130) * (bl.x ? 1 - k / (n - 1) : k / (n - 1))); el.innerHTML = DEFS + straight(pos, path.slice(1).map((i, k) => [path[k], i, E.near(path[k]).find(e => e[0] === i)[1], 4])) + path.map(i => dot(i, pos[i])).join(''); if (!calm()) $$('.nd', el).forEach((g, k) => g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: k * 70, fill: 'backwards' })); };
  draw(); if (S.ro) S.ro.disconnect(); let lw = el.clientWidth; S.ro = new ResizeObserver(() => { if (el.clientWidth !== lw) { lw = el.clientWidth; draw(); } }); S.ro.observe(el);
}

function houses() { const used = new Set(), out = []; Object.values(S.d.people).filter(p => p.visit && !p.dead).sort((a, b) => (a.born || 9999) - (b.born || 9999)).forEach(p => { if (used.has(p.id)) return; const h = [p.id, ...S.E.of(p.id).sp.filter(s => !P(s).dead)]; h.forEach(x => used.add(x)); out.push(h); }); return out; }
function pasko(m) {
  const h = houses(), mine = id => S.d.visits.some(v => v[0] === id && v[1] === S.d.me.id), title = i => { const L = K.lang; K.lang = 'tl'; const r = me() && i !== me() ? S.E.rels(me(), i)[0] : null; K.lang = L; const x = r && /^(lolo|lola|tito|tita|ninong|ninang)\b/.exec(r.term); return (x ? cap(x[1]) + ' ' : '') + N(i); }, done = h.filter(x => x.some(mine)).length, y = S.d.season;
  const sugg = Object.values(S.d.people).filter(p => !p.dead && !p.visit && K.known(p) && S.E.of(p.id).kid.some(c => S.E.of(c).kid.length) && !S.E.of(p.id).sp.some(s => P(s).visit)).slice(0, 8);
  m.innerHTML = `<div class="page"><h2>${t(`Mamasko tayo, ${y}`, `Christmas visits, ${y}`)}</h2><p class="soft">${t('Ang mga bahay ng nakatatanda na dinadalaw ng pamilya. I-check kapag nakadalaw ka na.', 'The homes of the elders your family visits. Tick each one after you visit.')}</p>
  ${h.length ? `<div class="meter"><i style="width:${done / h.length * 100}%"></i></div><p class="sm">${done === h.length ? t('Nadalaw mo na silang lahat.', 'You have visited them all.') : t(`${done} sa ${h.length} bahay ang nadalaw mo na`, `You have visited ${done} of ${h.length} homes`)}</p><ul class="list">${h.map(x => { const kids = [...new Set(x.flatMap(i => S.E.of(i).kid.flatMap(c => [c, ...S.E.of(c).kid])))].filter(i => i !== me() && K.known(P(i)) && !P(i).dead), who = [...new Set(S.d.visits.filter(v => x.includes(v[0])).map(v => v[2]))]; return `<li><label class="house row g" style="flex-wrap:nowrap"><span class="avs">${x.map(i => av(P(i))).join('')}</span><span class="g" style="flex:1"><b>${esc(x.map(title).join(t(' at ', ' and ')))}</b><span class="soft sm">${[esc(x.map(i => P(i).town).find(Boolean) || ''), kids.length ? t('Pamilya nila: ', 'Their family: ') + esc(kids.slice(0, 7).map(N).join(', ')) + (kids.length > 7 ? '…' : '') : ''].filter(Boolean).join(' · ')}</span>${who.length ? `<span class="sm" style="display:block;color:var(--ok)">${t('Nakadalaw na: ', 'Visited by: ')}${esc(who.join(', '))}</span>` : ''}</span><input type="checkbox" data-visit="${x[0]}" ${x.some(mine) ? 'checked' : ''} aria-label="${esc(t('Nakadalaw na ako kay ', 'I have visited ') + x.map(N).join(' '))}"></label></li>`; }).join('')}</ul>` : `<p class="why" style="margin-top:18px">${t('Wala pang bahay sa listahan. Idagdag ang mga nakatatanda na dinadalaw ninyo.', 'No homes on the list yet. Add the elders your family visits.')}</p>`}
  <div class="row" style="margin-top:16px"><button class="btn" data-addvisit>${IC.plus}${t('Magdagdag sa listahan', 'Add to the list')}</button></div>
  ${sugg.length ? `<div class="grp"><h3>${t('Baka gusto ninyong idagdag', 'You may want to add')}</h3><div class="ppl">${sugg.map(p => `<button class="pc" data-tovisit="${p.id}">${av(p)}<span>+ ${esc(N(p.id))}</span></button>`).join('')}</div></div>` : ''}</div>`;
}

/* what a suggestion would change, in words */
function describe(ops) {
  const fresh = {}; ops.forEach(o => { if (o.t === 'person') fresh[o.id] = { ...(P(o.id) || {}), ...o.d }; }); const nm = i => esc(K.name(fresh[i] || P(i) || S.d.trash[i] || {})), F = { name: t('pangalan', 'name'), nick: t('palayaw', 'nickname'), sex: t('kasarian', 'sex'), born: t('taon ng kapanganakan', 'year of birth'), unsure: t('hindi sigurado ang taon', 'year is a guess'), ord: t('pagkakasunod sa magkakapatid', 'place among siblings'), dead: t('yumao na', 'passed away'), died: t('taon ng pagpanaw', 'year of passing'), town: t('bayan', 'town'), note: t('kuwento', 'story'), photo: t('litrato', 'photo'), visit: t('dalaw sa Pasko', 'Christmas visits') };
  if (ops.length && ops.every(o => o.t === 'person' && Object.keys(o.d).join() === 'ord')) { const i = ops[0].id, at = Object.fromEntries(ops.map(o => [o.id, o.d.ord])); if (!P(i)) return ''; return t('Pagkakasunod ng magkakapatid, panganay muna: ', 'Order of the siblings, eldest first: ') + S.E.line(i).map(x => [x, x in at ? at[x] : P(x).ord || 99]).sort((a, b) => (a[1] || 99) - (b[1] || 99)).map(x => `<strong>${nm(x[0])}</strong>`).join(', '); }
  return ops.map(o => { if (o.t === 'person') { if (!P(o.id)) return o.d.name ? t('Bagong tao: ', 'New person: ') + `<strong>${nm(o.id)}</strong>` : ''; return `<strong>${esc(K.name(P(o.id)))}</strong>: ` + Object.keys(o.d).map(f => F[f] + (o.d[f] && !['photo', 'dead', 'visit', 'sex', 'unsure'].includes(f) ? ` "${esc(clip(String(o.d[f]), 60))}"` : o.d[f] == null ? t(' (aalisin)', ' (removed)') : '')).join(', '); }
    if (o.t === 'link') { const A = nm(o.a), B = nm(o.b); return o.k === 'p' ? t(`${A}, magulang ni ${B}`, `${A}, parent of ${B}`) : o.k === 's' ? t(`${A} at ${B}, ${o.ex ? 'hiwalay na' : 'mag-asawa'}`, `${A} and ${B}, ${o.ex ? 'separated' : 'married'}`) : o.k === 'g' ? t(`${A}, ninong o ninang ni ${B}`, `${A}, godparent of ${B}`) : t(`${A} at ${B}, magkaibigan`, `${A} and ${B}, friends`); }
    if (o.t === 'unlink') { const l = S.d.links[o.id]; return l ? t(`Alisin ang koneksyon nina ${nm(l.a)} at ${nm(l.b)}`, `Remove the connection of ${nm(l.a)} and ${nm(l.b)}`) : ''; }
    return t('Burahin si ', 'Delete ') + nm(o.id); }).filter(Boolean).join('<br>');
}
const ROLE = () => ({ owner: 'Organizer', editor: 'Editor', viewer: t('Miyembro', 'Member') });
const inviteUrl = () => `${C.site}/konekta/app/#join=${S.d.fam.id}.${S.d.fam.invite}`, myUrl = () => `${C.site}/konekta/app/#k=${S.fam.id}.${S.fam.key}`;
function admin(m) {
  const d = S.d, wait = (d.members || []).filter(x => x.status !== 'ok'), ok = (d.members || []).filter(x => x.status === 'ok'), tr = Object.values(d.trash), n = Object.values(d.people).filter(K.known).length;
  m.innerHTML = `<div class="page"><h2>${t('Pamamahala', 'Manage')}</h2><p class="soft">${esc(d.fam.name)} · ${n} ${t('tao', n === 1 ? 'person' : 'people')} · ${t('Access mo: ', 'Your access: ')}${ROLE()[d.me.role]}</p>
  ${wait.length ? `<section class="sec"><h2>${t('Gustong sumali', 'Waiting to join')}</h2><p class="soft">${t('Tanggapin lang ang kilala mo. Hindi pa nila nakikita ang tree.', "Accept only people you know. They can't see the tree yet.")}</p><ul class="list">${wait.map(x => `<li><span class="g"><b>${esc(x.name)}</b><span class="soft sm">${when(x.created)}</span></span><span class="row"><button class="btn" data-mrm="${x.id}">${t('Tanggihan', 'Decline')}</button><button class="btn pri" data-mok="${x.id}">${t('Tanggapin', 'Accept')}</button></span></li>`).join('')}</ul></section>` : ''}
  ${d.sug.length ? `<section class="sec"><h2>${boss() ? t('Mga mungkahing pagbabago', 'Suggested changes') : t('Mga ipinadala mo', 'Changes you sent')}</h2>${boss() ? '' : `<p class="soft">${t('Hinihintay pa ang editor.', 'Waiting for an editor.')}</p>`}<ul class="list">${d.sug.map(s => `<li><span class="g"><span class="soft sm">${esc(s.who)} · ${when(s.created)}</span><br>${describe(s.ops)}${s.ops.filter(o => o.t === 'person' && o.d.photo).map(o => `<br><span class="av" style="--z:72px;margin-top:6px"><img alt="" src="${esc(src(o.d))}"></span>`).join('')}</span>${boss() ? `<span class="row"><button class="btn" data-sno="${s.id}">${t('Huwag', 'Decline')}</button><button class="btn pri" data-sok="${s.id}">${t('Aprubahan', 'Approve')}</button></span>` : ''}</li>`).join('')}</ul></section>` : ''}
  ${boss() ? `<section class="sec"><h2>${t('Mag-imbita ng kamag-anak', 'Invite relatives')}</h2><p class="soft">${d.fam.auto ? t('Makikita agad ng sinumang may link ang tree.', 'Anyone with the link sees the tree right away.') : t('Kailangan mo pa silang tanggapin bago nila makita ang tree, kaya ligtas itong ipadala sa group chat.', 'You still have to accept them before they see the tree, so it is safe to send to a group chat.')}</p><div class="row" style="margin-top:12px"><button class="btn pri" data-share>${t('Ipadala ang link', 'Send the link')}</button><button class="btn" data-copyinv>${t('Kopyahin', 'Copy')}</button>${owner() ? `<button class="txt" data-newinv>${t('Palitan ang link', 'Replace the link')}</button>` : ''}</div>${owner() ? `<label class="ck" style="margin-top:8px"><input type="checkbox" id="auto" ${d.fam.auto ? '' : 'checked'}>${t('Tatanggapin ko muna bago sila makapasok', 'I accept people before they get in')}</label>` : ''}</section>` : ''}
  ${owner() ? `<section class="sec"><h2>${t('Mga kasali', 'Members')}</h2><p class="soft">${t('Magtalaga ng isang editor sa bawat sangay ng pamilya. Ang idadagdag ng miyembro ay dadaan muna sa pag-apruba.', 'Choose one editor for each branch of the family. What members add waits for approval.')}</p><ul class="list">${ok.map(x => `<li>${x.person && P(x.person) ? av(P(x.person)) : av({ name: x.name })}<span class="g"><b>${esc(x.name)}${x.id === d.me.id ? t(' (ikaw)', ' (you)') : ''}</b><span class="soft sm">${t('Huling bukas: ', 'Last opened: ')}${when(x.seen || x.created)}</span></span><select data-role="${x.id}" aria-label="${esc(t('Access ni ', 'Access of ') + x.name)}">${Object.entries(ROLE()).map(([k, v]) => `<option value="${k}" ${k === x.role ? 'selected' : ''}>${v}</option>`).join('')}</select>${x.id === d.me.id ? '' : `<button class="txt" data-mrm="${x.id}">${t('Alisin', 'Remove')}</button>`}</li>`).join('')}</ul></section>` : ''}
  <section class="sec"><h2>${t('Ako', 'Me')}</h2><ul class="list"><li>${me() ? av(P(me())) : ''}<span class="g"><b>${me() ? esc(K.name(P(me()))) : t('Hindi pa napipili', 'Not chosen yet')}</b><span class="soft sm">${t('Dito nakabatay ang "Tito", "Pinsan" at iba pang tawag', 'Terms such as "Uncle" and "Cousin" are based on this')}</span></span><button class="btn" data-iam>${t('Piliin ang sarili', 'Choose yourself')}</button></li><li><span class="g"><b>${t('Buksan sa ibang phone o computer', 'Open on another phone or computer')}</b><span class="soft sm">${t('Para sa iyo lang ang link na ito. Huwag ipamigay.', 'This link is only for you. Do not share it.')}</span></span><button class="btn" data-mylink>${t('Kopyahin ang link ko', 'Copy my link')}</button></li></ul></section>
  ${boss() && tr.length ? `<section class="sec"><h2>${t('Mga binura', 'Deleted people')}</h2><p class="soft">${t('Tuluyang mawawala pagkalipas ng 30 araw.', 'Removed for good after 30 days.')}</p><ul class="list">${tr.map(p => `<li>${av(p)}<b class="g">${esc(K.name(p))}</b><button class="btn" data-back="${p.id}">${t('Ibalik', 'Bring back')}</button></li>`).join('')}</ul></section>` : ''}
  <section class="sec"><h2>${t('Pamilya', 'Family')}</h2><div class="row" style="margin-top:12px">${owner() ? `<button class="btn" data-fname>${t('Palitan ang pangalan', 'Rename')}</button><button class="btn" data-rec>${t('Gumawa ng bagong recovery code', 'Make a new recovery code')}</button>` : ''}${boss() ? `<button class="btn" data-save>${t('Mag-download ng kopya', 'Download a copy')}</button>` : ''}<button class="btn" data-print>${t('I-print ang tree', 'Print the tree')}</button></div>
  <ul class="list">${S.fams.filter(f => f !== S.fam).map(f => `<li><b class="g">${esc(f.name || t('Ibang pamilya', 'Another family'))}</b><button class="btn" data-fam="${f.id}">${t('Buksan', 'Open')}</button></li>`).join('')}<li><span class="g">${t('Sumali o gumawa ng ibang family tree', 'Join or make another family tree')}</span><button class="btn" data-other>${t('Magpatuloy', 'Continue')}</button></li></ul>
  <div class="row" style="margin-top:14px"><button class="txt" data-leave>${t('Umalis sa pamilyang ito', 'Leave this family')}</button>${owner() ? `<button class="txt" style="color:var(--bad)" data-kill>${t('Burahin ang buong family tree', 'Delete the whole family tree')}</button>` : ''}</div></section>
  <p class="soft sm" style="margin-top:34px">${t('Gawa ng', 'Made by')} <a href="https://dunong.org">Dunong</a> · <a href="/konekta/privacy/">Privacy</a> · <a href="/konekta/guides/${K.lang === 'en' ? 'en/' : ''}">${t('Mga gabay', 'Guides')}</a></p></div>`;
}

/* ---------- getting in ---------- */
function waiting(m) { m.innerHTML = `<div class="start"><h1 style="font-size:28px">${S.wait.off ? t('Walang koneksyon', 'No connection') : t('Hinihintay ang organizer', 'Waiting for the organizer')}</h1><p style="margin-top:10px">${S.wait.off ? t('Hindi mabuksan ang tree. Tingnan ang internet mo.', "The tree can't be opened. Check your internet.") : t(`Naipadala na ang hiling mo, ${esc(S.wait.me.name)}. Kapag tinanggap ka ng organizer, bubukas dito ang family tree. I-message mo siya para mas mabilis.`, `Your request has been sent, ${esc(S.wait.me.name)}. The family tree opens here once the organizer accepts you. Message them to speed it up.`)}</p><div class="row" style="margin-top:20px"><button class="btn pri" data-again>${t('Tingnan ulit', 'Check again')}</button></div></div>`; }
function start(m) {
  m.innerHTML = `<div class="start"><h1 style="font-size:30px">${t('Buksan ang family tree ninyo', 'Open your family tree')}</h1><p style="margin-top:8px" class="soft">${t('Walang password. Link lang ang kailangan.', 'No passwords. You only need a link.')}</p>
  <form class="opt" data-f="link"><h2>${t('May link ako', 'I have a link')}</h2><label class="f">${t('I-paste ang link mula sa kamag-anak mo', 'Paste the link from your relative')}<input type="text" id="sl" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${C.site.replace('https://', '')}/konekta/app/#…"></label><p class="err" role="alert"></p><div><button class="btn pri">${t('Buksan', 'Open')}</button></div></form>
  <div class="opt"><h2>${t('Bagong family tree', 'New family tree')}</h2><div class="row"><button class="btn" data-new>${t('Gumawa ng bago', 'Make a new one')}</button><a class="btn" href="/konekta/app/#demo">${t('Subukan ang sample', 'Try the sample')}</a></div></div>
  <form class="opt" data-f="rec"><h2>${t('Nawala ang organizer link ko', 'I lost my organizer link')}</h2><label class="f">Recovery code<input type="text" id="sr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="xxxx-xxxx-xxxx-xxxx"></label><p class="err" role="alert"></p><div><button class="btn">${t('Ibalik ang access', 'Get access back')}</button></div></form></div>`;
  $$('form', m).forEach(f => f.onsubmit = async e => { e.preventDefault(); const er = $('.err', f); er.textContent = '';
    if (f.dataset.f === 'link') { const h = /#(join|k)=[a-z0-9]+\.[a-z0-9]+/.exec($('#sl', f).value); if (!h) return er.textContent = t('Hindi ito link ng Konekta. Kopyahin ulit nang buo.', "This isn't a Konekta link. Copy the whole link again."); hash(h[0]); }
    else try { const r = await call('/api/recover', { rec: $('#sr', f).value }, { open: 1 }); open({ id: r.fam, key: r.key }); showRec(r.rec); } catch (x) { er.textContent = says(x); } });
}
const pretty = r => r.replace(/(.{4})(?=.)/g, '$1-');
const showRec = rec => dialog(t('Itago ang recovery code', 'Keep your recovery code'), `<p>${t('Kapag nawala ang phone mo, ito lang ang makakapagbalik ng access mo bilang organizer. Isulat sa papel o i-save sa ligtas na lugar.', 'If you lose your phone, this is the only way to get back in as organizer. Write it down or save it somewhere safe.')}</p><p class="code">${pretty(rec)}</p>`, `<button class="btn" data-c>${t('Kopyahin', 'Copy')}</button><button class="btn pri" data-y>${t('Naitago ko na', 'I have saved it')}</button>`, (d, c) => { $('[data-c]', d).onclick = () => copy('Konekta recovery code: ' + pretty(rec)); $('[data-y]', d).onclick = () => c(1); });
async function create() {
  let st; try { st = await call('/api/status', null, { open: 1 }); } catch (e) {
    if (await dialog(t('Hindi pa mabuksan', 'Not available right now'), `<p>${t('Hindi pa makagawa ng bagong family tree sa ngayon. Tingnan ang internet mo, o subukan muna ang sample.', "New family trees can't be made right now. Check your internet, or try the sample first.")}</p>`, `<button class="btn pri" data-y>${t('Subukan ang sample', 'Try the sample')}</button>`, (d, c) => $('[data-y]', d).onclick = () => c(1))) location.hash = 'demo';
    return;
  }
  const r = await dialog(t('Bagong family tree', 'New family tree'), `<label class="f">${t('Pangalan ng pamilya', 'Family name')}<input type="text" id="nf" maxlength="60" placeholder="${t('Pamilya Reyes', 'Reyes Family')}"></label><label class="f">${t('Buong pangalan mo', 'Your full name')}<input type="text" id="nn" maxlength="80" autocomplete="name"></label><fieldset><legend>${t('Kasarian', 'Sex')}</legend><div class="rad"><label><input type="radio" name="ns" value="f">${t('Babae', 'Female')}</label><label><input type="radio" name="ns" value="m">${t('Lalaki', 'Male')}</label></div></fieldset>${st.open ? '' : `<label class="f">${t('Code', 'Code')}<input type="text" id="nc" autocomplete="off" autocapitalize="off"><small>${t('Sinusubukan pa ang Konekta, kaya kailangan muna ng code mula sa Dunong.', 'Konekta is still being tested, so you need a code from Dunong for now.')}</small></label>`}<p class="err" role="alert"></p>`, `<button class="btn pri" data-y>${t('Gumawa', 'Create')}</button>`, (d, close) => { $('[data-y]', d).onclick = async e => { const er = $('.err', d), sex = ($('[name=ns]:checked', d) || {}).value; er.textContent = ''; if (!$('#nf', d).value.trim() || !$('#nn', d).value.trim() || !sex) return er.textContent = t('Kumpletuhin ang lahat.', 'Please fill in everything.'); e.target.disabled = true; try { close(await call('/api/families', { family: $('#nf', d).value, name: $('#nn', d).value, sex, code: $('#nc', d) ? $('#nc', d).value : '' }, { open: 1 })); } catch (x) { e.target.disabled = false; er.textContent = says(x); } }; });
  if (!r) return; S.tab = 'home'; open({ id: r.fam, key: r.key }); await showRec(r.rec);
}
async function join(fam, invite) {
  if (S.fams.some(f => f.id === fam)) return open(S.fams.find(f => f.id === fam));
  const r = await dialog(t('Sumali sa family tree', 'Join the family tree'), `<p>${t('Inimbitahan ka ng kamag-anak mo. Ilagay ang buong pangalan mo para makilala ka ng organizer.', 'A relative invited you. Enter your full name so the organizer knows who you are.')}</p><label class="f">${t('Buong pangalan mo', 'Your full name')}<input type="text" id="jn" maxlength="80" autocomplete="name"></label><p class="err" role="alert"></p>`, `<button class="btn pri" data-y>${t('Sumali', 'Join')}</button>`, (d, close) => { const go = async () => { const b = $('[data-y]', d); b.disabled = true; try { close(await call('/api/join', { fam, invite, name: $('#jn', d).value }, { open: 1 })); } catch (x) { b.disabled = false; $('.err', d).textContent = says(x); } }; $('[data-y]', d).onclick = go; $('#jn', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; });
  if (r) open({ id: fam, key: r.key });
}
/* links carry their key after the #, which browsers never send to a server; it is taken off the address right away */
function hash(h) {
  h = h || location.hash; const m = /^#(join|k)=([a-z0-9]{10})\.([a-z0-9]+)$/.exec(h);
  if (m || h === '#new') history.replaceState(null, '', '/konekta/app/');
  if (m) { if (m[1] === 'k') open({ id: m[2], key: m[3] }); else { if (!S.fam) render(); join(m[2], m[3]); } return true; }
  if (h === '#demo') { S.tab = 'home'; open({ id: 'demo' }); take(window.KinDemo()); render(); return true; }
  if (h === '#new') { if (demo()) { S.fam = S.d = null; } if (!S.fam) render(); create(); return true; }
  return false;
}
async function iam() { const i = await pick(t('Sino ka sa tree?', 'Who are you in the tree?')); if (!i) return; S.d.me.person = i; S.sel = i; S.a = i; S.root = ''; S.pan = null; render(); if (!demo()) send('/api/me', { person: i }); }

/* ---------- taps ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-visit]'); if (!b || b.closest('dialog') && !b.dataset.go) return; const x = b.dataset, has = k => k in x;
  if (has('lang')) { K.lang = x.lang; langKey(x.lang); S.pan && (S.pan.key = S.pan.key); render(); card0 && card0.draw(); }
  else if (has('tab')) { S.tab = x.tab; render(); scrollTo(0, 0); }
  else if (has('go')) select(x.go, 1);
  else if (has('view')) { S.view = x.view; store.set('view', x.view); S.pan = null; render(); }
  else if (has('on')) { S.on[x.on] = S.on[x.on] ? 0 : 1; b.setAttribute('aria-pressed', !!S.on[x.on]); drawHome(); side(); }
  else if (has('z')) { const el = $('#stage'); x.z === 'fit' ? el._pz.fit(el._b) : el._pz.zoom(+x.z); }
  else if (has('find')) { const i = await pick(t('Hanapin', 'Find')); if (i) select(i, 1); }
  else if (has('add')) addTo(S.sel); else if (has('edit')) editPerson(S.sel); else if (has('photo')) setPhoto(S.sel);
  else if (has('order')) orderList(S.sel);
  else if (has('how')) { S.a = me(); S.b = S.sel; S.tab = 'how'; render(); scrollTo(0, 0); }
  else if (has('iam')) iam();
  else if (has('pick')) { const i = await pick(t('Pumili ng tao', 'Choose a person')); if (i) { S[x.pick] = i; render(); } }
  else if (demo() && ['mok', 'mrm', 'sok', 'sno', 'share', 'copyinv', 'newinv', 'mylink', 'fname', 'rec', 'leave', 'kill', ...(window.KONEKTA_PREVIEW ? ['other', 'print', 'save'] : [])].some(has)) {
    const D = S.d; if (has('mok')) D.members.find(m => m.id === x.mok).status = 'ok'; else if (has('mrm')) D.members = D.members.filter(m => m.id !== x.mrm); else if (has('sok') || has('sno')) { const s = D.sug.find(s => s.id === (x.sok || x.sno)); D.sug = D.sug.filter(z => z !== s); if (has('sok')) K.apply(D, s.ops); fresh(); } else return toast(t('Gumagana ito sa totoong family tree.', 'This works in a real family tree.')); render(); }
  else if (has('addvisit')) { const i = await pick(t('Sino ang dinadalaw ninyo?', 'Who does your family visit?')); if (i) act([{ t: 'person', id: i, d: { visit: 1 } }], t('Naidagdag sa listahan.', 'Added to the list.')); }
  else if (has('tovisit')) act([{ t: 'person', id: x.tovisit, d: { visit: 1 } }], t('Naidagdag sa listahan.', 'Added to the list.'));
  else if (has('new')) create(); else if (has('again')) { S.wait = null; await pull(); }
  else if (has('other')) { S.fam = S.d = null; if (location.hash) history.replaceState(null, '', '/konekta/app/'); render(); scrollTo(0, 0); }
  else if (has('fam')) { S.tab = 'home'; open(S.fams.find(f => f.id === x.fam)); }
  else if (has('print')) { S.view = 'tree'; S.tab = 'home'; S.pan = null; render(); const el = $('#stage'); el._pz.fit(el._b, 1); setTimeout(print, 500); }
  else if (has('save')) { const f = new Blob([JSON.stringify({ family: S.d.fam.name, saved: new Date().toISOString(), people: Object.values(S.d.people), links: Object.values(S.d.links) }, null, 1)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = 'konekta.json'; a.click(); }
  else if (has('back')) act([{ t: 'restore', id: x.back }], t('Naibalik.', 'Brought back.'));
  else if (has('mok')) send('/api/member/' + x.mok, { ok: 1 }, t('Tinanggap.', 'Accepted.'));
  else if (has('mrm')) { const w = S.d.members.find(m => m.id === x.mrm); if (await ask(t('Alisin?', 'Remove?'), t(`Hindi na mabubuksan ni <b>${esc(w.name)}</b> ang family tree.`, `<b>${esc(w.name)}</b> will no longer be able to open the family tree.`), t('Alisin', 'Remove'), 1)) send('/api/member/' + x.mrm, { remove: 1 }, t('Naalis.', 'Removed.')); }
  else if (has('sok')) { b.disabled = true; send('/api/suggest/' + x.sok, { ok: 1 }, t('Naaprubahan.', 'Approved.')); } else if (has('sno')) { b.disabled = true; send('/api/suggest/' + x.sno, { ok: 0 }, t('Hindi itinuloy.', 'Declined.')); }
  else if (has('share') || has('copyinv')) { const m = t(`Sumali sa family tree natin, ${S.d.fam.name}! Pindutin ang link at ilagay ang buong pangalan mo:`, `Join our family tree, ${S.d.fam.name}! Open the link and enter your full name:`); has('share') ? share(m, inviteUrl()) : copy(m + '\n' + inviteUrl()); }
  else if (has('newinv')) { if (await ask(t('Palitan ang link?', 'Replace the link?'), t('Hindi na gagana ang lumang link. Hindi maaapektuhan ang mga kasali na.', "The old link stops working. People who already joined aren't affected."), t('Palitan', 'Replace'))) send('/api/family', { invite: 1 }, t('May bagong link na.', 'New link ready.')); }
  else if (has('mylink')) copy(myUrl(), t('Nakopya. Para sa iyo lang ito.', 'Copied. This is only for you.'));
  else if (has('fname')) { const n = await dialog(t('Pangalan ng pamilya', 'Family name'), `<input type="text" id="fx" maxlength="60" value="${esc(S.d.fam.name)}" aria-label="${t('Pangalan ng pamilya', 'Family name')}">`, `<button class="btn pri" data-y>${t('I-save', 'Save')}</button>`, (d, c) => $('[data-y]', d).onclick = () => c($('#fx', d).value.trim())); if (n) send('/api/family', { name: n }, t('Na-save.', 'Saved.')); }
  else if (has('rec')) { if (await ask(t('Bagong recovery code?', 'New recovery code?'), t('Hindi na gagana ang lumang code.', 'The old code stops working.'), t('Gumawa', 'Make it'))) { const r = await send('/api/family', { rec: 1 }); if (r) showRec(r.rec); } }
  else if (has('leave')) { if (await ask(t('Umalis?', 'Leave?'), t('Kailangan mo ulit ng imbitasyon para makabalik.', 'You will need a new invitation to come back.'), t('Umalis', 'Leave'), 1)) { try { await call('/api/leave', {}); drop(); } catch (z) { toast(says(z)); } } }
  else if (has('kill')) { const n = await dialog(t('Burahin ang buong family tree', 'Delete the whole family tree'), `<p>${t('Mabubura agad ang lahat ng tao, litrato at koneksyon para sa lahat. Hindi na ito maibabalik.', 'Every person, photo and connection is deleted right away, for everyone. This cannot be undone.')}</p><label class="f">${t('I-type ang pangalan ng pamilya: ', 'Type the family name: ')}${esc(S.d.fam.name)}<input type="text" id="kx" autocomplete="off"></label>`, `<button class="btn bad" data-y>${t('Burahin lahat', 'Delete everything')}</button>`, (d, c) => $('[data-y]', d).onclick = () => c($('#kx', d).value.trim() || ' ')); if (n) try { await call('/api/family', { confirm: n }, { method: 'DELETE' }); drop(); toast(t('Nabura na.', 'Deleted.')); } catch (z) { toast(says(z)); } }
});
function drop() { store.set('t.' + S.fam.id); S.fams = S.fams.filter(f => f !== S.fam); saveFams(); S.fam = S.d = null; S.fams[0] ? open(S.fams[0]) : render(); }
document.addEventListener('change', e => {
  const x = e.target.dataset;
  if (x.visit) { const on = e.target.checked, D = S.d, h = houses().find(h => h[0] === x.visit) || [x.visit], had = h.filter(i => D.visits.some(v => v[0] === i && v[1] === D.me.id)); D.visits = D.visits.filter(v => !(h.includes(v[0]) && v[1] === D.me.id)); if (on) D.visits.push([x.visit, D.me.id, D.me.name]); render(); if (!demo()) (on ? [x.visit] : had).forEach(i => send('/api/visit', { person: i, on: +on })); }
  else if (x.role) demo() ? (S.d.members.find(m => m.id === x.role).role = e.target.value) : send('/api/member/' + x.role, { role: e.target.value }, t('Na-save.', 'Saved.'));
  else if (e.target.id === 'auto') demo() ? (S.d.fam.auto = +!e.target.checked, render()) : send('/api/family', { auto: +!e.target.checked }, t('Na-save.', 'Saved.'));
});

/* ---------- begin ---------- */
let card0 = null;
addEventListener('hashchange', () => hash()); document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(1); });
setInterval(() => { if (!document.hidden) pull(1); }, 45000); setInterval(() => { if (!document.hidden && S.wait && !S.wait.off) pull(1); }, 8000);
if (!hash(window.KONEKTA_PREVIEW && '#demo')) { if (S.fams[0]) open(S.fams[0]); else render(); }
if (window.DunongInstall && $('#install')) card0 = DunongInstall({ box: $('#install'), app: 'Konekta', icon: '/konekta/assets/icon-192.png', key: 'konekta', lang: () => K.lang, why: { tl: 'Buksan ang family tree sa isang tap.', en: 'Open your family tree in one tap.' }, iosNote: { tl: 'Pagkatapos, kopyahin ang link mo sa Pamamahala at i-paste sa bagong app.', en: 'Then copy your link from Manage and paste it in the new app.' }, when: () => !!S.d && !demo(), link: () => S.fam && S.fam.key ? myUrl() : location.href });
if (card0) { card0.draw(); setTimeout(() => card0.draw(), 4000); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/konekta/app/sw.js').catch(() => {});
})();
