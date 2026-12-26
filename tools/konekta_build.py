#!/usr/bin/env python3
"""Builds the public pages of Konekta in /konekta/ from tools/konekta_pages.py. Called by tools/build.py."""
import os, re, sys, json, html, datetime
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(R, 'tools'))
from konekta_pages import HOME, HOME_CSS, PRIVACY, GUIDES, T
SITE = 'https://damayan.dunong.org'; UPD = '2026-12-26'
snip = lambda n: open(os.path.join(R, 'tools/snippets', n), encoding='utf-8').read().strip()
_D = '<a class="dbar-s" href="https://damayan.dunong.org/" style="--dbc:#d9842f">Damayan</a>'
DBAR = snip('dbar.html').replace(_D, _D + '<span class="dbar-sep" aria-hidden="true">/</span><a class="dbar-s" href="https://damayan.dunong.org/konekta/" style="--dbc:#e0557f">Konekta</a>'); assert 'Konekta' in DBAR
DFAM = snip('dfam.html').replace('damayan.dunong.org%2F"', 'damayan.dunong.org%2Fkonekta%2F"')
BEACON = """<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "77a8cf904a3b4189ab30166551de8e02"}'></script>"""
E = lambda s: html.escape(s, quote=True)
def head(title, desc, path, extra='', alt=''):
    return f'''<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title><meta name="description" content="{E(desc)}"><link rel="canonical" href="{SITE}{path}">{alt}
<meta property="og:type" content="website"><meta property="og:site_name" content="Konekta"><meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{SITE}{path}"><meta property="og:image" content="{SITE}/konekta/assets/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/konekta/assets/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/konekta/assets/icon-180.png"><meta name="theme-color" content="#14386c">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'"><link rel="stylesheet" href="/konekta/assets/site.css">{extra}'''
CREDIT = '<!-- Made by Dunong (https://dunong.org). Free to use and share. Keep the visible "Made by Dunong" credit and do not sell it. -->'
def page(lang, h, body, attrs=''): return f'<!DOCTYPE html>\n{CREDIT}\n<html lang="{lang}"{attrs}><head>{h}</head>\n<body>\n{DBAR}\n{body}\n{DFAM}\n</body></html>\n'
SW = '<div class="lsw" role="group" aria-label="Wika / Language"><button type="button" data-v="tl" lang="fil" aria-pressed="true">Tagalog</button><button type="button" data-v="en" lang="en" aria-pressed="false">English</button></div>'
nav = lambda sw, g, gl, a: f'<div class="nav"><a class="lo" href="/konekta/"><img src="/konekta/assets/icon.svg" alt="" width="40" height="40">Konekta</a>{g}{sw}</div>'
def write(p, s):
    f = os.path.join(R, p.lstrip('/')); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'w', encoding='utf-8').write(s)
