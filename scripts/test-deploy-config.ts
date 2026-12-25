import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import nextConfig from "../next.config.ts";
import { CSP_REQUIRED_DIRECTIVES, contentSecurityPolicy } from "@/lib/security/csp";

/**
 * ด่านของ "การตั้งค่าตอน deploy" — กันเคสที่ตั้งไว้ผิดที่จนเว็บจริงไม่มีผล
 *
 * บทเรียนรอบที่ 21: header ความปลอดภัยถูกตั้งใน `netlify.toml` มาตลอด แต่ผู้ใช้ย้ายไป deploy
 * บน **Vercel** ซึ่งอ่านไฟล์นั้นไม่ได้ → เว็บจริงจะไม่มี header เหล่านี้เลยโดยไม่มีใครรู้
 * ด่านนี้จึงบังคับให้ค่าอยู่ใน `next.config.ts` ซึ่งเป็นที่ที่ Next ใช้จริงทุกโฮสต์
 */

const PROJECT_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

/** header ที่ต้องมีบนทุกเส้นทาง (ค่าต้องตรงกับที่ตกลงกันไว้) */
const REQUIRED_HEADERS: readonly (readonly [string, string])[] = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["X-Frame-Options", "SAMEORIGIN"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
];

test("next.config.ts: ต้องตั้ง header ความปลอดภัยครบและครอบทุกเส้นทาง", async () => {
  const headers = nextConfig.headers;
  assert.equal(typeof headers, "function", "next.config.ts ต้องมี headers() (ย้ายมาจาก netlify.toml)");

  if (typeof headers !== "function") return;

  const rules = await headers();
  const globalRule = rules.find((rule) => rule.source === "/(.*)");
  assert.ok(globalRule, 'ต้องมีกฎที่ source = "/(.*)" (ทุกเส้นทาง)');

  const values = new Map((globalRule?.headers ?? []).map((entry) => [entry.key, entry.value]));

  for (const [key, expected] of REQUIRED_HEADERS) {
    assert.equal(values.get(key), expected, `header ${key} ต้องเป็น "${expected}"`);
  }
});

test("next.config.ts: ตั้ง Content-Security-Policy จากแหล่งความจริงเดียว (แบบไม่ใช้ nonce)", async () => {
  const headers = nextConfig.headers;
  if (typeof headers !== "function") return;

  const rules = await headers();
  const globalRule = rules.find((rule) => rule.source === "/(.*)");
  const csp = globalRule?.headers.find((entry) => entry.key.toLowerCase() === "content-security-policy")?.value;

  assert.equal(typeof csp, "string", "ต้องมี header Content-Security-Policy ที่กฎ catch-all");
  if (typeof csp !== "string") return;

  for (const [directive, expected] of Object.entries(CSP_REQUIRED_DIRECTIVES)) {
    assert.ok(csp.includes(`${directive} ${expected}`), `CSP ต้องมี ${directive} ${expected}`);
  }

  /* ⭐ ต้องไม่ใช้ nonce — เอกสาร Next ยืนยันว่า nonce บังคับทุกหน้าเป็น dynamic (ปิด ISR) */
  assert.ok(!csp.includes("nonce-"), "ห้ามใช้ nonce (จะปิด ISR/CDN cache — ดู lib/security/csp.ts)");

  /* ⚠️ ต้องเป็น 'self' ไม่ใช่ 'none' — หลังบ้านฝัง iframe พรีวิวของตัวเอง */
  assert.ok(csp.includes("frame-ancestors 'self'"), "frame-ancestors ต้องเป็น 'self' ไม่งั้นพรีวิวหลังบ้านพัง");
  assert.ok(
    csp.includes("frame-src 'self' https://www.youtube-nocookie.com"),
    "frame-src ต้องยอมให้พรีวิวของเรา + ผู้เล่น YouTube (nocookie) เท่านั้น",
  );

  /* ค่าต้องตรงกับที่โมดูลกลางสร้าง (กันแก้ที่เดียวแล้วหลุด) */
  assert.equal(csp, contentSecurityPolicy({ isDev: false }), "CSP ต้องมาจาก lib/security/csp.ts");
});

