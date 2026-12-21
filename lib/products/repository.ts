import { productDetailPageId } from "@/lib/blocks/product-detail";
import type { ProductDetailCategoryValues } from "@/lib/products/detail-document";
import { getPool, isDatabaseConfigured, withTransaction } from "@/db/pool";
import type { ImageWriteMode } from "@/lib/products/media-mode";
import { readQuery } from "@/lib/db/read";
/* ลำดับตั้งต้นของหมวด = ลำดับในโค้ด (migration 0039 · รอบที่ 264) */
import { defaultSortOrderOf } from "@/lib/products/categories";
import { normalizeCategorySectionBackground, type CategorySectionBackground } from "@/lib/products/category-theme";
import type { ProductCategoryInput, ProductIngredientInput, ProductInput, ProductMarket } from "@/lib/products/model";
import { isProductMarket } from "@/lib/products/model";
import { normalizeSearchText } from "@/lib/search/params";

/**
 * อ่าน/เขียน "สินค้า" ในฐานข้อมูล (S3 ส่วนที่ 3 · รอบที่ 103 · ถังขยะ รอบที่ 139) — ฝั่งเซิร์ฟเวอร์เท่านั้น
 *
 * หลักการเดียวกับส่วนอื่นของโปรเจกต์: **ห้ามทำให้เว็บพังเพราะฐานข้อมูล**
 * - ยังไม่ตั้ง `DATABASE_URL` / ตารางว่าง / อ่านไม่สำเร็จ → คืน `[]` หรือ `null` (หน้าเว็บถอยไปใช้เลย์เอาต์เดิม)
 * - ข้อมูลจาก DB ต้องผ่าน mapper (ไม่เชื่อค่าดิบ) · แถวที่ไม่ผ่านตัวตรวจถูก **ข้าม** ไม่ทำให้ทั้งหน้าล่ม
 * - รูปเก็บเป็น id ของ `media` ⇒ ที่นี่คืนพาธ `/media/<id>` (มติ D9: ห้ามเก็บ/ส่ง URL เต็ม)
 *
 * รอบที่ 139 เพิ่ม **ถังขยะของสินค้า** (`deleted_at`)
 * ⚠️ ฝั่งเว็บสาธารณะต้องเห็นเฉพาะ `deleted_at is null` **เสมอ** (การ์ดหมวด · สินค้าในหมวด · สินค้าเด่น)
 * ⚠️ `product_category` **ไม่มี** deleted_at — หมวดถูกล็อก 6 หมวดตามมติ Q-D (ไม่มี "ลบหมวด")
 */

/** เงื่อนไข "สินค้าที่เว็บสาธารณะเห็นได้" — ใช้ร่วมทุกคำสั่งอ่านฝั่งเว็บ (ห้ามลืม) */
const PUBLIC_PRODUCT_CONDITION = "p.deleted_at is null";

export type ProductIngredientRecord = {
  readonly nameTh: string;
  readonly nameEn: string;
  readonly percentText: string;
};

export type ProductRecord = {
  readonly id: string;
  readonly categoryId: string;
  /** ประเภทตลาด (migration 0046) — domestic/export */
  readonly market: ProductMarket;
  readonly nameTh: string;
  readonly nameEn: string;
  readonly groupTh: string;
  readonly groupEn: string;
  readonly taglineTh: string;
  readonly taglineEn: string;
  readonly detailsTh: string;
  /** ช่องภาษาอังกฤษ (รอบที่ 141) — ว่าง = หน้า EN ถอยไปใช้ไทย */
  readonly detailsEn: string;
  readonly allergensTh: string;
  readonly allergensEn: string;
  readonly netWeightTh: string;
  readonly netWeightEn: string;
  readonly fdaNumber: string;
  readonly packagingTh: string;
  readonly packagingEn: string;
  /** พาธของภาพ (`/media/<id>`) หรือ null */
  readonly imagePath: string | null;
  /** ขนาดจริงของภาพ (อ่านจากหัวไฟล์ตอนนำเข้า) — ใช้ตั้งสัดส่วนภาพโดยไม่ต้องรอโหลด */
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  /** วันเผยแพร่สินค้า (ISO) — ใช้คำนวณป้าย "ใหม่" รายเดือน · แก้ไขสินค้าไม่เปลี่ยนค่านี้ */
  readonly publishedAt: string | null;
  readonly sortOrder: number;
  readonly ingredients: readonly ProductIngredientRecord[];
};

export type ProductCategoryRecord = {
  /** รหัสภายใน (`product_category.id`) — ใช้หาสินค้า/เอกสารบล็อก · **ไม่เปลี่ยน** */
  readonly id: string;
  /** ที่อยู่บนเว็บ `/products/<slug>` (แก้ได้ · รอบที่ 280) */
  readonly slug: string;
  /** ชื่อหมวดที่แก้จากหลังบ้าน (migration 0037) — ว่าง = ใช้พจนานุกรม */
  readonly nameTh: string;
  readonly nameEn: string;
  readonly descriptionTh: string;
  readonly descriptionEn: string;
  /** ภาพหัวหมวด (หน้ารายละเอียดหมวด) */
  readonly imagePath: string | null;
  /** ขนาดจริงของภาพหัวหมวด (จาก `media`) — ใช้ตั้งสัดส่วนภาพโดยไม่ต้องรอโหลด (รอบที่ 264) */
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  /** โลโก้ที่แสดงบนการ์ด `/products` (migration 0037) — null = ใช้ไฟล์ใน public */
  readonly logoPath: string | null;
  /** ขนาดจริงของโลโก้ (จาก `media`) — ใช้ตั้งสัดส่วนภาพโดยไม่ต้องรอโหลด */
  readonly logoWidth: number | null;
  readonly logoHeight: number | null;
  /**
   * หมวดนี้ถูก "ซ่อนจากเว็บ" ไหม (migration 0039 · มติ D25 ข้อ 3)
   * ⇒ หน้ารายละเอียดต้องตอบ 404 และการ์ดต้องไม่ขึ้นเว็บ
   */
  readonly isHidden: boolean;
  /** สีพื้นหลัง 3 ส่วนของหน้าหมวด (migration 0061) — "" = ดีไซน์เดิม */
  readonly heroBackground: CategorySectionBackground;
  readonly introBackground: CategorySectionBackground;
  readonly productsBackground: CategorySectionBackground;
};

/*
  ⚠️ ต้องระบุ `p.` ทุกคอลัมน์: ตาราง `media` มีคอลัมน์ `id` เหมือนกัน ⇒ เขียนลอย ๆ จะได้
  "column reference \"id\" is ambiguous" แล้วหน้าจะไม่แสดงสินค้าเลยทั้งที่ข้อมูลอยู่ (เจอจริงตอนเขียนด่าน check:db)
*/
const PRODUCT_COLUMNS =
  "p.id, p.category_id, p.market, p.name_th, p.name_en, p.group_th, p.group_en, p.tagline_th, p.tagline_en, p.details_th, p.details_en, p.allergens_th, p.allergens_en, p.net_weight_th, p.net_weight_en, p.fda_number, p.packaging_th, p.packaging_en, p.image_media_id, p.published_at, p.sort_order";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function mediaPath(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? `/media/${value}` : null;
}

