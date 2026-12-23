import { createHash, randomBytes } from "node:crypto";

import { getPool, isDatabaseConfigured } from "@/db/pool";
import { readQuery } from "@/lib/db/read";
import type { AllowedImageMime } from "@/lib/media/image-info";
import { normalizeSearchText } from "@/lib/search/params";

/**
 * คลังภาพ — ที่เก็บไฟล์ในฐานข้อมูล (มติ D11)
 *
 * - บล็อกเก็บ **พาธ** `/media/<id>` (ไม่ใช่ URL เต็ม — มติ D9)
 * - มีแต่ฟังก์ชันฝั่งเซิร์ฟเวอร์ · ผู้เรียกต้องตรวจสิทธิ์ก่อนเสมอ (ทำใน Server Action)
 * - id เป็น base64url 12 ตัวอักษรจาก crypto ⇒ เดาไม่ได้ และไม่ซ้ำในทางปฏิบัติ
 */

export function newMediaId(): string {
  return randomBytes(9).toString("base64url");
}

export type MediaListItem = {
  readonly id: string;
  readonly filename: string;
  readonly mime: AllowedImageMime;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly altTh: string;
  readonly altEn: string;
  readonly createdAt: string;
};

export type MediaBinary = {
  readonly mime: AllowedImageMime;
  readonly data: Buffer;
  readonly sizeBytes: number;
  readonly filename: string;
  readonly createdAt: string;
};

/** ขนาดภาพของหลาย id พร้อมกัน (ใช้ตอนแสดงเนื้อหาที่อ้างภาพหลายใบ เช่น ข่าว · รอบที่ 105) */
export type MediaSize = {
  readonly id: string;
  readonly width: number | null;
  readonly height: number | null;
};

/**
 * โหลดขนาดภาพหลาย id ในคำสั่งเดียว — คืน Map (ไม่มี id = ไม่มีในคลัง)
 * ⚠️ ใช้เป็น "ข้อมูลช่วยแสดงผล" เท่านั้น: ไม่มี DB/อ่านไม่สำเร็จ = Map ว่าง (หน้าต้องยังเปิดได้)
 */
export async function loadMediaSizes(ids: readonly string[]): Promise<ReadonlyMap<string, MediaSize>> {
  const unique = [...new Set(ids.filter((id) => id.trim() !== ""))];
  const sizes = new Map<string, MediaSize>();
  if (unique.length === 0 || !isDatabaseConfigured()) return sizes;

  try {
    const result = await readQuery<{ id: string; width: number | null; height: number | null }>(
      "select id, width, height from media where id = any($1::text[])",
      [unique],
    );
    for (const row of result.rows) {
      sizes.set(row.id, { id: row.id, width: row.width, height: row.height });
    }
  } catch {
    return sizes;
  }
  return sizes;
}


