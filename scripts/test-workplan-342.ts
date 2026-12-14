import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parseExportProductPage } from "@/lib/products/export-parse";
import { isProductMarket, validateProductInput } from "@/lib/products/model";
import { productHasDetails } from "@/lib/products/display";
import { PAGE_HEADER_BACKGROUNDS, pageHeaderStyle, parsePageCopy } from "@/lib/page-copy/model";
import { parseProductsPageCopy, PRODUCTS_PAGE_COPY_KEY } from "@/lib/products/page-copy-model";
import { parseYouTubeViewCount } from "@/lib/recipes/youtube-views";
import { isHeroSlideLocale, selectHeroSlidesForLocale, type HeroPageSlide } from "@/lib/hero/model";
import {
  NEWS_VIEW_DEDUPE_MS,
  parseNewsViewMarks,
  shouldCountNewsView,
  withNewsViewMark,
} from "@/lib/news/view-counter";
import { NEWS_VIEW_GRANT_COLUMNS, NEWS_VIEW_WHERE_COLUMNS } from "./db-roles.ts";

/* ── 342: สินค้าส่งออก (ตัวแกะหน้าเว็บเดิม) ──────────────────────────────── */

const EXPORT_HTML = `
<section class="module-page">
  <table>
    <tbody>
      <tr><td><img src="https://cdn.example/a.gif" width="210" /></td><td><img src="https://cdn.example/b.gif" width="210" /></td></tr>
      <tr><td>Tom Yum Shrimp Flavour</td><td>Chicken Flavour</td></tr>
      <tr><td>A spicy hot and sour soup.</td><td>A good blending of chicken broth.</td></tr>
      <tr><td>1 carton = 62.3 x 35.3 x 39.2 cm.</td><td>1 carton = 60.5 x 35.0 x 38.5 cm.</td></tr>
    </tbody>
  </table>
</section>`;

test("export-parse: แกะชื่อ/คำอธิบาย/ขนาดบรรจุ/ภาพ จากตารางเว็บเดิม", () => {
  const page = parseExportProductPage(EXPORT_HTML);
  assert.equal(page.products.length, 2);
  assert.equal(page.products[0]?.nameEn, "Tom Yum Shrimp Flavour");
  assert.equal(page.products[0]?.nameTh, "Tom Yum Shrimp Flavour", "ไม่มีชื่อไทย = ใช้ชื่ออังกฤษ");
  assert.match(page.products[0]?.detailsEn ?? "", /spicy hot and sour/);
  assert.match(page.products[0]?.packaging ?? "", /^1 carton =/);
  assert.equal(page.products[1]?.imageUrl, "https://cdn.example/b.gif");
});

test("export-parse: หน้าเปล่า/ไม่มีตาราง = ไม่โยน error", () => {
  assert.deepEqual(parseExportProductPage("<html></html>").products, []);
});

/**
 * ★ 2026-11-12 — เจ้าของตรวจ EN แล้วพบว่า dried-vermicelli ไม่มีสินค้าส่งออก
 * ต้นเหตุ: ตัวนำเข้ารอบ 342 มีเพียง 4 หน้า (15154/15235/15324/15361)
 * ⇒ ล็อกว่าทะเบียนแหล่งนำเข้าต้องมีหน้า 43534 ของหมวด dried-vermicelli ด้วย
 */
test("export import: ครอบ dried-vermicelli (หน้า 43534) ไม่ให้ EN ขาดอีก", () => {
  const source = readFileSync("scripts/import-export-products.ts", "utf8");
  for (const categoryId of ["instant-noodles", "quick-zabb", "serda", "rod-ded", "dried-vermicelli"]) {
    assert.ok(source.includes(`categoryId: "${categoryId}"`), `ต้องมีหมวด ${categoryId}`);
  }
  assert.ok(source.includes('pageId: "43534"'), "ต้องนำเข้าหน้า 43534 (Dehydrated rice vermicelli)");
  assert.ok(source.includes("/en/pages/43534-Dehydrated%20rice%20vermicelli"), "ต้องใช้ที่อยู่หน้าส่งออกภาษาอังกฤษ");
});

