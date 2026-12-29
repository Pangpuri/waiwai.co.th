# คู่มือ deploy waiwai.co.th บนเซิร์ฟเวอร์ใหม่ (Docker · port 8080)

> เป้าหมาย: เว็บ + ฐานข้อมูล + คลังภาพ/เรซูเม่ อยู่ในเซิร์ฟเวอร์ที่เช่าเองทั้งหมด
> ไม่พึ่ง Neon/Vercel อีกหลังย้ายเสร็จ · เปิดเว็บที่ port **8080** แล้วให้โดเมนชี้มาที่นี่

## ไฟล์สำรองที่เตรียมไว้ (2026-12-08)

| รายการ | ค่า |
|---|---|
| ไฟล์หลัก | `backups/waiwai-deploy-20261208.dump` |
| ขนาด | 178.5 MB |
| sha256 | `7568178ac6efa7693c72ff7f94da67ad0e88ce6a7f870907c9ac1be644d78787` |
| manifest | `backups/waiwai-deploy-20261208.dump.manifest.json` |
| ตรวจกู้คืน | `npm run check:restore -- --file=backups/waiwai-deploy-20261208.dump` **ผ่าน** — 30 ตารางตรง · bytea 256KB ครบ |
| ข้อมูลในไฟล์ | media **1,045** (ใช้งาน 1,039 · ถังขยะ 6) · page_document 30 · product 95 · news 151 · recipe 18 · job_posting **48** · form_submission 4 · form_attachment 1 · schema_migration **56** |

ที่มา: ใช้ **local Docker เป็นฐาน** แล้วดึงภาพ 101 ใบ + เนื้อหาที่ Neon มีเพิ่มเข้า staging
· เขียนทับ `certifications` และประกาศงาน 28 รายการด้วยของ local ที่ใหม่กว่า
· **ไม่นำฟอร์มทดสอบในเครื่อง (3608–3615) ขึ้น production** — เก็บเฉพาะฟอร์มจริง 4 รายการจาก Neon

> ⚠️ ไฟล์ `.dump` มีข้อมูลส่วนบุคคล (ผู้ติดต่อ/ผู้สมัครงาน/เรซูเม่) — ห้าม commit/แชร์
> `backups/local-base-20261208.dump` เป็นสำรองฐานข้อมูลเดิมในเครื่อง (162 MB) — เก็บไว้เป็น backup ไม่ต้องอัปโหลด

## 0. ไฟล์ที่ต้องอัปโหลดขึ้นเซิร์ฟเวอร์

- โปรเจกต์ทั้งโฟลเดอร์ (มี `deploy/`, `Dockerfile` ใน `deploy/`, `package.json`, `app/`, `lib/`, `db/`, `scripts/`, `public/`)
- ไฟล์สำรองฐานข้อมูล:
  - `backups/waiwai-deploy-20261208.dump` (ไฟล์หลัก)
  - `backups/waiwai-deploy-20261208.dump.manifest.json` (ใช้ตรวจกับ `npm run check:restore` บนเครื่อง dev / เก็บคู่กัน)
- **ห้ามอัปโหลด `deploy/.env` ขึ้น git** — สร้างใหม่บนเซิร์ฟเวอร์

ตัวอย่างคำสั่งจากเครื่อง dev (แก้ user/host):

```bash
# อัปโหลดโปรเจกต์ (หรือ git clone — ต้อง commit/push ไฟล์ deploy/ ก่อน)
# ⚠️ ต้อง exclude .env* เสมอ — ห้ามอัปโหลดความลับจากเครื่อง dev
rsync -av \
  --exclude /node_modules --exclude /.next --exclude /backups --exclude '.env*' \
  --exclude /cer --exclude /provider --exclude /products --exclude /contact \
  --exclude /slide --exclude /logo --exclude /rip --exclude /promo --exclude /shop_logo \
  --exclude '/company.txt' --exclude '/Work with Wai Wai.txt' \
  --exclude '*.xls' --exclude '*.xlsx' --exclude en_hero.gif \
  --exclude AGENTS.md --exclude 'PRODUCT_ROADMAP*.md' --exclude WORK_PLAN.md \
  --exclude BACKEND_DECISIONS.md --exclude CODING_RULES.en.md \
  ./ user@SERVER:/opt/waiwai/

# อัปโหลดไฟล์สำรอง (มีข้อมูลส่วนบุคคล — ใช้ scp/rsync ที่ปลอดภัย)
scp backups/waiwai-deploy-20261208.dump user@SERVER:/opt/waiwai/backups/
scp backups/waiwai-deploy-20261208.dump.manifest.json user@SERVER:/opt/waiwai/backups/
```

