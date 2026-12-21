import { randomUUID } from "node:crypto";

import { getPool, isDatabaseConfigured, withTransaction } from "@/db/pool";
import { PRODUCT_DETAIL_PAGE_ID_PREFIX, productDetailPageId } from "@/lib/blocks/product-detail";
import {
  categoryPresetApplyPlan,
  defaultSortOrderOf,
  sortCategoryRows,
  type CategoryDefaultRecord,
  type CategoryPresetPayload,
  type CategorySnapshot,
} from "@/lib/products/categories";
import {
  normalizeCategorySectionBackground,
  type CategorySectionBackground,
} from "@/lib/products/category-theme";

/**
 * ชั้นข้อมูลของ **"หมวดสินค้า" ฝั่งหลังบ้าน** (รอบที่ 264 · มติ D25) — ฝั่งเซิร์ฟเวอร์เท่านั้น
 *
 * หลักการเดียวกับส่วนอื่นของโปรเจกต์
 * - **ห้ามทำให้หน้าจอ/หน้าเว็บพังเพราะฐานข้อมูล** — อ่านไม่สำเร็จ ⇒ คืน `[]`/`null` (ผู้เรียกถอยค่าเดิม)
 * - ข้อมูลจาก DB ผ่าน mapper เสมอ (ไม่เชื่อค่าดิบ) · วันที่ (`timestamptz`) แปลงเป็น ISO string ที่ชั้นนี้
 *   (บทเรียนรอบที่ 197: `pg` คืน `Date` ให้ `timestamptz` — ห้ามประกาศเป็น `string` ลอย ๆ)
 *
 * ⚠️ ตาราง `product_category_default` = **ค่าเริ่มต้นถาวร (immutable)**
 *   · แอปเขียนได้ **เฉพาะตอนเติมครั้งแรก** (`insert … on conflict do nothing` — fill-only) ผ่าน `insertCategoryDefaults()`
 *   · ห้ามมี `update`/`delete` ที่ไฟล์อื่น (มีเทสต์สแกนซอร์สกันไว้)
 */

export type AdminCategoryRow = {
  /** รหัสภายในของหมวด (`product_category.id`) — ไม่เปลี่ยนตลอดชีพ */
  readonly id: string;
  /** ที่อยู่บนเว็บ `/products/<slug>` (แก้ได้ · รอบที่ 280) */
  readonly slug: string;
  readonly sourceId: string;
  readonly nameTh: string;
  readonly nameEn: string;
  readonly descriptionTh: string;
  readonly descriptionEn: string;
  readonly imagePath: string | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  readonly logoPath: string | null;
  readonly logoWidth: number | null;
  readonly logoHeight: number | null;
  readonly productCount: number;
  readonly sortOrder: number;
  readonly isHidden: boolean;
  /** สีพื้นหลัง 3 ส่วนของหน้าหมวด (migration 0061) — "" = ดีไซน์เดิม */
  readonly heroBackground: CategorySectionBackground;
  readonly introBackground: CategorySectionBackground;
  readonly productsBackground: CategorySectionBackground;
  readonly updatedAt: string;
  readonly updatedBy: string;
};

