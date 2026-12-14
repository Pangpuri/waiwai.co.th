/**
 * “ชาร์ทสีเริ่มต้น” ของบล็อก (รอบ 379)
 *
 * เรียงตามที่เจ้าของกำหนด: แดง → แดงอ่อน → เหลือง → ครีม → เทา → ขาว
 * - เป็น **แหล่งความจริงเดียว** ของค่าเริ่มต้นที่แสดงในเมนู “สีธีมเว็บ”
 * - ตัวเลือกพื้นหลังของบล็อกต้องอิงชุดนี้ (มีเทสต์กันไม่ให้หลุด)
 * - `swatchClass` ใช้แสดงชาร์ท · `blockClass` ใช้เป็นพื้นบล็อกจริง
 * - `theme` เป็นตัวเลือกเสริม “ตามธีมเว็บ” ไม่นับเป็นสีพื้นฐาน
 *
 * ⚠️ ยังไม่เพิ่มสีใหม่ — คลาสทั้งหมดชี้กลับไปยังโทเคนแบรนด์/ธีมที่มีอยู่
 */

export const BASE_PALETTE = [
  {
    id: "red",
    label: "แดง",
    token: "--palette-base-red",
    swatchClass: "site-palette-swatch-red",
    blockClass: "block-palette-red",
  },
  {
    id: "brand",
    label: "แดงอ่อน",
    token: "--palette-base-red-light",
    swatchClass: "site-palette-swatch-brand",
    blockClass: "block-palette-brand",
  },
  {
    id: "yellow",
    label: "เหลือง",
    token: "--palette-base-yellow",
    swatchClass: "site-palette-swatch-yellow",
    blockClass: "block-palette-yellow",
  },
  {
    id: "cream",
    label: "ครีม",
    token: "--palette-base-cream",
    swatchClass: "site-palette-swatch-cream",
    blockClass: "block-palette-cream",
  },
  {
    id: "subtle",
    label: "เทา",
    token: "--palette-base-subtle",
    swatchClass: "site-palette-swatch-subtle",
    blockClass: "block-palette-subtle",
  },
  {
    id: "white",
    label: "ขาว",
    token: "--palette-base-white",
    swatchClass: "site-palette-swatch-white",
    blockClass: "block-palette-white",
  },
] as const;

export type BasePaletteId = (typeof BASE_PALETTE)[number]["id"];

export const BASE_PALETTE_IDS: readonly BasePaletteId[] = BASE_PALETTE.map((entry) => entry.id);

export function basePaletteEntry(id: BasePaletteId): (typeof BASE_PALETTE)[number] {
  const found = BASE_PALETTE.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`ไม่พบสีพื้นฐาน: ${id}`);
  return found;
}