> ถ้าอัปโหลดด้วยวิธีที่สิทธิ์ไฟล์หาย ให้รัน `chmod +x deploy/*.sh` บนเซิร์ฟเวอร์

## 1. สิ่งที่ต้องมีบนเซิร์ฟเวอร์

- Linux (Ubuntu/Debian แนะนำ) + Docker Engine + Docker Compose v2
- เปิด firewall เฉพาะ port ที่ใช้:
  - เปิดตรง: `8080/tcp`
  - ผ่าน reverse proxy: `80/tcp` + `443/tcp` และให้ proxy ต่อมาที่ `127.0.0.1:8080`
- พื้นที่ว่างอย่างน้อย 5 GB (image + DB + backup)
- โดเมนชี้ A record มาที่ IP เซิร์ฟเวอร์ (จะใช้ port 8080 ตรง ๆ หรือผ่าน proxy ก็ได้)

ตรวจสอบ:

```bash
docker --version
docker compose version
```

## 2. เตรียม env

```bash
cd /opt/waiwai/deploy
cp env.example .env
chmod 600 .env
```

แก้ค่าต่อไปนี้ใน `deploy/.env`:

1. `POSTGRES_PASSWORD` — ตั้งรหัสยาว ๆ ที่เป็น **URL-safe** (`A-Z a-z 0-9 _ -` เท่านั้น)
2. `DATABASE_URL` — ใส่รหัสเดียวกันในส่วน `postgres://waiwai:<รหัส>@db:5432/waiwai`
3. `BUILD_DATABASE_URL` — ใส่รหัสเดียวกัน แต่ host เป็น `127.0.0.1:55432` (ใช้ตอน build)
4. `HEALTH_KEY` — สร้างด้วย:

```bash
openssl rand -hex 24
```

> ถ้าเปิด `http://IP:8080` ตรง ๆ (ยังไม่มี HTTPS) ให้เปิด `ADMIN_COOKIE_INSECURE=1`
> ถ้าอยู่หลัง HTTPS/reverse proxy ให้ **ปิด** บรรทัดนี้

## 3. กู้คืนฐานข้อมูล

```bash
docker compose up -d db
./restore.sh ../backups/waiwai-deploy-20261208.dump
```

สคริปต์จะ:
- หยุด app ชั่วคราว
- กู้คืนด้วย `pg_restore --clean --if-exists --no-owner --no-privileges`
- ล้าง `admin_session` / `login_attempt` เก่า (บังคับล็อกอินใหม่)
- พิมพ์จำนวนแถวของตารางสำคัญให้ตรวจ

ตรวจ migration:

```bash
docker compose run --rm ops npm run db:status
```

ผลที่ควรเห็น: **56/56 migration** (หรือจำนวนล่าสุดใน repo)

## 4. สร้าง DB role แบบ least privilege

```bash
docker compose run --rm ops npm run db:roles -- --reveal
```

คัดลอกค่าที่พิมพ์ออกมาใส่ `deploy/.env`:

```env
PUBLIC_DATABASE_URL=postgres://waiwai_public_ro:...@db:5432/waiwai
FORM_DATABASE_URL=postgres://waiwai_public_form:...@db:5432/waiwai
# ANALYTICS_DATABASE_URL=...   (ใส่ถ้าใช้หน้าสถิติ)
```

> ⚠️ รหัส role ถูกสุ่มและแสดงครั้งเดียว · ถ้ารัน `db:roles` ซ้ำโดยไม่ใส่รหัสเดิม
> รหัสจะเปลี่ยนและแอปจะต่อไม่ได้จนกว่าจะอัปเดต `.env` แล้ว restart app
>
> ถ้าปล่อย `PUBLIC_DATABASE_URL`/`FORM_DATABASE_URL` ว่าง แอปจะถอยไปใช้ `DATABASE_URL` (เจ้าของ)
> — ทำงานได้แต่ **ไม่มี least privilege** จึงควรกรอกให้ครบ

## 5. สร้างบัญชีหลังบ้าน

```bash
docker compose run --rm ops npm run admin:create -- \
  --email=you@waiwai.co.th \
  --name="ผู้ดูแล" \
  --role=admin \
  --write-env \
  --env-file=.env
```

