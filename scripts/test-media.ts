import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { codeOf } from "./source-scan.ts";

import { MAX_UPLOAD_BYTES, extensionFor, readImageInfo, safeFilename } from "@/lib/media/image-info";

/** เทสต์การตรวจภาพจากหัวไฟล์ (ไม่เชื่อ File.type จากเบราว์เซอร์) */

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

function concat(...parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** PNG สังเคราะห์: magic + IHDR (ความกว้าง/สูงที่ offset 16/20) */
function syntheticPng(width: number, height: number): Uint8Array {
  const header = new Uint8Array(24);
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(header.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return header;
}

/** JPEG สังเคราะห์: SOI + APP0 + SOF0 (สูง 640 · กว้าง 800) */
function syntheticJpeg(width: number, height: number): Uint8Array {
  const app0 = concat(bytes(0xff, 0xe0), bytes(0x00, 0x10), new Uint8Array(14));
  const sof0 = concat(
    bytes(0xff, 0xc0),
    bytes(0x00, 0x11),
    bytes(0x08),
    bytes((height >> 8) & 0xff, height & 0xff),
    bytes((width >> 8) & 0xff, width & 0xff),
    new Uint8Array(8),
  );
  return concat(bytes(0xff, 0xd8), app0, sof0, bytes(0xff, 0xd9));
}

/** WebP แบบ VP8X (ขยาย): RIFF…WEBP + VP8X + ขนาด-1 (LE 3 ไบต์) */
function syntheticWebp(width: number, height: number): Uint8Array {
  const out = new Uint8Array(30);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  out.set([0x56, 0x50, 0x38, 0x58], 12);
  const w = width - 1;
  const h = height - 1;
  out.set([w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff], 24);
  out.set([h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff], 27);
  return out;
}

test("image: อ่าน PNG จริง (1x1) ได้", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );
  const info = readImageInfo(new Uint8Array(png));

  assert.ok(info);
  assert.equal(info.mime, "image/png");
  assert.equal(info.width, 1);
  assert.equal(info.height, 1);
});

test("image: อ่านขนาดจาก PNG ขนาดใหญ่ได้", () => {
  const info = readImageInfo(syntheticPng(1200, 630));
  assert.ok(info);
  assert.equal(info.mime, "image/png");
  assert.equal(info.width, 1200);
  assert.equal(info.height, 630);
});

test("image: อ่านขนาดจาก JPEG ได้ (เดินหา marker SOF)", () => {
  const info = readImageInfo(syntheticJpeg(800, 640));
  assert.ok(info);
  assert.equal(info.mime, "image/jpeg");
  assert.equal(info.width, 800);
  assert.equal(info.height, 640);
});

test("image: อ่านขนาดจาก WebP ได้", () => {
  const info = readImageInfo(syntheticWebp(1024, 768));
  assert.ok(info);
  assert.equal(info.mime, "image/webp");
  assert.equal(info.width, 1024);
  assert.equal(info.height, 768);
});

/** WebP แบบ VP8L (lossless) ขนาดจิ๋ว 25 ไบต์ — ต้องไม่ถูกปฏิเสธเพราะเดิมบังคับ ≥ 30 ไบต์ */
function syntheticSmallWebpLossless(width: number, height: number): Uint8Array {
  const out = new Uint8Array(25);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  out.set([0x56, 0x50, 0x38, 0x4c], 12);
  out[20] = 0x2f;
  const w = width - 1;
  const h = height - 1;
  out[21] = w & 0xff;
  out[22] = ((w >> 8) & 0x3f) | ((h & 0x03) << 6);
  out[23] = (h >> 2) & 0xff;
  out[24] = (h >> 10) & 0x0f;
  return out;
}

test("image: อ่าน WebP lossless ที่เล็กกว่า 30 ไบต์ได้", () => {
  const info = readImageInfo(syntheticSmallWebpLossless(320, 240));
  assert.ok(info, "WebP VP8L 25 ไบต์ต้องผ่าน");
  assert.equal(info.mime, "image/webp");
  assert.equal(info.width, 320);
  assert.equal(info.height, 240);
});

test("image: ปฏิเสธไฟล์ที่ไม่ใช่ภาพ (แม้เบราว์เซอร์จะบอกว่าเป็นภาพ)", () => {
  const notImages = [
    new TextEncoder().encode("<html><script>alert(1)</script></html>"),
    new TextEncoder().encode("GIF89a"),
    new TextEncoder().encode("<?xml version=\"1.0\"?><svg xmlns=\"http://www.w3.org/2000/svg\"/>"),
    new TextEncoder().encode("%PDF-1.7"),
    new Uint8Array(0),
    bytes(0xff, 0xd8), // เริ่มเหมือน JPEG แต่ขาดข้อมูล
  ];

  for (const candidate of notImages) {
    const info = readImageInfo(candidate);
    /* ไฟล์ที่ขึ้นต้นด้วย FF D8 แต่ไม่มี SOF → อ่านขนาดไม่ได้ = ต้องไม่ผ่านเช่นกัน */
    assert.equal(info, null, `ต้องปฏิเสธ: ${new TextDecoder().decode(candidate.slice(0, 12))}`);
  }
});