function isoStamp(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const raw = text(value).trim();
  if (raw === "") return null;
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

/** ค่าประเภทตลาดจาก DB — ค่าแปลกปลอม/ยังไม่ migrate = domestic (ไม่ทำให้หน้าพัง) */
function marketOf(value: unknown): ProductMarket {
  const raw = text(value);
  return isProductMarket(raw) ? raw : "domestic";
}

function readIngredients(raw: unknown): readonly ProductIngredientRecord[] {
  if (!Array.isArray(raw)) return [];
  const items: ProductIngredientRecord[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const nameTh = text(row.nameTh).trim();
    if (nameTh === "") continue;
    items.push({ nameTh, nameEn: text(row.nameEn), percentText: text(row.percentText) });
  }
  return items;
}

function toProductRecord(row: Record<string, unknown>): ProductRecord | null {
  const id = text(row.id).trim();
  const categoryId = text(row.category_id).trim();
  const nameTh = text(row.name_th).trim();
  if (id === "" || categoryId === "" || nameTh === "") return null;

  return {
    id,
    categoryId,
    market: marketOf(row.market),
    nameTh,
    nameEn: text(row.name_en),
    groupTh: text(row.group_th),
    groupEn: text(row.group_en),
    taglineTh: text(row.tagline_th),
    taglineEn: text(row.tagline_en),
    detailsTh: text(row.details_th),
    detailsEn: text(row.details_en),
    allergensTh: text(row.allergens_th),
    allergensEn: text(row.allergens_en),
    netWeightTh: text(row.net_weight_th),
    netWeightEn: text(row.net_weight_en),
    fdaNumber: text(row.fda_number),
    packagingTh: text(row.packaging_th),
    packagingEn: text(row.packaging_en),
    imagePath: mediaPath(row.image_media_id),
    imageWidth: typeof row.image_width === "number" && row.image_width > 0 ? row.image_width : null,
    imageHeight: typeof row.image_height === "number" && row.image_height > 0 ? row.image_height : null,
    publishedAt: isoStamp(row.published_at),
    sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
    ingredients: readIngredients(row.ingredients),
  };
}

/**
 * หมวดสินค้า (คำอธิบาย/ภาพที่นำเข้า) — คืน null ถ้าไม่รู้จัก/อ่านไม่ได้
 * ⚠️ ชื่อหมวดไม่ได้อยู่ที่นี่ — อยู่ที่ `features/products/catalog.ts` (แหล่งเดียว)
 *
 * ## อาร์กิวเมนต์รับได้ทั้ง 2 อย่าง (รอบที่ 280)
 * - **slug** = ที่อยู่บนเว็บปัจจุบัน (`/products/<slug>`) — ทางหลัก
 * - **id** = รหัสภายใน — ทางถอยของข้อมูลเก่า/ลิงก์ที่ยังชี้ id (ก่อนเจ้าของเปลี่ยน slug)
 * ⚠️ ถ้าซ้ำกันให้ **slug ชนะ** (`order by (c.slug = $1) desc`) — ป้องกันหมวดหนึ่งยึด id อีกหมวด
 */
export async function loadProductCategory(categoryIdOrSlug: string): Promise<ProductCategoryRecord | null> {
  const value = categoryIdOrSlug.trim();
  if (!isDatabaseConfigured() || value === "") return null;
  try {
    const result = await readQuery<Record<string, unknown>>(
      `select c.id, c.slug, c.name_th, c.name_en, c.description_th, c.description_en,
              c.image_media_id, c.logo_media_id, c.is_hidden,
              c.hero_background, c.intro_background, c.products_background,
              im.width  as image_width,  im.height  as image_height,
              lm.width as logo_width, lm.height as logo_height
         from product_category c
         left join media im on im.id = c.image_media_id
         left join media lm on lm.id = c.logo_media_id
        where (c.slug = $1 or c.id = $1)
        order by (c.slug = $1) desc
        limit 1`,
      [value],
    );
    const row = result.rows[0];
    if (row === undefined) return null;
    const id = text(row.id).trim();
    if (id === "") return null;
    const dim = (value: unknown): number | null =>
      typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
    const slug = text(row.slug).trim();
    return {
      id,
      slug: slug === "" ? id : slug,
      nameTh: text(row.name_th),
      nameEn: text(row.name_en),
      descriptionTh: text(row.description_th),
      descriptionEn: text(row.description_en),
      imagePath: mediaPath(row.image_media_id),
      imageWidth: dim(row.image_width),
      imageHeight: dim(row.image_height),
      logoPath: mediaPath(row.logo_media_id),
      logoWidth: dim(row.logo_width),
      logoHeight: dim(row.logo_height),
      isHidden: row.is_hidden === true,
      heroBackground: normalizeCategorySectionBackground(row.hero_background),
      introBackground: normalizeCategorySectionBackground(row.intro_background),
      productsBackground: normalizeCategorySectionBackground(row.products_background),
    };
  } catch {
    return null;
  }
}

/**
 * **ที่อยู่บนเว็บของหมวดที่มองเห็น** (รอบที่ 280) — ใช้ทำ `generateStaticParams` + sitemap
 * ⇒ หมวดใหม่/หมวดที่เปลี่ยน slug ปรากฏที่อยู่ใหม่เอง โดยไม่ต้องแก้โค้ดหรือ build ใหม่
 * คืน `[]` ถ้าอ่านไม่ได้ (ผู้เรียกถอยไปใช้ค่าในโค้ด)
 */
export async function listPublicCategorySlugs(): Promise<readonly string[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await readQuery<{ slug: string }>(
      `select coalesce(nullif(c.slug, ''), c.id) as slug
         from product_category c
        where c.is_hidden = false
        order by c.sort_order, c.id`,
    );
    return result.rows.map((row) => text(row.slug).trim()).filter((slug) => slug !== "");
  } catch {
    return [];
  }
}

/**
 * **พาธจริงของ "หน้ารายละเอียดหมวดสินค้า" ทุกหมวด** (รอบที่ 281 · ปิดหนี้ D-280-1)
 * คีย์ = id ของหน้าตัวสร้าง (`product-<รหัสภายในหมวด>`) · ค่า = `/products/<ที่อยู่ปัจจุบัน>`
 *
 * ทำไมต้องมี: id ของหน้า **ไม่เปลี่ยน** แต่ที่อยู่ (`slug`) เจ้าของแก้ได้
 * ⇒ ที่เดียวที่รู้ "พาธจริง" ของหน้าเหล่านี้ต้องอ่านจากฐานข้อมูล ไม่ใช่ประกอบจาก id
 * - ใช้ที่ **sitemap** (ข้ามพาธคงที่ของแถว `page` — กัน URL เก่าซ้ำ) และ **จอตัวสร้าง** (ปุ่มเปิดหน้าเว็บ)
 * - ⚠️ คืน **ทุกหมวด** (รวมที่ซ่อน) — ผู้เรียกเป็นคนกรองเอง (ตัว builder ต้องเปิดได้แม้หมวดถูกซ่อน)
 * - อ่านไม่ได้/ไม่มี DB ⇒ คืน `Map` ว่าง (ผู้เรียกถอยไปใช้พาธคงที่ของ 6 หมวดในโค้ด)
 */
export async function listProductDetailPagePaths(): Promise<ReadonlyMap<string, string>> {
  if (!isDatabaseConfigured()) return new Map();
  try {
    const result = await readQuery<{ id: string; slug: string }>(
      `select id, coalesce(nullif(slug, ''), id) as slug from product_category order by id`,
    );
    const paths = new Map<string, string>();
    for (const row of result.rows) {
      const id = text(row.id).trim();
      const slug = text(row.slug).trim();
      if (id === "" || slug === "") continue;
      paths.set(productDetailPageId(id), `/products/${slug}`);
    }
    return paths;
  } catch {
    return new Map();
  }
}

/**
 * หา **ประวัติที่อยู่** ของหมวดจาก slug — ใช้ทำ **301** และ "ที่อยู่ของหมวดที่ถูกลบ" (รอบที่ 280 · ขยายรอบที่ 286)
 *
 * คืน
 * - `{ categoryId, retired: false }` = ที่อยู่เก่าของหมวดที่ยังอยู่ ⇒ ผู้เรียกเด้งไปที่อยู่ปัจจุบัน (308)
 * - `{ categoryId: null, retired: true }` = ที่อยู่ของหมวดที่ **ถูกลบแล้ว** ⇒ ผู้เรียกเด้งไปหน้า `/products`
 * - `null` = ไม่เคยมีที่อยู่นี้ (ผู้เรียกต้อง 404 ต่อ — ห้ามเดา)
 *
 * ⚠️ อ่านผ่านประตูอ่านอย่างเดียว (`readQuery`) · ตารางนี้อยู่ใน `PUBLIC_READ_TABLES` แล้ว
 */
