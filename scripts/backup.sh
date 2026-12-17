#!/usr/bin/env sh
# Copia de seguridad de la base de datos y de las imágenes subidas.
# Uso: ./scripts/backup.sh   (desde la carpeta del proyecto, en el servidor)
set -e
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p backups
docker compose exec -T db pg_dump -U fideliza -d fideliza --format=custom > "backups/db-$STAMP.dump"
docker compose run --rm --no-deps -u root -v "$(pwd)/backups:/backups" --entrypoint sh app \
  -c "tar czf /backups/uploads-$STAMP.tar.gz -C /data uploads"
find backups -type f -mtime +30 -delete
echo "Copia creada en backups/ ($STAMP)"
