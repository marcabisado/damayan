/* Akay / Dunong Damayan — shared helpers. Made by Dunong (https://dunong.org). */
(function () {
  var C = window.DAMAYAN || {};
  var D = window.Dm = {};
  D.api = (C.api || '').replace(/\/$/, '');
  D.site = (C.site || location.origin).replace(/\/$/, '');

  D.esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  D.img = function (key) { return key ? D.api + '/img/' + key : ''; };

  /* ---- calls ---- */
  D.call = function (path, opt) {
    opt = opt || {};
    var h = { 'Accept': 'application/json' };
    if (opt.body && !(opt.body instanceof Blob) && !(opt.body instanceof ArrayBuffer)) { h['Content-Type'] = 'application/json'; opt.body = JSON.stringify(opt.body); }
    if (opt.auth) { h['Authorization'] = 'Bearer ' + opt.auth.token; h['X-Pin'] = opt.auth.pin; }
    return fetch(D.api + path, { method: opt.method || (opt.body ? 'POST' : 'GET'), headers: h, body: opt.body }).then(function (r) {
      var ct = r.headers.get('Content-Type') || '';
      if (/json/.test(ct)) return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Error ' + r.status)); e.status = r.status; throw e; } return j; });
      if (!r.ok) throw new Error('Hindi maabot ang server (' + r.status + ').');
      return r;
    }).catch(function (e) { if (e instanceof TypeError && /fetch|network|Failed/i.test(e.message)) throw new Error('Walang koneksyon sa server. Tingnan ang internet at subukan ulit.'); throw e; });
  };

  /* ---- dates (Taglish) ---- */
  var DAYS = ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'];
  var MON = ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre'];
  var MON3 = ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'];
  function parts(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return null; return { y: +m[1], m: +m[2] - 1, d: +m[3], dt: new Date(+m[1], +m[2] - 1, +m[3]) }; }
  D.fmtDate = function (iso, long) { var p = parts(iso); if (!p) return ''; return (long ? DAYS[p.dt.getDay()] + ', ' : '') + MON[p.m] + ' ' + p.d + ', ' + p.y; };
  D.fmtDay = function (iso) { var p = parts(iso); if (!p) return { d: '', m: '', w: '' }; return { d: p.d, m: MON3[p.m], w: DAYS[p.dt.getDay()].slice(0, 3) }; };
  D.fmtTime = function (t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return ''; var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  D.years = function (born, died) { var a = parts(born), b = parts(died); if (!a || !b) return ''; var y = b.y - a.y; if (b.m < a.m || (b.m === a.m && b.d < a.d)) y--; return y >= 0 ? y : ''; };
  D.ago = function (ms) { var s = (Date.now() - ms) / 1000; if (s < 60) return 'ngayon lang'; if (s < 3600) return Math.floor(s / 60) + ' min ang nakalipas'; if (s < 86400) return Math.floor(s / 3600) + ' oras ang nakalipas'; var d = new Date(ms); return MON3[d.getMonth()] + ' ' + d.getDate(); };
  D.today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  D.addDays = function (iso, n) { var p = parts(iso); if (!p) return ''; var d = new Date(p.y, p.m, p.d + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  D.peso = function (n) { if (n == null || n === '') return ''; return '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 }); };

  /* ---- toast ---- */
  D.toast = function (msg, ms) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 2600); };
  D.copy = function (text, msg) { return (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { D.toast(msg || 'Na-copy.'); }).catch(function () { window.prompt('I-copy ito:', text); }); };
  D.share = function (title, text, url) { if (navigator.share) return navigator.share({ title: title, text: text, url: url }).catch(function () {}); return D.copy(text ? text + '\n' + url : url, 'Na-copy ang link. I-paste sa Messenger o Facebook.'); };

  /* ---- images: resize on the phone before upload ---- */
  D.resize = function (file, max, quality) {
    max = max || 1200; quality = quality || 0.86;
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Hindi mabasa ang larawan.')); }, 'image/jpeg', quality);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Hindi mabasa ang larawan. Subukan ang ibang file.')); };
      im.src = url;
    });
  };

  /* ---- QR Ph reading (the account name inside a GCash/Maya QR) ---- */
  var jsqrP = null;
  function loadJsQR() { if (window.jsQR) return Promise.resolve(); if (jsqrP) return jsqrP; jsqrP = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js'; sc.onload = res; sc.onerror = function () { rej(new Error('Hindi ma-load ang QR reader.')); }; document.head.appendChild(sc); }); return jsqrP; }
  function tlv(str) { var out = {}, i = 0; while (i + 4 <= str.length) { var tag = str.substr(i, 2), len = parseInt(str.substr(i + 2, 2), 10); if (isNaN(len)) break; out[tag] = str.substr(i + 4, len); i += 4 + len; } return out; }
  D.parseQRPh = function (payload) {
    if (!payload || !/^00020[01]/.test(payload)) return null;
    var t = tlv(payload), name = (t['59'] || '').trim(), low = payload.toLowerCase(), wallet = 'other';
    if (/gcash|mynt|globe/.test(low)) wallet = 'gcash'; else if (/maya|paymaya|smart/.test(low)) wallet = 'maya'; else if (/p2pqrpay|qrph|ph\.ppmi/.test(low)) wallet = 'qrph';
    /* a few wallets put the name inside the merchant-account block */
    if (!name) for (var k = 26; k <= 51; k++) { var b = t[String(k).padStart(2, '0')]; if (b) { var sub = tlv(b); if (sub['02'] && /[a-z]/i.test(sub['02']) && sub['02'].length > 3) { name = sub['02']; break; } } }
    /* the account itself (merchant-account blocks 26–51) plus the name: the same account gives the same key,
       even if the QR image was re-saved, cropped or carries an amount */
    var acct = [];
    for (var k2 = 26; k2 <= 51; k2++) { var v = t[String(k2).padStart(2, '0')]; if (v) acct.push(k2 + ':' + v); }
    return { name: name, wallet: wallet, city: (t['60'] || '').trim(), key: (acct.length ? acct.join('|') : payload.replace(/6304[0-9A-F]{4}$/i, '')) + '|' + name.toLowerCase() };
  };
  /* 32-hex fingerprint of a QR's account, compared across pages to catch one account used for different people */
  D.qrFp = function (payload) {
    if (!payload || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve('');
    var info = D.parseQRPh(payload), key = info ? info.key : payload;
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 32);
    }).catch(function () { return ''; });
  };
  /* Photo fingerprint (difference hash, 64 bits) of the whole photo and of its middle 80%,
     so a resized, re-saved or lightly cropped copy of the same obituary photo still matches. */
  D.photoFp = function (blob) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        function dh(sx, sy, sw, sh) {
          var c = document.createElement('canvas'); c.width = 9; c.height = 8;
          var x = c.getContext('2d'); x.drawImage(im, sx, sy, sw, sh, 0, 0, 9, 8);
          var d = x.getImageData(0, 0, 9, 8).data, g = [], hex = '', bits = '';
          for (var i = 0; i < 72; i++) g.push(d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114);
          for (var r = 0; r < 8; r++) for (var q = 0; q < 8; q++) bits += g[r * 9 + q] > g[r * 9 + q + 1] ? '1' : '0';
          for (var j = 0; j < 64; j += 4) hex += parseInt(bits.substr(j, 4), 2).toString(16);
          return hex;
        }
        try {
          var w = im.naturalWidth, h = im.naturalHeight;
          res(dh(0, 0, w, h) + ',' + dh(w * 0.1, h * 0.1, w * 0.8, h * 0.8));
        } catch (e) { res(''); }
        URL.revokeObjectURL(url);
      };
      im.onerror = function () { URL.revokeObjectURL(url); res(''); };
      im.src = url;
    });
  };
  D.holdText = function (h) {
    if (!h) return '';
    var why = (h.labels || []).join(', ');
    if ((h.reasons || []).indexOf('qr-hindi-mabasa') >= 0 && (h.reasons || []).length === 1) return 'Hindi mabasa ang QR, kaya hindi ito masuri. Naka-hold muna ang QR hanggang ma-check ng moderator, o mag-upload ng mas malinaw na QR para mabuksan agad.';
    return 'May naunang page na kahawig nito (' + why + '). Naka-hold muna ang abuloy QR hanggang kumpirmahin ng naunang pamilya' + (h.strong ? ' o ng moderator.' : ', ng moderator, o pagkalipas ng 48 oras kung walang tutol.') + ' Gumagana na ang schedule at pakikiramay.';
  };
  D.readQR = function (src) {
    return loadJsQR().then(function () {
      return new Promise(function (res, rej) {
        var im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = function () {
          var sizes = [900, 600, 400, 1400]; var found = null;
          for (var si = 0; si < sizes.length && !found; si++) {
            var k = Math.min(1, sizes[si] / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
            c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
            var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
            var d = x.getImageData(0, 0, c.width, c.height);
            try { found = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }); } catch (e) {}
          }
          if (!found) return res(null);
          res({ payload: found.data, info: D.parseQRPh(found.data) });
        };
        im.onerror = function () { rej(new Error('Hindi mabasa ang larawan.')); };
        im.src = typeof src === 'string' ? src : URL.createObjectURL(src);
      });
    });
  };
  D.maskName = function (n) { if (!n) return ''; return n.split(/\s+/).map(function (w) { return w.length <= 2 ? w : w.slice(0, 2) + '*'.repeat(Math.min(w.length - 2, 5)); }).join(' '); };
  D.walletLabel = function (w) { return { gcash: 'GCash', maya: 'Maya', qrph: 'QR Ph' }[w] || 'e-wallet'; };

  /* ---- Turnstile (bot check). Without a site key nothing is shown and the server skips the check. ---- */
  D.turnstile = function (el) {
    if (!C.turnstile || !el) return { token: function () { return Promise.resolve(''); }, reset: function () {} };
    var id = null, ready = new Promise(function (res) {
      function render() { id = window.turnstile.render(el, { sitekey: C.turnstile, size: 'flexible', language: 'tl', appearance: 'interaction-only' }); res(); }
      if (window.turnstile) render(); else { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = render; document.head.appendChild(sc); }
    });
    return { token: function () { return ready.then(function () { return window.turnstile.getResponse(id) || ''; }); }, reset: function () { if (id != null && window.turnstile) window.turnstile.reset(id); } };
  };

  /* ---- admin link in the page hash: #<id>.<token> ---- */
  D.adminFromHash = function () { var m = /^#?([a-z0-9-]+)\.([A-Za-z0-9_-]{16,})$/.exec(location.hash || ''); return m ? { id: m[1], token: m[2] } : null; };
  D.pinStore = {
    get: function (id) { try { return sessionStorage.getItem('dm-pin-' + id) || ''; } catch (e) { return ''; } },
    set: function (id, pin) { try { sessionStorage.setItem('dm-pin-' + id, pin); } catch (e) {} },
    clear: function (id) { try { sessionStorage.removeItem('dm-pin-' + id); } catch (e) {} }
  };

  /* ---- "the official post" the family copies ---- */
  D.officialPost = function (p) {
    var lines = [];
    lines.push('Sa mga kaibigan at kaanak: pumanaw na si ' + p.name + (p.died ? ' noong ' + D.fmtDate(p.died) : '') + '.');
    lines.push('Nandito ang schedule ng lamay, direksyon at kung paano makikiramay o makapagpadala ng abuloy diretso sa pamilya:');
    lines.push(p.url);
    lines.push('');
    lines.push('Paalala: ito lang ang official na link, galing mismo sa account ko (' + (p.creator_name || p.contact_name) + '). Huwag magpadala ng abuloy sa link na galing sa ibang account.');
    return lines.join('\n');
  };

  /* PIN: 6 digits, not a pattern, not a date of the deceased. Returns a reason, or '' when fine. */
  D.pinProblem = function (pin, dates) {
    if (!/^\d{6}$/.test(pin || '')) return 'Ang PIN ay 6 na numero.';
    if (/^(\d)\1+$/.test(pin)) return 'Masyadong madaling hulaan ang PIN na iyan (pare-parehong numero).';
    var d = pin.split('').map(Number), up = true, down = true;
    for (var i = 1; i < 6; i++) { if (d[i] !== (d[i - 1] + 1) % 10) up = false; if (d[i] !== (d[i - 1] + 9) % 10) down = false; }
    if (up || down) return 'Masyadong madaling hulaan ang PIN na iyan (sunod-sunod na numero).';
    if (/^(\d\d)\1\1$|^(\d\d\d)\2$/.test(pin)) return 'Masyadong madaling hulaan ang PIN na iyan (paulit-ulit).';
    for (var j = 0; j < (dates || []).length; j++) {
      var m = /^(\d{2})(\d{2})-(\d{2})-(\d{2})$/.exec(dates[j] || ''); if (!m) continue;
      var yy = m[2], mm = m[3], dd = m[4];
      if ([mm + dd + yy, dd + mm + yy, yy + mm + dd, m[1] + m[2] + mm, mm + dd + m[1]].indexOf(pin) >= 0) return 'Huwag gamitin ang petsa ng kapanganakan o pagpanaw; madaling hulaan ito ng ibang tao.';
    }
    return '';
  };

  D.kinds = { lamay: 'Lamay', prayer: 'Service/Mass', last: 'Huling gabi', interment: 'Libing', other: 'Iba pa' };
  D.kindIcon = { lamay: '💐', prayer: '🙏', last: '🌙', interment: '🕊️', other: '📌' };
})();
