import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

import { readStrippedCss } from "./css-source.ts";

import { applyProductCardLinkFixes } from "@/lib/products/import-fixes";
import {
  decodeEntities,
  normalizeText,
  parseCategoryPage,
  parseDetailPage,
  pathOfHref,
  sourceIdOfDetailPath,
  splitDetailFields,
} from "@/lib/products/import-parse";
import {
  productIdOfSourceId,
  productImageAlt,
  validateCategoryInput,
  validateIngredientInput,
  validateProductInput,
  type ProductInput,
} from "@/lib/products/model";

/**
 * เทสต์ S3 ส่วนที่ 3 (รอบที่ 103) — นำเข้าสินค้าจากเว็บเดิม
 *
 * ตัวอย่าง HTML ในไฟล์นี้ **คัดลอกโครงสร้างจริง** จาก waiwai.co.th (2026-10-05):
 * หน้าหมวด = ตารางแถวรูป(+ลิงก์) → ชื่อไทย → ชื่ออังกฤษ → สายผลิตภัณฑ์
 * หน้ารายละเอียด = ตาราง ไทย|อังกฤษ|% ปิดท้ายด้วยข้อความรวมบรรทัดเดียว
 */

/* ── fixture: หน้าหมวด (ตัดมา 2 สินค้า) ───────────────────────────────────── */

const CATEGORY_HTML = `
<html><head>
<meta property="og:image" content="https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/hero.png" />
<title>ไวไว - บะหมี่กึ่งสำเร็จรูปควิกแสบ</title>
</head><body>
<table><tbody>
<tr><td><strong>ด้วยรสชาติแสบถึงใจกับการคัดสรรวัตถุดิบเป็นอย่างดี และน้ำซุปเข้มข้นถึงเครื่อง</strong></td></tr>
<tr style="height: 159px;">
<td><a href="/th/pages/15136-%E0%B8%81"><img src="https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/a_full.png" width="130" /></a></td>
<td><a href="https://waiwai.co.th/th/pages/15137-%E0%B8%82"><img src="https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/b_full.png" width="130" /></a></td>
</tr>
<tr><td><strong>บะหมี่กึ่งสำเร็จรูปควิก รสต้มโคล้ง</strong></td><td><strong>บะหมี่กึ่งสำเร็จรูปควิก รสต้มยำกุ้ง</strong></td></tr>
<tr><td><span>Tom Klong Flavour</span></td><td><span>Tom Yum Shrimp Flavour</span></td></tr>
<tr><td>Instant Noodles Quick</td><td>Instant Noodles Quick</td></tr>
</tbody></table>
</body></html>
`;

/* ── fixture: หน้ารายละเอียด (ตัดมา 2 ส่วนผสม) ───────────────────────────── */

const DETAIL_HTML = `
<html><body>
<table><tbody>
<tr><td></td><td></td><td>บะหมี่กึ่งสำเร็จรูปควิก รสต้มโคล้ง ด้วยความหอมของปลาย่าง พร้อมกับเครื่องต้มโคล้งที่ผสานกันอย่างลงตัว รสชาติเผ็ด แสบ...ถึงใจ ส่วนประกอบที่สำคัญ / Ingredients</td></tr>
<tr><td>แป้งสาลี</td><td>Wheat Flour</td><td>53.00%</td></tr>
<tr><td>น้ำมันปาล์ม</td><td>Palm Oil</td><td>16.00%</td></tr>
<tr><td>วัตถุปรุงแต่งรสอาหาร (โมโนโซเดียมกลูตาเมต), ไม่ใช้วัตถุกันเสีย ข้อมูลสำหรับผู้แพ้อาหาร : มีแป้งสาลี ปลา น้ำหนักสุทธิ 60 กรัม (อย.) 73-1-30323-2-0059 ขนาดบรรจุ กล่อง 30 ซอง และจัดชุด 10 ซอง</td></tr>
</tbody></table>
<img src="https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/a_full.png" />
<img src="https://waiwai.co.th/templates/default/assets/img/flag-th@2x.png" />
<img src="https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/b.png" />
</body></html>
`;

/* ── 1) ตัวช่วยพื้นฐาน ───────────────────────────────────────────────────── */

