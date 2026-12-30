/**
 * แก้ "ลิงก์หน้ารายละเอียด" ที่หน้าเว็บเดิมชี้ผิดหน้า — เฉพาะเคสที่ตรวจจากของจริงแล้ว
 *
 * เคสจริง (2026-12-30 · หน้าหมวด instant-noodles 40599 ของเว็บเดิม):
 * - การ์ด "บะหมี่กึ่งสำเร็จรูปไวไวชาม รสต้มยำ(ดั้งเดิม)" ใช้รูปถูกต้อง (9d76f1…png)
 *   แต่ `<a>` รอบรูปชี้ไปหน้า 27913 (บะหมี่กึ่งสำเร็จรูปชามปรุงสำเร็จ)
 * - ลิงก์ที่ถูกต้อง 27920 อยู่ในตารางแยกด้านล่างซึ่งไม่มีทั้งรูปและชื่อสินค้า
 *   ⇒ `parseCategoryPage()` มองไม่เห็น (เก็บเฉพาะการ์ดที่มีรูปในช่องเดียวกัน)
 * - ผลเดิม: ตัวแกะได้ sourceId 27913 ซ้ำ ⇒ ตัวนำเข้าข้ามเป็นการ์ดซ้ำ → `p27920` หายไปจากเว็บใหม่
 *
 * กติกา: แก้เฉพาะเมื่อ sourceId + ข้อความชื่อ ตรงกับที่ระบุ และยังไม่มี sourceId ปลายทางอยู่ในหน้านั้น
 * (ถ้าวันหนึ่งเว็บเดิมแก้ลิงก์เองแล้ว จะไม่แก้ทับ/ไม่สร้างซ้ำ) — ไม่เดาจากรูปหรือลำดับ
 */

/** การ์ดที่ควรชี้หน้าไหน: sourceId นี้ + ชื่อมีข้อความนี้ → ต้องชี้ไป sourceId/detailPath นี้ */
export type ProductCardLinkFix = {
  readonly sourceId: string;
  readonly nameIncludes: string;
  readonly correctSourceId: string;
  readonly correctDetailPath: string;
};

export const PRODUCT_CARD_LINK_FIXES: Readonly<Record<string, readonly ProductCardLinkFix[]>> = {
  "instant-noodles": [
    {
      sourceId: "27913",
      nameIncludes: "รสต้มยำ(ดั้งเดิม)",
      correctSourceId: "27920",
      correctDetailPath:
        "/th/pages/27920-%E0%B8%9A%E0%B8%B0%E0%B8%AB%E0%B8%A1%E0%B8%B5%E0%B9%88%E0%B8%81%E0%B8%B6%E0%B9%88%E0%B8%87%E0%B8%AA%E0%B8%B3%E0%B9%80%E0%B8%A3%E0%B9%87%E0%B8%88%E0%B8%A3%E0%B8%B9%E0%B8%9B%E0%B8%8A%E0%B8%B2%E0%B8%A1%E0%B8%A3%E0%B8%AA%E0%B8%95%E0%B9%89%E0%B8%A1%E0%B8%A2%E0%B8%B3%20%28%E0%B8%AA%E0%B8%B9%E0%B8%95%E0%B8%A3%E0%B8%94%E0%B8%B1%E0%B9%89%E0%B8%87%E0%B9%80%E0%B8%94%E0%B8%B4%E0%B8%A1%29",
    },
  ],
};

type LinkLike = {
  readonly sourceId: string;
  readonly detailPath: string;
  readonly nameTh: string;
};

/**
 * คืนรายการการ์ดหลังแก้ลิงก์ (ไม่แก้ object เดิม)
 * - หมวดที่ไม่มีกฎ = คืนสำเนาตามเดิม
 * - ถ้าในหน้าเดียวกันมี sourceId ปลายทางอยู่แล้ว = ไม่แก้
 */
export function applyProductCardLinkFixes<T extends LinkLike>(categoryId: string, cards: readonly T[]): readonly T[] {
  const fixes = PRODUCT_CARD_LINK_FIXES[categoryId];
  if (fixes === undefined || fixes.length === 0) return [...cards];

  const present = new Set(cards.map((card) => card.sourceId));
  return cards.map((card) => {
    const fix = fixes.find(
      (candidate) =>
        candidate.sourceId === card.sourceId &&
        card.nameTh.includes(candidate.nameIncludes) &&
        !present.has(candidate.correctSourceId),
    );
    if (fix === undefined) return card;
    return { ...card, sourceId: fix.correctSourceId, detailPath: fix.correctDetailPath };
  });
}
