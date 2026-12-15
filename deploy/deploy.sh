#!/usr/bin/env bash
# Update the website on the server to one image of the app, and go back to the previous one if
# it doesn't come up healthy. Run on the server, in the folder holding docker-compose.yml:
#
#   bash deploy/deploy.sh sha-1a2b3c4     the image CI published for that commit (CD does this)
#   bash deploy/deploy.sh latest          the newest image from main
#   bash deploy/deploy.sh                 the image deployed last time (after changing .env)
#
# The tag deployed last is kept in deploy/.deployed, so the next run knows what to go back to.
# The images are private (even with the repository public): sign in first (docker login ghcr.io).
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=${KOTOZUKI_REPO:-ghcr.io/sghaier04mouhanned/kotozuki}
STATE=deploy/.deployed
previous=$(cat "$STATE" 2>/dev/null || true)
tag=${1:-${previous:-latest}}

health() {  # the app's own /api/health, asked from inside its container
	docker compose exec -T app python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=5).read().decode())"
}

start() {
	export KOTOZUKI_IMAGE="$REPO:$1"
	docker compose pull --quiet
	docker compose up -d --remove-orphans --wait --wait-timeout 180
}

check() {  # healthy, and running the commit that was asked for
	local body
	body=$(health) || return 1
	echo "$body"
	case "$1" in
		sha-*) grep -q "\"version\":\"${1#sha-}" <<<"$body" ;;
		*) ! grep -q '"status":"failing"' <<<"$body" ;;
	esac
}

if [ "$(docker info --format '{{.LoggingDriver}}')" != journald ]; then
	echo "Warning: Docker doesn't log to the journal, so logs may be kept longer than the privacy" >&2
	echo "policy's 30 days. deploy/setup-server.sh sets it up." >&2
fi
echo "Deploying $REPO:$tag (before: ${previous:-nothing})"
if start "$tag" && check "$tag"; then
	echo "$tag" >"$STATE"
	docker image prune --all --force --filter "until=168h" >/dev/null  # keep a week of images for going back
	echo "Deployed $tag."
	exit 0
fi

echo "$tag did not come up healthy." >&2
docker compose logs --tail 50 app >&2 || true
if [ -n "$previous" ] && [ "$previous" != "$tag" ]; then
	echo "Going back to $previous." >&2
	start "$previous" && check "$previous" >/dev/null && echo "Back on $previous." >&2
fi
exit 1
