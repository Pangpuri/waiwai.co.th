import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { codeOf } from "./source-scan.ts";

import type { Metadata } from "next";

import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";
import { EMPTY_PAGE_SEO, hasSeoOverride, validatePageSeo, type PageSeo } from "@/lib/pages/model";
import { pageSeoExample } from "@/lib/pages/seo-example";
import {
  META_DESCRIPTION_MAX_LENGTH,
  META_DESCRIPTION_MIN_LENGTH,
  metaDescriptionOf,
} from "@/lib/seo/meta-description";
import { applySeoToMetadata, pickSeoText, resolveSeo } from "@/lib/seo/page-seo";

/** เทสต์ SEO ต่อหน้า (W2) — ตรรกะล้วน ไม่ต้องมีฐานข้อมูล */

const seo = (patch: Partial<PageSeo> = {}): PageSeo => ({ ...EMPTY_PAGE_SEO, ...patch });

const DEFAULTS: Metadata = {
  title: { absolute: "หัวข้อเดิม" },
  description: "คำอธิบายเดิม",
  alternates: { canonical: "/th/products" },
  openGraph: { title: "หัวข้อเดิม", description: "คำอธิบายเดิม", siteName: "ไวไว" },
};

test("hasSeoOverride: ว่างทั้งหมด = ไม่มีอะไรให้ใช้", () => {
  assert.equal(hasSeoOverride(EMPTY_PAGE_SEO), false);
  assert.equal(hasSeoOverride(seo({ titleTh: "ใหม่" })), true);
  assert.equal(hasSeoOverride(seo({ ogImagePath: "/media/x" })), true);
  assert.equal(hasSeoOverride(seo({ noindex: true })), true);
});

test("★ ไม่ตั้งค่า = คืน metadata เดิมทั้งก้อน (เว็บไม่เปลี่ยน)", () => {
  const result = applySeoToMetadata(DEFAULTS, EMPTY_PAGE_SEO, "th");
  assert.equal(result, DEFAULTS, "ต้องเป็นออบเจ็กต์เดิม (ไม่สร้างใหม่)");
});

test("ตั้งค่าแล้ว = ทับหัวข้อ/คำอธิบาย ทั้งใน metadata และ Open Graph", () => {
  const result = applySeoToMetadata(DEFAULTS, seo({ titleTh: "หัวข้อใหม่", descriptionTh: "คำอธิบายใหม่" }), "th");

  assert.deepEqual(result.title, { absolute: "หัวข้อใหม่" });
  assert.equal(result.description, "คำอธิบายใหม่");
  assert.equal(result.openGraph?.title, "หัวข้อใหม่");
  assert.equal(result.openGraph?.description, "คำอธิบายใหม่");
  /* ค่าอื่นของ Open Graph ต้องคงอยู่ */
  assert.equal(result.openGraph?.siteName, "ไวไว");
  /* canonical ต้องไม่ถูกแตะ */
  assert.deepEqual(result.alternates, DEFAULTS.alternates);
});

test("ภาษาอังกฤษว่าง = ใช้ของไทย · มีค่าอังกฤษ = ใช้ค่าอังกฤษ", () => {
  assert.equal(pickSeoText("ไทย", "", "en"), "ไทย");
  assert.equal(pickSeoText("ไทย", "English", "en"), "English");
  const en = applySeoToMetadata(DEFAULTS, seo({ titleTh: "ไทย", titleEn: "English" }), "en");
  assert.deepEqual(en.title, { absolute: "English" });
  const th = applySeoToMetadata(DEFAULTS, seo({ titleTh: "ไทย", titleEn: "English" }), "th");
  assert.deepEqual(th.title, { absolute: "ไทย" });
});

test("รูป OG + noindex: ใส่เมื่อตั้งค่าเท่านั้น", () => {
  const withImage = applySeoToMetadata(DEFAULTS, seo({ ogImagePath: "/media/og1" }), "th");
  assert.deepEqual(withImage.openGraph?.images, ["/media/og1"]);
  assert.equal(withImage.robots, undefined, "ไม่ตั้ง noindex = ไม่แตะ robots");

  const noindex = applySeoToMetadata(DEFAULTS, seo({ noindex: true }), "th");
  assert.deepEqual(noindex.robots, { index: false, follow: false });
});