สคริปต์จะเขียน `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_ROLE`, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET`
ลง `deploy/.env` ให้ (ไม่ทับคีย์อื่น) และพิมพ์รหัสผ่านครั้งเดียว — **คัดลอกเก็บทันที**

> บัญชีในตาราง `admin_user` ที่ติดมากับไฟล์สำรองยังใช้ได้เหมือนเดิม
> บัญชี env นี้เป็นประตูสำรองกรณีบัญชีใน DB มีปัญหา

## 5.1 ตั้ง `FORM_TOKEN_SECRET` (จำเป็นสำหรับฟอร์มหน้าเว็บ)

ฟอร์มติดต่อ/สมัครงาน/รับข่าวสารใช้ time-trap token แบบ HMAC — ต้องมีคีย์แยกต่างหาก
(ห้ามใช้ `SESSION_SECRET` ของหลังบ้าน) สร้างแล้วเติมใน `deploy/.env`:

```bash
openssl rand -hex 24   # นำไปใส่ FORM_TOKEN_SECRET=...
docker compose up -d app
```

> ⚠️ ไม่ตั้งค่านี้ = `GET /api/forms/token` ตอบ 503 และผู้ใช้ส่งฟอร์มไม่ได้ (fail-closed)
> ⚠️ เปลี่ยนคีย์ = token ที่เปิดฟอร์มค้างไว้ใช้ไม่ได้ ต้องโหลดหน้าใหม่

## 6. Build image

```bash
./build.sh
```

สคริปต์นี้ใช้ `BUILD_DATABASE_URL` เป็น **BuildKit secret** เพื่อ prerender หน้าด้วยข้อมูลจริง
(ไม่ฝังรหัสผ่านลง image) · ต้องมี DB container รันอยู่และกู้คืนข้อมูลแล้ว

ถ้า build ไม่ผ่านเพราะ `--network=host` ใช้ไม่ได้ ให้ใช้ fallback:

```bash
docker compose build app
docker compose up -d app
```

`docker-compose.yml` ตั้ง `network: host` และส่ง `BUILD_DATABASE_URL` จาก `.env` เป็น BuildKit secret
ให้ขั้น prerender อยู่แล้ว ⇒ `docker compose build app` / `docker compose up -d --build app` ใช้ข้อมูลจริง
จาก DB ได้เหมือน `./build.sh` (ยังแนะนำ `./build.sh` เพราะ build image `ops` ด้วยและรอ DB healthy ก่อน)

⚠️ ถ้า `BUILD_DATABASE_URL` ไม่ถูกตั้งหรือชี้ไป DB ไม่ได้ การ build จะยังผ่านแต่หน้าเว็บจะเริ่มด้วยข้อมูลสำรอง
หรือกระดานว่าง (ค่าเริ่มต้นในโค้ด) — ต้องแก้ `.env` แล้ว build ใหม่ด้วย `./build.sh`

> บนเครื่อง dev ผมทดสอบ build ด้วยข้อมูล staging จริงแล้ว: ได้ **469 หน้า static**
> · `/th/careers` มีประกาศงานที่มีเฉพาะ Neon (“ช่างแอร์ โรงงาน 1”)
> · `/_next/image` = 200 (sharp ทำงาน) · `/media/<id>` = 200 · `/healthz` verdict = `ok`

## 7. เปิดเว็บ

```bash
docker compose up -d app
docker compose ps
docker compose logs -f app
```

ตรวจ:

```bash
curl -I http://127.0.0.1:8080/th
curl -s "http://127.0.0.1:8080/healthz?key=$(grep '^HEALTH_KEY=' .env | cut -d= -f2-)" | head -c 2000
```

ผลที่ต้องการ:
- `/th` และ `/en` = 200
- `/healthz` verdict = `ok`
- เปิด `http://SERVER:8080/admin/login` เห็นฟอร์มล็อกอิน
- ล็อกอินด้วยบัญชีที่สร้างในข้อ 5
- เปิดภาพจากคลังภาพ เช่น `/media/<id>` = 200
- ทดสอบฟอร์มติดต่อ/ข่าวสาร/สมัครงาน แล้วเห็นแถวใน `/admin/inbox`

> ไฟล์ dump ที่เตรียมไว้ผ่าน `check:restore` แล้ว (30 ตาราง · bytea 256KB)
> และผ่าน `check:db` + `check:migrations` บน clone ของ dump (56/56 migration · 29 ตาราง)

## 8. โดเมน + port 8080

### แบบ A: เปิดตรงจากภายนอก (ไม่มี HTTPS)

```env
APP_BIND=0.0.0.0
APP_PORT=8080
ADMIN_COOKIE_INSECURE=1
```

- เปิด firewall `8080/tcp`
- เข้าเว็บด้วย `http://DOMAIN:8080` หรือ `http://IP:8080`
- DNS A record ชี้มาที่ IP เซิร์ฟเวอร์

### แบบ B: มี reverse proxy/HTTPS (แนะนำสำหรับ production)

