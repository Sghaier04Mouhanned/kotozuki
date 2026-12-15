# Security

Kotozuki's website holds learners' accounts, study history and Sensei conversations, and Plus
is paid for. If you find a way to read someone else's data, sign in as someone else, get Plus
without paying or run up someone's costs, please tell us privately first.

## How to report

Use GitHub's private reporting: the repository's **Security** tab, then **Report a
vulnerability**. Only the maintainer sees it. Please don't open a public issue or pull request
for a security problem, and don't post it anywhere until it is fixed.

Say what you found, how to see it (steps, requests, a short script) and what someone could do
with it. You'll get an answer within 7 days, and we'll keep you told until it is fixed. If you
want, you'll be thanked by name in the fix's notes.

## What to look at

- the website edition: sign-in links and codes, sessions, the account page, one learner's data
  reaching another, the payment webhook, the rate limits and daily allowances
- the local edition: a web page in your browser reaching the app on your own computer
  (`app/security.py`)
- the deployment files in `deploy/`, `Dockerfile` and `docker-compose.yml`

## Please don't

- touch other people's accounts or data: test with accounts of your own
- slow the website down for others (no load or denial-of-service tests), or send it spam
- try to trick the people behind it, or the services it uses (Google, Resend, Polar, Hetzner,
  Backblaze); report problems in those services to them

Research done in good faith within these lines is welcome, and we won't take action against it.

## Supported versions

Only the current code on `main`, which is what the website runs. The local edition is updated
by pulling the repository.
