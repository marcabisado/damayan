#!/usr/bin/env python3
"""Dunong Damayan site builder (strand pages, Akay app pages, guides). Run from the repo root: python3 tools/build.py
- Builds guides (Tagalog at /guides/<slug>/, English at /guides/en/<slug>/) and /guides/index.html from tools/guides.py
- Inserts the shared Dunong bar and family footer into app pages (<!--DBAR--> / <!--DFAM--> markers, re-run safe)
- Copies p/index.html to 404.html (GitHub Pages fallback for /p/<slug> until the Worker route is set)
- Builds Konekta's public pages (tools/konekta_build.py, tools/konekta_pages.py)
- Writes sitemap.xml
"""
import os, re, sys, html, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from guides import GUIDES

SITE = 'https://damayan.dunong.org'
DBAR = open(os.path.join(ROOT, 'tools/snippets/dbar.html'), encoding='utf-8').read().strip()
_D = '<a class="dbar-s" href="https://damayan.dunong.org/" style="--dbc:#d9842f">Damayan</a>'
assert _D in DBAR
DBAR_AKAY = DBAR.replace(_D, _D + '<span class="dbar-sep" aria-hidden="true">/</span><a class="dbar-s" href="https://damayan.dunong.org/akay/" style="--dbc:#d9842f">Akay</a>')
APP_PAGES = ('/akay/', '/gumawa/', '/admin/', '/pangako/')
DFAM = open(os.path.join(ROOT, 'tools/snippets/dfam.html'), encoding='utf-8').read().strip()
BEACON = """<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "77a8cf904a3b4189ab30166551de8e02"}'></script>"""

def esc(s): return html.escape(s, quote=True)

def dfam_for(path):
    return DFAM.replace('page=https%3A%2F%2Fdamayan.dunong.org%2F', 'page=' + html.escape(SITE + path).replace(':', '%3A').replace('/', '%2F'))

def insert_shared(text, path):
    bar_re = re.compile(r'<!--DBAR-->|<!-- dunong-bar -->.*?<!-- /dunong-bar -->', re.S)
    fam_re = re.compile(r'<!--DFAM-->|<!-- dunong-family -->.*?<!-- /dunong-family -->', re.S)
    bar = DBAR_AKAY if path in APP_PAGES else DBAR
    text = bar_re.sub(lambda m: bar, text, count=1)
    if path != '/admin/':  # its footer carries its own English text (data-en), so it is left as it is
        text = fam_re.sub(lambda m: dfam_for(path), text, count=1)
    return text

def toc(body):
    items = re.findall(r'<h2>(.*?)</h2>', body)
    out, body2, n = [], body, 0
    for t in items:
        n += 1
        anchor = 's%d' % n
        body2 = body2.replace('<h2>%s</h2>' % t, '<h2 class="sh" id="%s">%s</h2>' % (anchor, t), 1)
        out.append('<a href="#%s">%s</a>' % (anchor, re.sub('<.*?>', '', t)))
    body2 = body2.replace('<h3>', '<h3 class="sh">')
    return out, body2

GUIDE_CSS = """
main{padding:24px 14px 56px;padding:clamp(24px,4vw,40px) max(4vw,14px) 56px}
.art{max-width:740px;margin:0 auto}
.hero .nav{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 12px;font-size:15px;margin-bottom:16px;margin-bottom:clamp(16px,3vw,32px)}
.hero .nav a{color:inherit;font-weight:600;text-decoration:none}.hero .nav a.made{font-weight:400;font-size:13px;opacity:.75}.hero .nav b{font-weight:700}
.toc{display:flex;flex-wrap:wrap;gap:6px 14px;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card);font-size:15px;margin:0 0 20px}.toc b{width:100%}.toc a{text-decoration:none}
.art h2.sh{margin-top:36px}.art p,.art li{line-height:1.6}.art ul,.art ol{padding-left:1.3em}.art li{margin:5px 0}
.note{color:var(--soft);font-size:14.5px;border-top:1px solid var(--line);padding-top:12px;margin-top:28px}
table{border-collapse:collapse;width:100%;font-size:15px;margin:10px 0}th,td{border:1px solid var(--line);padding:7px 9px;text-align:left}th{background:var(--band)}
.cta{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;margin:36px 0 0;padding:18px 20px;border-radius:16px;background:var(--mat);color:#2b2414}.cta p{margin:0;flex:1 1 240px;font-weight:600;color:#2b2414}
.more{margin:34px 0 0}.more a{display:block;padding:10px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}.more a b{color:var(--acd)}
@media(prefers-color-scheme:dark){.cta,.cta p{color:#2b2414}}
"""

