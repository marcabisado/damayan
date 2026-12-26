"""The Dunong follow strip: a slim band under the Dunong bar that invites visitors
to follow Dunong's social media channels (Facebook, YouTube, TikTok, Instagram,
and on Agapay the pastors' Facebook group).

The channels and their wording live in ONE place: https://dunong.org/assets/follow.js
(dunong-hub repo, assets/follow.js). Change a link there and every site picks it up;
no rebuild needed. This script only places the small holder on each page.

The holder already shows the Facebook invite, so the page looks right even before
follow.js loads, and its height is fixed so nothing below it jumps.

Where it goes: right after <!-- /dunong-bar --> on strand sites, and right after the
first </header> on dunong.org. Marked with <!-- dunong-follow --> comments, so running
it again replaces it without duplicates.

Left out on purpose:
  - Worship Service Suite apps (Awitan /songs/, Awitan Presenter /presenter/, Pangaral /sermon-slides/)
  - Akay (Damayan's Burol & Abuloy app: /akay/, /p/, /gumawa/, /admin/, /mod/, and 404.html, a copy of /p/)
  - the private posting Kit on dunong.org (/kit/)
  - Balitang Panalo, which has its own social channels

The same file lives in every strand repo. Change it in one, copy it to the others.

Use:  python3 dunong_follow.py <site-root> <site>
      site = dunong | basa | agapay | laro | bantay | asenso | presyo | damayan
"""
import os, re, sys

START, END = "<!-- dunong-follow -->", "<!-- /dunong-follow -->"
BAR_END = "<!-- /dunong-bar -->"

SKIP = {
    "agapay":  ("songs/", "presenter/", "sermon-slides/"),
    "damayan": ("akay/", "p/", "gumawa/", "admin/", "mod/", "konekta/app/", "404.html"),
    "dunong":  ("kit/",),
}
SKIP_DIRS = ("tools", "tests", "worker", "scripts", "node_modules", "data")

FB = "https://www.facebook.com/profile.php?id=61597358663423"
JS = "https://dunong.org/assets/follow.js"

CSS = (".dfol{display:block;width:100%;box-sizing:border-box;height:44px;overflow:hidden;background:#e6f7f5;"
       "border-bottom:1px solid #c4e9e3;color:#14386c;font:500 14.5px/1.2 Outfit,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;"
       "padding:0 max(5vw,16px);position:relative;z-index:4;flex:none;text-align:left}"
       ".dfol[hidden]{display:none!important}"
       ".dfol-in{max-width:1180px;height:44px;margin:0 auto;display:flex;align-items:center;gap:6px}"
       ".dfol-v{flex:1;min-width:0;height:44px;position:relative;touch-action:pan-y}"
       ".dfol-a{position:absolute;inset:0;display:flex;align-items:center;gap:10px;color:#14386c!important;text-decoration:none!important;"
       "transition:opacity .45s ease,transform .45s ease}"
       ".dfol-a[aria-hidden=true]{opacity:0;transform:translateY(8px);pointer-events:none;visibility:hidden}"
       ".dfol-a:focus-visible{outline:2px solid #14386c;outline-offset:-2px;border-radius:6px}"
       ".dfol-ic{flex:none;width:26px;height:26px;display:block}"
       ".dfol-t,.dfol-s{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dfol-s{display:none}"
       ".dfol-b{flex:none;margin-left:auto;background:#14386c;color:#fff;font-weight:700;font-size:13px;padding:6px 12px;border-radius:999px}"
       ".dfol-a:hover .dfol-b{background:#0e2a52}"
       ".dfol-n,.dfol-x{flex:none;width:32px;height:32px;border:0;background:none;color:#14386c;font:400 22px/1 system-ui,sans-serif;"
       "cursor:pointer;border-radius:50%;padding:0;opacity:.65}"
       ".dfol-n:hover,.dfol-x:hover{opacity:1;background:rgba(20,56,108,.08)}"
       ".dfol-n:focus-visible,.dfol-x:focus-visible{outline:2px solid #14386c;opacity:1}"
       ".dfol-n[hidden]{display:none}"
       "@media(max-width:600px){.dfol{font-size:14px;padding:0 6px 0 12px}.dfol-t{display:none}.dfol-s{display:block}.dfol-b{padding:6px 10px}}"
       "@media(prefers-reduced-motion:reduce){.dfol-a{transition:none}}"
       "@media print{.dfol{display:none!important}}")

