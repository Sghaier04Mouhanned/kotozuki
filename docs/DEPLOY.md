# Putting the website online

From nothing to the beta at `https://kotozuki.com`, then automatic updates: every green CI run
on `main` updates the server by itself. About two hours the first time, mostly waiting for DNS.
Steps marked **You** need your accounts or money; the rest are commands to copy.

Replace `kotozuki.com` with the domain you buy, and `SERVER` with the server's IP address.

## 1. Accounts and the domain (You)

1. **Domain.** Buy `kotozuki.com` at any registrar. Keep its DNS settings page open.
2. **Server.** At [Hetzner Cloud](https://console.hetzner.cloud), create a project and a server:
   - location Falkenstein or Nuremberg (Germany, as the privacy policy says);
   - image **Ubuntu 24.04**;
   - type **x86** (shared vCPU) with **4 vCPU and 8 GB RAM**. Not Arm: the voice engine's image
     is x86 only;
   - add your SSH key (create one with `ssh-keygen -t ed25519` if you have none); no password;
   - optionally a Hetzner firewall allowing TCP 22, 80, 443 and UDP 443.
3. **DNS.** At the registrar, add an `A` record for `kotozuki.com` pointing to the server's IPv4
   address (and an `AAAA` record to its IPv6 address). Caddy can only get the HTTPS certificate
   once this works: `nslookup kotozuki.com` shows the address.
4. **Email.** At [Resend](https://resend.com), add the domain `kotozuki.com`, choose the EU
   region (Ireland), and add the DNS records it shows (DKIM, SPF, and the MX record of the
   `send` subdomain) at the registrar. Wait until Resend says **Verified**. In the domain's
   settings, turn **click tracking and open tracking off**: click tracking would route every
   sign-in link through Resend. Create an API key with **sending access** to that domain only.
5. **Backups.** At [Backblaze](https://www.backblaze.com/cloud-storage), create a B2 account in
   the **EU Central** region, a **private** bucket (say `kotozuki-backups`), set its lifecycle to
   **Keep only the last version**, and create an application key for that bucket only (read and
   write). Note the bucket's S3 endpoint (like `s3.eu-central-003.backblazeb2.com`).
6. **Password manager.** Save there: a new long random `RESTIC_PASSWORD`, the Backblaze key, the
   Resend key and the Gemini key. The backups can't be read without `RESTIC_PASSWORD`.

## 2. Prepare the server (once)

From the project folder on this computer:

```bash
scp deploy/setup-server.sh root@SERVER:
ssh root@SERVER bash setup-server.sh
```

It installs Docker and automatic security updates, turns on the firewall (SSH, HTTP, HTTPS),
adds swap, turns off password sign-in over SSH, and creates the user `deploy` with the folder
`~/kotozuki`. From now on, sign in as `deploy@SERVER`.

## 3. Settings, data and the first start

1. Copy the Compose setup and write the server's `.env` (**You**: the values are yours):

   ```bash
   scp -r docker-compose.yml deploy deploy@SERVER:kotozuki/
   ssh deploy@SERVER
   nano kotozuki/.env
   ```

   ```
   DOMAIN=kotozuki.com
   GEMINI_API_KEY=...
   RESEND_API_KEY=...
   ERROR_ALERT_EMAIL=<your own address, for error alerts>
   RESTIC_REPOSITORY=s3:https://s3.eu-central-003.backblazeb2.com/kotozuki-backups
   RESTIC_PASSWORD=...
   AWS_ACCESS_KEY_ID=<Backblaze key ID>
   AWS_SECRET_ACCESS_KEY=<Backblaze application key>
   ```

   Then `chmod 600 kotozuki/.env`.

2. Copy the dictionaries, kanji data and recordings (they aren't in the image), from this
   computer:

   ```bash
   scp -r data/dict data/kanjivg data/audio deploy@SERVER:kotozuki/data/
   ```

3. Start it. The image is private (GitHub keeps it private when the repository becomes public),
   so the server needs a GitHub token that can read packages (GitHub → Settings → Developer settings → Personal access tokens → classic, scope
   `read:packages`):

   ```bash
   ssh deploy@SERVER
   docker login ghcr.io -u Sghaier04Mouhanned
   bash kotozuki/deploy/deploy.sh latest
   docker logout ghcr.io
   ```

   The first start downloads the voice engine (a few GB) and takes a few minutes. It ends with
   `Deployed latest.` and the health report.

4. Optional, for Firefox's microphone buttons:
   `cd kotozuki && docker compose exec app python -m app.speech download`.

## 4. Check it

```bash
bash deploy/smoke.sh https://kotozuki.com
```

All checks should pass. Then in a browser, on a computer and a phone:

- `https://kotozuki.com` shows the landing page with a padlock.
- Sign in with your own address: the email arrives within a minute, the link signs you in.
- Answer "About you", study a kana lesson, hear its audio, ask Sensei something, try Talk.
- Account → Download my data gives a file; sign out and in again.
- `https://kotozuki.com/api/health`: `"status": "ok"` or `"degraded"` only for parts you chose
  to leave out (for example Whisper), with `"email"` and, after the first backup, `"backup"` ok.
- `docker compose logs backup` (in `~/kotozuki`): the first backup and the restore drill passed.

Day to day, in `~/kotozuki`:

- `docker compose exec app python -m app.errors` lists what went wrong, most frequent first
  (`--show <number>` for the details). New errors are also emailed to `ERROR_ALERT_EMAIL`.
- `docker compose logs --since 1h app` shows the last hour of requests, one JSON line each;
  `docker compose logs app | grep '"level": "error"'` only the errors. Logs and error reports are
  deleted after at most 30 days, as the privacy policy says.

Make yourself Plus to test without limits: `docker compose exec app python -m app.membership plus you@example.com`.

## 5. Automatic updates (CD)

Once this is set, each green CI run on `main` copies `docker-compose.yml` and `deploy/` to the
server, runs `deploy/deploy.sh sha-<commit>` (it goes back to the previous version by itself if
the new one isn't healthy), and runs the smoke test against the live site. The server pulls the
image with the run's own short-lived token, so no GitHub token stays on the server.

1. Make a key for GitHub to sign in to the server with, on this computer:

   ```bash
   ssh-keygen -t ed25519 -N "" -C kotozuki-deploy -f kotozuki-deploy
   ssh-copy-id -i kotozuki-deploy.pub deploy@SERVER
   ssh-keyscan -t ed25519 SERVER > known_hosts
   ```

   Check that the fingerprint `ssh-keygen -lf known_hosts` shows is the one you saw when you
   first signed in to the server.

2. Give them to the repository (**You**):

   ```bash
   gh secret set DEPLOY_SSH_KEY < kotozuki-deploy
   gh variable set DEPLOY_KNOWN_HOSTS < known_hosts
   gh variable set DEPLOY_USER --body deploy
   gh variable set SITE_URL --body https://kotozuki.com
   gh variable set DEPLOY_HOST --body SERVER
   ```

   `DEPLOY_HOST` switches the deploy on, so set it last. Then delete `kotozuki-deploy`,
   `kotozuki-deploy.pub` and `known_hosts` from this computer.

3. The next push to `main` shows a **Deploy to the website** job in Actions, and the
   `production` environment on the repository's page links to the site. Under Settings →
   Environments → production you can require your approval before each deploy.

Going back by hand to an earlier version: `bash kotozuki/deploy/deploy.sh sha-<7 characters>`
(after `docker login ghcr.io`, as the image is private). Images of the last week stay
on the server.

## 6. Selling Plus with Polar (You)

Do it in Polar's **sandbox** first (test cards, no real money), then again for real.

1. At [sandbox.polar.sh](https://sandbox.polar.sh), create an organization. In Products, create two
   recurring products: **Kotozuki Plus monthly** at $9 a month and **Kotozuki Plus yearly** at $90
   a year (the prices in `app/membership.py`). Copy each product's ID.
2. Settings → Developers: create an **organization access token** that can write checkouts,
   customer sessions and subscriptions.
3. Settings → Webhooks: add the endpoint `https://kotozuki.com/api/billing/webhook` (exactly this,
   no trailing slash: Polar doesn't follow redirects), with the subscription events (created,
   active, updated, canceled, uncanceled, revoked, past due). Copy its secret (`whsec_…`).
4. In the server's `.env`:

   ```
   POLAR_ACCESS_TOKEN=polar_oat_...
   POLAR_WEBHOOK_SECRET=whsec_...
   POLAR_PRODUCT_MONTH=<monthly product ID>
   POLAR_PRODUCT_YEAR=<yearly product ID>
   POLAR_SANDBOX=1
   ```

   then `bash kotozuki/deploy/deploy.sh` (it restarts the app with the new settings).
5. Try it with a second address of yours: on the account page choose Monthly, pay with Polar's
   test card, come back: the page says Plus is on. Then **Manage subscription** → cancel (Plus
   stays until the end of the month), and finally delete that account: Polar's dashboard shows the
   subscription revoked.
6. For real: in [polar.sh](https://polar.sh), set up payouts (check that Polar pays out to
   Tunisia, or to the account you use), then repeat steps 1 to 4 there and remove `POLAR_SANDBOX`.
   Refunds (14 days after the first payment, as the terms say) are made in Polar's dashboard.

## 7. Before inviting anyone (You)

- Fill in the remaining `[TO FILL: …]` in `app/legal/privacy.md` and `app/legal/terms.md`:
  your name (or company), postal address, contact email, the date they take effect and the
  court's city. The pages say "Draft" until none is left. Push, and CD publishes them.
- Turn on billing for the Gemini key, with a budget alert.
- Do the first monthly restore rehearsal from [RESTORE.md](RESTORE.md).
- Check `https://kotozuki.com/api/health`: `"payments"` is ok once Polar is set up.

## 8. Search engines (You, once the site is public)

The public kanji, word and grammar pages (`/kanji`, `/words`, `/grammar`) are listed in
`https://kotozuki.com/sitemap.xml` (about 10,000 pages), and `robots.txt` points to it. Search
engines find it by themselves in time; telling them makes it days instead of weeks:

1. [Google Search Console](https://search.google.com/search-console): add a **Domain** property
   for `kotozuki.com`, prove it with the TXT record it gives you (at your domain registrar), then
   **Sitemaps** → submit `sitemap.xml`.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): **Import from Google Search Console**
   (it also covers DuckDuckGo and Yahoo, which use Bing's index).

Do it when you are ready for visitors (the launch, Day 21). `TUTOR_PUBLIC_URL` must be the real address, since the
sitemap and every page's canonical address are built from it.
