/* Akay — memorial card: a quiet picture the family can post or send, with the page link.
   It never shows the abuloy or the GCash/Maya QR; those stay on the page.
   Made by Dunong (https://dunong.org). */
(function () {
  var D = window.Dm;
  if (!D) return;
  /* words in the family's chosen language (Tagalog if the language helper is missing) */
  var TT = function (tl, en) { return D.t ? D.t(tl, en) : tl; };
  var W = 1080, H = 1350;
  var MON_TL = ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre'];
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var THEMES = {
    dark: { bg1: '#221f19', bg2: '#141210', ink: '#f4eddc', soft: '#cbbfa5', gold: '#cdae62', line: 'rgba(205,174,98,.55)', ph: '#2d2920' },
    light: { bg1: '#fdfaf3', bg2: '#f2ead8', ink: '#2b2414', soft: '#6a5f4b', gold: '#94742b', line: 'rgba(148,116,43,.5)', ph: '#efe5cc' },
    /* Asul: deep night blue and silver, a candle on top and a few quiet stars */
    navy: { bg1: '#1f2c45', bg2: '#0f1626', ink: '#eef2f8', soft: '#b3bfd3', gold: '#cfd8e6', line: 'rgba(207,216,230,.45)', ph: '#26344f', orn: 'candle', stars: true },
    /* Krus: warm cream and sage green, a cross on top and leaves in the corners */
    sage: { bg1: '#fbfaf4', bg2: '#e9ecdc', ink: '#26301f', soft: '#5d6852', gold: '#5f7a4e', line: 'rgba(95,122,78,.45)', ph: '#e1e6d2', orn: 'cross', leaves: true },
    /* Larawan: the photo across the top, fading into a dark band with the name */
    photo: { bg1: '#15130f', bg2: '#12100d', ink: '#f6efde', soft: '#cdc2a8', gold: '#d4b46a', line: 'rgba(212,180,106,.55)', ph: '#2b2720', layout: 'photo', fade: 'rgba(18,16,13,0)', fadeMid: 'rgba(18,16,13,.55)' }
  };
  var SERIF = '"Cormorant Garamond", Georgia, "Noto Serif", "Times New Roman", serif';
  var SANS = 'Outfit, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function p(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3], w: new Date(+m[1], +m[2] - 1, +m[3]).getDay() } : null; }
  function longDate(iso, withDay) { return p(iso) ? D.fmtDate(iso, withDay) : ''; }
  function range(a, b) {
    var MON = D.lang === 'en' ? MON_EN : MON_TL;
    var x = p(a), y = p(b); if (!x) return ''; if (!y || a === b) return longDate(a, true);
    if (x.y === y.y && x.m === y.m) return MON[x.m] + ' ' + x.d + '–' + y.d + ', ' + x.y;
    if (x.y === y.y) return MON[x.m] + ' ' + x.d + ' – ' + MON[y.m] + ' ' + y.d + ', ' + x.y;
    return longDate(a) + ' – ' + longDate(b);
  }

  /* what the card says about the wake, from the page's schedule */
  D.cardDetails = function (o) {
    var out = [], sched = (o.sched || []).slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
    if (o.status === 'memorial') {
      var it = sched.filter(function (r) { return r.kind === 'interment'; })[0];
      var day = (it && it.date) || o.interred;
      if (day) out.push({ k: TT('Inihatid sa huling hantungan', 'Laid to rest'), v: [longDate(day, true)].concat(it && it.place ? [it.place] : []) });
      out.push({ k: '', v: [TT('Maraming salamat sa inyong pakikiramay at panalangin.', 'Thank you so much for your condolences and prayers.')] });
      return out;
    }
    var wake = sched.filter(function (r) { return r.kind === 'lamay' || r.kind === 'last'; });
    var inter = sched.filter(function (r) { return r.kind === 'interment'; })[0];
    if (wake.length) {
      var times = wake.map(function (r) { return r.time || ''; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
      var t = times.length === 1 && times[0] ? D.fmtTime(times[0]) : '';
      var v = [];
      if (wake.length === 1 && !inter) v.push(TT('Mula ', 'From ') + longDate(wake[0].date, true) + (t ? ', ' + t : ''));
      else v.push(range(wake[0].date, wake[wake.length - 1].date) + (t ? (wake.length > 1 ? TT(' · gabi-gabi, ', ' · nightly, ') : ' · ') + t : ''));
      if (o.addr) v.push(o.addr);
      out.push({ k: TT('Lamay', 'Wake'), v: v });
    } else if (o.addr) out.push({ k: TT('Lamay', 'Wake'), v: [o.addr] });
    sched.filter(function (r) { return r.kind === 'prayer'; }).slice(0, 1).forEach(function (r) {
      /* "Service/Mass bago ang libing: 8 AM, St. John Parish" shows only what the family typed; a title Akay wrote is shown in the chosen language */
      var tt = String(r.title || ''), rest = tt.replace(/^Service\/Mass( bago ang libing| before the burial)?:\s*/i, '');
      if (rest === tt && D.schedTitle) rest = D.schedTitle(tt);
      out.push({ k: TT('Misa / Service', 'Mass / Service'), v: [rest + (r.time ? ' · ' + D.fmtTime(r.time) : '')].filter(Boolean) });
    });
    if (inter) out.push({ k: TT('Libing', 'Burial'), v: [longDate(inter.date, true) + (inter.time ? ' · ' + D.fmtTime(inter.time) : '')].concat(inter.place ? [inter.place] : []) });
    return out;
  };

  /* ---- loaders ---- */
  var fontP = null;
  function fonts() {
    if (fontP) return fontP;
    if (!document.querySelector('link[data-card-font]')) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.setAttribute('data-card-font', '');
      l.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&display=swap';
      document.head.appendChild(l);
    }
    var all = document.fonts ? Promise.all(['600 80px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"', '500 30px Outfit', '600 30px Outfit'].map(function (f) { return document.fonts.load(f).catch(function () {}); })) : Promise.resolve();
    fontP = Promise.race([all, new Promise(function (r) { setTimeout(r, 3500); })]);
    return fontP;
  }
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    return new Promise(function (res) {
      var im = new Image(); if (!/^(blob|data):/.test(src)) im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src;
      setTimeout(function () { res(null); }, 12000);
    });
  }
  var qrP = null;
  function qrLib() {
    if (window.qrcode) return Promise.resolve();
    if (qrP) return qrP;
    qrP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = '/assets/qrcode.min.js'; s.onload = res; s.onerror = function () { qrP = null; rej(new Error(TT('Hindi ma-load ang QR.', "Can't load the QR."))); }; document.head.appendChild(s); });
    return qrP;
  }

  /* ---- drawing helpers ---- */
  function wrap(x, text, maxW, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } });
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) { lines = lines.slice(0, maxLines); var last = lines[maxLines - 1]; while (last && x.measureText(last + '…').width > maxW) last = last.slice(0, -1); lines[maxLines - 1] = last.replace(/[\s,·]+$/, '') + '…'; }
    return lines;
  }
  function spaced(x, text, cx, y, gap) {
    var chars = text.split(''), w = chars.reduce(function (s, c) { return s + x.measureText(c).width + gap; }, -gap), sx = cx - w / 2;
    x.textAlign = 'left'; chars.forEach(function (c) { x.fillText(c, sx, y); sx += x.measureText(c).width + gap; }); x.textAlign = 'center';
  }
  function flower(x, cx, cy, r, col, lw) {
    x.save(); x.translate(cx, cy); x.strokeStyle = col; x.lineWidth = lw;
    for (var i = 0; i < 8; i++) { x.save(); x.rotate(i * Math.PI / 4); x.beginPath(); x.ellipse(0, -r * .55, r * .2, r * .45, 0, 0, Math.PI * 2); x.stroke(); x.restore(); }
    x.beginPath(); x.arc(0, 0, r * .14, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.restore();
  }
  function candle(x, cx, cy, s, col) {
    x.save(); x.translate(cx, cy);
    var glow = x.createRadialGradient(0, -s * .55, 2, 0, -s * .55, s * .9); glow.addColorStop(0, 'rgba(255,214,140,.45)'); glow.addColorStop(1, 'rgba(255,214,140,0)');
    x.fillStyle = glow; x.beginPath(); x.arc(0, -s * .55, s * .9, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#f3c873'; x.beginPath(); x.moveTo(0, -s * 1.02); x.bezierCurveTo(s * .2, -s * .72, s * .16, -s * .42, 0, -s * .36); x.bezierCurveTo(-s * .16, -s * .42, -s * .2, -s * .72, 0, -s * 1.02); x.fill();
    x.strokeStyle = col; x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, -s * .36); x.lineTo(0, -s * .26); x.stroke();
    x.strokeRect(-s * .17, -s * .26, s * .34, s * .86);
    x.beginPath(); x.moveTo(-s * .42, s * .6); x.lineTo(s * .42, s * .6); x.stroke();
    x.restore();
  }
  function cross(x, cx, cy, s, col, lw) {
    var a = s * .13, top = -s, bot = s, arm = s * .62, ay = -s * .35;
    x.save(); x.translate(cx, cy); x.strokeStyle = col; x.lineWidth = lw; x.beginPath();
    x.moveTo(-a, top); x.lineTo(a, top); x.lineTo(a, ay - a); x.lineTo(arm, ay - a); x.lineTo(arm, ay + a); x.lineTo(a, ay + a); x.lineTo(a, bot);
    x.lineTo(-a, bot); x.lineTo(-a, ay + a); x.lineTo(-arm, ay + a); x.lineTo(-arm, ay - a); x.lineTo(-a, ay - a); x.closePath(); x.stroke();
    x.globalAlpha = .5; x.lineWidth = lw * .6; x.beginPath(); x.moveTo(-s * .9, bot + 10); x.lineTo(s * .9, bot + 10); x.stroke();
    x.restore();
  }
  /* a curved stem with leaves, for the corners of the Krus card */
  function sprig(x, x0, y0, rot, len, col) {
    x.save(); x.translate(x0, y0); x.rotate(rot); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * .5, len * .12, len, 0); x.stroke();
    for (var i = 1; i <= 5; i++) {
      var t = i / 6, px = len * t, py = len * .12 * 2 * t * (1 - t), sz = 15 * (1 - t * .45);
      [-1, 1].forEach(function (sd) { x.save(); x.translate(px, py); x.rotate(sd * .75 + .15); x.globalAlpha = .75; x.beginPath(); x.ellipse(sz * .9, 0, sz, sz * .38, 0, 0, Math.PI * 2); x.fill(); x.restore(); });
    }
    x.restore();
  }
  function stars(x, col) {
    var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    x.save(); x.fillStyle = col;
    for (var i = 0; i < 46; i++) { var sx = 70 + rnd() * (W - 140), sy = 70 + rnd() * 330, r = .8 + rnd() * 1.9; if (Math.abs(sx - W / 2) < 110 && sy < 230) continue; x.globalAlpha = .25 + rnd() * .5; x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill(); }
    x.restore();
  }
  function frame(x, T) { x.strokeStyle = T.line; x.lineWidth = 3; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 1.2; x.strokeRect(50, 50, W - 100, H - 100); }
  function rule(x, cx, y, half, col) {
    x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.moveTo(cx - half, y); x.lineTo(cx - 16, y); x.moveTo(cx + 16, y); x.lineTo(cx + half, y); x.stroke();
    x.save(); x.translate(cx, y); x.rotate(Math.PI / 4); x.fillStyle = col; x.fillRect(-5, -5, 10, 10); x.restore();
  }
  /* width of the photo for each shape, as a share of its height */
  var SHAPES = { circle: 1, oval: .8, arch: .8, square: 1 };
  function shapePath(x, k, cx, cy, w, h, g) {
    var l = cx - w / 2 - g, r = cx + w / 2 + g, t = cy - h / 2 - g, b = cy + h / 2 + g;
    x.beginPath();
    if (k === 'oval') x.ellipse(cx, cy, w / 2 + g, h / 2 + g, 0, 0, Math.PI * 2);
    else if (k === 'arch') { var rr = w / 2 + g; x.moveTo(l, b); x.lineTo(l, t + rr); x.arc(cx, t + rr, rr, Math.PI, 0); x.lineTo(r, b); }
    else if (k === 'square') { var q = 22 + g * .6; x.moveTo(l + q, t); x.arcTo(r, t, r, b, q); x.arcTo(r, b, l, b, q); x.arcTo(l, b, l, t, q); x.arcTo(l, t, r, t, q); }
    else x.arc(cx, cy, w / 2 + g, 0, Math.PI * 2);
    x.closePath();
  }
  function shortUrl(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); }

  /* Draws the card. o: {name,nick,born,died,photo (image url or blob url),status,sched,addr,interred,url}; opt: {theme, qr} */
  D.memorialCard = function (o, opt) {
    opt = opt || {};
    var T = THEMES[opt.theme] || THEMES.dark;
    return Promise.all([fonts(), loadImg(opt.photoSet || o.photo), opt.qr ? qrLib().catch(function () { return null; }) : null]).then(function (r) {
      var photo = r[1], c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d'), cx = W / 2, PAD = 96, maxW = W - PAD * 2;
      x.textAlign = 'center'; x.textBaseline = 'alphabetic';

      /* background and frame */
      var g = x.createRadialGradient(cx, H * .36, 80, cx, H * .5, H * .85); g.addColorStop(0, T.bg1); g.addColorStop(1, T.bg2);
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      var PL = T.layout === 'photo';
      if (!PL) frame(x, T);
      if (T.stars) stars(x, T.gold);
      if (T.leaves) { sprig(x, 62, 62, Math.PI / 4, 150, T.gold); sprig(x, W - 62, 62, Math.PI * 3 / 4, 150, T.gold); sprig(x, 62, H - 62, -Math.PI / 4, 150, T.gold); if (!opt.qr) sprig(x, W - 62, H - 62, -Math.PI * 3 / 4, 150, T.gold); }

      /* the middle: drawn once without ink to measure, then for real at the size that fits */
      var details = D.cardDetails(o), mem = o.status === 'memorial';
      var footH = opt.qr ? 262 : 160, fy = H - 72 - footH;
      function body(ph, nameSize, detSize, ink) {
        var y = 92, nameMax = nameLinesMax;
        if (PL) {
          /* Larawan: the photo fills the top, fading into the band where the name sits */
          var bandH = ph + 220;
          if (ink) {
            x.save(); x.beginPath(); x.rect(0, 0, W, bandH); x.clip();
            if (photo) { var iw0 = photo.naturalWidth, ih0 = photo.naturalHeight, k0 = Math.max(W / iw0, bandH / ih0), dw0 = iw0 * k0, dh0 = ih0 * k0; x.drawImage(photo, (W - dw0) / 2, -(dh0 - bandH) * (opt.photoSet ? .5 : .3), dw0, dh0); }
            else { x.fillStyle = T.ph; x.fillRect(0, 0, W, bandH); flower(x, cx, bandH * .45, 110, T.gold, 3); }
            var fg = x.createLinearGradient(0, bandH * .3, 0, bandH); fg.addColorStop(0, T.fade); fg.addColorStop(.6, T.fadeMid); fg.addColorStop(1, T.bg2);
            x.fillStyle = fg; x.fillRect(0, bandH * .3, W, bandH * .7 + 1); x.restore();
            x.fillStyle = T.gold; x.font = '600 25px ' + SANS; spaced(x, TT('SA MAPAGMAHAL NA ALAALA', 'IN LOVING MEMORY'), cx, bandH - 14, 5);
          }
          y = bandH + 6;
        } else {
        if (ink) { if (T.orn === 'candle') candle(x, cx, y + 40, 52, T.gold); else if (T.orn === 'cross') cross(x, cx, y + 34, 42, T.gold, 2.4); else flower(x, cx, y + 36, 38, T.gold, 2.2); }
        y += 112;
        if (ink) { x.fillStyle = T.gold; x.font = '600 25px ' + SANS; spaced(x, TT('SA MAPAGMAHAL NA ALAALA', 'IN LOVING MEMORY'), cx, y, 5); }
        y += 34;
        /* portrait: the shape the family chose (circle, oval, arch or square) */
        var pr = ph / 2, pcy = y + 20 + pr, shape = SHAPES[opt.shape] ? opt.shape : 'circle', pw = ph * SHAPES[shape];
        if (ink) {
          x.save(); shapePath(x, shape, cx, pcy, pw, ph, 0);
          if (photo) {
            x.clip(); var iw = photo.naturalWidth, ih = photo.naturalHeight, k = Math.max(pw / iw, ph / ih), dw = iw * k, dh = ih * k;
            /* a photo arranged for the card is already cut to this shape: center it; otherwise keep faces up a little */
            x.drawImage(photo, cx - dw / 2, pcy - pr - (dh - ph) * (opt.photoSet ? .5 : .3), dw, dh);
          } else { x.fillStyle = T.ph; x.fill(); }
          x.restore();
          if (!photo) flower(x, cx, pcy, Math.min(pw, ph) / 2 * .62, T.gold, 3);
          x.strokeStyle = T.gold; x.lineWidth = 5; shapePath(x, shape, cx, pcy, pw, ph, 10); x.stroke();
          x.lineWidth = 1.5; shapePath(x, shape, cx, pcy, pw, ph, 20); x.stroke();
        }
        y = pcy + pr + 20 + 22;
        }
        /* name, nickname, dates */
        x.font = '600 ' + nameSize + 'px ' + SERIF;
        var nl = wrap(x, o.name, maxW, nameMax);
        nl.forEach(function (l) { y += nameSize; if (ink) { x.fillStyle = T.ink; x.fillText(l, cx, y); } y += nameSize * .05; });
        if (o.nick) { y += 46; if (ink) { x.fillStyle = T.soft; x.font = 'italic 500 40px ' + SERIF; x.fillText('“' + o.nick + '”', cx, y); } }
        y += 52; if (ink) { x.fillStyle = T.soft; x.font = '400 32px ' + SANS; x.fillText((o.born ? longDate(o.born) + '  –  ' : '') + longDate(o.died), cx, y); }
        y += 34; if (ink) rule(x, cx, y, 200, T.gold); y += 10;
        /* wake details */
        details.forEach(function (d) {
          if (d.k) { y += 36; if (ink) { x.fillStyle = T.gold; x.font = '600 23px ' + SANS; spaced(x, d.k.toUpperCase(), cx, y, 4); } y += 4; }
          x.font = d.k ? '400 ' + detSize + 'px ' + SANS : 'italic 500 ' + (detSize + 6) + 'px ' + SERIF;
          var lines = d.v.reduce(function (a, v) { return a.concat(wrap(x, v, maxW - 20, 2)); }, []);
          lines.forEach(function (l) { y += detSize * 1.3; if (ink) { x.fillStyle = d.k ? T.ink : T.soft; x.fillText(l, cx, y); } });
          y += 12;
        });
        return y;
      }
      /* the name is never cut: shrink it to two lines, or let it take three */
      var nameSize = 86, nameLinesMax = 2; x.font = '600 ' + nameSize + 'px ' + SERIF;
      while (nameSize > 56 && wrap(x, o.name, maxW).length > 2) { nameSize -= 4; x.font = '600 ' + nameSize + 'px ' + SERIF; }
      if (wrap(x, o.name, maxW).length > 2) nameLinesMax = 3;
      var ph = 420, detSize = 31, limit = fy - 26;
      function over() { return body(ph, nameSize, detSize, false) > limit; }
      while (over() && ph > 300) ph -= 10;
      while (over() && detSize > 27) detSize -= 1;
      while (over() && ph > 210) ph -= 10;
      while (over() && nameSize > 70) nameSize -= 2;
      while (over() && detSize > 24) detSize -= 1;
      while (over() && ph > 160) ph -= 10;
      while (over() && nameSize > 50) nameSize -= 2;
      /* spread any spare room evenly: push the whole middle down a little */
      if (PL) { while (ph < 520 && body(ph + 10, nameSize, detSize, false) <= limit) ph += 10; body(ph, nameSize, detSize, true); frame(x, T); }
      else {
        var spare = Math.max(0, limit - body(ph, nameSize, detSize, false));
        x.save(); x.translate(0, Math.min(spare / 2, 60)); body(ph, nameSize, detSize, true); x.restore();
      }

      /* footer: the page link (and, if chosen, a QR that opens the page) */
      x.strokeStyle = T.line; x.lineWidth = 1.2; x.beginPath(); x.moveTo(PAD + 40, fy); x.lineTo(W - PAD - 40, fy); x.stroke();
      var lead = mem ? TT('Mga alaala at mensahe sa page:', 'Memories and messages on the page:') : TT('Detalye ng lamay at paano makikiramay:', 'Wake details and how to send condolences:');
      var link = shortUrl(o.url), creditX = cx;
      if (opt.qr && window.qrcode) {
        var q = window.qrcode(0, 'M'); q.addData(o.url); q.make();
        var n = q.getModuleCount(), box = 184, cell = Math.floor((box - 24) / n), qs = cell * n, qx = W - PAD - box, qy = fy + 28, off = (box - qs) / 2;
        x.fillStyle = '#ffffff'; x.fillRect(qx, qy, box, box); x.fillStyle = '#1b1915';
        for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(qx + off + j * cell, qy + off + i * cell, cell, cell);
        x.fillStyle = T.soft; x.font = '400 19px ' + SANS; x.fillText(TT('I-scan para buksan ang page', 'Scan to open the page'), qx + box / 2, qy + box + 28);
        var tw = maxW - box - 40, tx = PAD + tw / 2; creditX = tx;
        x.fillStyle = T.soft; x.font = '400 27px ' + SANS;
        var ll = wrap(x, lead, tw, 2); ll.forEach(function (l, k) { x.fillText(l, tx, fy + 92 + k * 36); });
        var ls = 34; x.font = '600 ' + ls + 'px ' + SANS; while (ls > 20 && x.measureText(link).width > tw) { ls -= 1; x.font = '600 ' + ls + 'px ' + SANS; }
        x.fillStyle = T.gold; x.fillText(link, tx, fy + 92 + ll.length * 36 + 26);
      } else {
        x.fillStyle = T.soft; x.font = '400 28px ' + SANS; x.fillText(lead, cx, fy + 58);
        var ls2 = 40; x.font = '600 ' + ls2 + 'px ' + SANS; while (ls2 > 22 && x.measureText(link).width > maxW) { ls2 -= 1; x.font = '600 ' + ls2 + 'px ' + SANS; }
        x.fillStyle = T.gold; x.fillText(link, cx, fy + 112);
      }
      x.fillStyle = T.soft; x.globalAlpha = .7; x.font = '400 18px ' + SANS; x.fillText('Akay · Dunong Damayan', creditX, H - 62); x.globalAlpha = 1;
      return c;
    });
  };

  /* ---- the dialog the family uses: preview, choose look, download or share ---- */
  var dlg = null, state = { theme: 'dark', qr: false, shape: 'circle', photoSet: null, phState: null, phSrc: null, phAsp: '' }, getData = null, lastBlob = null, busy = 0;
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; }
  /* English for static text goes on the element (data-en), so D.applyLang switches it with the page */
  function E(en) { return ' data-en="' + D.esc(en) + '"'; }
  function build() {
    dlg = el('<dialog id="dlgCard" aria-labelledby="cardH"><div class="dlg">' +
      '<h3 id="cardH">🕯️ Memorial card</h3>' +
      '<p class="muted" style="margin:0 0 10px"' + E('A picture you can post or send. It has no abuloy and no GCash/Maya QR. The link takes people to the page, where the QR and all the details are.') + '>Larawang puwedeng i-post o ipadala. Walang abuloy o GCash/Maya QR dito. Ang link ang magdadala sa page, kung saan nandoon ang QR at lahat ng detalye.</p>' +
      '<div style="position:relative;background:var(--band);border-radius:12px;aspect-ratio:4/5;overflow:hidden;width:min(100%,calc(56vh * .8));margin:0 auto"><img id="cardImg" alt="Preview ng memorial card" style="display:block;width:100%;height:100%;object-fit:contain"><p id="cardWait" class="muted" style="position:absolute;inset:0;place-items:center;margin:0;background:var(--band)"' + E('Making the card…') + '>Ginagawa ang card…</p></div>' +
      '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap" role="group" aria-label="Disenyo ng card" data-en-al="Card design"><span class="muted" style="margin-right:4px"' + E('Design:') + '>Disenyo:</span><button type="button" class="btn sm" data-theme="dark" aria-pressed="true"' + E('Dark') + '>Madilim</button><button type="button" class="btn sm line" data-theme="light" aria-pressed="false"' + E('Light') + '>Maliwanag</button><button type="button" class="btn sm line" data-theme="navy" aria-pressed="false"' + E('Blue and candle') + '>Asul at kandila</button><button type="button" class="btn sm line" data-theme="sage" aria-pressed="false"' + E('Cross and leaves') + '>Krus at dahon</button><button type="button" class="btn sm line" data-theme="photo" aria-pressed="false"' + E('Large photo') + '>Malaking larawan</button></div>' +
      '<div class="row" id="cardShapes" style="margin-top:10px;gap:8px;flex-wrap:wrap" role="group" aria-label="Hugis ng larawan" data-en-al="Photo shape"><span class="muted" style="margin-right:4px"' + E('Photo shape:') + '>Hugis ng larawan:</span><button type="button" class="btn sm" data-shape="circle" aria-pressed="true"' + E('Circle') + '>Bilog</button><button type="button" class="btn sm line" data-shape="oval" aria-pressed="false">Oval</button><button type="button" class="btn sm line" data-shape="arch" aria-pressed="false"' + E('Arch') + '>Arko</button><button type="button" class="btn sm line" data-shape="square" aria-pressed="false"' + E('Square') + '>Parisukat</button></div>' +
      '<div id="cardPhBox" style="margin-top:10px"><button type="button" class="btn sm soft wide" id="cardPh"' + E('✋ Arrange the photo on the card') + '>✋ Ayusin ang larawan sa card</button><p class="hint" id="cardPhHint"></p></div>' +
      '<label class="switch"><input type="checkbox" id="cardQr"><span' + E('Include a QR that opens the page <em style="font-style:normal;color:var(--soft)">(for a printed card at the wake; this is not the abuloy QR)</em>') + '>Isama ang QR na nagbubukas ng page <em style="font-style:normal;color:var(--soft)">(para sa printed na card sa lamay; hindi ito QR ng abuloy)</em></span></label>' +
      '<p class="err" id="cardErr"></p>' +
      '<div class="actions"><button type="button" class="btn gold" id="cardDl"' + E('⬇️ Download') + '>⬇️ I-download</button><button type="button" class="btn" id="cardShare" hidden' + E('Share the card') + '>Ibahagi ang card</button></div>' +
      '<div class="actions" style="margin-top:10px"><button type="button" class="btn line sm" id="cardLink"' + E('📋 Copy the link for the caption') + '>📋 Copy ang link para sa caption</button><button type="button" class="btn line sm" id="cardClose"' + E('Close') + '>Isara</button></div>' +
      '<p class="hint"' + E('When you post the card, put the link in the caption too so others can tap it right away.') + '>Kapag ipinost ang card, ilagay din ang link sa caption para ma-tap agad ng iba.</p>' +
      '</div></dialog>');
    document.body.appendChild(dlg);
    if (D.applyLang) D.applyLang(dlg);
    var $ = function (id) { return dlg.querySelector('#' + id); };
    phHint(hintKey); alt();
    dlg.querySelectorAll('[data-theme]').forEach(function (b) {
      b.onclick = function () {
        state.theme = b.dataset.theme; dlg.querySelectorAll('[data-theme]').forEach(function (o) { var on = o === b; o.classList.toggle('line', !on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        $('cardShapes').style.display = state.theme === 'photo' ? 'none' : '';
        if (state.photoSet && state.phAsp !== aspFor()) { dropSet(); phHint('design'); }
        draw();
      };
    });
    dlg.querySelectorAll('[data-shape]').forEach(function (b) {
      b.onclick = function () {
        state.shape = b.dataset.shape; dlg.querySelectorAll('[data-shape]').forEach(function (o) { var on = o === b; o.classList.toggle('line', !on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        if (state.photoSet && state.phAsp !== aspFor()) { dropSet(); phHint('shape'); }
        draw();
      };
    });
    $('cardPh').onclick = function () {
      var d = getData(); if (!d.photo || !D.editPhoto) return;
      var a = aspFor();
      D.editPhoto(d.photo, { aspects: [a], aspect: a, frames: false, state: state.phAsp === a ? state.phState : null, title: function () { return TT('🖼️ Ayusin ang larawan sa card', '🖼️ Arrange the photo on the card'); }, lead: function () { return TT('I-drag para piliin kung aling bahagi ang lalabas sa card. I-pinch o gamitin ang Zoom para lumapit.', 'Drag to choose which part shows on the card. Pinch or use Zoom to get closer.'); } }).then(function (r) {
        if (!r) return; dropSet(); state.photoSet = URL.createObjectURL(r.blob); state.phState = r.state; state.phAsp = a;
        phHint('done'); draw();
      });
    };
    $('cardQr').onchange = function () { state.qr = this.checked; draw(); };
    $('cardClose').onclick = function () { dlg.close(); };
    $('cardLink').onclick = function () { var d = getData(); D.copy(d.url, TT('Na-copy ang link. I-paste sa caption.', 'Link copied. Paste it in the caption.')); };
    $('cardDl').onclick = function () { if (!lastBlob) return; var a = document.createElement('a'), u = URL.createObjectURL(lastBlob); a.href = u; a.download = fileName(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); D.toast(TT('Na-save ang memorial card.', 'Memorial card saved.')); };
    $('cardShare').onclick = function () {
      if (!lastBlob) return; var d = getData(), f = new File([lastBlob], fileName(), { type: 'image/jpeg' });
      navigator.share({ files: [f], title: (d.status === 'memorial' ? TT('Sa alaala ni ', 'In loving memory of ') : TT('Lamay ni ', 'Wake of ')) + d.name, text: d.url }).catch(function () {});
    };
  }
  /* the hint under "Ayusin ang larawan" says what happened last; kept as a key so a language switch can say it again */
  var hintKey = '';
  var HINTS = {
    '': ['Piliin kung aling bahagi ang lalabas, igitna ang mukha, o palitan ang kulay at background. Sa card lang ito; hindi nito binabago ang larawan sa page.', 'Choose which part shows, center the face, or change the color and background. This is only for the card; it does not change the photo on the page.'],
    design: ['Ibang disenyo na ito, kaya ayusin ulit ang larawan kung gusto ninyong piliin ang lalabas.', 'This is a different design, so arrange the photo again if you want to choose what shows.'],
    shape: ['Ibang hugis na ito, kaya ayusin ulit ang larawan kung gusto ninyong piliin ang lalabas.', 'This is a different shape, so arrange the photo again if you want to choose what shows.'],
    done: ['Naayos ang larawan para sa card. Sa card lang ito; hindi nito binabago ang larawan sa page.', 'The photo is arranged for the card. This is only for the card; it does not change the photo on the page.']
  };
  function phHint(k) { hintKey = HINTS[k] ? k : ''; if (dlg) dlg.querySelector('#cardPhHint').textContent = TT(HINTS[hintKey][0], HINTS[hintKey][1]); }
  function alt() { if (dlg) dlg.querySelector('#cardImg').alt = TT('Preview ng memorial card', 'Memorial card preview'); }
  function aspFor() { if (state.theme === 'photo') return 'wide'; return state.shape === 'oval' || state.shape === 'arch' ? 'tall' : 'sq'; }
  function dropSet() { if (state.photoSet) URL.revokeObjectURL(state.photoSet); state.photoSet = null; state.phState = null; state.phAsp = ''; }
  function fileName() { var d = getData(); return 'memorial-card-' + (shortUrl(d.url).split('/').pop() || 'akay') + '.jpg'; }
  function draw() {
    var my = ++busy, $ = function (id) { return dlg.querySelector('#' + id); };
    $('cardWait').style.display = 'grid'; $('cardErr').textContent = ''; $('cardDl').disabled = true;
    D.memorialCard(getData(), state).then(function (c) {
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', .92); });
    }).then(function (b) {
      if (my !== busy) return;
      if (!b) throw new Error(TT('Hindi magawa ang larawan sa browser na ito.', "This browser can't make the picture."));
      lastBlob = b; var im = $('cardImg'); if (im.src) URL.revokeObjectURL(im.src); im.src = URL.createObjectURL(b);
      $('cardWait').style.display = 'none'; $('cardDl').disabled = false;
      var f = new File([b], 'card.jpg', { type: 'image/jpeg' });
      $('cardShare').hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    }).catch(function (e) { if (my !== busy) return; $('cardWait').style.display = 'none'; $('cardErr').textContent = (e && e.message) || TT('Hindi magawa ang card.', "Can't make the card."); });
  }
  /* fn returns the card data each time, so edits on the page show up */
  D.openCard = function (fn) {
    getData = fn; if (!dlg) build();
    var d = fn(); if (d.photo !== state.phSrc) { state.phSrc = d.photo; dropSet(); phHint(''); }
    dlg.querySelector('#cardPhBox').hidden = !d.photo || !D.editPhoto;
    dlg.showModal(); draw();
  };
  /* a language switch while the card is open: the dialog's words change with the page, and the card is drawn again in the new language */
  if (D.onLang) D.onLang(function () {
    if (!dlg) return;
    phHint(hintKey); alt();
    if (dlg.open && getData) draw();
  });
})();