test("import-parse: ถอด entity/ยุบช่องว่าง ตามที่เว็บเดิมใช้", () => {
  assert.equal(decodeEntities("น้ำตาล&nbsp;4.00% &amp; เกลือ"), "น้ำตาล 4.00% & เกลือ");
  assert.equal(decodeEntities("5&rsquo;-ไรโบนิวคลิโอไตด์"), "5\u2019-ไรโบนิวคลิโอไตด์");
  assert.equal(decodeEntities("&#3585;&#3634;"), "กา");
  assert.equal(decodeEntities("&unknown;"), "&unknown;", "entity ที่ไม่รู้จักต้องคงเดิม");
  assert.equal(normalizeText("  ก   ข \n ค  "), "ก ข ค");
});

test("import-parse: source id ออกมาจากพาธหน้าสินค้า · href ถูกแปลงเป็นพาธเสมอ", () => {
  assert.equal(sourceIdOfDetailPath("/th/pages/15136-%E0%B8%81"), "15136");
  assert.equal(sourceIdOfDetailPath("https://waiwai.co.th/th/pages/40513-%E0%B8%99"), "40513");
  assert.equal(sourceIdOfDetailPath("/products/instant-noodles"), "");

  /* เว็บเดิมมีทั้ง href แบบพาธและแบบ URL เต็ม — เราเก็บเป็นพาธ (มติ D9) */
  assert.equal(pathOfHref("/th/pages/15136-x"), "/th/pages/15136-x");
  assert.equal(pathOfHref("https://waiwai.co.th/th/pages/15136-x?y=1"), "/th/pages/15136-x?y=1");
  assert.equal(pathOfHref(""), "");
  assert.equal(pathOfHref("ไม่ใช่ที่อยู่"), "");
});

/* ── 2) หน้าหมวด ─────────────────────────────────────────────────────────── */

test("import-parse: แกะหน้าหมวดได้ครบ (คำอธิบาย · ภาพหัว · 2 สินค้าเรียงตามคอลัมน์)", () => {
  const parsed = parseCategoryPage(CATEGORY_HTML);

  assert.ok(parsed.descriptionTh.startsWith("ด้วยรสชาติแสบถึงใจ"), "ต้องได้คำอธิบายหมวด");
  assert.equal(parsed.heroImageUrl, "https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/hero.png");
  assert.equal(parsed.products.length, 2);

  const first = parsed.products[0];
  const second = parsed.products[1];
  assert.ok(first !== undefined && second !== undefined, "ต้องได้สินค้า 2 รายการ");

  assert.equal(first.sourceId, "15136");
  assert.equal(first.detailPath, "/th/pages/15136-%E0%B8%81");
  assert.equal(first.nameTh, "บะหมี่กึ่งสำเร็จรูปควิก รสต้มโคล้ง");
  assert.equal(first.nameEn, "Tom Klong Flavour");
  assert.equal(first.groupEn, "Instant Noodles Quick");
  assert.ok(first.imageUrl.endsWith("a_full.png"));

  assert.equal(second.sourceId, "15137");
  assert.equal(second.nameTh, "บะหมี่กึ่งสำเร็จรูปควิก รสต้มยำกุ้ง");
  assert.equal(second.nameEn, "Tom Yum Shrimp Flavour");
});

test("import-parse: หน้าหมวดที่ไม่มีชื่ออังกฤษ/สายผลิตภัณฑ์ ก็ยังแกะได้ (ไม่พัง)", () => {
  const html = `<table><tr><td><a href="/th/pages/15324-x"><img src="https://cache-x/filemanager/c_full.png" /></a></td></tr>
    <tr><td><strong>เส้นหมี่อบแห้ง 500 กรัม</strong></td></tr></table>`;
  const parsed = parseCategoryPage(html);
  assert.equal(parsed.products.length, 1);
  const only = parsed.products[0];
  assert.ok(only !== undefined);
  assert.equal(only.nameEn, "");
  assert.equal(only.groupEn, "");
  assert.equal(parsed.descriptionTh, "");
  assert.equal(parsed.heroImageUrl, "");
});

/* ── fixture: หน้าหมวดที่การ์ดลิงก์ผิดหน้า (ของจริง 2026-12-30 · instant-noodles 40599) ── */

