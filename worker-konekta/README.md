# Konekta API (Cloudflare Worker + D1 + R2)

Set up once in the Cloudflare dashboard, in the same account as dunong.org. About 15 minutes, the same way as Akay's. Konekta has its own Worker, database and buckets, so a problem in one never touches the other.

## 1. Storage

1. **D1:** Storage & Databases › D1 SQL Database › Create › name `konekta`. The tables are made on the first request.
2. **R2:** R2 Object Storage › Create bucket › `konekta-photos`. Keep it private.
3. **R2:** Create bucket › `konekta-backup`.

## 2. The Worker

1. Workers & Pages › Create › Worker › name `konekta-api` › Deploy. Then **Edit code**, replace everything with `worker.js`, Deploy.
2. **Bindings** (Settings › Bindings › Add):
   - D1 database, name `DB`, database `konekta`
   - R2 bucket, name `IMG`, bucket `konekta-photos`
   - R2 bucket, name `BACKUP`, bucket `konekta-backup`
3. **Secrets** (Settings › Variables and Secrets › Add, type Secret). Make each one long and random:
   - `CREATE_CODE`: needed to start a new family tree while the app is closed to the public
   - `BACKUP_KEY`: for running or listing backups
   - `MOD_KEY`: for the totals and for removing a family
4. **Cron trigger** (Settings › Triggers): `0 19 * * *` (3 AM Manila).
5. **Custom domain** (Settings › Domains & Routes): `konekta-api.dunong.org`. Wait for Active.
6. **Check:** https://konekta-api.dunong.org/api/status answers `{"open":false}`.

Do **not** add a variable named `DEV`. It is only for testing on a computer.

## 3. Start

The website is already live with the rest of Damayan at https://damayan.dunong.org/konekta/. Once step 2 answers, open https://damayan.dunong.org/konekta/app/#new and make your family tree with the `CREATE_CODE`. **Save the recovery code it shows.**

If the API gets another address, change `konekta/assets/config.js`.

## Opening it to everyone

Set the plain variable `OPEN` to `1`. People can then start a family without a code (10 a day per internet address). Before that, consider a Turnstile check like Akay's. Also swap the two buttons in `tools/konekta_pages.py` so making a tree comes first, and take the testing note off the card in `index.html`.

## Looking after it

- **Totals:** `curl -H "Authorization: Bearer MOD_KEY" https://konekta-api.dunong.org/api/mod`. Counts only, no names.
- **Remove a family:** `curl -X POST -H "Authorization: Bearer MOD_KEY" -d '{"delete":1}' https://konekta-api.dunong.org/api/mod/FAMILY_ID`
- **Backup now:** `curl -X POST -H "Authorization: Bearer BACKUP_KEY" https://konekta-api.dunong.org/api/backup/run`
- Backups run nightly into `konekta-backup`, one JSON-lines file per table, for 35 days. Photos are not in them.
- **Restoring is by hand** (load the JSON lines back into D1). There is no restore button yet.

## How access works

- Each member has a random key. Only its SHA-256 hash is stored. The key is in the link after `#`, which browsers do not send to servers, and the app removes it from the address bar.
- The invitation link only lets someone ask to join. The organizer accepts them, unless that is turned off.
- Photo addresses are long and random but need no key, so someone who was already sent a photo's exact address can open it until the photo is deleted.
- If an organizer loses both the phone and the recovery code, another organizer can help. If there is none, access cannot be restored from the app, so families should have two organizers.

## Testing on a computer

```
cd worker-konekta && npx wrangler dev --local --port 8787
python3 -m http.server 8788          # in the repo root, second terminal
node tests/konekta/core.test.js && node tests/konekta/api.test.mjs && python3 tests/konekta/e2e.py
```

The limits count per day, so delete `.wrangler/` if the tests start answering `limit`.
