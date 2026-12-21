import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { buildProductDetailDocument } from "@/lib/products/detail-document";
import {
  EMPTY_CATEGORY_SECTION_BACKGROUNDS,
  applyCategorySectionBackgrounds,
  categoryHeroSectionClass,
  categoryIntroSectionClass,
  categoryProductsSectionClass,
  categorySectionBackgroundsOf,
  categorySectionPaletteClass,
  normalizeCategorySectionBackground,
} from "@/lib/products/category-theme";
import { parseCategoryPreset, serializeCategoryPreset, categoryPresetPayload } from "@/lib/products/categories";
import type { Block, BlockDocument } from "@/lib/blocks/types";

const ROOT = path.resolve(import.meta.dirname, "..");

function read(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

test("category colors: รับเฉพาะช่องพาเลตต์ของธีม และค่าอื่นถอยเป็นค่าเริ่มต้น", () => {
  for (const slot of ["palette-1", "palette-2", "palette-3", "palette-4", "palette-5", "palette-6"] as const) {
    assert.equal(normalizeCategorySectionBackground(slot), slot);
  }
  assert.equal(normalizeCategorySectionBackground(""), "");
  assert.equal(normalizeCategorySectionBackground("red"), "", "ชื่อสีดิบไม่รับ");
  assert.equal(normalizeCategorySectionBackground("#ff0000"), "", "hex ไม่รับ");
  assert.equal(normalizeCategorySectionBackground(null), "");
  assert.equal(normalizeCategorySectionBackground(3), "");

  assert.deepEqual(
    categorySectionBackgroundsOf({ heroBackground: "palette-1", introBackground: "bad", productsBackground: "palette-6" }),
    { hero: "palette-1", intro: "", products: "palette-6" },
  );
});

test("category colors: คลาสพื้นหลัง — ค่าเริ่มต้นคงดีไซน์เดิม · ค่าที่เลือกใช้ชุดสีธีม + marker กันโหมดมืดพัง", () => {
  assert.equal(categoryHeroSectionClass(""), "site-theme-palette-5", "ค่าเริ่มต้นของส่วนหัว = เทาตามธีม");
  assert.equal(categoryIntroSectionClass(""), "", "ค่าเริ่มต้นของส่วนกลาง = พื้นหน้าเว็บ");
  assert.equal(categoryProductsSectionClass(""), "block-theme-product-section", "ค่าเริ่มต้นของรายการสินค้า = ตามธีมเดิม");

  for (const slot of ["palette-1", "palette-2", "palette-3", "palette-4", "palette-5", "palette-6"] as const) {
    const expected = `site-theme-palette-${slot.slice(-1)} category-section-palette`;
    assert.equal(categorySectionPaletteClass(slot), expected);
    assert.equal(categoryHeroSectionClass(slot), expected);
    assert.equal(categoryIntroSectionClass(slot), expected);
    assert.equal(categoryProductsSectionClass(slot), expected);
  }
});

test("category colors: ใช้กับเอกสาร live — บล็อกแรก/บล็อกที่ 2 เปลี่ยนสี · ไม่แก้ object เดิม · ค่าว่างไม่แตะ", () => {
  const template = buildProductDetailDocument("instant-noodles");
  assert.ok(template !== null);
  const first = template.blocks[0];
  assert.ok(first !== undefined);
  const second: Block = { ...first, id: "second-block" };
  const document: BlockDocument = { ...template, blocks: [first, second] };

  const untouched = applyCategorySectionBackgrounds(document, EMPTY_CATEGORY_SECTION_BACKGROUNDS);
  assert.equal(untouched, document, "ไม่เลือกสี = คืนเอกสารเดิมโดยไม่สร้าง object ใหม่");

  const changed = applyCategorySectionBackgrounds(document, { hero: "palette-3", intro: "palette-4", products: "palette-1" });
  assert.equal(changed.blocks[0]?.style.background, "palette-3");
  assert.equal(changed.blocks[1]?.style.background, "palette-4");
  assert.equal(document.blocks[0]?.style.background, first.style.background, "ห้ามแก้เอกสารต้นฉบับ");
});

test("category colors: พรีเซ็ตหมวดเก็บ/อ่านสีกลับได้ และค่าที่ไม่รู้จักถูกลดเป็นค่าเริ่มต้น", () => {
  const payload = categoryPresetPayload([
    {
      id: "instant-noodles",
      nameTh: "บะหมี่",
      nameEn: "Instant Noodles",
      descriptionTh: "",
      descriptionEn: "",
      imageMediaId: null,
      logoMediaId: null,
      sortOrder: 10,
      isHidden: false,
      heroBackground: "palette-2",
      introBackground: "",
      productsBackground: "palette-6",
    },
  ]);
  const parsed = parseCategoryPreset(serializeCategoryPreset(payload));
  assert.ok(parsed !== null);
  assert.equal(parsed.payload.categories[0]?.heroBackground, "palette-2");
  assert.equal(parsed.payload.categories[0]?.productsBackground, "palette-6");

  const bad = parseCategoryPreset(
    JSON.stringify({
      version: 1,
      categories: [
        {
          id: "instant-noodles",
          nameTh: "ก",
          nameEn: "",
          descriptionTh: "",
          descriptionEn: "",
          heroBackground: "red",
          introBackground: "#fff",
          productsBackground: "palette-4",
        },
      ],
    }),
  );
  assert.ok(bad !== null);
  assert.equal(bad.payload.categories[0]?.heroBackground, "");
  assert.equal(bad.payload.categories[0]?.introBackground, "");
  assert.equal(bad.payload.categories[0]?.productsBackground, "palette-4");
});

test("category colors: หน้าจอ admin ตั้งสีได้ 3 ส่วน และใช้พาเลตต์เดียวกับธีมที่เลือก", () => {
  const page = read("app/admin/product-categories/page.tsx");
  assert.ok(page.includes("loadThemeConfigForEditing()"), "ต้องอ่านธีมปัจจุบันมาแสดงตัวเลือกสี");
  assert.ok(page.includes("siteTheme={themeConfig.siteTheme}"));
  assert.ok(page.includes("heroBackground: row.heroBackground"));
  assert.ok(page.includes("introBackground: row.introBackground"));
  assert.ok(page.includes("productsBackground: row.productsBackground"));

  const form = read("features/admin/ui/category-editor-form.tsx");
  for (const name of ["heroBackground", "introBackground", "productsBackground"]) {
    assert.ok(form.includes(`name="${name}"`), `ฟอร์มหมวดต้องมีช่อง ${name}`);
  }
  assert.ok(form.includes("themePaletteOptions(props.siteTheme)"), "ชุดสีต้องมาจากธีมที่เลือก");
  assert.ok(form.includes("<ColorSwatchSelect"), "ใช้ตัวเลือกสีแบบชุดพาเลตต์");

  const actions = read("app/admin/product-categories/actions.ts");
  for (const field of ["heroBackground", "introBackground", "productsBackground"]) {
    assert.ok(actions.includes(`normalizeCategorySectionBackground(field(formData, "${field}"))`), `action ต้องบันทึก ${field}`);
  }
});

test("category colors: นำไปใช้กับหน้าหมวดและส่วนรายการสินค้าจริง (fallback + live)", () => {
  const page = read("app/[lang]/products/[slug]/page.tsx");
  assert.ok(page.includes("categorySectionBackgroundsOf("));
  assert.ok(page.includes("categoryHeroSectionClass(categoryColors.hero)"));
  assert.ok(page.includes("categoryIntroSectionClass(categoryColors.intro)"));
  assert.ok(page.includes("categoryProductsSectionClass(categoryColors.products)"));
  assert.ok(page.includes("applyCategorySectionBackgrounds(liveDocument, categoryColors)"));
  assert.ok(page.includes("<section className={introSectionClass}>"), "ส่วนกลางต้องครอบพื้นสีเต็มความกว้าง");
  assert.ok(page.includes("backgroundClass={categoryProductsSectionClass(categoryColors.products)}"));

  const market = read("features/products/ui/product-market-tabs.tsx");
  assert.ok(market.includes("backgroundClass = \"block-theme-product-section\""));
  assert.ok(market.includes("${backgroundClass} border-line border-t"));
  assert.ok(market.includes("backgroundClass={backgroundClass}"));

  const list = read("features/products/ui/product-list.tsx");
  assert.ok(list.includes("backgroundClass = \"block-theme-product-section\""));
  assert.ok(list.includes("${backgroundClass} border-line border-t"));
});

test("category colors: CSS กันโหมดมืดพัง — การ์ดในพื้นสีใช้สีตัวอักษรฐาน ไม่ใช้สีขาวจากพื้นทั้งส่วน", () => {
  const css = read("app/globals.css");
  assert.ok(css.includes(".category-section-palette :where("), "ต้องมี marker reset สำหรับพื้นผิวด้านใน");
  assert.ok(css.includes("--fg: var(--theme-default-fg)"), "คืนสีตัวอักษรเป็นค่าฐานของธีม (ใน .dark เป็นสีอ่อน)");
  assert.ok(css.includes("--fg-muted: var(--theme-default-fg-muted)"));
  /* คลาสที่ใช้ (site-theme-palette-1..6) ต้องมี dark override เดิมครบทุกช่อง */
  for (let index = 1; index <= 6; index += 1) {
    assert.ok(css.includes(`.site-theme-palette-${String(index)}`), `ไม่มีคลาส site-theme-palette-${String(index)}`);
    assert.ok(css.includes(`--dark-palette-${String(index)}-bg`), `ไม่มีโทเคน dark ของ palette-${String(index)}`);
  }
});

test("category colors: DB migration 0061 + schema.sql + repository รองรับครบ (รวมคืนค่าเริ่มต้น/พรีเซ็ต)", () => {
  const migration = read("db/migrations/0061-product-category-section-colors.sql");
  for (const table of ["product_category", "product_category_default"]) {
    assert.ok(migration.includes(`alter table ${table}`), `migration ต้องแก้ตาราง ${table}`);
  }
  for (const column of ["hero_background", "intro_background", "products_background"]) {
    assert.ok(migration.includes(column), `migration ต้องมีคอลัมน์ ${column}`);
  }

  const schema = read("db/schema.sql");
  assert.ok(schema.includes("migration 0061"), "schema.sql ต้องบอกเลข migration");
  for (const column of ["hero_background", "intro_background", "products_background"]) {
    assert.ok(schema.includes(column), `schema.sql ต้องมีคอลัมน์ ${column}`);
  }

  const repo = read("lib/products/categories-repository.ts");
  assert.ok(repo.includes('c.hero_background     as "heroBackground"'));
  assert.ok(repo.includes("hero_background     = case when $15::boolean"));
  assert.ok(repo.includes("intro_background    = case when $17::boolean"));
  assert.ok(repo.includes("products_background = case when $19::boolean"));
  assert.ok(repo.includes("d.hero_background, d.intro_background, d.products_background"), "คืนค่าเริ่มต้นต้องคัดลอกสีมาด้วย");

  const publicRepo = read("lib/products/repository.ts");
  assert.ok(publicRepo.includes("c.hero_background, c.intro_background, c.products_background"));
  assert.ok(publicRepo.includes("heroBackground: normalizeCategorySectionBackground(row.hero_background)"));
});