const BROKEN_LINK_CATEGORY_HTML = `
<table><tbody>
<tr>
<td><a href="/th/pages/27913-plain"><img src="https://cache-x/filemanager/plain.png" /></a></td>
<td><a href="/th/pages/27913-plain"><img src="https://cache-x/filemanager/cup-tomyum.png" /></a></td>
</tr>
<tr>
<td><strong>บะหมี่กึ่งสำเร็จรูปไวไวชาม ปรุงสำเร็จ</strong></td>
<td><strong>บะหมี่กึ่งสำเร็จรูปไวไวชาม รสต้มยำ(ดั้งเดิม)</strong></td>
</tr>
<tr><td>Oriental Style</td><td>Tom Yum Shrimp Cream Soup</td></tr>
<tr><td>Instant Noodles (Bowl)</td><td>Instant Noodles (Bowl)</td></tr>
</tbody></table>
`;

test("import-fixes: การ์ดชามรสต้มยำ(ดั้งเดิม) ที่เว็บเดิมลิงก์ไป 27913 ถูกแก้เป็น 27920 ก่อนตรวจสินค้าซ้ำ", () => {
  const parsed = parseCategoryPage(BROKEN_LINK_CATEGORY_HTML);
  assert.deepEqual(
    parsed.products.map((item) => item.sourceId),
    ["27913", "27913"],
    "ตัวแกะดิบต้องเห็น sourceId ซ้ำตามหน้าที่เว็บเดิม (ต้นเหตุที่ p27920 หลุด)",
  );

  const fixed = applyProductCardLinkFixes("instant-noodles", parsed.products);
  assert.deepEqual(
    fixed.map((item) => item.sourceId),
    ["27913", "27920"],
  );

  const repaired = fixed[1];
  assert.ok(repaired !== undefined);
  assert.equal(repaired.detailPath.startsWith("/th/pages/27920-"), true);
  assert.equal(repaired.nameTh, "บะหมี่กึ่งสำเร็จรูปไวไวชาม รสต้มยำ(ดั้งเดิม)");
  assert.equal(repaired.nameEn, "Tom Yum Shrimp Cream Soup");
  assert.equal(repaired.groupEn, "Instant Noodles (Bowl)");
  assert.equal(repaired.imageUrl.endsWith("cup-tomyum.png"), true, "ต้องคงรูปของการ์ดเดิม");

  const original = fixed[0];
  const rawFirst = parsed.products[0];
  assert.ok(original !== undefined && rawFirst !== undefined);
  assert.equal(original.detailPath, rawFirst.detailPath, "การ์ด 27913 ตัวจริงต้องไม่ถูกแก้");
});

test("import-fixes: ไม่แก้ถ้ามี sourceId ปลายทางอยู่แล้ว / คนละหมวด / ชื่อไม่ตรง (กันแก้เกินขอบเขต)", () => {
  const card = (sourceId: string, nameTh: string) => ({
    sourceId,
    detailPath: `/th/pages/${sourceId}-x`,
    imageUrl: `https://cache-x/filemanager/${sourceId}.png`,
    nameTh,
    nameEn: "",
    groupTh: "",
    groupEn: "",
  });
  const plain = card("27913", "บะหมี่กึ่งสำเร็จรูปไวไวชาม ปรุงสำเร็จ");
  const broken = card("27913", "บะหมี่กึ่งสำเร็จรูปไวไวชาม รสต้มยำ(ดั้งเดิม)");
  const real = card("27920", "บะหมี่กึ่งสำเร็จรูปไวไวชาม รสต้มยำ(ดั้งเดิม)");

  assert.deepEqual(
    applyProductCardLinkFixes("instant-noodles", [plain, real]),
    [plain, real],
    "ถ้าหน้าเว็บเดิมมี 27920 อยู่แล้ว ต้องไม่แก้การ์ด 27913 ให้กลายเป็น 27920 ซ้ำ",
  );

  const wrongCategory = applyProductCardLinkFixes("quick-zabb", [plain, broken]);
  assert.equal(wrongCategory[1]?.sourceId, "27913", "กฎผูกกับหมวด — หมวดอื่นต้องไม่ถูกแก้");

  const wrongName = applyProductCardLinkFixes("instant-noodles", [plain, card("27913", "บะหมี่กึ่งสำเร็จรูปไวไวชาม รสอื่น")]);
  assert.equal(wrongName[1]?.sourceId, "27913", "ชื่อไม่ตรงเงื่อนไขต้องไม่ถูกแก้");
});

/* ── 3) หน้ารายละเอียด ───────────────────────────────────────────────────── */