test("netlify.toml: ต้องไม่ตั้ง header ซ้ำกับ next.config.ts", () => {
  const netlify = readFileSync(path.join(PROJECT_ROOT, "netlify.toml"), "utf8");
  const activeLines = netlify
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");

  // แหล่งความจริงเดียวคือ next.config.ts — ถ้าตั้งซ้ำสองที่จะเพี้ยนหากันเงียบ ๆ
  assert.ok(
    !activeLines.includes("[[headers]]"),
    "netlify.toml ต้องไม่ตั้ง [[headers]] อีกแล้ว — แก้ที่ next.config.ts เท่านั้น",
  );
});

/* ── Docker self-host (รอบ 370) — กันการเผลอเปลี่ยนพอร์ต/volume จน deploy พัง ── */

function projectFile(relativePath: string): string {
  return readFileSync(path.join(PROJECT_ROOT, relativePath), "utf8");
}

test("Dockerfile: ต้องเป็น standalone, ฟัง port 8080, และมี target runner/ops", () => {
  const dockerfile = projectFile("deploy/Dockerfile");

  assert.match(dockerfile, /ENV\s+PORT=8080/, "Dockerfile ต้องตั้ง PORT=8080");
  assert.match(dockerfile, /EXPOSE\s+8080/, "Dockerfile ต้อง EXPOSE 8080");
  assert.match(dockerfile, /ENV\s+NEXT_OUTPUT=standalone/, "Dockerfile ต้อง build แบบ standalone");
  assert.match(dockerfile, /AS\s+runner/, "ต้องมี target runner");
  assert.match(dockerfile, /AS\s+ops/, "ต้องมี target ops สำหรับ migrate/roles");
  assert.match(dockerfile, /--mount=type=secret,id=database_url/, "DATABASE_URL ตอน build ต้องเป็น BuildKit secret");
  assert.match(dockerfile, /RUN apk add --no-cache ghostscript/, "runner ต้องมี Ghostscript สำหรับบีบ PDF");
});

test("Dockerfile: ต้องตรวจไบนารีเนทีฟของ Tailwind หลัง npm ci (Alpine/musl)", () => {
  const dockerfile = projectFile("deploy/Dockerfile");

  assert.ok(dockerfile.includes("npm ci"), "deps ยังต้องติดตั้งจาก lockfile ด้วย npm ci");
  assert.ok(
    dockerfile.includes("require('lightningcss')") && dockerfile.includes("require('@tailwindcss/oxide')"),
    "ต้องตรวจว่า lightningcss / @tailwindcss/oxide โหลดได้จริงหลัง npm ci",
  );
  assert.ok(
    dockerfile.includes("lightningcss-linux-x64-musl@") && dockerfile.includes("@tailwindcss/oxide-linux-x64-musl@"),
    "ถ้าไบนารี musl ขาด ต้องติดตั้งแพ็กเกจแพลตฟอร์มตรง ๆ ก่อน build",
  );
  assert.ok(
    !/^\s*RUN\s+npm ci\s*$/m.test(dockerfile),
    "ห้ามกลับไปใช้ RUN npm ci เปล่า ๆ (npm อาจข้าม optional dep แล้ว build ล้มทีหลัง)",
  );
});

test("build.sh: ต้อง build จากใน deploy ด้วย -f Dockerfile และรอ DB healthy", () => {
  const script = projectFile("deploy/build.sh");

  assert.ok(script.includes("-f Dockerfile"), "build.sh รันจาก deploy/ ต้องใช้ -f Dockerfile");
  assert.ok(!script.includes("-f deploy/Dockerfile"), "ห้ามใช้ -f deploy/Dockerfile (จะกลายเป็น deploy/deploy/Dockerfile)");
  assert.ok(script.includes("docker compose up -d --wait db"), "ต้องรอ DB healthy ก่อน build");
  assert.ok(script.includes("--network=host"), "ต้องใช้ host network เพื่อต่อ DB ตอน prerender");
  assert.ok(script.includes("docker compose build ops"), "build.sh ต้อง build image ops ล่าสุดสำหรับ cron/db:*");
});