test("product market: ค่าที่รู้จักผ่าน · ค่าแปลกปลอมถูกปฏิเสธ", () => {
  assert.equal(isProductMarket("domestic"), true);
  assert.equal(isProductMarket("export"), true);
  assert.equal(isProductMarket("wholesale"), false);
  assert.equal(isProductMarket(""), false);

  const base = {
    id: "px1515401",
    categoryId: "instant-noodles" as const,
    sourceId: "x1515401",
    sourceUrl: "/en/pages/15154-x",
    nameTh: "Test",
    nameEn: "Test",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    detailsEn: "",
    allergensTh: "",
    allergensEn: "",
    netWeightTh: "",
    netWeightEn: "",
    fdaNumber: "",
    packagingTh: "",
    packagingEn: "",
    sortOrder: 1,
  };
  assert.deepEqual(validateProductInput({ ...base, market: "export" }), []);
  const issues = validateProductInput({ ...base, market: "bad" as unknown as "export" });
  assert.ok(issues.some((issue) => issue.code === "unknown-market"));
});

/* ── 342: ยอดวิวข่าว (กันนับซ้ำ) ─────────────────────────────────────────── */

test("news view: นับครั้งแรก แล้วไม่นับซ้ำภายใน 24 ชม.", () => {
  const now = 1_700_000_000_000;
  const marks = parseNewsViewMarks("", now);
  assert.equal(shouldCountNewsView(marks, "148398", now), true);

  const after = withNewsViewMark(marks, "148398", now);
  const parsed = parseNewsViewMarks(after, now + 1000);
  assert.equal(shouldCountNewsView(parsed, "148398", now + 1000), false);
  assert.equal(shouldCountNewsView(parsed, "148399", now + 1000), true, "ข่าวอื่นยังนับได้");
  assert.equal(shouldCountNewsView(parsed, "148398", now + NEWS_VIEW_DEDUPE_MS), true, "ครบ 24 ชม. = นับใหม่");
});

test("news view: คุกกี้เสีย/ยอดเก่าเกินกำหนดถูกข้าม ไม่ทำให้ request ล้ม", () => {
  const now = 1_700_000_000_000;
  assert.deepEqual(parseNewsViewMarks("garbage,abc:1,148398:not-a-number", now), []);
  const old = `148398:${String(now - NEWS_VIEW_DEDUPE_MS - 1)}`;
  assert.deepEqual(parseNewsViewMarks(old, now), []);
});

/* ── 342: ยอดวิว YouTube ─────────────────────────────────────────────────── */

test("youtube views: อ่าน viewCount จาก HTML และคืน null เมื่อไม่มี/ค่าเสีย", () => {
  assert.equal(parseYouTubeViewCount('{"viewCount":"4045"}'), 4045);
  assert.equal(parseYouTubeViewCount("no data"), null);
  assert.equal(parseYouTubeViewCount('{"viewCount":"-1"}'), null);
});

/* ── 342: สไลด์ hero ตามภาษา ─────────────────────────────────────────────── */

const slide = (id: string, locale: HeroPageSlide["locale"]): HeroPageSlide => ({
  id,
  sortOrder: 1,
  locale,
  mediaPath: "/slide/x.jpg",
  altTh: id,
  altEn: id,
  focusX: 50,
  focusY: 50,
  zoom: 1,
  isActive: true,
});

test("hero locale: เหลือ 2 ภาษา · สไลด์แยกไทย/อังกฤษชัดเจน ไม่มี all", () => {
  const mixed = [slide("th", "th"), slide("en", "en")];
  assert.deepEqual(selectHeroSlidesForLocale(mixed, "th").map((s) => s.id), ["th"]);
  assert.deepEqual(selectHeroSlidesForLocale(mixed, "en").map((s) => s.id), ["en"]);

  /* ข้อมูลเก่าที่ไม่มี locale = ถือเป็นไทย (ไม่หายจากหน้าไทย) */
  const legacy = [{ ...slide("legacy", "th"), locale: undefined }];
  assert.deepEqual(selectHeroSlidesForLocale(legacy, "th").map((s) => s.id), ["legacy"]);
  assert.deepEqual(selectHeroSlidesForLocale(legacy, "en"), []);
  assert.deepEqual(selectHeroSlidesForLocale([], "th"), []);

  assert.equal(isHeroSlideLocale("all"), false);
  assert.equal(isHeroSlideLocale("th"), true);
  assert.equal(isHeroSlideLocale("en"), true);
});

