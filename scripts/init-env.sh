#!/usr/bin/env bash
# Crea el .env de producción con secretos aleatorios.
#   ./scripts/init-env.sh fidelidad.tudominio.com tu-email@dominio.com
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN="${1:?Uso: $0 <dominio> <email-admin>}"
ADMIN_EMAIL="${2:?Uso: $0 <dominio> <email-admin>}"
if [ -f .env ]; then echo "Ya existe .env; no lo sobrescribo." >&2; exit 1; fi
rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
ADMIN_PASSWORD="$(rand 16)"
umask 077
cat > .env <<ENV
DOMAIN=${DOMAIN}
APP_NAME=Fideliza
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_PASSWORD=${ADMIN_PASSWORD}
POSTGRES_PASSWORD=$(rand 32)
SESSION_SECRET=$(rand 64)
SEED_DEMO=false
ENV
echo ".env creado (permisos 600)."
echo "Administrador: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}"
echo "Cámbiala tras el primer acceso en Cuenta."
