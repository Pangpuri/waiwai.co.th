import { NextResponse } from "next/server";
import sharp from "sharp";

import { isDatabaseConfigured } from "@/lib/content/repository";
import { parseMediaResizeWidth } from "@/lib/media/image-info";
import { getMediaBinary } from "@/lib/media/repository";

/**
 * เสิร์ฟไฟล์ภาพจากคลังภาพ (อ่านจากฐานข้อมูล)
 *
 * - **อ่านเท่านั้น** (GET) — การอัปโหลดเป็น Server Action ที่ตรวจสิทธิ์แล้ว (ไม่ใช่เส้นทางนี้)
 * - id เป็น base64url ที่ตรวจรูปแบบก่อนแตะฐานข้อมูล (กันการยิงค่าขยะ)
 * - `immutable` ได้เพราะ id อ้างถึงเนื้อหาไฟล์เดียวตลอด (แก้ภาพ = ได้ id ใหม่)
 * - `nosniff` + `content-type` ที่อ่านจากหัวไฟล์จริงตอนอัปโหลด ⇒ เบราว์เซอร์ไม่ตีความเป็นอย่างอื่น
 */

const ID_PATTERN = /^[A-Za-z0-9_-]{8,32}$/;
const ICON_MAX_PX = 512;

export async function GET(request: Request, context: { readonly params: Promise<{ readonly id: string }> }) {
  const { id } = await context.params;

  if (!ID_PATTERN.test(id) || !isDatabaseConfigured()) {
    return new NextResponse(null, { status: 404 });
  }

  const media = await getMediaBinary(id);
  if (media === null) {
    return new NextResponse(null, { status: 404 });
  }

  /*
    รูปย่อสำหรับหน้าเว็บ (ไม่แก้ไฟล์ในคลัง):
    - `?icon=64` → จัตุรัส PNG พื้นขาว (favicon — เดิมโหลด PNG 1302×1302 = 149KB ทุกหน้า)
    - `?w=640`   → กว้างตามที่ขอ เป็น WebP (โลโก้ header — เบราว์เซอร์เลือกจาก srcSet)
    ค่าที่ไม่ผ่านตัวตรวจ = เสิร์ฟไฟล์ต้นฉบับเหมือนเดิม (ไม่ทำให้ภาพที่ใช้งานอยู่พัง)
  */
  const query = new URL(request.url).searchParams;
  const iconSize = parseMediaResizeWidth(query.get("icon"), ICON_MAX_PX);
  const width = iconSize === null ? parseMediaResizeWidth(query.get("w")) : null;
  let bytes: Buffer = media.data;
  let mime: string = media.mime;

  if (iconSize !== null) {
    try {
      bytes = await sharp(media.data)
        .resize({
          width: iconSize,
          height: iconSize,
          fit: "contain",
          withoutEnlargement: true,
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .png({ compressionLevel: 9 })
        .toBuffer();
      mime = "image/png";
    } catch {
      /* อ่าน/แปลงไม่ได้ ⇒ ใช้ไฟล์เดิม */
    }
  } else if (width !== null) {
    try {
      bytes = await sharp(media.data)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      mime = "image/webp";
    } catch {
      /* อ่าน/แปลงไม่ได้ ⇒ ใช้ไฟล์เดิม */
    }
  }

  /*
    ⚠️ ชื่อไฟล์ต้องเป็น ASCII เท่านั้น (เจอจริง 2026-10-02)
    HTTP header รับได้เฉพาะ ByteString (latin1) → ชื่อไฟล์ภาษาไทยทำให้ Next โยน
    `TypeError: Cannot convert argument to a ByteString` แล้วตอบ 500
    ⇒ ใช้ `filename*` แบบ RFC 5987 (percent-encoded UTF-8) ซึ่งเป็น ASCII ตลอด
  */
  const encodedName = encodeURIComponent(media.filename).replace(/['()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "content-type": mime,
      "content-length": String(bytes.length),
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-disposition": `inline; filename="image"; filename*=UTF-8''${encodedName}`,
    },
  });
}
