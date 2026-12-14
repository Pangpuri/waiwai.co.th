#!/usr/bin/env bash
#
# enable-https.sh — เปิด HTTPS บนเซิร์ฟเวอร์นี้ (1Panel OpenResty + certbot)
#
# ใช้หลัง DNS ของโดเมนชี้มาที่เซิร์ฟเวอร์นี้แล้ว:
#   ./enable-https.sh www.waiwai.co.th waiwai.co.th
#
# สิ่งที่ทำ
#   1. ติดตั้ง HTTP vhost ชั่วคราว + ACME challenge
#   2. ตรวจว่า DNS ชี้มาที่ IP ของเซิร์ฟเวอร์นี้จริง
#   3. ขอ cert Let's Encrypt (HTTP-01 ผ่าน webroot)
#   4. ติดตั้ง cert + สลับ vhost เป็น HTTPS + redirect HTTP → HTTPS
#   5. ปิด ADMIN_COOKIE_INSECURE และผูก app ไว้ที่ 127.0.0.1:8080
#   6. ติดตั้ง renewal hook ให้ต่ออายุ cert แล้ว reload OpenResty อัตโนมัติ
#
# ต้องรันจาก /opt/waiwai/deploy (ที่มี .env และโฟลเดอร์ openresty/)
set -euo pipefail

cd "$(dirname "$0")"

DOMAIN="${1:-www.waiwai.co.th}"
ALT="${2:-waiwai.co.th}"
EMAIL="${3:-$(sed -n 's/^ADMIN_EMAIL=//p' .env | head -n 1)}"
SERVER_IP="${SERVER_IP:-$(curl -4 -s --max-time 10 https://api.ipify.org || true)}"

if [ "$(id -u)" -ne 0 ]; then
  echo "✗ ต้องรันด้วย root" >&2
  exit 1
fi

if ! command -v certbot >/dev/null 2>&1; then
  echo "✗ ไม่พบ certbot — ติดตั้งก่อน: apt-get update && apt-get install -y certbot" >&2
  exit 1
fi

if [ -z "$EMAIL" ]; then
  echo "✗ ไม่พบอีเมลสำหรับ Let's Encrypt (ใส่ ADMIN_EMAIL ใน .env หรือส่งเป็น argument ที่ 3)" >&2
  exit 1
fi

if [ -z "$SERVER_IP" ]; then
  echo "✗ ตรวจ public IP ไม่ได้ — ตั้ง SERVER_IP=... แล้วรันใหม่" >&2
  exit 1
fi

OR_CONTAINER="$(docker ps --format '{{.Names}}' | grep '^1Panel-openresty' | head -n 1 || true)"
if [ -z "$OR_CONTAINER" ]; then
  echo "✗ ไม่พบ container 1Panel OpenResty" >&2
  exit 1
fi

CONF_DIR="/opt/1panel/www/conf.d"
ACME_ROOT="/opt/1panel/www/acme"
SSL_ROOT="/opt/1panel/apps/openresty/openresty/conf/ssl"
CONF="$CONF_DIR/waiwai.conf"

mkdir -p "$CONF_DIR" "$ACME_ROOT" "$SSL_ROOT"

# 1Panel อาจสร้าง vhost แยกของ apex เอง (`<apex>.conf`) ซึ่งจะชนกับ vhost รวมของเรา
# และทำให้ apex ได้ 502 / ACME webroot ผิด ⇒ ย้ายออกจาก conf.d ก่อนเริ่มทุกครั้ง
ALT_CONF="$CONF_DIR/$ALT.conf"
if [ -f "$ALT_CONF" ]; then
  mkdir -p "$CONF_DIR/.disabled"
  mv "$ALT_CONF" "$CONF_DIR/.disabled/$ALT.conf.$(date +%Y%m%d-%H%M%S)"
  echo "ℹ️ ปิด vhost ซ้ำของ 1Panel: $ALT_CONF"
fi

render() {
  local template="$1"
  local out="$2"
  sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__ALT__|$ALT|g" "$template" > "$out"
}

reload_openresty() {
  docker exec "$OR_CONTAINER" /usr/local/openresty/bin/openresty -t
  docker exec "$OR_CONTAINER" /usr/local/openresty/bin/openresty -s reload
}

