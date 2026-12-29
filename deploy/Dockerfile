# syntax=docker/dockerfile:1.7
#
# waiwai.co.th — production image
#   target runner = เว็บ (Next.js standalone, port 8080)
#   target ops    = เครื่องมือผู้ดูแล (migrate / db:roles / backup / check:restore)
#
# หมายเหตุ
# - ฐานข้อมูลใช้ postgres:18-alpine (ตรงกับ PostgreSQL 18 ที่ใช้ staging และ production)
# - `DATABASE_URL` ตอน build เป็น **BuildKit secret** ไม่ถูกฝังใน image
#   (ถ้าไม่ส่งมา build จะใช้ข้อมูลสำรองในโค้ด แล้วให้ ISR ดึงข้อมูลจริงภายใน 5 นาที)

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
# Tailwind v4 ใช้ไบนารีเนทีฟแยกตามแพลตฟอร์ม (lightningcss · @tailwindcss/oxide)
# ⚠️ npm อาจข้าม optional dependency เงียบ ๆ (npm/cli#4828 / ดาวน์โหลดล้มชั่วคราว)
#    ⇒ npm ci ผ่าน แต่ไปพังตอน build: "./app/globals.css: Cannot find module
#      '../lightningcss.linux-x64-musl.node'"
# ตรวจว่าโหลดไบนารีได้จริงหลังติดตั้ง; ถ้าไม่ครบให้ลงตัว musl ตรง ๆ แล้วตรวจซ้ำ (ไม่ผ่าน = build ล้มทันที)
RUN npm ci --no-audit --no-fund \
 && (node -e "require('lightningcss'); require('@tailwindcss/oxide')" \
     || (echo "native binding missing — installing linux-x64-musl binaries" \
         && npm install --no-save --no-audit --no-fund \
              "lightningcss-linux-x64-musl@$(node -p 'require("/app/node_modules/lightningcss/package.json").version')" \
              "@tailwindcss/oxide-linux-x64-musl@$(node -p 'require("/app/node_modules/@tailwindcss/oxide/package.json").version')" \
         && node -e "require('lightningcss'); require('@tailwindcss/oxide')"))

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_OUTPUT=standalone
# optional secret: id=database_url — ใช้ prerender หน้าทั้งหมดด้วยข้อมูลจริง
RUN --mount=type=secret,id=database_url,required=false \
    if [ -f /run/secrets/database_url ]; then export DATABASE_URL="$(cat /run/secrets/database_url)"; fi; \
    npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

# Ghostscript ใช้บีบอัด PDF ที่อัปโหลดจากฟอร์มติดต่อ (best-effort ≤500KB)
RUN apk add --no-cache ghostscript \
 && addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# ให้ named volume ของ cache สืบทอดเจ้าของที่เขียนได้
RUN mkdir -p /app/.next/cache && chown -R nextjs:nodejs /app/.next

USER nextjs
EXPOSE 8080
CMD ["node", "server.js"]

FROM base AS ops
ENV NODE_ENV=production
RUN apk add --no-cache postgresql18-client
COPY --from=deps /app/node_modules ./node_modules
COPY . .
CMD ["npm", "run", "db:status"]