both = nav(SW, f'<a class="l tl" href="/konekta/guides/">Mga gabay</a><a class="l en" href="/konekta/guides/en/">Guides</a>', '', '')
JS = '<script src="/konekta/assets/site.js"></script>'
ld = {"@context": "https://schema.org", "@type": "WebApplication", "name": "Konekta", "url": SITE + '/konekta/', "applicationCategory": "LifestyleApplication", "operatingSystem": "Any", "inLanguage": ["fil", "en"], "offers": {"@type": "Offer", "price": "0", "priceCurrency": "PHP"}, "publisher": {"@type": "Organization", "name": "Dunong", "url": "https://dunong.org"}}
write('konekta/index.html', page('fil', head('Konekta: libreng family tree ng pamilyang Pilipino', 'Private na family tree na may litrato. Alamin kung paano kayo magkamag-anak, kasama ang ninong, ninang, kumpare at kinakapatid. Tagalog at English.', '/konekta/', f'<style>{HOME_CSS}</style>{JS}{BEACON}<script type="application/ld+json">{json.dumps(ld)}</script>'), HOME.replace('{nav}', both), ' data-l="tl"'))
write('konekta/privacy/index.html', page('fil', head('Privacy ng Konekta', 'Ano ang naka-save sa family tree ninyo, sino ang nakakakita, at paano magpaalis ng litrato.', '/konekta/privacy/', JS), f'<header class="hero"><div class="in">{both}<div style="max-width:688px;margin:0 auto;padding:26px 0 40px"><h1>Privacy</h1></div></div></header><main class="art">{PRIVACY}</main>', ' data-l="tl"'))
W = dict(tl=dict(home='Mga gabay', h='Mga gabay sa pamilya at kamag-anak', d='Mga tawag sa kamag-anak, pinsan, kinakapatid at balae, at paano gumawa ng family tree.', more='Iba pang gabay', c='Hindi sigurado kung kaano-ano mo siya?', cp='Ilagay ang pamilya ninyo sa Konekta at pumili ng dalawang tao. Lalabas ang tamang tawag at kung sino ang nag-uugnay sa inyo.', cb='Subukan ang sample'), en=dict(home='Guides', h='Guides to Filipino family relationships', d='Filipino words for relatives, cousins, kinakapatid and balae, and how to make a family tree.', more='More guides', c='Not sure how you are related?', cp='Put your family in Konekta and choose two people. You get the right word and see who connects you.', cb='Try the sample'))
P = lambda l, s='': ('/konekta/guides/' if l == 'tl' else '/konekta/guides/en/') + (s + '/' if s else ''); H = dict(tl='fil', en='en')
def alt(s=''): return ''.join(f'<link rel="alternate" hreflang="{h}" href="{SITE}{P(l, s)}">' for h, l in (('fil', 'tl'), ('en', 'en'), ('x-default', 'tl')))
def sw(l, s=''): a, b = ('<b lang="fil">Tagalog</b>', f'<a href="{P("en", s)}" hreflang="en" lang="en">English</a>') if l == 'tl' else (f'<a href="{P("tl", s)}" hreflang="fil" lang="fil">Tagalog</a>', '<b lang="en">English</b>'); return f'<div class="lsw">{a}{b}</div>'
urls = ['/konekta/', '/konekta/privacy/']
for l in ('tl', 'en'):
    w = W[l]; urls.append(P(l)); n = lambda s='': nav(sw(l, s), f'<a class="l" href="{P(l)}">{w["home"]}</a>', '', '')
    li = lambda skip='': '<ul class="gl">' + ''.join(f'<li><a href="{P(l, g["slug"])}"><b>{E(g[l]["t"])}</b><span>{E(g[l]["d"])}</span></a></li>' for g in GUIDES if g['slug'] != skip) + '</ul>'
    top = lambda h, s='': f'<header class="hero"><div class="in">{n(s)}<div style="max-width:688px;margin:0 auto;padding:26px 0 40px"><h1 style="font-size:clamp(30px,4.6vw,44px)">{E(h)}</h1></div></div></header>'
    cta = f'<div class="cta"><h2>{w["c"]}</h2><p>{w["cp"]}</p><a class="btn" href="/konekta/app/?lang={l}#demo">{w["cb"]}</a></div>'
    write(P(l) + 'index.html', page(H[l], head(w['h'] + ' | Konekta', w['d'], P(l), BEACON, alt()), top(w['h']) + f'<main class="art">{li()}{cta}</main>', f' data-l="{l}"'))
    for g in GUIDES:
        s, c = g['slug'], g[l]; urls.append(P(l, s)); j = {"@context": "https://schema.org", "@type": "Article", "headline": c['t'], "description": c['d'], "inLanguage": H[l], "datePublished": UPD, "dateModified": UPD, "url": SITE + P(l, s), "author": {"@type": "Organization", "name": "Dunong", "url": "https://dunong.org"}}
        write(P(l, s) + 'index.html', page(H[l], head(c['t'] + ' | Konekta', c['d'], P(l, s), BEACON + f'<script type="application/ld+json">{json.dumps(j, ensure_ascii=False)}</script>', alt(s)), top(c['t'], s) + f'<main class="art">{c["b"]}{cta}<h2>{w["more"]}</h2>{li(s)}</main>', f' data-l="{l}"'))
a = os.path.join(R, 'konekta/app/index.html'); s = open(a, encoding='utf-8').read(); s = re.sub(r'<!--DBAR-->|<!-- dunong-bar -->.*?<!-- /dunong-bar -->', lambda m: DBAR, s, count=1, flags=re.S); open(a, 'w', encoding='utf-8').write(s)
URLS = [(u, UPD) for u in urls]
print('konekta: %d pages' % len(urls))