def guide_page(g, lang):
    c = g[lang]; other = 'en' if lang == 'tl' else 'tl'
    path = ('/guides/%s/' if lang == 'tl' else '/guides/en/%s/') % g['slug']
    opath = ('/guides/%s/' if other == 'tl' else '/guides/en/%s/') % g['slug']
    tocs, body = toc(c['body'])
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": c['h1'], "description": c['desc'], "url": SITE + path, "inLanguage": 'fil' if lang == 'tl' else 'en', "dateModified": g['updated'], "author": {"@type": "Organization", "name": "Dunong", "url": "https://dunong.org"}, "publisher": {"@type": "Organization", "name": "Dunong", "url": "https://dunong.org"}, "image": SITE + "/assets/og.png"}
    import json
    others = [x for x in GUIDES if x['slug'] != g['slug']]
    more = ''.join('<a href="%s"><b>%s</b><br><span class="muted">%s</span></a>' % (('/guides/%s/' if lang == 'tl' else '/guides/en/%s/') % x['slug'], esc(x[lang]['title']), esc(x[lang]['desc'])) for x in others)
    L = dict(tl=dict(back='‹ Mga gabay', lang='Tagalog', olang='English', tocl='Nilalaman', cta='Gumawa ng libreng Akay page para sa lamay ng inyong pamilya: schedule, direksyon, pakikiramay, at abuloy na diretso sa GCash o Maya ninyo.', ctab='Gumawa ng page ›', more='Iba pang gabay', upd='Na-update'),
             en=dict(back='‹ Guides', lang='English', olang='Tagalog', tocl='Contents', cta='Make a free Akay page for your family\'s wake: schedule, directions, condolences, and abuloy straight to your GCash or Maya.', ctab='Make a page ›', more='More guides', upd='Updated'))[lang]
    return f'''<!DOCTYPE html>
<!-- Made by Dunong (https://dunong.org). Free to use and share. Keep the visible "Made by Dunong" credit and do not sell it. -->
<html lang="{'fil' if lang == 'tl' else 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(c['title'])} · Dunong Damayan</title>
<meta name="description" content="{esc(c['desc'])}">
<link rel="canonical" href="{SITE}{path}"><link rel="alternate" hreflang="fil" href="{SITE}/guides/{g['slug']}/"><link rel="alternate" hreflang="en" href="{SITE}/guides/en/{g['slug']}/"><link rel="alternate" hreflang="x-default" href="{SITE}/guides/{g['slug']}/">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><meta name="theme-color" content="#e3c786">
<meta property="og:type" content="article"><meta property="og:site_name" content="Dunong Damayan"><meta property="og:title" content="{esc(c['h1'])}"><meta property="og:description" content="{esc(c['desc'])}"><meta property="og:url" content="{SITE}{path}"><meta property="og:image" content="{SITE}/assets/og.png"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap"></noscript>
<link rel="stylesheet" href="/assets/damayan.css">
<style>{GUIDE_CSS}</style>
{BEACON}
</head>
<body>
{DBAR}
<header class="hero"><div class="hero-in">
 <div class="nav"><a href="{'/guides/' if lang == 'tl' else '/guides/en/'}">{L['back']}</a><span><b>{L['lang']}</b> · <a href="{opath}" hreflang="{'en' if other == 'en' else 'fil'}">{L['olang']}</a> · <a class="made" href="https://dunong.org" target="_blank" rel="noopener">Made by Dunong</a></span></div>
 <small>Damayan · {g['icon']}</small>
 <h1>{esc(c['h1'])}</h1>
 <p>{esc(c['lead'])}</p>
</div></header>
<main><article class="art">
<nav class="toc"><b>{L['tocl']}</b>{''.join(tocs)}</nav>
{body}
<div class="cta"><p>{L['cta']}</p><a class="btn" href="/gumawa/">{L['ctab']}</a></div>
<div class="more"><h2 class="sh">{L['more']}</h2>{more}</div>
<p class="tiny" style="margin-top:24px">{L['upd']}: {g['updated']} · Made by <a href="https://dunong.org" target="_blank" rel="noopener">Dunong</a> · <a href="/pangako/">Pangako</a></p>
</article></main>
{dfam_for(path)}
</body>
</html>
'''

