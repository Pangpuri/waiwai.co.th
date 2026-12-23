/**
 * แผนที่ฝัง (iframe) ในบล็อกการ์ด — ใช้กับหน้า /contact (โรงงาน 1 และ 2)
 *
 * ข้อกำหนดความปลอดภัย
 * - อนุญาตเฉพาะ Google Maps embed (`https://www.google.com/maps/embed?...`)
 *   ⇒ ข้อมูลจาก DB/หลังบ้านไม่มีทางกลายเป็น iframe ไปโดเมนอื่น
 * - ค่าที่ไม่ผ่าน = ไม่เรนเดอร์ (fail closed)
 * - ต้องมี `title` (a11y) และโหลดแบบ lazy
 */

/** โดเมนเดียวที่อนุญาตให้ฝังแผนที่ (ต้องตรงกับ `frame-src` ใน `lib/security/csp.ts`) */
export const GOOGLE_MAPS_EMBED_ORIGIN = "https://www.google.com";

export function isSafeMapEmbedSrc(src: string): boolean {
  const trimmed = src.trim();
  if (trimmed === "" || trimmed.includes("<") || trimmed.includes(">") || trimmed.includes('"')) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" && url.origin === GOOGLE_MAPS_EMBED_ORIGIN && url.pathname.startsWith("/maps/embed");
  } catch {
    return false;
  }
}
