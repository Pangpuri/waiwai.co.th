/**
 * เติมลิงก์หน้า "ส่วนท้ายเว็บ" (รางวัล · FAQ · ประชาสัมพันธ์) ให้ footer ที่บันทึกในฐานข้อมูล — รอบ 428
 *
 * ```bash
 * npm run footer:links              # อัปเดตฉบับร่าง + เผยแพร่ (idempotent)
 * npm run footer:links -- --dry-run # ดูว่าจะเปลี่ยนอะไร
 * ```
 *
 * ทำไมต้องมี: production มีแถว `chrome-footer` ของตัวเอง (แก้ labels/พื้น/social ไว้) ⇒
 * การเปลี่ยนค่าเริ่มต้นในโค้ด (`FOOTER_COLUMNS`) ไม่ทำให้ footer ที่บันทึกไว้เปลี่ยนตาม
 * สคริปต์นี้จึงเติมเฉพาะลิงก์ที่ขาด โดยคงค่าอื่นทั้งหมดของ footer เดิมไว้
 */
import { closePool, isDatabaseConfigured } from "@/db/pool";
import { loadDocumentRow, publishDraft, saveJsonDraft } from "@/lib/blocks/repository";
import {
  FOOTER_PAGE_KEY,
  ensureFooterPageLinks,
  footerErrorsOf,
  parseFooterConfig,
  validateFooterConfig,
} from "@/lib/chrome/footer";
import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";
import { prepareTargetRun } from "./target-env.ts";

const ACTOR = "import:footer-pages/428";
const NOTE = "footer-pages-428";

const target = prepareTargetRun(process.argv.slice(2), process.env, { log: console.log, error: console.error });
if (!target.ok) process.exit(1);
const dryRun = target.argv.includes("--dry-run");

async function main(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.error("✗ ต้องมี DATABASE_URL");
    process.exit(1);
  }

  const published = await loadDocumentRow(FOOTER_PAGE_KEY, "published");
  const draft = published === null ? await loadDocumentRow(FOOTER_PAGE_KEY, "draft") : null;
  const base = published ?? draft;
  if (base === null) {
    console.log("ℹ️ ยังไม่มี chrome-footer ที่บันทึกไว้ — ค่าเริ่มต้นในโค้ดมีลิงก์ใหม่แล้ว (ไม่ต้องทำอะไร)");
    return;
  }

  const parsed = parseFooterConfig(base.raw, th);
  if (!parsed.ok) {
    console.error("✗ footer ที่บันทึกไว้ไม่ผ่าน parser:");
    for (const problem of parsed.problems) console.error(`   · ${problem}`);
    process.exit(1);
  }

  const labels = {
    awards: { th: th.footer.links.awards, en: en.footer.links.awards },
    faq: { th: th.footer.links.faq, en: en.footer.links.faq },
    pr: { th: th.footer.links.pr, en: en.footer.links.pr },
  };
  const next = ensureFooterPageLinks(parsed.config, labels);

  if (JSON.stringify(next) === JSON.stringify(parsed.config)) {
    console.log("✓ footer มีลิงก์ รางวัล · FAQ · ประชาสัมพันธ์ ครบแล้ว (ไม่เปลี่ยนอะไร)");
    return;
  }

  const errors = footerErrorsOf(validateFooterConfig(next));
  if (errors.length > 0) {
    console.error("✗ footer หลังเติมลิงก์ไม่ผ่าน validator:");
    for (const error of errors) console.error(`   · ${error.code} — ${error.detail ?? ""} (${error.path})`);
    process.exit(1);
  }

  for (const group of next.groups) {
    console.log(`   · ${group.id}: ${group.links.map((link) => `${link.id}=${link.href}`).join(" · ")}`);
  }

  if (dryRun) {
    console.log("(dry-run) ไม่เขียนอะไรลงฐานข้อมูล");
    return;
  }

  await saveJsonDraft(FOOTER_PAGE_KEY, next, ACTOR);
  const { revision } = await publishDraft(FOOTER_PAGE_KEY, ACTOR, NOTE, { requireBlocks: false });
  console.log(`✓ อัปเดต footer แล้ว (เผยแพร่รุ่นที่ ${String(revision)})`);
}

await main();
await closePool();
