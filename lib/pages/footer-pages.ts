/**
 * หน้า "ส่วนท้ายเว็บ" ที่เพิ่มรอบ 428 — รางวัล · คำถามที่พบบ่อย · ประชาสัมพันธ์
 *
 * หน้ารอบนี้:
 * - เป็นแถวในตาราง `page` (in_menu = false) ⇒ แก้/เผยแพร่ได้จากตัวสร้างหน้าเว็บ
 * - อยู่ใน sitemap แม้ซ่อนจากเมนูหลัก (`MENU_HIDDEN_INDEXABLE_PAGE_IDS`)
 * - ลิงก์จากท้ายเว็บ (footer) ไม่ขึ้นเมนูหลัก
 *
 * ⚠️ แยกไฟล์นี้เพื่อไม่ให้ `lib/blocks/templates.ts` กับ `lib/pages/paths.ts` import กันวน
 */
export const FOOTER_PAGE_IDS = ["awards", "faq", "pr"] as const;

export type FooterPageId = (typeof FOOTER_PAGE_IDS)[number];

export const FOOTER_PAGE_PATHS: Readonly<Record<FooterPageId, string>> = {
  awards: "/about/awards",
  faq: "/faq",
  pr: "/pr",
};

export function isFooterPageId(value: string): value is FooterPageId {
  return (FOOTER_PAGE_IDS as readonly string[]).includes(value);
}
