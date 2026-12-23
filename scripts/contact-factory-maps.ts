/**
 * `npm run contact:maps [-- --apply]`
 *
 * เติมมินิแมป Google Maps (โรงงาน 1/2) ให้เอกสารหน้า /contact ที่มีอยู่ในฐานข้อมูล
 * (ฉบับร่าง + ฉบับเผยแพร่) โดย **ไม่แตะเนื้อหาอื่น** — ใช้ `attachContactFactoryMaps()` ตัวเดียวกับหน้าเว็บ
 *
 * - ค่าเริ่มต้น = dry-run (ไม่เขียน)
 * - `--apply` = เขียนจริง + audit
 * - idempotent: รันซ้ำไม่มีอะไรเปลี่ยน
 */

import { closePool, getPool, isDatabaseConfigured } from "@/db/pool";
import { recordAudit } from "@/lib/audit/log";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { attachContactFactoryMaps } from "@/lib/contact/document";

const apply = process.argv.includes("--apply");
const actor = "contact-factory-maps";
const PAGE = "contact";

async function main(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.error("✗ ต้องมี DATABASE_URL (ดู .env.local)");
    process.exit(1);
  }

  const pool = getPool();
  const { rows } = await pool.query<{ status: string; document: unknown }>(
    `select status, document from page_document where page = $1 order by status`,
    [PAGE],
  );
  if (rows.length === 0) {
    console.log("ℹ️  ไม่พบเอกสารหน้า contact — ไม่มีอะไรต้องทำ");
    return;
  }

  for (const row of rows) {
    const parsed = parseBlockDocument(PAGE, row.document);
    if (!parsed.ok) {
      console.error(`✗ ${row.status}: เอกสารไม่ผ่าน parser — ข้าม`);
      continue;
    }
    const updated = attachContactFactoryMaps(parsed.document);
    const changed = JSON.stringify(updated) !== JSON.stringify(parsed.document);
    console.log(`${changed ? "•" : "✓"} ${row.status}: ${changed ? "จะเติมมินิแมปโรงงาน 1/2" : "มีมินิแมปครบแล้ว"}`);
    if (!changed || !apply) continue;

    await pool.query(
      `update page_document
          set document = $2::jsonb, updated_at = now(), updated_by = $3
        where page = $1 and status = $4`,
      [PAGE, JSON.stringify(updated), actor, row.status],
    );
    await recordAudit({ action: "pages-update", actorEmail: actor, target: `page:${PAGE}:${row.status}`, detail: "contact-factory-maps" });
  }

  console.log(apply ? "✓ เสร็จแล้ว" : "(dry-run) ใส่ --apply เพื่อเขียนจริง");
}

try {
  await main();
} finally {
  await closePool();
}
