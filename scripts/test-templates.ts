import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { buildExecutivesTemplate } from "@/lib/blocks/executives-template";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { buildHomeTemplate } from "@/lib/blocks/home-template";
import { decideTemplateApply } from "@/lib/blocks/template-apply";
import { HOME_SECTIONS_OWNED_HERE, ownerOfSection } from "@/lib/content/home-section-owners";
import { HOME_SECTIONS } from "@/lib/content/model";
import { isProductDetailPageId } from "@/lib/blocks/product-detail";
import { BLOCK_COVERAGE_PART_IDS, BLOCK_TEMPLATE_PAGE_IDS, TEMPLATED_PAGE_IDS, blockCoverageGaps, buildBlockTemplate, coveragePartTarget, hasBlockTemplate, isBlockBuilderPage, isImportedContentPage } from "@/lib/blocks/templates";
import { countRawBlocks } from "@/lib/blocks/migrate";
import { documentErrorsOf, validateDocument } from "@/lib/blocks/validate";
import { MAX_BLOCKS_TOTAL } from "@/lib/blocks/types";
import { PAGE_PATHS, PREVIEWABLE_PAGE_IDS, isPreviewablePage } from "@/lib/pages/paths";
import { stripComments } from "./source-scan.ts";

/**
 * เทสต์ S2 — ตัวสร้างหน้าเว็บรองรับหลายหน้า (รอบที่ 82)
 *
 * จุดที่ต้องคุม
 * 1. เทมเพลตทุกตัว **ผ่าน parser + validator ของระบบเอง** (ไม่ใช่แค่ "หน้าตาดูดี")
 *    ⇒ ไม่งั้นปุ่ม "เริ่มจากเทมเพลต" จะสร้างฉบับร่างที่บันทึกไม่ได้/เผยแพร่ไม่ได้
 * 2. ทะเบียนเป็น **แหล่งความจริงเดียว**: ปุ่มในหลังบ้าน · รายการพรีวิว · ตัวเลือกลิงก์พรีวิว
 * 3. หน้าที่แปลงแล้ว **ต้องเรนเดอร์เอกสารที่เผยแพร่ได้จริง** และยังมีเลย์เอาต์เดิมเป็นทางถอย
 * 4. หน้าที่ไม่มีเทมเพลตต้องไม่ถูกเปิดพรีวิว/ไม่ถูกเขียนทับด้วยเทมเพลต
 * 5. คำเตือน "ส่วนที่ยังไม่ครอบคลุม" ต้อง **พาไปถึงที่แก้ได้จริง** (หนี้ D-252-2)
 */

const ROOT = path.resolve(import.meta.dirname, "..");

