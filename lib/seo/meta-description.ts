/**
 * Meta description สำหรับ Bing/Google — ยาวไม่เกิน 160 ตัวอักษร
 *
 * Bing Webmaster Tools (SEO Audit) เตือน "Meta description too long or too short"
 * เมื่อความยาวอยู่นอกช่วง 25–160 ตัวอักษร
 * - ข้อความจากเนื้อหา (คำอธิบายหมวดสินค้า / excerpt ข่าว) มักยาวเกิน ⇒ ตัดที่ขอบคำ/ช่องว่างเมื่อทำได้
 * - ภาษาไทยไม่มีช่องว่างระหว่างคำ ⇒ ตัดตรงความยาวที่กำหนดแล้วต่อด้วย `…`
 * - นับเป็น code point (ไม่ตัดกลาง surrogate pair/emoji)
 */
export const META_DESCRIPTION_MAX_LENGTH = 160;
export const META_DESCRIPTION_MIN_LENGTH = 25;

export function metaDescriptionOf(text: string, maxLength: number = META_DESCRIPTION_MAX_LENGTH): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized === "") return "";

  const limit = Number.isFinite(maxLength)
    ? Math.max(2, Math.floor(maxLength))
    : META_DESCRIPTION_MAX_LENGTH;
  const characters = Array.from(normalized);
  if (characters.length <= limit) return normalized;

  const budget = limit - 1; /* กันที่ไว้ให้ `…` 1 ตัว */
  const rawCut = characters.slice(0, budget).join("");
  const lastSpace = rawCut.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(rawCut.length * 0.75) ? rawCut.slice(0, lastSpace) : rawCut;
  const trimmed = cut.replace(/[\s,.;:!?\-–—]+$/u, "").trim();
  return `${trimmed === "" ? rawCut : trimmed}…`;
}