```env
APP_BIND=127.0.0.1
APP_PORT=8080
# ADMIN_COOKIE_INSECURE ไม่ต้องตั้ง
```

- ให้ Nginx/Caddy/Cloudflare Tunnel ต่อมาที่ `http://127.0.0.1:8080`
- เปิด firewall แค่ 80/443 (ไม่ต้องเปิด 8080 สู่ภายนอก)
- ตัวอย่าง Nginx:

```nginx
server {
    listen 80;
    server_name www.waiwai.co.th waiwai.co.th;
    client_max_body_size 20m;  # รองรับ 3 ไฟล์ × 5MB (Server Action ตั้ง 20mb)

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> โดเมนปกติจะชี้ที่ 80/443 ไม่ใช่ 8080 — ถ้าต้องการให้ผู้ใช้พิมพ์โดเมนเปล่า ๆ
> ต้องมี reverse proxy ที่ 80/443 ต่อมาที่ 8080 ตามแบบ B

## 8.1 HTTPS บนเซิร์ฟเวอร์นี้ (1Panel OpenResty + certbot)

เซิร์ฟเวอร์นี้มี **1Panel OpenResty** ฟัง 80/443 อยู่แล้ว — **ห้ามติดตั้ง Caddy/nginx เพิ่ม**
และ **ไม่ต้องชี้โดเมนมาที่ 8080** ให้ชี้มาที่ IP เซิร์ฟเวอร์ แล้ว OpenResty จะ proxy ไป 8080 เอง

### DNS (Z.com)

ตั้ง A record:

| Host | Value | TTL |
|---|---|---|
| `@` | `118.27.147.141` | 300 |
| `www` | `118.27.147.141` | 300 |

ลบ A record เก่า `134.209.105.135` ออก (ถ้ามี) แล้วรอ DNS propagate

### หลัง DNS ชี้แล้ว

```bash
cd /opt/waiwai/deploy
./enable-https.sh www.waiwai.co.th waiwai.co.th
```

สคริปต์จะ:
- ตรวจว่า DNS ชี้มาที่ IP ของเซิร์ฟเวอร์นี้
- ขอ cert Let's Encrypt ด้วย HTTP-01 (webroot `/opt/1panel/www/acme`)
- ติดตั้ง vhost HTTPS + redirect HTTP → HTTPS
- ปิด `ADMIN_COOKIE_INSECURE` และตั้ง `APP_BIND=127.0.0.1`
- ติดตั้ง renewal hook + reload OpenResty

ถ้า DNS ยังชี้ที่เดิม สคริปต์จะหยุดก่อนขอ cert — ไม่กระทบเว็บเดิม

### ก่อน DNS เปลี่ยน

HTTP vhost ถูกติดตั้งไว้แล้ว ทดสอบได้:

```bash
curl -H 'Host: www.waiwai.co.th' http://127.0.0.1/th
```

ต้องได้ `200`

### หลัง HTTPS เปิดแล้ว

- เปิด `https://www.waiwai.co.th`
- port 8080 จะ bind แค่ `127.0.0.1` (ไม่เปิดпублично)
- ถ้าใช้ Cloudflare ภายหลัง ให้ใช้ **Full (strict)** และติดตั้ง Cloudflare Origin Certificate

## 9. สำรองข้อมูลประจำ

```bash
cd /opt/waiwai/deploy
./backup.sh
./check-restore.sh
```

- `backup.sh` → `../backups/waiwai-YYYYMMDD-HHMMSS.dump` + `.sha256` (โหมดไฟล์ 600)
- หลังสำรองสำเร็จจะเรียก `prune-backups.sh` อัตโนมัติ — นโยบาย **7 daily · 4 weekly · 3 monthly** (เก็บไฟล์ล่าสุดเสมอ · ลบ `.sha256` คู่กัน · ไม่แตะไฟล์ manual)
- `check-restore.sh` → สร้าง DB ชั่วคราว กู้คืน แล้วเทียบจำนวนแถวกับฐานจริง (ไม่แตะ DB จริง)
- **ไฟล์สำรองมีข้อมูลส่วนบุคคล** (ผู้ติดต่อ/ผู้สมัครงาน/เรซูเม่) — ห้าม commit/แชร์
- cron ครบชุดอยู่ใน `deploy/cron.example` (backup 03:00 · check-restore อา. 03:30 · db:purge 03:15 · db:publish-scheduled ทุก 5 นาที · recipes:views จ. 04:00 · prune Docker cache อา. 04:30)
- ติดตั้ง cron + logrotate บนเซิร์ฟเวอร์:
  ```bash
  crontab /opt/waiwai/deploy/cron.example
  cp /opt/waiwai/deploy/waiwai-logrotate.conf /etc/logrotate.d/waiwai
  ```
