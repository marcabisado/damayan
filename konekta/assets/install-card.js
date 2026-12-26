/* Dunong install card: one small invite to put an app on the phone's home screen. Made by Dunong (https://dunong.org).
   MASTER COPY: marcabisado/dunong-hub, assets/install-card.js. Other sites carry an exact copy: change it there first, then copy it.

   var card = DunongInstall({
     box: element,                 // where the card is drawn; hidden while there is nothing to show
     app: 'Awitan', icon: '/songs/icon-192.png', key: 'awitan',
     lang: function () { return 'tl' or 'en' },
     why: { tl: '...', en: '...' },         // the reason that fits this app
     iosNote: { tl: '...', en: '...' },     // optional extra line under the iPhone steps
     inAppNote: { tl: '...', en: '...' },   // optional extra line inside Facebook/Messenger (records made there do not move by themselves)
     when: function () { return true },     // optional: only invite once the app has helped
     inApp: true,                           // false = the page has its own Facebook/Messenger notice
     link: function () { return location.href },   // the address to open in the real browser
     store: { play: '', ios: '' }           // optional: once the app is on the stores
   });
   card.draw() after a language change or a page change.

   Four cases: Android and computers (the browser's own Install prompt), iPhone and iPad (Share steps), the browser inside
   Facebook, Messenger and similar apps (nothing can be installed there, so: open it in the real browser), and already
   installed (no card). Closing it hides it for 14 days on that device. */
