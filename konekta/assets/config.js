/* Konekta settings (see worker/README.md) */
window.KONEKTA = {
  api: 'https://konekta-api.dunong.org',
  site: 'https://damayan.dunong.org',
  email: 'dunong.org@gmail.com'
};
/* on this computer only, for testing */
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { window.KONEKTA.api = 'http://127.0.0.1:8787'; window.KONEKTA.site = location.origin; }