export async function insertMedia(input: {
  readonly id: string;
  readonly filename: string;
  readonly mime: AllowedImageMime;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly data: Buffer;
  readonly altTh: string;
  readonly altEn: string;
  readonly createdBy: string;
  /** ลายนิ้วมือไฟล์ (S3 ส่วนที่ 3 · รอบที่ 103) — ใช้ตอนนำเข้าจากเว็บเดิมเพื่อไม่เก็บรูปซ้ำ */
  readonly sha256?: string | null;
}): Promise<void> {
  await getPool().query(
    `insert into media (id, filename, mime, size_bytes, width, height, data, alt_th, alt_en, created_by, sha256)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      input.id,
      input.filename,
      input.mime,
      input.sizeBytes,
      input.width,
      input.height,
      input.data,
      input.altTh,
      input.altEn,
      input.createdBy,
      input.sha256 ?? null,
    ],
  );
}

export type MediaSummary = {
  readonly id: string;
  readonly filename: string;
  readonly mime: AllowedImageMime;
  readonly width: number | null;
  readonly height: number | null;
  readonly altTh: string;
  readonly altEn: string;
};

/**
 * เก็บภาพใหม่ **โดยกันภาพซ้ำจากลายนิ้วมือไฟล์ (sha256)**
 *
 * - ใช้ transaction + advisory lock ต่อ sha256 ⇒ สองคำขอที่อัปโหลดไฟล์เดียวกันพร้อมกัน
 *   จะได้แถวเดียวกัน (เดิม check-then-insert มีช่องให้เกิดแถวซ้ำ)
 * - ค้นเฉพาะภาพที่ **ใช้งานอยู่** (`deleted_at is null`) ⇒ ภาพที่ผู้ดูแลเพิ่งย้ายเข้าถัง
 *   จะไม่ถูกนำกลับมาใช้เป็นพาธของหน้าเว็บ (เดิม `findMediaIdBySha256` คืนภาพในถังได้)
 * - คืน `created = false` พร้อมข้อมูลแถวเดิมเมื่อใช้ซ้ำ
 */
export async function insertMediaIfAbsent(input: {
  readonly id: string;
  readonly filename: string;
  readonly mime: AllowedImageMime;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly data: Buffer;
  readonly altTh: string;
  readonly altEn: string;
  readonly createdBy: string;
  readonly sha256: string;
}): Promise<{ readonly media: MediaSummary; readonly created: boolean }> {
  const digest = input.sha256.trim();
  if (digest === "") throw new Error("insertMediaIfAbsent requires sha256");

  const client = await getPool().connect();
  try {
    await client.query("begin");
    /* ล็อกเฉพาะไฟล์ลายนิ้วมือเดียวกัน — กัน race ของคำขอที่อัปโหลดไฟล์เดิมพร้อมกัน */
    await client.query("select pg_advisory_xact_lock(hashtext($1)::bigint)", [`media-sha256:${digest}`]);

    const existing = await client.query<{
      id: string;
      filename: string;
      mime: AllowedImageMime;
      width: number | null;
      height: number | null;
      alt_th: string;
      alt_en: string;
    }>(
      `select id, filename, mime, width, height, alt_th, alt_en
         from media
        where sha256 = $1 and deleted_at is null
        order by created_at asc, id asc
        limit 1`,
      [digest],
    );

    const row = existing.rows[0];
    if (row !== undefined) {
      await client.query("commit");
      return {
        created: false,
        media: {
          id: row.id,
          filename: row.filename,
          mime: row.mime,
          width: row.width,
          height: row.height,
          altTh: row.alt_th,
          altEn: row.alt_en,
        },
      };
    }

    await client.query(
      `insert into media (id, filename, mime, size_bytes, width, height, data, alt_th, alt_en, created_by, sha256)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        input.id,
        input.filename,
        input.mime,
        input.sizeBytes,
        input.width,
        input.height,
        input.data,
        input.altTh,
        input.altEn,
        input.createdBy,
        digest,
      ],
    );
    await client.query("commit");
    return {
      created: true,
      media: {
        id: input.id,
        filename: input.filename,
        mime: input.mime,
        width: input.width,
        height: input.height,
        altTh: input.altTh,
        altEn: input.altEn,
      },
    };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * หา id ของภาพจากลายนิ้วมือไฟล์ (S3 ส่วนที่ 3 · รอบที่ 103)
 * - ใช้ตอนนำเข้าจากเว็บเดิม: รูปเดิมที่เคยโหลดแล้วไม่ต้องโหลด/เก็บซ้ำ
 * - **กรองภาพในถังออก** (`deleted_at is null`) — ภาพที่ลบแล้วเสิร์ฟ 404 ถ้าเอา id ไปอ้างจะพัง
 * - คืน null ถ้าไม่พบ/ยังไม่มีคอลัมน์ (ฐานข้อมูลเก่าที่ยังไม่ migrate)
 */