test("resolveSeo: ตัดช่องว่างหัวท้าย และว่าง = null", () => {
  const resolved = resolveSeo(seo({ titleTh: "  หัวข้อ  ", ogImagePath: "  " }), "th");
  assert.equal(resolved.title, "หัวข้อ");
  assert.equal(resolved.ogImagePath, null);
  assert.equal(resolved.description, null);
});

test("validatePageSeo: ยาวเกินเพดาน · OG ต้องเป็นพาธในเว็บ (มติ D9)", () => {
  assert.deepEqual(validatePageSeo(EMPTY_PAGE_SEO), []);
  assert.ok(validatePageSeo(seo({ titleTh: "ก".repeat(71) })).some((issue) => issue.code === "too-long"));
  assert.ok(validatePageSeo(seo({ descriptionTh: "ก".repeat(171) })).some((issue) => issue.code === "too-long"));
  assert.ok(validatePageSeo(seo({ ogImagePath: "https://example.test/a.png" })).some((issue) => issue.code === "media-path-is-url"));
  assert.ok(validatePageSeo(seo({ ogImagePath: "//cdn.test/a.png" })).some((issue) => issue.code === "media-path-is-url"));
  assert.ok(validatePageSeo(seo({ ogImagePath: "media/a.png" })).some((issue) => issue.code === "bad-path"));
  assert.deepEqual(validatePageSeo(seo({ ogImagePath: "/media/a.png" })), []);
});

test("PageSeoSettings: รูป OG อัปโหลด/ลากวางได้จริง (ImageDrop) แล้วส่งพาธด้วย hidden input", () => {
  /*
    เคสจริง 2026-11-09: ช่อง OG เดิมเป็น `<input type="text">` แต่ hint บอกว่า "ลากรูปมาวาง"
    ⇒ อัปโหลดไม่ได้ · ต้องใช้ ImageDrop ตัวเดียวกับหน้าจออื่น แล้ววางนอกฟอร์ม SEO
    (ImageDrop มี form ของตัวเอง — nested form ไม่ได้)
  */
  const form = readFileSync("features/admin/ui/page-seo-settings.tsx", "utf8");
  assert.ok(form.includes("ImageDrop"), "ช่อง OG ต้องใช้ ImageDrop (ลากวาง/เลือกไฟล์/เลือกจากคลัง)");
  assert.ok(form.includes('name="ogImagePath"'), "ต้องส่งพาธเข้าฟอร์ม SEO ด้วย hidden input");
  assert.ok(form.includes("showAltFields={false}"), "OG image ไม่ต้องบังคับ alt (ไม่มีผลกับ SEO)");

  const builder = readFileSync("app/admin/builder/[page]/page.tsx", "utf8");
  assert.ok(builder.includes("<ImageLibraryProvider items={imageLibrary}>"), "PageSeoSettings ต้องอยู่ใน ImageLibraryProvider");
});

test("settings preview: ใช้ SEO จริงของหน้าแรก + มีลิงก์ไปแก้ที่หน้าแรก", () => {
  /*
    เคสจริง 2026-11-09: การ์ดตัวอย่างใช้ค่าจากพจนานุกรมตายตัว ไม่สะท้อน SEO ที่แก้ในหน้าแรก
    ⇒ ผู้ใช้หาไม่เจอว่าต้องเปลี่ยนที่ไหน · ต้องอ่าน loadPageSeo("home") + fallback ค่าเริ่มต้น
  */
  const page = readFileSync("app/admin/settings/page.tsx", "utf8");
  assert.ok(page.includes('loadPageSeo("home")'), "การ์ดตัวอย่างต้องอ่าน SEO จริงของหน้าแรก");
  assert.ok(page.includes("resolveSeo("), "ต้อง resolve ค่า SEO ตามภาษา/fallback");
  assert.ok(page.includes("exampleOgImage="), "ต้องส่งรูปแชร์ที่มีผลจริงให้การ์ด");

  const form = readFileSync("features/admin/ui/settings-form.tsx", "utf8");
  assert.ok(form.includes('href="/admin/builder/home"'), "ต้องมีลิงก์ตรงไปยัง SEO หน้าแรก");
  assert.ok(form.includes("exampleOgImage"), "การ์ดต้องแสดงรูปแชร์ที่มีผลจริง");

  const actions = readFileSync("app/admin/builder/page-actions.ts", "utf8");
  assert.ok(actions.includes('revalidatePath("/admin/settings")'), "บันทึก SEO แล้วต้องรีเฟรชหน้าตั้งค่าด้วย");
});

