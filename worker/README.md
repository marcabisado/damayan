# Damayan API (Cloudflare Worker + D1 + R2)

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

1. Repo `marcabisado/damayan` › Settings › Pages › Source: Deploy from branch `main`, folder `/ (root)`. Custom domain: `damayan.dunong.org`. Tick **Enforce HTTPS** once it is verified.
2. Cloudflare › dunong.org › DNS › Add record: **CNAME** `damayan` → `marcabisado.github.io`, **Proxied (orange cloud) ON**. (Proxied is needed for step 4. SSL/TLS mode for dunong.org should be Full; it already is if the other subdomains work.)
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