test("import-parse: แกะหน้ารายละเอียด (คำโปรย · ส่วนผสม · ฟิลด์ที่แยกจากข้อความรวม)", () => {
  const parsed = parseDetailPage(DETAIL_HTML, { nameTh: "บะหมี่กึ่งสำเร็จรูปควิก รสต้มโคล้ง" });

  assert.equal(parsed.taglineTh, "ด้วยความหอมของปลาย่าง พร้อมกับเครื่องต้มโคล้งที่ผสานกันอย่างลงตัว รสชาติเผ็ด แสบ...ถึงใจ");
  assert.deepEqual(parsed.ingredients, [
    { nameTh: "แป้งสาลี", nameEn: "Wheat Flour", percentText: "53.00%" },
    { nameTh: "น้ำมันปาล์ม", nameEn: "Palm Oil", percentText: "16.00%" },
  ]);

  assert.ok(parsed.detailsTh.includes("ไม่ใช้วัตถุกันเสีย"));
  assert.equal(parsed.allergensTh, "มีแป้งสาลี ปลา");
  assert.equal(parsed.netWeightTh, "60 กรัม");
  assert.equal(parsed.fdaNumber, "73-1-30323-2-0059");
  assert.equal(parsed.packagingTh, "กล่อง 30 ซอง และจัดชุด 10 ซอง");

  /* รูป: เก็บเฉพาะไฟล์จาก filemanager (ตัดธงภาษา/ของตกแต่งออก) */
  assert.deepEqual(parsed.images, [
    "https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/a_full.png",
    "https://cache-igetweb-v2.mt108.info/uploads/images-cache/5052/filemanager/b.png",
  ]);
});

test("import-parse: ไม่พบเครื่องหมายในข้อความรวม ⇒ ฟิลด์นั้นว่าง (ไม่เดา)", () => {
  const fields = splitDetailFields("ส่วนประกอบที่สำคัญ : ข้าวเจ้า 100% ปราศจากสารฟอกสี");
  assert.equal(fields.allergensTh, "");
  assert.equal(fields.netWeightTh, "");
  assert.equal(fields.fdaNumber, "");
  assert.equal(fields.packagingTh, "");
});

test("import-parse: หน้าที่ไม่มีตารางส่วนผสมเลย ก็ไม่พัง", () => {
  const parsed = parseDetailPage("<html><body><p>ไม่มีตาราง</p></body></html>", { nameTh: "ก" });
  assert.deepEqual([...parsed.ingredients], []);
  assert.equal(parsed.taglineTh, "");
  assert.equal(parsed.detailsTh, "");
});

test("import-parse: ส่วนผสมแบบ 2 คอลัมน์ (ไทย | %) และป้าย 'ข้อมูลผู้แพ้อาหาร' แบบไม่มี 'สำหรับ'", () => {
  const html = `<html><body><table><tbody>
    <tr><td></td><td></td><td>บะหมี่กึ่งสำเร็จรูป รสเป็ดพะโล้ ส่วนประกอบที่สำคัญ / Ingredients</td></tr>
    <tr><td>แป้งสาลี</td><td>62.00%</td></tr>
    <tr><td>น้ำมันปาล์ม</td><td>1.50 %</td></tr>
    <tr><td>เกลือ</td><td>ไม่ระบุ</td></tr>
    <tr><td>วัตถุปรุงแต่งรสอาหาร ข้อมูลผู้แพ้อาหาร : มีแป้งสาลี ถั่วเหลือง น้ำหนักสุทธิ 60 กรัม (อย.) 73-1-30323-2-0045 ขนาดบรรจุ กล่อง 30 ซอง</td></tr>
  </tbody></table></body></html>`;
  const parsed = parseDetailPage(html, { nameTh: "บะหมี่กึ่งสำเร็จรูป รสเป็ดพะโล้" });

  assert.deepEqual(parsed.ingredients, [
    { nameTh: "แป้งสาลี", nameEn: "", percentText: "62.00%" },
    { nameTh: "น้ำมันปาล์ม", nameEn: "", percentText: "1.50 %" },
  ]);
  assert.equal(parsed.taglineTh, "", "ต้นฉบับมีแต่ชื่อสินค้า + marker ⇒ คำโปรยว่าง (ไม่เดา)");
  assert.equal(parsed.allergensTh, "มีแป้งสาลี ถั่วเหลือง");
  assert.equal(parsed.netWeightTh, "60 กรัม");
  assert.equal(parsed.fdaNumber, "73-1-30323-2-0045");
  assert.equal(parsed.packagingTh, "กล่อง 30 ซอง");
});

