import { CATALOG_ITEMS } from "@/features/products/catalog";
import { isThemePaletteSlot } from "@/lib/chrome/theme";
import type { Language } from "@/lib/content/home-section";
/*
  ⚠️ ห้าม import พจนานุกรมก้อนรวม (`messages/th` · `messages/en`) จากไฟล์นี้
  เพราะไฟล์นี้ถูกดึงเข้า client bundle ผ่านตัวเรนเดอร์บล็อก/พรีวิวหลังบ้าน ⇒ พจนานุกรมทั้งหมดจะถูกลงเบราว์เซอร์
  ใช้เฉพาะพื้นที่ `catalog` ที่ต้องการจริง (productsPage.items)
*/
import { productsPage as productsPageEn } from "@/lib/i18n/messages/areas/en/catalog";
import { productsPage as productsPageTh } from "@/lib/i18n/messages/areas/th/catalog";
import { categoryNameOf } from "@/lib/products/display";
import type { ProductCategoryCardRecord, ProductHighlightRecord } from "@/lib/products/repository";
import type { ProductShowcaseCardBackground } from "@/lib/blocks/types";

/**
 * ชั้นข้อมูล + ตรรกะของ **บล็อกไดนามิก "หมวดสินค้า + สินค้าแนะนำ"** — รอบที่ 211 (ขั้น 2 ส่วน ก)
 *
 * มติเจ้าของ: *"เราจะทำใหม่ให้เข้ากับข้อมูลจริงทั้งโครงสร้าง … ทีละขั้น"* (ทิศทางกำหนดที่ `/admin/builder/home`)
 *
 * ทำไมต้องมี: "บล็อก" ปกติเป็น **เนื้อหานิ่งที่พิมพ์เก็บในเอกสาร** ⇒ ทำให้ตรงกับหน้าเว็บจริงไม่ได้
 * (การ์ดหมวดไม่รู้ว่ามีสินค้ากี่ชิ้น/ภาพอะไร) ⇒ บล็อกนี้เป็น **บล็อกไดนามิก** ตัวแรก:
 * เก็บแค่ **ตัวเลือก** ในเอกสาร (คอลัมน์/จำนวน/เลือกหมวด) แล้ว **ดึงข้อมูลจริงจากฐานข้อมูลตอนเรนเดอร์**
 *
 * กติกา
 * - **ไม่มีข้อมูล = ไม่เรนเดอร์** (`isEmpty`) — หน้าเว็บต้องไม่พังเพราะฐานข้อมูลว่าง/ล่ม (ตัวอ่านคืน `[]` ให้เอง)
 * - เก็บ **พาธ** ไม่เก็บ URL เต็ม (มติ D9) · ลิงก์หมวด = `/products/<id>` (id ในฐานข้อมูล = slug)
 * - ตรรกะล้วน (ไม่แตะ DB/React) ⇒ ทดสอบได้ด้วย `node --test`
 */
export type ProductShowcaseOptions = {
  readonly cardBackground: ProductShowcaseCardBackground;
  readonly imageBackground: ProductShowcaseCardBackground;
  readonly columns: 1 | 2 | 3;
  /** แสดงการ์ด "สินค้าแนะนำ" (เด่น 1 ตัวต่อหมวด) */
  readonly showFeatured: boolean;
  /** กี่ตัวต่อหมวด (1–3) — ใช้เมื่อ `showFeatured` */
  readonly featuredPerCategory: number;
  /** เลือกเฉพาะหมวดที่ต้องการ (รหัส = slug) · ว่าง = ทุกหมวด */
  readonly categoryIds: readonly string[];
  /**
   * สินค้าที่ผู้ดูแลเลือกให้ขึ้น "สินค้าแนะนำ" เอง (id ของสินค้าในฐานข้อมูล · ตามลำดับที่เลือก)
   * - ว่าง = ใช้พฤติกรรมเดิม: N ตัวแรกของแต่ละหมวดอัตโนมัติ
   * - ตัวที่ถูกเลือกแต่ไม่ได้อยู่ในหมวดที่แสดง (หรือถูกลบ) จะถูกข้ามอย่างปลอดภัย
   */
  readonly featuredProductIds: readonly string[];
  /** แสดงจำนวนสินค้าบนการ์ดหมวด */
  readonly showCount: boolean;
};

export const DEFAULT_PRODUCT_SHOWCASE: ProductShowcaseOptions = {
  cardBackground: "auto",
  imageBackground: "auto",
  columns: 3,
  showFeatured: true,
  featuredPerCategory: 1,
  categoryIds: [],
  featuredProductIds: [],
  showCount: true,
};

