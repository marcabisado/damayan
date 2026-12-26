/* Language switch on the home and privacy pages; shares its choice with the app. */
(() => { const d = document.documentElement, q = /[?&]lang=(en|tl)\b/.exec(location.search); let l = 'tl'; try { l = localStorage.getItem('damayan.lang') || (q ? q[1] : 'tl'); } catch (e) { if (q) l = q[1]; }
  const set = v => { l = v; d.dataset.l = l; d.lang = l === 'en' ? 'en' : 'fil'; document.querySelectorAll('.lsw [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === l)); };
  set(l); document.addEventListener('DOMContentLoaded', () => { set(l); document.querySelectorAll('.lsw [data-v]').forEach(b => b.onclick = () => { try { localStorage.setItem('damayan.lang', b.dataset.v); } catch (e) {} set(b.dataset.v); }); }); })();