export type CategorySlugHistoryRecord = {
  /** รหัสหมวดที่ที่อยู่นี้เคยชี้ถึง — `null` = หมวดถูกลบแล้ว (แถวประวัติยังอยู่) */
  readonly categoryId: string | null;
  readonly retired: boolean;
};

export async function findCategoryHistoryBySlug(slug: string): Promise<CategorySlugHistoryRecord | null> {
  const value = slug.trim();
  if (!isDatabaseConfigured() || value === "") return null;
  try {
    const result = await readQuery<{ categoryId: string | null; retiredAt: Date | string | null }>(
      `select category_id as "categoryId", retired_at as "retiredAt"
         from product_category_slug_history
        where slug = $1
        limit 1`,
      [value],
    );
    const row = result.rows[0];
    if (row === undefined) return null;
    const id = text(row.categoryId).trim();
    /* ⚠️ `pg` คืน `timestamptz` เป็น `Date` (บทเรียนรอบที่ 197) ⇒ ตรวจแบบ "ไม่ใช่ null" เท่านั้น */
    const retired = row.retiredAt !== null && row.retiredAt !== undefined;
    if (retired) return { categoryId: null, retired: true };
    return id === "" ? null : { categoryId: id, retired: false };
  } catch {
    return null;
  }
}

/**
 * สินค้าในหมวด (เรียงตามลำดับที่นำเข้า) พร้อมส่วนผสม — คืน `[]` เสมอถ้าอ่านไม่ได้
 * ⚠️ รอบที่ 280: รับ **slug หรือ id ของหมวด** (join `product_category` แล้วเทียบทั้งสองช่อง)
 *    ⇒ หน้าที่เปิดด้วย slug ที่เปลี่ยนไปแล้วยังได้สินค้าครบ
 * 🆕 รอบ 342: แยกตาม `market` (domestic/export) — ค่าเริ่มต้น = domestic (พฤติกรรมเดิม)
 */
export async function listProductsByCategory(
  categoryIdOrSlug: string,
  market: ProductMarket = "domestic",
): Promise<readonly ProductRecord[]> {
  const value = categoryIdOrSlug.trim();
  if (!isDatabaseConfigured() || value === "") return [];
  try {
    const result = await readQuery<Record<string, unknown>>(
      `select ${PRODUCT_COLUMNS},
              min(m.width)  as image_width,
              min(m.height) as image_height,
              coalesce(
                json_agg(
                  json_build_object('nameTh', i.name_th, 'nameEn', i.name_en, 'percentText', i.percent_text)
                  order by i.sort_order
                ) filter (where i.product_id is not null),
                '[]'::json
              ) as ingredients
         from product p
         join product_category c on c.id = p.category_id
         left join product_ingredient i on i.product_id = p.id
         left join media m on m.id = p.image_media_id
        where (c.slug = $1 or c.id = $1)
          and p.market = $2
          and ${PUBLIC_PRODUCT_CONDITION}
        group by p.id
        order by p.sort_order, p.id`,
      [value, market],
    );

    const items: ProductRecord[] = [];
    for (const row of result.rows) {
      const record = toProductRecord(row);
      if (record !== null) items.push(record);
    }
    return items;
  } catch {
    return [];
  }
}

/** จำนวนสินค้า **ในประเทศ** ต่อหมวด — ใช้แสดงผลสรุป (คืน {} ถ้าอ่านไม่ได้) */
export async function countProductsByCategory(): Promise<Readonly<Record<string, number>>> {
  if (!isDatabaseConfigured()) return {};
  try {
    const result = await readQuery<{ category_id: string; total: string }>(
      `select p.category_id, count(*)::text as total
         from product p
        where ${PUBLIC_PRODUCT_CONDITION} and p.market = 'domestic'
        group by p.category_id`,
    );
    const counts: Record<string, number> = {};
    for (const row of result.rows) {
      const total = Number.parseInt(row.total, 10);
      if (typeof row.category_id === "string" && Number.isFinite(total)) counts[row.category_id] = total;
    }
    return counts;
  } catch {
    return {};
  }
}

/**
 * การ์ดหมวดสำหรับ **หน้าแรก** (รอบที่ 108) — หมวด + คำอธิบาย + ภาพ + จำนวนสินค้า ใน **คิวรีเดียว**
 *
 * ทำไมต้องมีตัวนี้: หน้าแรกเคยใช้ข้อมูลจำลองในโค้ด (`features/home/content.ts`) ซึ่งมี slug เก่า
 * ที่ไม่มีอยู่จริง (`/products/cup-noodles` ฯลฯ) ⇒ **ลิงก์เสีย 4 เส้น** · ตัวนี้ดึงของจริงจากฐานข้อมูล
 * (หมวด/ภาพ/คำอธิบายมาจากการนำเข้าเว็บเดิม · `product_category.image_media_id` → `/media/<id>`)
 * ⚠️ ลำดับการแสดง **ไม่ได้** มาจากฐานข้อมูล — ผู้เรียกเรียงตาม `CATALOG_ITEMS` ในโค้ด (แหล่งความจริงเดียวของ slug)
 */
export type ProductCategoryCardRecord = {
  /** รหัสภายในของหมวด (`product_category.id`) — ใช้ผูกกับสินค้า/พจนานุกรม · **ไม่ใช่ URL** */
  readonly id: string;
  /** ที่อยู่บนเว็บ `/products/<slug>` (รอบที่ 280) — **ใช้สร้างลิงก์การ์ด** */
  readonly slug: string;
  /** ชื่อหมวดที่แก้จากหลังบ้าน (migration 0037) — ว่าง = ใช้พจนานุกรม */
  readonly nameTh: string;
  readonly nameEn: string;
  readonly descriptionTh: string;
  readonly descriptionEn: string;
  /** ภาพหัวหมวด (`/media/<id>`) หรือ null */
  readonly imagePath: string | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  /** โลโก้การ์ด (`/media/<id>`) หรือ null = ใช้ไฟล์ใน public */
  readonly logoPath: string | null;
  readonly logoWidth: number | null;
  readonly logoHeight: number | null;
  readonly productCount: number;
  /** ลำดับการแสดงที่ผู้ดูแลจัดไว้ (migration 0039 · รอบที่ 264) */
  readonly sortOrder: number;
  /** ซ่อนจากเว็บ (มติ D25 ข้อ 3) — คิวรีสาธารณะกรองออกให้แล้ว */
  readonly isHidden: boolean;
};

/**
 * ค่าจริงของหมวด → **ค่าที่ใช้สร้าง "เอกสารตั้งต้น" ของหน้ารายละเอียดหมวด** (รอบที่ 270)
 *
 * ⚠️ ลำดับภาพต้องตรงกับหน้าเว็บจริง (`heroImageOf()` ในหน้า `/products/[slug]`): **โลโก้ก่อน แล้วจึงภาพหัวหมวด**
 *    ไม่งั้นค่าเริ่มต้นที่ได้จะไม่เหมือนหน้าเว็บที่ผู้ใช้เห็น
 */
export function detailCategoryValuesOf(row: AdminProductCategoryItem): ProductDetailCategoryValues {
  const useLogo = row.logoPath !== null && row.logoPath.trim() !== "";
  return {
    slug: row.slug,
    nameTh: row.nameTh,
    nameEn: row.nameEn,
    descriptionTh: row.descriptionTh,
    descriptionEn: row.descriptionEn,
    imagePath: useLogo ? row.logoPath : row.imagePath,
    imageWidth: useLogo ? row.logoWidth : row.imageWidth,
    imageHeight: useLogo ? row.logoHeight : row.imageHeight,
    hasProducts: row.productCount > 0,
  };
}