FB_ICON = ('<svg class="dfol-ic" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="7" fill="#1877f2"/>'
           '<path d="M14.3 21v-6.6h2.2l.4-2.6h-2.6v-1.6c0-.8.3-1.3 1.4-1.3h1.3V6.6a17 17 0 0 0-2-.1c-2 0-3.3 1.2-3.3 3.4v1.9H9.5v2.6h2.2V21z" fill="#fff"/></svg>')

# What the page shows before follow.js loads (and if it never does): the Facebook invite.
TEXT = {
    "tl": ("Sundan ang Dunong sa Facebook: bagong libreng tools at tips araw-araw", "Sundan kami sa Facebook", "I-follow", "Sundan ang Dunong", "Isara", "Susunod"),
    "en": ("Follow Dunong on Facebook for new free tools and tips every day", "Follow us on Facebook", "Follow", "Follow Dunong", "Close", "Next"),
}

# Hides the strip before the page is drawn when the visitor closed it in the last 7 days,
# so returning visitors never see it pop in and out. The close button works even without follow.js.
INLINE_JS = ("(function(){var d=document.getElementById('dfol');if(!d)return;"
             "try{if(+localStorage.getItem('dfol-x')>Date.now()){d.hidden=true;return}}catch(e){}"
             "d.querySelector('.dfol-x').onclick=function(){d.hidden=true;"
             "try{localStorage.setItem('dfol-x',Date.now()+6048e5)}catch(e){}}})();")


def block(site, lang):
    t, s, b, label, close, nxt = TEXT[lang]
    return (f'{START}<div class="dfol" id="dfol" data-site="{site}" role="region" aria-label="{label}"><style>{CSS}</style>'
            f'<div class="dfol-in"><div class="dfol-v">'
            f'<a class="dfol-a" href="{FB}" target="_blank" rel="noopener" data-k="fb">{FB_ICON}'
            f'<span class="dfol-t">{t}</span><span class="dfol-s">{s}</span><span class="dfol-b">{b}</span></a>'
            f'</div><button class="dfol-n" type="button" aria-label="{nxt}" hidden>›</button>'
            f'<button class="dfol-x" type="button" aria-label="{close}">×</button></div></div>'
            f'<script>{INLINE_JS}</script><script src="{JS}" defer></script>{END}')


def page_lang(html):
    m = re.search(r'<html[^>]*\blang="([^"]+)"', html)
    return "en" if m and m.group(1).lower().startswith("en") else "tl"


def skipped(rel, site):
    rel = rel.replace(os.sep, "/").lstrip("/")
    return any(rel.startswith(p) for p in SKIP.get(site, ()))


def apply(html, site, rel=""):
    """Return html with the follow strip placed (or refreshed, or removed on skipped pages)."""
    html = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\n?", "", html, flags=re.S)
    if skipped(rel, site) or 'http-equiv="refresh"' in html:
        return html
    if site == "dunong":
        b = re.search(r"<body\b[^>]*>", html, re.I)
        i = html.find("</header>", b.end()) if b else -1
        if i < 0:
            return html
        at = i + len("</header>")
    else:
        i = html.find(BAR_END)
        if i < 0:
            return html
        at = i + len(BAR_END)
    return html[:at] + "\n" + block(site, page_lang(html)) + "\n" + html[at:].lstrip("\n")


def apply_all(root, site):
    n = 0
    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if not d.startswith(".") and d not in SKIP_DIRS]
        for fn in fns:
            if not fn.endswith(".html"):
                continue
            p = os.path.join(dp, fn)
            rel = os.path.relpath(p, root)
            with open(p, encoding="utf-8") as f:
                old = f.read()
            new = apply(old, site, rel)
            if new != old:
                with open(p, "w", encoding="utf-8") as f:
                    f.write(new)
                n += 1
    return n


if __name__ == "__main__":
    root, site = sys.argv[1], sys.argv[2]
    print(f"dunong follow strip: {apply_all(root, site)} pages updated")
