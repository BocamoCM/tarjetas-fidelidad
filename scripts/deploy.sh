#!/usr/bin/env bash
# Actualiza y arranca en producción:  ./scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Falta .env: ejecuta ./scripts/init-env.sh primero." >&2; exit 1; }
git pull --ff-only
docker compose up -d --build
echo -n "Esperando a la aplicación"
for _ in $(seq 1 30); do
  if docker compose exec -T app node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo " lista."
    docker image prune -f >/dev/null
    . ./.env; echo "https://${DOMAIN}"
    exit 0
  fi
  echo -n "."; sleep 2
done
echo; echo "La aplicación no responde. Revisa: docker compose logs app" >&2; exit 1