/* ── 4) ตัวตรวจข้อมูล ─────────────────────────────────────────────────────── */

const validProduct: ProductInput = {
  id: productIdOfSourceId("15136"),
  categoryId: "quick-zabb",
  sourceId: "15136",
  sourceUrl: "/th/pages/15136-x",
  nameTh: "บะหมี่กึ่งสำเร็จรูปควิก รสต้มโคล้ง",
  nameEn: "Tom Klong Flavour",
  groupTh: "",
  groupEn: "Instant Noodles Quick",
  taglineTh: "คำโปรย",
  taglineEn: "",
  detailsTh: "รายละเอียด",
  allergensTh: "",
  netWeightTh: "60 กรัม",
  fdaNumber: "73-1-30323-2-0059",
  packagingTh: "กล่อง 30 ซอง",
  detailsEn: "",
  allergensEn: "",
  netWeightEn: "",
  packagingEn: "",
  sortOrder: 0,
};

test("model: ข้อมูลที่ถูกต้องผ่าน · ที่ผิดถูกจับครบ", () => {
  assert.deepEqual([...validateProductInput(validProduct)], []);
  assert.deepEqual(
    [...validateCategoryInput({ id: "quick-zabb", sourceId: "15235", nameTh: "", nameEn: "", descriptionTh: "ก", descriptionEn: "" })],
    [],
  );
  /* ชื่อหมวดว่างได้ (ถอยพจนานุกรม) แต่ยาวเกินไม่ผ่าน (migration 0037) */
  assert.deepEqual(
    [...validateCategoryInput({ id: "quick-zabb", sourceId: "15235", nameTh: "ชื่อหมวดใหม่", nameEn: "", descriptionTh: "", descriptionEn: "" })],
    [],
  );
  assert.ok(
    validateCategoryInput({ id: "quick-zabb", sourceId: "15235", nameTh: "ก".repeat(301), nameEn: "", descriptionTh: "", descriptionEn: "" }).some(
      (issue) => issue.code === "too-long" && issue.path === "nameTh",
    ),
  );

  const bad = validateProductInput({ ...validProduct, id: "product-15136", categoryId: "ไม่รู้จัก", nameTh: "  ", sortOrder: -1, sourceUrl: "https://waiwai.co.th/x" });
  const codes = bad.map((issue) => issue.code).sort();
  assert.deepEqual(codes, ["bad-order", "bad-source-url", "empty-name-th", "id-mismatch", "unknown-category"]);

  assert.ok(validateCategoryInput({ id: "quick-zabb", sourceId: "abc", nameTh: "", nameEn: "", descriptionTh: "", descriptionEn: "" }).some((issue) => issue.code === "bad-source-id"));
  assert.deepEqual([...validateIngredientInput({ nameTh: "แป้งสาลี", nameEn: "Wheat Flour", percentText: "53%" }, 0)], []);
  assert.ok(validateIngredientInput({ nameTh: "", nameEn: "", percentText: "" }, 2).some((issue) => issue.path === "ingredients[2].nameTh"));
});

test("model: id สินค้ามาจาก source id เสมอ · alt ภาพถอยไปใช้ชื่อไทยเมื่ออังกฤษว่าง", () => {
  assert.equal(productIdOfSourceId("15136"), "p15136");
  assert.equal(productIdOfSourceId(" 15136 "), "p15136");
  assert.equal(productImageAlt("บะหมี่ควิก", "Quick", "en"), "Quick");
  assert.equal(productImageAlt("บะหมี่ควิก", "", "en"), "บะหมี่ควิก", "ห้ามปล่อย alt ว่าง");
  assert.equal(productImageAlt("บะหมี่ควิก", "Quick", "th"), "บะหมี่ควิก");
});

test("model: ผลแกะจากหน้าหมวด → ข้อมูลสินค้า ผ่านตัวตรวจได้จริง (ต่อกันครบสาย)", () => {
  const parsed = parseCategoryPage(CATEGORY_HTML);
  for (const [index, item] of parsed.products.entries()) {
    const input: ProductInput = {
      ...validProduct,
      id: productIdOfSourceId(item.sourceId),
      sourceId: item.sourceId,
      sourceUrl: item.detailPath,
      nameTh: item.nameTh,
      nameEn: item.nameEn,
      groupEn: item.groupEn,
      sortOrder: index,
    };
    assert.deepEqual([...validateProductInput(input)], [], `${item.nameTh}: ต้องผ่านตัวตรวจ`);
  }
});