export type CategoryPresetRecord = {
  readonly id: string;
  readonly name: string;
  readonly payload: CategoryPresetPayload;
  readonly createdAt: string;
  readonly createdBy: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function mediaPath(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? `/media/${value}` : null;
}

function dimension(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/*
  แปลง `timestamptz` → ISO string (รับได้ทั้ง `Date` และ `string`)
  ⚠️ ห้ามโยน error — ค่าเพี้ยน = คืนสตริงว่าง (หน้าจอต้องไม่พัง) · บทเรียนรอบที่ 197
*/
function toIsoStamp(value: unknown): string {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : "";
  if (typeof value === "string") return value;
  return "";
}

const ADMIN_CATEGORY_COLUMNS = `c.id,
  c.slug,
  c.source_id       as "sourceId",
  c.name_th         as "nameTh",
  c.name_en         as "nameEn",
  c.description_th  as "descriptionTh",
  c.description_en  as "descriptionEn",
  m.id              as "imageId",
  m.width           as "imageWidth",
  m.height          as "imageHeight",
  lm.id             as "logoId",
  lm.width          as "logoWidth",
  lm.height         as "logoHeight",
  c.sort_order      as "sortOrder",
  c.is_hidden       as "isHidden",
  c.hero_background     as "heroBackground",
  c.intro_background    as "introBackground",
  c.products_background as "productsBackground",
  c.updated_at      as "updatedAt",
  c.updated_by      as "updatedBy",
  count(p.id)::text as "productCount"`;

function toAdminCategoryRow(row: Record<string, unknown>): AdminCategoryRow {
  const count = Number.parseInt(text(row.productCount), 10);
  const id = text(row.id);
  return {
    id,
    /* slug ว่าง (ข้อมูลเก่าก่อน migration 0042) ⇒ ถอยไปใช้ id — ที่อยู่เดิมไม่เปลี่ยน */
    slug: text(row.slug).trim() !== "" ? text(row.slug).trim() : id,
    sourceId: text(row.sourceId),
    nameTh: text(row.nameTh),
    nameEn: text(row.nameEn),
    descriptionTh: text(row.descriptionTh),
    descriptionEn: text(row.descriptionEn),
    imagePath: mediaPath(row.imageId),
    imageWidth: dimension(row.imageWidth),
    imageHeight: dimension(row.imageHeight),
    logoPath: mediaPath(row.logoId),
    logoWidth: dimension(row.logoWidth),
    logoHeight: dimension(row.logoHeight),
    productCount: Number.isFinite(count) ? count : 0,
    sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : defaultSortOrderOf(text(row.id)),
    isHidden: row.isHidden === true,
    heroBackground: normalizeCategorySectionBackground(row.heroBackground),
    introBackground: normalizeCategorySectionBackground(row.introBackground),
    productsBackground: normalizeCategorySectionBackground(row.productsBackground),
    updatedAt: toIsoStamp(row.updatedAt),
    updatedBy: text(row.updatedBy),
  };
}

/** หมวดทั้งหมดสำหรับหน้าจอหลังบ้าน (เรียงตามลำดับที่ผู้ดูแลจัดไว้) — คืน `[]` ถ้าอ่านไม่ได้ */
export async function listAdminCategories(): Promise<readonly AdminCategoryRow[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select ${ADMIN_CATEGORY_COLUMNS}
         from product_category c
         left join media m on m.id = c.image_media_id
         left join media lm on lm.id = c.logo_media_id
         left join product p on p.category_id = c.id
        group by c.id, c.slug, c.source_id, c.name_th, c.name_en, c.description_th, c.description_en,
                 m.id, m.width, m.height, lm.id, lm.width, lm.height,
                 c.sort_order, c.is_hidden, c.hero_background, c.intro_background, c.products_background,
                 c.updated_at, c.updated_by`,
    );
    return sortCategoryRows(result.rows.map(toAdminCategoryRow));
  } catch {
    return [];
  }
}

/** หมวดเดียว (ใช้หลังบันทึกเพื่อรายงานผล) */
export async function loadAdminCategory(id: string): Promise<AdminCategoryRow | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select ${ADMIN_CATEGORY_COLUMNS}
         from product_category c
         left join media m on m.id = c.image_media_id
         left join media lm on lm.id = c.logo_media_id
         left join product p on p.category_id = c.id
        where c.id = $1
        group by c.id, c.slug, c.source_id, c.name_th, c.name_en, c.description_th, c.description_en,
                 m.id, m.width, m.height, lm.id, lm.width, lm.height,
                 c.sort_order, c.is_hidden, c.hero_background, c.intro_background, c.products_background,
                 c.updated_at, c.updated_by`,
      [id],
    );
    const row = result.rows[0];
    return row === undefined ? null : toAdminCategoryRow(row);
  } catch {
    return null;
  }
}

/** รายชื่อ id ของหมวดที่มีอยู่ (ใช้ตรวจเพดานจำนวน/พรีเซ็ต) */
export async function listCategoryIds(): Promise<readonly string[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<{ id: string }>(`select id from product_category order by id`);
    return result.rows.map((row) => text(row.id)).filter((id) => id !== "");
  } catch {
    return [];
  }
}

/**
 * รายชื่อ **ที่อยู่บนเว็บ** ของทุกหมวด (รอบที่ 280) — ใช้ตรวจ slug ซ้ำและทำ sitemap
 * คืน `[]` ถ้าอ่านไม่ได้ (ผู้เรียกถอยไปใช้ค่าในโค้ด)
 */
export async function listCategorySlugs(): Promise<readonly string[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<{ slug: string }>(
      `select coalesce(nullif(slug, ''), id) as slug from product_category order by id`,
    );
    return result.rows.map((row) => text(row.slug)).filter((slug) => slug !== "");
  } catch {
    return [];
  }
}

/*
  ⚠️ การค้น "ที่อยู่เก่า → หมวด" (ใช้ทำ 301) อยู่ที่ `lib/products/repository.ts`
     (`findCategoryHistoryBySlug`) — เพราะเป็น **การอ่านของหน้าเว็บสาธารณะ** ต้องผ่านประตูอ่านอย่างเดียว
     ไม่ใช่ `getPool()` ของหลังบ้าน (มติ D23 · least privilege)
     · รอบที่ 286: คำตอบแยกเป็น "หมวดที่ยังอยู่" (เด้งไปที่อยู่ปัจจุบัน) กับ "หมวดถูกลบแล้ว" (เด้งไป /products)
*/

/* ── ค่าเริ่มต้นถาวร (immutable) ─────────────────────────────────────────────── */

function toDefaultRecord(row: Record<string, unknown>): CategoryDefaultRecord {
  return {
    id: text(row.id),
    nameTh: text(row.nameTh),
    nameEn: text(row.nameEn),
    descriptionTh: text(row.descriptionTh),
    descriptionEn: text(row.descriptionEn),
    imageMediaId: typeof row.imageId === "string" && row.imageId.trim() !== "" ? row.imageId : null,
    logoMediaId: typeof row.logoId === "string" && row.logoId.trim() !== "" ? row.logoId : null,
    sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : defaultSortOrderOf(text(row.id)),
    /* ค่าเริ่มต้น = สถานะที่ "ไม่ซ่อน" เสมอ (กดคืนค่าแล้วหมวดกลับมาแสดงบนเว็บ) */
    isHidden: false,
    heroBackground: normalizeCategorySectionBackground(row.heroBackground),
    introBackground: normalizeCategorySectionBackground(row.introBackground),
    productsBackground: normalizeCategorySectionBackground(row.productsBackground),
    capturedAt: toIsoStamp(row.capturedAt),
    capturedBy: text(row.capturedBy),
  };
}

