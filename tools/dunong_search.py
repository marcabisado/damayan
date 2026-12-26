"""The Dunong search button: a 🔍 "Hanap" link at the right end of the Dunong bar that
opens dunong.org/hanap/, one search across every Dunong site.

It goes inside the bar (<!-- dunong-bar --> … <!-- /dunong-bar -->), marked with
<!-- dunong-search --> comments, so running it again replaces it without duplicates.
It carries a Tagalog "Hanap" and an English "Search" link; the page's language switch decides which shows,
and the English one opens the English search (dunong.org/hanap/?l=en).

Left out on purpose (apps people use live or full-screen, where search only gets in the way):
  - Worship Service Suite: Awitan /songs/, Awitan Presenter /presenter/, Pangaral /sermon-slides/,
    Takda /scheduler/, and the service-day tools Tunog /sound/ and Sunday Test /sunday-test/
  - Raffle Draw /raffle/ (the stage screen) and Register /register/ (the form people fill in)
  - Laro game screens (/play/, /r/, /remote/) and Basa's Bihasa reading app for kids (/bihasa/)
  - Akay, Damayan's wake page app (/akay/, /p/, /gumawa/, /admin/, /mod/, 404.html)

The same file lives in every strand repo. Change it in one, copy it to the others.

Use:  python3 dunong_search.py <site-root> <site>
      site = balita | basa | agapay | laro | bantay | asenso | presyo | damayan
"""
import os, re, sys

START, END = "<!-- dunong-search -->", "<!-- /dunong-search -->"
BAR_END = "</div></nav><!-- /dunong-bar -->"

SKIP = {
    "agapay":  ("songs/", "presenter/", "sermon-slides/", "scheduler/", "sound/", "sunday-test/", "raffle/", "register/"),
    "laro":    ("r/", "remote/"),
    "basa":    ("bihasa/",),
    "damayan": ("akay/", "p/", "gumawa/", "admin/", "mod/", "konekta/app/", "404.html"),
}
SKIP_ANY = ("/play/",)
SKIP_DIRS = ("tools", "tests", "worker", "scripts", "node_modules", "data", "kit")

CSS = (".dbar-q{margin-left:auto;gap:6px!important;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.12);"
       "font-weight:600;font-size:14.5px}.dbar-q:hover{background:rgba(255,255,255,.22);text-decoration:none!important}"
       ".dbar-q svg{width:17px;height:17px;display:block}"
       "@media(max-width:380px){.dbar-q span{display:none}.dbar-q{padding:6px 8px}}"
       # Two links, Tagalog and English; the page's own language switch decides which one shows.
       # Sites mark English on <html> with data-l="en" (Asenso, Presyo, Damayan), data-lang="en" (Laro) or lang="en".
       ".dbar-q.q-en{display:none!important}"
       "html[data-l=en] .dbar-q.q-tl,html[data-lang=en] .dbar-q.q-tl,html[lang^=en]:not([data-l=tl]):not([data-lang=tl]) .dbar-q.q-tl{display:none!important}"
       "html[data-l=en] .dbar-q.q-en,html[data-lang=en] .dbar-q.q-en,html[lang^=en]:not([data-l=tl]):not([data-lang=tl]) .dbar-q.q-en{display:inline-flex!important}")

ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/>'
        '<path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>')


def block(lang, site):
    if site == "agapay":   # Agapay pages switch language on the page (data-tl swaps the text)
        # it opens the English search when the page shows English (the label then reads "Search")
        return (f'{START}<style>{CSS}</style><a class="dbar-q" href="https://dunong.org/hanap/" aria-label="Search all of Dunong" '
                f'onclick="this.href=\'https://dunong.org/hanap/\'+(this.textContent.trim()===\'Search\'?\'?l=en\':\'\')">'
                f'{ICON}<span data-tl="Hanap">Search</span></a>{END}')
    return (f'{START}<style>{CSS}</style>'
            f'<a class="dbar-q q-tl" href="https://dunong.org/hanap/" aria-label="Hanapin sa buong Dunong" lang="fil">{ICON}<span>Hanap</span></a>'
            f'<a class="dbar-q q-en" href="https://dunong.org/hanap/?l=en" aria-label="Search all of Dunong" lang="en">{ICON}<span>Search</span></a>{END}')


def page_lang(html):
    m = re.search(r'<html[^>]*\blang="([^"]+)"', html)
    return "en" if m and m.group(1).lower().startswith("en") else "tl"


def skipped(rel, site):
    if rel is None:
        return False
    rel = rel.replace(os.sep, "/").lstrip("/")
    return any(rel.startswith(p) for p in SKIP.get(site, ())) or any(p in "/" + rel for p in SKIP_ANY)


def apply(html, site, rel=None):
    """Return html with the search link placed in the Dunong bar (or removed on skipped pages)."""
    html = re.sub(re.escape(START) + r".*?" + re.escape(END), "", html, flags=re.S)
    i = html.find(BAR_END)
    if i < 0 or skipped(rel, site):
        return html
    return html[:i] + block(page_lang(html), site) + html[i:]


def apply_all(root, site):
    n = 0
    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if not d.startswith(".") and d not in SKIP_DIRS]
        for fn in fns:
            if not fn.endswith(".html"):
                continue
            p = os.path.join(dp, fn)
            with open(p, encoding="utf-8") as f:
                old = f.read()
            new = apply(old, site, os.path.relpath(p, root))
            if new != old:
                with open(p, "w", encoding="utf-8") as f:
                    f.write(new)
                n += 1
    return n


if __name__ == "__main__":
    root, site = sys.argv[1], sys.argv[2]
    print(f"dunong search button: {apply_all(root, site)} pages updated")