/** ค่าจริงของทุกหมวด (คีย์ = slug) — ให้ผู้เรียกที่อ่าน DB ได้ (Server Action · ตัวนำเข้า) ส่งเข้าเทมเพลต */
export async function loadProductDetailCategoryValues(): Promise<ReadonlyMap<string, ProductDetailCategoryValues>> {
  const rows = await listProductCategoriesForAdmin();
  return new Map(rows.map((row) => [row.id, detailCategoryValuesOf(row)]));
}

export async function listProductCategoryCards(): Promise<readonly ProductCategoryCardRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await readQuery<{
      id: string;
      slug: string;
      nameTh: string;
      nameEn: string;
      descriptionTh: string;
      descriptionEn: string;
      imageId: string | null;
      imageWidth: number | null;
      imageHeight: number | null;
      logoId: string | null;
      logoWidth: number | null;
      logoHeight: number | null;
      productCount: string;
      sortOrder: number;
      isHidden: boolean;
    }>(
      `select c.id,
              coalesce(nullif(c.slug, ''), c.id) as "slug",
              c.name_th        as "nameTh",
              c.name_en        as "nameEn",
              c.description_th as "descriptionTh",
              c.description_en as "descriptionEn",
              m.id             as "imageId",
              m.width          as "imageWidth",
              m.height         as "imageHeight",
              lm.id            as "logoId",
              lm.width         as "logoWidth",
              lm.height        as "logoHeight",
              c.sort_order     as "sortOrder",
              c.is_hidden      as "isHidden",
              count(p.id)::text as "productCount"
         from product_category c
         left join media m on m.id = c.image_media_id
         /* โลโก้การ์ด (migration 0037) — ภาพคนละใบกับภาพหัวหมวด */
         left join media lm on lm.id = c.logo_media_id
         /* ⚠️ รอบที่ 139: ใส่เงื่อนไขถังขยะใน join (ไม่ใช่ where) เพื่อให้หมวดที่ไม่มีสินค้าเหลือยังได้การ์ดอยู่ */
         /* รอบ 342: นับเฉพาะสินค้าในประเทศ (แท็บเริ่มต้น) — สินค้าส่งออกมีแท็บของตัวเอง */
         left join product p on p.category_id = c.id and ${PUBLIC_PRODUCT_CONDITION} and p.market = 'domestic'
        where c.is_hidden = false
        group by c.id, c.sort_order, c.is_hidden, m.id, m.width, m.height, lm.id, lm.width, lm.height
        order by c.sort_order, c.id`,
    );

    const cards: ProductCategoryCardRecord[] = [];
    for (const row of result.rows) {
      const count = Number.parseInt(row.productCount, 10);
      cards.push({
        id: row.id,
        slug: row.slug !== "" ? row.slug : row.id,
        nameTh: row.nameTh,
        nameEn: row.nameEn,
        descriptionTh: row.descriptionTh,
        descriptionEn: row.descriptionEn,
        imagePath: mediaPath(row.imageId),
        imageWidth: row.imageWidth,
        imageHeight: row.imageHeight,
        logoPath: mediaPath(row.logoId),
        logoWidth: row.logoWidth,
        logoHeight: row.logoHeight,
        productCount: Number.isFinite(count) ? count : 0,
        sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 100,
        isHidden: row.isHidden === true,
      });
    }
    return cards;
  } catch {
    return [];
  }
}

/**
 * สินค้าเด่นสำหรับ **หน้าแรก** — 1 ตัวต่อหมวด (ตัวแรกตามลำดับในหมวด) ใน **คิวรีเดียว**
 * · เอาเฉพาะสินค้าที่มีภาพ (การ์ดต้องมีภาพจึงจะดูดี) · ผู้เรียกเรียงตาม `CATALOG_ITEMS` เอง
 */
export type ProductHighlightRecord = {
  readonly id: string;
  readonly categoryId: string;
  readonly nameTh: string;
  readonly nameEn: string;
  readonly imagePath: string | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
};

export async function listProductHighlights(): Promise<readonly ProductHighlightRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await readQuery<{
      id: string;
      categoryId: string;
      nameTh: string;
      nameEn: string;
      imageId: string | null;
      imageWidth: number | null;
      imageHeight: number | null;
    }>(
      /* `distinct on` = เลือกแถวแรกของแต่ละหมวดตามลำดับ sort_order */
      `select distinct on (p.category_id)
              p.id,
              p.category_id as "categoryId",
              p.name_th     as "nameTh",
              p.name_en     as "nameEn",
              m.id          as "imageId",
              m.width       as "imageWidth",
              m.height      as "imageHeight"
         from product p
         join media m on m.id = p.image_media_id
        where ${PUBLIC_PRODUCT_CONDITION} and p.market = 'domestic'
        order by p.category_id, p.sort_order, p.id`,
    );

    return result.rows.map((row) => ({
      id: row.id,
      categoryId: row.categoryId,
      nameTh: row.nameTh,
      nameEn: row.nameEn,
      imagePath: mediaPath(row.imageId),
      imageWidth: row.imageWidth,
      imageHeight: row.imageHeight,
    }));
  } catch {
    return [];
  }
}

/**
 * **ตัวเลือกสินค้าแนะนำ** สำหรับหลังบ้าน + บล็อกหน้าแรก — คืน **ทุกสินค้าในประเทศที่ยังใช้งาน**
 * (หลายตัวต่อหมวด) ต่างจาก `listProductHighlights()` ที่ตั้งใจคืน 1 ตัว/หมวดสำหรับเลย์เอาต์เดิม
 *
 * ทำไมต้องมีแยก: บั๊กจริงจากเจ้าของ (2026-11-12) — ตั้ง "สินค้าแนะนำ 2–3 ตัวต่อหมวด" แล้วเว็บยังแสดง 1
 * เพราะคิวรีเดิมใช้ `distinct on (p.category_id)` ⇒ ข้อมูลถูกตัดเหลือตัวเดียวตั้งแต่ชั้นฐานข้อมูล
 * ⇒ ตัวเลือก "จำนวนต่อหมวด" ไม่มีทางทำงานได้เลย
 *
 * ⚠️ ใช้ `left join media` เพื่อให้สินค้าที่ยังไม่มีภาพยังเลือกได้ (การ์ดจะแสดงเฉพาะชื่อ)
 * ⚠️ เรียงตามหมวด → ลำดับสินค้า → id ⇒ ผลลัพธ์คงที่และตัวเรนเดอร์ตัด N ตัวแรกได้ตรงตามที่เห็นในหลังบ้าน
 */
export async function listProductShowcaseCandidates(): Promise<readonly ProductHighlightRecord[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await readQuery<{
      id: string;
      categoryId: string;
      nameTh: string;
      nameEn: string;
      imageId: string | null;
      imageWidth: number | null;
      imageHeight: number | null;
    }>(
      `select p.id,
              p.category_id as "categoryId",
              p.name_th     as "nameTh",
              p.name_en     as "nameEn",
              m.id          as "imageId",
              m.width       as "imageWidth",
              m.height      as "imageHeight"
         from product p
         left join media m on m.id = p.image_media_id
        where ${PUBLIC_PRODUCT_CONDITION} and p.market = 'domestic'
        order by p.category_id, p.sort_order, p.id`,
    );

    return result.rows.map((row) => ({
      id: row.id,
      categoryId: row.categoryId,
      nameTh: row.nameTh,
      nameEn: row.nameEn,
      imagePath: mediaPath(row.imageId),
      imageWidth: row.imageWidth,
      imageHeight: row.imageHeight,
    }));
  } catch {
    return [];
  }
}

/* ── ฝั่งเขียน (ใช้โดยสคริปต์นำเข้า) — โยน error ออกไปถ้าล้มเหลว (ห้ามกลืน) ────── */