/* ── 342: สิทธิ์นับวิว (least privilege) ─────────────────────────────────── */

test("news view: role ฟอร์มได้สิทธิ์แคบสุด + ตัวนับใช้ประตู formQuery", () => {
  assert.deepEqual([...NEWS_VIEW_GRANT_COLUMNS], ["view_count"]);
  assert.ok(NEWS_VIEW_WHERE_COLUMNS.includes("source_id"));
  assert.ok(NEWS_VIEW_WHERE_COLUMNS.includes("status"));
  assert.ok(NEWS_VIEW_WHERE_COLUMNS.includes("deleted_at"));

  const source = readFileSync("lib/news/metrics.ts", "utf8");
  assert.ok(source.includes("formQuery"), "ตัวนับวิวต้องใช้ formQuery (role สิทธิ์แคบ)");
  assert.ok(!source.includes("getPool"), "ห้ามใช้ pool เขียนของหลังบ้านในเส้นทางสาธารณะ");
});

/* ── 342: การ์ดที่ไม่มีข้อมูล = ไม่ต้องมี dropdown ─────────────────────────── */

const emptyProduct = {
  nameTh: "สินค้าทดสอบ",
  nameEn: "Test product",
  groupTh: "",
  groupEn: "",
  taglineTh: "",
  taglineEn: "",
  detailsTh: "",
  detailsEn: "",
  allergensTh: "",
  allergensEn: "",
  netWeightTh: "",
  netWeightEn: "",
  packagingTh: "",
  packagingEn: "",
  fdaNumber: "",
  ingredients: [],
};

test("product details: การ์ดที่มีแค่ชื่อ/ภาพ = ไม่มีอะไรให้กาง", () => {
  assert.equal(productHasDetails(emptyProduct, "th"), false);
  assert.equal(productHasDetails(emptyProduct, "en"), false);
});

test("product details: มีข้อมูลอย่างน้อย 1 ช่อง = กางได้", () => {
  assert.equal(productHasDetails({ ...emptyProduct, taglineTh: "คำโปรย" }, "th"), true);
  assert.equal(productHasDetails({ ...emptyProduct, packagingEn: "1 carton" }, "en"), true);
  assert.equal(productHasDetails({ ...emptyProduct, ingredients: [{ nameTh: "แป้ง" }] }, "th"), true);
});

test("recipe lightbox: เรนเดอร์ผ่าน portal ออกจากกรอบ dropdown", () => {
  const source = readFileSync("features/recipes/ui/recipe-image-lightbox.tsx", "utf8");
  assert.ok(source.includes("createPortal"), "ต้องใช้ createPortal");
  assert.ok(source.includes("document.body"), "ต้อง portal ไปที่ document.body");
});

test("products page copy: อ่าน/ตัดช่องว่าง/จำกัดความยาว และคีย์แยกจาก site settings", () => {
  assert.equal(PRODUCTS_PAGE_COPY_KEY, "products-page-copy");

  const parsed = parseProductsPageCopy({
    eyebrow: { th: "  หมวดผลิตภัณฑ์ของเรา  ", en: "  Our products  " },
    title: { th: "เลือกหมวดที่สนใจ", en: "Choose a category" },
    intro: { th: "รายละเอียดผลิตภัณฑ์", en: "Product details" },
  });
  assert.deepEqual(parsed, {
    eyebrow: { th: "หมวดผลิตภัณฑ์ของเรา", en: "Our products" },
    title: { th: "เลือกหมวดที่สนใจ", en: "Choose a category" },
    intro: { th: "รายละเอียดผลิตภัณฑ์", en: "Product details" },
    background: "subtle",
    textColor: "auto",
    textSize: "md",
  });

  assert.equal(parseProductsPageCopy(null), null);
  assert.equal(parseProductsPageCopy([]), null);
  assert.deepEqual(parseProductsPageCopy({ eyebrow: { th: "x".repeat(200) } })?.eyebrow.th.length, 80);
});