test("per-page SEO preview: หน้าหลักใช้ค่าเริ่มต้นตรงกับ metadata จริง", () => {
  assert.deepEqual(pageSeoExample("home", th), {
    title: th.meta.homeTitle,
    description: th.meta.homeDescription,
  });
  assert.deepEqual(pageSeoExample("about", th), {
    title: th.about.meta.title,
    description: th.about.meta.description,
  });
  assert.deepEqual(pageSeoExample("executives", th), {
    title: th.about.executives.meta.title,
    description: th.about.executives.meta.description,
  });
  assert.deepEqual(pageSeoExample("contact", th), {
    title: th.contactPage.meta.title,
    description: th.contactPage.meta.description,
  });

  /* หน้าที่ไม่มีในทะเบียน (เช่น รายละเอียดสินค้า) — ให้ UI fallback เป็นชื่อหน้าเอง */
  assert.deepEqual(pageSeoExample("product-instant-noodles", th), { title: "", description: "" });
});

test("per-page SEO preview: การ์ดใน builder อัปเดตตามที่พิมพ์", () => {
  const form = readFileSync("features/admin/ui/page-seo-settings.tsx", "utf8");
  assert.ok(form.includes("seoPreviewTitle"), "ต้องมีการ์ดตัวอย่างในแท็บ SEO ของหน้านี้");
  assert.ok(form.includes("previewTitle"), "หัวข้อตัวอย่างต้องคำนวณจากค่าที่พิมพ์");
  assert.ok(form.includes("previewDescription"), "คำอธิบายตัวอย่างต้องคำนวณจากค่าที่พิมพ์");

  const builder = readFileSync("app/admin/builder/[page]/page.tsx", "utf8");
  assert.ok(builder.includes("pageSeoExample("), "builder ต้องส่งค่าเริ่มต้นจริงของหน้านั้นให้การ์ด");
  assert.ok(builder.includes("exampleTitle={seoExample.title}"), "ต้องส่งหัวข้อเริ่มต้น");
  assert.ok(builder.includes("exampleDescription={seoExample.description}"), "ต้องส่งคำอธิบายเริ่มต้น");
});

test("P1: หน้าสินค้า/เมนู/ข่าว/รับสมัครงานมีแผง SEO แบบหน้า-level", () => {
  const section = codeOf("features/admin/page-seo-section.tsx");
  assert.ok(section.includes("findPage(pageId)"), "ต้องอ่านแถว page จริง");
  assert.ok(section.includes("PageSeoSettings"), "ต้องใช้ฟอร์ม SEO ตัวเดียวกับ builder");
  assert.ok(section.includes('can(role, "seo")'), "แสดงเฉพาะผู้มีสิทธิ์ SEO");

  const expected: readonly { readonly file: string; readonly pageId: string }[] = [
    { file: "app/admin/products/page.tsx", pageId: "products" },
    { file: "app/admin/recipes/page.tsx", pageId: "recipes" },
    { file: "app/admin/news/page.tsx", pageId: "news" },
    { file: "app/admin/careers/page.tsx", pageId: "careers" },
  ];
  for (const entry of expected) {
    const source = codeOf(entry.file);
    assert.ok(source.includes("AdminPageSeoSection"), `${entry.file} ต้องมีแผง SEO`);
    assert.ok(source.includes(`pageId="${entry.pageId}"`), `${entry.file} ต้องชี้ page id ที่ถูก`);
  }
});

