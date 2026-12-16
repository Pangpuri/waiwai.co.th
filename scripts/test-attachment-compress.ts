import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

import {
  compressContactAttachment,
  compressImageToJpeg,
  compressPdf,
} from "@/lib/forms/attachment-compress";

const PROJECT_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const MAX = 500 * 1024;

function noisyRaw(width: number, height: number): Buffer {
  const raw = Buffer.alloc(width * height * 3);
  let state = 0x12345678;
  for (let index = 0; index < raw.length; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    raw[index] = state & 0xff;
  }
  return raw;
}

test("compressImageToJpeg: รูป PNG ใหญ่ถูกบีบเหลือ JPEG ≤ 500KB", async () => {
  const png = await sharp(noisyRaw(1000, 750), { raw: { width: 1000, height: 750, channels: 3 } })
    .png()
    .toBuffer();
  assert.ok(png.length > MAX, `ภาพทดสอบต้องใหญ่กว่า 500KB (ได้ ${png.length})`);

  const compressed = await compressImageToJpeg(new Uint8Array(png), MAX);
  assert.ok(compressed.length <= MAX, `ต้องไม่เกิน 500KB (ได้ ${compressed.length})`);
  assert.deepEqual([...compressed.subarray(0, 3)], [0xff, 0xd8, 0xff], "ต้องเป็น JPEG");

  const meta = await sharp(Buffer.from(compressed)).metadata();
  assert.equal(meta.format, "jpeg");
  assert.ok((meta.width ?? 0) <= 1000);
});

test("compressImageToJpeg: PNG โปร่งใสถูก flatten เป็นพื้นขาว (ไม่มี alpha)", async () => {
  const png = await sharp({
    create: { width: 120, height: 80, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();

  const compressed = await compressImageToJpeg(new Uint8Array(png), MAX);
  const meta = await sharp(Buffer.from(compressed)).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.hasAlpha, false);
});

test("compressPdf: ไม่มี Ghostscript = คืนไบต์เดิม (fallback ปลอดภัย)", async () => {
  const pdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n");
  const noCandidates = await compressPdf(pdf, { gsCandidates: [] });
  assert.deepEqual([...noCandidates], [...pdf]);

  const missing = await compressPdf(pdf, { gsCandidates: ["definitely-not-a-real-gs-binary-xyz"], timeoutMs: 1000 });
  assert.deepEqual([...missing], [...pdf]);
});

test("compressContactAttachment: PNG → JPEG นามสกุล .jpg และขนาดตรง", async () => {
  const png = await sharp(noisyRaw(200, 150), { raw: { width: 200, height: 150, channels: 3 } })
    .png()
    .toBuffer();
  const result = await compressContactAttachment({
    filename: "photo.png",
    mime: "image/png",
    data: new Uint8Array(png),
  });

  assert.equal(result.mime, "image/jpeg");
  assert.equal(result.filename, "photo.jpg");
  assert.equal(result.sizeBytes, result.data.length);
  assert.ok(result.sizeBytes <= MAX);
  assert.deepEqual([...result.data.subarray(0, 3)], [0xff, 0xd8, 0xff]);
});

test("โลโก้หัวอีเมล public/email/maillogo.png มีจริง ขนาดพอดี และไม่ใหญ่เกินภาพตัวอย่าง", async () => {
  const logoPath = path.join(PROJECT_ROOT, "public", "email", "maillogo.png");
  const bytes = readFileSync(logoPath);
  assert.ok(statSync(logoPath).size < 50 * 1024, "โลโก้ในอีเมลควรเล็ก (KB ต้น ๆ)");
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const meta = await sharp(bytes).metadata();
  assert.equal(meta.format, "png");
  assert.equal(meta.width, 320);
  assert.equal(meta.height, 213);
});