test("image: ไฟล์เสียหาย/ตัดกลางทางไม่ทำให้โยน error", () => {
  const png = syntheticPng(800, 600);
  for (let cut = 0; cut < png.length; cut += 1) {
    const info = readImageInfo(png.slice(0, cut));
    if (info !== null && cut < 24) {
      assert.fail(`ไม่ควรอ่านขนาดได้จากไฟล์ที่ตัดสั้นกว่า 24 ไบต์ (ตัด ${cut})`);
    }
  }
});

test("image: เพดานขนาดไฟล์ 5MB และนามสกุลปลอดภัย", () => {
  assert.equal(MAX_UPLOAD_BYTES, 5 * 1024 * 1024);
  assert.equal(extensionFor("image/png"), "png");
  assert.equal(extensionFor("image/jpeg"), "jpg");
  assert.equal(extensionFor("image/webp"), "webp");
});

test("image: ล้างชื่อไฟล์ที่ผู้ใช้ส่งมา (กัน path traversal)", () => {
  assert.equal(safeFilename("../../etc/passwd", "image.png"), "..-..-etc-passwd");
  assert.equal(safeFilename("รูป ถ่าย.jpg", "image.png"), "รูป ถ่าย.jpg");
  assert.equal(safeFilename("   ", "image.png"), "image.png");
  assert.equal(safeFilename("", "image.png"), "image.png");
  assert.ok(safeFilename("ก".repeat(300), "x").length <= 120);
});

/* ── เลือกภาพจากคลังในหน้าแก้เนื้อหา (รอบที่ 93) ─────────────────────────────── */

test("media: ช่องภาพใช้คลังจาก context และหน้าตัวสร้างส่งเฉพาะผู้มีสิทธิ์ media", () => {
  const root = join(import.meta.dirname, "..");
  const drop = readFileSync(join(root, "features", "admin", "ui", "image-drop.tsx"), "utf8");
  const library = readFileSync(join(root, "features", "admin", "ui", "image-library.tsx"), "utf8");
  const page = codeOf("app/admin/builder/[page]/page.tsx");

  /* 1) ช่องภาพทุกช่องใช้คลังผ่าน context (ไม่ต้องแก้ทุกจุดเรียก — จุดเดียวคือในตัว ImageDrop) */
  assert.ok(drop.includes("useImageLibrary()"), "ImageDrop ต้องอ่านคลังจาก context");
  assert.ok(drop.includes("`/media/${item.id}`"), "การเลือกต้องตั้งพาธภายในโปรเจกต์ (มติ D9) ไม่ใช่ URL เต็ม");
  assert.ok(drop.includes("mediaPickFromLibrary"), "ต้องมีป้ายจากพจนานุกรม (ห้ามข้อความฝัง)");

  /* 2) ค่าเริ่มต้นของ context = ว่าง ⇒ ที่ไม่มีผู้ให้บริการ ช่องภาพยังทำงานได้เหมือนเดิม */
  assert.ok(library.includes("createContext<readonly ImageLibraryItem[]>([])"), "ค่าเริ่มต้นต้องว่าง");

  /* 3) หน้าตัวสร้างส่งรายการเฉพาะเมื่อมีสิทธิ์ `media` (ผู้ไม่มีสิทธิ์ไม่เห็นภาพในคลัง) */
  assert.ok(page.includes('can(user.role, "media")'), "ต้องเช็คสิทธิ์ media ก่อนส่งคลัง");
  assert.ok(page.includes("ImageLibraryProvider"), "ต้องมีผู้ให้บริการคลังครอบตัวสร้าง");
  assert.ok(page.includes("listMedia("), "ต้องอ่านรายการจากคลังจริง");
});

/**
 * ★ 2026-11-12 — เจ้าของเห็น "คลังภาพหายหลายภาพ" ทั้งที่ข้อมูลอยู่ครบ
 * ต้นเหตุ: หน้าคลังภาพโหลดแค่ 60 ภาพแรกแล้วไม่มีปุ่มหน้าถัดไป
 * ⇒ ต้องมีจำนวนภาพต่อหน้า + จำนวนหน้าทั้งหมด + ลิงก์ก่อนหน้า/ถัดไป
 */