/**
 * วิธีเขียนภาพ (รอบที่ 134)
 * - `keep` (ค่าตั้งต้น) — ภาพ `null` = **คงภาพเดิมไว้** ⇒ ใช้โดยสคริปต์นำเข้า
 *   (เว็บเดิมมีหมวด/สินค้าที่ไม่มีภาพ ⇒ นำเข้าซ้ำต้องไม่ลบภาพที่ผู้ดูแลเลือกไว้)
 * - `set` — เขียนทับตามค่าที่ส่งมา (`null` = ล้างภาพ) ⇒ ใช้โดย **หน้าจอหลังบ้าน**
 *   (ผู้ดูแลเลือก "ไม่ใช้ภาพ" แล้วต้องลบได้จริง ไม่ใช่เงียบ ๆ คงของเดิมไว้)
 *
 * ⚠️ รอบที่ 263: ชนิด + ตัวช่วยเลือกโหมดจากฟอร์ม ย้ายไป `lib/products/media-mode.ts`
 *    (โมดูลล้วน ⇒ เทสต์ตรรกะ "ฟิลด์หาย = ไม่ลบภาพ" ได้ตรง ๆ) · ที่นี่ re-export ไว้ให้ผู้เรียกเดิมใช้ได้
 */
export type { ImageWriteMode } from "@/lib/products/media-mode";

function imageWriteExpression(mode: ImageWriteMode | undefined, table: string, column = "image_media_id"): string {
  if ((mode ?? "keep") === "set") return `excluded.${column}`;
  return `coalesce(excluded.${column}, ${table}.${column})`;
}

/**
 * วิธีเขียน **ชื่อหมวด** (migration 0037 · รอบที่ 254)
 * - `keep` (ค่าตั้งต้น) — เขียนเฉพาะเมื่อของเดิม **ว่าง** ⇒ สคริปต์นำเข้า/ที่ไม่ได้ตั้งใจแก้ใช้
 *   ("ไม่ทับงานคน" — รันนำเข้าซ้ำหลังเจ้าของตั้งชื่อแล้ว = ชื่อเดิมอยู่)
 * - `replace` — เขียนทับตามค่าที่ส่งมาเสมอ ⇒ **หลังบ้านใช้** (กดบันทึก = ค่าที่กรอกต้องชนะ · ล้างชื่อได้)
 */
export type NameWriteMode = "keep" | "replace";

function nameWriteExpression(mode: NameWriteMode | undefined, column: string): string {
  if ((mode ?? "keep") === "replace") return `excluded.${column}`;
  return `case when product_category.${column} = '' then excluded.${column} else product_category.${column} end`;
}

export async function upsertProductCategory(
  input: ProductCategoryInput,
  actor: string,
  imageMediaId: string | null,
  options: {
    readonly imageMode?: ImageWriteMode;
    /**
     * โลโก้การ์ดของหมวด (migration 0037 · รอบที่ 254) — ไม่ส่ง = **ไม่แตะของเดิม**
     * (ส่ง `null` + `logoMode: "set"` = ล้างโลโก้ ⇒ กลับไปใช้ไฟล์ใน `public/`)
     */
    readonly logoMediaId?: string | null;
    readonly logoMode?: ImageWriteMode;
    readonly nameMode?: NameWriteMode;
  } = {},
): Promise<void> {
  /*
    โลโก้: ไม่ส่งค่า = ส่ง `null` + โหมด "keep" ⇒ `coalesce(null, ของเดิม)` = ไม่เปลี่ยน
    (ต่างจากชื่อ: ชื่อมีค่าเริ่มต้น '' ในสคีมา จึงใช้ `nameWriteExpression` แยก)
  */
  const logoMediaId = options.logoMediaId ?? null;
  const logoMode = options.logoMode ?? "keep";

  await getPool().query(
    `insert into product_category (id, slug, source_id, name_th, name_en, description_th, description_en, image_media_id, logo_media_id, sort_order, updated_at, updated_by)
       /* slug เริ่มต้น = id (URL วันแรกเหมือนเดิม · รอบที่ 279/280) — สาขา on conflict ไม่แตะ slug */
       values ($1, $1, $2, $3, $4, $5, $6, $7, $8, $10, now(), $9)
     on conflict (id) do update set
       /* ค่าว่างต้องไม่ลบ source_id เดิม (แบบฟอร์มหลังบ้านส่งค่านี้ผ่านช่องซ่อน) */
       source_id      = coalesce(nullif(excluded.source_id, ''), product_category.source_id),
       name_th        = ${nameWriteExpression(options.nameMode, "name_th")},
       name_en        = ${nameWriteExpression(options.nameMode, "name_en")},
       description_th = excluded.description_th,
       description_en = excluded.description_en,
       image_media_id = ${imageWriteExpression(options.imageMode, "product_category")},
       logo_media_id  = ${imageWriteExpression(logoMode, "product_category", "logo_media_id")},
       updated_at     = now(),
       updated_by     = excluded.updated_by`,
    [
      input.id,
      input.sourceId,
      input.nameTh,
      input.nameEn,
      input.descriptionTh,
      input.descriptionEn,
      imageMediaId,
      logoMediaId,
      actor,
      /*
        ลำดับตั้งต้น = ลำดับในโค้ด (10, 20, …) — เขียนเฉพาะตอน **สร้างแถวใหม่**
        ⚠️ สาขา `on conflict` ไม่แตะ `sort_order` ⇒ รันนำเข้าซ้ำ **ไม่ทับลำดับที่ผู้ดูแลจัดไว้** (รอบที่ 264)
      */
      defaultSortOrderOf(input.id),
    ],
  );
}

/**
 * นำ **โลโก้การ์ด** ของหมวดเข้าฐานข้อมูล (migration 0037 · รอบที่ 254) — ใช้โดยสคริปต์ `npm run products:logos`
 *
 * ⚠️ **ไม่ทับงานคน**: เขียนเฉพาะเมื่อ `logo_media_id` ยังว่าง (fill-only)
 *    ⇒ รันนำเข้าซ้ำหลังเจ้าของเปลี่ยนโลโก้จากหลังบ้าน = ไม่มีอะไรเปลี่ยน
 * สร้างแถวหมวดให้ถ้ายังไม่มี (ฐานข้อมูลใหม่ที่ยังไม่รัน `products:import`)
 * คืน `true` = เขียนจริง · `false` = มีโลโก้อยู่แล้ว/ไม่มีอะไรต้องทำ
 */