export async function listCategoryDefaults(): Promise<readonly CategoryDefaultRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select id,
              name_th        as "nameTh",
              name_en        as "nameEn",
              description_th as "descriptionTh",
              description_en as "descriptionEn",
              image_media_id as "imageId",
              logo_media_id  as "logoId",
              sort_order     as "sortOrder",
              hero_background     as "heroBackground",
              intro_background    as "introBackground",
              products_background as "productsBackground",
              captured_at    as "capturedAt",
              captured_by    as "capturedBy"
         from product_category_default
        order by sort_order, id`,
    );
    return result.rows.map(toDefaultRecord);
  } catch {
    return [];
  }
}

/**
 * เติมค่าเริ่มต้น (fill-only) — ใช้โดยสคริปต์ `npm run products:category-defaults`
 * ⚠️ `on conflict do nothing` ⇒ **ไม่ทับชุดเดิม** (นี่คือกลไกที่ทำให้ "ล็อกถาวร" จริง)
 * ⚠️ ห้ามเรียกจาก UI (หน้าจอไม่มีทางเขียนตารางนี้)
 */
export async function insertCategoryDefaults(
  records: readonly CategorySnapshot[],
  actor: string,
): Promise<number> {
  if (records.length === 0) return 0;
  let written = 0;
  for (const record of records) {
    const result = await getPool().query(
      `insert into product_category_default
         (id, name_th, name_en, description_th, description_en, image_media_id, logo_media_id, sort_order,
          hero_background, intro_background, products_background, captured_at, captured_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), $12)
       on conflict (id) do nothing`,
      [
        record.id,
        record.nameTh,
        record.nameEn,
        record.descriptionTh,
        record.descriptionEn,
        record.imageMediaId,
        record.logoMediaId,
        record.sortOrder,
        record.heroBackground,
        record.introBackground,
        record.productsBackground,
        actor,
      ],
    );
    written += result.rowCount ?? 0;
  }
  return written;
}

/**
 * คืนค่าหมวดจากค่าเริ่มต้น (รายหมวด)
 * - แถวหมวดยังไม่มี (ฐานข้อมูลใหม่ที่ยังไม่รันตัวนำเข้า) ⇒ **สร้างจากค่าเริ่มต้นให้**
 * - คืน `true` = เขียนจริง
 * 🆕 รอบที่ 286: ซิงก์ **ชื่อหน้า** ตามชื่อหมวดที่คืนมา (`page.name_th` ห้ามว่าง ⇒ ไม่ทับด้วยค่าว่าง)
 */
export async function restoreCategoryFromDefault(id: string, actor: string): Promise<boolean> {
  const pageId = productDetailPageId(id);
  return withTransaction(async (client) => {
    const result = await client.query(
      `insert into product_category
         (id, slug, name_th, name_en, description_th, description_en, image_media_id, logo_media_id, sort_order, is_hidden,
          hero_background, intro_background, products_background, updated_at, updated_by)
       select d.id, d.id, d.name_th, d.name_en, d.description_th, d.description_en,
              d.image_media_id, d.logo_media_id, d.sort_order, false,
              d.hero_background, d.intro_background, d.products_background, now(), $2
         from product_category_default d
        where d.id = $1
       on conflict (id) do update set
         name_th        = excluded.name_th,
         name_en        = excluded.name_en,
         description_th = excluded.description_th,
         description_en = excluded.description_en,
         image_media_id = excluded.image_media_id,
         logo_media_id  = excluded.logo_media_id,
         sort_order     = excluded.sort_order,
         is_hidden      = false,
         hero_background     = excluded.hero_background,
         intro_background    = excluded.intro_background,
         products_background = excluded.products_background,
         updated_at     = now(),
         updated_by     = excluded.updated_by`,
      [id, actor],
    );
    await client.query(
      `update page p
          set name_th    = coalesce(nullif(trim(c.name_th), ''), p.name_th),
              name_en    = case when trim(c.name_en) = '' then p.name_en else c.name_en end,
              updated_at = now(),
              updated_by = $2
         from product_category c
        where p.id = $1 and c.id = $3`,
      [pageId, actor, id],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

/**
 * คืนค่าเริ่มต้น **ทั้งชุด** (ทุกหมวดที่มีค่าเริ่มต้น) — คืนจำนวนแถวที่เขียน
 * 🆕 รอบที่ 286: ซิงก์ **ชื่อหน้า** ของทุกหมวดในชุดเดียวกับที่คืนค่า (ไม่ทับด้วยค่าว่าง)
 */
export async function restoreAllCategoriesFromDefault(actor: string): Promise<number> {
  return withTransaction(async (client) => {
    const result = await client.query(
      `insert into product_category
         (id, slug, name_th, name_en, description_th, description_en, image_media_id, logo_media_id, sort_order, is_hidden,
          hero_background, intro_background, products_background, updated_at, updated_by)
       select d.id, d.id, d.name_th, d.name_en, d.description_th, d.description_en,
              d.image_media_id, d.logo_media_id, d.sort_order, false,
              d.hero_background, d.intro_background, d.products_background, now(), $1
         from product_category_default d
       on conflict (id) do update set
         name_th        = excluded.name_th,
         name_en        = excluded.name_en,
         description_th = excluded.description_th,
         description_en = excluded.description_en,
         image_media_id = excluded.image_media_id,
         logo_media_id  = excluded.logo_media_id,
         sort_order     = excluded.sort_order,
         is_hidden      = false,
         hero_background     = excluded.hero_background,
         intro_background    = excluded.intro_background,
         products_background = excluded.products_background,
         updated_at     = now(),
         updated_by     = excluded.updated_by`,
      [actor],
    );
    await client.query(
      `update page p
          set name_th    = coalesce(nullif(trim(c.name_th), ''), p.name_th),
              name_en    = case when trim(c.name_en) = '' then p.name_en else c.name_en end,
              updated_at = now(),
              updated_by = $1
         from product_category c
        where p.id = $2 || c.id`,
      [actor, PRODUCT_DETAIL_PAGE_ID_PREFIX],
    );
    return result.rowCount ?? 0;
  });
}

/* ── เขียนค่าหมวด (หลังบ้าน) ─────────────────────────────────────────────────── */

export type CategoryWriteInput = {
  readonly id: string;
  readonly nameTh: string;
  readonly nameEn: string;
  readonly descriptionTh: string;
  readonly descriptionEn: string;
  readonly sortOrder: number;
  readonly isHidden: boolean;
  /**
   * ที่อยู่บนเว็บใหม่ (รอบที่ 280) — `undefined` = **ไม่แตะ slug เดิม**
   * ⚠️ ส่งค่ามา = ต้องไม่ว่างและไม่ซ้ำ (ผู้เรียกตรวจด้วย `validateCategoryEdit` ก่อนแล้ว)
   */
  readonly slug?: string;
  /** `undefined` = ไม่แตะภาพ (คนละเรื่องกับ `null` = ลบภาพ) */
  readonly imageMediaId?: string | null;
  readonly logoMediaId?: string | null;
  /** สีพื้นหลัง 3 ส่วน (migration 0061) — `undefined` = ไม่แตะสีเดิม */
  readonly heroBackground?: CategorySectionBackground;
  readonly introBackground?: CategorySectionBackground;
  readonly productsBackground?: CategorySectionBackground;
};

/**
 * สร้างหมวดใหม่ (มติ D25: slug สร้างจากชื่ออังกฤษ · `source_id` ไม่บังคับสำหรับหมวดที่สร้างเอง)
 * คืน `false` = มี id นี้อยู่แล้ว (ไม่ทับของเดิม — ผู้เรียกต้องแจ้งผู้ใช้)
 * ⚠️ รอบที่ 280: ที่อยู่บนเว็บ (`slug`) รับแยกจาก `id` — ไม่ส่ง = ใช้ `id` (URL วันแรกเหมือนเดิม)
 *
 * ## 🆕 รอบที่ 281 (ปิดหนี้ D-280-1): หมวดใหม่ได้ **แถว `page` ของหน้าตัวสร้างทันที**
 * - สร้าง `page` แถว `product-<id>` (`in_menu = false` · `editor = 'blocks'`) ใน **transaction เดียวกับหมวด**
 *   ⇒ หมวดใหม่มี "หน้าจอตัวสร้างหน้าเว็บ" เหมือน 6 หมวดเดิม (มติ D30 ข้อ 3) โดยไม่ต้องมีสคริปต์เพิ่ม
 * - ทั้งคู่อยู่ใน transaction เดียว ⇒ ไม่มีสภาพ "มีหมวดแต่ไม่มีหน้า" ให้ตามเก็บ
 * - ⚠️ `page_document` ไม่มี FK กับ `page` ⇒ การเขียนเอกสารไม่ผูกกัน แต่ **จอตัวสร้างต้องมีแถว `page`**
 *   (จอใช้ `listPages()` หา `currentPage` — ไม่มีแถว = 404)
 */
export async function createProductCategoryAdmin(
  input: Omit<CategoryWriteInput, "isHidden">,
  actor: string,
): Promise<boolean> {
  const slug = input.slug === undefined || input.slug.trim() === "" ? input.id : input.slug.trim();
  const pageId = productDetailPageId(input.id);
  const nameTh = input.nameTh.trim() === "" ? input.id : input.nameTh.trim();

  return withTransaction(async (client) => {
    const result = await client.query(
      `insert into product_category
         (id, slug, source_id, name_th, name_en, description_th, description_en, image_media_id, logo_media_id, sort_order, is_hidden,
          hero_background, intro_background, products_background, updated_at, updated_by)
       values ($1, $2, '', $3, $4, $5, $6, $7, $8, $9, false, $10, $11, $12, now(), $13)
       on conflict (id) do nothing`,
      [
        input.id,
        slug,
        input.nameTh,
        input.nameEn,
        input.descriptionTh,
        input.descriptionEn,
        input.imageMediaId ?? null,
        input.logoMediaId ?? null,
        input.sortOrder,
        input.heroBackground ?? "",
        input.introBackground ?? "",
        input.productsBackground ?? "",
        actor,
      ],
    );
    const created = (result.rowCount ?? 0) > 0;
    if (!created) return false;

    /*
      แถว `page` ของหน้าตัวสร้าง (id = `product-<รหัสภายในหมวด>`)
      ⚠️ `name_th` ห้ามว่าง (สคีมา not null + validator ของหน้า) ⇒ ถอยไปใช้ id
      `menu_order` = ต่อท้ายของเดิม (หน้าเหล่านี้ `in_menu = false` ⇒ ลำดับมีผลแค่ในตาราง)
    */
    await client.query(
      `insert into page (id, name_th, name_en, menu_order, in_menu, editor, updated_at, updated_by)
       select $1, $2, $3, coalesce(max(menu_order), 50) + 1, false, 'blocks', now(), $4 from page
       on conflict (id) do nothing`,
      [pageId, nameTh, input.nameEn, actor],
    );
    return true;
  });
}

/**
 * บันทึกค่าหมวด (เฉพาะแถวที่มีอยู่) — คืน `false` ถ้าไม่พบหมวด
 * ⚠️ ใช้ `undefined` = ไม่แตะภาพ · `null` = ลบภาพ (ถอยไปใช้ไฟล์ใน `public/` หรือไม่มีภาพ)
 *    ⇒ กันเคสจริงรอบที่ 263 (POST ที่ไม่ส่งฟิลด์แล้วเผลอลบภาพ) ด้วยการแยก `undefined`/`null` ให้ชัด
 *
 * ## เปลี่ยนที่อยู่บนเว็บ (slug) — รอบที่ 280 · มติ D30
 * ส่ง `slug` มา ⇒ ทั้งชุดอยู่ใน **transaction เดียว** กับประวัติ:
 * 1. `insert into product_category_slug_history` ที่อยู่ **เก่า** (ก่อนแก้) → ใช้ทำ 301
 * 2. `update … set slug = ใหม่`
 * 3. ลบประวัติที่ชี้ที่อยู่ **ใหม่** ของหมวดเดียวกัน (ถ้าเคยใช้) — ที่อยู่นั้นกลับมาเป็นของหมวดนี้ตรง ๆ
 * ⚠️ ที่อยู่ใหม่ชนกับหมวดอื่น = unique index โยน error ⇒ **ทั้ง transaction ย้อนกลับ** (ไม่มีที่อยู่ครึ่ง ๆ กลาง ๆ)
 *
 * ## 🆕 รอบที่ 286 (ปิดหนี้ D-281-1) — ชื่อหมวด = **แหล่งความจริงเดียวของชื่อหน้า**
 * จอตัวสร้างของหน้า `product-<หมวด>` ไม่ให้แก้ชื่ออีก (แสดงอย่างเดียว + ลิงก์มาที่จอนี้)
 * ⇒ ทุกครั้งที่บันทึกหมวด ชื่อหน้าต้องถูกซิงก์ใน **transaction เดียวกัน**
 * ⚠️ ชื่อไทยว่าง = **ไม่ทับของเดิม** (`page.name_th` ห้ามว่าง — `toPage()` ทิ้งแถวนั้น ⇒ จอตัวสร้าง 404)
 * ⚠️ ชื่ออังกฤษว่าง = ไม่ทับของเดิมเช่นกัน (ค่า EN ของหน้าอาจถูกตั้งไว้ก่อนรอบนี้)
 * ⚠️ ที่อยู่ที่ **ปลดระวาง** (หมวดถูกลบ) แล้วถูกยึดคืน ⇒ ต้องล้าง `retired_at` ด้วย ไม่งั้นหน้าใหม่จะเด้งไป `/products`
 */
export async function updateProductCategoryAdmin(input: CategoryWriteInput, actor: string): Promise<boolean> {
  const touchImage = input.imageMediaId !== undefined;
  const touchLogo = input.logoMediaId !== undefined;
  const touchHero = input.heroBackground !== undefined;
  const touchIntro = input.introBackground !== undefined;
  const touchProducts = input.productsBackground !== undefined;
  const nextSlug = input.slug === undefined ? undefined : input.slug.trim().toLowerCase();
  const renameSlug = nextSlug !== undefined && nextSlug !== "";

  /*
    ที่อยู่เก่า → ประวัติ (ก่อนแก้) · `on conflict` = ที่อยู่นี้เคยชี้ที่อื่น ⇒ ย้ายมาเป็นของหมวดนี้
    เงื่อนไข `slug is distinct from $2` กันบันทึกค่าที่อยู่เดิมซ้ำเข้าไปในประวัติ
    ⚠️ รอบที่ 286: ยึดที่อยู่คืน ⇒ ล้างสถานะ "ปลดระวาง" (หมวดกลับมามีชีวิต)
  */
  const insertHistorySql = `insert into product_category_slug_history (slug, category_id, created_at, created_by, retired_at, retired_by)
     select slug, id, now(), $3, null, '' from product_category where id = $1 and slug is distinct from $2
     on conflict (slug) do update
       set category_id = excluded.category_id, created_at = now(), created_by = excluded.created_by,
           retired_at = null, retired_by = ''`;

  const updateSql = `update product_category
        set name_th        = $2,
            name_en        = $3,
            description_th = $4,
            description_en = $5,
            sort_order     = $6,
            is_hidden      = $7,
            slug           = case when $13::boolean then $14::text else slug end,
            image_media_id = case when $8::boolean then $9::text else image_media_id end,
            logo_media_id  = case when $10::boolean then $11::text else logo_media_id end,
            hero_background     = case when $15::boolean then $16::text else hero_background end,
            intro_background    = case when $17::boolean then $18::text else intro_background end,
            products_background = case when $19::boolean then $20::text else products_background end,
            updated_at     = now(),
            updated_by     = $12
      where id = $1`;
  const updateParams = [
    input.id,
    input.nameTh,
    input.nameEn,
    input.descriptionTh,
    input.descriptionEn,
    input.sortOrder,
    input.isHidden,
    touchImage,
    input.imageMediaId ?? null,
    touchLogo,
    input.logoMediaId ?? null,
    actor,
    renameSlug,
    nextSlug ?? null,
    touchHero,
    input.heroBackground ?? "",
    touchIntro,
    input.introBackground ?? "",
    touchProducts,
    input.productsBackground ?? "",
  ];

  /*
    ที่อยู่ใหม่ = ของหมวดนี้แล้ว ⇒ ประวัติที่ชี้ที่อยู่นี้ไม่จำเป็นอีก (กัน 301 วนกลับตัวเอง)
    ⚠️ รวมแถวที่ **ปลดระวาง** (`category_id is null`) ของที่อยู่เดียวกัน — ที่อยู่ที่ถูกยึดคืนต้องกลับมามีชีวิต
  */
  const deleteHistorySql = `delete from product_category_slug_history
     where slug = $2 and (category_id = $1 or category_id is null)`;

  /* ซิงก์ชื่อหน้า ← ชื่อหมวด (รอบที่ 286 · D-281-1) */
  const syncPageNameSql = `update page
        set name_th = coalesce(nullif(trim($2), ''), name_th),
            name_en = case when trim($3) = '' then name_en else $3 end,
            updated_at = now(),
            updated_by = $4
      where id = $1`;
  const pageId = productDetailPageId(input.id);

  return withTransaction(async (client) => {
    if (renameSlug) await client.query(insertHistorySql, [input.id, nextSlug, actor]);
    const result = await client.query(updateSql, updateParams);
    if (renameSlug) await client.query(deleteHistorySql, [input.id, nextSlug]);
    await client.query(syncPageNameSql, [pageId, input.nameTh, input.nameEn, actor]);
    return (result.rowCount ?? 0) > 0;
  });
}

/**
 * **ลบหมวดถาวร** (มติ D30 ข้อ 4 · รอบที่ 280) — ใช้เฉพาะหมวดที่ **ว่างเปล่าและไม่ใช่หมวดในโค้ด**
 *
 * ⚠️ **ประตูอยู่ที่ SQL เองทั้งสองข้อ** (fail-closed — แม้ action ถูกเรียกตรง ๆ):
 *   1. `not exists (select … from product …)` ⇒ มีสินค้า 1 ชิ้นก็ลบไม่ได้
 *   2. `id <> all($2::text[])` ⇒ หมวดในโค้ด 6 ใบ (`builtInSlugs` จากผู้เรียก) ลบไม่ได้
 * ลบ **เอกสารตัวสร้างหน้า** (`page_document`/`_revision`/`page` ของ `product-<id>`) ใน transaction เดียว
 * · คืน `true` = ลบจริง
 *
 * ## 🆕 รอบที่ 286 (ปิดหนี้ D-280-3) — ที่อยู่เดิม **ไม่ตายทาง**
 * มติเจ้าของ 2026-10-15: ที่อยู่เดิมของหมวดที่ถูกลบ ⇒ **308 ไปหน้า `/products`**
 * ⇒ ตอนลบต้อง **เก็บทุกที่อยู่ของหมวดนี้ไว้แบบ "ปลดระวาง"** (`category_id = null` · `retired_at`/`retired_by`)
 * เพราะ FK เป็น `on delete set null` แล้ว (migration 0044) แถวประวัติจึงอยู่ต่อ
 *
 * 🔴 **บทเรียนจากบั๊กจริงในรอบนี้ (อย่าลบออก):** ร่างแรกปลดระวาง *ก่อน* ตรวจประตูลบ
 *   ⇒ เมื่อลบไม่สำเร็จ (หมวดในโค้ด/มีสินค้า) โค้ด `return false` = **commit** ของที่ปลดระวางไปแล้ว
 *   ⇒ ประวัติของหมวดที่ยังใช้งานอยู่ถูกปลดระวางทิ้ง (เจอโดย `check:db` วงจรที่ 40)
 *   ⇒ ลำดับที่ถูกต้องคือ **ตรวจประตูก่อน → ไม่ผ่าน = คืน false โดยยังไม่เขียนอะไรเลย**
 */
export async function deleteEmptyCategoryAdmin(
  id: string,
  builtInSlugs: readonly string[],
  actor: string,
): Promise<boolean> {
  if (id.trim() === "") return false;
  return withTransaction(async (client) => {
    /*
      ── ① ประตูอยู่ที่นี่ **ก่อนการเขียนทุกกรณี** ────────────────────────────────────
      ตรวจด้วยคำสั่งเดียวแล้วอ่านที่อยู่ปัจจุบันออกมาใช้ต่อ ⇒ ไม่ผ่าน = ออกไปโดยไม่แตะข้อมูล
    */
    const gate = await client.query<{ slug: string }>(
      `select coalesce(nullif(slug, ''), id) as slug
         from product_category
        where id = $1
          and id <> all($2::text[])
          and not exists (select 1 from product where product.category_id = product_category.id)`,
      [id, [...builtInSlugs]],
    );
    const currentSlug = gate.rows[0]?.slug;
    if (currentSlug === undefined) return false;

    /* ② ที่อยู่เก่าทั้งหมดของหมวดนี้ (อ่านก่อนลบ — หลังลบ FK จะ set null ให้จนแยกไม่ออกว่าเป็นของใคร) */
    const history = await client.query<{ slug: string }>(
      `select slug from product_category_slug_history where category_id = $1`,
      [id],
    );

    const result = await client.query(`delete from product_category where id = $1`, [id]);
    /* ผ่านประตูแล้วแต่ลบไม่ได้ = สภาพไม่ตรงกับที่ตรวจ (ไม่ควรเกิด) ⇒ โยนเพื่อ rollback ทั้งก้อน ไม่ทิ้งครึ่ง ๆ */
    if ((result.rowCount ?? 0) === 0) throw new Error(`ลบหมวด ${id} ไม่สำเร็จทั้งที่ผ่านประตู`);

    /* ③ ปลดระวาง: ที่อยู่ปัจจุบัน + ที่อยู่เก่าทั้งหมด ⇒ แถวอยู่ต่อให้หน้าเว็บเด้งไป /products */
    const retiredSlugs = [currentSlug, ...history.rows.map((row) => row.slug)];
    await client.query(
      `insert into product_category_slug_history (slug, category_id, created_at, created_by, retired_at, retired_by)
       select unnest($1::text[]), null, now(), $2, now(), $2
       on conflict (slug) do update
         set category_id = null, retired_at = now(), retired_by = excluded.retired_by`,
      [retiredSlugs, actor],
    );
    /*
      เก็บกวาด "หน้าตัวสร้าง" ของหมวดนี้ให้หมด (รอบที่ 281) — หมวดหายแล้วต้องไม่เหลือหน้าลอย:
      · `page_document` (ฉบับร่าง/เผยแพร่) · `page_document_revision` (ประวัติ) · `page` (แถวของหน้า)
      ⚠️ `page_document` ไม่มี FK กับ `page` ⇒ ต้องลบเองทั้งชุด (ไม่มี cascade ให้พึ่ง)
    */
    const pageId = productDetailPageId(id);
    await client.query(`delete from page_document where page = $1`, [pageId]);
    await client.query(`delete from page_document_revision where page = $1`, [pageId]);
    await client.query(`delete from page where id = $1`, [pageId]);
    return true;
  });
}

/** ซ่อน/แสดงหมวดบนเว็บ (มติ D25 ข้อ 3 — "ซ่อน" แทน "ลบ") · คืน `false` ถ้าไม่พบหมวด */
export async function setCategoryHidden(id: string, hidden: boolean, actor: string): Promise<boolean> {
  const result = await getPool().query(
    `update product_category
        set is_hidden = $2, updated_at = now(), updated_by = $3
      where id = $1`,
    [id, hidden, actor],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * จัดลำดับหมวดตามรายการ id ที่ส่งมา (ลำดับที่ไม่อยู่ในรายการ = ไม่ถูกแตะ)
 * ใช้ `case` ในคำสั่งเดียว ⇒ atomic และรันซ้ำได้ผลเดิม
 */
export async function reorderCategories(ids: readonly string[], actor: string): Promise<boolean> {
  if (ids.length === 0) return false;
  /* `(values …)` ผูก id ↔ ลำดับใหม่ในคำสั่งเดียว ⇒ atomic · id ที่ไม่ส่งมาไม่ถูกแตะ */
  const values = ids.map((_, index) => `($${index * 2 + 2}::text, $${index * 2 + 3}::int)`).join(", ");
  const params: unknown[] = [actor];
  ids.forEach((id, index) => params.push(id, (index + 1) * 10));
  const result = await getPool().query(
    `update product_category as c
        set sort_order = v.sort_order,
            updated_at = now(),
            updated_by = $1
       from (values ${values}) as v(id, sort_order)
      where c.id = v.id`,
    params,
  );
  return (result.rowCount ?? 0) > 0;
}

/* ── พรีเซ็ต (มติ D25 ข้อ 5) ─────────────────────────────────────────────────── */

function readPresetPayload(raw: unknown): CategoryPresetPayload | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (record["version"] !== 1 || !Array.isArray(record["categories"])) return null;
  const categories: CategorySnapshot[] = [];
  for (const entry of record["categories"]) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const id = text(row["id"]).trim();
    if (id === "") continue;
    categories.push({
      id,
      nameTh: text(row["nameTh"]),
      nameEn: text(row["nameEn"]),
      descriptionTh: text(row["descriptionTh"]),
      descriptionEn: text(row["descriptionEn"]),
      imageMediaId: typeof row["imageMediaId"] === "string" && row["imageMediaId"].trim() !== "" ? row["imageMediaId"] : null,
      logoMediaId: typeof row["logoMediaId"] === "string" && row["logoMediaId"].trim() !== "" ? row["logoMediaId"] : null,
      sortOrder: typeof row["sortOrder"] === "number" ? row["sortOrder"] : 100,
      isHidden: row["isHidden"] === true,
      heroBackground: normalizeCategorySectionBackground(row["heroBackground"]),
      introBackground: normalizeCategorySectionBackground(row["introBackground"]),
      productsBackground: normalizeCategorySectionBackground(row["productsBackground"]),
    });
  }
  return { version: 1, categories };
}

export async function listCategoryPresets(): Promise<readonly CategoryPresetRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select id, name, payload, created_at as "createdAt", created_by as "createdBy"
         from product_category_preset
        order by created_at desc, name`,
    );
    const presets: CategoryPresetRecord[] = [];
    for (const row of result.rows) {
      const payload = readPresetPayload(row.payload);
      const id = text(row.id);
      const name = text(row.name);
      if (payload === null || id === "" || name === "") continue;
      presets.push({ id, name, payload, createdAt: toIsoStamp(row.createdAt), createdBy: text(row.createdBy) });
    }
    return presets;
  } catch {
    return [];
  }
}