- ยังควรมีสำเนา backup อีกชุดนอกเซิร์ฟเวอร์ (off-site) เพราะ retention นี้อยู่ดิสก์เดียวกับ DB

## 10. อัปเดตเวอร์ชัน

```bash
cd /opt/waiwai
git pull
cd deploy
# ⚠️ image `ops` เก็บโค้ด + db/migrations ไว้ในตัว — ต้อง build ใหม่ก่อนสั่ง db:migrate/db:purge
#    (ถ้าไม่ build ใหม่ จะรันโค้ดชุดเก่าที่ฝังอยู่ใน image เดิม)
docker compose build ops
docker compose run --rm ops npm run db:migrate   # ถ้ามี migration ใหม่
./build.sh                                        # build app + ops ให้ตรงกับโค้ดล่าสุด
docker compose up -d app
```

> `db:migrate` ควรรันก่อน build/start เพื่อให้ schema ตรงกับโค้ดใหม่
> `./build.sh` build ทั้ง `waiwai-app:latest` และ `waiwai-ops:latest` (cron ใช้ ops จึงต้องตรงโค้ดล่าสุด)
> ถ้าไม่มี migration ใหม่ คำสั่งนี้จะผ่านแบบไม่ทำอะไร
> ⚠️ ถ้า `git pull` ล้มเพราะมีไฟล์ที่แก้บนเซิร์ฟเวอร์ (เช่น `deploy/enable-https.sh`)
> ให้เก็บสำเนา/`git stash` ไว้ก่อน แล้วค่อย `git pull` — อย่าทิ้งการแก้ที่ยังไม่ตรวจ

## 11. Troubleshooting

| อาการ | สาเหตุ/ทางแก้ |
|---|---|
| ล็อกอินไม่ได้ แต่หน้าเว็บปกติ | `ADMIN_COOKIE_INSECURE` ไม่ตรงกับ http/https · หรือ `SESSION_SECRET` เปลี่ยน |
| `/healthz` = `admin-cannot-read` | `DATABASE_URL` เป็น role อ่าน · ต้องเป็นเจ้าของตาราง |
| `28P01 password authentication failed` | รหัสใน `DATABASE_URL` ไม่ตรงกับ `POSTGRES_PASSWORD` |
| หน้าเว็บแสดงข้อมูลตัวอย่าง | build ไม่มี DB ตอน build · รัน `./build.sh` ใหม่ หรือรอ ISR ~5 นาที |
| `port is already allocated` | เปลี่ยน `APP_PORT` หรือหยุด process ที่ใช้ 8080 |
| DB container restart loop | ตรวจว่า volume mount เป็น `/var/lib/postgresql` (PG18) ไม่ใช่ `/var/lib/postgresql/data` |
| อัปโหลดภาพ/เรซูเม่ไม่ได้ | reverse proxy ต้องตั้ง `client_max_body_size 20m` |
| build ล้ม `Cannot find module '../lightningcss.linux-x64-musl.node'` | npm ข้าม optional dep ของ Tailwind v4 (Alpine/musl) — Dockerfile ตรวจไบนารีหลัง `npm ci` และติดตั้ง `lightningcss-linux-x64-musl` / `@tailwindcss/oxide-linux-x64-musl` ให้อัตโนมัติแล้ว · ถ้ายังเจอให้ `docker builder prune` แล้ว `./build.sh` ใหม่ |
| ฟอร์มบันทึกได้แต่ไม่มีอีเมล | ยังไม่ได้ตั้ง `SMTP_*` · ตั้งใน `.env` แล้ว `docker compose up -d app` |
| ต้องการล้างเซสชันทั้งหมด | `docker compose exec db psql -U waiwai -d waiwai -c "delete from admin_session;"` |

## 12. Checklist ก่อน宣告เสร็จ

- [ ] `docker compose ps` — db healthy, app running
- [ ] `/healthz` = `ok`
- [ ] `/th` และ `/en` = 200
- [ ] `/admin/login` ใช้งานได้
- [ ] ภาพจากคลังภาพแสดง (ทดสอบ `/media/<id>`)
- [ ] ฟอร์มทั้ง 3 ชนิดบันทึกเข้า `/admin/inbox`
- [ ] `db:status` = 56/56 (หรือล่าสุด)
- [ ] `./check-restore.sh` ผ่าน
- [ ] ตั้ง cron สำรองข้อมูล
- [ ] ตั้ง HTTPS/reverse proxy ก่อนเปิดใช้งานจริง (ถ้าเป็นไปได้)