export const MAX_FEATURED_PER_CATEGORY = 3;
/** เพดานรหัสสินค้าที่เลือกเองในเอกสาร (กัน JSONB บวมจากค่าที่ไม่เชื่อถือได้) */
export const MAX_FEATURED_PRODUCT_IDS = 60;

export function isProductShowcaseCardBackground(value: unknown): value is ProductShowcaseCardBackground {
  return value === "auto" || isThemePaletteSlot(value);
}

const PRODUCT_SHOWCASE_CARD_BACKGROUND_CLASSES: Readonly<Record<ProductShowcaseCardBackground, string>> = {
  auto: "block-theme-card",
  "palette-1": "site-theme-palette-1",
  "palette-2": "site-theme-palette-2",
  "palette-3": "site-theme-palette-3",
  "palette-4": "site-theme-palette-4",
  "palette-5": "site-theme-palette-5",
  "palette-6": "site-theme-palette-6",
};

export function productShowcaseCardBackgroundClass(background: ProductShowcaseCardBackground): string {
  return PRODUCT_SHOWCASE_CARD_BACKGROUND_CLASSES[background];
}

const PRODUCT_SHOWCASE_IMAGE_BACKGROUND_CLASSES: Readonly<Record<ProductShowcaseCardBackground, string>> = {
  auto: "block-theme-raised",
  "palette-1": "product-showcase-image-palette-1",
  "palette-2": "product-showcase-image-palette-2",
  "palette-3": "product-showcase-image-palette-3",
  "palette-4": "product-showcase-image-palette-4",
  "palette-5": "product-showcase-image-palette-5",
  "palette-6": "product-showcase-image-palette-6",
};

export function productShowcaseImageBackgroundClass(background: ProductShowcaseCardBackground): string {
  return PRODUCT_SHOWCASE_IMAGE_BACKGROUND_CLASSES[background];
}

/** บีบค่าตัวเลือกให้อยู่ในช่วงที่ใช้ได้ (ค่าที่ส่งมาจากเอกสาร/ฟอร์มไม่เชื่อถือได้) */
export function clampShowcaseOptions(options: Partial<ProductShowcaseOptions>): ProductShowcaseOptions {
  const columns = options.columns === 1 || options.columns === 2 || options.columns === 3 ? options.columns : DEFAULT_PRODUCT_SHOWCASE.columns;
  const per = options.featuredPerCategory;
  return {
    cardBackground: isProductShowcaseCardBackground(options.cardBackground)
      ? options.cardBackground
      : DEFAULT_PRODUCT_SHOWCASE.cardBackground,
    imageBackground: isProductShowcaseCardBackground(options.imageBackground)
      ? options.imageBackground
      : DEFAULT_PRODUCT_SHOWCASE.imageBackground,
    columns,
    showFeatured: options.showFeatured ?? DEFAULT_PRODUCT_SHOWCASE.showFeatured,
    featuredPerCategory:
      typeof per === "number" && Number.isFinite(per)
        ? Math.min(MAX_FEATURED_PER_CATEGORY, Math.max(1, Math.round(per)))
        : DEFAULT_PRODUCT_SHOWCASE.featuredPerCategory,
    categoryIds: [...new Set((options.categoryIds ?? []).map((id) => id.trim()).filter((id) => id !== ""))],
    featuredProductIds: [
      ...new Set((options.featuredProductIds ?? []).map((id) => id.trim()).filter((id) => id !== "")),
    ].slice(0, MAX_FEATURED_PRODUCT_IDS),
    showCount: options.showCount ?? DEFAULT_PRODUCT_SHOWCASE.showCount,
  };
}

export type ProductShowcaseCategoryView = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** `/media/<id>` หรือ null */
  readonly image: string | null;
  readonly productCount: number;
  readonly href: string;
};

export type ProductShowcaseFeaturedView = {
  readonly id: string;
  readonly categoryId: string;
  readonly title: string;
  readonly image: string | null;
  readonly href: string;
};

export type ProductShowcaseView = {
  readonly categories: readonly ProductShowcaseCategoryView[];
  readonly featured: readonly ProductShowcaseFeaturedView[];
  /** true = ไม่มีข้อมูลจริง ⇒ ตัวเรนเดอร์ต้องไม่แสดงบล็อกนี้ (ห้ามขึ้นกล่องเปล่า) */
  readonly isEmpty: boolean;
};

