import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  absoluteUrlOf,
  breadcrumbListJsonLd,
  newsArticleJsonLd,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo/structured-data";
import { SITE } from "@/lib/site";

/**
 * เทสต์ JSON-LD (structured data)
 *
 * ตรวจ payload ที่ประกอบจริง + กันถอยหลังไม่ให้หน้าแรก/หน้า news ขาด JSON-LD อีก
 */

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

function recordOf(value: unknown): Record<string, unknown> {
  assert.equal(typeof value, "object");
  assert.ok(value !== null);
  return value as Record<string, unknown>;
}

test("structured-data: absoluteUrlOf ต่อโดเมน canonical และไม่แตะ URL เต็ม", () => {
  assert.equal(absoluteUrlOf("/th/news/148172"), `${SITE.url}/th/news/148172`);
  assert.equal(absoluteUrlOf("  /media/abc  "), `${SITE.url}/media/abc`);
  assert.equal(absoluteUrlOf("media/abc"), `${SITE.url}/media/abc`);
  assert.equal(absoluteUrlOf("https://example.com/a.jpg"), "https://example.com/a.jpg");
  assert.equal(absoluteUrlOf(""), SITE.url);
});

test("structured-data: Organization ใส่เฉพาะช่องที่มีข้อมูล และ sameAs ตัดค่าว่าง", () => {
  const full = organizationJsonLd({
    name: " ไวไว ",
    legalName: "บริษัท โรงงานผลิตภัณฑ์อาหารไทย จำกัด",
    address: "42/1 นครปฐม",
    phone: "02-811-5101-6",
    email: "info@example.com",
    socials: ["https://facebook.com/waiwai", "  ", "https://youtube.com/@waiwai"],
  });
  assert.equal(full["@type"], "Organization");
  assert.equal(full["name"], "ไวไว");
  assert.equal(full["legalName"], "บริษัท โรงงานผลิตภัณฑ์อาหารไทย จำกัด");
  assert.equal(full["url"], SITE.url);
  assert.deepEqual(full["sameAs"], ["https://facebook.com/waiwai", "https://youtube.com/@waiwai"]);
  const address = recordOf(full["address"]);
  assert.equal(address["@type"], "PostalAddress");
  assert.equal(address["addressCountry"], "TH");

  const empty = organizationJsonLd({
    name: "ไวไว",
    legalName: "",
    address: "",
    phone: "",
    email: "",
    socials: [],
  });
  assert.equal("legalName" in empty, false);
  assert.equal("address" in empty, false);
  assert.equal("telephone" in empty, false);
  assert.equal("email" in empty, false);
  assert.equal("sameAs" in empty, false);
});

test("structured-data: WebSite แยก inLanguage ตามภาษา", () => {
  assert.equal(websiteJsonLd({ siteName: "ไวไว", locale: "th" })["inLanguage"], "th-TH");
  assert.equal(websiteJsonLd({ siteName: "Wai Wai", locale: "en" })["inLanguage"], "en");
  assert.equal(websiteJsonLd({ siteName: " ไวไว ", locale: "th" })["name"], "ไวไว");
});

test("structured-data: BreadcrumbList เรียง position ใหม่ ตัดชื่อว่าง และไม่ใส่ item ให้หน้าปัจจุบัน", () => {
  const json = breadcrumbListJsonLd([
    { name: "หน้าแรก", path: "/th" },
    { name: "ข่าวสาร", path: "/th/news" },
    { name: "ข่าวทดสอบ", path: "" },
    { name: "   ", path: "/th/ignored" },
  ]);

  assert.equal(json["@type"], "BreadcrumbList");
  const items = json["itemListElement"];
  assert.ok(Array.isArray(items));
  assert.equal(items.length, 3);
  assert.deepEqual(recordOf(items[0]), {
    "@type": "ListItem",
    position: 1,
    name: "หน้าแรก",
    item: `${SITE.url}/th`,
  });
  const last = recordOf(items[2]);
  assert.equal(last["position"], 3);
  assert.equal(last["name"], "ข่าวทดสอบ");
  assert.equal("item" in last, false);
});

