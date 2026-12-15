#!/usr/bin/env bash
# Check the live website from outside, as a visitor would. Sends no email and changes nothing.
#
#   bash deploy/smoke.sh https://kotozuki.com [commit]
#
# With a commit, the site must be running it (CD passes the one it just deployed).
set -uo pipefail
site=${1:?usage: smoke.sh https://DOMAIN [commit]}
site=${site%/}
commit=${2:-}
failures=0

check() {  # check "what" command...
	local what=$1
	shift
	if "$@" >/dev/null 2>&1; then echo "ok    $what"; else echo "FAIL  $what" >&2; failures=$((failures + 1)); fi
}
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$@"; }

health=$(curl -s --max-time 20 "$site/api/health" || true)
echo "health: $health"
check "health answers and nothing essential fails" grep -Eq '"status":"(ok|degraded)"' <<<"$health"
check "it is the website edition" grep -q '"edition":"website"' <<<"$health"
if [ -n "$commit" ]; then
	check "it runs commit ${commit:0:7}" grep -q "\"version\":\"$commit\"" <<<"$health"
fi
check "the page loads" test "$(code "$site/")" = 200
check "the page is Kotozuki" sh -c "curl -s --max-time 20 '$site/' | grep -q Kotozuki"
check "plain http goes to https" sh -c "curl -s -o /dev/null -w '%{redirect_url}' --max-time 20 'http://${site#https://}/' | grep -q '^https://'"
check "HSTS header" sh -c "curl -sI --max-time 20 '$site/' | grep -qi '^strict-transport-security'"
check "landing page data" test "$(code "$site/api/welcome")" = 200
check "privacy policy" test "$(code "$site/api/legal/privacy")" = 200
check "public word pages" test "$(code "$site/words/n5")" = 200
check "public kanji pages (data/dict on the server)" test "$(code "$site/kanji/n5")" = 200
check "public grammar pages" test "$(code "$site/grammar/n5-01")" = 200
check "sitemap lists the site's own address" sh -c "curl -s --max-time 30 '$site/sitemap.xml' | grep -q '<loc>$site/grammar</loc>'"
check "installable: the manifest" sh -c "curl -s --max-time 20 '$site/manifest.webmanifest' | grep -q '\"start_url\": \"/\"'"
check "installable: the offline page's service worker, this version" sh -c "curl -s --max-time 20 '$site/sw.js' | grep -q 'const VERSION = \"${commit:-}'"
check "robots.txt points to the sitemap" sh -c "curl -s --max-time 20 '$site/robots.txt' | grep -qx 'Sitemap: $site/sitemap.xml'"
check "study data needs signing in" test "$(code "$site/api/plan")" = 401
check "API docs are hidden" test "$(code "$site/docs")" = 404
check "cross-site requests are refused" test "$(code -X POST -H 'Origin: https://evil.example' "$site/api/chats")" = 403
check "a malformed address is refused (no email sent)" test "$(code -X POST -H 'Content-Type: application/json' -d '{"email":"not-an-address"}' "$site/api/auth/request")" = 400

if [ "$failures" -gt 0 ]; then
	echo "$failures check(s) failed." >&2
	exit 1
fi
echo "All checks passed."
