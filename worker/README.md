# Akay API (Dunong Damayan) — Cloudflare Worker + D1 + R2

Everything the pages share (the wake page, schedule, condolence messages, "I sent" notices, reports) lives in one small Worker with a D1 database and an R2 bucket for photos. The app never holds money: the family's own GCash/Maya QR image is shown as uploaded, and mourners pay inside their own wallet app.

Setup in the Cloudflare dashboard (same account as dunong.org and songs-api), about 20 minutes. Do the steps in this order so nothing is broken in between.

## 1. Database and buckets

1. **D1:** Storage & Databases › D1 SQL Database › Create › name `damayan`. (Tables are created on the first request; no SQL to run.)
2. **R2 for photos:** R2 Object Storage › Create bucket › `damayan-photos`. Keep it private (the Worker serves the images at `/img/…`).
3. **R2 for backups:** Create bucket › `damayan-backup`.

## 2. The Worker

1. Workers & Pages › Create › Worker › name `damayan-api` › Deploy the hello-world, then **Edit code** › paste the whole of `worker.js` › Deploy.
2. **Bindings** (Worker › Settings › Bindings › Add):
   - D1 database, variable name `DB`, database `damayan`
   - R2 bucket, variable name `IMG`, bucket `damayan-photos`
   - R2 bucket, variable name `BACKUP`, bucket `damayan-backup`
3. **Variables and secrets** (Settings › Variables and Secrets):
   - Secret `MOD_KEY`: a long random string. This opens the moderator page (damayan.dunong.org/mod/). Keep it only on your own devices.
   - Secret `BACKUP_KEY`: a long random string, for listing or running backups by curl.
   - Secret `TURNSTILE_SECRET`: from step 4 (optional, but do it).
   - Variable `SITE` = `https://damayan.dunong.org`
4. **Cron trigger** (Settings › Triggers › Cron Triggers): `0 19 * * *` (3 AM Manila). Each night it releases 48-hour duplicate holds, turns week-old wakes into memorial pages, and copies the database to `damayan-backup`.
5. **Custom domain** (Settings › Domains & Routes › Add › Custom domain): `damayan-api.dunong.org`. Wait until it shows Active.
6. Check: open https://damayan-api.dunong.org/api/stats — it should answer `{"n":0,...}`.

## 3. The website (GitHub Pages) and DNS

1. Repo `marcabisado/damayan` › Settings › Pages › Source: Deploy from branch `main`, folder `/ (root)`. Custom domain: `damayan.dunong.org`. GitHub will say the domain is "not eligible for HTTPS": that is expected, because the record is proxied and Cloudflare provides the HTTPS certificate. Leave **Enforce HTTPS** unchecked.
2. Cloudflare › dunong.org › DNS › Add record: **CNAME** `damayan` → `marcabisado.github.io`, **Proxied (orange cloud) ON**. (Proxied is needed for step 4.) In Cloudflare › SSL/TLS, the mode must be **Full**, not "Full (strict)" (strict gives error 526 with GitHub Pages), and turn on **Edge Certificates › Always Use HTTPS**.
3. Open https://damayan.dunong.org/ — the homepage should load. Make a test page at /gumawa/ to confirm the API works (then delete it from its admin link).

## 4. Link previews on Messenger (Worker route on the site)

This makes a shared link show the deceased's photo and name in Messenger and Facebook.

1. Worker `damayan-api` › Settings › Domains & Routes › Add › **Route**: `damayan.dunong.org/p/*`, zone `dunong.org`.
2. Test: paste a page link into a Messenger chat to yourself; the preview should show the name and photo.

Without this route the pages still work (GitHub Pages serves `404.html`, which is the same page), only the preview is generic.

## 5. Turnstile (bot check, free)

1. Cloudflare › Turnstile › Add widget: name `Damayan`, hostnames `damayan.dunong.org`, widget mode **Managed** (or Invisible). Copy the **site key** and **secret key**.
2. Put the secret into the Worker as secret `TURNSTILE_SECRET` (step 2.3) and deploy.
3. Put the site key into `assets/config.js` (`turnstile: '…'`) in the repo and push.

Until both are set, the forms work without a bot check (the Worker skips it when `TURNSTILE_SECRET` is empty).