test("backup: ต้องมี retention GFS และ cron ครบ (กันดิสก์เต็มระยะยาว)", () => {
  const backup = projectFile("deploy/backup.sh");
  const prune = projectFile("deploy/prune-backups.sh");
  const cron = projectFile("deploy/cron.example");
  const logrotate = projectFile("deploy/waiwai-logrotate.conf");

  assert.ok(backup.includes("./prune-backups.sh"), "backup.sh ต้องเรียก prune-backups.sh หลังสำรองสำเร็จ");
  assert.match(backup, /umask 077/, "ไฟล์ backup มีข้อมูลส่วนบุคคล ต้องจำกัดสิทธิ์การอ่าน");
  assert.match(prune, /KEEP_DAILY=7/);
  assert.match(prune, /KEEP_WEEKLY=4/);
  assert.match(prune, /KEEP_MONTHLY=3/);
  assert.ok(prune.includes("rm -f \"$dir/$base\" \"$dir/$base.sha256\""), "ต้องลบ .sha256 คู่กับ .dump");
  assert.ok(prune.includes("--dry-run"), "ต้องมี dry-run ไว้ทดสอบก่อนลบจริง");

  assert.ok(cron.includes("0 3 * * *") && cron.includes("./backup.sh"), "ต้องมี cron backup ทุกวัน 03:00");
  assert.ok(cron.includes("30 3 * * 0") && cron.includes("./check-restore.sh"), "ต้องมี cron check-restore รายสัปดาห์");
  assert.ok(cron.includes("15 3 * * *") && cron.includes("db:purge"), "ต้องมี cron db:purge ทุกวัน");
  assert.ok(cron.includes("*/5 * * * *") && cron.includes("db:publish-scheduled"), "ต้องมี cron publish-scheduled ทุก 5 นาที");
  assert.ok(cron.includes("0 4 * * 1") && cron.includes("recipes:views"), "ต้องมี cron recipes:views รายสัปดาห์");
  assert.ok(cron.includes("docker builder prune -f"), "ต้องมี cron prune Docker build cache");

  assert.ok(logrotate.includes("/var/log/waiwai-*.log"), "ต้องมี logrotate สำหรับ log ของ cron");
  assert.ok(logrotate.includes("rotate 8"), "เก็บ log ย้อนหลังแบบจำกัดจำนวน");
});

test("OpenResty HTTPS: proxy ไป 8080 + ACME + certbot renewal", () => {
  const http = projectFile("deploy/openresty/waiwai-http.conf");
  const https = projectFile("deploy/openresty/waiwai-https.conf");
  const script = projectFile("deploy/enable-https.sh");

  for (const conf of [http, https]) {
    assert.ok(conf.includes("proxy_pass http://127.0.0.1:8080"), "vhost ต้อง proxy ไป app ที่ 127.0.0.1:8080");
    assert.ok(conf.includes("server_name __DOMAIN__ __ALT__"), "vhost ต้องมี server_name สำหรับโดเมน");
    assert.ok(conf.includes("/.well-known/acme-challenge/"), "ต้องมี ACME challenge path");
  }

  assert.ok(
    https.includes("ssl_certificate /usr/local/openresty/nginx/conf/ssl/__DOMAIN__/fullchain.pem"),
    "HTTPS vhost ต้องชี้ cert ที่ติดตั้งโดย script",
  );

  /* canonical host = www (__DOMAIN__) — apex (__ALT__) ต้อง 301 ไป www ไม่ใช่ให้ทั้งสองโฮสต์เสิร์ฟซ้ำ */
  assert.ok(
    https.includes("return 301 https://__DOMAIN__$request_uri;"),
    "HTTP และ HTTPS apex ต้อง 301 ไป https://__DOMAIN__ (คง path/query เดิม)",
  );
  assert.ok(!https.includes("return 301 https://$host$request_uri;"), "ห้าม redirect กลับไป host เดิม (apex จะไม่ถูกยุบไป www)");
  assert.ok(https.includes("server_name __ALT__;"), "ต้องมี server block แยกของ apex (__ALT__)");
  assert.ok(https.includes("server_name __DOMAIN__;"), "ต้องมี server block ของ canonical host (__DOMAIN__)");
  assert.ok(
    https.indexOf("server_name __DOMAIN__;") < https.indexOf("server_name __ALT__;"),
    "server block ของ canonical host ต้องมาก่อน apex (default server ฝั่ง 443)",
  );
  assert.ok(script.includes("certbot certonly --webroot"), "script ต้องขอ cert ด้วย certbot webroot");
  assert.ok(script.includes("ADMIN_COOKIE_INSECURE"), "script ต้องปิด cookie insecure หลังเปิด HTTPS");
  assert.ok(script.includes("APP_BIND=127.0.0.1"), "script ต้องผูก app ไว้ที่ 127.0.0.1");
});