export async function loadCategoryPreset(id: string): Promise<CategoryPresetRecord | null> {
  const presets = await listCategoryPresets();
  return presets.find((preset) => preset.id === id) ?? null;
}

/**
 * บันทึกชุด — ชื่อซ้ำ (ไม่สนตัวพิมพ์) = **เขียนทับชุดเดิม** (แบบเดียวกับพรีเซ็ตส่วนกลาง W3b)
 * คืน id ของชุดที่บันทึก
 */
export async function saveCategoryPreset(
  name: string,
  payload: CategoryPresetPayload,
  actor: string,
): Promise<string> {
  const trimmed = name.trim();
  const existing = await getPool().query<{ id: string }>(
    `select id from product_category_preset where lower(name) = lower($1) limit 1`,
    [trimmed],
  );
  const existingId = existing.rows[0]?.id;
  if (typeof existingId === "string" && existingId !== "") {
    await getPool().query(
      `update product_category_preset
          set name = $2, payload = $3::jsonb, updated_at = now(), updated_by = $4
        where id = $1`,
      [existingId, trimmed, JSON.stringify(payload), actor],
    );
    return existingId;
  }
  const id = randomUUID();
  await getPool().query(
    `insert into product_category_preset (id, name, payload, created_at, created_by, updated_at, updated_by)
     values ($1, $2, $3::jsonb, now(), $4, now(), $4)`,
    [id, trimmed, JSON.stringify(payload), actor],
  );
  return id;
}

