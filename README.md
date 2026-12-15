# Dunong Damayan — tulong-tulong sa oras ng pangangailangan

Damayan is the Dunong strand for tools that help Filipino families in hard times. Its first tool is **Akay**, a Burol & Abuloy page.

## Akay — Burol & Abuloy page

Libreng page ng lamay para sa pamilyang Pilipino: schedule ng burol, direksyon, pakikiramay wall, at abuloy na diretso sa GCash o Maya ng pamilya. Walang app, walang account, walang bayad. **Hindi kailanman humahawak ng pera ang Akay.**

Live: https://damayan.dunong.org (Akay at /akay/) · Part of [Dunong](https://dunong.org) and listed on [Dunong Agapay](https://agapay.dunong.org).

## Layout

| Path | What |
|---|---|
| `index.html` | Dunong Damayan strand homepage |
| `akay/` | Akay landing page (Taglish, indexed) |
| `gumawa/` | 5-step wizard to create a page |
| `p/index.html` | Public wake / memorial page (client-rendered; `404.html` is a copy so GitHub Pages serves `/p/<slug>`) |
| `admin/` | Family dashboard (`/admin/#<slug>.<token>` + PIN) and lost-link recovery |
| `mod/` | Moderator page (MOD_KEY) |
| `pangako/` | Privacy and safety promise |
| `guides/` | 7 guides in Tagalog, `guides/en/` in English (built from `tools/guides.py`) |
| `assets/` | `damayan.css`, `damayan.js` (helpers, QR Ph reader, Turnstile), `config.js` (API address, Turnstile site key) |
| `worker/` | Cloudflare Worker API, setup steps in `worker/README.md` |
| `tools/build.py` | Builds guides, sitemap, `404.html`, and inserts the shared Dunong bar/footer |

Run `python3 tools/build.py` after editing a guide or an app page that has the `<!--DBAR-->` / `<!--DFAM-->` markers.

## Phases

- **Phase 1 (this):** public page, schedule and calendar, map, condolence wall, family QR with the account name read from the QR itself, "I sent" notices confirmed by the family, abuloy log with cash entries and thank-you export, anti-scam (creator shown, official-source link, duplicate QR hold with one-tap veto, report button, moderator page, Verified badge), memorial mode, 7 guides.
- **Phase 2:** expense tracker with running "kulang pa" balance, requirements checklist (death certificate, burial permit, DSWD, RA 12309).
- **Phase 3:** volunteer sign-ups (food, nights, chairs/tent), self-service verification requests to church/barangay, pasiyam / 40th day / anniversary reminders.

## License

Made by Dunong. Free to use, copy and embed; keep the visible "Made by Dunong" credit and do not sell it.