test("docker-compose: เปิด 8080 สู่ host และไม่เปิด Postgres สู่ภายนอก", () => {
  const compose = projectFile("deploy/docker-compose.yml");

  assert.match(compose, /postgres:18-alpine/, "ต้องใช้ PostgreSQL 18 ให้ตรงกับ dump");
  assert.ok(
    compose.includes("${APP_PORT:-8080}:8080"),
    "app ต้อง map host 8080 → container 8080",
  );
  assert.ok(
    compose.includes("127.0.0.1:${DB_HOST_PORT:-55432}:5432"),
    "Postgres ต้อง bind แค่ 127.0.0.1 (ไม่เปิดฐานข้อมูลสู่ภายนอก)",
  );
  assert.ok(
    compose.includes("db-data:/var/lib/postgresql"),
    "PG18 ต้อง mount ที่ /var/lib/postgresql (ไม่ใช่ .../data)",
  );
});

test("docker-compose: build app ต้องส่ง BUILD_DATABASE_URL เป็น BuildKit secret + ใช้ network host (กัน `up --build` bake ข้อมูลสำรอง)", () => {
  const compose = projectFile("deploy/docker-compose.yml");

  /* app.build ต้องใช้ network host เพราะ BUILD_DATABASE_URL ชี้ 127.0.0.1:DB_HOST_PORT */
  assert.match(
    compose,
    /target: runner\s+#[\s\S]*?network: host[\s\S]*?secrets:\s*\n\s*- database_url/,
    "app.build ต้องมี network: host + secret database_url",
  );
  /* secret ต้องมาจาก environment BUILD_DATABASE_URL (ใน deploy/.env) ไม่ใช่ค่าฝังในไฟล์ */
  assert.match(
    compose,
    /^secrets:\s*\n\s*database_url:\s*\n\s*environment: BUILD_DATABASE_URL/m,
    "secret database_url ต้องมาจาก environment BUILD_DATABASE_URL",
  );
  assert.ok(!compose.includes("CHANGE_ME"), "ห้ามฝังรหัสผ่าน/ค่าจริงใน docker-compose.yml");
});

test("package.json: ต้องมี sharp สำหรับ image optimization บน self-host", () => {
  const pkg = JSON.parse(projectFile("package.json")) as {
    dependencies?: Record<string, string>;
  };
  assert.equal(typeof pkg.dependencies?.["sharp"], "string", "ต้องเพิ่ม sharp ใน dependencies");
});

test(".dockerignore: ต้องกัน secret/backup แต่ไม่กัน public หรือโฟลเดอร์แอป", () => {
  const lines = projectFile(".dockerignore")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));

  assert.ok(lines.includes("**/.env"), "ต้องกันไฟล์ .env ทุกชั้น");
  assert.ok(lines.includes("backups"), "ต้องกันโฟลเดอร์ backups (มี PII)");
  assert.ok(!lines.includes("public"), "ห้ามกัน public — build ต้องใช้ภาพ/ไฟล์ static");
  assert.ok(!lines.includes("app"), "ห้ามกัน app — build ต้องใช้ซอร์ส");
  assert.ok(lines.includes("/products"), "โฟลเดอร์ต้นทาง products ต้องถูกกันแบบ anchored เท่านั้น");
});