/**
 * ประกอบวิวของบล็อกจากข้อมูลจริง
 * - หมวด: เรียงตามลำดับที่ฐานข้อมูลคืนมา (sort_order) · กรองตาม `categoryIds` ถ้าเลือกไว้
 * - สินค้าแนะนำ: เอาเฉพาะหมวดที่แสดง · ตัดที่ `featuredPerCategory` ตัวต่อหมวด (รักษาลำดับ)
 */
/*
  ชื่อหมวด: **ค่าจากหลังบ้านมาก่อน** (migration 0037 · รอบที่ 254) แล้วถอยไปใช้พจนานุกรม
  คีย์พจนานุกรม = `CatalogItemId` เดียวกับ `CATALOG_ITEMS` (บทเรียนรอบ 108/210: id ≠ คีย์พจนานุกรมของพื้นที่อื่น)
  ⚠️ id ของหมวดในฐานข้อมูล = slug ("instant-noodles") แต่พจนานุกรมใช้ CatalogItemId ⇒ ต้องแปลงผ่าน `CATALOG_ITEMS`
*/
type CatalogName = { readonly name?: string };
const catalogTh = productsPageTh.items as Readonly<Record<string, CatalogName | undefined>>;
const catalogEn = productsPageEn.items as Readonly<Record<string, CatalogName | undefined>>;

const catalogIdOfSlug = new Map(CATALOG_ITEMS.map((item) => [item.slug, item.id]));

/** ชื่อจากพจนานุกรม (ค่า fallback เมื่อหลังบ้านยังไม่ตั้งชื่อ) */
function dictionaryCategoryName(id: string, language: Language): string {
  const key = catalogIdOfSlug.get(id) ?? id;
  const thai = catalogTh[key]?.name ?? id;
  if (language !== "en") return thai;
  const english = catalogEn[key]?.name ?? "";
  return english.trim() !== "" ? english : thai;
}

export function productShowcaseView(
  categories: readonly ProductCategoryCardRecord[],
  highlights: readonly ProductHighlightRecord[],
  rawOptions: Partial<ProductShowcaseOptions>,
  language: Language,
): ProductShowcaseView {
  const options = clampShowcaseOptions(rawOptions);
  const selected =
    options.categoryIds.length === 0 ? categories : categories.filter((row) => options.categoryIds.includes(row.id));

  const views: readonly ProductShowcaseCategoryView[] = selected.map((row) => ({
    /* id = รหัสภายใน (ผูกกับ `categoryIds` ที่เลือกในบล็อก) · href = ที่อยู่บนเว็บ (รอบที่ 280) */
    id: row.id,
    title: categoryNameOf(row.nameTh, row.nameEn, dictionaryCategoryName(row.id, language), language),
    description: language === "en" && row.descriptionEn.trim() !== "" ? row.descriptionEn : row.descriptionTh,
    image: row.imagePath,
    productCount: row.productCount,
    href: `/products/${row.slug}`,
  }));

  /*
    สินค้าแนะนำ — มี 2 โหมด
    1. **เลือกเอง** (`featuredProductIds` ไม่ว่าง): ใช้เฉพาะที่เลือก · เรียงตามลำดับที่เลือกภายในหมวด
    2. **อัตโนมัติ**: N ตัวแรกของแต่ละหมวดตามลำดับสินค้าในฐานข้อมูล (พฤติกรรมเดิม)
    ⚠️ ทั้งสองโหมดยังเคารพ `featuredPerCategory` — จำนวนที่ผู้ดูแลตั้งไว้ต้องมีผลจริง
  */
  const highlightById = new Map(highlights.map((row) => [row.id, row]));
  const explicit = options.featuredProductIds.length > 0;

  const featuredViews: ProductShowcaseFeaturedView[] = options.showFeatured
    ? selected.flatMap((category) => {
        const rows = explicit
          ? options.featuredProductIds
              .map((id) => highlightById.get(id))
              .filter((row): row is ProductHighlightRecord => row !== undefined && row.categoryId === category.id)
          : highlights.filter((row) => row.categoryId === category.id);
        return rows.slice(0, options.featuredPerCategory).map((row) => ({
          id: row.id,
          categoryId: row.categoryId,
          title: language === "en" && row.nameEn.trim() !== "" ? row.nameEn : row.nameTh,
          image: row.imagePath,
          href: `/products/${category.slug}`,
        }));
      })
    : [];

  return { categories: views, featured: featuredViews, isEmpty: views.length === 0 };
}

/* ── ส่วนเชื่อมกับ "เอกสารบล็อก" (รอบที่ 212 · ขั้น 2 ส่วน ข) ───────────────────────── */

