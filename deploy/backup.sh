#!/usr/bin/env bash
#
# backup.sh — สำรองฐานข้อมูลทั้งก้อนจาก container db
#
# วิธีใช้:
#   ./backup.sh
#
# ⚠️ ไฟล์ .dump มีข้อมูลส่วนบุคคล (ฟอร์ม/เรซูเม่) — ห้าม commit/แชร์
# ⚠️ หลังสำรองให้รัน ./check-restore.sh เพื่อพิสูจน์ว่ากู้คืนได้จริง
set -euo pipefail

cd "$(dirname "$0")"

POSTGRES_USER="$(sed -n 's/^POSTGRES_USER=//p' .env | head -n 1)"
POSTGRES_DB="$(sed -n 's/^POSTGRES_DB=//p' .env | head -n 1)"
if [ -z "$POSTGRES_USER" ] || [ -z "$POSTGRES_DB" ]; then
  echo "✗ ไม่พบ POSTGRES_USER/POSTGRES_DB ใน deploy/.env" >&2
  exit 1
fi

mkdir -p ../backups
stamp="$(date +%Y%m%d-%H%M%S)"
out="../backups/${POSTGRES_DB}-${stamp}.dump"

docker compose up -d db >/dev/null
docker compose exec -T db pg_dump \
  --format=custom --no-owner --no-privileges \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" > "$out"

if [ ! -s "$out" ]; then
  echo "✗ ไฟล์สำรองว่างเปล่า — ลบและยกเลิก" >&2
  rm -f "$out"
  exit 1
fi

sha256sum "$out" > "$out.sha256"
echo "✓ สำรองแล้ว: $out"
ls -lh "$out" "$out.sha256"
echo
echo "⚠️ เก็บไฟล์นี้ให้ปลอดภัย (มีข้อมูลส่วนบุคคล) และรัน ./check-restore.sh $out"