def guides_index(lang):
    path = '/guides/' if lang == 'tl' else '/guides/en/'
    L = dict(tl=dict(title='Mga gabay para sa pamilyang namatayan · Dunong Damayan', desc='Libreng gabay sa Tagalog: DSWD burial assistance, Free Funeral Services Act, SSS/GSIS/Pag-IBIG benefits, death certificate, gastos sa burol, pakikiramay message, at programa sa lamay.', h1='Mga gabay para sa pamilyang namatayan', lead='Tulong mula sa gobyerno at mga praktikal na gabay sa lamay, sa simpleng salita. Libre.', read='Basahin ›', olang='English', opath='/guides/en/', home='‹ Damayan'),
             en=dict(title='Guides for bereaved families · Dunong Damayan', desc='Free guides in English: DSWD burial assistance, the Free Funeral Services Act, SSS/GSIS/Pag-IBIG benefits, death certificates, funeral costs, condolence messages, and a wake program.', h1='Guides for bereaved families', lead='Government help and practical wake guides, in plain words. Free.', read='Read ›', olang='Tagalog', opath='/guides/', home='‹ Damayan'))[lang]
    cards = ''.join('<a class="g" href="%s"><span class="i">%s</span><b>%s</b><span>%s</span></a>' % (('/guides/%s/' if lang == 'tl' else '/guides/en/%s/') % g['slug'], g['icon'], esc(g[lang]['title']), esc(g[lang]['desc'])) for g in GUIDES)
    return f'''<!DOCTYPE html>
<!-- Made by Dunong (https://dunong.org). Free to use and share. Keep the visible "Made by Dunong" credit and do not sell it. -->
<html lang="{'fil' if lang == 'tl' else 'en'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(L['title'])}</title><meta name="description" content="{esc(L['desc'])}">
<link rel="canonical" href="{SITE}{path}"><link rel="alternate" hreflang="fil" href="{SITE}/guides/"><link rel="alternate" hreflang="en" href="{SITE}/guides/en/"><link rel="alternate" hreflang="x-default" href="{SITE}/guides/">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><meta name="theme-color" content="#e3c786">
<meta property="og:title" content="{esc(L['h1'])}"><meta property="og:description" content="{esc(L['lead'])}"><meta property="og:image" content="{SITE}/assets/og.png"><meta property="og:url" content="{SITE}{path}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap"></noscript>
<link rel="stylesheet" href="/assets/damayan.css">
<style>main{{padding-top:20px;padding-bottom:56px}}.hero .nav{{display:flex;justify-content:space-between;gap:12px;font-size:15px;margin-bottom:20px}}.hero .nav a{{color:inherit;font-weight:600;text-decoration:none}}.gl{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:14px}}.g{{display:block;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;text-decoration:none;color:inherit}}.g .i{{font-size:26px;display:block}}.g b{{display:block;font-size:18px;line-height:1.25;margin:8px 0 4px}}.g span{{color:var(--soft);font-size:15px}}.g:hover{{border-color:var(--mat)}}</style>
{BEACON}
</head>
<body>
{DBAR}
<header class="hero"><div class="hero-in"><div class="nav"><a href="/">{L['home']}</a><a href="{L['opath']}">{L['olang']}</a></div><small>Damayan</small><h1>{esc(L['h1'])}</h1><p>{esc(L['lead'])}</p></div></header>
<main class="wrap"><div class="gl">{cards}</div>
<div class="cta" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;margin:36px 0 0;padding:18px 20px;border-radius:16px;background:var(--mat);color:#2b2414"><p style="margin:0;flex:1 1 240px;font-weight:600;color:#2b2414">{'Gumawa ng libreng page ng lamay para sa inyong pamilya.' if lang == 'tl' else 'Make a free wake page for your family.'}</p><a class="btn" href="/gumawa/">{'Gumawa ng page ›' if lang == 'tl' else 'Make a page ›'}</a></div>
</main>
<footer class="foot"><div class="in"><a href="/">Damayan</a><a href="/akay/">Akay</a><a href="/pangako/">Pangako</a><a href="https://agapay.dunong.org/">Dunong Agapay</a><span>Made by <a href="https://dunong.org" target="_blank" rel="noopener">Dunong</a></span></div></footer>
{dfam_for(path)}
</body>
</html>
'''

def write(path, text):
    full = os.path.join(ROOT, path.lstrip('/'))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(text)

def main():
    today = datetime.date.today().isoformat()
    urls = [('/', today), ('/akay/', today), ('/gumawa/', today), ('/pangako/', today), ('/guides/', today), ('/guides/en/', today)]
    for g in GUIDES:
        write('/guides/%s/index.html' % g['slug'], guide_page(g, 'tl'))
        write('/guides/en/%s/index.html' % g['slug'], guide_page(g, 'en'))
        urls += [('/guides/%s/' % g['slug'], g['updated']), ('/guides/en/%s/' % g['slug'], g['updated'])]
    write('/guides/index.html', guides_index('tl'))
    write('/guides/en/index.html', guides_index('en'))
    for path in ['/index.html', '/akay/index.html', '/gumawa/index.html', '/admin/index.html', '/pangako/index.html']:
        full = os.path.join(ROOT, path.lstrip('/'))
        t = open(full, encoding='utf-8').read()
        open(full, 'w', encoding='utf-8').write(insert_shared(t, path.replace('index.html', '')))
    import konekta_build  # Konekta, the family tree app: public pages in /konekta/
    urls += konekta_build.URLS
    write('/404.html', open(os.path.join(ROOT, 'p/index.html'), encoding='utf-8').read())
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join('  <url><loc>%s%s</loc><lastmod>%s</lastmod></url>\n' % (SITE, u, d) for u, d in urls) + '</urlset>\n'
    write('/sitemap.xml', sm)
    print('built %d guides × 2, index, sitemap (%d urls)' % (len(GUIDES), len(urls)))

if __name__ == '__main__':
    main()
    import dunong_follow  # follow strip under the Dunong bar; channels live in dunong.org/assets/follow.js
    print('follow strip: %d pages updated' % dunong_follow.apply_all(ROOT, 'damayan'))
    import dunong_search  # 🔍 Hanap button in the Dunong bar (skips live apps); search lives at dunong.org/hanap/
    print('search button: %d pages updated' % dunong_search.apply_all(ROOT, 'damayan'))