/**
 * อ่านตัวเลือกจากก้อนข้อมูลดิบ (JSONB) แล้วบีบให้อยู่ในช่วงที่ใช้ได้
 * — เอกสารในฐานข้อมูล/ไฟล์ที่ผู้ใช้อัปโหลด **ไม่เชื่อถือได้** (ค่าผิดชนิด/นอกช่วงต้องไม่ทำให้พัง)
 */
export function showcaseOptionsFromUnknown(raw: Readonly<Record<string, unknown>>): ProductShowcaseOptions {
  const columns = raw["columns"];
  const per = raw["featuredPerCategory"];
  const ids = raw["categoryIds"];
  const featured = raw["featuredProductIds"];
  return clampShowcaseOptions({
    cardBackground: isProductShowcaseCardBackground(raw["cardBackground"]) ? raw["cardBackground"] : undefined,
    imageBackground: isProductShowcaseCardBackground(raw["imageBackground"]) ? raw["imageBackground"] : undefined,
    columns: columns === 1 || columns === 2 || columns === 3 ? columns : undefined,
    showFeatured: typeof raw["showFeatured"] === "boolean" ? raw["showFeatured"] : undefined,
    featuredPerCategory: typeof per === "number" ? per : undefined,
    categoryIds: Array.isArray(ids) ? ids.filter((value): value is string => typeof value === "string") : undefined,
    featuredProductIds: Array.isArray(featured)
      ? featured.filter((value): value is string => typeof value === "string")
      : undefined,
    showCount: typeof raw["showCount"] === "boolean" ? raw["showCount"] : undefined,
  });
}

/** ตัวเลือกเริ่มต้นของบล็อก (ใช้ตอนเพิ่มบล็อกใหม่/เทมเพลต) */
export const PRODUCT_SHOWCASE_BLOCK_DEFAULTS = {
  cardBackground: DEFAULT_PRODUCT_SHOWCASE.cardBackground,
  imageBackground: DEFAULT_PRODUCT_SHOWCASE.imageBackground,
  columns: DEFAULT_PRODUCT_SHOWCASE.columns,
  showFeatured: DEFAULT_PRODUCT_SHOWCASE.showFeatured,
  featuredPerCategory: DEFAULT_PRODUCT_SHOWCASE.featuredPerCategory,
  categoryIds: DEFAULT_PRODUCT_SHOWCASE.categoryIds,
  featuredProductIds: DEFAULT_PRODUCT_SHOWCASE.featuredProductIds,
  showCount: DEFAULT_PRODUCT_SHOWCASE.showCount,
} as const;

/* ── ตัวเลือกสำหรับแผงหลังบ้าน (บริสุทธิ์ · ใช้ได้ทั้งหน้าจอและเทสต์) ─────────── */

export type ProductShowcaseCategoryChoice = {
  readonly id: string;
  /** ชื่อที่แสดงในหลังบ้าน (ค่าจากฐานข้อมูลมาก่อน แล้วถอยพจนานุกรม) */
  readonly name: string;
};

export type ProductShowcaseProductChoice = {
  readonly id: string;
  readonly categoryId: string;
  readonly title: string;
  /** `/media/<id>` หรือ null */
  readonly image: string | null;
};

/**
 * แปลงข้อมูลจริงเป็นตัวเลือกของแผงหลังบ้าน — **เฉพาะหมวดที่เว็บแสดงจริง**
 * (สินค้าในหมวดที่ซ่อน/ถูกลบต้องไม่โผล่ให้เลือก เพราะเลือกแล้วก็ไม่ขึ้นเว็บ)
 */
export function productShowcaseChoicesOf(
  categories: readonly ProductCategoryCardRecord[],
  highlights: readonly ProductHighlightRecord[],
): {
  readonly categories: readonly ProductShowcaseCategoryChoice[];
  readonly products: readonly ProductShowcaseProductChoice[];
} {
  const categoryChoices = categories.map((row) => ({
    id: row.id,
    name: categoryNameOf(row.nameTh, row.nameEn, dictionaryCategoryName(row.id, "th"), "th"),
  }));
  const allowed = new Set(categoryChoices.map((row) => row.id));
  const products: ProductShowcaseProductChoice[] = [];
  for (const row of highlights) {
    if (!allowed.has(row.categoryId)) continue;
    const title = row.nameTh.trim() !== "" ? row.nameTh.trim() : row.nameEn.trim();
    products.push({ id: row.id, categoryId: row.categoryId, title, image: row.imagePath });
  }
  return { categories: categoryChoices, products };
}