test("★ page header background: เลือกได้ครบ + พื้นเข้มสลับตัวอักษร + ข้อมูลเก่าไม่พัง", () => {
  assert.equal(parsePageCopy({ background: "ink" })?.background, "ink");
  assert.equal(parsePageCopy({ background: "ม่วงนีออน" })?.background, "subtle", "ค่าไม่รู้จัก ⇒ ค่าเดิม");
  assert.equal(parsePageCopy({})?.background, "subtle", "ข้อมูลเก่าไม่มีคีย์นี้ ⇒ ค่าเดิม");

  const ink = pageHeaderStyle("ink");
  assert.match(ink.sectionClass, /site-color-ink/);
  assert.equal(ink.titleClass, "text-on-brand");
  assert.match(ink.eyebrowClass, /text-brand-yellow/);
  assert.equal(pageHeaderStyle("cream").sectionClass, "border-b border-line site-theme-palette-4 theme-text-auto theme-text-size-md");
  assert.equal(pageHeaderStyle("subtle").sectionClass, "border-b border-line site-theme-palette-5 theme-text-auto theme-text-size-md");

  const values = PAGE_HEADER_BACKGROUNDS.map((entry) => entry.value);
  assert.deepEqual(values, ["subtle", "cream", "white", "ink", "brand", "theme", "none"]);
  assert.equal(new Set(values).size, values.length, "ค่าพื้นหัวหน้าห้ามซ้ำ");

  /* สายไฟ: ทั้ง 4 หน้าต้องอ่านพื้นจาก page copy ไม่ใช่คลาสตายตัว */
  for (const file of [
    "app/[lang]/products/page.tsx",
    "app/[lang]/recipes/page.tsx",
    "app/[lang]/careers/page.tsx",
    "features/news/ui/news-list-page.tsx",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.ok(source.includes("pageHeaderStyle(pageCopy.background,"), `${file}: ต้องใช้ style จาก page copy`);
    assert.ok(source.includes("pageCopy.textColor") && source.includes("pageCopy.textSize"), `${file}: ต้องใช้ typography จาก page copy`);
    assert.ok(source.includes("header.sectionClass"), `${file}: ต้องใช้คลาสพื้นจริง`);
  }

  /* ฟอร์มหลังบ้านต้องมีช่องเลือกพื้น + ส่งค่ามาด้วย */
  for (const file of ["features/admin/ui/page-copy-form.tsx", "features/admin/ui/products-page-copy-form.tsx"]) {
    const source = readFileSync(file, "utf8");
    assert.ok(source.includes('name="background"'), `${file}: ต้องมีช่องชื่อ background`);
  }
});

test("recipes/news/careers page copy: แยกคีย์ต่อหน้า + ฟอร์มหลังบ้านผูกครบ", () => {
  const recipes = readFileSync("lib/recipes/page-copy.ts", "utf8");
  const news = readFileSync("lib/news/page-copy.ts", "utf8");
  const careers = readFileSync("lib/careers/page-copy.ts", "utf8");
  assert.ok(recipes.includes('RECIPES_PAGE_COPY_KEY = "recipes-page-copy"'));
  assert.ok(news.includes('NEWS_PAGE_COPY_KEY = "news-page-copy"'));
  assert.ok(careers.includes('CAREERS_PAGE_COPY_KEY = "careers-page-copy"'));

  const adminRecipes = readFileSync("app/admin/recipes/page.tsx", "utf8");
  const adminNews = readFileSync("app/admin/news/page.tsx", "utf8");
  const adminCareers = readFileSync("app/admin/careers/page.tsx", "utf8");
  assert.ok(adminRecipes.includes("<PageCopyForm"));
  assert.ok(adminRecipes.includes("saveRecipesPageCopyAction"));
  assert.ok(adminNews.includes("<PageCopyForm"));
  assert.ok(adminNews.includes("saveNewsPageCopyAction"));
  assert.ok(adminCareers.includes("<PageCopyForm"));
  assert.ok(adminCareers.includes("saveCareersPageCopyAction"));
});

test("news cards: ใต้ภาพมีวันที่เผยแพร่ + จำนวนเข้าชม", () => {
  const source = readFileSync("features/news/ui/news-list.tsx", "utf8");
  assert.ok(source.includes("formatNewsDate(record.publishedLocal"));
  assert.ok(source.includes("formatViewCount(record.viewCount"));
  assert.ok(source.includes("published: page.dbPublished"));
  assert.ok(source.includes("views: page.dbViewCount"));
  assert.ok(source.includes("strings.published"));
  assert.ok(source.includes("strings.views"));
});
