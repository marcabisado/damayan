/* Akay: read a Word file (.docx) or plain text to fill in a page, and save a page as a Word file.
   Everything happens in the browser. The file is never sent anywhere; only what the family keeps
   in the form is saved, the usual way. Made by Dunong (https://dunong.org). */
(function () {
  var D = window.Dm, W = D.word = {};
  /* words in the family's chosen language (Tagalog if the language helper is missing) */
  var T = function (tl, en) { return D.t ? D.t(tl, en) : tl; };
  /* an error that can be said again in the other language after a switch */
  function E(tl, en) { var e = new Error(T(tl, en)); e.tl = tl; e.en = en; return e; }
  function said(e) { return e && e.tl ? T(e.tl, e.en) : (e && e.message) || ''; }

  /* ---------- JSZip (vendored, MIT), loaded only when a Word file is used ---------- */
  var zipP = null;
  function loadZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (zipP) return zipP;
    zipP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/assets/jszip.min.js';
      s.onload = function () { res(window.JSZip); };
      s.onerror = function () { zipP = null; rej(E('Hindi ma-load ang pambasa ng Word file. Tingnan ang internet at subukan ulit.', "Can't load the Word file reader. Check your internet and try again.")); };
      document.head.appendChild(s);
    });
    return zipP;
  }

  /* ---------- dates and times ---------- */
  var MONTHS = {
    enero: 1, january: 1, jan: 1, ene: 1,
    pebrero: 2, febrero: 2, february: 2, feb: 2, peb: 2,
    marso: 3, march: 3, mar: 3,
    abril: 4, april: 4, apr: 4, abr: 4,
    mayo: 5, may: 5,
    hunyo: 6, june: 6, jun: 6, hun: 6,
    hulyo: 7, july: 7, jul: 7, hul: 7,
    agosto: 8, august: 8, aug: 8, ago: 8,
    setyembre: 9, septiyembre: 9, setiyembre: 9, september: 9, sept: 9, sep: 9, set: 9,
    oktubre: 10, october: 10, oct: 10, okt: 10,
    nobyembre: 11, november: 11, nov: 11, nob: 11,
    disyembre: 12, december: 12, dec: 12, dis: 12
  };
  var MRE = '(' + Object.keys(MONTHS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')';
  var DAYW = '(?:(?:linggo|lunes|martes|miyerkules|miyerkoles|huwebes|biyernes|sabado|sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thurs|fri|sat)\\.?,?\\s*)?';
  /* month-first, day-first, ISO, numeric */
  var DATE_SRC = [
    DAYW + MRE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?',
    DAYW + '(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:ng\\s+|of\\s+)?' + MRE + '\\.?(?:\\s*,?\\s*(\\d{4}))?',
    '(\\d{4})-(\\d{1,2})-(\\d{1,2})',
    '(\\d{1,2})[\\/.](\\d{1,2})[\\/.](\\d{4}|\\d{2})'
  ];
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(y, m, d) {
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31 || y < 1880 || y > 2100) return '';
    var t = new Date(y, m - 1, d); if (t.getMonth() !== m - 1) return '';
    return y + '-' + pad(m) + '-' + pad(d);
  }
  /* all dates in a piece of text, in order: {iso, index, len, yearless} */
  function findDates(text, refYear, needYear) {
    var out = [], taken = [];
    DATE_SRC.forEach(function (src, k) {
      var re = new RegExp('(^|[^\\w])' + src + '(?![\\w])', 'gi'), m;
      while ((m = re.exec(text))) {
        var at = m.index + m[1].length, len = m[0].length - m[1].length, y, mo, d, yl = false;
        if (k === 0) { mo = MONTHS[m[2].toLowerCase()]; d = +m[3]; y = m[4] ? +m[4] : 0; }
        else if (k === 1) { d = +m[2]; mo = MONTHS[m[3].toLowerCase()]; y = m[4] ? +m[4] : 0; }
        else if (k === 2) { y = +m[2]; mo = +m[3]; d = +m[4]; }
        else { var a = +m[2], b = +m[3]; y = +m[4]; if (y < 100) y += y > 40 ? 1900 : 2000; if (a > 12) { d = a; mo = b; } else { mo = a; d = b; } }
        if (!y) { if (needYear) continue; yl = true; y = refYear || new Date().getFullYear(); }
        /* "may 2 anak": a bare "May"/"Mar" with a small number and no year is not a date in running text */
        if (yl && k === 0 && /^(may|mar|set|ago|dis)$/i.test(m[2])) continue;
        var v = iso(y, mo, d); if (!v) continue;
        if (taken.some(function (t) { return at < t[1] && at + len > t[0]; })) continue;
        taken.push([at, at + len]);
        out.push({ iso: v, index: at, len: len, yearless: yl });
      }
    });
    return out.sort(function (a, b) { return a.index - b.index; });
  }
  W.findDates = findDates;
  function firstDate(text, refYear) { var d = findDates(text, refYear, false); return d.length ? d[0] : null; }
  /* a date written without a year: use the year that puts it on or after the day of passing */
  function fixYear(dt, died) {
    if (!dt || !dt.yearless || !died) return dt ? dt.iso : '';
    var v = dt.iso, y = +died.slice(0, 4);
    v = y + v.slice(4); if (v < died) v = (y + 1) + v.slice(4);
    return v;
  }
  var TIME_RE = /(?:alas[-\s]?|ika[-\s]?)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|n\.?\s?u\.?|n\.?\s?h\.?|n\.?\s?g\.?|ng\s+(?:umaga|hapon|gabi|tanghali|madaling[-\s]araw)|(?:sa|ng)\s+tanghali)?(?![\w\/-])/gi;
  function findTimes(text) {
    var out = [], m; TIME_RE.lastIndex = 0;
    while ((m = TIME_RE.exec(text))) {
      var h = +m[1], mi = m[2] ? +m[2] : 0, ap = (m[3] || '').toLowerCase().replace(/[\s.]/g, ''), word = /alas|ika/i.test(m[0]);
      if (!m[2] && !ap && !word) continue; /* a bare number is not a time */
      if (h > 23 || mi > 59) continue;
      if (/^(pm|nh|ng|nggabi|nghapon)$/.test(ap) && h < 12) h += 12;
      else if (/tanghali/.test(ap) && h < 12) h = h === 12 ? 12 : (h < 6 ? h + 12 : h);
      else if (/^(am|nu|ngumaga|ngmadaling-araw|ngmadalingaraw)$/.test(ap) && h === 12) h = 0;
      else if (!ap && word && h >= 1 && h <= 6) h += 12; /* "alas-7" alone is usually evening at a wake */
      out.push({ t: pad(h) + ':' + pad(mi), index: m.index, len: m[0].length });
    }
    return out;
  }
  W.findTimes = findTimes;

  /* ---------- reading the file ---------- */
  function readAsText(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(E('Hindi mabasa ang file.', "Can't read the file.")); }; r.readAsText(file); }); }
  function readAsBuf(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(E('Hindi mabasa ang file.', "Can't read the file.")); }; r.readAsArrayBuffer(file); }); }

  /* Word's XML into blocks in reading order: {t:'p', text} and {t:'table', rows:[[cell text,...],...]} */
  function blocksFromXml(xml) {
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var body = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement, out = [];
    function ptext(p) {
      var s = '';
      (function rec(n) {
        for (var c = n.firstElementChild; c; c = c.nextElementSibling) {
          var ln = c.localName;
          if (ln === 'txbxContent' || ln === 'Fallback' || ln === 'del' || ln === 'delText' || ln === 'instrText' || ln === 'pPr' || ln === 'rPr') continue;
          if (ln === 't') s += c.textContent;
          else if (ln === 'tab') s += ' ';
          else if (ln === 'br' || ln === 'cr') s += '\n';
          else if (ln === 'noBreakHyphen') s += '-';
          else rec(c);
        }
      })(p);
      return s;
    }
    function boxes(p, into) {
      (function rec(n) {
        for (var c = n.firstElementChild; c; c = c.nextElementSibling) {
          if (c.localName === 'Fallback') continue;
          if (c.localName === 'txbxContent') walk(c, into); else rec(c);
        }
      })(p);
    }
    function cellText(tc) { var b = []; walk(tc, b); return b.map(function (x) { return x.t === 'p' ? x.text : x.rows.map(function (r) { return r.join(' · '); }).join('\n'); }).join('\n').trim(); }
    function walk(node, into) {
      for (var c = node.firstElementChild; c; c = c.nextElementSibling) {
        var ln = c.localName;
        if (ln === 'Fallback' || ln === 'sectPr') continue;
        if (ln === 'p') { into.push({ t: 'p', text: ptext(c) }); boxes(c, into); }
        else if (ln === 'tbl') {
          var rows = [];
          for (var tr = c.firstElementChild; tr; tr = tr.nextElementSibling) {
            if (tr.localName !== 'tr') continue;
            var cells = [];
            for (var tc = tr.firstElementChild; tc; tc = tc.nextElementSibling) if (tc.localName === 'tc') cells.push(cellText(tc));
            rows.push(cells);
          }
          into.push({ t: 'table', rows: rows });
        } else walk(c, into);
      }
    }
    walk(body, out);
    return out;
  }

  var IMG = /\.(jpe?g|png|gif|bmp|webp)$/i;
  /* returns {blocks, photo: Blob|null} */
  W.readFile = function (file) {
    var name = (file.name || '').toLowerCase();
    if (/\.doc$/.test(name) || /\.(dot|rtf|odt|pages)$/.test(name)) return Promise.reject(E('Hindi pa mabasa ang ganitong file. Sa Word: File › Save As › Word Document (.docx). Sa Google Docs: File › Download › Microsoft Word (.docx). Saka i-upload ulit.', "Akay can't read this kind of file yet. In Word: File › Save As › Word Document (.docx). In Google Docs: File › Download › Microsoft Word (.docx). Then upload it again."));
    if (/\.pdf$/.test(name)) return Promise.reject(E('PDF ito. Word file (.docx) ang nababasa ng Akay. Kung nasa Word pa ang orihinal, iyon ang i-upload.', 'This is a PDF. Akay reads Word files (.docx). If you still have the original in Word, upload that.'));
    if (/\.txt$/.test(name) || /^text\//.test(file.type)) return readAsText(file).then(function (t) { return { blocks: t.replace(/\r/g, '').split('\n').map(function (l) { return { t: 'p', text: l }; }), photo: null }; });
    if (file.size > 25 * 1024 * 1024) return Promise.reject(E('Masyadong malaki ang file (lampas 25 MB). Subukang tanggalin ang malalaking larawan sa Word bago i-upload.', 'The file is too big (over 25 MB). Try removing the large pictures in Word before uploading.'));
    return Promise.all([loadZip(), readAsBuf(file)]).then(function (a) { return a[0].loadAsync(a[1]); }).catch(function (e) {
      throw /pambasa/.test(e.tl || e.message) ? e : E('Hindi ito mabasa bilang Word file (.docx). Buksan sa Word o Google Docs at i-save bilang .docx, saka subukan ulit.', "Can't read this as a Word file (.docx). Open it in Word or Google Docs and save it as .docx, then try again.");
    }).then(function (zip) {
      var main = zip.file('word/document.xml');
      if (!main) throw E('Walang laman na mabasa sa file na ito. Word file (.docx) ba ito?', 'There is nothing to read in this file. Is it a Word file (.docx)?');
      var media = []; zip.forEach(function (p, f) { if (/^word\/media\//.test(p) && IMG.test(p) && !f.dir) media.push(f); });
      return main.async('string').then(function (xml) {
        var blocks = blocksFromXml(xml);
        if (!media.length) return { blocks: blocks, photo: null };
        return Promise.all(media.map(function (f) { return f.async('blob').then(function (b) { return { name: f.name, blob: b }; }); })).then(function (imgs) {
          imgs = imgs.filter(function (x) { return x.blob.size > 8000; }).sort(function (a, b) { return b.blob.size - a.blob.size; });
          return { blocks: blocks, photo: imgs.length ? imgs[0].blob : null };
        });
      });
    });
  };

  /* ---------- turning text into page details ---------- */
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, ' ').replace(/[*_#•·]/g, ' ').replace(/\s+/g, ' ').trim(); }
  var LABELS = [
    ['name', ['buong pangalan', 'pangalan ng pumanaw', 'pangalan ng yumao', 'pangalan', 'full name', 'name of the deceased', 'name']],
    ['nick', ['palayaw', 'nickname', 'kilala bilang', 'tawag', 'known as']],
    ['born', ['petsa ng kapanganakan', 'kapanganakan', 'ipinanganak', 'isinilang', 'kaarawan', 'date of birth', 'birthday', 'birth', 'born']],
    ['died', ['petsa ng pagpanaw', 'pagpanaw', 'pumanaw', 'namatay', 'yumao', 'sumakabilang buhay', 'sumakabilang-buhay', 'date of death', 'date of passing', 'death', 'died', 'passed away', 'passing']],
    ['addrNote', ['landmark o paalala', 'landmark', 'paalala', 'direksyon', 'directions']],
    ['first', ['unang gabi ng lamay', 'unang gabi', 'simula ng lamay', 'first night of the wake', 'first night', 'start of the wake', 'wake starts']],
    ['nightly', ['oras ng prayer service gabi-gabi', 'oras ng prayer service', 'prayer service gabi-gabi', 'prayer service', 'oras ng dasal', 'dasal', 'time of the nightly prayer service', 'time of nightly prayer service', 'nightly prayer service', 'nightly service', 'nightly prayer', 'prayer']],
    ['interTime', ['oras ng libing', 'interment time', 'burial time', 'time of interment', 'time of burial']],
    ['interPlace', ['saan ang libing', 'lugar ng libing', 'huling hantungan', 'sementeryo', 'cemetery', 'place of interment', 'place of burial', 'burial place', 'where is the burial', 'final resting place', 'resting place', 'crematorium', 'memorial park']],
    ['massPlace', ['service/mass bago ang libing', 'service o mass bago ang libing', 'service/mass', 'misa bago ang libing', 'misa', 'service/mass before the burial', 'service or mass before the burial', 'mass before the burial', 'service before the burial', 'funeral mass', 'funeral service', 'necrological service', 'memorial service', 'mass', 'service']],
    ['inter', ['petsa ng libing', 'libing', 'interment', 'burial', 'cremation', 'date of interment', 'date of burial']],
    ['addr', ['address ng lamay', 'lugar ng lamay', 'lamay', 'burol', 'nakaburol sa', 'nakahimlay sa', 'wake address', 'address of the wake', 'wake', 'viewing', 'venue', 'address']],
    ['cName', ['contact person', 'makipag-ugnayan kay', 'kontakin si', 'contact']],
    ['cPhone', ['contact number', 'numero ng contact', 'cellphone number', 'cellphone', 'mobile number', 'mobile', 'telepono', 'phone', 'numero', 'cp no', 'cp']],
    ['cFb', ['facebook o messenger link', 'facebook ng contact person', "contact person's facebook", "contact's facebook", 'facebook of contact person', 'facebook or messenger link', 'facebook', 'messenger', 'fb']],
    ['crName', ['gumawa ng page', 'gumawa', 'page made by', 'made the page']],
    ['crRel', ['relasyon ng gumawa', "page maker's relationship", 'relationship of the page maker']],
    ['cRel', ['relasyon sa pumanaw', 'relasyon', 'relationship to the deceased', 'relationship']],
    ['qrWallet', ['wallet', 'e-wallet']],
    ['qrAcct', ['pangalan ng account', 'account name']],
    ['obit', ['mensahe o obituary', 'maikling mensahe o obituary', 'mensahe', 'obituary', 'obitwaryo', 'talambuhay', 'message or obituary', 'tribute', 'message']]
  ];
  var ALIAS = [];
  LABELS.forEach(function (l) { l[1].forEach(function (a) { ALIAS.push([a, l[0]]); }); });
  ALIAS.sort(function (a, b) { return b[0].length - a[0].length; });
  function labelKey(lbl) {
    var n = norm(lbl).replace(/[:\-–—]+$/, '').trim();
    if (!n || n.length > 48) return '';
    for (var i = 0; i < ALIAS.length; i++) { var a = ALIAS[i][0]; if (n === a || n.indexOf(a + ' ') === 0 && n.length - a.length < 18) return ALIAS[i][1]; }
    return '';
  }
  W.labelKey = labelKey;
  var HEAD_STOP = /^(hal\.|e\.g\.|detalye|details|made by|in loving memory|in memory|in memoriam|sa mapagmahal na alaala|sa alaala|pag-alala|obituary|obitwaryo|programa|program|lamay|burol|salamat|maraming salamat|paalam|pagpupugay|celebration of life|pagdiriwang ng buhay|funeral|necrological|schedule|iskedyul|akay)/i;
  var SCHED_HEAD = /^(petsa|araw|date)$/;

  /* blocks → {fields:{key:{v,guess}}, sched:[...]} */
  W.extract = function (blocks) {
    var F = {}, lines = [], sched = [], schedTable = null;
    function put(k, v, guess) { v = String(v == null ? '' : v).trim(); if (!v) return; if (F[k] && !F[k].guess) return; if (F[k] && guess) return; F[k] = { v: v, guess: !!guess }; }
    blocks.forEach(function (b) {
      if (b.t === 'p') { b.text.split('\n').forEach(function (l) { lines.push({ text: l.trim() }); }); return; }
      var head = (b.rows[0] || []).map(function (c) { return norm(c.split('\n')[0]); });
      if (head.length >= 3 && head.some(function (h) { return SCHED_HEAD.test(h); }) && head.some(function (h) { return /^(ano|okasyon|event|gawain|program)$/.test(h); })) { schedTable = { head: head, rows: b.rows.slice(1) }; return; }
      b.rows.forEach(function (cells) {
        if (cells.length >= 2 && labelKey(cells[0].split('\n')[0])) lines.push({ label: cells[0].split('\n')[0], value: cells.slice(1).join('\n').trim(), tbl: 1 });
        else cells.forEach(function (c) { c.split('\n').forEach(function (l) { lines.push({ text: l.trim(), tbl: 1 }); }); });
      });
    });

    /* 1) labelled lines ("Libing: Disyembre 22, 9:00 AM") and table rows */
    var used = {}, last = '', inObit = false, obit = [], lab = {};
    lines.forEach(function (ln, i) {
      var label = ln.label, value = ln.value;
      if (label == null) {
        var m = /^([^:]{2,48}):\s*(.*)$/.exec(ln.text);
        if (m && /\d$/.test(m[1]) && /^\d{2}/.test(m[2])) m = null; /* "... at 7:00 PM": a time, not a label */
        if (m && labelKey(m[1])) { label = m[1]; value = m[2]; }
        else if (ln.text && labelKey(ln.text) === 'obit' && ln.text.length < 40) { label = ln.text; value = ''; }
      }
      if (label != null) {
        var k = labelKey(label);
        if (k === 'cRel' && last === 'crName') k = 'crRel';
        if (k === 'name' && last === 'crName') k = '';
        used[i] = 1; last = k; inObit = k === 'obit' && !ln.tbl;
        if (k === 'obit') { if (value) obit.push(value); return; }
        if (k) labelled(k, value || '');
        return;
      }
      if (ln.tbl || /^(schedule|iskedyul|programa|program|made by dunong)\b/i.test(ln.text)) inObit = false;
      if (inObit) { used[i] = 1; obit.push(ln.text); }
    });
    function labelled(k, v) { if (!v) return; lab[k] = lab[k] || []; lab[k].push(v); }
    var died0 = '';
    if (lab.died) { var dd = firstDate(lab.died[0]); if (dd && !dd.yearless) died0 = dd.iso; }
    var refY = died0 ? +died0.slice(0, 4) : new Date().getFullYear();
    Object.keys(lab).forEach(function (k) {
      var v = lab[k][0];
      if (k === 'born' || k === 'died' || k === 'first') { var d = firstDate(v, refY); if (d) put(k, k === 'first' ? fixYear(d, died0) : d.iso); return; }
      if (k === 'nightly' || k === 'interTime') { var t = findTimes(v); if (t.length) put(k, t[0].t); return; }
      if (k === 'inter') {
        var di = firstDate(v, refY), ti = findTimes(v);
        if (di) put('inter', fixYear(di, died0));
        if (ti.length && !lab.interTime) put('interTime', ti[0].t);
        var rest = cutOut(v, di ? [di] : [], ti);
        if (rest.length >= 4 && !lab.interPlace) put('interPlace', rest);
        return;
      }
      if (k === 'cPhone') { var ph = /(\+?63|0)\s?9\d{2}[\s-]?\d{3}[\s-]?\d{4}/.exec(v); put(k, ph ? ph[0] : v); return; }
      if (k === 'qrWallet') { var w = /gcash/i.test(v) ? 'gcash' : /maya/i.test(v) ? 'maya' : v.trim() ? 'other' : ''; put(k, w); return; }
      if (k === 'massPlace') { put(k, v.replace(/\s*\n\s*/g, ', ')); return; }
      if (k === 'addr') {
        var ad = findDates(v, refY, false), at = findTimes(v);
        if (ad.length && !lab.first) put('first', fixYear(ad[0], died0));
        if (at.length && !lab.nightly) put('nightly', at[0].t);
        put(k, (ad.length || at.length ? cutOut(v, ad, at) : v).replace(/\s*\n\s*/g, ', '));
        return;
      }
      put(k, v.replace(/\s*\n\s*/g, k === 'addr' || k === 'addrNote' ? ', ' : ' '));
    });
    if (obit.length) put('obit', tidyObit(obit));

    /* 2) free text: obituaries, programs and invitations written as sentences */
    var paras0 = lines.filter(function (ln, i) { return !used[i] && ln.text; }).map(function (ln) { return ln.text; });
    var all = paras0.join('\n'), free = [];
    paras0.forEach(function (t) { sentences(t).forEach(function (x) { free.push(x); }); });
    var range = new RegExp('(' + DATE_SRC[0] + '|' + DATE_SRC[1] + ')\\s*(?:–|—|-|~|to|hanggang)\\s*(' + DATE_SRC[0] + '|' + DATE_SRC[1] + ')', 'i');
    free.forEach(function (t) {
      if (F.born && F.died) return;
      var r = range.exec(t); if (!r) return;
      var ds = findDates(t, 0, true); if (ds.length >= 2) { put('born', ds[0].iso, true); put('died', ds[1].iso, true); }
    });
    free.forEach(function (t) {
      var ds = findDates(t, 0, true); if (!ds.length) return;
      if (/(ipinanganak|isinilang|born|kapanganakan)/i.test(t)) put('born', ds[0].iso, true);
      if (/(pumanaw|namatay|yumao|sumakabilang|binawian|passed away|passed on|died|called home|went home to the lord|went to be with the lord|entered (?:into )?(?:his |her |their )?eternal rest|pagpanaw|kinuha na ng panginoon)/i.test(t)) put('died', ds[ds.length > 1 && /(ipinanganak|born)/i.test(t) ? 1 : 0].iso, true);
    });
    var died = F.died ? F.died.v : '';
    var ry = died ? +died.slice(0, 4) : new Date().getFullYear();
    var ph2 = /(\+?63|0)\s?9\d{2}[\s-]?\d{3}[\s-]?\d{4}/.exec(all); if (ph2) put('cPhone', ph2[0], true);
    var fb = /(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|m\.me)\/[^\s,;)<>"]+/i.exec(all); if (fb) put('cFb', fb[0].replace(/[.,]$/, ''), true);
    free.forEach(function (t, i) {
      var s = t;
      if (/(nakaburol|nakahimlay|nakalagak|ang lamay|ang burol|lamay ay|burol ay|wake will be held|wake is at|the wake (?:is|will)|lying in state|lies in state|lie in state|in repose|viewing)/i.test(s)) {
        var a = /(?:\bsa\b|\bat\b|:)\s+(.{6,200})$/i.exec(s.replace(/^.*?(nakaburol|nakahimlay|nakalagak|lamay|burol|wake|lying in state|lies in state|lie in state|in repose|viewing)/i, ''));
        if (a) { var addr = cutOut(a[1], findDates(a[1], ry, false), findTimes(a[1])); if (addr.length >= 6) put('addr', addr, true); }
        var fd = findDates(s, ry, false); if (fd.length) put('first', fixYear(fd[0], died), true);
      }
      if (/(gabi-gabi|tuwing gabi|nightly|every night|each night|every evening|evening prayer|novena|nobena)/i.test(s)) { var nt = findTimes(s); if (nt.length) put('nightly', nt[0].t, true); }
      if (/(ililibing|libing|interment|burial|buried|laid to rest|final resting place|inurnment|huling hantungan|cremation|cremate)/i.test(s)) {
        var di2 = findDates(s, ry, false), ti2 = findTimes(s);
        if (di2.length) put('inter', fixYear(di2[di2.length - 1], died), true);
        if (ti2.length) put('interTime', ti2[ti2.length - 1].t, true);
        var pl = /((?:[A-Z0-9][\w.'’-]*\s+){0,5}(?:Memorial Park|Memorial Gardens?|Cemetery|Public Cemetery|Catholic Cemetery|Crematorium|Columbarium|Sementeryo|Himlayan|Gardens|Park)(?:[\s,]+[A-Z][\w.'’-]*){0,4})/.exec(s);
        if (pl) put('interPlace', pl[1].trim().replace(/[,.]$/, ''), true);
      }
      if (/(\bmisa\b|\bmass\b|funeral service|memorial service|necrological|requiem|worship service bago|worship service before|thanksgiving service)/i.test(s) && !/(gabi-gabi|nightly|every night)/i.test(s)) {
        var mt = findTimes(s), mp = /(?:\bsa\b|\bat\b)\s+((?:[A-Z][\w.'’-]*\s*){1,8}(?:Parish|Church|Chapel|Cathedral|Simbahan|Kapilya|Shrine|Templo|Iglesia)?[^.;]*)/.exec(s);
        var bits = []; if (mt.length) bits.push(D.fmtTime(mt[0].t)); if (mp) bits.push(cutOut(mp[1], findDates(mp[1], ry, false), findTimes(mp[1])));
        if (bits.length) put('massPlace', bits.join(', ').slice(0, 200), true);
      }
      var ct = /(?:makipag-ugnayan kay|makipag-ugnayan kina|makipag-ugnayan lamang kay|tumawag o mag-text kay|tumawag kay|mag-text kay|kontakin si|please contact|contact person|for inquiries,? contact|for details,? contact|call or text|contact)\s*:?\s+((?:Gng\.|G\.|Bb\.|Mrs?\.|Ms\.|Ptr\.|Pastor|Bro\.|Sis\.)?\s*[A-ZÑ][\wñÑ.'’-]*(?:\s+(?:dela|de|del|delos|de los|y|[A-ZÑ][\wñÑ.'’-]*)){1,5})(?:\s*\(([^)]{2,40})\))?/.exec(s);
      if (ct) { put('cName', ct[1].trim(), true); if (ct[2] && !/\d/.test(ct[2])) put('cRel', ct[2].trim(), true); }
      var mem = /(?:in loving memory of|in memory of|celebrating the life of|sa mapagmahal na alaala ni|sa alaala ni|pagpanaw ni|pumanaw na si|namayapa na si)\s+([A-ZÑ][^,.;\n]{3,80})/i.exec(s);
      if (mem) put('name', mem[1].trim(), true);
      else if (/^(in loving memory( of)?|in memory of|sa mapagmahal na alaala( ni)?|sa alaala( ni)?)$/i.test(s.trim()) && free[i + 1] && looksName(free[i + 1])) put('name', free[i + 1], true);
    });
    if (!F.name) { for (var j = 0; j < Math.min(free.length, 8); j++) if (looksName(free[j])) { put('name', free[j], true); break; } }
    if (F.name) F.name.v = titleName(F.name.v);
    if (!F.obit) {
      var paras = paras0.filter(function (t) { return t.length >= 90 && !/(\bakay\b|damayan\.dunong|i-type ang detalye|kopya ito ng page|type the details|copy of the page|nakaburol|nakahimlay|ililibing|ihahatid|interment|wake will|the wake|laid to rest|makipag-ugnayan|contact|gcash|maya|abuloy)/i.test(t); });
      if (paras.length) put('obit', tidyObit(paras), true);
    }

    /* 3) a schedule table (Akay's own Word file has one) */
    if (schedTable) {
      var h = schedTable.head, ci = function (re) { for (var q = 0; q < h.length; q++) if (re.test(h[q])) return q; return -1; };
      var cD = ci(/^(petsa|araw|date)$/), cT = ci(/^(oras|time)$/), cW = ci(/^(ano|okasyon|event|gawain|program)$/), cP = ci(/^(saan|lugar|place|venue)$/);
      schedTable.rows.forEach(function (r) {
        var dt = cD >= 0 ? firstDate(r[cD] || '', ry) : null; if (!dt) return;
        var tm = cT >= 0 ? findTimes(r[cT] || '') : [], title = cW >= 0 ? (r[cW] || '').trim() : '';
        title = tlTitle(title);
        sched.push({ kind: kindOf(title), title: title, date: fixYear(dt, died), time: tm.length ? tm[0].t : '', place: cP >= 0 ? (r[cP] || '').trim() : '' });
      });
    }
    return { fields: F, sched: sched };
  };
  /* split a paragraph into sentences without breaking "St. John" or "Brgy. San Isidro" */
  var ABBR = /\b(st|sta|sto|brgy|bgy|dr|mr|mrs|ms|jr|sr|ptr|rev|fr|msgr|bro|sis|gng|g|bb|atty|engr|no|blk|ave|hwy|inc|corp|vda|p|ph|a\.m|p\.m|n\.u|n\.h|[a-z])\.$/i;
  function sentences(t) {
    var out = [], cur = '', parts = t.split(/(?<=[.!?])\s+/);
    parts.forEach(function (p) { cur = cur ? cur + ' ' + p : p; if (!ABBR.test(cur) && /[.!?]$/.test(cur)) { out.push(cur); cur = ''; } });
    if (cur) out.push(cur);
    return out;
  }
  /* schedule titles Akay wrote in English (an English Word file) are kept the way Akay saves them, in Tagalog;
     the page shows them in the reader's language. What the family typed stays as typed. */
  var STITLE = [['Unang gabi ng lamay', 'First night of the wake'], ['Huling gabi ng lamay', 'Last night of the wake'], ['Lamay', 'Wake'], ['Libing', 'Burial'], ['Service/Mass bago ang libing', 'Service/Mass before the burial']];
  function tlTitle(t) {
    for (var i = 0; i < STITLE.length; i++) {
      var en = STITLE[i][1];
      if (t.toLowerCase() === en.toLowerCase()) return STITLE[i][0];
      if (t.toLowerCase().indexOf(en.toLowerCase() + ': ') === 0) return STITLE[i][0] + t.slice(en.length);
    }
    return t;
  }
  function showTitle(t) { return D.schedTitle ? D.schedTitle(t) : t; }
  function kindOf(t) { t = norm(t); if (/libing|interment|burial|buried|cremation/.test(t) && !/bago|before/.test(t)) return 'interment'; if (/huling gabi|last night/.test(t)) return 'last'; if (/mass|misa|service|necrological/.test(t)) return 'prayer'; if (/lamay|burol|wake|gabi/.test(t)) return 'lamay'; return 'other'; }
  function cutOut(text, dates, times) {
    var spans = [].concat(dates || [], times || []).map(function (x) { return [x.index, x.index + x.len]; }).sort(function (a, b) { return b[0] - a[0]; });
    spans.forEach(function (s) { text = text.slice(0, s[0]) + ' ' + text.slice(s[1]); });
    return text.replace(/\s+/g, ' ').replace(/^(\s|,|;|·|-|–|—|\bsa\b|\bat\b|\bng\b|\bon\b|\bng umaga\b|\bng hapon\b|\bng gabi\b)+/gi, '').replace(/(\s|,|;|\.|·|-|–|—|\bsa\b|\bat\b|\bsimula\b|\bmula\b|\bnoong\b|\bhanggang\b|\bfrom\b|\bstarting\b|\bon\b|\bng\b|\bng gabi\b)+$/gi, '').trim();
  }
  function looksName(t) {
    t = (t || '').trim();
    if (t.length < 5 || t.length > 70 || /\d|@|:|\//.test(t) || HEAD_STOP.test(t)) return false;
    var w = t.split(/\s+/); if (w.length < 2 || w.length > 7) return false;
    var caps = w.filter(function (x) { return /^[A-ZÑ"“(]/.test(x) || /^(de|dela|del|delos|de los|san|sta|y|jr\.?|sr\.?|iii|ii)$/i.test(x); }).length;
    return caps >= w.length - 1;
  }
  function titleName(t) {
    t = t.replace(/^["“]|["”]$/g, '').trim();
    if (t !== t.toUpperCase()) return t;
    return t.toLowerCase().replace(/(^|[\s.'-])([a-zñ])/g, function (m, a, b) { return a + b.toUpperCase(); }).replace(/\b(Iii|Ii|Iv)\b/g, function (m) { return m.toUpperCase(); });
  }
  function tidyObit(parts) {
    var s = parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (s.length <= 2000) return s;
    s = s.slice(0, 2000); var cut = Math.max(s.lastIndexOf('. '), s.lastIndexOf('.\n'));
    return cut > 1200 ? s.slice(0, cut + 1) : s;
  }

  /* ---------- the upload card: pick a file, see what was found, choose what to fill ---------- */
  var NAMES = {
    name: 'Buong pangalan', nick: 'Palayaw', born: 'Kapanganakan', died: 'Pagpanaw', addr: 'Address ng lamay', addrNote: 'Landmark',
    first: 'Unang gabi ng lamay', nightly: 'Prayer service gabi-gabi', inter: 'Petsa ng libing', interTime: 'Oras ng libing', interPlace: 'Saan ang libing',
    massPlace: 'Service/Mass bago ang libing', cName: 'Contact person', cRel: 'Relasyon sa pumanaw', cPhone: 'Contact number', cFb: 'Facebook ng contact',
    qrWallet: 'Wallet', qrAcct: 'Pangalan ng account', crName: 'Gumawa ng page', crRel: 'Relasyon ng gumawa', obit: 'Mensahe o obituary'
  };
  var NAMES_EN = {
    name: 'Full name', nick: 'Nickname', born: 'Born', died: 'Passed away', addr: 'Wake address', addrNote: 'Landmark',
    first: 'First night of the wake', nightly: 'Nightly prayer service', inter: 'Burial date', interTime: 'Burial time', interPlace: 'Place of burial',
    massPlace: 'Service/Mass before the burial', cName: 'Contact person', cRel: 'Relationship to the deceased', cPhone: 'Contact number', cFb: "Contact's Facebook",
    qrWallet: 'Wallet', qrAcct: 'Account name', crName: 'Page made by', crRel: "Page maker's relationship", obit: 'Message or obituary'
  };
  function nm(k) { return T(NAMES[k], NAMES_EN[k]); }
  var ORDER = Object.keys(NAMES);
  function show(k, v) {
    if (/^(born|died|first|inter)$/.test(k)) return D.fmtDate(v);
    if (/^(nightly|interTime)$/.test(k)) return D.fmtTime(v);
    if (k === 'qrWallet') return D.walletLabel ? D.walletLabel(v) : v;
    return v;
  }
  /* words a page passes in Tagalog, with their English; a page may also pass a function that returns the words */
  var KNOWN = {
    'Punan ang detalye mula sa Word file': 'Fill in the details from a Word file',
    'I-upload ang Word file (.docx) na may tamang detalye, gaya ng obituary, programa, o ang Word file na na-download dito dati.': 'Upload a Word file (.docx) with the right details, like an obituary, a program, or the Word file you downloaded here before.',
    'i-tap ang "I-save ang detalye" at "I-save ang schedule"': 'you tap "Save details" and "Save schedule"'
  };
  function words(v, tl, en) {
    if (typeof v === 'function') return v();
    if (v) return KNOWN[v] ? T(v, KNOWN[v]) : v;
    return T(tl, en);
  }
  /* opt: {keys:[...], get(key) -> current value, apply(values, {photo, sched}), photo: bool, sched: bool,
     title, lead, saveWord (words or a function that returns them in the chosen language)} */
  W.mount = function (box, opt) {
    box.innerHTML = '<div class="wordin"><span class="i" aria-hidden="true">📄</span><div><b data-w="h"></b>' +
      '<p data-w="lead"></p>' +
      '<div class="actions"><label class="btn sm soft"><span data-w="pick"></span><input type="file" data-w="file" hidden accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"></label>' +
      (opt.template === false ? '' : '<button type="button" class="btn sm line" data-w="tpl"></button>') + '</div>' +
      '<p class="hint" data-w="st"></p><div data-w="rev" hidden></div></div></div>';
    var q = function (n) { return box.querySelector('[data-w="' + n + '"]'); }, found = null, photoUrl = '', fname = '';
    var mine = {}; box._wordMount = mine;
    /* the status line is kept as a function, so a language switch can write it again */
    var stF = null;
    function st(f) { stF = f; q('st').innerHTML = f ? f() : ''; }
    function paint() {
      q('h').innerHTML = words(opt.title, 'May naka-type na ba sa Word?', 'Already typed it in Word?');
      q('lead').innerHTML = words(opt.lead, 'I-upload ang Word file (.docx) ng obituary, programa, o page na ginawa ninyo dati, para hindi na i-type ulit.', 'Upload the Word file (.docx) of an obituary, a program, or a page you made before, so you don\'t have to type it again.') +
        T(' Dito lang sa phone o computer ninyo ito binabasa: <b style="display:inline">hindi ipinapadala ang file kahit saan</b>, at kayo ang pipili kung alin ang ilalagay.', ' It is read only here on your phone or computer: <b style="display:inline">the file is not sent anywhere</b>, and you choose what goes in.');
      q('pick').textContent = T('📂 Pumili ng Word file', '📂 Choose a Word file');
      if (q('tpl')) q('tpl').textContent = T('⬇️ Word template na pupunan', '⬇️ Word template to fill in');
      if (stF) q('st').innerHTML = stF();
    }
    paint();
    if (q('tpl')) q('tpl').onclick = function () { W.download({}, T('Akay - Word template.docx', 'Akay - Word template.docx'), true).catch(function (e) { st(function () { return D.esc(said(e)); }); }); };
    q('file').onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      fname = f.name;
      st(function () { return D.esc(T('Binabasa ang ', 'Reading ') + fname + '…'); }); q('rev').hidden = true;
      W.readFile(f).then(function (r) {
        var x = W.extract(r.blocks); found = { fields: x.fields, sched: x.sched, photo: opt.photo ? r.photo : null };
        if (opt.sched && !found.sched.length) { var fv = {}; Object.keys(x.fields).forEach(function (k) { fv[k] = x.fields[k].v; }); found.sched = W.makeSched(fv); }
        if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = found.photo ? URL.createObjectURL(found.photo) : '';
        render();
      }).catch(function (e) { st(function () { return '<b style="color:var(--red)">' + D.esc(said(e)) + '</b>'; }); });
    };
    function render(keep) {
      var F = found.fields, keys = ORDER.filter(function (k) { return opt.keys.indexOf(k) >= 0 && F[k]; });
      var n = keys.length + (found.photo ? 1 : 0) + (opt.sched && found.sched.length ? 1 : 0);
      if (!n) { st(function () { return T('<b>Wala kaming nakitang detalye na mailalagay mula sa ' + D.esc(fname) + '.</b> Subukan ang Word template sa itaas: i-type ang detalye sa tabi ng bawat label, saka i-upload.', '<b>We found no details to fill in from ' + D.esc(fname) + '.</b> Try the Word template above: type the details next to each label, then upload it.'); }); return; }
      var guesses = keys.some(function (k) { return F[k].guess; }), G = T('hula', 'guess');
      st(null);
      var s = '<p style="margin:10px 0 4px"><b>' + T('Nakita sa ', 'Found in ') + D.esc(fname) + ':</b> ' + n + T(' detalye. Tingnan isa-isa at i-uncheck ang mali.', n === 1 ? ' detail. Check each one and uncheck what is wrong.' : ' details. Check each one and uncheck what is wrong.') + (guesses ? T(' Ang may tatak na <span class="wg">hula</span> ay hinulaan lang mula sa mga pangungusap.', ' Items marked <span class="wg">guess</span> were only guessed from the sentences.') : '') + '</p><ul class="wlist">';
      if (found.photo) { s += '<li><label><input type="checkbox" data-k="_photo"' + (opt.hasPhoto && opt.hasPhoto() ? '' : ' checked') + '><span class="wk">' + T('Larawan:', 'Photo:') + '</span> <span class="wv wph"><img src="' + photoUrl + '" alt=""><span>' + T('Pinakamalaking larawan sa file', 'The largest photo in the file') + (opt.hasPhoto && opt.hasPhoto() ? T(' (may larawan na kayo; i-check kung papalitan)', ' (you already have a photo; check this to replace it)') : '') + '</span></span></label></li>'; }
      keys.forEach(function (k) {
        var v = F[k].v, cur = (opt.get(k) || '').trim(), same = cur === v;
        var replace = cur && !same && !(opt.soft && opt.soft(k, cur));
        s += '<li><label><input type="checkbox" data-k="' + k + '"' + (same || (replace && F[k].guess) ? '' : ' checked') + '><span class="wk">' + nm(k) + (F[k].guess ? ' <span class="wg">' + G + '</span>' : '') + ':</span> <span class="wv' + (k === 'obit' ? ' long' : '') + '">' + D.esc(show(k, v)) + (same ? T(' <em>(pareho na)</em>', ' <em>(already the same)</em>') : replace ? ' <em>(' + T('papalitan: ', 'replaces: ') + D.esc(show(k, cur)).slice(0, 60) + ')</em>' : '') + '</span></label></li>';
      });
      if (opt.sched && found.sched.length) { var sn = found.sched.length; s += '<li><label><input type="checkbox" data-k="_sched" checked><span class="wk">Schedule:</span> <span class="wv">' + sn + T(' araw: ', sn === 1 ? ' item: ' : ' items: ') + found.sched.map(function (r) { return D.esc(D.fmtDate(r.date) + (r.title ? ' · ' + showTitle(r.title) : '')); }).join('; ') + T('<em> (papalitan ang schedule sa ibaba)</em>', '<em> (replaces the schedule below)</em>') + '</span></label></li>'; }
      s += '</ul><div class="actions"><button type="button" class="btn sm" data-w="go">' + T('Ilagay sa form', 'Put in the form') + '</button><button type="button" class="btn sm line" data-w="no">' + T('Huwag na', 'Never mind') + '</button></div>';
      q('rev').innerHTML = s; q('rev').hidden = false;
      /* after a language switch: keep what they checked and unchecked */
      if (keep) box.querySelectorAll('[data-k]').forEach(function (c) { if (c.dataset.k in keep) c.checked = keep[c.dataset.k]; });
      q('no').onclick = function () { q('rev').hidden = true; st(function () { return T('Walang inilagay.', 'Nothing was filled in.'); }); };
      q('go').onclick = function () {
        var vals = {}, extra = {};
        box.querySelectorAll('[data-k]').forEach(function (c) {
          if (!c.checked) return;
          var k = c.dataset.k;
          if (k === '_photo') extra.photo = found.photo; else if (k === '_sched') extra.sched = found.sched; else vals[k] = F[k].v;
        });
        var cnt = Object.keys(vals).length + (extra.photo ? 1 : 0) + (extra.sched ? 1 : 0);
        q('rev').hidden = true;
        if (!cnt) { st(function () { return T('Walang inilagay.', 'Nothing was filled in.'); }); return; }
        Promise.resolve(opt.apply(vals, extra)).then(function () {
          st(function () { return T('✓ Nailagay ang ' + cnt + ' detalye. <b style="display:inline">Pakibasa ulit ang bawat bahagi bago ', '✓ Filled in ' + cnt + (cnt === 1 ? ' detail' : ' details') + '. <b style="display:inline">Please read each part again before ') + words(opt.saveWord, 'gawin ang page', 'you make the page') + '.</b>'; });
        }).catch(function (e) { st(function () { return D.esc(said(e)); }); });
      };
    }
    /* a language switch: the words change; the review list is built again with the same checks */
    if (D.onLang) D.onLang(function () {
      if (box._wordMount !== mine || !document.contains(box)) return;
      paint();
      if (found && !q('rev').hidden) {
        var keep = {}; box.querySelectorAll('[data-k]').forEach(function (c) { keep[c.dataset.k] = c.checked; });
        render(keep);
      }
    });
  };

  /* the wizard's schedule: each night of the wake, the service, then the interment */
  W.makeSched = function (v) {
    var rows = [], first = v.first, inter = v.inter, addr = v.addr || '';
    if (!first) return rows;
    if (!inter || inter < first) { rows.push({ kind: 'lamay', title: 'Unang gabi ng lamay', date: first, time: v.nightly || '', place: addr }); return rows; }
    var d = first, n = 0;
    while (d < inter && n < 40) { var last = D.addDays(d, 1) === inter; rows.push({ kind: last ? 'last' : 'lamay', title: last ? 'Huling gabi ng lamay' : (n === 0 ? 'Unang gabi ng lamay' : 'Lamay'), date: d, time: v.nightly || '', place: addr }); d = D.addDays(d, 1); n++; }
    if (v.massPlace) rows.push({ kind: 'prayer', title: 'Service/Mass bago ang libing: ' + v.massPlace, date: inter, time: '', place: '' });
    rows.push({ kind: 'interment', title: 'Libing', date: inter, time: v.interTime || '', place: v.interPlace || '' });
    return rows;
  };
  /* the other way: a saved page's schedule back into the wizard's fields, for the Word file */
  W.fromSched = function (sched, interred) {
    var o = {}, lam = (sched || []).filter(function (r) { return r.kind === 'lamay' || r.kind === 'last'; }), it = (sched || []).filter(function (r) { return r.kind === 'interment'; })[0], pr = (sched || []).filter(function (r) { return r.kind === 'prayer'; })[0];
    if (lam.length) { o.first = lam[0].date; o.nightly = lam[0].time || ''; }
    o.inter = interred || (it && it.date) || '';
    if (it) { o.interTime = it.time || ''; o.interPlace = it.place || ''; }
    if (pr) o.massPlace = (pr.title || '').replace(/^Service\/Mass (bago ang libing|before the burial):\s*/i, '') || (D.fmtTime(pr.time) + (pr.place ? ', ' + pr.place : ''));
    return o;
  };

  /* ---------- saving a page as a Word file (also the blank template) ---------- */
  function x(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); }
  function run(t, o) {
    o = o || {};
    var pr = (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.c ? '<w:color w:val="' + o.c + '"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '');
    return String(t).split('\n').map(function (l, i) { return (i ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(l) + '</w:t></w:r>'; }).join('');
  }
  function para(runs, o) { o = o || {}; return '<w:p><w:pPr>' + (o.after != null ? '<w:spacing w:after="' + o.after + '"/>' : '') + (o.center ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' + runs + '</w:p>'; }
  function cell(w, inner, shade) { return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + shade + '"/>' : '') + '</w:tcPr>' + inner + '</w:tc>'; }
  function table(widths, rows) {
    var b = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="BFB8A8"/>'; }).join('') + '</w:tblBorders>';
    return '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce(function (a, c) { return a + c; }, 0) + '" w:type="dxa"/>' + b + '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + rows.join('') + '</w:tbl>';
  }
  var HINTS = {
    name: 'hal. Juan Dela Cruz', nick: 'hal. Tatay Juan', born: 'hal. Enero 5, 1950', died: 'hal. Disyembre 15, 2026', addr: 'bahay, kapilya o funeral home',
    addrNote: 'hal. katabi ng barangay hall', first: 'hal. Disyembre 16, 2026', nightly: 'hal. 7:00 PM', inter: 'hal. Disyembre 20, 2026', interTime: 'hal. 9:00 AM',
    interPlace: 'sementeryo o crematorium', massPlace: 'hal. 8:00 AM, St. John Parish', cName: 'hal. Maria Dela Cruz', cRel: 'hal. anak', cPhone: '09XX XXX XXXX',
    cFb: 'hal. facebook.com/maria.delacruz', qrWallet: 'GCash o Maya', qrAcct: 'pangalan sa GCash o Maya', crName: 'kayo na gumagawa ng page', crRel: 'hal. anak, pastor', obit: 'ilang talata tungkol sa pumanaw'
  };
  var HINTS_EN = {
    name: 'e.g. Juan Dela Cruz', nick: 'e.g. Tatay Juan', born: 'e.g. January 5, 1950', died: 'e.g. December 15, 2026', addr: 'home, chapel or funeral home',
    addrNote: 'e.g. beside the barangay hall', first: 'e.g. December 16, 2026', nightly: 'e.g. 7:00 PM', inter: 'e.g. December 20, 2026', interTime: 'e.g. 9:00 AM',
    interPlace: 'cemetery or crematorium', massPlace: 'e.g. 8:00 AM, St. John Parish', cName: 'e.g. Maria Dela Cruz', cRel: 'e.g. daughter', cPhone: '09XX XXX XXXX',
    cFb: 'e.g. facebook.com/maria.delacruz', qrWallet: 'GCash or Maya', qrAcct: 'name on GCash or Maya', crName: 'you, the one making the page', crRel: 'e.g. son, pastor', obit: 'a few paragraphs about the one who passed away'
  };
  /* the labels in the Word file (a little longer than in the review list); Akay reads both languages back */
  var FILE_EN = { born: 'Date of birth', died: 'Date of passing', nightly: 'Time of the nightly prayer service', inter: 'Date of burial', cFb: "Contact person's Facebook" };
  function fileLabel(k) {
    if (D.lang === 'en') return FILE_EN[k] || NAMES_EN[k];
    return NAMES[k] === 'Kapanganakan' ? 'Petsa ng kapanganakan' : NAMES[k] === 'Pagpanaw' ? 'Petsa ng pagpanaw' : NAMES[k] === 'Prayer service gabi-gabi' ? 'Oras ng prayer service gabi-gabi' : NAMES[k] === 'Facebook ng contact' ? 'Facebook ng contact person' : NAMES[k];
  }
  /* data: wizard/admin keys (as in NAMES) + sched + url */
  W.build = function (data, blank) {
    var rows = ORDER.map(function (k) {
      var v = data[k] || '', label = fileLabel(k);
      var lab = para(run(label, { b: true }) + (blank ? '<w:r><w:br/></w:r>' + run(T(HINTS[k], HINTS_EN[k]), { i: true, c: '7A7264', sz: 18 }) : ''), { after: 0 });
      var val = String(blank ? '' : show(k, v)).split(/\n/).map(function (l) { return para(run(l), { after: 0 }); }).join('') || para('', { after: 0 });
      return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cell(3300, lab, 'F4EEDF') + cell(6000, val) + '</w:tr>';
    });
    var body = para(run(T('Akay · Burol & Abuloy page', 'Akay · Wake & abuloy page'), { c: '7A7264', sz: 20 }), { after: 40 }) +
      para(run(blank ? T('Detalye para sa page ng lamay', 'Details for the wake page') : T('Detalye ng page ng lamay', 'Details of the wake page') + (data.name ? ': ' + data.name : ''), { b: true, sz: 34 }), { after: 120 }) +
      para(run(blank ? T('I-type ang detalye sa kanang hanay, tabi ng bawat label. Puwedeng iwanang blangko ang hindi pa alam. Pagkatapos, i-upload ang file na ito sa damayan.dunong.org/gumawa/ sa "Pumili ng Word file".', 'Type the details in the right column, next to each label. You can leave blank what you don\'t know yet. Then upload this file at damayan.dunong.org/gumawa/ with "Choose a Word file".') :
        T('Kopya ito ng page', 'This is a copy of the page') + (data.url ? ' (' + data.url + ')' : '') + T('. Puwedeng i-upload ulit sa damayan.dunong.org/gumawa/ para gumawa ng bagong page mula rito, o sa admin para punan ulit ang detalye. Wala rito ang PIN, ang admin link at ang abuloy log.', '. You can upload it again at damayan.dunong.org/gumawa/ to make a new page from it, or in the admin page to fill in the details again. The PIN, the admin link and the abuloy log are not in this file.'), { sz: 20 }), { after: 160 }) +
      table([3300, 6000], rows);
    var sched = data.sched || [];
    if (sched.length || blank) {
      var sr = [T('Petsa|Oras|Ano|Saan', 'Date|Time|Event|Place').split('|')].concat(blank ? [['', '', '', ''], ['', '', '', ''], ['', '', '', '']] : sched.map(function (r) { return [D.fmtDate(r.date), D.fmtTime(r.time), (r.title && showTitle(r.title)) || (D.kinds && D.kinds[r.kind]) || '', r.place || '']; }));
      body += para('', { after: 0 }) + para(run('Schedule', { b: true, sz: 26 }), { after: 80 }) +
        (blank ? para(run(T('Optional. Kung wala, gagawin ng Akay ang schedule mula sa unang gabi ng lamay at sa petsa ng libing.', 'Optional. If it is empty, Akay makes the schedule from the first night of the wake and the burial date.'), { i: true, c: '7A7264', sz: 18 }), { after: 80 }) : '') +
        table([2500, 1500, 2700, 2600], sr.map(function (r, i) { return '<w:tr>' + r.map(function (c, j) { return cell([2500, 1500, 2700, 2600][j], para(run(c, i ? {} : { b: true }), { after: 0 }), i ? '' : 'F4EEDF'); }).join('') + '</w:tr>'; }));
    }
    body += para('', { after: 0 }) + para(run('Made by Dunong · damayan.dunong.org', { c: '7A7264', sz: 18 }));
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="' + T('fil-PH', 'en-US') + '"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>';
    return loadZip().then(function (JSZip) {
      var z = new JSZip();
      z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
      z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
      z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
      z.file('word/document.xml', doc);
      z.file('word/styles.xml', styles);
      return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
    });
  };
  W.download = function (data, filename, blank) {
    return W.build(data, blank).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b);
      a.download = (filename || 'Akay.docx').replace(/[\\\/:*?"<>|]+/g, ' ');
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    });
  };
  W.fileName = function (name) { return 'Akay - ' + (name || 'page') + '.docx'; };
})();