export async function importCategoryLogo(id: string, logoMediaId: string, actor: string): Promise<boolean> {
  await getPool().query(
    `insert into product_category (id, slug, name_th, name_en, sort_order, updated_at, updated_by)
       values ($1, $1, '', '', $3, now(), $2)
     on conflict (id) do nothing`,
    [id, actor, defaultSortOrderOf(id)],
  );
  const result = await getPool().query(
    `update product_category
        set logo_media_id = $2, updated_at = now(), updated_by = $3
      where id = $1 and logo_media_id is null`,
    [id, logoMediaId, actor],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * โหมดเขียนทับเมื่อ "มีแถวเดิมอยู่แล้ว" (รอบที่ 140)
 * - `replace` (ค่าเริ่มต้น) — เขียนทับทุกช่อง · **หลังบ้านใช้โหมดนี้** (ผู้ดูแลกดบันทึก = ค่าที่กรอกต้องชนะ)
 * - `protect-edited` — **สคริปต์นำเข้าใช้**: ถ้าแถวเดิมถูกแก้โดย **ผู้ใช้อื่น** (คนละคนกับที่กำลังเขียน)
 *   ให้คงค่าเดิมไว้ ⇒ "รันนำเข้าซ้ำไม่ทับงานที่แก้จากหลังบ้าน"
 *
 * ⚠️ ตรวจด้วย `updated_by` ไม่ใช่ "ค่าเปลี่ยนไปจากต้นฉบับไหม" — เพราะเราเทียบได้แค่ "ใครเขียนล่าสุด"
 *    (ถ้าคนแก้กลับไปเป็นค่าเดิมเป๊ะ ก็ยังนับว่าคนแก้ — ปลอดภัยกว่า)
 */
export type ProductWriteMode = "replace" | "protect-edited";

export type ProductUpsertResult = {
  /** true = เพิ่งสร้างแถวใหม่ (ไม่มีของเดิม) */
  readonly created: boolean;
  /** true = เจอของเดิมที่ "คนอื่นแก้" และโหมด protect-edited จึงคงค่าเดิมไว้จริง */
  readonly protectedEdit: boolean;
};

/** เงื่อนไข "แถวเดิมถูกแก้โดยคนอื่น" — ใช้ทั้งการคงค่าและตัดสินว่าเขียน updated_at/by ไหม */
const PROTECTED_EDIT_CONDITION = "product.updated_by is distinct from excluded.updated_by";

/** ค่าที่จะเขียนลงคอลัมน์: โหมดปกติ = ค่าที่ส่งมา · โหมดป้องกัน = คงค่าเดิมเมื่อคนอื่นเป็นคนแก้ล่าสุด */
function guardedColumn(mode: ProductWriteMode | undefined, column: string): string {
  if ((mode ?? "replace") !== "protect-edited") return `excluded.${column}`;
  return `case when ${PROTECTED_EDIT_CONDITION} then product.${column} else excluded.${column} end`;
}

/**
 * โหมดป้องกันต้อง **คง `updated_at`/`updated_by` เดิมไว้ด้วย** เมื่อกันไว้
 * ⚠️ ถ้าไม่คง: การนำเข้าครั้งที่ 2 จะเห็นว่า "คนแก้ล่าสุดคือตัวนำเข้าเอง" ⇒ ทับงานคนในรอบถัดไปทันที
 *    (กับดักนี้จับได้ด้วยเทสต์ "นำเข้าซ้ำ 2 ครั้ง" ใน `check:db` วงจรที่ 27)
 */
function guardedNow(mode: ProductWriteMode | undefined): string {
  if ((mode ?? "replace") !== "protect-edited") return "now()";
  return `case when ${PROTECTED_EDIT_CONDITION} then product.updated_at else now() end`;
}

export async function upsertProduct(
  input: ProductInput,
  actor: string,
  imageMediaId: string | null,
  options: { readonly imageMode?: ImageWriteMode; readonly writeMode?: ProductWriteMode } = {},
): Promise<ProductUpsertResult> {
  /*
    `previous` อ่านค่าก่อนคำสั่ง (CTE เห็น snapshot ของ statement) ⇒ รู้ว่าแถวเดิมมีไหม/ใครแก้ล่าสุด
    แล้วคืนกลับให้ผู้เรียกนับว่า "ป้องกันไว้กี่รายการ" ได้ (สคริปต์นำเข้าใช้รายงานผล)
  */
  const result = await getPool().query<{ previous_total: number; previous_actor: string | null }>(
    `with previous as (
        select count(*)::int as total, max(updated_by) as actor from product where id = $1
      ),
      upserted as (
        insert into product (
          id, category_id, market, source_id, source_url, name_th, name_en, group_th, group_en,
          tagline_th, tagline_en, details_th, details_en, allergens_th, allergens_en,
          net_weight_th, net_weight_en, fda_number, packaging_th, packaging_en,
          image_media_id, sort_order, updated_at, updated_by
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
                  $21, $22, now(), $23)
        on conflict (id) do update set
          category_id    = ${guardedColumn(options.writeMode, "category_id")},
          market         = ${guardedColumn(options.writeMode, "market")},
          source_id      = excluded.source_id,
          source_url     = excluded.source_url,
          name_th        = ${guardedColumn(options.writeMode, "name_th")},
          name_en        = ${guardedColumn(options.writeMode, "name_en")},
          group_th       = ${guardedColumn(options.writeMode, "group_th")},
          group_en       = ${guardedColumn(options.writeMode, "group_en")},
          tagline_th     = ${guardedColumn(options.writeMode, "tagline_th")},
          tagline_en     = ${guardedColumn(options.writeMode, "tagline_en")},
          details_th     = ${guardedColumn(options.writeMode, "details_th")},
          details_en     = ${guardedColumn(options.writeMode, "details_en")},
          allergens_th   = ${guardedColumn(options.writeMode, "allergens_th")},
          allergens_en   = ${guardedColumn(options.writeMode, "allergens_en")},
          net_weight_th  = ${guardedColumn(options.writeMode, "net_weight_th")},
          net_weight_en  = ${guardedColumn(options.writeMode, "net_weight_en")},
          fda_number     = ${guardedColumn(options.writeMode, "fda_number")},
          packaging_th   = ${guardedColumn(options.writeMode, "packaging_th")},
          packaging_en   = ${guardedColumn(options.writeMode, "packaging_en")},
          image_media_id = ${imageWriteExpression(options.imageMode, "product")},
          sort_order     = ${guardedColumn(options.writeMode, "sort_order")},
          updated_at     = ${guardedNow(options.writeMode)},
          updated_by     = ${guardedColumn(options.writeMode, "updated_by")}
        returning id
      )
     select (select total from previous) as previous_total,
            (select actor from previous) as previous_actor`,
    [
      input.id,
      input.categoryId,
      input.market ?? "domestic",
      input.sourceId,
      input.sourceUrl,
      input.nameTh,
      input.nameEn,
      input.groupTh,
      input.groupEn,
      input.taglineTh,
      input.taglineEn,
      input.detailsTh,
      input.detailsEn,
      input.allergensTh,
      input.allergensEn,
      input.netWeightTh,
      input.netWeightEn,
      input.fdaNumber,
      input.packagingTh,
      input.packagingEn,
      imageMediaId,
      input.sortOrder,
      actor,
    ],
  );

  const total = result.rows[0]?.previous_total ?? 0;
  const previousActor = result.rows[0]?.previous_actor ?? null;
  const created = total === 0;
  return {
    created,
    protectedEdit:
      !created && (options.writeMode ?? "replace") === "protect-edited" && previousActor !== actor,
  };
}

/** แทนที่ส่วนผสมทั้งชุดของสินค้า (ใน transaction เดียว — นำเข้าซ้ำแล้วได้ผลเท่าเดิม) */
export async function replaceProductIngredients(productId: string, items: readonly ProductIngredientInput[]): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("delete from product_ingredient where product_id = $1", [productId]);
    for (const [index, item] of items.entries()) {
      await client.query(
        "insert into product_ingredient (product_id, sort_order, name_th, name_en, percent_text) values ($1, $2, $3, $4, $5)",
        [productId, index, item.nameTh, item.nameEn, item.percentText],
      );
    }
  });
}

/** id สินค้าที่ยังใช้งาน (ไม่รวมของในถัง) — ใช้คำนวณ `--prune` ของสคริปต์นำเข้า (รอบที่ 142) */
export async function listProductIds(): Promise<readonly string[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<{ id: string }>("select id from product where deleted_at is null order by id");
    return result.rows.map((row) => row.id);
  } catch {
    return [];
  }
}

/** ลบสินค้า 1 รายการ **ถาวร** (ใช้ในด่านตรวจ/สคริปต์นำเข้า/ล้างข้อมูลทดสอบ) — ส่วนผสมถูกลบตาม (on delete cascade)
 *  ⚠️ หลังบ้านต้องใช้ `deleteProductForever()` (มีประตูถังขยะ) ไม่ใช่ตัวนี้ */
export async function deleteProduct(id: string): Promise<void> {
  await getPool().query("delete from product where id = $1", [id]);
}