test("media: หน้าคลังภาพแบ่งหน้าและแสดงช่วงภาพทั้งหมด ไม่ซ่อนภาพเก่า", () => {
  const page = codeOf("app/admin/media/page.tsx");
  assert.ok(page.includes("MEDIA_PAGE_SIZE"), "ต้องมีขนาดหน้าคงที่");
  assert.ok(page.includes("searchMediaCount"), "ต้องนับจำนวนภาพทั้งหมดเพื่อสร้างจำนวนหน้า");
  assert.ok(page.includes("searchMedia(search, MEDIA_PAGE_SIZE, offset)"), "ต้องอ่านภาพตามหน้า (limit + offset)");
  assert.ok(page.includes("mediaPageRange"), "ต้องบอกว่ากำลังแสดงภาพช่วงใดจากทั้งหมด");
  assert.ok(page.includes("mediaPagePrev") && page.includes("mediaPageNext"), "ต้องมีปุ่มก่อนหน้า/ถัดไป");
  assert.ok(page.includes("mediaUsedBadge"), "การ์ดภาพต้องบอกว่าภาพถูกใช้งานอยู่ (ไม่ต้องเปิดรายละเอียดก่อน)");
  assert.ok(page.includes("mediaUnused"), "ภาพที่ยังไม่ถูกใช้ต้องแสดงสถานะบนการ์ดด้วย");

  const repo = readFileSync(join(import.meta.dirname, "..", "lib", "media", "repository.ts"), "utf8");
  assert.ok(repo.includes("limit $2 offset $3"), "คิวรีคลังต้องรองรับ offset");
  assert.ok(repo.includes("export async function searchMediaCount"), "ต้องมีตัวนับจำนวนภาพตามคำค้น");
});

/**
 * ★ 2026-12-23 — ต้นเหตุ "ภาพซ้ำในคลัง":
 * - `storeImageFile()` เดิมสร้าง id ใหม่ทุกครั้ง ไม่คำนวณ sha256 และไม่เช็กภาพเดิม
 * - `findMediaIdBySha256()` คืนภาพในถังได้ ⇒ นำเข้าซ้ำแล้วได้พาธที่เสิร์ฟ 404
 * - `replaceMediaData()` ไม่แก้ sha256 ⇒ dedupe รอบถัดไปเทียบลายนิ้วมือผิด
 */
test("media: อัปโหลดทุกทาง dedupe ด้วย sha256 แบบ atomic และไม่นำภาพในถังกลับมาใช้", () => {
  const upload = codeOf("lib/media/upload.ts");
  assert.ok(upload.includes('createHash("sha256")'), "ต้องคำนวณลายนิ้วมือไฟล์จริงก่อนบันทึก");
  assert.ok(upload.includes("insertMediaIfAbsent("), "ต้องใช้ตัวบันทึกกลางที่กันไฟล์ซ้ำ");
  assert.ok(!upload.includes("insertMedia({"), "ห้าม insert ตรง ๆ โดยไม่ผ่าน dedupe");

  const repo = readFileSync(join(import.meta.dirname, "..", "lib", "media", "repository.ts"), "utf8");
  assert.ok(repo.includes("export async function insertMediaIfAbsent"), "ต้องมีตัวบันทึกกันซ้ำ");
  assert.ok(repo.includes("pg_advisory_xact_lock"), "ต้องล็อกตาม sha256 กันสองคำขอพร้อมกันสร้างซ้ำ");
  assert.ok(repo.includes("where sha256 = $1 and deleted_at is null"), "dedupe ต้องดูเฉพาะภาพที่ใช้งานอยู่");
  assert.ok(
    repo.includes("where sha256 = $1 and deleted_at is null order by created_at asc, id asc limit 1"),
    "findMediaIdBySha256 ต้องไม่คืนภาพที่อยู่ในถัง",
  );

  const recur = repo.slice(repo.indexOf("export async function replaceMediaData"));
  assert.ok(recur.includes("sha256 = $7"), "แทนไฟล์ต้องอัปเดต sha256");
  assert.ok(recur.includes("where id = $1 and deleted_at is null"), "แทนไฟล์ต้องไม่แตะภาพในถัง");

  const importer = codeOf("lib/import/media.ts");
  assert.ok(importer.includes("insertMediaIfAbsent("), "ตัวนำเข้าต้องใช้ dedupe ตัวเดียวกับหน้าอัปโหลด");
});

test("media: การตรวจ 'ภาพถูกใช้ที่ไหน' ครอบคลุม hero slide · news OG · recipe image · content_field", () => {
  const repo = readFileSync(join(import.meta.dirname, "..", "lib", "media", "repository.ts"), "utf8");
  assert.ok(repo.includes("from hero_slide"), "ต้องเห็นภาพที่สไลด์หน้าแรกใช้");
  assert.ok(repo.includes("og_image_path = $1"), "ต้องเห็นภาพแชร์ SEO ของข่าว");
  assert.ok(repo.includes("recipe_image_media_id = $1"), "ต้องเห็นภาพประกอบเมนูอาหาร");
  assert.ok(repo.includes("from content_field"), "ต้องเห็นภาพใน content_field (hero/การ์ด PR)");
  assert.ok(repo.includes('kind: "hero-slide"'), "ต้องรายงานชนิด hero-slide ในหน้าคลังภาพ");
});

test("media: ช่องเลือกไฟล์กันผลย่อของไฟล์เก่าทับไฟล์ใหม่ (race)", () => {
  const input = readFileSync(join(import.meta.dirname, "..", "features", "admin", "ui", "image-file-input.tsx"), "utf8");
  assert.ok(input.includes("selectionSeq"), "ต้องมีลำดับการเลือกไฟล์");
  assert.ok(input.includes("if (seq !== selectionSeq.current) return;"), "ผลย่อที่มาช้าต้องไม่เขียนทับไฟล์ล่าสุด");
});
