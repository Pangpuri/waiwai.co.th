#!/usr/bin/env bash
#
# build.sh — สร้าง image เว็บโดยใช้ข้อมูลจริงจาก DB (ถ้าฐานข้อมูลพร้อม)
#
# ทำไมต้อง build หลัง restore:
#   Next.js prerender หน้า ISR ตอน build — ถ้าไม่มี DB หน้าแรก/ข่าว/สินค้าจะถูกสร้าง
#   ด้วยข้อมูลสำรอง แล้วต้องรอ revalidate 5 นาที ดังนั้นควร build หลังกู้คืนข้อมูล
#
# ต้องมี: deploy/.env (มี BUILD_DATABASE_URL), Docker + Compose, DB container รันอยู่
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "✗ ไม่พบ deploy/.env — คัดลอกจาก env.example ก่อน" >&2
  exit 1
fi

url="$(sed -n 's/^BUILD_DATABASE_URL=//p' .env | head -n 1)"
if [ -z "$url" ]; then
  echo "✗ ไม่พบ BUILD_DATABASE_URL ใน deploy/.env" >&2
  exit 1
fi

# ให้ DB พร้อม (ถ้ายังไม่รัน) — --wait ให้รอ healthcheck จริงก่อน build
docker compose up -d --wait db >/dev/null

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
printf '%s' "$url" > "$tmp"
chmod 600 "$tmp"

echo "กำลัง build image — ใช้ข้อมูลจาก BUILD_DATABASE_URL (BuildKit secret, ไม่ฝังใน image)"
docker build \
  --network=host \
  --secret "id=database_url,src=$tmp" \
  --target runner \
  -f Dockerfile \
  -t waiwai-app:latest \
  ..

echo "✓ build เสร็จ: waiwai-app:latest"

# image ops ใช้โดย cron (db:purge / db:publish-scheduled / recipes:views) — ต้องตรงกับโค้ดล่าสุดเสมอ
echo "กำลัง build image ops (เครื่องมือ cron/admin)…"
docker compose build ops
echo "✓ build เสร็จ: waiwai-app:latest + waiwai-ops:latest"
echo "  ต่อไป: docker compose up -d app"
