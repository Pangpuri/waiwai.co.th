#!/usr/bin/env bash
#
# check-restore.sh — ทดสอบว่าไฟล์สำรองกู้คืนได้จริงบนฐานข้อมูลชั่วคราว
#
# วิธีใช้:
#   ./check-restore.sh                      # ใช้ไฟล์ .dump ล่าสุดใน ../backups
#   ./check-restore.sh ../backups/x.dump
#
# สคริปต์นี้ **ไม่แตะฐานข้อมูลจริง** — สร้าง DB ชั่วคราวแล้วลบทิ้งเมื่อจบ
set -euo pipefail

cd "$(dirname "$0")"

dump="${1:-}"
if [ -z "$dump" ]; then
  dump="$(ls -1t ../backups/*.dump 2>/dev/null | head -n 1 || true)"
fi
if [ -z "$dump" ] || [ ! -f "$dump" ]; then
  echo "✗ ไม่พบไฟล์ .dump — ระบุพาธหรือรัน ./backup.sh ก่อน" >&2
  exit 1
fi

POSTGRES_USER="$(sed -n 's/^POSTGRES_USER=//p' .env | head -n 1)"
POSTGRES_DB="$(sed -n 's/^POSTGRES_DB=//p' .env | head -n 1)"
if [ -z "$POSTGRES_USER" ] || [ -z "$POSTGRES_DB" ]; then
  echo "✗ ไม่พบ POSTGRES_USER/POSTGRES_DB ใน deploy/.env" >&2
  exit 1
fi

scratch="${POSTGRES_DB}_restore_check"

cleanup() {
  docker compose exec -T db psql -U "$POSTGRES_USER" -d postgres \
    -c "drop database if exists \"$scratch\" with (force)" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker compose up -d db >/dev/null
cleanup
docker compose exec -T db psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "create database \"$scratch\"" >/dev/null

echo "กำลังกู้คืน $dump → $scratch …"
docker compose exec -T db pg_restore \
  --no-owner --no-privileges -U "$POSTGRES_USER" -d "$scratch" < "$dump"

echo "ตรวจจำนวนแถวเทียบกับฐานจริง:"
failed=0
for table in schema_migration media page_document product news job_posting form_submission; do
  source_count="$(docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from $table")"
  restored_count="$(docker compose exec -T db psql -U "$POSTGRES_USER" -d "$scratch" -Atc "select count(*) from $table")"
  if [ "$source_count" = "$restored_count" ]; then
    echo "  ✓ $table = $restored_count"
  else
    echo "  ✗ $table: ฐานจริง=$source_count · ที่กู้คืน=$restored_count" >&2
    failed=1
  fi
done

if [ "$failed" -ne 0 ]; then
  echo "✗ จำนวนแถวไม่ตรง — อย่าเพิ่งใช้ไฟล์นี้" >&2
  exit 1
fi

echo "✓ check-restore ผ่าน — ไฟล์นี้กู้คืนได้ (ฐานชั่วคราวถูกลบแล้ว)"