test("P1.5: ลิงก์จากจอหมวดสินค้าไป SEO ของหน้า detail", () => {
  const page = codeOf("app/admin/product-categories/page.tsx");
  assert.ok(page.includes("/admin/builder/product-${row.id}"), "ต้องมีลิงก์ไป builder ของหมวดนั้น");
  assert.ok(page.includes('can(user.role, "seo")'), "ลิงก์แสดงเฉพาะผู้มีสิทธิ์ SEO");
});

test("builder: ตั้งค่าหน้านี้/SEO ของหน้านี้ พับเก็บได้", () => {
  /* คำเจ้าของ 2026-11-09: การ์ดสองใบนี้รกตา — ต้องพับเก็บ แล้วค่อยเปิดเมื่อจะแก้ */
  const builder = codeOf("app/admin/builder/[page]/page.tsx");
  assert.ok(builder.includes("<details"), "ต้องใช้ details ในการพับเก็บ");
  assert.ok(builder.includes("strings.pageSettingsTitle"), "summary ต้องมีชื่อ 'ตั้งค่าหน้านี้'");
  assert.ok(builder.includes("strings.seoTitle"), "summary ต้องมีชื่อ 'SEO ของหน้านี้'");
  assert.ok(builder.includes("showHeader={false}"), "ซ่อนหัวข้อซ้ำในเนื้อหาที่พับ");
  assert.ok(builder.includes("embedded"), "ไม่ให้การ์ดซ้อนกรอบใน details");

  const pageSettings = codeOf("features/admin/ui/page-settings.tsx");
  assert.ok(pageSettings.includes("showHeader?: boolean"), "PageSettings ต้องซ่อนหัวข้อได้");
  assert.ok(pageSettings.includes("embedded?: boolean"), "PageSettings ต้องไม่มีกรอบซ้อนได้");

  const seoSettings = codeOf("features/admin/ui/page-seo-settings.tsx");
  assert.ok(seoSettings.includes("embedded?: boolean"), "PageSeoSettings ต้องไม่มีกรอบซ้อนได้");
});

test("Bing Webmaster verification: layout มี meta msvalidate.01 และมีไฟล์ BingSiteAuth.xml", () => {
  const layout = codeOf("app/[lang]/layout.tsx");
  assert.ok(layout.includes("verification:"), "layout ต้องส่ง verification ใน metadata");
  assert.ok(layout.includes('"msvalidate.01"'), "ต้องมี meta name msvalidate.01");
  assert.ok(layout.includes("2849D2D3067CB7DE19DE10A52CD35EC6"), "ต้องมีรหัสยืนยัน Bing ที่ถูกต้อง");

  const xml = readFileSync("public/BingSiteAuth.xml", "utf8");
  assert.ok(xml.includes("<users>") && xml.includes("<user>2849D2D3067CB7DE19DE10A52CD35EC6</user>"), "ไฟล์ XML ต้องมีรหัสเดียวกัน");
});