/* ── รอบที่ 171: คงสัดส่วนคอลัมน์บนหน้าบ้านแม้เปิดรายละเอียด (กลับทิศจากรอบที่ 147) ──── */

test("product catalog: เปิดรายละเอียดการ์ดแล้วต้องคงคอลัมน์เดิม (ไม่ขยายเต็มแถว)", async () => {
  const list = readFileSync("features/products/ui/product-list.tsx", "utf8");
  /* ⚠️ ต้องใช้ CSS ที่ตัดคอมเมนต์แล้ว — คอมเมนต์อธิบายในไฟล์มี selector เดิมอยู่ในข้อความ */
  const css = await readStrippedCss();

  assert.ok(list.includes("lg:grid-cols-3"), "หน้าบ้านต้องเป็น 3 คอลัมน์บนจอใหญ่");
  assert.ok(list.includes("product-card-grid"), "กริดการ์ดต้องมีคลาสกลาง");

  /* รอบที่ 171 (ฟีดแบ็กเจ้าของ): กฎเดิมทำให้การ์ดที่เปิดเต็มความกว้าง ดูไม่เป็นระเบียบ ⇒ ห้ามมีกลับ */
  assert.ok(
    !/\.product-card-grid:has\(details\[open\]\)/.test(css),
    "ห้ามมีกฎ :has(details[open]) ที่ขยายการ์ดเต็มแถว (มีผลกับหน้าบ้านทั้งเว็บ)",
  );

  /* พรีวิวหลังบ้านเป็นการ์ดเดียวเต็มกรอบ — คนละกลไก ไม่ถูกถอด */
  assert.ok(css.includes(".preview-single-card .product-card-grid"), "พรีวิวการ์ดเดียวต้องยังบังคับ 1 คอลัมน์");

  assert.ok(
    /<table className="[^"]*min-w-\[/.test(list),
    "ตารางส่วนผสมต้องมี min-width (ให้เลื่อนแนวนอนแทนการบีบคอลัมน์)",
  );
});

/* ── รอบที่ 172: โมชั่นเปิดรายละเอียด (ไม่เพิ่ม JS · เคารพ prefers-reduced-motion) ──── */

test("product catalog: เปิดรายละเอียดมีโมชั่นนุ่มนวล โดยยังเป็น <details> ล้วน (ไม่มี JS)", async () => {
  const list = readFileSync("features/products/ui/product-list.tsx", "utf8");
  const css = await readStrippedCss();

  /* ยังเป็น HTML disclosure เดิม — ไม่เพิ่ม JS ให้หน้าเว็บ */
  assert.ok(list.includes("<details"), "ต้องใช้ <details> ของ HTML");
  assert.ok(!list.includes('"use client"'), "ต้องเป็น Server Component (ไม่เพิ่ม JS)");
  assert.ok(!list.includes("onToggle"), "ห้ามใช้ JS จัดการการเปิด/ปิด");
  assert.ok(list.includes("product-card-details-body"), "เนื้อหาต้องมีคลาสสำหรับอนิเมชัน");

  /* โมชั่นต้องอยู่ใน media query ของ reduced motion เท่านั้น */
  assert.ok(css.includes("prefers-reduced-motion: no-preference"), "โมชั่นต้องเคารพ prefers-reduced-motion");
  assert.ok(
    /\.product-card-details\[open\] > \.product-card-details-body/.test(css),
    "ต้องมีอนิเมชันเนื้อหาตอนเปิด (ทางถอยที่ได้ผลทุกเบราว์เซอร์)",
  );
  assert.ok(css.includes("::details-content"), "ต้องใช้ ::details-content ให้ความสูงกางนุ่มนวล (progressive enhancement)");
  assert.ok(css.includes("interpolate-size: allow-keywords"), "ต้องเปิด interpolate-size ให้ height:auto อนิเมชันได้");
  assert.ok(
    !/:root\s*\{[^}]*interpolate-size/.test(css),
    "ห้ามตั้ง interpolate-size ที่ :root (จะไปมีผลกับ height:auto ของทั้งเว็บ)",
  );
  assert.ok(css.includes("product-card-details-summary::after"), "ต้องมีลูกศรที่หมุนตามสถานะเปิด/ปิด");
});