test("structured-data: NewsArticle ครบช่อง + แปลงเวลาไทยเป็น ISO", () => {
  const json = newsArticleJsonLd({
    headline: "ข่าวทดสอบ",
    description: "คำโปรย",
    path: "/th/news/148172",
    imagePath: "/media/Abcdefgh1234",
    publishedLocal: "2026-12-17T09:30",
    language: "th",
    publisherName: "ไวไว",
    publisherLogoPath: "/brand/logo-navbar-2026.png",
  });

  assert.equal(json["@type"], "NewsArticle");
  assert.equal(json["headline"], "ข่าวทดสอบ");
  assert.equal(json["description"], "คำโปรย");
  assert.deepEqual(json["image"], [`${SITE.url}/media/Abcdefgh1234`]);
  assert.equal(json["datePublished"], "2026-12-17T09:30:00+07:00");
  assert.equal(json["dateModified"], "2026-12-17T09:30:00+07:00");
  assert.equal(json["inLanguage"], "th-TH");
  assert.equal(json["url"], `${SITE.url}/th/news/148172`);
  assert.deepEqual(json["mainEntityOfPage"], { "@type": "WebPage", "@id": `${SITE.url}/th/news/148172` });
  const publisher = recordOf(json["publisher"]);
  assert.equal(publisher["name"], "ไวไว");
  assert.equal(recordOf(publisher["logo"])["url"], `${SITE.url}/brand/logo-navbar-2026.png`);
});

test("structured-data: NewsArticle ไม่มีภาพ/วันที่ ต้องไม่ใส่คีย์ว่าง", () => {
  const json = newsArticleJsonLd({
    headline: "ข่าวไม่มีภาพ",
    description: "",
    path: "/en/news/1",
    imagePath: null,
    publishedLocal: null,
    language: "en",
    publisherName: "Wai Wai",
    publisherLogoPath: "",
  });
  assert.equal("description" in json, false);
  assert.equal("image" in json, false);
  assert.equal("datePublished" in json, false);
  assert.equal("dateModified" in json, false);
  assert.equal(json["inLanguage"], "en");
  assert.equal("logo" in recordOf(json["publisher"]), false);
});

test("structured-data: หน้าแรกต้องมี Organization ในเส้นทาง live document + Breadcrumb/NewsArticle ถูกเรียกใช้จริง", () => {
  const home = readFileSync(path.join(ROOT, "app/[lang]/page.tsx"), "utf8");
  assert.ok(
    /<JsonLd kind="organization"[^>]*\/>\s*<HomeBlockPage/.test(home),
    "หน้าแรกโหมด live document ต้องมี JsonLd Organization/WebSite ก่อน HomeBlockPage",
  );

  const breadcrumb = readFileSync(path.join(ROOT, "features/shell/ui/breadcrumb.tsx"), "utf8");
  assert.ok(breadcrumb.includes('import { JsonLd }'), "Breadcrumb ต้อง import JsonLd");
  assert.ok(breadcrumb.includes('<JsonLd kind="breadcrumb"'), "Breadcrumb ต้องออก BreadcrumbList JSON-LD");

  const news = readFileSync(path.join(ROOT, "app/[lang]/news/[id]/page.tsx"), "utf8");
  assert.ok(news.includes('kind="newsArticle"'), "หน้าข่าวต้องออก NewsArticle JSON-LD");
});

test("structured-data: หน้า live-block 4 หน้ามี BreadcrumbBar ในเส้นทาง live document (ได้ BreadcrumbList ตรงกับ UI)", () => {
  const files = [
    "app/[lang]/about/page.tsx",
    "app/[lang]/about/certifications/page.tsx",
    "app/[lang]/about/executives/page.tsx",
    "app/[lang]/contact/page.tsx",
  ];

  for (const file of files) {
    const source = readFileSync(path.join(ROOT, file), "utf8");
    assert.ok(source.includes("<BreadcrumbBar"), `${file}: ต้องมี BreadcrumbBar`);
    const liveBranch = source.indexOf("if (liveDocument !== null)");
    assert.ok(liveBranch >= 0, `${file}: ต้องมีเส้นทาง live document`);
    assert.ok(liveBranch < source.indexOf("<BreadcrumbBar"), `${file}: BreadcrumbBar ต้องอยู่ในเส้นทาง live document`);
  }

  const breadcrumb = readFileSync(path.join(ROOT, "features/shell/ui/breadcrumb.tsx"), "utf8");
  assert.ok(breadcrumb.includes("export function BreadcrumbBar"), "ต้องมี BreadcrumbBar สำหรับหน้า live-block");
  assert.ok(breadcrumb.includes("container-site"), "BreadcrumbBar ต้องจัดระยะด้วย container-site");
});
