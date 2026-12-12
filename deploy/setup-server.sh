#!/usr/bin/env bash
# Prepare a fresh Ubuntu 24.04 server for the website, once, as root (docs/DEPLOY.md):
#
#   scp deploy/setup-server.sh root@SERVER:
#   ssh root@SERVER bash setup-server.sh
#
# Installs Docker and automatic security updates, keeps every log at most 30 days (the system
# journal), opens only SSH, HTTP and HTTPS, adds 2 GB of swap, and creates the user `deploy`
# (allowed to run Docker, signs in with root's SSH keys) with the folder ~/kotozuki/data that the
# app's containers can write to.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl ufw unattended-upgrades fail2ban

# Docker from Docker's own package repository
if ! command -v docker >/dev/null; then
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
	chmod a+r /etc/apt/keyrings/docker.asc
	. /etc/os-release
	echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
		>/etc/apt/sources.list.d/docker.list
	apt-get update -q
	apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
# Container logs go to the system journal, which deletes them after at most 30 days, as the
# privacy policy says: one journal file per day, removed once all of it is 29 days old. Nothing is
# copied to /var/log/syslog, which Ubuntu keeps for about five weeks.
mkdir -p /etc/systemd/journald.conf.d /var/log/journal
cat >/etc/systemd/journald.conf.d/kotozuki.conf <<'CONF'
[Journal]
Storage=persistent
MaxFileSec=1day
MaxRetentionSec=29day
SystemMaxUse=2G
ForwardToSyslog=no
CONF
systemctl restart systemd-journald
cat >/etc/docker/daemon.json <<'JSON'
{ "log-driver": "journald", "log-opts": { "tag": "{{.Name}}" } }
JSON
systemctl restart docker

# Security updates install themselves
dpkg-reconfigure -f noninteractive unattended-upgrades

# Firewall: SSH, HTTP and HTTPS (HTTP/3 too). Docker publishes 80/443 for Caddy itself.
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

# Swap, so a burst of memory (the voice engine) doesn't get a container killed
if ! swapon --show | grep -q /swapfile; then
	fallocate -l 2G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile >/dev/null
	swapon /swapfile
	echo "/swapfile none swap sw 0 0" >>/etc/fstab
fi

# The user that runs the site (and that CD signs in as)
if ! id deploy >/dev/null 2>&1; then
	useradd --create-home --shell /bin/bash deploy
fi
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
if [ -s /root/.ssh/authorized_keys ]; then
	cat /root/.ssh/authorized_keys >>/home/deploy/.ssh/authorized_keys
	sort -u -o /home/deploy/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
	chown deploy:deploy /home/deploy/.ssh/authorized_keys
	chmod 600 /home/deploy/.ssh/authorized_keys
	# Keys only: no password sign-in over SSH (only once a key is known to work)
	printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' >/etc/ssh/sshd_config.d/10-kotozuki.conf
	systemctl reload ssh
fi
# The app runs as user 1000 inside its containers: it must own the data folder
install -d -o deploy -g deploy /home/deploy/kotozuki /home/deploy/kotozuki/deploy
install -d -o 1000 -g 1000 /home/deploy/kotozuki/data

echo
echo "Done. Next (docs/DEPLOY.md): sign in as deploy@$(hostname -I | awk '{print $1}'), write ~/kotozuki/.env,"
echo "copy the dictionaries and recordings into ~/kotozuki/data, then deploy."