function sourceOf(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

/* ── 1) ทะเบียนเทมเพลต ─────────────────────────────────────────────────────── */

test("admin: ต้องไม่มีแถบแท็บหน้าที่สร้างจากตาราง `page` (แท็บตาย — กดแล้ว 404 · มติเจ้าของรอบ 268)", () => {
  /*
    เคสจริง: แถบแท็บในจอตัวสร้างสร้างจาก **ทุกแถวของตาราง `page`** ⇒ หน้าที่ไม่มีจอตัวสร้างแล้ว
    (เช่น `careers` ที่ถอดในรอบ 266) ยังโชว์เป็นแท็บ และกดแล้วได้ 404
    ⇒ ถอดทั้งคอมโพเนนต์ · เมนูด้านข้าง (จัดระเบียบรอบ 260) เป็นแหล่งนำทางเดียว
  */
  const tabFile = path.join(ROOT, "features/admin/ui/page-tabs.tsx");
  assert.equal(existsSync(tabFile), false, "ไฟล์ page-tabs.tsx ต้องถูกลบแล้ว");

  const builder = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(!builder.includes("PageTabs"), "จอตัวสร้างต้องไม่เรนเดอร์แถบแท็บอีก");
  assert.ok(builder.includes("listPages("), "ยังต้องตรวจ id ที่รู้จักกับตาราง `page` (404 หน้าที่ไม่รู้จัก)");

  /* เมนูด้านข้างต้องมีทางไปจอที่ใช้จริงครบ + ไม่มีทางไปหน้าที่ถูกถอด */
  const layout = sourceOf("app/admin/layout.tsx");
  for (const href of ["/admin/builder/home", "/admin/builder/contact", "/admin/careers", "/admin/product-categories"]) {
    assert.ok(layout.includes(`href: "${href}"`), `เมนูต้องมี ${href}`);
  }
  assert.ok(!layout.includes("/admin/builder/careers"), "เมนูต้องไม่มีหน้าที่ถูกถอด (careers)");
});

test("templates: หน้าที่ถูกถอดออกจากทะเบียน (careers) ต้องไม่มีจอตัวสร้าง — กันทาง 'กดเผยแพร่ทับ' กลับมา", () => {
  assert.equal(isBlockBuilderPage("careers"), false, "careers ต้องไม่อยู่ในทะเบียนจอตัวสร้างแล้ว");
  assert.equal(hasBlockTemplate("careers"), false, "careers ต้องไม่มีเทมเพลตตั้งต้น");
  assert.equal(buildBlockTemplate("careers"), null);
  assert.equal(isImportedContentPage("careers"), false, "careers ไม่ได้มาจากตัวนำเข้า ⇒ ต้องไม่เหลือทางเข้า");

  /* จอตัวสร้างต้องกันตัวเองไว้ (404) — ไม่งั้นมีทาง 'สลับหน้าไปใช้บล็อก' ที่ไม่มีใครอ่านเอกสาร */
  const builder = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(
    builder.includes('if (!isBlockBuilderPage(page) && !isImportedContentPage(page)) notFound();'),
    "จอตัวสร้างต้องปฏิเสธหน้าที่ไม่มีเทมเพลต/ไม่ได้มาจากตัวนำเข้า",
  );
});

test("templates: ทะเบียนครบ 5 หน้าเมนู + 6 หน้ารายละเอียดหมวด + 3 หน้าส่วนท้ายเว็บ และทุกตัวสร้างเอกสารที่ใช้ได้จริง", () => {
  assert.deepEqual(
    [...BLOCK_TEMPLATE_PAGE_IDS],
    [
      "home",
      "about",
      "contact",
      "certifications",
      "executives",
      /* หน้ารายละเอียดหมวดสินค้า (S3 ส่วนที่ 2 · รอบที่ 102) — เรียงตามลำดับหมวดใน CATALOG_ITEMS */
      "product-instant-noodles",
      "product-dried-vermicelli",
      "product-serda",
      "product-quick-zabb",
      "product-noodie",
      "product-rod-ded",
      /* หน้า "ส่วนท้ายเว็บ" (รอบ 428) — รางวัล · FAQ · ประชาสัมพันธ์ */
      "awards",
      "faq",
      "pr",
    ],
  );

  /*
    รอบที่ 260: ทะเบียนนี้ = "หน้าที่มีตัวสร้าง + พรีวิว" (15 หน้า) — **ไม่เท่ากับ "หน้าที่มีเทมเพลตตั้งต้น"**
    หน้า `about` มีตัวสร้าง/พรีวิว แต่ **ไม่มีเทมเพลตตั้งต้น** (เนื้อหามาจากตัวนำเข้า · หนี้ D-255-1)
    ⇒ ต้องแยกให้ชัด: `TEMPLATED_PAGE_IDS` = เฉพาะที่มีเทมเพลตจริง
  */
  assert.ok((BLOCK_TEMPLATE_PAGE_IDS as readonly string[]).includes("about"), "about ยังต้องมีตัวสร้าง/พรีวิว");
  assert.ok(!TEMPLATED_PAGE_IDS.includes("about"), "about ห้ามอยู่ในรายการที่มีเทมเพลตตั้งต้น");
  assert.equal(TEMPLATED_PAGE_IDS.length, BLOCK_TEMPLATE_PAGE_IDS.length - 1, "ตอนนี้มีหน้าเดียวที่ไม่มีเทมเพลตตั้งต้น");

  for (const page of TEMPLATED_PAGE_IDS) {
    const template = buildBlockTemplate(page);
    assert.ok(template !== null, `${page}: ต้องสร้างเทมเพลตได้`);
    assert.equal(template.page, page, `${page}: ช่อง page ของเอกสารต้องตรงกับหน้าที่ขอ`);

    const parsed = parseBlockDocument(page, template);
    assert.ok(parsed.ok, `${page}: เทมเพลตต้องผ่าน parser (${parsed.ok ? "" : parsed.problems.join(", ")})`);
    if (!parsed.ok) continue;

    const errors = documentErrorsOf(validateDocument(parsed.document));
    assert.deepEqual(errors, [], `${page}: เทมเพลตต้องไม่มี error จาก validator`);

    assert.ok(parsed.document.blocks.length > 0, `${page}: เทมเพลตต้องมีบล็อกอย่างน้อย 1`);
    assert.ok(countRawBlocks(parsed.document) <= MAX_BLOCKS_TOTAL, `${page}: ต้องไม่เกินเพดานบล็อกรวม`);
  }
});

test("templates: หน้าที่อยู่นอกทะเบียนต้องไม่ถูกเขียนทับด้วยเทมเพลตของคนอื่น", () => {
  for (const page of ["sustainability", "where-to-buy", "cookie-policy", "terms", "privacy", ""]) {
    assert.equal(hasBlockTemplate(page), false, `"${page}": ไม่มีเทมเพลต`);
    assert.equal(buildBlockTemplate(page), null, `"${page}": ต้องไม่คืนเทมเพลต`);
    assert.deepEqual([...blockCoverageGaps(page)], [], `"${page}": ไม่มีข้อมูลครอบคลุม`);
  }

  /* ทุก id ในทะเบียนต้องเป็นเส้นทางที่มีจริงในเว็บ (ไม่งั้นปุ่มจะพาไป 404) */
  for (const page of BLOCK_TEMPLATE_PAGE_IDS) {
    assert.ok(PAGE_PATHS[page] !== undefined, `${page}: ต้องมี path ในเว็บ`);
  }
});

test("templates: ทุกหน้าต้องประกาศ 'ส่วนที่ไม่ครอบคลุม' ด้วยรหัสที่รู้จัก", () => {
  for (const page of BLOCK_TEMPLATE_PAGE_IDS) {
    const gaps = blockCoverageGaps(page);
    assert.ok(Array.isArray(gaps), `${page}: ต้องคืนรายการ`);
    for (const part of gaps) {
      assert.ok(BLOCK_COVERAGE_PART_IDS.includes(part), `${page}: รหัส "${part}" ต้องอยู่ในรายการกลาง`);
    }
    assert.equal(new Set(gaps).size, gaps.length, `${page}: ห้ามระบุซ้ำ`);
  }

  /*
    หน้าที่เนื้อหาส่วนหนึ่ง "ไม่ใช่บล็อก" ต้องถูกประกาศว่าขาด เพื่อให้หน้าจอเตือนก่อนเปิดสวิตช์
    (เปิดแล้วส่วนนั้นหายจากหน้าเว็บจริง) — ถ้าวันหนึ่งทำเป็นบล็อกได้ ค่อยถอดออกจากรายการนี้
  */
  assert.deepEqual([...blockCoverageGaps("contact")], [], "รอบที่ 87: ฟอร์ม + แผนที่เป็นบล็อกแล้ว ⇒ หน้าติดต่อครอบคลุมครบ");
  assert.deepEqual([...blockCoverageGaps("certifications")], [], "รอบที่ 87: gallery มี lightbox ในตัว ⇒ ครอบคลุมครบ");
  /*
    executives: **ไม่มีช่องว่างแล้ว** — เจ้าของยืนยัน (2026-10-03) ว่าภาพผัง `public/executives/management-team.jpg`
    คือแหล่งข้อมูลที่ถูกต้อง (ชื่อ/ตำแหน่ง/ข้อความอยู่ในตัวภาพ) ⇒ ไม่ต้องมีบล็อก `rosterText`
    ⚠️ และ **ห้ามถอดชื่อจากภาพมาใส่เป็นข้อความเอง** (บทเรียนรอบที่ 22: ตัวอักษรในภาพอ่านเพี้ยนได้)
  */
  assert.deepEqual([...blockCoverageGaps("executives")], [], "executives ต้องไม่เหลือช่องว่าง");
  /*
    ⚠️ รอบที่ 259 (มติเจ้าของ 2026-10-10): เปลี่ยนจาก `imageText` → บล็อก `image` ("ภาพใหญ่")
    เพราะบล็อกภาพอื่นบังคับ 4:3 + `object-cover` ⇒ **ครอปขอบ ~3% ต่อข้าง** ซึ่งตัดข้อความในผังขาด
  */
  assert.ok(
    buildExecutivesTemplate().blocks.some((block) => block.type === "image"),
    "เทมเพลต executives ต้องมีภาพผังจริง (ภาพคือแหล่งข้อมูล) และต้องเป็นบล็อกที่ไม่ครอป",
  );
  assert.ok(
    buildExecutivesTemplate().blocks.every((block) => block.type !== "rosterText"),
    "ห้ามใส่รายชื่อผู้บริหารที่ยังไม่ยืนยันเป็นข้อความ",
  );
  /* รอบที่ 269: `products` · `recipes` · `news` ไม่มีเทมเพลตแล้ว ⇒ ไม่ต้องประกาศช่องว่างของมัน */
  for (const gone of ["products", "recipes", "news"]) {
    assert.ok(!(BLOCK_TEMPLATE_PAGE_IDS as readonly string[]).includes(gone), `${gone}: ต้องไม่อยู่ในทะเบียนแล้ว`);
  }
  assert.deepEqual(
    [...blockCoverageGaps("home")],
    [],
    /* รอบที่ 229: "ที่ซื้อสินค้า" มีบล็อกของตัวเองแล้ว ⇒ ไม่เหลือช่องว่าง */
    "รอบ 210: หน้าแรกต้องเตือนว่ายังมีฟอร์ม + ส่วนข้อมูลจริงที่เทมเพลตยังไม่ครอบคลุม",
  );

  /* ทุกรหัสต้องมีคำแปลสองภาษา (belongs to admin area) และหน้าจอต้องมี case ครบ */
  for (const part of BLOCK_COVERAGE_PART_IDS) {
    for (const locale of ["th", "en"]) {
      /* คีย์เหล่านี้อยู่ในพื้นที่ย่อย adminTemplate (พื้นที่ admin ชนเพดาน 32KB ⇒ ห้ามขยาย) */
      const area = sourceOf(`lib/i18n/messages/areas/${locale}/adminTemplate.ts`);
      const key = `coverage${part.charAt(0).toUpperCase()}${part.slice(1)}:`;
      assert.ok(area.includes(key), `${locale}: ขาดคำแปลของ "${part}"`);
    }
  }

  const page = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(page.includes("coveragePartLabel"), "หน้าจอต้องแปลงรหัสส่วนเป็นข้อความ");

  /* พื้นที่ admin ต้องไม่กลับไปบวมเกินเพดานของด่าน check:i18n */
  const adminTh = sourceOf("lib/i18n/messages/areas/th/admin.ts");
  assert.ok(!adminTh.includes("coverageGallery:"), "คีย์ของเทมเพลตต้องอยู่พื้นที่ย่อย ไม่ใช่ admin หลัก");
  assert.ok(page.includes("blockCoverageGaps(page)"), "หน้าจอต้องอ่านส่วนที่ขาดจากทะเบียนกลาง");
  assert.ok(!page.includes("switch (part) {\n    default"), "ห้ามใช้ default (ต้อง exhaustive)");
});

test("templates: หน้าที่ปิดช่อง coverage ต้องมีบล็อกชนิดนั้นจริง (คำเตือนต้องไม่โกหก)", () => {
  const typesOf = (page: string): readonly string[] => {
    const template = buildBlockTemplate(page);
    assert.ok(template !== null, `${page}: ต้องมีเทมเพลต`);
    if (template === null) return [];
    return template.blocks.map((block) => block.type);
  };

  assert.ok(typesOf("contact").includes("form"), "contact: ต้องมีบล็อกฟอร์มติดต่อจริง");
  /* รอบที่ 269: สามหน้านี้ใช้จอข้อมูลของตัวเอง ⇒ ต้องไม่มีเทมเพลต/จอตัวสร้างซ้อน */
  for (const gone of ["products", "recipes", "news"]) {
    assert.equal(hasBlockTemplate(gone), false, `${gone}: ต้องไม่มีเทมเพลตแล้ว (จุดเผยแพร่เดียว = จอที่ไซด์บาร์พาไป)`);
    assert.equal(buildBlockTemplate(gone), null, `${gone}: สร้างเทมเพลตต้องไม่ได้`);
  }
  assert.ok(typesOf("contact").includes("map"), "contact: ต้องมีบล็อกแผนที่ (ภาพ)");
  assert.ok(typesOf("certifications").includes("gallery"), "certifications: ต้องมีบล็อกแกลเลอรี (มี lightbox)");

  /* ชนิดฟอร์มต้องตรงกับหน้าของเทมเพลต (กันต่อฟอร์มผิดหน้า) */
  const formKindOf = (page: string): string => {
    const template = buildBlockTemplate(page);
    assert.ok(template !== null, `${page}: ต้องมีเทมเพลต`);
    const block = template?.blocks.find((entry) => entry.type === "form");
    assert.ok(block !== undefined && block.type === "form", `${page}: ต้องมีบล็อกฟอร์ม`);
    return block.kind;
  };
  assert.equal(formKindOf("contact"), "contact");

  /* หน้าที่ปิดช่องแล้ว = ต้องไม่มีรายการขาดเหลือ */
  for (const page of ["contact", "certifications"]) {
    assert.deepEqual([...blockCoverageGaps(page)], [], `${page}: ปิดช่องครบแล้ว`);
  }

});

test("templates: คำเตือนเรื่องส่วนที่ขาดต้องแสดงทั้งตอนว่างและข้างสวิตช์ (คอมโพเนนต์กลางตัวเดียว)", () => {
  const builder = sourceOf("features/admin/ui/block-builder.tsx");
  assert.ok(builder.includes("readonly coverage?: TemplateCoverage"), "prop คำเตือนต้องไม่บังคับ (กัน build พัง)");
  assert.ok(builder.includes("<TemplateCoverageNote {...coverage} />"), "ต้องใช้คอมโพเนนต์กลาง ไม่เขียนกล่องซ้ำ");

  /* เคสจริงรอบที่ 83: เดิมแสดงเฉพาะใน BlockBuilder (หน้าที่มีฉบับร่างแล้ว) ⇒ หน้าที่ว่างไม่เห็นคำเตือน */
  const page = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(page.includes("const coverage = {"), "หน้าจอต้องคำนวณคำเตือนครั้งเดียว");
  assert.ok(page.includes("<TemplateCoverageNote {...coverage} />"), "สถานะว่างต้องแสดงคำเตือนด้วย");
  assert.ok(page.includes("coverage={coverage}"), "ส่งค่าที่คำนวณแล้วเข้า BlockBuilder (ไม่คำนวณซ้ำ)");
  assert.equal(page.split("<TemplateCoverageNote").length - 1, 1, "หน้าจอต้องมีกล่องคำเตือนเดียวในโค้ด");

  /* คำเตือนต้องอยู่ "ก่อน" ฟอร์มเผยแพร่ในโค้ด (ผู้ใช้เห็นก่อนกดขึ้นเว็บ)
     — เดิมเทียบกับฟอร์มสวิตช์ "ใช้กับหน้าเว็บจริง" · รอบที่ 240 ถอดสวิตช์นั้นออก เหลือปุ่มเผยแพร่ปุ่มเดียว */
  const coverageAt = builder.indexOf("coverage === undefined ? null :");
  const publishAt = builder.indexOf("action={publishActionState}");
  assert.ok(coverageAt > 0 && publishAt > coverageAt, "คำเตือนต้องวางก่อนฟอร์มเผยแพร่");
});

test("templates: บล็อกในเทมเพลตมี id ไม่ซ้ำ และทุก id ตรงรูปแบบของโปรเจกต์", () => {
  /* รอบที่ 260: ไล่เฉพาะหน้าที่มีเทมเพลตตั้งต้นจริง */
  for (const page of TEMPLATED_PAGE_IDS) {
    const template = buildBlockTemplate(page);
    assert.ok(template !== null);
    if (template === null) continue;

    const ids = template.blocks.map((block) => block.id);
    assert.equal(new Set(ids).size, ids.length, `${page}: id ของบล็อกต้องไม่ซ้ำ`);
    for (const id of ids) assert.match(id, /^block-\d+$/, `${page}: id "${id}" ต้องเป็นรูปแบบ block-<เลข>`);
  }
});

/* ── 2) แหล่งความจริงเดียว ──────────────────────────────────────────────────── */

test("templates: รายการหน้าที่พรีวิวได้มาจากทะเบียนเทมเพลต (ไม่ใช่การพิมพ์ซ้ำ)", () => {
  assert.deepEqual([...PREVIEWABLE_PAGE_IDS], [...BLOCK_TEMPLATE_PAGE_IDS]);
  assert.equal(isPreviewablePage("about"), true);
  assert.equal(isPreviewablePage("products"), false, "ไม่เหลือเทมเพลต ⇒ ไม่เปิดพรีวิว (จุดเผยแพร่คือ /admin/products)");
  assert.equal(isPreviewablePage("certifications"), true, "หน้าที่มีเทมเพลต = พรีวิวได้");
  assert.equal(isPreviewablePage("privacy"), false, "หน้าที่ไม่มีเทมเพลต (อยู่ในโค้ดล้วน) ต้องไม่เปิดพรีวิว");

  const paths = sourceOf("lib/pages/paths.ts");
  assert.ok(paths.includes("BLOCK_TEMPLATE_PAGE_IDS"), "paths ต้องอ่านจากทะเบียน ไม่ใช่พิมพ์รายการเอง");
  assert.ok(!paths.includes('["home"]'), "ห้ามเหลือรายการที่พิมพ์เองแบบเดิม");
});

test("templates: ปุ่มในหลังบ้านใช้ทะเบียน (ไม่ใช่ home อย่างเดียว)", () => {
  const actions = sourceOf("app/admin/builder/actions.ts");
  /* รอบที่ 253: ส่ง options (พาธภาพจากคลัง + ลิงก์แผนที่) เข้าเทมเพลตด้วย — ยังต้องมาจากทะเบียนกลาง */
  assert.ok(actions.includes("buildBlockTemplate(page,"), "action ต้องสร้างเทมเพลตตามหน้าจากทะเบียน (พร้อม options)");
  /* รอบที่ 260: about ไม่มีเทมเพลตตั้งต้นแล้ว ⇒ ตัวช่วยภาพจากคลังเหลือใช้กับหน้า "คณะผู้บริหาร" */
  assert.ok(actions.includes("aboutTemplateImageResolver()"), "หน้าคณะผู้บริหารต้องใช้พาธภาพจากคลังภาพ");
  assert.ok(actions.includes('page === "executives"'), "ส่งตัวช่วยภาพให้เทมเพลตของหน้า executives");
  assert.ok(actions.includes("hasBlockTemplate(page)"), "ต้องกันหน้าที่ไม่มีเทมเพลต");
  assert.ok(!actions.includes("buildHomeTemplate"), "ห้ามผูกกับเทมเพลตหน้าแรกอย่างเดียวอีก");
  assert.ok(actions.includes("parseBlockDocument(page, template)"), "เทมเพลตต้องผ่าน parse ก่อนบันทึก");

  const page = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(page.includes("hasBlockTemplate(page)"), "หน้าจอต้องแสดงปุ่มเฉพาะหน้าที่มีเทมเพลต");
  assert.ok(page.includes("templateMissingBody"), "หน้าที่ไม่มีเทมเพลตต้องบอกผู้ใช้ตรง ๆ");
});

test("templates: ตัวเลือกลิงก์พรีวิว = รายการกลาง + หน้าที่พรีวิวได้จากตาราง page (รอบที่ 281)", () => {
  const page = sourceOf("app/admin/preview-links/page.tsx");
  assert.ok(page.includes("...PREVIEWABLE_PAGE_IDS"), "ตัวเลือกหน้าต้องมาจากรายการกลาง (ทะเบียนเทมเพลต)");
  assert.ok(
    page.includes("filter((entry) => isPreviewablePage(entry.id))"),
    "ต้องเพิ่มหน้าที่พรีวิวได้จากตาราง `page` (หมวดที่สร้างใหม่) — ไม่คีย์รายชื่อซ้ำ",
  );
  assert.ok(page.includes("listPages("), "ชื่อหน้าต้องมาจากตาราง page (W1)");
  assert.ok(!page.includes("previewLinkPageHome"), "ห้ามเหลือตัวเลือกหน้าแรกแบบตายตัว");

  const manager = sourceOf("features/admin/ui/preview-link-manager.tsx");
  assert.ok(manager.includes("pages.map"), "ฟอร์มต้องเรนเดอร์ตัวเลือกจากรายการที่ส่งมา");
});

/* ── 3) หน้าสาธารณะที่แปลงแล้ว ─────────────────────────────────────────────── */

test("templates: ทุกหน้าที่มีเทมเพลตต้องเรนเดอร์เอกสารที่เผยแพร่ได้ และมีทางถอยเป็นเลย์เอาต์เดิม", () => {
  /*
    หน้าเมนู 5 หน้า (รอบ 269) → ไฟล์ route ของตัวเอง
    หน้ารายละเอียดหมวด 6 หน้า → ใช้ไฟล์ร่วมกัน (`app/[lang]/products/[slug]/page.tsx`)
      โดย id ของหน้าแตกต่างกัน (`product-<slug>`) ⇒ ตรวจแบบ "ไฟล์เดียวกัน + มี id ในโค้ด"
  */
  const menuRouteFiles: Readonly<Record<string, string>> = {
    home: "app/[lang]/page.tsx",
    about: "app/[lang]/about/page.tsx",
    contact: "app/[lang]/contact/page.tsx",
    certifications: "app/[lang]/about/certifications/page.tsx",
    executives: "app/[lang]/about/executives/page.tsx",
  };
  /* หน้า "ส่วนท้ายเว็บ" (รอบ 428) — ใช้ตัวเรนเดอร์กลาง `FooterBlockPage` */
  const footerRouteFiles: Readonly<Record<string, string>> = {
    awards: "app/[lang]/about/awards/page.tsx",
    faq: "app/[lang]/faq/page.tsx",
    pr: "app/[lang]/pr/page.tsx",
  };
  const footerSharedSource = sourceOf("features/footer-pages/ui/footer-block-page.tsx");
  const productDetailRoute = "app/[lang]/products/[slug]/page.tsx";
  const productDetailSource = sourceOf(productDetailRoute);

  for (const page of BLOCK_TEMPLATE_PAGE_IDS) {
    assert.ok(PAGE_PATHS[page] !== undefined, `${page}: ต้องมี path ในเว็บ`);

    const detailPage = isProductDetailPageId(page);
    const footerPage = footerRouteFiles[page] !== undefined;
    const source = detailPage
      ? productDetailSource
      : footerPage
        ? sourceOf(footerRouteFiles[page] ?? "")
        : sourceOf(menuRouteFiles[page] ?? "");

    if (footerPage) {
      assert.ok(source.includes("<FooterBlockPage"), `${page}: ต้องใช้ตัวเรนเดอร์กลาง FooterBlockPage`);
      assert.ok(footerSharedSource.includes("loadLiveBlockDocument(pageId)"), `${page}: ต้องโหลดเอกสารที่เผยแพร่`);
      assert.ok(footerSharedSource.includes("<BlockDocumentView"), `${page}: ต้องใช้ตัวเรนเดอร์บล็อก`);
      assert.ok(footerSharedSource.includes("return ("), `${page}: ต้องมีเลย์เอาต์เทมเพลตเป็นทางถอย`);
    } else {
      assert.ok(
        detailPage
          ? source.includes("loadLiveBlockDocument(productDetailPageId(")
          : source.includes(`loadLiveBlockDocument("${page}")`),
        `${page}: ต้องโหลดเอกสารที่เผยแพร่`,
      );
      assert.ok(
        source.includes("<BlockDocumentView") || (page === "home" && source.includes("<HomeBlockPage")),
        `${page}: ต้องใช้ตัวเรนเดอร์ตัวเดียวกับหน้าแรก`,
      );
      assert.ok(source.includes("return ("), `${page}: ต้องมีเลย์เอาต์เดิมเป็นทางถอย`);
    }

    /*
      สถานะ "หน้านี้ขึ้นเว็บหรือยัง" ยังต้องอ่านจากฝั่งเซิร์ฟเวอร์ของหน้าจอสร้าง
      (รอบที่ 240: ไม่ได้อ่านเพื่อเปิด/ปิดสวิตช์แล้ว — ใช้เลือกข้อความผลลัพธ์หลังกดเผยแพร่ว่า
       "ขึ้นเว็บแล้ว" หรือ "บันทึกไว้ ยังไม่ขึ้นเว็บ" ⇒ ค่ามาจากนโยบายกลาง ไม่ใช่การเดาที่จอ)
    */
    const builder = sourceOf("app/admin/builder/[page]/page.tsx");
    assert.ok(builder.includes("publishGoesLive(page)"), "หน้าจอสร้างต้องอ่านนโยบายกลางว่าหน้านี้กดเผยแพร่แล้วขึ้นเว็บไหม");
  }

  /* ทะเบียนกับไฟล์ route ของหน้าเมนู/ส่วนท้ายเว็บต้องตรงกันเป๊ะ — ลืมเพิ่มหน้า = เทสต์แดงทันที */
  const menuPages = BLOCK_TEMPLATE_PAGE_IDS.filter((page) => !isProductDetailPageId(page) && footerRouteFiles[page] === undefined);
  assert.equal(Object.keys(menuRouteFiles).length, menuPages.length, "หน้าเมนูต้องมีไฟล์ route ครบทุกหน้า");
  for (const page of menuPages) {
    assert.ok(menuRouteFiles[page] !== undefined, `${page}: ต้องประกาศไฟล์ route ในเทสต์นี้ด้วย`);
  }
  const footerPages = BLOCK_TEMPLATE_PAGE_IDS.filter((page) => footerRouteFiles[page] !== undefined);
  assert.equal(footerPages.length, Object.keys(footerRouteFiles).length, "หน้าส่วนท้ายเว็บต้องมีไฟล์ route ครบทุกหน้า");

  /* หน้ารายละเอียดหมวด: ทุก id ต้องมี path จริงตรงกับ slug ของตัวเอง */
  const detailPages = BLOCK_TEMPLATE_PAGE_IDS.filter(isProductDetailPageId);
  assert.ok(detailPages.length > 0, "ต้องมีหน้ารายละเอียดหมวดในทะเบียน");
  for (const page of detailPages) {
    assert.equal(PAGE_PATHS[page], `/products/${page.slice("product-".length)}`, `${page}: พาธต้องตรงกับ slug`);
  }
});

test("templates: พรีวิวโหมด 'หน้าเว็บจริง' ต้องชี้หน้าที่กำลังแก้ (ไม่ใช่หน้าแรกเสมอ)", () => {
  const builder = sourceOf("features/admin/ui/block-builder.tsx");
  assert.ok(builder.includes("previewLiveSrc"), "ต้องรับที่อยู่พรีวิวสดจากหน้าจอ");
  assert.ok(!builder.includes('previewMode === "live" ? previewLiveSrc :'), "ห้ามใช้ค่าที่ไม่มีการกัน undefined");

  /*
    prop นี้ต้อง **ไม่บังคับ** — บทเรียนเดิมของโปรเจกต์: prop บังคับเคยทำให้ `next build` พัง
    เพราะมีหน้าจอลืมส่งค่า (ดูคอมเมนต์ของ `isLive` ในไฟล์เดียวกัน) ⇒ ต้องมีค่าถอยเสมอ
  */
  assert.ok(builder.includes("readonly previewLiveSrc?: string"), "previewLiveSrc ต้องเป็น prop ไม่บังคับ");
  assert.ok(builder.includes('previewLiveSrc ?? "/th"'), "ต้องมีค่าถอยเป็นหน้าแรกเมื่อไม่ส่งมา");

  /*
    client component ห้ามดึงพจนานุกรม/ทะเบียนเทมเพลตเข้ามาคำนวณค่าถอย
    (จะทำให้ทั้งพจนานุกรมสองภาษาถูกส่งไปเบราว์เซอร์)
  */
  assert.ok(!builder.includes("@/lib/blocks/templates"), "client ห้าม import ทะเบียนเทมเพลต");
  assert.ok(!builder.includes("@/lib/pages/paths"), "client ห้าม import paths (ลากพจนานุกรมไปด้วย)");

  const page = sourceOf("app/admin/builder/[page]/page.tsx");
  assert.ok(page.includes("previewLiveSrc={localePath("), "หน้าจอต้องส่งที่อยู่จริงของหน้านั้น");
  assert.ok(page.includes("pathForPage("), "ที่อยู่ต้องมาจากแหล่งกลาง (PAGE_PATHS)");
});

/**
 * ★ รอบที่ 217 — "หน้าแรกห้ามมีบล็อกแบนเนอร์" (เจ้าของทัก: hero ซ้ำซ้อนกับสไลด์/แคมเปญ)
 * hero จริงมีแหล่งเดียวที่ `/admin/hero` ⇒ โหมดบล็อกต้องเรนเดอร์ hero จริงก่อน แล้วต่อด้วยบล็อก
 */
test("★ templates: หน้าแรกไม่มีบล็อก hero — โหมดบล็อกเรนเดอร์ hero จริงจาก /admin/hero (กันแก้สองที่)", () => {
  const doc = buildHomeTemplate();
  assert.deepEqual(
    doc.blocks.map((block) => block.type),
    ["productShowcase", "recipeShowcase", "newsShowcase", "form", "marketplaceLinks"],
    "เทมเพลตหน้าแรก = 4 บล็อก (หมวดสินค้า · เมนูล่าสุด · ข่าวล่าสุด · ที่ซื้อสินค้า)",
  );
  assert.ok(!doc.blocks.some((block) => block.type === "hero"), "ห้ามมีบล็อก hero ในเทมเพลตหน้าแรก");
  assert.ok(!JSON.stringify(doc).includes("ข้อมูลทดสอบ"), "ห้ามมีข้อมูลทดสอบ");

  /* หน้าอื่นยังใช้บล็อก hero ได้ปกติ (ไม่กระทบ) — รอบที่ 260: about ไม่มีเทมเพลตตั้งต้นแล้ว จึงตัดออกจากรายการนี้ */
  for (const page of ["contact"]) {
    const other = buildBlockTemplate(page as never);
    assert.ok(JSON.stringify(other).includes('"hero"'), `${page} ยังต้องมีบล็อก hero`);
  }

  /* โหมด "ใช้กับหน้าเว็บจริง": hero จริงต้องถูกเรนเดอร์ (ไม่ปล่อยให้หาย) */
  const page = readFileSync("app/[lang]/page.tsx", "utf8");
  assert.ok(page.includes("<HomeBlockPage"), "โหมดบล็อกต้องใช้ HomeBlockPage");
  const blockPage = readFileSync("features/home/ui/home-block-page.tsx", "utf8");
  assert.ok(blockPage.includes("<Hero"), "โหมดบล็อกต้องเรนเดอร์ hero จริง");
  assert.ok(blockPage.includes("heroCard={view.heroCard}"), "hero ต้องใช้การ์ด PR จากที่เก็บจริง");
});

/** ★ รอบที่ 218 — แถบบอกโหมดพรีวิว (เจ้าของขอ "ก": กันเข้าใจผิดว่าพรีวิวไม่ตรงหน้าเว็บ) */
test("★ preview: ทุกโหมดพรีวิวมีป้ายบอกและมีคำแปลครบทั้งสองภาษา", () => {
  const route = readFileSync("app/[lang]/preview/[page]/page.tsx", "utf8");
  assert.ok(route.includes('data-preview-parts-bar=""'), "หน้าพรีวิวต้องมีแถบบอกโหมด");
  assert.ok(route.includes("messages.admin.previewPartsBarTitle"), "ต้องใช้คำแปลจากพจนานุกรม (ห้ามพิมพ์ไทยใน .tsx)");

  /* โหมดที่ระบบรู้จัก (ต้องตรงกับ PREVIEW_PARTS ของ lib/chrome/workspace-url.ts) */
  for (const part of ["content", "nav", "footer", "notice"]) {
    assert.ok(route.includes(`"${part}"`) || route.includes(`${part}:`), `แถบต้องรู้จักโหมด ${part}`);
    for (const lang of ["th", "en"]) {
      const dict = readFileSync(`lib/i18n/messages/areas/${lang}/adminTemplate.ts`, "utf8");
      const key = `previewParts${part[0]?.toUpperCase()}${part.slice(1)}`;
      assert.ok(dict.includes(key), `พจนานุกรม ${lang} ต้องมีคีย์ ${key}`);
    }
  }
  for (const lang of ["th", "en"]) {
    const dict = readFileSync(`lib/i18n/messages/areas/${lang}/adminTemplate.ts`, "utf8");
    assert.ok(dict.includes("previewPartsFull"), `${lang} ต้องมีป้ายโหมดทั้งหน้า`);
  }
});

/** ★ รอบที่ 224 (คิวข้อ 5) — จดหมายข่าวใช้ฟอร์มจริง + หน้าแรกไม่เหลือช่องว่าง */
test("★ templates: จดหมายข่าวใช้บล็อกฟอร์มจริง และหน้าแรกครอบคลุมครบ", () => {
  const doc = buildHomeTemplate();
  const form = doc.blocks.find((block) => block.type === "form");
  assert.equal(form?.type, "form");
  if (form?.type !== "form") return;
  assert.equal(form.kind, "newsletter", "ต้องใช้ฟอร์มจดหมายข่าวจริง (ไม่สร้างฟอร์มใหม่)");
  assert.ok(form.heading.th !== "" && form.heading.en !== "", "หัวข้อส่วนจดหมายข่าวต้องมาจากพจนานุกรม");
  assert.deepEqual([...blockCoverageGaps("home")], [], "รอบที่ 229: หน้าแรกมีบล็อกครบ (รวมที่ซื้อสินค้า)");
});

/** ★ รอบที่ 338 — เทมเพลตเป็น "จุดเริ่มต้น" เท่านั้น และการคืนค่าเริ่มต้นมีทางเดียว */
test("★ templates: ใช้เทมเพลตได้เฉพาะเมื่อยังไม่มีฉบับร่าง และมีปุ่มคืนค่าเริ่มต้นหน้าเดียว", () => {
  /* ตรรกะจริงของเซิร์ฟเวอร์ยัง fail-closed (กันการยิงฟอร์มตรง) */
  assert.deepEqual(decideTemplateApply({ hasDraft: false, confirmValue: "" }), { allowed: true }, "ยังไม่มีฉบับร่าง = ไม่ต้องยืนยัน");
  assert.deepEqual(decideTemplateApply({ hasDraft: true, confirmValue: "" }), { allowed: false, reason: "needs-confirm" });
  assert.deepEqual(decideTemplateApply({ hasDraft: true, confirmValue: "nope" }), { allowed: false, reason: "needs-confirm" });
  assert.deepEqual(decideTemplateApply({ hasDraft: true, confirmValue: "overwrite" }), { allowed: true }, "ติ๊กถูก = ผ่าน");
  assert.deepEqual(decideTemplateApply({ hasDraft: true, confirmValue: " overwrite " }), { allowed: true }, "ตัดช่องว่างให้");

  /* ด่านบนเซิร์ฟเวอร์ (ห้ามเชื่อ UI อย่างเดียว) */
  const action = readFileSync("app/admin/builder/actions.ts", "utf8");
  assert.ok(action.includes("decideTemplateApply({"), "action ต้องเรียกตรรกะกลาง");
  assert.ok(action.includes('formData.get("confirm")'), "action ต้องอ่านค่ายืนยันจากฟอร์ม");

  /* UI: เทมเพลต = จุดเริ่มต้นเท่านั้น — ไม่มีตัวเลือกทับฉบับร่าง */
  const page = readFileSync("app/admin/builder/[page]/page.tsx", "utf8");
  assert.ok(page.includes("hasBlockTemplate(page) && draftRow === null"), "แผงเทมเพลตต้องแสดงเฉพาะเมื่อยังไม่มีฉบับร่าง");
  assert.ok(page.includes("data-template-form="), "ต้องมีฟอร์มเทมเพลตในหน้าตัวสร้าง");
  assert.ok(!page.includes("startFromTemplateReplace"), "ห้ามมีหัวข้อ 'ทับฉบับร่าง' อีก");
  assert.ok(!page.includes("startFromTemplateOverwrite"), "ห้ามมี checkbox ทับฉบับร่างอีก");
  assert.ok(!page.includes("data-template-notice="), "ไม่มีข้อความแจ้งการทับฉบับร่างอีก");

  /* คืนค่าเริ่มต้น: มีปุ่มเดียวและถ้อยคำชัด */
  assert.ok(page.includes("data-layout-revert"), "ต้องมีแผงคืนค่าเริ่มต้น");
  assert.ok(page.includes("layoutRevertTitle"), "หัวข้อต้องมาจากพจนานุกรม");
  assert.ok(page.includes("layoutRevertButton"), "ปุ่มต้องมาจากพจนานุกรม");
  const thLive = readFileSync("lib/i18n/messages/areas/th/adminLive.ts", "utf8");
  const enLive = readFileSync("lib/i18n/messages/areas/en/adminLive.ts", "utf8");
  assert.ok(thLive.includes("คืนค่าเริ่มต้นหน้านี้"), "TH ต้องเรียก 'คืนค่าเริ่มต้นหน้านี้'");
  assert.ok(enLive.includes("Restore this page to its default"), "EN ต้องเรียก 'Restore this page to its default'");
  assert.ok(!thLive.includes("หน้านี้กำลังใช้บล็อกกับเว็บจริงอยู่"), "ห้ามกลับไปใช้หัวข้อเดิมที่ทำให้สับสน");
});

/**
 * ★ รอบที่ 338 — เทมเพลตต้องเป็น "จุดเริ่มต้น" ไม่ใช่การคืนค่าเริ่มต้น
 *
 * ปุ่มเดิมมีสองแบบ ("ใช้เทมเพลตตั้งต้น" กับ "ใช้เทมเพลตตั้งต้น (ทับฉบับร่าง)")
 * ทำให้สับสนว่าอันไหนคือการคืนค่าเริ่มต้น ⇒ เหลือเฉพาะตอนยังไม่มีฉบับร่าง
 * และการคืนค่าเริ่มต้นมีทางเดียวที่ "คืนค่าเริ่มต้นหน้านี้"
 */
test("★ templates: ปุ่มเทมเพลตต้องบอกว่าเป็น 'จุดเริ่มต้น' ไม่ใช่การคืนค่าเริ่มต้น", () => {
  const th = sourceOf("lib/i18n/messages/areas/th/adminTemplate.ts");
  const en = sourceOf("lib/i18n/messages/areas/en/adminTemplate.ts");

  for (const [locale, dict] of [["th", th], ["en", en]] as const) {
    assert.ok(dict.includes("startFromTemplateTitle"), `${locale}: ต้องมีหัวข้อของแผงเทมเพลต`);
    assert.ok(dict.includes("startFromTemplateSourceNote"), `${locale}: ต้องบอกทางไปประวัติการเผยแพร่`);
    assert.ok(!dict.includes("เนื้อหาปัจจุบัน"), `${locale}: ห้ามกลับไปเรียก "เนื้อหาปัจจุบัน"`);
    assert.ok(!dict.includes("current content"), `${locale}: ห้ามกลับไปเรียก "current content"`);
    assert.ok(!dict.includes("ใช้กับหน้าเว็บจริง"), `${locale}: สวิตช์นี้ถูกถอดตั้งแต่รอบ 240 — ห้ามอ้างถึง`);
    assert.ok(!dict.includes("use with the live site"), `${locale}: สวิตช์นี้ถูกถอดตั้งแต่รอบ 240 — ห้ามอ้างถึง`);
    assert.ok(!dict.includes("startFromTemplateReplace"), `${locale}: ห้ามมีปุ่มทับฉบับร่าง`);
    assert.ok(!dict.includes("startFromTemplateOverwrite"), `${locale}: ห้ามมี checkbox ทับฉบับร่าง`);
    assert.ok(!dict.includes("ทับฉบับร่าง"), `${locale}: ห้ามใช้ถ้อยคำที่ทำให้สับสนกับการคืนค่าเริ่มต้น`);
    assert.ok(!dict.includes("replaces the draft"), `${locale}: ห้ามใช้ถ้อยคำที่ทำให้สับสนกับการคืนค่าเริ่มต้น`);
  }

  assert.ok(th.includes("เทมเพลตที่เตรียมไว้ในระบบ"), "TH: คำโปรยต้องบอกว่าเป็นเทมเพลตที่เตรียมไว้");
  assert.ok(th.includes("อาจต่างจากหน้าเว็บที่เผยแพร่อยู่"), "TH: คำโปรยต้องบอกว่าอาจต่างจากหน้าเว็บ");
  assert.ok(en.includes("template prepared in the system"), "EN: คำโปรยต้องบอกว่าเป็นเทมเพลตที่เตรียมไว้");
  assert.ok(en.includes("may differ from the live page"), "EN: คำโปรยต้องบอกว่าอาจต่างจากหน้าเว็บ");

  /* รายชื่อหน้าที่มีเทมเพลตต้องไม่ล้าสมัย (careers/products/recipes/news ถูกถอดจากตัวสร้างแล้ว) */
  assert.ok(!th.includes("ร่วมงานกับไวไว"), "TH: รายการต้องไม่ล้าสมัย");
  assert.ok(!en.includes("Careers"), "EN: รายการต้องไม่ล้าสมัย");

  /* UI: หัวข้อ/หมายเหตุมาจากพจนานุกรม + แผงแสดงเฉพาะเมื่อยังไม่มีฉบับร่าง */
  const page = readFileSync("app/admin/builder/[page]/page.tsx", "utf8");
  assert.ok(page.includes("startFromTemplateTitle"), "หน้าจอต้องใช้หัวข้อใหม่");
  assert.ok(page.includes("startFromTemplateSourceNote"), "ข้อความหมายเหตุต้องมาจากพจนานุกรม");
  assert.ok(page.includes("data-template-source-note="), "หน้าจอต้องแสดงหมายเหตุให้เห็นจริง");
  assert.ok(page.includes("hasBlockTemplate(page) && draftRow === null"), "แผงต้องแสดงเฉพาะเมื่อยังไม่มีฉบับร่าง");
  assert.ok(!page.includes("startFromTemplateReplace"), "หน้าจอต้องไม่มีปุ่มทับฉบับร่าง");
  assert.ok(!page.includes("draftRow === null ? strings.emptyPage : strings.startFromTemplateReplace"), "ห้ามกลับไปใช้หัวข้อเดิม");
});

/** ★ รอบที่ 226 (เคลียร์หนี้ "แก้ได้สองที่") + รอบที่ 252 (ปิดหนี้ให้จบ) — หน้าจอเนื้อหาหน้าแรกต้องไม่หลอกตา */
test("★ content: ทุกส่วนของหน้าแรกถูกตัดสิน (เจ้าของที่นี่ · ย้ายที่ · เลิกใช้แล้ว) และหน้าจอแสดงตรงตามนั้น", () => {
  /*
    ★ รอบ 329 — ของจริงที่ตรวจจากซอร์ส:
    · `whereToBuy` = ย้ายไปบล็อก "ที่ซื้อสินค้า" ใน `/admin/builder/home` ⇒ EAV หน้าจอนี้ **เลิกใช้แล้ว**
    · `products`/`recipes`/`news`/`newsletter` = มาจากฐานข้อมูล + บล็อก ⇒ EAV **เลิกใช้แล้ว**
    · `seo` = มาจากตั้งค่าส่วนกลาง ⇒ EAV **เลิกใช้แล้ว**
    · `hero` = ย้ายไปหน้าจอสไลด์ (รอบ 251)
  */
  assert.deepEqual([...HOME_SECTIONS_OWNED_HERE], [], "หน้าจอเนื้อหาเดิมไม่เป็นเจ้าของค่าจริงแล้ว");
  assert.equal(ownerOfSection("whereToBuy")?.dead, true, "ที่ซื้อสินค้าย้ายไปบล็อกในตัวสร้างหน้าเว็บ");
  assert.equal(ownerOfSection("whereToBuy")?.screen, "/admin/builder/home", "ต้องชี้ไปที่บล็อกที่ซื้อสินค้า");
  assert.equal(ownerOfSection("hero")?.hideForm, true, "hero ย้ายไปหน้าจอสไลด์ (รอบ 251)");

  const dead = ["whereToBuy", "products", "recipes", "news", "newsletter", "seo"];
  for (const key of dead) {
    assert.equal(ownerOfSection(key)?.dead, true, `${key}: ต้องถูกทำเครื่องหมายว่าเลิกใช้แล้ว`);
    assert.ok((ownerOfSection(key)?.screen ?? "").startsWith("/"), `${key}: ต้องชี้หน้าจอจริง (แหล่งใหม่)`);
  }

  /* ทุกส่วนในสเปกต้องถูกตัดสินใจแล้ว (ไม่ปล่อยให้ไม่มีเจ้าของและไม่ได้ต่อสาย) */
  for (const section of HOME_SECTIONS) {
    const decided = ownerOfSection(section.key) !== null || HOME_SECTIONS_OWNED_HERE.includes(section.key);
    assert.ok(decided, `ส่วน ${section.key}: ยังไม่ตัดสินใจว่าใครเป็นเจ้าของค่าจริง`);
  }

  /* รอบ 330: ถอดหน้าจอฟิลด์เดิม — เหลือ redirect + ไม่มีเมนู/การ์ด */
  const page = stripComments(readFileSync("app/admin/content/home/page.tsx", "utf8"));
  assert.ok(page.includes('requireAdminUser("content")'), "redirect ต้องตรวจสิทธิ์ก่อน");
  assert.ok(page.includes('redirect("/admin/builder/home")'), "URL เดิมต้องพาไปตัวสร้าง");
  assert.equal(page.includes("HomeEditor"), false, "ต้องไม่มีฟอร์มฟิลด์เดิม");

  const layout = readFileSync("app/admin/layout.tsx", "utf8");
  assert.equal(layout.includes('href: "/admin/content/home"'), false, "ไม่มีเมนูเดิม");
  const overview = readFileSync("app/admin/page.tsx", "utf8");
  assert.equal(overview.includes('href="/admin/content/home"'), false, "ไม่มีลิงก์ในการ์ดภาพรวม");
});

/** ★ รอบที่ 230 (บั๊กจริงที่เจ้าของเจอ) — คลิกบล็อกในรายการแล้วต้องเลื่อนพรีวิวไปหา (คลิกซ้ำก็ต้องได้) */
test("★ builder: เลือกบล็อก ⇒ พรีวิวเลื่อนไปหาทุกครั้ง แม้คลิกบล็อกเดิมซ้ำ", () => {
  const frame = readFileSync("features/blocks/ui/preview-frame.tsx", "utf8");
  assert.ok(frame.includes("scrollIntoView"), "พรีวิวต้องเลื่อนไปหาบล็อกที่เลือก");
  assert.ok(frame.includes('data-block-id='), "ต้องหาบล็อกจากป้ายจริงของตัวเรนเดอร์");
  assert.ok(frame.includes("selectionNonce"), "ต้องมีตัวนับ ไม่งั้นคลิกซ้ำจะไม่ทำงาน");
  assert.ok(frame.includes("window.document.querySelector"), "ห้ามใช้ `document` (ชนชื่อ state เอกสารบล็อก)");

  const builder = readFileSync("features/admin/ui/block-builder.tsx", "utf8");
  assert.ok(builder.includes("selectTick"), "ฝั่งหลังบ้านต้องมีตัวนับการเลือก");
  assert.ok(builder.includes("const nextTick = selectTick + 1;"), "คลิกเลือกต้องเพิ่มตัวนับทุกครั้ง");
  assert.ok(builder.includes("previewWindow.postMessage("), "รอบที่ 232: ส่งข้อความเข้าพรีวิวทันที (ไม่รอ debounce)");
  assert.ok(builder.includes("[document, selectedId, selectTick]"), "ส่งข้อความเข้าพรีวิวเมื่อตัวนับเปลี่ยนด้วย");
});

/** ★ รอบที่ 231 — เลื่อนไปหาบล็อกด้วย "สัดส่วน" + ห้ามทำ deps ของ effect เปลี่ยนขนาด */
test("★ builder: เลื่อนไปหาบล็อกผ่านข้อความสัดส่วน และ effect มี deps คงที่", () => {
  const frame = readFileSync("features/blocks/ui/preview-frame.tsx", "utf8");
  assert.ok(frame.includes("PREVIEW_SCROLL_MESSAGE"), "พรีวิวต้องส่งข้อความขอให้เลื่อน");
  assert.ok(frame.includes("target.scrollIntoView("), "พรีวิวต้องเลื่อนไปหาบล็อกในเอกสารตัวเอง");
  assert.ok(
    !frame.includes("fraction: rect.top / total"),
    "รอบที่ 234: ห้ามส่งสัดส่วนกลับให้หลังบ้าน (พรีวิวไม่มีการเลื่อนภายใน ⇒ ค่าผิด ⇒ เด้งไปล่างสุด)",
  );
  const builder = readFileSync("features/admin/ui/block-builder.tsx", "utf8");
  assert.ok(builder.includes("function scrollToBlock(fraction: number)"), "ตรรกะเลื่อนต้องอยู่ใน effect");
  assert.ok(!builder.includes("scrollPreviewTo"), "ห้ามอ้าง useCallback ใน deps (React ฟ้อง 'deps เปลี่ยนขนาด')");
  assert.ok(builder.includes("scrollTargetFor("), "ต้องคำนวณตำแหน่งจากความสูงที่เรนเดอร์จริง (ทนต่อ scale)");
  assert.ok(builder.includes("scrollableAncestorOf("), "รอบที่ 232: ต้องหาคอนเทนเนอร์ที่เลื่อนได้จริงก่อน (ไม่ใช่ window อย่างเดียว)");
  assert.ok(builder.includes("function onMessage(event: MessageEvent) {"), "ห้ามทำข้อความจากพรีวิวเสียหาย (บทเรียนรอบ 232)");
});

/** ★ รอบที่ 233 — ห้ามเลือกบล็อกอัตโนมัติตอนเปิดหน้า (ทำให้พรีวิวเลื่อนผิดที่ตอนวัดตำแหน่งไม่ได้) */
test("★ builder: เปิดหน้าแล้วต้องไม่เลือกบล็อกอัตโนมัติ (เลื่อนเฉพาะตอนผู้ใช้คลิก)", () => {
  const builder = readFileSync("features/admin/ui/block-builder.tsx", "utf8");
  assert.ok(
    !builder.includes('useState<string>(initialDraft.blocks[0]?.id ?? "")'),
    "ห้ามเลือกบล็อกแรกอัตโนมัติ (เจ้าของเจอ: รีเฟรชแล้วเลื่อนไปล่างสุด)",
  );
  assert.ok(builder.includes('const [selectedId, setSelectedId] = useState<string>("");'), "ต้องเริ่มด้วยไม่เลือกอะไร");
});

/** ★ รอบที่ 236 — คลิกทั้งแถวในรายการบล็อกต้องเลือกได้ (ไม่ต้องเล็งที่ตัวหนังสือ) */
test("★ builder: แถวในรายการบล็อกคลิกได้ทั้งแถว (ปุ่มย่อยต้องไม่ทะลุไปเลือก)", () => {
  const list = readFileSync("features/admin/ui/block-layer-list.tsx", "utf8");
  assert.ok(list.includes("onClick={() => handlers.onSelect(block.id)}"), "แถวต้องคลิกเลือกได้");
  const rowClickCount = list.split("onClick={() => handlers.onSelect(block.id)}").length - 1;
  assert.ok(rowClickCount >= 1, "ต้องมีการคลิกเลือกบนแถว");
  /* อุปกรณ์ย่อยของแถวต้องกันการคลิกทะลุทั้งคู่: (1) กลุ่มปุ่ม ↑ ↓ ทำซ้ำ ลบ · (2) ช่อง "ย้ายไป"
     — ถ้าช่อง "ย้ายไป" ทะลุ จะเรียก onSelect ⇒ โพสต์เข้า iframe ⇒ จอเลื่อนตามทั้งที่แค่เลือกปลายทาง (รอบ 230–235) */
  const guardCount = list.split("onClick={(event) => event.stopPropagation()}").length - 1;
  assert.ok(
    guardCount >= 2,
    "ปุ่มย่อย + ช่อง \"ย้ายไป\" ต้องหยุดการคลิกไม่ให้ทะลุไปเลือกบล็อก",
  );
});

/* ── 4) คำเตือน "ส่วนที่เทมเพลตยังไม่ครอบคลุม" ต้องพาไปถึงที่แก้ได้จริง (หนี้ D-252-2) ──────────
 *
 * เคสจริง: กล่องคำเตือนบอกว่า "ส่วนนี้จะหายจากหน้าเว็บ" แต่รายการในกล่องเป็นข้อความเฉย ๆ
 * ⇒ ผู้ใช้รู้ว่ามีอะไรขาด แต่ไม่รู้จะไปเพิ่ม/แก้ที่ไหน ⇒ กดแล้วต้อง "ไปถึง" เสมอ
 */

test("★ coverage: ทุกส่วนที่ขาดมีปลายทางที่ 'มีจริง' (สมอยในจอตัวสร้าง หรือ route ที่มีไฟล์)", () => {
  const builder = readFileSync("features/admin/ui/block-builder.tsx", "utf8");

  for (const part of BLOCK_COVERAGE_PART_IDS) {
    const target = coveragePartTarget(part);
    assert.ok(target.trim() !== "", `${part}: ปลายทางต้องไม่ว่าง (ว่าง = กดแล้วเงียบ)`);

    if (target.startsWith("#")) {
      const id = target.slice(1);
      assert.ok(
        builder.includes(`id="${id}"`),
        `${part}: ปลายทาง "${target}" ต้องมี id นี้จริงในตัวสร้างหน้าเว็บ`,
      );
      continue;
    }

    assert.ok(target.startsWith("/admin/"), `${part}: ลิงก์ข้ามจอต้องเป็น route ของหลังบ้าน`);
    const segments = target.split("/").filter((segment) => segment !== "");
    assert.ok(
      existsSync(path.join(ROOT, "app", ...segments, "page.tsx")),
      `${part}: ไม่พบไฟล์ route ของ "${target}"`,
    );
  }
});

test("★ coverage: จอเรนเดอร์รายการที่ขาดเป็น 'ลิงก์' + มีคำใบ้ว่ากดได้ + หน้าจอส่งปลายทางจากทะเบียนกลาง", () => {
  /* ⚠️ ตัดคอมเมนต์ก่อนตรวจ — ไม่งั้นชื่อแท็ก/คีย์ที่พูดถึงในคอมเมนต์จะทำให้ด่านผ่านทั้งที่โค้ดไม่มี */
  const note = stripComments(sourceOf("features/admin/ui/template-coverage-note.tsx"));
  assert.ok(note.includes("<a"), "รายการที่ขาดต้องเป็นลิงก์ ไม่ใช่ข้อความเฉย ๆ");
  assert.ok(note.includes("href={part.href}"), "ลิงก์ต้องใช้ปลายทางที่ส่งเข้ามา (ไม่คิดเองในคอมโพเนนต์)");
  assert.ok(note.includes("jumpHint"), "ต้องมีคำใบ้ว่ารายการกดได้");
  assert.ok(!note.includes("<li key={part}>{part}</li>"), "ห้ามกลับไปเรนเดอร์เป็นข้อความเฉย ๆ");
  /* ⚠️ ต้องเป็น <a href> ธรรมดา — ใช้ onClick/scrollIntoView = กดไม่ได้ก่อนไฮเดรต */
  assert.ok(!note.includes("scrollIntoView"), "ห้ามพึ่ง JavaScript (ต้องกดได้แม้ยังไม่ไฮเดรต)");

  const page = stripComments(sourceOf("app/admin/builder/[page]/page.tsx"));
  assert.ok(page.includes("href: coveragePartTarget(part)"), "หน้าจอต้องดึงปลายทางจากทะเบียนกลาง");
  assert.ok(page.includes("jumpHint: strings.templateCoverageJumpHint"), "หน้าจอต้องส่งคำใบ้จากพจนานุกรม");

  /* คำใบ้ต้องมีทั้งสองภาษา (คีย์อยู่ในพื้นที่ย่อย adminTemplate) */
  for (const locale of ["th", "en"]) {
    assert.ok(
      sourceOf(`lib/i18n/messages/areas/${locale}/adminTemplate.ts`).includes("templateCoverageJumpHint:"),
      `${locale}: ขาดคำใบ้ templateCoverageJumpHint`,
    );
  }
});