/**
 * ลบสินค้า **ถาวรจากถังขยะ** (รอบที่ 139) — ใช้เฉพาะหลังบ้าน
 *
 * ⚠️ **ประตูอยู่ที่ SQL เอง**: `and deleted_at is not null` ⇒ สินค้าที่ไม่เคยเข้าถังขยะ
 *    ถูกลบไม่ได้แม้ action จะถูกเรียกตรง ๆ (fail-closed · เทสต์ได้ที่ `check:db` วงจรที่ 26)
 * คืน `true` = ลบจริง 1 แถว · `false` = ไม่เข้าเงื่อนไข (ยังไม่เข้า ถังขยะ/ไม่มีแถว)
 */
export async function deleteProductForever(id: string): Promise<boolean> {
  const result = await getPool().query("delete from product where id = $1 and deleted_at is not null", [id]);
  return (result.rowCount ?? 0) > 0;
}

/** ลบหมวด (ใช้ในด่านตรวจ/ล้างข้อมูลทดสอบ) */
export async function deleteProductCategory(id: string): Promise<void> {
  await getPool().query("delete from product_category where id = $1", [id]);
}

/* ── หลังบ้าน (รอบที่ 131 · ถังขยะ รอบที่ 139) — แก้สินค้า/ส่วนผสม/หมวด ───────── */

export type AdminProductListItem = {
  readonly id: string;
  readonly sourceId: string;
  readonly categoryId: string;
  /** ประเภทตลาด (migration 0046) */
  readonly market: ProductMarket;
  readonly nameTh: string;
  readonly nameEn: string;
  readonly groupTh: string;
  readonly imagePath: string | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  readonly ingredientCount: number;
  /** ลำดับการแสดงในหมวด — ต้องส่งกลับตอนบันทึก ไม่งั้นแก้สินค้าแล้วลำดับเพี้ยน (เคสจริงรอบที่ 134) */
  readonly sortOrder: number;
  /** `true` = อยู่ในถังขยะ (ไม่ขึ้นเว็บ) — รอบที่ 139 */
  readonly trashed: boolean;
  /** `YYYY-MM-DDTHH:MM` (เวลาไทย) หรือ null */
  readonly updatedLocal: string | null;
};

export type AdminProductDetail = AdminProductListItem & {
  readonly groupEn: string;
  readonly taglineTh: string;
  readonly taglineEn: string;
  readonly detailsTh: string;
  readonly allergensTh: string;
  readonly netWeightEn: string;
  readonly netWeightTh: string;
  readonly fdaNumber: string;
  readonly packagingTh: string;
  readonly packagingEn: string;
  readonly detailsEn: string;
  readonly allergensEn: string;
  readonly ingredients: readonly ProductIngredientRecord[];
};

const ADMIN_PRODUCT_COLUMNS = `p.id, p.source_id, p.category_id, p.market, p.name_th, p.name_en, p.group_th, p.group_en,
       p.tagline_th, p.tagline_en, p.details_th, p.details_en, p.allergens_th, p.allergens_en,
       p.net_weight_th, p.net_weight_en, p.fda_number, p.packaging_th, p.packaging_en, p.sort_order,
       (p.deleted_at is not null) as trashed,
       m.id as image_id, m.width as image_width, m.height as image_height,
       (select count(*)::int from product_ingredient i where i.product_id = p.id) as ingredient_count,
       to_char(p.updated_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI') as updated_local`;

function toAdminProduct(row: Record<string, unknown>): AdminProductListItem | null {
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (id === "") return null;
  const imageId = typeof row.image_id === "string" ? row.image_id.trim() : "";
  const updatedLocal = typeof row.updated_local === "string" ? row.updated_local.trim() : "";
  const num = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

  return {
    id,
    sourceId: typeof row.source_id === "string" ? row.source_id : "",
    categoryId: typeof row.category_id === "string" ? row.category_id : "",
    market: marketOf(row.market),
    nameTh: typeof row.name_th === "string" ? row.name_th : "",
    nameEn: typeof row.name_en === "string" ? row.name_en : "",
    groupTh: typeof row.group_th === "string" ? row.group_th : "",
    imagePath: imageId === "" ? null : `/media/${imageId}`,
    imageWidth: num(row.image_width),
    imageHeight: num(row.image_height),
    ingredientCount: typeof row.ingredient_count === "number" ? row.ingredient_count : 0,
    sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
    trashed: row.trashed === true,
    updatedLocal: updatedLocal === "" ? null : updatedLocal,
  };
}

/** แท็บของหน้ารายการสินค้าหลังบ้าน (รอบที่ 139) */
export type AdminProductTab = "all" | "trash";

/** ตัวนับของแต่ละแท็บ — ใช้โชว์บนหัวแท็บ */
export async function adminProductCounts(): Promise<{ readonly all: number; readonly trash: number }> {
  if (!isDatabaseConfigured()) return { all: 0, trash: 0 };
  try {
    const result = await getPool().query<{ all: string; trash: string }>(
      `select count(*) filter (where deleted_at is null)::text as "all",
              count(*) filter (where deleted_at is not null)::text as trash
         from product`,
    );
    const row = result.rows[0];
    return {
      all: Number.parseInt(row?.all ?? "0", 10) || 0,
      trash: Number.parseInt(row?.trash ?? "0", 10) || 0,
    };
  } catch {
    return { all: 0, trash: 0 };
  }
}

/**
 * ย้ายสินค้าเข้าถังขยะ / กู้คืน (รอบที่ 139 · **ประตูสองทาง รอบที่ 177**)
 * - ตั้ง `updated_by` + `deleted_by` ⇒ รู้ว่าใครทำ (audit log มีรายละเอียดอีกชั้น)
 * - **ไม่แตะเนื้อหา/ส่วนผสม/ภาพ** ⇒ กู้คืนได้ครบเหมือนเดิม
 *
 * ⚠️ **รอบที่ 177: ประตูอยู่ที่ SQL ทั้งสองทาง** (เดิมกู้คืนได้แม้แถวยังใช้งานอยู่)
 *    `trashed=true` → ต้องเป็นของที่ **ยังใช้งานอยู่** · `trashed=false` → ต้องเป็นของที่ **อยู่ในถัง**
 *    ⇒ เรียกซ้ำ/ยิงฟอร์มปลอมหาของผิดสถานะ = ไม่มีแถวถูกแก้ (คืน `false`)
 *    หลักเดียวกับ `restoreContentTrashItem()` ใน `lib/trash/content.ts` (ตารางรวมใช้ตัวนั้น)
 * ⚠️ `deleted_at` กับ `deleted_by` ต้องเป็นคู่กันเสมอ: กู้คืน = ล้างทั้งสอง
 */
export async function setProductTrashed(id: string, trashed: boolean, actor: string): Promise<boolean> {
  /* เลือกจากสองสตริงคงที่เท่านั้น (ไม่มีค่าจากผู้ใช้) ⇒ ไม่มีทางกลายเป็น SQL injection */
  const guard = trashed ? "deleted_at is null" : "deleted_at is not null";
  const result = await getPool().query(
    `update product
        set deleted_at = case when $2 then now() else null end,
            deleted_by = case when $2 then $3 else null end,
            updated_at = now(),
            updated_by = $3
      where id = $1 and ${guard}`,
    [id, trashed, actor],
  );
  return (result.rowCount ?? 0) > 0;
}