export async function findMediaIdBySha256(sha256: string): Promise<string | null> {
  const digest = sha256.trim();
  if (digest === "") return null;
  try {
    const result = await getPool().query<{ id: string }>(
      "select id from media where sha256 = $1 and deleted_at is null order by created_at asc, id asc limit 1",
      [digest],
    );
    return result.rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * หา id ของภาพจากหลายลายนิ้วมือในคำสั่งเดียว (รอบที่ 253 — ใช้ตอนสร้างบล็อกจากเทมเพลต)
 * คืน Map: sha256 → id (เฉพาะที่มีจริง)
 */
export async function findMediaIdsBySha256(hashes: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const unique = [...new Set(hashes.filter((hash) => hash.trim() !== ""))];
  if (unique.length === 0) return new Map();
  const result = await getPool().query<{ id: string; sha256: string }>(
    `select id, sha256 from media where sha256 = any($1::text[]) and deleted_at is null`,
    [unique],
  );
  return new Map(result.rows.map((row) => [row.sha256, row.id]));
}

export async function getMediaBinary(id: string): Promise<MediaBinary | null> {
  const result = await readQuery<{
    mime: AllowedImageMime;
    data: Buffer;
    size_bytes: number;
    filename: string;
    created_at: Date;
  }>(`select mime, data, size_bytes, filename, created_at from media where id = $1 and deleted_at is null`, [id]);

  const row = result.rows[0];
  if (row === undefined) return null;

  return {
    mime: row.mime,
    data: row.data,
    sizeBytes: row.size_bytes,
    filename: row.filename,
    createdAt: row.created_at.toISOString(),
  };
}

/**
 * อ่านไฟล์ของภาพที่ **อยู่ในถังขยะ** — สำหรับตัวอย่างภาพในหน้าหลังบ้าน (รอบที่ 81)
 *
 * 🔑 ทำไมต้องแยกฟังก์ชัน: `getMediaBinary()` กรอง `deleted_at is null` ⇒ ภาพในถังได้ 404 เสมอ
 *    (เจตนา — ของที่ "ลบแล้ว" ต้องไม่ถูกเสิร์ฟบนเว็บ) แต่ผู้ดูแลต้องเห็นว่าของในถังคือภาพไหน
 *    ⇒ เส้นทางที่ใช้ฟังก์ชันนี้ **ต้องตรวจสิทธิ์ผู้ดูแลก่อนเสมอ** (`app/admin/trash/thumbnail/[id]/route.ts`)
 *
 * ⚠️ ห้ามเรียกจากเส้นทางสาธารณะ (`/media/[id]`) — จะกลายเป็นช่องให้ภาพที่ลบแล้วยังเข้าถึงได้
 */
export async function getTrashedMediaBinary(id: string): Promise<MediaBinary | null> {
  const result = await getPool().query<{
    mime: AllowedImageMime;
    data: Buffer;
    size_bytes: number;
    filename: string;
    created_at: Date;
  }>(
    `select mime, data, size_bytes, filename, created_at
       from media
      where id = $1 and deleted_at is not null
      limit 1`,
    [id],
  );

  const row = result.rows[0];
  if (row === undefined) return null;

  return {
    mime: row.mime,
    data: row.data,
    sizeBytes: row.size_bytes,
    filename: row.filename,
    createdAt: row.created_at.toISOString(),
  };
}

/** ชื่อไฟล์ของภาพในคลัง — ใช้เป็นคำอธิบายภาพสำรองเมื่อผู้ใช้เว้น alt ว่าง (null = ไม่พบ) */
export async function findMediaFilename(id: string): Promise<string | null> {
  const result = await getPool().query<{ filename: string }>(
    `select filename from media where id = $1 and deleted_at is null`,
    [id],
  );
  return result.rows[0]?.filename ?? null;
}

export async function listMedia(limit = 40): Promise<readonly MediaListItem[]> {
  const result = await getPool().query<{
    id: string;
    filename: string;
    mime: AllowedImageMime;
    size_bytes: number;
    width: number | null;
    height: number | null;
    alt_th: string;
    alt_en: string;
    created_at: Date;
  }>(
    `select id, filename, mime, size_bytes, width, height, alt_th, alt_en, created_at
       from media where deleted_at is null order by created_at desc limit $1`,
    [limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    filename: row.filename,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    altTh: row.alt_th,
    altEn: row.alt_en,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function updateMediaAlt(id: string, altTh: string, altEn: string): Promise<void> {
  await getPool().query(`update media set alt_th = $2, alt_en = $3 where id = $1`, [id, altTh, altEn]);
}

/**
 * ⚠️ **ไม่มีฟังก์ชันลบภาพแบบถาวรที่นี่โดยเจตนา (X2.4 · รอบที่ 78)**
 * การ "ลบ" จากคลังภาพตอนนี้คือ **ย้ายเข้าถังขยะ** (`lib/trash/repository.ts`) แล้วให้ตัวลบตามกำหนด
 * ลบถาวรเมื่อพ้นระยะเก็บ ⇒ เผลอกดลบจึงกู้คืนได้ภายใน 30 วัน
 */

/* ── คลังภาพ (X1.2) ───────────────────────────────────────────────────────── */

export type MediaUsageKind =
  | "document"
  | "hero-slide"
  | "og-image"
  | "favicon"
  | "block-preset"
  | "chrome-preset"
  | "product"
  | "recipe"
  | "news";

export type MediaUsage = {
  /**
   * ชนิดของที่อ้างถึง
   * - `document` — เอกสารใน `page_document` (เพจ/navbar/footer/ป้าย/ตั้งค่า)
   * - `og-image` / `favicon` — คอลัมน์ SEO ของหน้า / ตั้งค่าส่วนกลาง
   * - `block-preset` — **พรีเซ็ตบล็อก** (`block_preset`) ที่อ้างภาพนี้ (X2.4 ปิดจุดรั่ว รอบที่ 81)
   * - `chrome-preset` — **พรีเซ็ตของส่วนกลาง** (`chrome_preset`) เช่นโลโก้ในพรีเซ็ตแถบเมนู
   * - `product` — **สินค้าที่นำเข้าจากเว็บเดิม** (`product` / `product_category` · S3 ส่วนที่ 3 รอบที่ 103)
   */
  readonly kind: MediaUsageKind;
  /** คีย์ที่ใช้เรียกในระบบ เช่น `home:draft` · `preset:งานปีใหม่` */
  readonly target: string;
  readonly detail: string | null;
};

/**
 * หาว่าภาพนี้ถูกใช้ที่ไหน (เดินดูทุกเอกสาร + พรีเซ็ตทั้งสองชนิด + คอลัมน์ OG + favicon)
 *
 * ⚠️ ใช้ `like` บนข้อความ JSON — รหัสภาพเป็น base64url (a-z A-Z 0-9 - _) ⇒ ไม่มีอักขระพิเศษของ LIKE
 *
 * 🔑 ประวัติของจุดนี้ (ปิดหนี้รอบที่ 81)
 * - เดิมตรวจแค่ `page_document` + `page.og_image_path` ⇒ ภาพที่ **พรีเซ็ตบล็อก** หรือ
 *   **พรีเซ็ตของส่วนกลาง (W3b)** อ้างถึง ถูกกดลบเข้าถังได้โดยไม่เตือน (พรีเซ็ตจะชี้ภาพที่หายไป)
 * - ตอนนี้รวม **ของในถังด้วย** (`deleted_at is not null`): พรีเซ็ตที่อ้างภาพซึ่งอยู่ในถังก็ยังต้องเห็น
 *   ⇒ ผู้ดูแลกู้คืนภาพได้ก่อนใช้พรีเซ็ตนั้น
 */
export async function findMediaUsage(id: string): Promise<readonly MediaUsage[]> {
  const path = `/media/${id}`;
  const usage: MediaUsage[] = [];

  const docs = await getPool().query<{ page: string; status: string }>(
    `select page, status from page_document where document::text like '%' || $1 || '%' order by page, status`,
    [path],
  );
  for (const row of docs.rows) {
    usage.push({ kind: "document", target: `${row.page}:${row.status}`, detail: null });
  }

  /*
    ฟิลด์เนื้อหาแบบ EAV (หน้าแรกส่วน hero / การ์ด PR) — ยังเก็บ `media_path` แยกจาก page_document
    ⚠️ ถ้าไม่ตรวจตรงนี้ ผู้ดูแลลบภาพที่ hero ยังใช้อยู่ได้
  */
  const contentRows = await getPool().query<{ page: string; section: string; item_key: string; field: string }>(
    `select page, section, item_key, field
       from content_field
      where media_path = $1
      order by page, section, item_key, field`,
    [path],
  );
  for (const row of contentRows.rows) {
    usage.push({
      kind: "document",
      target: `content:${row.page}`,
      detail: `${row.section}:${row.item_key}:${row.field}`,
    });
  }

  /*
    สไลด์หน้าแรก (`hero_slide.media_path`) — เก็บพาธตรง ๆ ไม่ได้อยู่ใน page_document
    ⚠️ นับทั้งใบที่ใช้งานและใบในถัง: กู้คืนสไลด์แล้วภาพต้องยังอยู่
  */
  const heroRows = await getPool().query<{ id: string; alt_th: string; in_trash: boolean }>(
    `select id, alt_th, deleted_at is not null as in_trash
       from hero_slide
      where media_path = $1
      order by sort_order, id`,
    [path],
  );
  for (const row of heroRows.rows) {
    const label = row.alt_th.trim();
    usage.push({
      kind: "hero-slide",
      target: `hero-slide:${row.id}`,
      detail: row.in_trash ? `${label === "" ? "slide" : label} · trash` : label === "" ? null : label,
    });
  }

  /* พรีเซ็ตบล็อก — ต้องเห็นทั้งของที่ใช้งานอยู่และของในถัง (ผู้ดูแลต้องกู้คืนภาพก่อนใช้พรีเซ็ตนั้น) */
  const blockPresets = await getPool().query<{ name: string; block_type: string; in_trash: boolean }>(
    `select name, block_type, deleted_at is not null as in_trash
       from block_preset
      where block::text like '%' || $1 || '%'
      order by name`,
    [path],
  );
  for (const row of blockPresets.rows) {
    usage.push({
      kind: "block-preset",
      target: `preset:${row.name}`,
      detail: row.in_trash ? `${row.block_type} · trash` : row.block_type,
    });
  }

  /* พรีเซ็ตของส่วนกลาง (W3b) — เช่นโลโก้ในพรีเซ็ตแถบเมนู · ภาพในพรีเซ็ตป้ายประกาศ */
  const chromePresets = await getPool().query<{ name: string; kind: string; in_trash: boolean }>(
    `select name, kind, deleted_at is not null as in_trash
       from chrome_preset
      where payload::text like '%' || $1 || '%'
      order by name`,
    [path],
  );
  for (const row of chromePresets.rows) {
    usage.push({
      kind: "chrome-preset",
      target: `chrome-preset:${row.name}`,
      detail: row.in_trash ? `${row.kind} · trash` : row.kind,
    });
  }

  /*
    สินค้าที่นำเข้าจากเว็บเดิม (S3 ส่วนที่ 3 · รอบที่ 103) — ภาพของสินค้า/หมวดอยู่ในตาราง `product`/`product_category`
    ⚠️ ถ้าไม่ตรวจตรงนี้ ผู้ดูแลจะกดลบภาพที่สินค้ายังใช้อยู่ได้ (สินค้าจะเหลือแต่ชื่อ ไม่มีรูป)
  */
  const productRows = await getPool().query<{ id: string; name_th: string }>(
    `select id, name_th from product where image_media_id = $1 order by sort_order, id`,
    [id],
  );
  for (const row of productRows.rows) {
    usage.push({ kind: "product", target: `product:${row.id}`, detail: row.name_th });
  }

  /*
    หมวดสินค้า — มี 2 ภาพที่อ้างได้: **ภาพหัวหมวด** (`image_media_id`) และ **โลโก้การ์ด** (`logo_media_id` · migration 0037)
    ⚠️ ทั้งคู่ต้องเห็น ⇒ ผู้ดูแลจะได้ไม่กดลบโลโก้ที่หน้าสินค้ายังใช้อยู่
  */
  const categoryRows = await getPool().query<{ id: string; as_logo: boolean }>(
    `select id, (logo_media_id = $1) as as_logo
       from product_category
      where image_media_id = $1 or logo_media_id = $1
      order by id`,
    [id],
  );
  for (const row of categoryRows.rows) {
    usage.push({
      kind: "product",
      target: `category:${row.id}`,
      detail: row.as_logo ? "category-logo" : "category-image",
    });
  }

  /*
    เมนูอาหาร (วิดีโอ) ที่นำเข้าจากเว็บเดิม (S3 ส่วนที่ 4 · รอบที่ 104) — ภาพปกอยู่ในตาราง `recipe`
    ⚠️ ถ้าไม่ตรวจตรงนี้ ผู้ดูแลจะกดลบภาพปกที่เมนูยังใช้อยู่ได้
  */
  const recipeRows = await getPool().query<{ id: string; title_th: string; as_image: boolean }>(
    `select id, title_th, (recipe_image_media_id = $1) as as_image
       from recipe
      where cover_media_id = $1 or recipe_image_media_id = $1
      order by sort_order, id`,
    [id],
  );
  for (const row of recipeRows.rows) {
    usage.push({
      kind: "recipe",
      target: `recipe:${row.id}`,
      detail: row.as_image ? `${row.title_th} · recipe-image` : row.title_th,
    });
  }

  /*
    ข่าวสาร & กิจกรรม (S5 · รอบที่ 105) — ภาพปกเป็นคอลัมน์ + รูปในเนื้อหาอยู่ใน `body` (JSONB)
    + ภาพแชร์ SEO (`og_image_path` · migration 0045)
    ⚠️ ค้นด้วย `@>` บน JSONB (แม่นกว่า like บนข้อความ) เพราะใน body เก็บ **mediaId** ไม่ใช่พาธ /media/<id>
  */
  const newsRows = await getPool().query<{ id: string; title_th: string; as_og: boolean }>(
    `select id, title_th, (og_image_path = $1) as as_og
       from news
      where cover_media_id = $1
         or og_image_path = $1
         or body @> $2::jsonb
      order by published_at desc nulls last, id desc`,
    [id, JSON.stringify([{ type: "image", mediaId: id }])],
  );
  for (const row of newsRows.rows) {
    usage.push({
      kind: "news",
      target: `news:${row.id}`,
      detail: row.as_og ? `${row.title_th} · og-image` : row.title_th,
    });
  }

  const ogRows = await getPool().query<{ id: string }>(`select id from page where og_image_path = $1`, [path]);
  for (const row of ogRows.rows) {
    usage.push({ kind: "og-image", target: row.id, detail: "og-image" });
  }

  return usage;
}

/** รายการภาพแบบมีคำค้น (ชื่อไฟล์/คำอธิบายภาพ) — เรียงใหม่สุดก่อน · แบ่งหน้าได้ด้วย offset */
export async function searchMedia(query: string, limit = 60, offset = 0): Promise<readonly MediaListItem[]> {
  /* ⚠️ ประตูที่ชั้นข้อมูล (รอบที่ 291): ตัดอักขระควบคุม/NUL เสมอ — Postgres รับ `\u0000` ในข้อความไม่ได้ */
  const trimmed = normalizeSearchText(query, 80);
  const safeLimit = Number.isFinite(limit) ? Math.min(200, Math.max(1, Math.floor(limit))) : 60;
  const safeOffset = Number.isFinite(offset) ? Math.max(0, Math.floor(offset)) : 0;
  const result = await getPool().query<{
    id: string;
    filename: string;
    mime: AllowedImageMime;
    size_bytes: number;
    width: number | null;
    height: number | null;
    alt_th: string;
    alt_en: string;
    created_at: Date;
  }>(
    `select id, filename, mime, size_bytes, width, height, alt_th, alt_en, created_at
       from media
      where deleted_at is null
        and ($1 = '' or filename ilike '%' || $1 || '%' or alt_th ilike '%' || $1 || '%' or alt_en ilike '%' || $1 || '%')
      order by created_at desc, id desc
      limit $2 offset $3`,
    [trimmed, safeLimit, safeOffset],
  );

  return result.rows.map((row) => ({
    id: row.id,
    filename: row.filename,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    altTh: row.alt_th,
    altEn: row.alt_en,
    createdAt: row.created_at.toISOString(),
  }));
}

/** จำนวนภาพทั้งหมดที่ตรงคำค้น — ใช้คำนวณจำนวนหน้า (ต้องใช้เงื่อนไขเดียวกับ `searchMedia`) */
export async function searchMediaCount(query: string): Promise<number> {
  const trimmed = normalizeSearchText(query, 80);
  const result = await getPool().query<{ count: string }>(
    `select count(*)::text as count
       from media
      where deleted_at is null
        and ($1 = '' or filename ilike '%' || $1 || '%' or alt_th ilike '%' || $1 || '%' or alt_en ilike '%' || $1 || '%')`,
    [trimmed],
  );
  const count = Number.parseInt(result.rows[0]?.count ?? "0", 10);
  return Number.isFinite(count) ? count : 0;
}

/** สรุปตัวเลขของคลังภาพ */
export async function mediaStats(): Promise<{ readonly count: number; readonly totalBytes: number }> {
  const result = await getPool().query<{ count: string; bytes: string | null }>(
    `select count(*)::text as count, coalesce(sum(size_bytes), 0)::text as bytes from media where deleted_at is null`,
  );
  const row = result.rows[0];
  return {
    count: row === undefined ? 0 : Number.parseInt(row.count, 10),
    totalBytes: row === undefined || row.bytes === null ? 0 : Number.parseInt(row.bytes, 10),
  };
}

/**
 * "แทนไฟล์" ภาพเดิม (คีย์เดิม) — ใช้เมื่ออยากเปลี่ยนรูปแต่ไม่ต้องแก้ทุกที่ที่อ้างถึง
 * ⇒ พาธ `/media/<id>` ไม่เปลี่ยน ทุกหน้าที่ยังใช้ภาพนี้ได้รูปใหม่ทันที
 *
 * ⚠️ ต้องอัปเดต `sha256` ไปพร้อมเนื้อหาใหม่ด้วย ไม่งั้น dedupe รอบถัดไปจะเทียบลายนิ้วมือผิด
 *    (ไม่พบภาพใหม่ ⇒ เก็บซ้ำ / หรือไปจับคู่ภาพเก่าที่ไม่ตรงเนื้อหา)
 * ⚠️ กันภาพในถังด้วย `deleted_at is null` — ภาพที่ย้ายเข้าถังต้องกู้คืนก่อนจึงจะแทนไฟล์ได้
 */
export async function replaceMediaData(
  id: string,
  file: { readonly mime: AllowedImageMime; readonly sizeBytes: number; readonly width: number | null; readonly height: number | null; readonly data: Uint8Array },
): Promise<boolean> {
  const bytes = Buffer.from(file.data);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const result = await getPool().query(
    `update media set mime = $2, size_bytes = $3, width = $4, height = $5, data = $6, sha256 = $7
      where id = $1 and deleted_at is null`,
    [id, file.mime, file.sizeBytes, file.width, file.height, bytes, sha256],
  );
  return (result.rowCount ?? 0) > 0;
}
