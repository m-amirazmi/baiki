#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 24.04 Linode. Run as root:
#   DEPLOY_PUBLIC_KEY="ssh-ed25519 AAAA... ci-deploy" bash bootstrap-vps.sh
# Idempotent enough to re-run. It does NOT touch sshd: harden SSH only after you can log in as the deploy user.
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Run as root" >&2; exit 1; }
: "${DEPLOY_PUBLIC_KEY:?set DEPLOY_PUBLIC_KEY to the CI deploy public key}"

DEPLOY_USER=deploy
APP_DIR=/opt/baiki

apt-get update -y
apt-get upgrade -y
apt-get install -y ufw unattended-upgrades curl ca-certificates

# Deploy user: key-only login, member of docker so CI can drive compose.
id "$DEPLOY_USER" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$DEPLOY_USER"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
printf '%s\n' "$DEPLOY_PUBLIC_KEY" > "/home/$DEPLOY_USER/.ssh/authorized_keys"
chown "$DEPLOY_USER:$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh/authorized_keys"
chmod 600 "/home/$DEPLOY_USER/.ssh/authorized_keys"

# Docker Engine + compose plugin (official convenience script).
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
usermod -aG docker "$DEPLOY_USER"
systemctl enable --now docker

# 2 GB of swap as an OOM safety net on the 2 GB plan. No extra block storage needed.
if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon -a

# Firewall: SSH, HTTP, HTTPS (TCP + UDP for HTTP/3). Postgres and RustFS are never published.
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

dpkg-reconfigure -f noninteractive unattended-upgrades || true

install -d -m 755 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR"

cat <<MSG

Bootstrap complete.
Next, as the deploy user (ssh $DEPLOY_USER@<vps-ip>):
  1. Create $APP_DIR/.env.production from .env.production.example (chmod 600). Fill every change-me value.
  2. Then run the first deploy from GitHub Actions (push to main) or re-run the Deploy workflow.
MSG