# 1) HTTP-only config ก่อน เพื่อให้ ACME challenge ทำงานได้
if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  render "openresty/waiwai-http.conf" "$CONF"
  reload_openresty
fi

# 2) ตรวจ DNS — ต้องชี้มาที่ IP นี้ทุกตัว
resolved="$(getent ahostsv4 "$DOMAIN" | awk '{print $1}' | sort -u | tr '\n' ' ')"
if [ -z "$resolved" ]; then
  echo "✗ DNS ของ $DOMAIN ยัง resolve ไม่ได้" >&2
  exit 1
fi

for ip in $resolved; do
  if [ "$ip" != "$SERVER_IP" ]; then
    echo "✗ DNS ของ $DOMAIN ยังชี้ไปที่: $resolved" >&2
    echo "  ต้องชี้ A record มาที่ $SERVER_IP ก่อน (ลบ A record เก่า 134.209.105.135 ออก)" >&2
    exit 1
  fi
done

# 3) ขอ certificate
certbot certonly --webroot -w "$ACME_ROOT" \
  -d "$DOMAIN" -d "$ALT" \
  --email "$EMAIL" --agree-tos --non-interactive --keep-until-expiring

# 4) คัดลอก cert เข้าโฟลเดอร์ที่ OpenResty container มองเห็น
install -d -m 700 "$SSL_ROOT/$DOMAIN"
install -m 644 "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" "$SSL_ROOT/$DOMAIN/fullchain.pem"
install -m 600 "/etc/letsencrypt/live/$DOMAIN/privkey.pem" "$SSL_ROOT/$DOMAIN/privkey.pem"

# 5) สลับ vhost เป็น HTTPS + ปิด preview HTTP ชั่วคราว (8081) ถ้ามี
render "openresty/waiwai-https.conf" "$CONF"
rm -f "$CONF_DIR/waiwai-preview.conf"
reload_openresty

# 6) แอป: คุกกี้ secure + ไม่เปิด 8080 สู่ภายนอก (OpenResty ต่อผ่าน 127.0.0.1)
sed -i 's/^ADMIN_COOKIE_INSECURE=1/# ADMIN_COOKIE_INSECURE=1/' .env
sed -i 's/^APP_BIND=.*/APP_BIND=127.0.0.1/' .env
# --wait = รอ healthcheck ของ app ก่อน ไม่ให้ทดสอบ HTTPS ระหว่างที่ container ยังบูต
docker compose up -d --wait app >/dev/null

# 7) renewal hook — ต่ออายุแล้วคัดลอก cert + reload OpenResty
HOOK="/etc/letsencrypt/renewal-hooks/deploy/waiwai-openresty.sh"
mkdir -p "$(dirname "$HOOK")"
cat > "$HOOK" <<HOOKEOF
#!/bin/sh
set -e
install -m 644 /etc/letsencrypt/live/$DOMAIN/fullchain.pem $SSL_ROOT/$DOMAIN/fullchain.pem
install -m 600 /etc/letsencrypt/live/$DOMAIN/privkey.pem $SSL_ROOT/$DOMAIN/privkey.pem
OR="\$(docker ps --format '{{.Names}}' | grep '^1Panel-openresty' | head -n1)"
if [ -n "\$OR" ]; then docker exec "\$OR" /usr/local/openresty/bin/openresty -s reload; fi
HOOKEOF
chmod +x "$HOOK"

# 8) ทดสอบ HTTPS ภายในเครื่อง (ไม่ต้องพึ่ง DNS) — retry เผื่อ app เพิ่งเริ่ม
ok=0
for _attempt in $(seq 1 20); do
  if curl -fsS --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/th" >/dev/null; then
    ok=1
    break
  fi
  sleep 3
done

if [ "$ok" -eq 1 ]; then
  echo "✓ HTTPS พร้อมใช้งาน: https://$DOMAIN"
else
  echo "✗ vhost HTTPS ถูกติดตั้งแล้ว แต่ทดสอบ local ไม่ผ่าน — ตรวจ docker logs / nginx error log" >&2
  exit 1
fi