## 6. Moderator page

Open https://damayan.dunong.org/mod/ and enter `MOD_KEY`. It lists duplicate pages whose QR is on hold, reported pages (auto-hidden at 3 reports), and lets you release a QR, hide/unhide, clear reports, set a **Verified by** badge (church or barangay name), or delete a page.

## Duplicate and scam checks

Every new page, and every new photo or QR, is compared with earlier pages. A match puts the newer page's QR on hold and shows the earlier family a one-tap alert ("Oo, amin din ito" / "Hindi namin ito").

| Signal | What matches | Hold releases |
|---|---|---|
| Name | same first name and surname after removing titles, Jr/Sr, middle names and spelling variants (k/c, ph/f, z/s, "de la"/"dela", "Ma."), death date within 3 days | by itself after 48 h if nobody objects |
| Place | map pins within 200 m, a shared first name or surname, death date within 3 days | after 48 h |
| Photo | same photo, even resized, recompressed or lightly cropped (64-bit fingerprint made on the phone) | only by the earlier family or the moderator |
| QR | the same GCash/Maya account already on another person's page (the earlier page is also put in the moderator's report list) | only by the earlier family or the moderator |
| Unreadable QR | the QR could not be read, so it cannot be checked | moderator, or upload a clearer QR |

Mourners' phones read the QR again on the public page and compare it with the record; if it does not match, the page shows a red "Huwag munang magpadala" warning.

**Limits, honestly:** the photo and QR fingerprints are computed on the uploader's phone. Someone who edits the app's code could send false fingerprints; the QR one is then caught by the mourners' own phones (mismatch warning), the photo one is not. A scammer who uses an original photo, a different name and a fresh QR is not caught by any check; the "official source" line and the report button are the defense there.

## When a family loses both the admin link and the PIN

1. The family fills in **"Humingi ng tulong"** on damayan.dunong.org/admin/ (page link, their name, Messenger or phone).
2. It appears at the top of the moderator page with a checklist.
3. **Contact them only through the Facebook account or number already on the page.** Never through a number or account the requester gives you. If the page shows that the contact was changed in the last 7 days, be extra careful and ask the church or barangay to vouch.
4. Ask two or three things only the family knows (the page shows the answers to you): the full name on the GCash/Maya QR, roughly how many entries are in the abuloy log, when the page was made and by whom. If the page is verified, you can also ask the verifier.
5. When satisfied, tap **"Nakumpirma: gumawa ng bagong link at PIN"**, then copy the message and send it through that same channel. The old link stops working, the family sees a "palitan ang PIN" banner, and the QR, contact number and delete stay frozen for 24 hours.
6. If they still know the PIN and are only locked out, use **"I-unlock lang"** instead.

Never ask for their PIN, password or OTP.

## Backups

- Nightly, by the cron trigger, into `damayan-backup/backups/YYYY-MM-DD/HHMM/` (one JSONL file per table); the last 35 runs are kept.
- Run one now: `curl -X POST -H "Authorization: Bearer BACKUP_KEY" https://damayan-api.dunong.org/api/backup/run`
- List: `curl -H "Authorization: Bearer BACKUP_KEY" https://damayan-api.dunong.org/api/backup`
- Photos in `damayan-photos` are not copied (R2 itself is durable); a deleted page's images are deleted immediately.

## Limits (free plan, December 2026)

Workers: 100,000 requests a day. D1: 5 million row reads and 100,000 row writes a day. R2: 10 GB storage, 1 million writes a month. One wake page opened by 300 people a day is roughly 1,000 requests; the free plan covers a few hundred active wakes. If Damayan grows past that, the Workers Paid plan ($5 a month) removes the request cap.

## Local testing

`npx wrangler dev --local` inside this folder runs the Worker with a local D1/R2. Point `assets/config.js` at `http://127.0.0.1:8787` while testing. `wrangler.toml` is only for this; the dashboard setup above is what production uses.

## Privacy choices built in

Only hashes of the admin token and PIN are stored. Pages are `noindex` and have unguessable slugs. Amounts and reference numbers are never in the public response. Deleting a page wipes its images and rows the same day; backups age out after 35 days. No analytics beacon on wake or admin pages.