/** รายการสินค้าสำหรับหลังบ้าน (กรองตามหมวด + ค้นหา + แท็บ) */
export async function listProductsForAdmin(input: {
  readonly categoryId?: string;
  readonly market?: ProductMarket;
  readonly search?: string;
  readonly tab?: AdminProductTab;
}): Promise<{ readonly items: readonly AdminProductListItem[]; readonly total: number }> {
  if (!isDatabaseConfigured()) return { items: [], total: 0 };

  const params: unknown[] = [];
  const where: string[] = [];

  /* แท็บเป็นตัวกำหนดว่าจะเห็นของในถังหรือของใช้งาน (ไม่ระบุ = ของใช้งาน ปลอดภัยกว่า) */
  where.push((input.tab ?? "all") === "trash" ? "p.deleted_at is not null" : "p.deleted_at is null");

  const category = (input.categoryId ?? "").trim();
  if (category !== "") {
    params.push(category);
    where.push(`p.category_id = $${String(params.length)}`);
  }
  if (input.market !== undefined) {
    params.push(input.market);
    where.push(`p.market = $${String(params.length)}`);
  }
  /* ⚠️ ประตูที่ชั้นข้อมูล (รอบที่ 291): ห้ามให้อักขระควบคุม/NUL ถึง SQL */
  const term = normalizeSearchText(input.search ?? "", 80);
  if (term !== "") {
    params.push(`%${term}%`);
    const index = params.length;
    where.push(`(p.name_th ilike $${String(index)} or p.name_en ilike $${String(index)} or p.group_th ilike $${String(index)})`);
  }

  const clause = where.length === 0 ? "" : `where ${where.join(" and ")}`;

  try {
    const totalResult = await getPool().query<{ count: string }>(
      `select count(*)::text as count from product p ${clause}`,
      params,
    );
    const total = Number.parseInt(totalResult.rows[0]?.count ?? "0", 10);

    const result = await getPool().query<Record<string, unknown>>(
      `select ${ADMIN_PRODUCT_COLUMNS}
         from product p
         left join media m on m.id = p.image_media_id
         ${clause}
        order by p.category_id, p.sort_order, p.id`,
      params,
    );

    const items: AdminProductListItem[] = [];
    for (const row of result.rows) {
      const item = toAdminProduct(row);
      if (item !== null) items.push(item);
    }
    return { items, total: Number.isFinite(total) ? total : 0 };
  } catch {
    return { items: [], total: 0 };
  }
}

/** สินค้า 1 ชิ้นพร้อมส่วนผสม (สำหรับหน้าจอแก้) */
export async function loadProductForAdmin(id: string): Promise<AdminProductDetail | null> {
  if (!isDatabaseConfigured()) return null;
  const key = id.trim();
  if (key === "") return null;

  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select ${ADMIN_PRODUCT_COLUMNS}
         from product p
         left join media m on m.id = p.image_media_id
        where p.id = $1
        limit 1`,
      [key],
    );
    const row = result.rows[0];
    if (row === undefined) return null;
    const base = toAdminProduct(row);
    if (base === null) return null;

    const ingredients = await getPool().query<Record<string, unknown>>(
      `select sort_order, name_th, name_en, percent_text from product_ingredient where product_id = $1 order by sort_order`,
      [key],
    );

    return {
      ...base,
      groupEn: typeof row.group_en === "string" ? row.group_en : "",
      taglineTh: typeof row.tagline_th === "string" ? row.tagline_th : "",
      taglineEn: typeof row.tagline_en === "string" ? row.tagline_en : "",
      detailsTh: typeof row.details_th === "string" ? row.details_th : "",
      detailsEn: typeof row.details_en === "string" ? row.details_en : "",
      allergensTh: typeof row.allergens_th === "string" ? row.allergens_th : "",
      allergensEn: typeof row.allergens_en === "string" ? row.allergens_en : "",
      netWeightTh: typeof row.net_weight_th === "string" ? row.net_weight_th : "",
      netWeightEn: typeof row.net_weight_en === "string" ? row.net_weight_en : "",
      fdaNumber: typeof row.fda_number === "string" ? row.fda_number : "",
      packagingTh: typeof row.packaging_th === "string" ? row.packaging_th : "",
      packagingEn: typeof row.packaging_en === "string" ? row.packaging_en : "",
      ingredients: ingredients.rows.map((item) => ({
        sortOrder: typeof item.sort_order === "number" ? item.sort_order : 0,
        nameTh: typeof item.name_th === "string" ? item.name_th : "",
        nameEn: typeof item.name_en === "string" ? item.name_en : "",
        percentText: typeof item.percent_text === "string" ? item.percent_text : "",
      })),
    };
  } catch {
    return null;
  }
}

export type AdminProductCategoryItem = {
  /** รหัสภายในของหมวด (`product_category.id`) — ตรงกับ `CATALOG_ITEMS` ในโค้ดสำหรับหมวดเดิม */
  readonly id: string;
  /** ที่อยู่บนเว็บ `/products/<slug>` (แก้ได้ · รอบที่ 280) */
  readonly slug: string;
  /** id ของหน้าในเว็บเดิม — ต้องส่งกลับตอนบันทึก (ไม่งั้นเขียนทับเป็นค่าว่าง) */
  readonly sourceId: string;
  /** ชื่อหมวดที่แก้จากหลังบ้าน (migration 0037) — ว่าง = ยังใช้ชื่อจากพจนานุกรม */
  readonly nameTh: string;
  readonly nameEn: string;
  readonly descriptionTh: string;
  readonly descriptionEn: string;
  /** ภาพหัวหมวด (หน้ารายละเอียดหมวด) */
  readonly imagePath: string | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  /** โลโก้ที่แสดงบนการ์ด `/products` (migration 0037) — null = ใช้ไฟล์ใน public */
  readonly logoPath: string | null;
  readonly logoWidth: number | null;
  readonly logoHeight: number | null;
  readonly productCount: number;
};

/**
 * หมวดสินค้าสำหรับ **หน้าจอหลังบ้าน** (รอบที่ 134) — ใช้ทำแฟอร์ม "คำอธิบาย/ภาพปกหมวด"
 *
 * - คืนเฉพาะแถวที่มีใน DB ⇒ ผู้เรียกต้อง **ประกอบกับ `CATALOG_ITEMS`** เพื่อให้ครบ 6 หมวดเสมอ
 *   (หมวดที่ยังไม่มีแถว = ยังไม่มีคำอธิบาย/ภาพ ⇒ ฟอร์มเริ่มจากช่องว่างได้)
 * - `sourceId` ต้องคืนออกไปให้ฟอร์มส่งกลับ (repository กันค่าว่างเขียนทับอยู่แล้ว แต่ไม่ควรพึ่งชั้นเดียว)
 * - ⚠️ ชื่อหมวดว่างได้ (migration 0037) = ยังใช้ชื่อจากพจนานุกรม ⇒ ฟอร์มควรแสดงค่าเริ่มต้นจากพจนานุกรม
 */
export async function listProductCategoriesForAdmin(): Promise<readonly AdminProductCategoryItem[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<{
      id: string;
      slug: string;
      sourceId: string | null;
      nameTh: string;
      nameEn: string;
      descriptionTh: string;
      descriptionEn: string;
      imageId: string | null;
      imageWidth: number | null;
      imageHeight: number | null;
      logoId: string | null;
      logoWidth: number | null;
      logoHeight: number | null;
      productCount: string;
    }>(
      `select c.id,
              coalesce(nullif(c.slug, ''), c.id) as "slug",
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
              count(p.id)::text as "productCount"
         from product_category c
         left join media m on m.id = c.image_media_id
         left join media lm on lm.id = c.logo_media_id
         left join product p on p.category_id = c.id
        group by c.id, c.slug, c.source_id, c.name_th, c.name_en, c.description_th, c.description_en,
                 m.id, m.width, m.height, lm.id, lm.width, lm.height
        order by c.id`,
    );

    return result.rows.map((row) => {
      const count = Number.parseInt(row.productCount, 10);
      return {
        id: row.id,
        slug: row.slug !== "" ? row.slug : row.id,
        sourceId: typeof row.sourceId === "string" ? row.sourceId : "",
        nameTh: row.nameTh,
        nameEn: row.nameEn,
        descriptionTh: row.descriptionTh,
        descriptionEn: row.descriptionEn,
        imagePath: mediaPath(row.imageId),
        imageWidth: row.imageWidth,
        imageHeight: row.imageHeight,
        logoPath: mediaPath(row.logoId),
        logoWidth: row.logoWidth,
        logoHeight: row.logoHeight,
        productCount: Number.isFinite(count) ? count : 0,
      };
    });
  } catch {
    return [];
  }
}
