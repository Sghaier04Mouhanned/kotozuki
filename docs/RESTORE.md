# Backups and the restore drill

How the website's data is backed up, how to check the backups work, and how to bring the data
back after a mistake or a lost server. The local app is different: it keeps its own daily copies
in `data/backups` (Settings → Backups).

## What is backed up

Every night after 03:00 UTC, the `backup` service (`app/offsite.py`) copies:

| File | What it holds |
|---|---|
| `data/accounts.db` | learners, sign-in sessions, plans, AI usage records |
| `data/users/<id>.db` | each learner's own database (progress, notes, Sensei chats) |
| `data/secret.key` | the key behind the usage records; without it, daily allowances restart from zero |

The databases are copied with SQLite's backup API, so the copy is consistent while the app keeps
running. restic encrypts the copy with `RESTIC_PASSWORD` before it leaves the server, sends only
what changed since the night before, and then deletes every backup older than **30 days**, the
number the privacy policy promises (`KEEP_DAYS`; a test fails if the two disagree).

Not backed up, because they can be copied again from this computer or downloaded: dictionaries
(`data/dict`, `data/kanjivg`), recordings (`data/audio`), the speech cache and the Whisper model.

## Setting it up (once)

1. Create a bucket with an S3-compatible storage provider. Pick a different company from the
   server's, so one account problem can't take both. Turn off old file versions (on Backblaze B2,
   set the bucket's lifecycle to "Keep only the last version"), or deleted backups would linger
   past 30 days.
2. Create an access key for that bucket only, allowed to read, write and delete.
3. In the server's `.env`:

   ```
   RESTIC_REPOSITORY=s3:https://<the provider's S3 endpoint>/<bucket>
   RESTIC_PASSWORD=<a long random password>
   AWS_ACCESS_KEY_ID=<key id>
   AWS_SECRET_ACCESS_KEY=<secret key>
   ```

4. Save `RESTIC_PASSWORD` and the repository address in your password manager too. If the server
   is lost and the password only lived there, the backups can't be read by anyone, you included.
5. `docker compose up -d`. The first backup runs straight away; then every night.
6. Fill in the backup provider and its country in the privacy policy's list of services.

## Checking the backups

- `https://DOMAIN/api/health` shows `"backup": {"ok": true, "last_success": ...}`. It turns
  `false` (and the status `"degraded"`) when there has been no successful backup for 26 hours.
- `docker compose logs backup` shows each night's result, and once a week the automatic drill.
- `docker compose exec backup python -m app.offsite list` lists the backups in the storage.
- `docker compose exec backup python -m app.offsite run` backs up now.

## The restore drill

The `backup` service runs the drill by itself once a week. You can also run it whenever you like:

```bash
docker compose exec backup python -m app.offsite drill
```

It checks the repository (`restic check`), restores the latest backup into a scratch folder and
checks it: every file is there and identical to what was sent (SHA-256, from the backup's own
`backup.json`), every database passes SQLite's integrity check, and the accounts database opens
with its learners. It ends with `restore drill passed: {...}` or says what is wrong. The scratch
folder is deleted afterwards.

**Once a month, by hand**, do a full rehearsal on this computer, so you know the steps work
without the server. You need the four `RESTIC_*`/`AWS_*` values from your password manager.

1. In PowerShell, in the project folder, with an empty folder that is not `data`:

   ```
   $env:RESTIC_REPOSITORY = "..."; $env:RESTIC_PASSWORD = "..."
   $env:AWS_ACCESS_KEY_ID = "..."; $env:AWS_SECRET_ACCESS_KEY = "..."
   docker run --rm -e RESTIC_REPOSITORY -e RESTIC_PASSWORD -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY `
     -e TUTOR_MODE=cloud -v "${PWD}\rehearsal:/app/data" ghcr.io/sghaier04mouhanned/kotozuki:latest `
     python -m app.offsite restore
   ```

2. It should end with `Restored and checked into /app/data/restore (backup made ...: N learner
   databases, N accounts)`. The numbers should look right for the site.
3. Delete the `rehearsal` folder: it holds learners' data.
4. Write the date and the result in your notes. If anything failed, fix it before the next night.

## Bringing data back

### One learner's database (a bug damaged it, for example)

```bash
docker compose exec backup python -m app.offsite list
docker compose exec backup python -m app.offsite restore --snapshot <ID from the list>
```

This restores into `data/restore/` and checks it; nothing live changes. Then copy only that
learner's file over the live one, with the app stopped:

```bash
docker compose stop app
cp data/restore/users/<id>.db data/users/<id>.db
rm -f data/users/<id>.db-wal data/users/<id>.db-shm
docker compose start app
rm -rf data/restore
```

### Everything (the data folder was lost or damaged)

```bash
docker compose stop app
docker compose run --rm backup python -m app.offsite restore --replace
docker compose start app
```

`--replace` restores the latest backup (or `--snapshot <ID>`), checks it, moves the current
`accounts.db`, `secret.key` and `users/` into `data/before-restore-<time>/` and puts the backup in
their place. Once the site works again, delete that folder.

### A new server (the old one is gone)

1. Set up the new server as in the README (Docker, the repository's `docker-compose.yml` and
   `deploy/`, `.env` with the **same** `RESTIC_*` and `AWS_*` values, `docker login ghcr.io`).
2. `docker compose pull`
3. `docker compose run --rm backup python -m app.offsite restore --replace`
4. Copy `data/dict`, `data/kanjivg` and `data/audio` from this computer, as in the README.
5. Point the domain at the new server, then `docker compose up -d`.
6. Check `https://DOMAIN/api/health`, and sign in to your own account.

Learners keep their progress up to the last night's backup. Sign-in sessions in the backup are
still valid, so most learners stay signed in.
