import type { Block } from "@/lib/blocks/types";

/**
 * ขนาดภาพของบล็อก (พาธ → width/height จริง)
 *
 * ใช้สองทาง
 * - หน้าเว็บจริง: `loadBlockMediaSizes()` (เซิร์ฟเวอร์) อ่านขนาดจากคลังภาพ/ไฟล์ใน `public/`
 *   ⇒ `<img>`/`next/image` รู้สัดส่วนล่วงหน้า = ไม่มี layout shift (CLS)
 * - พรีวิวหลังบ้าน: ไม่มีแผนที่นี้ ⇒ ตัวเรนเดอร์ถอยไปใช้ `<img>` แบบเดิม (ยังทำงานได้ครบ)
 *
 * ไฟล์นี้เป็น pure module — ห้าม import `node:fs`/ฐานข้อมูล (ใช้ได้ทั้ง client และ server)
 */

export type MediaDimensions = {
  readonly width: number;
  readonly height: number;
};

/** คีย์ = พาธในโปรเจกต์ (เช่น `/media/<id>` หรือ `/contact/om-yai-map.jpg`) */
export type BlockMediaSizes = Readonly<Record<string, MediaDimensions>>;

const MEDIA_PATH_PATTERN = /^\/media\/([A-Za-z0-9_-]{8,32})$/;

/** ดึง id ของภาพในคลังจากพาธ `/media/<id>` — ไม่ใช่พาธคลัง = null */
export function mediaIdOfPath(path: string): string | null {
  const match = MEDIA_PATH_PATTERN.exec(path.trim());
  return match === null ? null : (match[1] ?? null);
}

function isLocalPath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !value.includes("..");
}

/**
 * ไล่เก็บ "พาธภาพ" ทั้งหมดในเอกสารบล็อก (รวมบล็อกซ้อน/การ์ด/สไลด์/แกลเลอรี)
 *
 * ภาพทุกชนิดในเอกสารบล็อกเก็บที่ฟิลด์ `path` (มติ D9) ⇒ เดินดูทุกออบเจ็กต์ที่มี `path`
 * เป็นข้อความที่ขึ้นต้นด้วย `/` แล้วตัดค่าซ้ำ · เรียงตามลำดับที่พบในเอกสาร
 */
export function collectMediaPaths(value: unknown): readonly string[] {
  const found = new Set<string>();

  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (value === null || typeof value !== "object") return;

    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === "path" && typeof child === "string") {
        const trimmed = child.trim();
        if (isLocalPath(trimmed)) found.add(trimmed);
        continue;
      }
      walk(child);
    }
  };

  walk(value);
  return [...found];
}

/**
 * หา id ของบล็อกแรกที่จะเรนเดอร์ภาพจริง (รวมบล็อกลูกใน "แถว")
 *
 * ใช้ตัดสินว่าภาพไหนควร `loading="eager"` + `fetchPriority="high"` — ต้องเป็นภาพแรกที่ผู้ชมเห็น
 * ไม่ใช่แค่ "บล็อกแรก" เพราะบางหน้าเริ่มด้วยหัวข้อ/ข้อความที่ไม่มีภาพ (เช่น /about/executives)
 */
export function firstMediaBlockId(blocks: readonly Block[]): string | null {
  for (const block of blocks) {
    if (block.type === "row") {
      for (const column of block.columns) {
        const nested = firstMediaBlockId(column.blocks);
        if (nested !== null) return nested;
      }
      continue;
    }
    if (collectMediaPaths(block).length > 0) return block.id;
  }
  return null;
}