export async function deleteCategoryPreset(id: string): Promise<boolean> {
  const result = await getPool().query(`delete from product_category_preset where id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}

/**
 * ใช้พรีเซ็ต — เขียนทับ **เฉพาะหมวดที่มีอยู่จริง** (ไม่ลบ/ไม่สร้างหมวดใหม่)
 * ⇒ "กดใช้ชุดแล้วข้อมูลหาย" เป็นไปไม่ได้ (มติ D25 ข้อ 5 · ปลอดภัยกว่า)
 */
export async function applyCategoryPreset(
  payload: CategoryPresetPayload,
  actor: string,
): Promise<{ readonly applied: number; readonly skipped: readonly string[] }> {
  const existing = await listCategoryIds();
  const plan = categoryPresetApplyPlan(payload, existing);
  let applied = 0;
  for (const item of plan.apply) {
    const wrote = await updateProductCategoryAdmin(
      {
        id: item.id,
        nameTh: item.nameTh,
        nameEn: item.nameEn,
        descriptionTh: item.descriptionTh,
        descriptionEn: item.descriptionEn,
        sortOrder: item.sortOrder,
        isHidden: item.isHidden,
        imageMediaId: item.imageMediaId,
        logoMediaId: item.logoMediaId,
        heroBackground: item.heroBackground,
        introBackground: item.introBackground,
        productsBackground: item.productsBackground,
      },
      actor,
    );
    if (wrote) applied += 1;
  }
  return { applied, skipped: plan.skipped };
}

/** ประกอบ snapshot ของหมวด (ใช้บันทึกเป็นพรีเซ็ต) — pure จากแถวที่อ่านมาแล้ว */
export function categorySnapshotOf(row: AdminCategoryRow): CategorySnapshot {
  return {
    id: row.id,
    nameTh: row.nameTh,
    nameEn: row.nameEn,
    descriptionTh: row.descriptionTh,
    descriptionEn: row.descriptionEn,
    imageMediaId: row.imagePath === null ? null : row.imagePath.replace(/^\/media\//, ""),
    logoMediaId: row.logoPath === null ? null : row.logoPath.replace(/^\/media\//, ""),
    sortOrder: row.sortOrder,
    isHidden: row.isHidden,
    heroBackground: row.heroBackground,
    introBackground: row.introBackground,
    productsBackground: row.productsBackground,
  };
}
