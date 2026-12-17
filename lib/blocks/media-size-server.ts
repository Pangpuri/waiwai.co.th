import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  collectMediaPaths,
  mediaIdOfPath,
  type BlockMediaSizes,
  type MediaDimensions,
} from "@/lib/blocks/media-size";
import type { BlockDocument } from "@/lib/blocks/types";
import { readImageInfo } from "@/lib/media/image-info";
import { loadMediaSizes } from "@/lib/media/repository";

/**
 * โหลดขนาดจริงของภาพทุกใบที่เอกสารบล็อกอ้างถึง — ใช้จาก Server Component เท่านั้น
 *
 * ทำไมต้องมี
 * - ภาพในบล็อกเก็บแค่พาธ (`/media/<id>` หรือไฟล์ใน `public/`) ⇒ ตัวเรนเดอร์ไม่รู้สัดส่วน
 *   ก่อนภาพโหลด ⇒ ข้อความ/ปุ่มด้านล่างถูกดัน (CLS) และไม่มี `srcset` ให้มือถือโหลดภาพเล็กลง (LCP)
 * - ขนาดของ `/media/<id>` อยู่ในตาราง `media` (`width`/`height`) — อ่านครั้งเดียวเป็นชุด
 * - ไฟล์ใน `public/` อ่านหัวไฟล์เองด้วย `readImageInfo()` (ตัวเดียวกับตอนอัปโหลด)
 *
 * ⚠️ ห้ามทำให้หน้าเว็บล้ม: อ่านไม่ได้/ไม่มีไฟล์ = ข้ามภาพนั้น (ตัวเรนเดอร์ถอยไปใช้ `<img>` ธรรมดา)
 * ⚠️ แคชขนาดไฟล์ `public/` ไว้ในหน่วยความจำ (จำนวนไฟล์น้อยและไม่เปลี่ยนระหว่างรัน)
 */

const publicSizeCache = new Map<string, MediaDimensions | null>();

async function publicImageDimensions(publicPath: string): Promise<MediaDimensions | null> {
  if (publicSizeCache.has(publicPath)) return publicSizeCache.get(publicPath) ?? null;

  try {
    const cleanPath = publicPath.split(/[?#]/, 1)[0] ?? "";
    if (cleanPath === "" || !cleanPath.startsWith("/") || cleanPath.startsWith("//") || cleanPath.includes("..")) {
      publicSizeCache.set(publicPath, null);
      return null;
    }

    const bytes = await readFile(path.join(process.cwd(), "public", cleanPath));
    const info = readImageInfo(bytes);
    const dimensions =
      info !== null && info.width !== null && info.height !== null && info.width > 0 && info.height > 0
        ? { width: info.width, height: info.height }
        : null;
    publicSizeCache.set(publicPath, dimensions);
    return dimensions;
  } catch {
    publicSizeCache.set(publicPath, null);
    return null;
  }
}

export async function loadBlockMediaSizes(document: BlockDocument): Promise<BlockMediaSizes> {
  const paths = collectMediaPaths(document);
  if (paths.length === 0) return {};

  const mediaEntries: { readonly path: string; readonly id: string }[] = [];
  const publicPaths: string[] = [];
  for (const mediaPath of paths) {
    const id = mediaIdOfPath(mediaPath);
    if (id === null) publicPaths.push(mediaPath);
    else mediaEntries.push({ path: mediaPath, id });
  }

  const result: Record<string, MediaDimensions> = {};

  if (mediaEntries.length > 0) {
    try {
      const sizes = await loadMediaSizes(mediaEntries.map((entry) => entry.id));
      for (const entry of mediaEntries) {
        const size = sizes.get(entry.id);
        if (size !== undefined && size.width !== null && size.height !== null && size.width > 0 && size.height > 0) {
          result[entry.path] = { width: size.width, height: size.height };
        }
      }
    } catch {
      /* อ่านคลังภาพไม่ได้ = ไม่มีขนาด (ไม่ทำให้หน้าพัง) */
    }
  }

  const publicSizes = await Promise.all(
    publicPaths.map(async (publicPath) => [publicPath, await publicImageDimensions(publicPath)] as const),
  );
  for (const [publicPath, dimensions] of publicSizes) {
    if (dimensions !== null) result[publicPath] = dimensions;
  }

  return result;
}
