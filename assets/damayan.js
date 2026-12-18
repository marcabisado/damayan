/* Akay / Dunong Damayan — shared helpers. Made by Dunong (https://dunong.org). */
(function () {
  var C = window.DAMAYAN || {};
  var D = window.Dm = {};
  D.api = (C.api || '').replace(/\/$/, '');
  D.site = (C.site || location.origin).replace(/\/$/, '');

  D.esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  D.img = function (key) { return key ? D.api + '/img/' + key : ''; };

  /* ---- language: Tagalog (default) or English, remembered on this browser as damayan.lang ----
     Same pattern as Krudo (presyo.dunong.org), so every Dunong switch works alike.
     Page text: an element with data-en="..." shows that English text (it may hold simple markup);
     data-en-ph / data-en-al / data-en-title / data-en-content give the English placeholder, aria-label, title, meta content;
     data-ab="tl" / data-ab="en" blocks show only in their language (hidden by CSS from html[data-l]).
     Script text: D.t('Tagalog', 'English'). Changing the language fires the 'damayan:lang' event on document.
     A link may carry ?lang=en or ?lang=tl; it is used only when this browser has no saved choice (and is not saved).
     What families type (names, messages, obituary) is never translated. */
  D.lang = (function () {
    try { var v = localStorage.getItem('damayan.lang'); if (v === 'en' || v === 'tl') return v; } catch (e) {}
    var q = /[?&]lang=(en|tl)\b/.exec(location.search || ''); if (q) return q[1];
    return 'tl';
  })();
  D.t = function (tl, en) { return D.lang === 'en' ? en : tl; };
  var LATTRS = [['data-en-ph', 'placeholder'], ['data-en-al', 'aria-label'], ['data-en-title', 'title'], ['data-en-content', 'content']];
  D.applyLang = function (root) {
    var en = D.lang === 'en', d = document.documentElement;
    d.setAttribute('data-l', D.lang); d.lang = en ? 'en' : 'fil';
    root = root || document;
    root.querySelectorAll('[data-en]').forEach(function (el) {
      if (!el.hasAttribute('data-tl')) el.setAttribute('data-tl', el.tagName === 'TITLE' ? el.textContent : el.innerHTML);
      var v = el.getAttribute(en ? 'data-en' : 'data-tl');
      if (el.tagName === 'TITLE') document.title = v; else el.innerHTML = v;
    });
    LATTRS.forEach(function (a) {
      root.querySelectorAll('[' + a[0] + ']').forEach(function (el) {
        var keep = 'data-tl-' + a[1];
        if (!el.hasAttribute(keep)) el.setAttribute(keep, el.getAttribute(a[1]) || '');
        el.setAttribute(a[1], el.getAttribute(en ? a[0] : keep));
      });
    });
    document.querySelectorAll('.lgb[data-l]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-l') === D.lang)); });
  };
  D.setLang = function (l) {
    if (l !== 'en' && l !== 'tl') return;
    D.lang = l; try { localStorage.setItem('damayan.lang', l); } catch (e) {}
    D.applyLang();
    document.dispatchEvent(new CustomEvent('damayan:lang', { detail: l }));
  };
  /* a page script that builds text itself calls D.onLang(fn) to build it again after a switch */
  D.onLang = function (fn) { document.addEventListener('damayan:lang', function () { try { fn(D.lang); } catch (e) { if (window.console) console.error(e); } }); };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.lgb[data-l]'); if (b) D.setLang(b.getAttribute('data-l'));
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { D.applyLang(); }); else D.applyLang();
  /* the server (worker) writes its messages in Tagalog; these are the ones people can see */
  var SERVER_EN = [
    [/^Hindi kilala\.$/, 'Not recognized.'],
    [/^Hindi mahanap ang page\. I-paste ang public link nito \(hal\. (.+)\)\.$/, "We can't find that page. Paste its public link (e.g. $1)."],
    [/^Hindi na-verify na tao ang gumagawa\. I-refresh at subukan ulit\.$/, "We couldn't confirm a person is making this. Refresh and try again."],
    [/^Hindi na-verify\. I-refresh at subukan ulit\.$/, "We couldn't verify this. Refresh and try again."],
    [/^Hindi pinapayagan\.$/, 'Not allowed.'],
    [/^Hindi tama ang admin link\.$/, 'The admin link is not right.'],
    [/^I-type ang BURAHIN para kumpirmahin\.$/, 'Type BURAHIN to confirm.'],
    [/^Ilagay ang contact number at ang PIN\.$/, 'Enter the contact number and the PIN.'],
    [/^Ilagay ang pangalan mo at ang mensahe\.$/, 'Enter your name and your message.'],
    [/^Ilagay ang pangalan mo para makilala ng pamilya\.$/, 'Enter your name so the family knows who you are.'],
    [/^Ilagay ang pangalan mo\.$/, 'Enter your name.'],
    [/^Ilagay ang pangalan\.$/, 'Enter the name.'],
    [/^Kailangan ang contact person at ang numero niya\.$/, "The contact person and their number are needed."],
    [/^Kailangan ang pangalan mo \(ang gumagawa ng page\)\.$/, 'Your name (the person making the page) is needed.'],
    [/^Kailangan ang pangalan ng pumanaw\.$/, 'The name of the deceased is needed.'],
    [/^Kailangan ang pangalan\.$/, 'The name is needed.'],
    [/^Kailangan ang petsa ng pagpanaw\.$/, 'The date of death is needed.'],
    [/^Listahan ang kailangan\.$/, 'A list is needed.'],
    [/^Maling PIN\. Pagkatapos ng 5 maling subok, naka-lock nang 15 minuto\.$/, 'Wrong PIN. After 5 wrong tries, it locks for 15 minutes.'],
    [/^Marami nang page ang ginawa mula sa koneksyong ito ngayong araw\. Subukan bukas\.$/, 'Many pages have been made from this connection today. Please try tomorrow.'],
    [/^Marami nang request mula sa koneksyong ito ngayong araw\.$/, 'Many requests have come from this connection today.'],
    [/^Masyadong marami ngayong araw\. Subukan mamaya\.$/, 'Too many today. Please try later.'],
    [/^Masyadong maraming pagsubok\. Subukan bukas\.$/, 'Too many tries. Please try tomorrow.'],
    [/^May problema sa server: /, 'There is a problem on the server: '],
    [/^Naka-lock muna dahil sa maraming maling PIN\. Subukan ulit pagkalipas ng 15 minuto\.$/, 'Locked for now because of many wrong PINs. Try again after 15 minutes.'],
    [/^Naka-lock nang 24 oras ang "Nawala ang admin link" para sa page na ito dahil sa maraming maling PIN\. Kung kayo ang pamilya at kailangan agad, mag-message sa Dunong\.$/, '"Lost the admin link" is locked for 24 hours for this page because of many wrong PINs. If you are the family and need it right away, message Dunong.'],
    [/^Nakatago ang page na ito\.$/, 'This page is hidden.'],
    [/^Piliin ang dahilan\.$/, 'Choose a reason.'],
    [/^Sarado na ang abuloy sa page na ito\.$/, 'Abuloy is closed on this page.'],
    [/^Wala ang page na ito\.$/, 'This page is not there.'],
    [/^Wala\.$/, 'Not there.'],
    [/^Walang babaguhin\.$/, 'Nothing to change.'],
    [/^Walang ganyang alert\.$/, 'No such alert.'],
    [/^Walang laman\.$/, 'It is empty.'],
    [/^Walang page na tugma sa numero at PIN na iyan\. Pagkatapos ng 5 maling subok, naka-lock ito nang 24 oras\.$/, 'No page matches that number and PIN. After 5 wrong tries, it locks for 24 hours.'],
    [/^JPEG, PNG o WebP lang ang tinatanggap\.$/, 'Only JPEG, PNG or WebP is accepted.'],
    [/^Masyadong malaki ang larawan \(hanggang 1\.5 MB\)\.$/, 'The photo is too big (up to 1.5 MB).']
  ];
  D.serverMsg = function (m) {
    if (D.lang !== 'en' || !m) return m;
    for (var i = 0; i < SERVER_EN.length; i++) if (SERVER_EN[i][0].test(m)) return m.replace(SERVER_EN[i][0], SERVER_EN[i][1]);
    return m;
  };

  /* ---- calls ---- */
  D.call = function (path, opt) {
    opt = opt || {};
    var h = { 'Accept': 'application/json' };
    if (opt.body && !(opt.body instanceof Blob) && !(opt.body instanceof ArrayBuffer)) { h['Content-Type'] = 'application/json'; opt.body = JSON.stringify(opt.body); }
    if (opt.auth) { h['Authorization'] = 'Bearer ' + opt.auth.token; h['X-Pin'] = opt.auth.pin; }
    return fetch(D.api + path, { method: opt.method || (opt.body ? 'POST' : 'GET'), headers: h, body: opt.body }).then(function (r) {
      var ct = r.headers.get('Content-Type') || '';
      if (/json/.test(ct)) return r.json().then(function (j) { if (!r.ok) { var e = new Error(D.serverMsg(j.error) || ('Error ' + r.status)); e.status = r.status; throw e; } return j; });
      if (!r.ok) throw new Error(D.t('Hindi maabot ang server (', "Can't reach the server (") + r.status + ').');
      return r;
    }).catch(function (e) { if (e instanceof TypeError && /fetch|network|Failed/i.test(e.message)) throw new Error(D.t('Walang koneksyon sa server. Tingnan ang internet at subukan ulit.', "Can't reach the server. Check your internet and try again.")); throw e; });
  };

  /* ---- dates (in the chosen language) ---- */
  var DAYS = ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'];
  var MON = ['Enero', 'Pebrero', 'Marso', 'Abril', 'Mayo', 'Hunyo', 'Hulyo', 'Agosto', 'Setyembre', 'Oktubre', 'Nobyembre', 'Disyembre'];
  var MON3 = ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'];
  var DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON3_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function L(tl, en) { return D.lang === 'en' ? en : tl; }
  function parts(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return null; return { y: +m[1], m: +m[2] - 1, d: +m[3], dt: new Date(+m[1], +m[2] - 1, +m[3]) }; }
  D.fmtDate = function (iso, long) { var p = parts(iso); if (!p) return ''; return (long ? L(DAYS, DAYS_EN)[p.dt.getDay()] + ', ' : '') + L(MON, MON_EN)[p.m] + ' ' + p.d + ', ' + p.y; };
  D.fmtDay = function (iso) { var p = parts(iso); if (!p) return { d: '', m: '', w: '' }; return { d: p.d, m: L(MON3, MON3_EN)[p.m], w: L(DAYS, DAYS_EN)[p.dt.getDay()].slice(0, 3) }; };
  D.fmtTime = function (t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return ''; var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  D.years = function (born, died) { var a = parts(born), b = parts(died); if (!a || !b) return ''; var y = b.y - a.y; if (b.m < a.m || (b.m === a.m && b.d < a.d)) y--; return y >= 0 ? y : ''; };
  D.ago = function (ms) {
    var s = (Date.now() - ms) / 1000, en = D.lang === 'en';
    if (s < 60) return en ? 'just now' : 'ngayon lang';
    if (s < 3600) { var mi = Math.floor(s / 60); return en ? mi + ' min ago' : mi + ' min ang nakalipas'; }
    if (s < 86400) { var h = Math.floor(s / 3600); return en ? h + (h === 1 ? ' hour ago' : ' hours ago') : h + ' oras ang nakalipas'; }
    var d = new Date(ms); return L(MON3, MON3_EN)[d.getMonth()] + ' ' + d.getDate();
  };
  D.today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  D.addDays = function (iso, n) { var p = parts(iso); if (!p) return ''; var d = new Date(p.y, p.m, p.d + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  D.peso = function (n) { if (n == null || n === '') return ''; return '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 }); };

  /* ---- toast ---- */
  D.toast = function (msg, ms) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 2600); };
  D.copy = function (text, msg) { return (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { D.toast(msg || D.t('Na-copy.', 'Copied.')); }).catch(function () { window.prompt(D.t('I-copy ito:', 'Copy this:'), text); }); };
  D.share = function (title, text, url) { if (navigator.share) return navigator.share({ title: title, text: text, url: url }).catch(function () {}); return D.copy(text ? text + '\n' + url : url, D.t('Na-copy ang link. I-paste sa Messenger o Facebook.', 'Link copied. Paste it in Messenger or Facebook.')); };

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
        c.toBlob(function (b) { b ? res(b) : rej(new Error(D.t('Hindi mabasa ang larawan.', "Can't read the photo."))); }, 'image/jpeg', quality);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error(D.t('Hindi mabasa ang larawan. Subukan ang ibang file.', "Can't read the photo. Try another file."))); };
      im.src = url;
    });
  };

  /* ---- QR Ph reading (the account name inside a GCash/Maya QR) ---- */
  var jsqrP = null;
  function loadJsQR() { if (window.jsQR) return Promise.resolve(); if (jsqrP) return jsqrP; jsqrP = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js'; sc.onload = res; sc.onerror = function () { rej(new Error(D.t('Hindi ma-load ang QR reader.', "Can't load the QR reader."))); }; document.head.appendChild(sc); }); return jsqrP; }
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
  /* the server sends the reasons in Tagalog; in English they are rebuilt from the reason codes */
  var REASON_EN = { name: 'same name and date', place: 'same wake place and date', photo: 'same photo', qr: 'same GCash/Maya QR', 'qr-hindi-mabasa': 'the QR can\'t be read' };
  D.reasonLabels = function (reasons, labels) {
    if (D.lang !== 'en') return (labels || []).slice();
    return (reasons || []).map(function (r, i) { return REASON_EN[r] || (labels || [])[i] || r; });
  };
  D.holdText = function (h) {
    if (!h) return '';
    var why = D.reasonLabels(h.reasons, h.labels).join(', ');
    if ((h.reasons || []).indexOf('qr-hindi-mabasa') >= 0 && (h.reasons || []).length === 1) return D.t('Hindi mabasa ang QR, kaya hindi ito masuri. Naka-hold muna ang QR hanggang ma-check ng moderator, o mag-upload ng mas malinaw na QR para mabuksan agad.', "The QR can't be read, so it can't be checked. The QR is on hold until a moderator checks it, or upload a clearer QR to open it right away.");
    if (D.lang === 'en') return 'An earlier page looks like this one (' + why + '). The abuloy QR is on hold until the earlier family confirms' + (h.strong ? ' or a moderator does.' : ', a moderator does, or 48 hours pass with no objection.') + ' The schedule and condolences already work.';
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
        im.onerror = function () { rej(new Error(D.t('Hindi mabasa ang larawan.', "Can't read the photo."))); };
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
      function render() { id = window.turnstile.render(el, { sitekey: C.turnstile, size: 'flexible', language: D.lang === 'en' ? 'en' : 'tl', appearance: 'interaction-only' }); res(); }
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
    var lines = [], who = (p.creator_name || p.contact_name);
    if (D.lang === 'en') {
      lines.push('To our friends and family: ' + p.name + ' has passed away' + (p.died ? ' on ' + D.fmtDate(p.died) : '') + '.');
      lines.push('Here are the wake schedule, directions, and how to send condolences or abuloy straight to the family:');
      lines.push(p.url);
      lines.push('');
      lines.push('Reminder: this is the only official link, posted from my own account (' + who + '). Please don\'t send abuloy through a link from any other account.');
      return lines.join('\n');
    }
    lines.push('Sa mga kaibigan at kaanak: pumanaw na si ' + p.name + (p.died ? ' noong ' + D.fmtDate(p.died) : '') + '.');
    lines.push('Nandito ang schedule ng lamay, direksyon at kung paano makikiramay o makapagpadala ng abuloy diretso sa pamilya:');
    lines.push(p.url);
    lines.push('');
    lines.push('Paalala: ito lang ang official na link, galing mismo sa account ko (' + who + '). Huwag magpadala ng abuloy sa link na galing sa ibang account.');
    return lines.join('\n');
  };

  /* PIN: 6 digits, not a pattern, not a date of the deceased. Returns a reason, or '' when fine. */
  D.pinProblem = function (pin, dates) {
    if (!/^\d{6}$/.test(pin || '')) return D.t('Ang PIN ay 6 na numero.', 'The PIN is 6 numbers.');
    if (/^(\d)\1+$/.test(pin)) return D.t('Masyadong madaling hulaan ang PIN na iyan (pare-parehong numero).', 'That PIN is too easy to guess (all the same number).');
    var d = pin.split('').map(Number), up = true, down = true;
    for (var i = 1; i < 6; i++) { if (d[i] !== (d[i - 1] + 1) % 10) up = false; if (d[i] !== (d[i - 1] + 9) % 10) down = false; }
    if (up || down) return D.t('Masyadong madaling hulaan ang PIN na iyan (sunod-sunod na numero).', 'That PIN is too easy to guess (numbers in order).');
    if (/^(\d\d)\1\1$|^(\d\d\d)\2$/.test(pin)) return D.t('Masyadong madaling hulaan ang PIN na iyan (paulit-ulit).', 'That PIN is too easy to guess (it repeats).');
    for (var j = 0; j < (dates || []).length; j++) {
      var m = /^(\d{2})(\d{2})-(\d{2})-(\d{2})$/.exec(dates[j] || ''); if (!m) continue;
      var yy = m[2], mm = m[3], dd = m[4];
      if ([mm + dd + yy, dd + mm + yy, yy + mm + dd, m[1] + m[2] + mm, mm + dd + m[1]].indexOf(pin) >= 0) return D.t('Huwag gamitin ang petsa ng kapanganakan o pagpanaw; madaling hulaan ito ng ibang tao.', "Don't use the date of birth or death; other people can guess it easily.");
    }
    return '';
  };

  /* schedule kinds, in the chosen language (D.kinds is refilled on a switch) */
  var KINDS_TL = { lamay: 'Lamay', prayer: 'Service/Mass', last: 'Huling gabi', interment: 'Libing', other: 'Iba pa' };
  var KINDS_EN = { lamay: 'Wake', prayer: 'Service/Mass', last: 'Last night', interment: 'Burial', other: 'Other' };
  function setKinds() { D.kinds = D.lang === 'en' ? KINDS_EN : KINDS_TL; }
  setKinds(); document.addEventListener('damayan:lang', setKinds);
  /* schedule titles that Akay itself writes (in the wizard) are shown in the reader's language;
     anything the family typed is shown as typed */
  var STITLE = [
    ['Unang gabi ng lamay', 'First night of the wake'],
    ['Huling gabi ng lamay', 'Last night of the wake'],
    ['Lamay', 'Wake'],
    ['Libing', 'Burial'],
    ['Service/Mass bago ang libing', 'Service/Mass before the burial']
  ];
  D.schedTitle = function (t) {
    if (!t) return t;
    var from = D.lang === 'en' ? 0 : 1, to = 1 - from;
    for (var i = 0; i < STITLE.length; i++) {
      var a = STITLE[i][from];
      if (t === a) return STITLE[i][to];
      if (t.indexOf(a + ': ') === 0) return STITLE[i][to] + t.slice(a.length);
    }
    return t;
  };
  D.kindIcon = { lamay: '💐', prayer: '🙏', last: '🌙', interment: '🕊️', other: '📌' };
})();
