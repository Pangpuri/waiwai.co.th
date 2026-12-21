import type { BlockDocument } from "@/lib/blocks/types";
import { isThemePaletteSlot, type ThemePaletteSlot } from "@/lib/chrome/theme";

/**
 * สีพื้นหลัง 3 ส่วนของหน้า "รายละเอียดหมวดสินค้า" (`/products/<slug>`)
 *
 * ที่เก็บ: `product_category.hero_background` / `intro_background` / `products_background`
 * - ค่า `""` = ใช้ดีไซน์เดิมของส่วนนั้น (hero = เทาตามธีม · intro = พื้นหน้าเว็บ · products = `block-theme-product-section`)
 * - `palette-1..6` = ใช้ชุดสีของธีมเว็บที่เลือกใน `builder/chrome?part=theme`
 *   (ธีมจริงเป็นตัวกำหนดสีของแต่ละ slot ⇒ เปลี่ยนธีมแล้วสีเปลี่ยนตามทั้งเว็บ)
 *
 * ⚠️ ห้ามเก็บ hex/คลาสสีดิบ — ใช้คลาส `site-theme-palette-N` ที่มี dark override อยู่แล้ว
 *    และแปะ marker `category-section-palette` เพื่อให้การ์ด/พื้นผิวด้านในกลับไปใช้สีตัวอักษรปกติ
 */

export type CategorySectionKey = "hero" | "intro" | "products";
export type CategorySectionBackground = "" | ThemePaletteSlot;

export type CategorySectionBackgrounds = {
  readonly hero: CategorySectionBackground;
  readonly intro: CategorySectionBackground;
  readonly products: CategorySectionBackground;
};

export const EMPTY_CATEGORY_SECTION_BACKGROUNDS: CategorySectionBackgrounds = {
  hero: "",
  intro: "",
  products: "",
};

/** รับเฉพาะช่องพาเลตต์ที่รู้จัก — ค่าอื่น/ว่าง = ค่าเริ่มต้น (ไม่ทำให้หน้าพัง) */
export function normalizeCategorySectionBackground(value: unknown): CategorySectionBackground {
  return isThemePaletteSlot(value) ? value : "";
}

/** แปลงค่าจากคอลัมน์/ฟอร์ม (ชื่อ camelCase) เป็นชุดสี 3 ส่วน */
export function categorySectionBackgroundsOf(source: {
  readonly heroBackground?: unknown;
  readonly introBackground?: unknown;
  readonly productsBackground?: unknown;
}): CategorySectionBackgrounds {
  return {
    hero: normalizeCategorySectionBackground(source.heroBackground),
    intro: normalizeCategorySectionBackground(source.introBackground),
    products: normalizeCategorySectionBackground(source.productsBackground),
  };
}

const SECTION_PALETTE_CLASS: Readonly<Record<ThemePaletteSlot, string>> = {
  "palette-1": "site-theme-palette-1 category-section-palette",
  "palette-2": "site-theme-palette-2 category-section-palette",
  "palette-3": "site-theme-palette-3 category-section-palette",
  "palette-4": "site-theme-palette-4 category-section-palette",
  "palette-5": "site-theme-palette-5 category-section-palette",
  "palette-6": "site-theme-palette-6 category-section-palette",
};

/** คลาสพื้นสีที่เลือก (ว่าง = ไม่มีคลาส — ผู้เรียกเลือกคลาสเริ่มต้นเอง) */
export function categorySectionPaletteClass(background: CategorySectionBackground): string {
  return background === "" ? "" : SECTION_PALETTE_CLASS[background];
}

/** ส่วนหัว/บล็อกแรก: ค่าเริ่มต้นคือเทาตามธีม (พฤติกรรมเดิม) */
export function categoryHeroSectionClass(background: CategorySectionBackground): string {
  const selected = categorySectionPaletteClass(background);
  return selected === "" ? "site-theme-palette-5" : selected;
}

/** ส่วนโลโก้+คำแนะนำ: ค่าเริ่มต้นคือพื้นหน้าเว็บ (ไม่มีคลาส) */
export function categoryIntroSectionClass(background: CategorySectionBackground): string {
  return categorySectionPaletteClass(background);
}

/** ส่วนรายการสินค้า: ค่าเริ่มต้นคือ `block-theme-product-section` (ตามธีมเดิม) */
export function categoryProductsSectionClass(background: CategorySectionBackground): string {
  const selected = categorySectionPaletteClass(background);
  return selected === "" ? "block-theme-product-section" : selected;
}

/**
 * ใช้สีกับ "เอกสารบล็อก" ของหน้า live (ถ้ามี)
 * - บล็อกแรก = สีส่วนหัว
 * - บล็อกที่ 2 = สีส่วนกลาง (ถ้ามีบล็อกที่ 2)
 * - ค่าเริ่มต้น (`""`) = ไม่แตะสีที่ตั้งไว้ในตัวสร้างหน้าเว็บ
 * ไม่แก้ object เดิม (คืนเอกสารใหม่เมื่อมีการเปลี่ยนจริงเท่านั้น)
 */
export function applyCategorySectionBackgrounds(
  document: BlockDocument,
  backgrounds: CategorySectionBackgrounds,
): BlockDocument {
  const { hero, intro } = backgrounds;
  if ((hero === "" || document.blocks[0] === undefined) && (intro === "" || document.blocks[1] === undefined)) {
    return document;
  }

  return {
    ...document,
    blocks: document.blocks.map((block, index) => {
      const background = index === 0 ? hero : index === 1 ? intro : "";
      if (background === "") return block;
      return {
        ...block,
        style: {
          ...block.style,
          background,
          /* ให้สีตัวอักษรตามพื้นสีที่เลือก (ไม่ค้างค่าที่เคยเลือกไว้กับพื้นเดิม) */
          textColor: undefined,
        },
      };
    }),
  };
}
