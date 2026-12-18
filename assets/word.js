/* Akay: read a Word file (.docx) or plain text to fill in a page, and save a page as a Word file.
   Everything happens in the browser. The file is never sent anywhere; only what the family keeps
   in the form is saved, the usual way. Made by Dunong (https://dunong.org). */
(function () {
  var D = window.Dm, W = D.word = {};

  /* ---------- JSZip (vendored, MIT), loaded only when a Word file is used ---------- */
  var zipP = null;
  function loadZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (zipP) return zipP;
    zipP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/assets/jszip.min.js';
      s.onload = function () { res(window.JSZip); };
      s.onerror = function () { zipP = null; rej(new Error('Hindi ma-load ang pambasa ng Word file. Tingnan ang internet at subukan ulit.')); };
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
  function readAsText(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('Hindi mabasa ang file.')); }; r.readAsText(file); }); }
  function readAsBuf(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('Hindi mabasa ang file.')); }; r.readAsArrayBuffer(file); }); }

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
    if (/\.doc$/.test(name) || /\.(dot|rtf|odt|pages)$/.test(name)) return Promise.reject(new Error('Hindi pa mabasa ang ganitong file. Sa Word: File › Save As › Word Document (.docx). Sa Google Docs: File › Download › Microsoft Word (.docx). Saka i-upload ulit.'));
    if (/\.pdf$/.test(name)) return Promise.reject(new Error('PDF ito. Word file (.docx) ang nababasa ng Akay. Kung nasa Word pa ang orihinal, iyon ang i-upload.'));
    if (/\.txt$/.test(name) || /^text\//.test(file.type)) return readAsText(file).then(function (t) { return { blocks: t.replace(/\r/g, '').split('\n').map(function (l) { return { t: 'p', text: l }; }), photo: null }; });
    if (file.size > 25 * 1024 * 1024) return Promise.reject(new Error('Masyadong malaki ang file (lampas 25 MB). Subukang tanggalin ang malalaking larawan sa Word bago i-upload.'));
    return Promise.all([loadZip(), readAsBuf(file)]).then(function (a) { return a[0].loadAsync(a[1]); }).catch(function (e) {
      throw /pambasa/.test(e.message) ? e : new Error('Hindi ito mabasa bilang Word file (.docx). Buksan sa Word o Google Docs at i-save bilang .docx, saka subukan ulit.');
    }).then(function (zip) {
      var main = zip.file('word/document.xml');
      if (!main) throw new Error('Walang laman na mabasa sa file na ito. Word file (.docx) ba ito?');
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
    ['nick', ['palayaw', 'nickname', 'kilala bilang', 'tawag']],
    ['born', ['petsa ng kapanganakan', 'kapanganakan', 'ipinanganak', 'isinilang', 'kaarawan', 'date of birth', 'birthday', 'birth', 'born']],
    ['died', ['petsa ng pagpanaw', 'pagpanaw', 'pumanaw', 'namatay', 'yumao', 'sumakabilang buhay', 'sumakabilang-buhay', 'date of death', 'death', 'died', 'passed away']],
    ['addrNote', ['landmark o paalala', 'landmark', 'paalala', 'direksyon', 'directions']],
    ['first', ['unang gabi ng lamay', 'unang gabi', 'simula ng lamay', 'first night', 'wake starts']],
    ['nightly', ['oras ng prayer service gabi-gabi', 'oras ng prayer service', 'prayer service gabi-gabi', 'prayer service', 'oras ng dasal', 'dasal', 'nightly service', 'nightly prayer', 'prayer']],
    ['interTime', ['oras ng libing', 'interment time', 'burial time', 'time of interment']],
    ['interPlace', ['saan ang libing', 'lugar ng libing', 'huling hantungan', 'sementeryo', 'cemetery', 'place of interment', 'crematorium', 'memorial park']],
    ['massPlace', ['service/mass bago ang libing', 'service o mass bago ang libing', 'service/mass', 'misa bago ang libing', 'misa', 'funeral mass', 'funeral service', 'necrological service', 'mass', 'service']],
    ['inter', ['petsa ng libing', 'libing', 'interment', 'burial', 'cremation', 'date of interment']],
    ['addr', ['address ng lamay', 'lugar ng lamay', 'lamay', 'burol', 'nakaburol sa', 'nakahimlay sa', 'wake address', 'wake', 'viewing', 'venue', 'address']],
    ['cName', ['contact person', 'makipag-ugnayan kay', 'kontakin si', 'contact']],
    ['cPhone', ['contact number', 'numero ng contact', 'cellphone number', 'cellphone', 'mobile number', 'mobile', 'telepono', 'phone', 'numero', 'cp no', 'cp']],
    ['cFb', ['facebook o messenger link', 'facebook ng contact person', 'facebook', 'messenger', 'fb']],
    ['crName', ['gumawa ng page', 'gumawa']],
    ['crRel', ['relasyon ng gumawa']],
    ['cRel', ['relasyon sa pumanaw', 'relasyon', 'relationship']],
    ['qrWallet', ['wallet', 'e-wallet']],
    ['qrAcct', ['pangalan ng account', 'account name']],
    ['obit', ['mensahe o obituary', 'maikling mensahe o obituary', 'mensahe', 'obituary', 'obitwaryo', 'talambuhay', 'tribute', 'message']]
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
  var HEAD_STOP = /^(hal\.|detalye|made by|in loving memory|in memory|in memoriam|sa mapagmahal na alaala|sa alaala|pag-alala|obituary|obitwaryo|programa|program|lamay|burol|salamat|maraming salamat|paalam|pagpupugay|celebration of life|pagdiriwang ng buhay|funeral|necrological|schedule|iskedyul|akay)/i;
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
      if (/(pumanaw|namatay|yumao|sumakabilang|binawian|passed away|died|called home|went home to the lord|pagpanaw|kinuha na ng panginoon)/i.test(t)) put('died', ds[ds.length > 1 && /(ipinanganak|born)/i.test(t) ? 1 : 0].iso, true);
    });
    var died = F.died ? F.died.v : '';
    var ry = died ? +died.slice(0, 4) : new Date().getFullYear();
    var ph2 = /(\+?63|0)\s?9\d{2}[\s-]?\d{3}[\s-]?\d{4}/.exec(all); if (ph2) put('cPhone', ph2[0], true);
    var fb = /(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|m\.me)\/[^\s,;)<>"]+/i.exec(all); if (fb) put('cFb', fb[0].replace(/[.,]$/, ''), true);
    free.forEach(function (t, i) {
      var s = t;
      if (/(nakaburol|nakahimlay|nakalagak|ang lamay|ang burol|lamay ay|burol ay|wake will be held|wake is at|lying in state|viewing)/i.test(s)) {
        var a = /(?:\bsa\b|\bat\b|:)\s+(.{6,200})$/i.exec(s.replace(/^.*?(nakaburol|nakahimlay|nakalagak|lamay|burol|wake|lying in state|viewing)/i, ''));
        if (a) { var addr = cutOut(a[1], findDates(a[1], ry, false), findTimes(a[1])); if (addr.length >= 6) put('addr', addr, true); }
        var fd = findDates(s, ry, false); if (fd.length) put('first', fixYear(fd[0], died), true);
      }
      if (/(gabi-gabi|tuwing gabi|nightly|every night|evening prayer|novena|nobena)/i.test(s)) { var nt = findTimes(s); if (nt.length) put('nightly', nt[0].t, true); }
      if (/(ililibing|libing|interment|burial|huling hantungan|cremation|cremate)/i.test(s)) {
        var di2 = findDates(s, ry, false), ti2 = findTimes(s);
        if (di2.length) put('inter', fixYear(di2[di2.length - 1], died), true);
        if (ti2.length) put('interTime', ti2[ti2.length - 1].t, true);
        var pl = /((?:[A-Z0-9][\w.'’-]*\s+){0,5}(?:Memorial Park|Memorial Gardens?|Cemetery|Public Cemetery|Catholic Cemetery|Crematorium|Columbarium|Sementeryo|Himlayan|Gardens|Park)(?:[\s,]+[A-Z][\w.'’-]*){0,4})/.exec(s);
        if (pl) put('interPlace', pl[1].trim().replace(/[,.]$/, ''), true);
      }
      if (/(\bmisa\b|\bmass\b|funeral service|necrological|worship service bago|thanksgiving service)/i.test(s) && !/(gabi-gabi|nightly)/i.test(s)) {
        var mt = findTimes(s), mp = /(?:\bsa\b|\bat\b)\s+((?:[A-Z][\w.'’-]*\s*){1,8}(?:Parish|Church|Chapel|Cathedral|Simbahan|Kapilya|Shrine|Templo|Iglesia)?[^.;]*)/.exec(s);
        var bits = []; if (mt.length) bits.push(D.fmtTime(mt[0].t)); if (mp) bits.push(cutOut(mp[1], findDates(mp[1], ry, false), findTimes(mp[1])));
        if (bits.length) put('massPlace', bits.join(', ').slice(0, 200), true);
      }
      var ct = /(?:makipag-ugnayan kay|makipag-ugnayan kina|makipag-ugnayan lamang kay|tumawag o mag-text kay|tumawag kay|mag-text kay|kontakin si|please contact|contact person|for inquiries,? contact|contact)\s*:?\s+((?:Gng\.|G\.|Bb\.|Mrs?\.|Ms\.|Ptr\.|Pastor|Bro\.|Sis\.)?\s*[A-ZÑ][\wñÑ.'’-]*(?:\s+(?:dela|de|del|delos|de los|y|[A-ZÑ][\wñÑ.'’-]*)){1,5})(?:\s*\(([^)]{2,40})\))?/.exec(s);
      if (ct) { put('cName', ct[1].trim(), true); if (ct[2] && !/\d/.test(ct[2])) put('cRel', ct[2].trim(), true); }
      var mem = /(?:in loving memory of|in memory of|sa mapagmahal na alaala ni|sa alaala ni|pagpanaw ni|pumanaw na si|namayapa na si)\s+([A-ZÑ][^,.;\n]{3,80})/i.exec(s);
      if (mem) put('name', mem[1].trim(), true);
      else if (/^(in loving memory( of)?|in memory of|sa mapagmahal na alaala( ni)?|sa alaala( ni)?)$/i.test(s.trim()) && free[i + 1] && looksName(free[i + 1])) put('name', free[i + 1], true);
    });
    if (!F.name) { for (var j = 0; j < Math.min(free.length, 8); j++) if (looksName(free[j])) { put('name', free[j], true); break; } }
    if (F.name) F.name.v = titleName(F.name.v);
    if (!F.obit) {
      var paras = paras0.filter(function (t) { return t.length >= 90 && !/(\bakay\b|damayan\.dunong|i-type ang detalye|kopya ito ng page|nakaburol|nakahimlay|ililibing|ihahatid|interment|wake will|makipag-ugnayan|contact|gcash|maya|abuloy)/i.test(t); });
      if (paras.length) put('obit', tidyObit(paras), true);
    }

    /* 3) a schedule table (Akay's own Word file has one) */
    if (schedTable) {
      var h = schedTable.head, ci = function (re) { for (var q = 0; q < h.length; q++) if (re.test(h[q])) return q; return -1; };
      var cD = ci(/^(petsa|araw|date)$/), cT = ci(/^(oras|time)$/), cW = ci(/^(ano|okasyon|event|gawain|program)$/), cP = ci(/^(saan|lugar|place|venue)$/);
      schedTable.rows.forEach(function (r) {
        var dt = cD >= 0 ? firstDate(r[cD] || '', ry) : null; if (!dt) return;
        var tm = cT >= 0 ? findTimes(r[cT] || '') : [], title = cW >= 0 ? (r[cW] || '').trim() : '';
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
  function kindOf(t) { t = norm(t); if (/libing|interment|burial|cremation/.test(t) && !/bago/.test(t)) return 'interment'; if (/huling gabi|last night/.test(t)) return 'last'; if (/mass|misa|service|necrological/.test(t)) return 'prayer'; if (/lamay|burol|wake|gabi/.test(t)) return 'lamay'; return 'other'; }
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
  var ORDER = Object.keys(NAMES);
  function show(k, v) {
    if (/^(born|died|first|inter)$/.test(k)) return D.fmtDate(v);
    if (/^(nightly|interTime)$/.test(k)) return D.fmtTime(v);
    if (k === 'qrWallet') return D.walletLabel ? D.walletLabel(v) : v;
    return v;
  }
  /* opt: {keys:[...], get(key) -> current value, apply(values, {photo, sched}), photo: bool, sched: bool} */
  W.mount = function (box, opt) {
    box.innerHTML = '<div class="wordin"><span class="i" aria-hidden="true">📄</span><div><b>' + (opt.title || 'May naka-type na ba sa Word?') + '</b>' +
      '<p>' + (opt.lead || 'I-upload ang Word file (.docx) ng obituary, programa, o page na ginawa ninyo dati, para hindi na i-type ulit.') + ' Dito lang sa phone o computer ninyo ito binabasa: <b style="display:inline">hindi ipinapadala ang file kahit saan</b>, at kayo ang pipili kung alin ang ilalagay.</p>' +
      '<div class="actions"><label class="btn sm soft">Pumili ng Word file<input type="file" data-w="file" hidden accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"></label>' +
      (opt.template === false ? '' : '<button type="button" class="btn sm line" data-w="tpl">⬇️ Word template na pupunan</button>') + '</div>' +
      '<p class="hint" data-w="st"></p><div data-w="rev" hidden></div></div></div>';
    var q = function (n) { return box.querySelector('[data-w="' + n + '"]'); }, found = null, photoUrl = '';
    if (q('tpl')) q('tpl').onclick = function () { W.download({}, 'Akay - Word template.docx', true).catch(function (e) { q('st').textContent = e.message; }); };
    q('file').onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      q('st').textContent = 'Binabasa ang ' + f.name + '…'; q('rev').hidden = true;
      W.readFile(f).then(function (r) {
        var x = W.extract(r.blocks); found = { fields: x.fields, sched: x.sched, photo: opt.photo ? r.photo : null };
        if (opt.sched && !found.sched.length) { var fv = {}; Object.keys(x.fields).forEach(function (k) { fv[k] = x.fields[k].v; }); found.sched = W.makeSched(fv); }
        render(f.name);
      }).catch(function (e) { q('st').innerHTML = '<b style="color:var(--red)">' + D.esc(e.message) + '</b>'; });
    };
    function render(fname) {
      var F = found.fields, keys = ORDER.filter(function (k) { return opt.keys.indexOf(k) >= 0 && F[k]; });
      var n = keys.length + (found.photo ? 1 : 0) + (opt.sched && found.sched.length ? 1 : 0);
      if (!n) { q('st').innerHTML = '<b>Wala kaming nakitang detalye na mailalagay mula sa ' + D.esc(fname) + '.</b> Subukan ang Word template sa itaas: i-type ang detalye sa tabi ng bawat label, saka i-upload.'; return; }
      var guesses = keys.some(function (k) { return F[k].guess; });
      q('st').textContent = '';
      var s = '<p style="margin:10px 0 4px"><b>Nakita sa ' + D.esc(fname) + ':</b> ' + n + ' detalye. Tingnan isa-isa at i-uncheck ang mali.' + (guesses ? ' Ang may tatak na <span class="wg">hula</span> ay hinulaan lang mula sa mga pangungusap.' : '') + '</p><ul class="wlist">';
      if (found.photo) { photoUrl = URL.createObjectURL(found.photo); s += '<li><label><input type="checkbox" data-k="_photo"' + (opt.hasPhoto && opt.hasPhoto() ? '' : ' checked') + '><span class="wk">Larawan:</span> <span class="wv wph"><img src="' + photoUrl + '" alt=""><span>Pinakamalaking larawan sa file' + (opt.hasPhoto && opt.hasPhoto() ? ' (may larawan na kayo; i-check kung papalitan)' : '') + '</span></span></label></li>'; }
      keys.forEach(function (k) {
        var v = F[k].v, cur = (opt.get(k) || '').trim(), same = cur === v;
        var replace = cur && !same && !(opt.soft && opt.soft(k, cur));
        s += '<li><label><input type="checkbox" data-k="' + k + '"' + (same || (replace && F[k].guess) ? '' : ' checked') + '><span class="wk">' + NAMES[k] + (F[k].guess ? ' <span class="wg">hula</span>' : '') + ':</span> <span class="wv' + (k === 'obit' ? ' long' : '') + '">' + D.esc(show(k, v)) + (same ? ' <em>(pareho na)</em>' : replace ? ' <em>(papalitan: ' + D.esc(show(k, cur)).slice(0, 60) + ')</em>' : '') + '</span></label></li>';
      });
      if (opt.sched && found.sched.length) s += '<li><label><input type="checkbox" data-k="_sched" checked><span class="wk">Schedule:</span> <span class="wv">' + found.sched.length + ' araw: ' + found.sched.map(function (r) { return D.esc(D.fmtDate(r.date) + (r.title ? ' · ' + r.title : '')); }).join('; ') + '<em> (papalitan ang schedule sa ibaba)</em></span></label></li>';
      s += '</ul><div class="actions"><button type="button" class="btn sm" data-w="go">Ilagay sa form</button><button type="button" class="btn sm line" data-w="no">Huwag na</button></div>';
      q('rev').innerHTML = s; q('rev').hidden = false;
      q('no').onclick = function () { q('rev').hidden = true; q('st').textContent = 'Walang inilagay.'; };
      q('go').onclick = function () {
        var vals = {}, extra = {};
        box.querySelectorAll('[data-k]').forEach(function (c) {
          if (!c.checked) return;
          var k = c.dataset.k;
          if (k === '_photo') extra.photo = found.photo; else if (k === '_sched') extra.sched = found.sched; else vals[k] = F[k].v;
        });
        var cnt = Object.keys(vals).length + (extra.photo ? 1 : 0) + (extra.sched ? 1 : 0);
        q('rev').hidden = true;
        if (!cnt) { q('st').textContent = 'Walang inilagay.'; return; }
        Promise.resolve(opt.apply(vals, extra)).then(function () {
          q('st').innerHTML = '✓ Nailagay ang ' + cnt + ' detalye. <b style="display:inline">Pakibasa ulit ang bawat bahagi bago ' + (opt.saveWord || 'gawin ang page') + '.</b>';
        }).catch(function (e) { q('st').textContent = e.message; });
      };
    }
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
    if (pr) o.massPlace = (pr.title || '').replace(/^Service\/Mass bago ang libing:\s*/i, '') || (D.fmtTime(pr.time) + (pr.place ? ', ' + pr.place : ''));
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
  /* data: wizard/admin keys (as in NAMES) + sched + url */
  W.build = function (data, blank) {
    var rows = ORDER.map(function (k) {
      var v = data[k] || '', label = NAMES[k] === 'Kapanganakan' ? 'Petsa ng kapanganakan' : NAMES[k] === 'Pagpanaw' ? 'Petsa ng pagpanaw' : NAMES[k] === 'Prayer service gabi-gabi' ? 'Oras ng prayer service gabi-gabi' : NAMES[k] === 'Facebook ng contact' ? 'Facebook ng contact person' : NAMES[k];
      var lab = para(run(label, { b: true }) + (blank ? '<w:r><w:br/></w:r>' + run(HINTS[k], { i: true, c: '7A7264', sz: 18 }) : ''), { after: 0 });
      var val = String(blank ? '' : show(k, v)).split(/\n/).map(function (l) { return para(run(l), { after: 0 }); }).join('') || para('', { after: 0 });
      return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cell(3300, lab, 'F4EEDF') + cell(6000, val) + '</w:tr>';
    });
    var body = para(run('Akay · Burol & Abuloy page', { c: '7A7264', sz: 20 }), { after: 40 }) +
      para(run(blank ? 'Detalye para sa page ng lamay' : 'Detalye ng page ng lamay' + (data.name ? ': ' + data.name : ''), { b: true, sz: 34 }), { after: 120 }) +
      para(run(blank ? 'I-type ang detalye sa kanang hanay, tabi ng bawat label. Puwedeng iwanang blangko ang hindi pa alam. Pagkatapos, i-upload ang file na ito sa damayan.dunong.org/gumawa/ sa "Pumili ng Word file".' :
        'Kopya ito ng page' + (data.url ? ' (' + data.url + ')' : '') + '. Puwedeng i-upload ulit sa damayan.dunong.org/gumawa/ para gumawa ng bagong page mula rito, o sa admin para punan ulit ang detalye. Wala rito ang PIN, ang admin link at ang abuloy log.', { sz: 20 }), { after: 160 }) +
      table([3300, 6000], rows);
    var sched = data.sched || [];
    if (sched.length || blank) {
      var sr = [['Petsa', 'Oras', 'Ano', 'Saan']].concat(blank ? [['', '', '', ''], ['', '', '', ''], ['', '', '', '']] : sched.map(function (r) { return [D.fmtDate(r.date), D.fmtTime(r.time), r.title || (D.kinds && D.kinds[r.kind]) || '', r.place || '']; }));
      body += para('', { after: 0 }) + para(run('Schedule', { b: true, sz: 26 }), { after: 80 }) +
        (blank ? para(run('Optional. Kung wala, gagawin ng Akay ang schedule mula sa unang gabi ng lamay at sa petsa ng libing.', { i: true, c: '7A7264', sz: 18 }), { after: 80 }) : '') +
        table([2500, 1500, 2700, 2600], sr.map(function (r, i) { return '<w:tr>' + r.map(function (c, j) { return cell([2500, 1500, 2700, 2600][j], para(run(c, i ? {} : { b: true }), { after: 0 }), i ? '' : 'F4EEDF'); }).join('') + '</w:tr>'; }));
    }
    body += para('', { after: 0 }) + para(run('Made by Dunong · damayan.dunong.org', { c: '7A7264', sz: 18 }));
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fil-PH"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>';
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