test("metaDescriptionOf: ตัดคำอธิบายให้อยู่ในช่วง 25–160 ตัวอักษรแบบไม่ตัดกลางคำ", () => {
  assert.equal(metaDescriptionOf("  ข้อความ   สั้น ๆ  "), "ข้อความ สั้น ๆ", "ยุบช่องว่างและไม่แตะข้อความสั้น");
  assert.equal(metaDescriptionOf(""), "");
  assert.equal(META_DESCRIPTION_MAX_LENGTH, 160);
  assert.equal(META_DESCRIPTION_MIN_LENGTH, 25);

  const longThai = "ไวไว".repeat(100);
  const cutThai = metaDescriptionOf(longThai);
  assert.ok(Array.from(cutThai).length <= 160, "ไทยต้องไม่เกิน 160");
  assert.ok(cutThai.endsWith("…"), "ต้องลงท้ายด้วย …");

  const longEnglish = "Wai Wai instant noodles and dried vermicelli. ".repeat(8).trim();
  const cutEnglish = metaDescriptionOf(longEnglish);
  assert.ok(Array.from(cutEnglish).length <= 160, "อังกฤษต้องไม่เกิน 160");
  assert.ok(cutEnglish.endsWith("…"));
  assert.ok(!cutEnglish.includes(" …"), "ห้ามเหลือช่องว่างก่อน …");
  assert.ok(/[A-Za-z.]$/.test(cutEnglish.slice(0, -1)), "ต้องตัดที่ขอบคำ/ประโยค ไม่ตัดกลางคำ");

  assert.ok(Array.from(metaDescriptionOf(longThai, 40)).length <= 40, "maxLength กำหนดเองต้องเคารพ");
  assert.ok(Array.from(metaDescriptionOf("abcdef", 2)).length <= 2);
  assert.ok(Array.from(metaDescriptionOf(longThai, Number.NaN)).length <= 160, "maxLength ไม่ถูกต้องถอยค่าเริ่มต้น");

  const emoji = "😀".repeat(200);
  const cutEmoji = metaDescriptionOf(emoji);
  assert.ok(!cutEmoji.includes("\uFFFD"), "ห้ามตัดกลาง surrogate pair");
  assert.ok(Array.from(cutEmoji).length <= 160);
});

test("meta description: คำอธิบายหน้าหลัก/บริษัท/ข่าว/เมนู อยู่ในช่วง 25–160 ทั้ง TH/EN", () => {
  const descriptions: readonly { readonly label: string; readonly text: string }[] = [
    { label: "th home", text: th.meta.homeDescription },
    { label: "th about", text: th.about.meta.description },
    { label: "th about/executives", text: th.about.executives.meta.description },
    { label: "th privacy", text: th.privacyPage.meta.description },
    { label: "th recipes", text: th.recipesPage.meta.description },
    { label: "th news", text: th.newsPage.meta.description },
    { label: "en home", text: en.meta.homeDescription },
    { label: "en about", text: en.about.meta.description },
    { label: "en about/executives", text: en.about.executives.meta.description },
    { label: "en privacy", text: en.privacyPage.meta.description },
    { label: "en recipes", text: en.recipesPage.meta.description },
    { label: "en news", text: en.newsPage.meta.description },
  ];
  for (const item of descriptions) {
    const length = Array.from(item.text).length;
    assert.ok(
      length >= META_DESCRIPTION_MIN_LENGTH && length <= META_DESCRIPTION_MAX_LENGTH,
      `${item.label}: ความยาว ${String(length)} ต้องอยู่ระหว่าง ${String(META_DESCRIPTION_MIN_LENGTH)}–${String(META_DESCRIPTION_MAX_LENGTH)}`,
    );
  }

  const newsDetail = codeOf("app/[lang]/news/[id]/page.tsx");
  assert.ok(newsDetail.includes("metaDescriptionOf(excerptOf(record, lang))"), "คำอธิบายข่าวต้องถูกตัดความยาวด้วย metaDescriptionOf");
  const productDetail = codeOf("app/[lang]/products/[slug]/page.tsx");
  assert.ok(productDetail.includes("metaDescriptionOf(introTextOf("), "คำอธิบายหมวดสินค้าต้องถูกตัดความยาวด้วย metaDescriptionOf");
});

test("SEO override จากหลังบ้านที่ยาวเกิน 160 ต้องถูกตัดตอนส่งออก metadata (ไม่แตะค่าที่บันทึก)", () => {
  const longDescription = "คำอธิบายจากหลังบ้านที่ยาวมาก ".repeat(12).trim();
  assert.ok(Array.from(longDescription).length > 160);
  const result = applySeoToMetadata(DEFAULTS, seo({ descriptionTh: longDescription }), "th");
  const description = typeof result.description === "string" ? result.description : "";
  assert.ok(Array.from(description).length <= 160, "meta description ต้องไม่เกิน 160");
  assert.ok(description.endsWith("…"));
  const ogDescription = typeof result.openGraph?.description === "string" ? result.openGraph.description : "";
  assert.equal(ogDescription, description, "Open Graph ต้องใช้คำอธิบายที่ตัดแล้วเหมือนกัน");
});