(function () {
  var ua = navigator.userAgent || '';
  var IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /Android/.test(ua);
  var INAPP = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Bytedance/i.test(ua);
  var ev = null, cards = [];
  function installed() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || !!window.Capacitor; }
  function drawAll() { cards.forEach(function (c) { c.draw(); }); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ev = e; drawAll(); });
  window.addEventListener('appinstalled', function () { ev = null; cards.forEach(function (c) { c.done(); }); });

  var CSS = '.dinst{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap;margin:0 0 14px;padding:12px;border-radius:14px;border:2px solid var(--line,#d5dce8);background:var(--card,#fff);color:var(--ink,#14233c);font-size:15px;line-height:1.4;text-align:left}' +
    '.dinst img{width:44px;height:44px;border-radius:10px;flex:none}.dinst-t{flex:1 1 190px;min-width:0}.dinst-t b{display:inline}.dinst-t>b:first-child{display:block;font-size:16px}' +
    '.dinst-t small{display:block;margin-top:4px;font-size:14px;opacity:.85}.dinst-b{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
    '.dinst .dinst-go,.dinst .dinst-cp{min-height:44px;padding:8px 18px;border-radius:999px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;box-sizing:border-box}' +
    '.dinst .dinst-go{border:2px solid #14386c;background:#14386c;color:#fff}.dinst .dinst-cp{border:2px solid currentColor;background:none;color:inherit}' +
    '.dinst .dinst-x{flex:none;order:1;align-self:flex-start;min-width:40px;min-height:40px;margin:-6px -6px 0 0;border:0;background:none;color:inherit;font-size:24px;line-height:1;cursor:pointer}.dinst-b{order:2}@media(max-width:560px){.dinst-b{flex:1 1 100%}}' +
    '@media print{.dinst{display:none}}';
  function css() { if (document.getElementById('dinst-css')) return; var s = document.createElement('style'); s.id = 'dinst-css'; s.textContent = CSS; document.head.appendChild(s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  window.DunongInstall = function (o) {
    var key = 'dinst.' + o.key, hidden = false, last = '';
    try { hidden = Date.now() - Number(localStorage.getItem(key) || 0) < 14 * 864e5; } catch (e) {}
    function link() { return o.link ? o.link() : location.href; }
    function html() {
      if (!o.box || hidden || installed() || (o.when && !o.when())) return '';
      var tl = (o.lang ? o.lang() : 'tl') !== 'en', t = function (a, b) { return tl ? a : b; }, say = function (x) { return x ? (tl ? x.tl : x.en) || '' : ''; };
      var title = IOS || ANDROID ? t('Ilagay ang ' + esc(o.app) + ' sa home screen', 'Put ' + esc(o.app) + ' on your home screen') : t('I-install ang ' + esc(o.app) + ' sa computer', 'Install ' + esc(o.app) + ' on this computer'), body = '', btn = '';
      var store = o.store && (ANDROID ? o.store.play : IOS ? o.store.ios : '');
      if (store) {
        body = say(o.why);
        btn = '<a class="dinst-go" href="' + esc(store) + '" target="_blank" rel="noopener">' + (IOS ? t('Kunin sa App Store', 'Get it on the App Store') : t('Kunin sa Google Play', 'Get it on Google Play')) + '</a>';
      } else if (INAPP) {
        if (o.inApp === false) return '';
        title = t('Buksan sa browser para <span style="white-space:nowrap">ma-install</span>', 'Open in your browser to install');
        body = t('Nasa loob ka ng Facebook o ibang app, kaya hindi ito <span style="white-space:nowrap">ma-install</span> dito. I-tap ang <b>⋮</b> o <b>⋯</b> sa itaas, tapos <b>Open in browser</b>.',
          'You are inside Facebook or another app, so it cannot be installed here. Tap <b>⋮</b> or <b>⋯</b> at the top, then <b>Open in browser</b>.') + (o.inAppNote ? '<small>' + say(o.inAppNote) + '</small>' : '');
        if (ANDROID) btn = '<a class="dinst-go" href="' + esc('intent://' + link().replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end') + '">' + t('Buksan sa Chrome', 'Open in Chrome') + '</a>';
        btn += '<button type="button" class="dinst-cp" data-di="copy">' + t('Kopyahin ang link', 'Copy link') + '</button>';
      } else if (ev) {
        body = say(o.why);
        btn = '<button type="button" class="dinst-go" data-di="go">' + t('I-install', 'Install') + '</button>';
      } else if (IOS) {
        body = say(o.why) + ' ' + t('I-tap ang <b>Share</b> (kahon na may pataas na arrow; minsan nasa loob ng <b>⋯</b>), tapos <b>Add to Home Screen</b>.',
          'Tap <b>Share</b> (the box with an up arrow; sometimes inside <b>⋯</b>), then <b>Add to Home Screen</b>.') + (o.iosNote ? '<small>' + say(o.iosNote) + '</small>' : '');
      } else return '';   // the browser has not offered to install (or it is already installed): no card
      return '<div class="dinst" role="note"><img src="' + esc(o.icon) + '" alt=""><div class="dinst-t"><b>' + title + '</b> ' + body + '</div>' +
        '<button type="button" class="dinst-x" data-di="x" aria-label="' + t('Isara', 'Close') + '">×</button>' + (btn ? '<div class="dinst-b">' + btn + '</div>' : '') + '</div>';
    }
    var card = {
      draw: function () { var h = html(); if (h) css(); if (h !== last || (h && !o.box.firstChild)) { last = h; if (o.box) o.box.innerHTML = h; } if (o.box) o.box.hidden = !h; },
      done: function () { hidden = true; card.draw(); }
    };
    if (o.box) o.box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-di]'); if (!b) return;
      var k = b.getAttribute('data-di');
      if (k === 'x') { try { localStorage.setItem(key, String(Date.now())); } catch (err) {} card.done(); }
      else if (k === 'go' && ev) {
        var p = ev; ev = null;   // a prompt can be used once only
        try { p.prompt(); Promise.resolve(p.userChoice).then(drawAll, drawAll); } catch (err) { drawAll(); }
      } else if (k === 'copy') {
        var u = link(), ok = function () { b.textContent = '✓ ' + ((o.lang ? o.lang() : 'tl') !== 'en' ? 'Nakopya' : 'Copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(ok, function () { window.prompt('', u); }); else window.prompt('', u);
      }
    });
    cards.push(card); card.draw();
    return card;
  };
})();
