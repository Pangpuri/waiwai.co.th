#!/usr/bin/env bash
#
# restore.sh — กู้คืนไฟล์สำรองเข้า Postgres ใน Docker
#
# วิธีใช้:
#   ./restore.sh ../backups/waiwai-XXXX.dump
#
# ⚠️ สคริปต์นี้ลบ object เดิมในฐานข้อมูลปลายทางก่อน (--clean) — ใช้กับ DB ใหม่เท่านั้น
# ⚠️ ต้องหยุด app ก่อน เพื่อไม่ให้มี connection ค้าง
set -euo pipefail

cd "$(dirname "$0")"

dump="${1:-}"
if [ -z "$dump" ] || [ ! -f "$dump" ]; then
  echo "วิธีใช้: ./restore.sh ../backups/<ไฟล์>.dump" >&2
  exit 1
fi

POSTGRES_USER="$(sed -n 's/^POSTGRES_USER=//p' .env | head -n 1)"
POSTGRES_DB="$(sed -n 's/^POSTGRES_DB=//p' .env | head -n 1)"
if [ -z "$POSTGRES_USER" ] || [ -z "$POSTGRES_DB" ]; then
  echo "✗ ไม่พบ POSTGRES_USER/POSTGRES_DB ใน deploy/.env" >&2
  exit 1
fi

docker compose up -d db >/dev/null
docker compose stop app >/dev/null 2>&1 || true

echo "รอ Postgres พร้อม …"
for _ in $(seq 1 60); do
  if docker compose exec -T db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

if ! docker compose exec -T db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
  echo "✗ Postgres ไม่พร้อม" >&2
  exit 1
fi

echo "กำลังกู้คืน $dump …"
docker compose exec -T db pg_restore \
  --clean --if-exists --no-owner --no-privileges \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$dump"

# ความปลอดภัย: เซสชัน/ความพยายามล็อกอินจากเครื่องเดิมใช้ต่อไม่ได้
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 \
  -c "delete from admin_session;" -c "delete from login_attempt;" >/dev/null

echo "✓ กู้คืนเสร็จ — ตรวจจำนวนแถวสำคัญ:"
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F ' = ' -c "
  select 'migrations', count(*) from schema_migration
  union all select 'media', count(*) from media
  union all select 'page_document', count(*) from page_document
  union all select 'product', count(*) from product
  union all select 'news', count(*) from news
  union all select 'job_posting', count(*) from job_posting
  union all select 'form_submission', count(*) from form_submission;
"

echo
echo "ต่อไป: ./build.sh   แล้ว   docker compose run --rm ops npm run db:roles -- --reveal"
