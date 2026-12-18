/* Akay — photo editor for the wake page photo and the memorial card.
   Choose which part shows (drag, pinch, zoom), turn, mirror, center the face, remove the background (plain color
   or blurred), fix old faded photos, quiet color looks, brightness, and solemn frames. The photo stays in view
   while the tools sit in tabs below it, and "hold to compare" shows the original. Everything runs on the device;
   only the finished photo is sent, the same way a picked photo was sent before.
   Akay's own code (not shared with Pagbati). Made by Dunong (https://dunong.org). */
(function () {
  var D = window.Dm;
  if (!D) return;
  /* words in the family's chosen language (Tagalog if the language helper is missing) */
  var T = function (tl, en) { return D.t ? D.t(tl, en) : tl; };
  function A(en) { return ' data-en="' + D.esc(en) + '"'; }

  var ASPECTS = { sq: { n: 'Parisukat', en: 'Square', r: 1 }, tall: { n: 'Patayo', en: 'Portrait', r: 0.8 }, wide: { n: 'Pahiga', en: 'Landscape', r: 1.5 }, full: { n: 'Buong larawan', en: 'Whole photo', r: 0 } };
  var FILTERS = [['none', 'Orihinal', 'Original'], ['bw', 'Black & white', 'Black & white'], ['sepia', 'Sepia', 'Sepia'], ['soft', 'Malambot', 'Soft'], ['warm', 'Mainit', 'Warm']];
  var FRAMES = [['none', 'Wala', 'None'], ['gold', 'Gintong linya', 'Gold line'], ['white', 'Puting gilid', 'White border'], ['ribbon', 'Itim na laso', 'Black ribbon'], ['fade', 'Malambot na gilid', 'Soft edge'], ['black', 'Itim at ginto', 'Black and gold'], ['floral', 'Dahon sa sulok', 'Leaves in the corners']];
  var BGS = [['white', 'Puti', '#ffffff', '#f4f4f2', 'White'], ['cream', 'Krema', '#f8f2e3', '#e3d4b0', 'Cream'], ['gray', 'Abo', '#ececec', '#a7a7a7', 'Gray'], ['sky', 'Langit', '#eaf1f8', '#9cb7d4', 'Sky'], ['dark', 'Madilim', '#3b362d', '#151310', 'Dark'], ['blur', 'Malabo', '', '', 'Blurred']];
  /* the lead text the pages pass in Tagalog, with its English (a page may also pass a function that returns the words) */
  var KNOWN = {
    '🖼️ Ayusin ang larawan': '🖼️ Arrange the photo',
    'I-drag ang larawan para piliin ang lalabas. I-pinch o gamitin ang Zoom para lumapit.': 'Drag the photo to choose what shows. Pinch or use Zoom to get closer.',
    'Ito ang naka-save na larawan. Kung may frame o kulay na ito, mas mabuting pumili ulit ng orihinal na larawan sa “Palitan ang larawan”.': 'This is the saved photo. If it already has a frame or color, it is better to pick the original photo again with “Change photo”.'
  };
  function words(v, tl, en) {
    if (typeof v === 'function') return v();
    if (v) return KNOWN[v] ? T(v, KNOWN[v]) : v;
    return T(tl, en);
  }

  /* ---- color looks as one linear color matrix (works the same on every browser) ---- */
  var LR = 0.2126, LG = 0.7152, LB = 0.0722;
  function I() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; }
  function then(A, B) { /* apply A, then B */
    var o = [];
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) o[i * 4 + j] = B[i * 4] * A[j] + B[i * 4 + 1] * A[4 + j] + B[i * 4 + 2] * A[8 + j];
      o[i * 4 + 3] = B[i * 4] * A[3] + B[i * 4 + 1] * A[7] + B[i * 4 + 2] * A[11] + B[i * 4 + 3];
    }
    return o;
  }
  function mix(M, a) { var id = I(); return M.map(function (v, i) { return id[i] + (v - id[i]) * a; }); }
  function sat(s) { return [LR + (1 - LR) * s, LG - LG * s, LB - LB * s, 0, LR - LR * s, LG + (1 - LG) * s, LB - LB * s, 0, LR - LR * s, LG - LG * s, LB + (1 - LB) * s, 0]; }
  function sepia(a) { return mix([0.393, 0.769, 0.189, 0, 0.349, 0.686, 0.168, 0, 0.272, 0.534, 0.131, 0], a); }
  function con(c) { var o = 128 * (1 - c); return [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o]; }
  function bri(b) { return [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0]; }
  /* "Linawin": stretch each color so the darkest part is near black and the brightest near white.
     Fixes faded and yellowed prints; the gain is capped so a good photo barely changes. */
  function levels(c) {
    var k = Math.min(1, 300 / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * k)), h = Math.max(1, Math.round(c.height * k));
    var t = document.createElement('canvas'); t.width = w; t.height = h; var tx = t.getContext('2d'); tx.drawImage(c, 0, 0, w, h);
    var d = tx.getImageData(0, 0, w, h).data, hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)], n = w * h;
    for (var i = 0; i < d.length; i += 4) { hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; }
    var M = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ends = hist.map(function (H) {
      var lo = 0, hi = 255, acc = 0;
      while (lo < 254 && (acc += H[lo]) < n * 0.006) lo++;
      acc = 0; while (hi > lo + 1 && (acc += H[hi]) < n * 0.006) hi--;
      return [lo, hi];
    });
    var LO = Math.min(ends[0][0], ends[1][0], ends[2][0]), HI = Math.max(ends[0][1], ends[1][1], ends[2][1]);
    ends.forEach(function (e, ch) {
      /* halfway between each color's own range and the shared one: lifts fading and most of a yellow cast, without wild colors */
      var lo = (e[0] + LO) / 2, hi = (e[1] + HI) / 2, g = Math.min(1.8, 255 / Math.max(60, hi - lo));
      M[ch * 4 + ch] = g; M[ch * 4 + 3] = -g * lo + (255 - g * (hi - lo)) / 2;
    });
    return M;
  }
  function look(k, b, auto) {
    var L = { none: [], bw: [sat(0), con(1.08)], sepia: [sepia(0.55), con(0.95), bri(1.03)], soft: [con(0.88), bri(1.06), sat(0.85)], warm: [sepia(0.22), sat(1.15), bri(1.03)] }[k] || [];
    if (auto) L = [auto, con(1.04)].concat(L);
    if (b && Math.abs(b - 1) > 0.001) L = L.concat([bri(b)]);
    return L.reduce(then, I());
  }
  function isI(M) { var id = I(); return M.every(function (v, i) { return Math.abs(v - id[i]) < 1e-4; }); }
  function applyLook(x, w, h, M) {
    if (isI(M)) return;
    var im = x.getImageData(0, 0, w, h), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      d[i] = M[0] * r + M[1] * g + M[2] * b + M[3];
      d[i + 1] = M[4] * r + M[5] * g + M[6] * b + M[7];
      d[i + 2] = M[8] * r + M[9] * g + M[10] * b + M[11];
    }
    x.putImageData(im, 0, 0);
  }

  /* ---- frames drawn on the finished photo ---- */
  function frame(x, k, W, H) {
    var u = Math.min(W, H);
    if (k === 'gold') {
      var m = u * 0.04; x.strokeStyle = '#c9a961'; x.lineWidth = Math.max(2, u * 0.009); x.strokeRect(m, m, W - 2 * m, H - 2 * m);
      var m2 = m + u * 0.022; x.lineWidth = Math.max(1, u * 0.0035); x.strokeRect(m2, m2, W - 2 * m2, H - 2 * m2);
    } else if (k === 'white') {
      var b = u * 0.055; x.fillStyle = '#fdfcf8'; x.beginPath(); x.rect(0, 0, W, H); x.rect(b, b, W - 2 * b, H - 2 * b); x.fill('evenodd');
      x.strokeStyle = 'rgba(120,100,60,.35)'; x.lineWidth = Math.max(1, u * 0.003); x.strokeRect(b, b, W - 2 * b, H - 2 * b);
    } else if (k === 'ribbon') {
      var a = u * 0.2, t = u * 0.085;
      x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = u * 0.02;
      x.fillStyle = '#121212'; x.beginPath(); x.moveTo(W - a - t, 0); x.lineTo(W - a, 0); x.lineTo(W, a); x.lineTo(W, a + t); x.closePath(); x.fill(); x.restore();
      x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = Math.max(1, u * 0.004); x.beginPath(); x.moveTo(W - a - t / 2, 0); x.lineTo(W, a + t / 2); x.stroke();
    } else if (k === 'black') {
      var bb = u * 0.06; x.fillStyle = '#141210'; x.beginPath(); x.rect(0, 0, W, H); x.rect(bb, bb, W - 2 * bb, H - 2 * bb); x.fill('evenodd');
      var gi = bb * 0.42; x.strokeStyle = '#c9a961'; x.lineWidth = Math.max(1.5, u * 0.005); x.strokeRect(gi, gi, W - 2 * gi, H - 2 * gi);
      x.strokeStyle = 'rgba(201,169,97,.5)'; x.lineWidth = Math.max(1, u * 0.002); x.strokeRect(bb, bb, W - 2 * bb, H - 2 * bb);
    } else if (k === 'floral') {
      var L = u * 0.26;
      [[0, 0, Math.PI / 4], [W, 0, Math.PI * 3 / 4], [0, H, -Math.PI / 4], [W, H, -Math.PI * 3 / 4]].forEach(function (q) {
        x.save(); x.translate(q[0], q[1]); x.rotate(q[2]);
        var gr = x.createRadialGradient(0, 0, 0, 0, 0, L * .9); gr.addColorStop(0, 'rgba(253,251,246,.85)'); gr.addColorStop(1, 'rgba(253,251,246,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(0, 0, L * .9, -Math.PI / 2, Math.PI / 2); x.fill();
        x.strokeStyle = '#8a6d2c'; x.fillStyle = '#9c8040'; x.lineWidth = Math.max(1.2, u * 0.004);
        x.beginPath(); x.moveTo(u * 0.02, 0); x.quadraticCurveTo(L * .5, L * .1, L, 0); x.stroke();
        for (var i = 1; i <= 5; i++) {
          var t2 = i / 6, px = u * 0.02 + (L - u * 0.02) * t2, py = L * .1 * 2 * t2 * (1 - t2), sz = u * 0.03 * (1 - t2 * .45);
          [-1, 1].forEach(function (sd) { x.save(); x.translate(px, py); x.rotate(sd * .75 + .15); x.globalAlpha = .8; x.beginPath(); x.ellipse(sz * .9, 0, sz, sz * .38, 0, 0, Math.PI * 2); x.fill(); x.restore(); });
        }
        x.restore();
      });
    } else if (k === 'fade') {
      var g = x.createRadialGradient(W / 2, H / 2, u * 0.36, W / 2, H / 2, Math.hypot(W, H) * 0.52);
      g.addColorStop(0, 'rgba(253,251,246,0)'); g.addColorStop(1, 'rgba(253,251,246,.97)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
  }

  /* ---- loading ---- */
  function decode(src) {
    var blobP = typeof src === 'string' ? fetch(src, { mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error('x'); return r.blob(); }) : Promise.resolve(src);
    return blobP.then(function (b) {
      var viaImg = function () {
        return new Promise(function (ok, no) { var u = URL.createObjectURL(b), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error('x')); }; im.src = u; });
      };
      if (window.createImageBitmap) return createImageBitmap(b, { imageOrientation: 'from-image' }).catch(viaImg);
      return viaImg();
    }).then(function (im) {
      var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, 1600 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      if (im.close) im.close();
      return c;
    }).catch(function () { var e = new Error(T('Hindi mabasa ang larawan. Subukan ang JPG o PNG, o i-screenshot ito.', "Can't read the photo. Try a JPG or PNG, or take a screenshot of it.")); e.tl = 'Hindi mabasa ang larawan. Subukan ang JPG o PNG, o i-screenshot ito.'; e.en = "Can't read the photo. Try a JPG or PNG, or take a screenshot of it."; throw e; });
  }
  var visP = null;
  function vision() {
    if (visP) return visP;
    var base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10';
    visP = import(base + '/vision_bundle.mjs').then(function (m) { return m.FilesetResolver.forVisionTasks(base + '/wasm').then(function (files) { return { m: m, files: files }; }); });
    visP.catch(function () { visP = null; });
    return visP;
  }
  var segP = null, fdP = null;
  function segmenter() {
    if (segP) return segP;
    segP = vision().then(function (v) { return v.m.ImageSegmenter.createFromOptions(v.files, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }); });
    segP.catch(function () { segP = null; });
    return segP;
  }
  function faceDet() {
    if (fdP) return fdP;
    fdP = vision().then(function (v) { return v.m.FaceDetector.createFromOptions(v.files, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite' }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 }); });
    fdP.catch(function () { fdP = null; });
    return fdP;
  }
  /* face box as fractions of the picture, or null */
  function findFace(cv, heavy) {
    var c = document.createElement('canvas'), k = Math.min(1, 640 / Math.max(cv.width, cv.height));
    c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height);
    var native = ('FaceDetector' in window) ? new window.FaceDetector({ maxDetectedFaces: 6, fastMode: true }).detect(c).then(function (r) { return r.map(function (f) { var q = f.boundingBox; return { x: q.x, y: q.y, w: q.width, h: q.height }; }); }).catch(function () { return []; }) : Promise.resolve([]);
    return native.then(function (b) {
      if (b.length || !heavy) return b;
      return faceDet().then(function (fd) { var r = fd.detect(c); return (r.detections || []).map(function (d) { var q = d.boundingBox; return { x: q.originX, y: q.originY, w: q.width, h: q.height }; }); });
    }).then(function (b) {
      if (!b.length) return null;
      var big = Math.max.apply(null, b.map(function (q) { return q.h; })); b = b.filter(function (q) { return q.h > big * 0.45; });
      var x0 = Math.min.apply(null, b.map(function (q) { return q.x; })), y0 = Math.min.apply(null, b.map(function (q) { return q.y; }));
      var x1 = Math.max.apply(null, b.map(function (q) { return q.x + q.w; })), y1 = Math.max.apply(null, b.map(function (q) { return q.y + q.h; }));
      return { x: x0 / c.width, y: y0 / c.height, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height };
    });
  }
  /* the person cut out (transparent behind), same size as the picture */
  function cutOut(cv) {
    return segmenter().then(function (seg) {
      var res = seg.segment(cv), cms = res.confidenceMasks, mk = cms[cms.length - 1], mw = mk.width, mh = mk.height, d = mk.getAsFloat32Array();
      var at = function (u, v) { return d[Math.min(mh - 1, Math.floor(v * mh)) * mw + Math.min(mw - 1, Math.floor(u * mw))]; };
      var ctr = (at(0.5, 0.45) + at(0.5, 0.6) + at(0.45, 0.5) + at(0.55, 0.5)) / 4, cor = (at(0.03, 0.03) + at(0.97, 0.03) + at(0.03, 0.97) + at(0.97, 0.97)) / 4;
      if (cor > ctr) d = d.map(function (v) { return 1 - v; });
      var mc = document.createElement('canvas'); mc.width = mw; mc.height = mh; var mx = mc.getContext('2d'), md = mx.createImageData(mw, mh);
      for (var i = 0; i < mw * mh; i++) { var a = (d[i] - 0.25) / 0.5; md.data[i * 4 + 3] = Math.round((a < 0 ? 0 : a > 1 ? 1 : a) * 255); }
      mx.putImageData(md, 0, 0);
      var sm = document.createElement('canvas'); sm.width = cv.width; sm.height = cv.height; var sx = sm.getContext('2d'); sx.filter = 'blur(1.5px)'; sx.drawImage(mc, 0, 0, cv.width, cv.height);
      var out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; var ox = out.getContext('2d'); ox.drawImage(cv, 0, 0);
      var id = ox.getImageData(0, 0, cv.width, cv.height), ma = sx.getImageData(0, 0, cv.width, cv.height);
      for (var j = 3; j < id.data.length; j += 4) id.data[j] = Math.round(id.data[j] * ma.data[j] / 255);
      ox.putImageData(id, 0, 0);
      if (res.close) res.close();
      return out;
    });
  }

  /* ---- the editor ---- */
  var dlg, $, st, base, cut, orient, orientKey, resolveFn, opts, cv, raf = 0, thumbT = 0, busyCut = false;
  var lv = null, touched = false, tab = 'fit';
  function fresh(o) { return { aspect: o.aspect || 'sq', rot: 0, flip: false, z: 1, cx: 0.5, cy: 0.5, flt: 'none', b: 1, frame: 'none', bg: '', auto: false }; }
  /* a soft blur that works on every browser: shrink a lot, then stretch back */
  function blurred(c) {
    var k = Math.max(8, Math.round(Math.max(c.width, c.height) / 40)), s1 = document.createElement('canvas'), s2 = document.createElement('canvas');
    s1.width = Math.max(1, Math.round(c.width / k)); s1.height = Math.max(1, Math.round(c.height / k));
    var x1 = s1.getContext('2d'); x1.imageSmoothingQuality = 'high'; x1.drawImage(c, 0, 0, s1.width, s1.height);
    s2.width = Math.max(1, Math.round(c.width / 3)); s2.height = Math.max(1, Math.round(c.height / 3));
    var x2 = s2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(s1, 0, 0, s2.width, s2.height);
    var o = document.createElement('canvas'); o.width = c.width; o.height = c.height; var ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
    ox.drawImage(s2, -c.width * .03, -c.height * .03, c.width * 1.06, c.height * 1.06); ox.fillStyle = 'rgba(255,255,255,.08)'; ox.fillRect(0, 0, c.width, c.height);
    return o;
  }

  function oriented() {
    var key = st.rot + '|' + st.flip + '|' + (st.bg && cut ? st.bg : '');
    if (orient && orientKey === key) return orient;
    var src = base;
    if (st.bg && cut) {
      var bgdef = BGS.filter(function (b) { return b[0] === st.bg; })[0] || BGS[0];
      src = document.createElement('canvas'); src.width = base.width; src.height = base.height;
      var sx = src.getContext('2d');
      if (bgdef[0] === 'blur') sx.drawImage(blurred(base), 0, 0);
      else { var g = sx.createLinearGradient(0, 0, 0, base.height); g.addColorStop(0, bgdef[2]); g.addColorStop(1, bgdef[3]); sx.fillStyle = g; sx.fillRect(0, 0, base.width, base.height); }
      sx.drawImage(cut, 0, 0);
    }
    var turn = st.rot % 2 === 1, c = document.createElement('canvas');
    c.width = turn ? src.height : src.width; c.height = turn ? src.width : src.height;
    var x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(st.rot * Math.PI / 2); if (st.flip) x.scale(-1, 1);
    x.drawImage(src, -src.width / 2, -src.height / 2);
    orient = c; orientKey = key; return c;
  }
  function ratio(o) { var r = ASPECTS[st.aspect] ? ASPECTS[st.aspect].r : 1; return r || o.width / o.height; }
  function win(o) {
    var iw = o.width, ih = o.height, r = ratio(o), w0 = Math.min(iw, ih * r), h0 = w0 / r;
    st.z = Math.max(1, Math.min(6, st.z));
    var w = w0 / st.z, h = h0 / st.z, x = Math.max(0, Math.min(iw - w, st.cx * iw - w / 2)), y = Math.max(0, Math.min(ih - h, st.cy * ih - h / 2));
    st.cx = (x + w / 2) / iw; st.cy = (y + h / 2) / ih;
    return { x: x, y: y, w: w, h: h, r: r };
  }
  /* draws the photo as it will be saved, long side = size */
  function render(c, size, over) {
    var s = over ? Object.assign({}, st, over) : st, keep = st; st = s;
    try {
      var o = oriented(), w = win(o), W = w.r >= 1 ? size : Math.round(size * w.r), H = w.r >= 1 ? Math.round(size / w.r) : size;
      c.width = W; c.height = H; var x = c.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.drawImage(o, w.x, w.y, w.w, w.h, 0, 0, W, H);
      if (s.auto && !lv) lv = levels(base);
      applyLook(x, W, H, look(s.flt, s.b, s.auto ? lv : null));
      if (opts.frames) frame(x, s.frame, W, H);
      return c;
    } finally { if (over) { keep.cx = s.cx; keep.cy = s.cy; keep.z = s.z; st = keep; } }
  }
  var comparing = false;
  function draw() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; if (!base) return; render(cv, 640, comparing ? { flt: 'none', b: 1, frame: 'none', bg: '', auto: false } : null); $('peZoom').value = st.z; }); }
  function thumbs() {
    clearTimeout(thumbT);
    thumbT = setTimeout(function () {
      if (!base) return;
      dlg.querySelectorAll('[data-flt] canvas').forEach(function (c) { render(c, 120, { flt: c.parentNode.dataset.flt, frame: 'none' }); });
      dlg.querySelectorAll('[data-fr] canvas').forEach(function (c) { render(c, 120, { frame: c.parentNode.dataset.fr }); });
    }, 160);
  }
  /* the last message, kept in both languages so a switch can say it again */
  var said = null;
  function msg(tl, en, bad) {
    said = tl ? [tl, en || tl, !!bad] : null;
    var t = said ? T(said[0], said[1]) : '';
    $('peMsg').textContent = said && !said[2] ? t : ''; $('peErr').textContent = said && said[2] ? t : '';
  }
  function sync() {
    dlg.querySelectorAll('[data-asp]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.asp === st.aspect)); });
    dlg.querySelectorAll('[data-flt]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.flt === st.flt)); });
    dlg.querySelectorAll('[data-fr]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.fr === st.frame)); });
    dlg.querySelectorAll('[data-bg]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.bg === st.bg)); });
    $('peBgs').hidden = !cut; $('peCut').hidden = !!cut;
    $('peAuto').setAttribute('aria-pressed', String(!!st.auto)); $('peAuto').textContent = st.auto ? T('✨ Nilinaw na (i-tap para ibalik)', '✨ Clarified (tap to undo)') : T('✨ Linawin ang luma o kupas na larawan', '✨ Clarify an old or faded photo');
    $('peBri').value = st.b; $('peBriV').textContent = Math.round(st.b * 100) + '%';
    dlg.querySelectorAll('[data-tab]').forEach(function (b) { var on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); $('pp-' + b.dataset.tab).hidden = !on; });
    draw(); thumbs();
  }

  function build() {
    var css = document.createElement('style');
    css.textContent = '#dlgPhoto [hidden]{display:none!important}' + '#dlgPhoto{max-width:min(96vw,560px);max-height:96vh;max-height:96dvh;overflow:auto;overscroll-behavior:contain}' +
      '#dlgPhoto .dlg{padding:0 14px}' +
      '.pe-top{position:sticky;top:0;z-index:2;background:var(--card);padding:12px 0 6px}' +
      '#dlgPhoto h3{margin:0 0 2px;font-size:19px;outline:0}#peLead{font-size:14px;line-height:1.35}' +
      '.pe-stage{position:relative;display:grid;place-items:center;background:var(--band);border-radius:14px;padding:6px;min-height:160px}' +
      '.pe-stage canvas{display:block;max-width:100%;max-height:min(36vh,380px);max-height:min(36dvh,380px);border-radius:6px;touch-action:none;cursor:grab;box-shadow:0 8px 20px -12px rgba(0,0,0,.5)}' +
      '.pe-cmp{position:absolute;right:10px;bottom:10px;min-height:34px;padding:4px 10px;border-radius:999px;border:0;background:rgba(20,16,8,.72);color:#fff;font:600 13px/1 inherit;font-family:inherit;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}' +
      '.pe-zr{display:flex;align-items:center;gap:8px;margin-top:8px}.pe-zr input{flex:1;accent-color:#8a6516;min-height:32px;border:0;background:none;padding:0;margin:0}' +
      '.pe-zb{width:40px;height:40px;flex:none;border-radius:50%;border:2px solid var(--line);background:var(--card);color:var(--ink);font:700 22px/1 inherit;font-family:inherit;cursor:pointer}' +
      '.pe-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:8px;padding:4px;border-radius:12px;background:var(--band)}' +
      '.pe-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:50px;border:0;border-radius:9px;background:transparent;color:var(--ink);font:600 13.5px/1.1 inherit;font-family:inherit;cursor:pointer;padding:4px 2px}' +
      '.pe-tabs i{font-style:normal;font-size:17px;line-height:1}' + '.pe-tabs button[aria-selected=true]{background:var(--card);box-shadow:0 2px 6px -2px rgba(0,0,0,.25)}' +
      '.pe-pane{padding:4px 0 8px;min-height:140px}' +
      '.pe-foot{position:sticky;bottom:0;z-index:2;background:var(--card);padding:8px 0 12px;border-top:1px solid var(--line);display:grid;grid-template-columns:1fr 1.6fr;gap:8px}.pe-foot .btn{min-height:48px;padding:8px 10px}' +
      '.pe-stage canvas:active{cursor:grabbing}' +
      '.pe-wait{position:absolute;inset:0;display:grid;place-items:center;margin:0;color:var(--soft);background:var(--band);border-radius:14px}' +
      '.pe-sl{display:flex;align-items:center;gap:10px;margin:10px 2px 0;font-weight:600;font-size:15px}.pe-sl input{flex:1;accent-color:#8a6516;min-height:32px}.pe-sl b{min-width:3.2em;text-align:right;font-weight:600;color:var(--soft)}' +
      '.pe-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.pe-row .btn{flex:1 1 auto}' +
      '.pe-row .btn[aria-pressed=true],.pe-ch[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--btntext)}' +
      '#dlgPhoto h4{margin:16px 0 6px;font-size:16px}' +
      '.pe-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin}' +
      '.pe-ch{flex:none;display:grid;justify-items:center;gap:4px;width:78px;padding:6px 4px;border:2px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font:inherit;font-size:12.5px;font-weight:600;line-height:1.15;cursor:pointer;text-align:center}' +
      '.pe-ch canvas{width:64px;height:64px;object-fit:contain;border-radius:6px;background:var(--band)}' +
      '.pe-ch[aria-pressed=true] canvas{outline:2px solid var(--mat)}' +
      '.pe-sw{width:40px;height:40px;border-radius:50%;border:2px solid var(--line);cursor:pointer;padding:0}.pe-sw[aria-pressed=true]{outline:3px solid var(--acd);outline-offset:2px}' +
      '.pe-note{font-size:14px;color:var(--soft);margin:8px 0 0}';
    document.head.appendChild(css);
    var d = document.createElement('div');
    d.innerHTML = '<dialog id="dlgPhoto" aria-labelledby="peH"><div class="dlg">' +
      '<div class="pe-top"><h3 id="peH" tabindex="-1" autofocus>🖼️ Ayusin ang larawan</h3>' +
      '<p class="muted" style="margin:0 0 8px" id="peLead">I-drag ang larawan para piliin ang lalabas. I-pinch o gamitin ang Zoom para lumapit.</p>' +
      '<div class="pe-stage"><canvas id="peCv" aria-label="Preview ng larawan. I-drag para ilipat." data-en-al="Photo preview. Drag to move it."></canvas><button type="button" class="pe-cmp" id="peCmp"' + A('Hold to see the original') + '>Hawakan: orihinal</button><p class="pe-wait" id="peWait"' + A('Opening the photo…') + '>Binubuksan ang larawan…</p></div>' +
      '<div class="pe-zr"><button type="button" class="pe-zb" id="peZOut" aria-label="Lumayo" data-en-al="Zoom out">−</button><input type="range" id="peZoom" min="1" max="6" step="0.01" value="1" aria-label="Zoom"><button type="button" class="pe-zb" id="peZIn" aria-label="Lumapit" data-en-al="Zoom in">+</button></div>' +
      '<div class="pe-tabs" role="tablist"><button type="button" role="tab" data-tab="fit"><i>✂️</i><span' + A('Crop') + '>Ayos</span></button><button type="button" role="tab" data-tab="bg"><i>🌄</i><span>Background</span></button><button type="button" role="tab" data-tab="col"><i>🎨</i><span' + A('Color') + '>Kulay</span></button><button type="button" role="tab" data-tab="fr" id="peTabFr"><i>🖼️</i><span>Frame</span></button></div></div>' +
      '<div class="pe-pane" id="pp-fit" role="tabpanel">' +
        '<div class="pe-row" id="peAsp" role="group" aria-label="Hugis ng larawan" data-en-al="Photo shape"></div>' +
        '<div class="pe-row"><button type="button" class="btn sm soft" id="peFace"' + A('🙂 Center the face') + '>🙂 Igitna ang mukha</button></div>' +
        '<div class="pe-row"><button type="button" class="btn sm soft" id="peRot"' + A('↻ Rotate') + '>↻ Iikot</button><button type="button" class="btn sm soft" id="peFlip"' + A('⇋ Mirror') + '>⇋ I-mirror</button><button type="button" class="btn sm line" id="peReset"' + A('↺ Start over') + '>↺ Ibalik sa simula</button></div>' +
      '</div>' +
      '<div class="pe-pane" id="pp-bg" role="tabpanel" hidden>' +
        '<p class="pe-note" style="margin-top:4px"' + A('Remove the background behind the person and use a plain color or a soft blur. Works best on a photo with one person.') + '>Alisin ang background sa likod ng tao at palitan ng simpleng kulay o malabong background. Pinakamaganda sa larawan na may isang tao.</p>' +
        '<div class="pe-row"><button type="button" class="btn sm" id="peCut"' + A('✂️ Remove the background') + '>✂️ Alisin ang background</button></div>' +
        '<div class="pe-row" id="peBgs" hidden style="align-items:center"></div>' +
      '</div>' +
      '<div class="pe-pane" id="pp-col" role="tabpanel" hidden>' +
        '<div class="pe-row"><button type="button" class="btn sm soft" id="peAuto" aria-pressed="false"></button></div>' +
        '<div class="pe-chips" id="peFlt" role="group" aria-label="Kulay ng larawan" data-en-al="Photo color" style="margin-top:10px"></div>' +
        '<label class="pe-sl"><span' + A('Brightness') + '>Liwanag</span><input type="range" id="peBri" min="0.7" max="1.3" step="0.01" value="1" style="border:0;background:none;padding:0"><b id="peBriV">100%</b></label>' +
      '</div>' +
      '<div class="pe-pane" id="pp-fr" role="tabpanel" hidden><div class="pe-chips" id="peFr" role="group" aria-label="Frame ng larawan" data-en-al="Photo frame" style="margin-top:6px"></div></div>' +
      '<p class="hint" id="peMsg" aria-live="polite" style="margin:0 0 6px"></p><p class="err" id="peErr" aria-live="polite"></p>' +
      '<div class="pe-foot"><button type="button" class="btn line" id="peNo"' + A('Cancel') + '>Huwag baguhin</button><button type="button" class="btn gold" id="peOk"' + A('✓ Use this photo') + '>✓ Gamitin ang larawan</button></div>' +
      '</div></dialog>';
    dlg = d.firstElementChild; document.body.appendChild(dlg);
    $ = function (id) { return dlg.querySelector('#' + id); };
    cv = $('peCv');
    FILTERS.forEach(function (f) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pe-ch'; b.dataset.flt = f[0]; b.innerHTML = '<canvas width="64" height="64"></canvas><span' + A(f[2]) + '>' + f[1] + '</span>'; b.onclick = function () { st.flt = f[0]; sync(); }; $('peFlt').appendChild(b); });
    FRAMES.forEach(function (f) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pe-ch'; b.dataset.fr = f[0]; b.innerHTML = '<canvas width="64" height="64"></canvas><span' + A(f[2]) + '>' + f[1] + '</span>'; b.onclick = function () { st.frame = f[0]; sync(); }; $('peFr').appendChild(b); });
    BGS.forEach(function (g) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pe-sw'; b.dataset.bg = g[0]; b.title = g[1]; b.setAttribute('data-en-title', g[4]); b.setAttribute('aria-label', 'Background: ' + g[1]); b.setAttribute('data-en-al', 'Background: ' + g[4]); b.style.background = g[0] === 'blur' ? 'radial-gradient(circle at 35% 35%,#c9d6c0,#8b9a86 45%,#5d6b70)' : 'linear-gradient(' + g[2] + ',' + g[3] + ')'; if (g[0] === 'blur') b.style.filter = 'blur(.4px)'; b.onclick = function () { st.bg = g[0]; orient = null; sync(); }; $('peBgs').appendChild(b); });
    var og = document.createElement('button'); og.type = 'button'; og.className = 'btn sm line'; og.dataset.bg = ''; og.textContent = '↩ Orihinal na background'; og.setAttribute('data-en', '↩ Original background'); og.onclick = function () { st.bg = ''; orient = null; sync(); }; $('peBgs').appendChild(og);

    if (D.applyLang) D.applyLang(dlg);
    $('peZoom').oninput = function () { touched = true; st.z = +this.value; draw(); };
    function zoomBy(f) { touched = true; st.z = Math.max(1, Math.min(6, st.z * f)); draw(); clearTimeout(wt); wt = setTimeout(thumbs, 300); }
    $('peZIn').onclick = function () { zoomBy(1.2); }; $('peZOut').onclick = function () { zoomBy(1 / 1.2); };
    dlg.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { tab = b.dataset.tab; sync(); if (tab === 'bg' && !cut) startCut(); }; });
    $('peAuto').onclick = function () { st.auto = !st.auto; sync(); };
    var cmp = $('peCmp');
    function cmpOn(e) { e.preventDefault(); comparing = true; draw(); }
    function cmpOff() { if (!comparing) return; comparing = false; draw(); }
    cmp.addEventListener('pointerdown', cmpOn); cmp.addEventListener('pointerup', cmpOff); cmp.addEventListener('pointerleave', cmpOff); cmp.addEventListener('pointercancel', cmpOff);
    cmp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cmp.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') cmpOn(e); }); cmp.addEventListener('keyup', cmpOff);
    $('peZoom').onchange = thumbs;
    $('peBri').oninput = function () { st.b = +this.value; $('peBriV').textContent = Math.round(st.b * 100) + '%'; draw(); };
    $('peBri').onchange = thumbs;
    $('peRot').onclick = function () { touched = true; st.rot = (st.rot + 1) % 4; st.cx = st.cy = 0.5; orient = null; sync(); };
    $('peFlip').onclick = function () { st.flip = !st.flip; st.cx = 1 - st.cx; orient = null; sync(); };
    $('peFace').onclick = function () { centerFace(true); };
    $('peCut').onclick = startCut;
    $('peReset').onclick = function () { st = fresh(opts); orient = null; msg(); sync(); };
    function startCut() {
      if (cut || busyCut || !base) return; busyCut = true; $('peCut').disabled = true;
      msg('Inaalis ang background… (ilang segundo sa unang beses)', 'Removing the background… (a few seconds the first time)');
      cutOut(base).then(function (c) { cut = c; st.bg = 'white'; orient = null; msg('Naalis ang background. Pumili ng kulay, o “Malabo” para sa malambot na background.', 'The background is removed. Pick a color, or “Blurred” for a soft background.'); sync(); })
        .catch(function () { msg('Hindi naalis ang background. Kailangan ng internet para dito, at pinakamaganda sa larawan na may isang tao.', "The background couldn't be removed. This needs the internet, and it works best on a photo with one person.", true); })
        .then(function () { busyCut = false; $('peCut').disabled = false; });
    }
    $('peNo').onclick = function () { finish(null); };
    $('peOk').onclick = function () {
      var out = document.createElement('canvas'); render(out, opts.max || 1200);
      out.toBlob(function (b) { if (!b) return msg('Hindi ma-save ang larawan sa browser na ito.', "This browser can't save the photo.", true); finish({ blob: b, state: snapshot() }); }, 'image/jpeg', 0.9);
    };
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); finish(null); });

    /* drag to move, pinch or wheel to zoom */
    var ptrs = {}, g = null;
    function pts() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
    function start() {
      var p = pts(), o = oriented(), w = win(o);
      g = { cx: st.cx, cy: st.cy, z: st.z, k: w.w / cv.clientWidth, iw: o.width, ih: o.height, p: p.map(function (q) { return [q[0], q[1]]; }), d: p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1 : 0 };
    }
    cv.addEventListener('pointerdown', function (e) { if (e.button > 0) return; touched = true; ptrs[e.pointerId] = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (_) {} start(); e.preventDefault(); });
    cv.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId] || !g) return; ptrs[e.pointerId] = [e.clientX, e.clientY]; var p = pts();
      if (p.length > 1 && g.d) { st.z = g.z * (Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) / g.d); }
      else if (p.length === 1) { var dx = p[0][0] - g.p[0][0], dy = p[0][1] - g.p[0][1]; st.cx = g.cx - dx * g.k / g.iw; st.cy = g.cy - dy * g.k / g.ih; }
      draw();
    });
    function end(e) { if (!ptrs[e.pointerId]) return; delete ptrs[e.pointerId]; if (pts().length) start(); else { g = null; win(oriented()); thumbs(); } }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    var wt = 0;
    cv.addEventListener('wheel', function (e) { e.preventDefault(); touched = true; st.z = st.z * Math.pow(1.0018, -e.deltaY); draw(); clearTimeout(wt); wt = setTimeout(thumbs, 300); }, { passive: false });
  }
  function snapshot() { return { aspect: st.aspect, rot: st.rot, flip: st.flip, z: st.z, cx: st.cx, cy: st.cy, flt: st.flt, b: st.b, frame: st.frame, bg: st.bg, auto: st.auto, cut: cut }; }
  function centerFace(heavy) {
    if (heavy) msg('Hinahanap ang mukha… (ilang segundo sa unang beses)', 'Looking for the face… (a few seconds the first time)');
    var o = oriented();
    return findFace(o, heavy || heavy === 0).then(function (f) {
      if (heavy === 0 && touched) return;
      if (!f) { if (heavy) msg('Walang nakitang mukha. I-drag na lang ang larawan.', 'No face found. Just drag the photo instead.'); return; }
      var r = ratio(o), w0 = Math.min(o.width, o.height * r), h0 = w0 / r, want = (f.h * o.height) / 0.42;
      if (st.aspect !== 'full') st.z = Math.max(1, Math.min(4, h0 / want));
      var h = h0 / st.z; st.cx = f.x + f.w / 2; st.cy = f.y + f.h / 2 + (0.08 * h) / o.height;
      if (heavy) msg('Nakagitna na ang mukha.', 'The face is centered.'); else if (heavy === 0) msg('Kusang ginitna ang mukha. I-drag kung gusto ninyong ibahin.', 'The face was centered for you. Drag to change it.'); sync();
    }).catch(function () { if (heavy) msg('Hindi mahanap ang mukha ngayon. I-drag na lang ang larawan.', "Can't find the face right now. Just drag the photo instead."); });
  }
  function finish(v) { if (!resolveFn) return; var r = resolveFn; resolveFn = null; if (dlg.open) dlg.close(); base = null; orient = null; r(v); }

  /* Opens the editor. src: a File/Blob or an image address. o: {state (from an earlier edit), aspects: ['sq','tall','full'],
     aspect, frames (true = show frames), title, lead, max}. Resolves {blob, state} or null when they keep it as is. */
  D.editPhoto = function (src, o) {
    opts = o || {};
    if (!dlg) build();
    if (resolveFn) finish(null);
    var p = new Promise(function (res) { resolveFn = res; });
    heads();
    var asp = opts.aspects || ['sq', 'tall', 'full'];
    $('peAsp').innerHTML = ''; $('peAsp').hidden = asp.length < 2;
    asp.forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm line'; b.dataset.asp = k; b.textContent = ASPECTS[k].n; b.setAttribute('data-en', ASPECTS[k].en); b.onclick = function () { st.aspect = k; sync(); }; $('peAsp').appendChild(b); });
    if (D.applyLang) D.applyLang($('peAsp'));
    var prev = opts.state;
    st = fresh(opts);
    if (prev) ['aspect', 'rot', 'flip', 'z', 'cx', 'cy', 'flt', 'b', 'frame', 'bg', 'auto'].forEach(function (k) { if (prev[k] != null) st[k] = prev[k]; });
    if (asp.indexOf(st.aspect) < 0) st.aspect = opts.aspect || asp[0];
    if (!opts.frames) st.frame = 'none';
    cut = prev && prev.cut || null; base = null; orient = null; lv = null; touched = false; comparing = false; tab = 'fit'; msg();
    $('peTabFr').hidden = !opts.frames; dlg.querySelector('.pe-tabs').style.gridTemplateColumns = opts.frames ? '' : 'repeat(3,1fr)';
    $('peWait').style.display = 'grid'; $('peOk').disabled = true;
    dlg.showModal();
    decode(src).then(function (c) {
      if (!resolveFn) return;
      base = c; if (cut && (cut.width !== c.width || cut.height !== c.height)) { cut = null; st.bg = ''; }
      $('peWait').style.display = 'none'; $('peOk').disabled = false; sync();
      if (!prev) centerFace(0);
    }).catch(function (e) { $('peWait').style.display = 'none'; msg(e.tl || e.message, e.en || e.message, true); });
    return p;
  };
  /* title and lead: what the page passed (words, or a function that gives them), else Akay's own */
  function heads() {
    $('peH').textContent = words(opts.title, '🖼️ Ayusin ang larawan', '🖼️ Arrange the photo');
    $('peLead').textContent = words(opts.lead, 'I-drag ang larawan para piliin ang lalabas. I-pinch o gamitin ang Zoom para lumapit.', 'Drag the photo to choose what shows. Pinch or use Zoom to get closer.');
  }
  /* a language switch while the editor is open: only the words change; the edit, the zoom and the cut-out stay as they are */
  if (D.onLang) D.onLang(function () {
    if (!dlg) return;
    heads(); msg(said && said[0], said && said[1], said && said[2]);
    if (st) sync();
  });
})();
