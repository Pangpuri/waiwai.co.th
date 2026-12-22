import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { buildBlockTemplate, blockCoverageGaps, hasBlockTemplate } from "@/lib/blocks/templates";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { documentErrorsOf, validateDocument } from "@/lib/blocks/validate";
import type { BlockDocument } from "@/lib/blocks/types";
import { compactFooterLinks, resolveFooterView } from "@/lib/chrome/footer-view";
import { ensureFooterPageLinks, parseFooterConfig, validateFooterConfig, footerErrorsOf, defaultFooterConfig, FOOTER_PAGE_KEY } from "@/lib/chrome/footer";
import { PUBLISH_GOES_LIVE_PAGES } from "@/lib/blocks/live-scope";
import { FOOTER_PAGE_IDS, FOOTER_PAGE_PATHS } from "@/lib/pages/footer-pages";
import { defaultPages, EMPTY_PAGE_SEO, type PageRecord } from "@/lib/pages/model";
import { MENU_HIDDEN_INDEXABLE_PAGE_IDS, PAGE_PATHS, isKnownPagePath, isPreviewablePage } from "@/lib/pages/paths";
import { FOOTER_COLUMNS } from "@/features/shell/nav";
import { buildSitemapEntries } from "@/lib/site-settings/sitemap";
import { LOCALES } from "@/lib/i18n/config";
import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";
import { LEGACY_REDIRECTS } from "@/lib/routing/redirects";
import { metaDescriptionOf } from "@/lib/seo/meta-description";
import { SITE } from "@/lib/site";

const ROOT = path.resolve(import.meta.dirname, "..");

function sourceOf(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

function templateOf(page: string): BlockDocument {
  const template = buildBlockTemplate(page);
  assert.ok(template !== null, `${page}: ต้องมีเทมเพลต`);
  return template;
}

const THEME_AWARE_BACKGROUNDS = new Set([
  "theme",
  "palette-1",
  "palette-2",
  "palette-3",
  "palette-4",
  "palette-5",
  "palette-6",
]);

test("footer pages: ทะเบียนหน้า/พาธ/พรีวิว/เผยแพร่ขึ้นเว็บ ครบทั้ง 3 หน้า", () => {
  for (const id of FOOTER_PAGE_IDS) {
    assert.equal(PAGE_PATHS[id], FOOTER_PAGE_PATHS[id], `${id}: พาธต้องมาจากทะเบียนกลาง`);
    assert.equal(isKnownPagePath(id), true);
    assert.equal(isPreviewablePage(id), true, `${id}: ต้องพรีวิวได้`);
    assert.equal(hasBlockTemplate(id), true, `${id}: ต้องมีเทมเพลต`);
    assert.deepEqual([...blockCoverageGaps(id)], [], `${id}: เนื้อหาทั้งหมดเป็นบล็อก`);
    assert.ok((PUBLISH_GOES_LIVE_PAGES as readonly string[]).includes(id), `${id}: กดเผยแพร่แล้วต้องขึ้นเว็บ`);
    assert.ok(MENU_HIDDEN_INDEXABLE_PAGE_IDS.includes(id), `${id}: ซ่อนจากเมนูแต่ต้องอยู่ใน sitemap`);
  }
  assert.ok(!LEGACY_REDIRECTS.some((rule) => rule.from === "/about/awards"), "/about/awards ต้องมีหน้าจริงแล้ว (ไม่มี redirect)");
});

test("footer pages: เทมเพลตทั้ง 3 ผ่าน parser + validator และใช้สีตามธีม", () => {
  for (const id of FOOTER_PAGE_IDS) {
    const template = templateOf(id);
    const parsed = parseBlockDocument(id, template);
    assert.ok(parsed.ok, `${id}: ${parsed.ok ? "" : parsed.problems.join(", ")}`);
    if (!parsed.ok) continue;
    assert.deepEqual(documentErrorsOf(validateDocument(parsed.document)), [], `${id}: validator ต้องไม่มี error`);
    assert.equal(parsed.document.page, id);
    assert.ok(parsed.document.blocks.length > 0);

    for (const block of parsed.document.blocks) {
      const background = block.style.background;
      if (background === "none") continue;
      assert.ok(
        THEME_AWARE_BACKGROUNDS.has(background),
        `${id}/${block.id}: ต้องใช้พื้นตามธีม (palette-*/theme) ไม่ใช่สีตายตัว — ได้ ${background}`,
      );
    }
    assert.ok(
      parsed.document.blocks.some((block) => block.style.background !== "none"),
      `${id}: ต้องมีบล็อกที่ใช้สีธีมอย่างน้อย 1 บล็อก`,
    );
  }
});

test("awards: ใช้รางวัล/ใบรับรองจากประวัติบริษัทเดิม ไม่แต่งใหม่", () => {
  const template = templateOf("awards");
  const cards = template.blocks.filter((block) => block.type === "cards");
  assert.equal(cards.length, 2, "ต้องมีกลุ่มรางวัล + กลุ่มใบรับรอง");

  const awardTitles = Object.values(th.about.awards.items).map((item) => item.title);
  const certTitles = Object.values(th.about.awards.certificates).map((item) => item.title);
  const allCardTitles = cards.flatMap((block) => (block.type === "cards" ? block.items.map((card) => card.title.th) : []));
  for (const title of [...awardTitles, ...certTitles]) {
    assert.ok(allCardTitles.includes(title), `ต้องมี "${title}" จากประวัติบริษัทเดิม`);
  }
  assert.ok(
    template.blocks.some((block) => block.type === "cta" && block.href === "/about/certifications"),
    "ต้องมีลิงก์ไปหน้าใบรับรองมาตรฐาน",
  );
});

test("faq: ครอบคลุมการสมัครงาน + การติดต่อ/แจ้งเรื่อง และเนื้อหาตรงกับหน้า careers/contact", () => {
  const template = templateOf("faq");
  const cards = template.blocks.filter((block) => block.type === "cards");
  const titles = cards.flatMap((block) => (block.type === "cards" ? block.items.map((card) => card.title.th) : []));
  const bodies = cards.flatMap((block) => (block.type === "cards" ? block.items.map((card) => card.body.th) : []));
  const bodiesEn = cards.flatMap((block) => (block.type === "cards" ? block.items.map((card) => card.body.en) : []));

  /* 4 คำถามการสมัครงาน + 5 คำถามการติดต่อ + 2 การ์ดลิงก์ไปหน้าอื่น = 11 การ์ด */
  assert.equal(titles.length, 11, "ต้องมีคำถามครบทั้งสองหมวด + การ์ดลิงก์หน้าที่เกี่ยวข้อง");
  for (const item of [...Object.values(th.footerPages.faq.careersItems), ...Object.values(th.footerPages.faq.contactItems)]) {
    assert.ok(titles.includes(item.question), `ต้องมีคำถาม "${item.question}"`);
  }

  /* ข้อเท็จจริงสำคัญต้องไม่หลุด */
  assert.ok(bodies.some((body) => body.includes("PDF, DOC, DOCX, TXT, JPG") && body.includes("5 MB") && body.includes("3 ไฟล์")));
  assert.ok(bodies.some((body) => body.includes("hrd@waiwai.co.th")), "ต้องมีอีเมลฝ่ายบุคคล");
  assert.ok(bodies.some((body) => body.includes("02-811-5101-6")));
  assert.ok(bodies.some((body) => body.includes("JPG, PNG และ PDF")));

  /* รายการหัวข้อ "เรื่องที่ติดต่อ" ต้องตรงกับ dropdown จริงทั้ง TH/EN */
  const contactTopicsAnswer = bodies.find((body) => body.includes("Quick Terrace")) ?? "";
  for (const label of Object.values(th.contactPage.topics)) {
    assert.ok(contactTopicsAnswer.includes(label), `หัวข้อติดต่อ "${label}" ต้องตรงกับหน้า contact`);
  }
  const contactTopicsAnswerEn = bodiesEn.find((body) => body.includes("Quick Terrace")) ?? "";
  for (const label of Object.values(en.contactPage.topics)) {
    assert.ok(contactTopicsAnswerEn.includes(label), `EN topic "${label}" ต้องตรงกับหน้า contact`);
  }

  /* ลิงก์ไปหน้าที่เกี่ยวข้อง (แก้ได้ในบล็อก) */
  const channelHrefs = cards.flatMap((block) => (block.type === "cards" ? block.items.map((card) => card.href) : []));
  assert.ok(channelHrefs.includes("/careers"));
  assert.ok(channelHrefs.includes("/contact"));
});

test("pr: เน้นข่าวล่าสุด + ผลิตภัณฑ์ไวไว ว้าว (WOW) และใช้ภาพจริงจากฐานข้อมูล", () => {
  const template = templateOf("pr");
  const news = template.blocks.find((block) => block.type === "newsShowcase");
  const products = template.blocks.find((block) => block.type === "productShowcase");
  assert.ok(news !== undefined && news.type === "newsShowcase", "ต้องมีบล็อกข่าวล่าสุด (ภาพข่าวจาก DB)");
  assert.ok(products !== undefined && products.type === "productShowcase", "ต้องมีบล็อกผลิตภัณฑ์ WOW");
  if (products !== undefined && products.type === "productShowcase") {
    assert.ok(products.featuredProductIds.length >= 3, "ต้องเลือกสินค้า WOW อย่างน้อย 3 รายการ");
    assert.ok(products.featuredProductIds.every((id) => id.startsWith("p")), "id สินค้าต้องเป็น id จากฐานข้อมูล");
    assert.ok(products.categoryIds.includes("instant-noodles"));
  }
  assert.ok(template.blocks.some((block) => block.type === "cta" && block.href === "/contact"));
});

test("footer: ค่าเริ่มต้น + ตัวเติมลิงก์ให้ footer ที่บันทึกไว้ (idempotent) และมีในเมนูลัดมือถือ", () => {
  const hrefsOf = (columnId: string): readonly string[] =>
    FOOTER_COLUMNS.find((column) => column.id === columnId)?.links.map((link) => link.path) ?? [];
  assert.ok(hrefsOf("company").includes("/about/awards"));
  assert.ok(hrefsOf("products").includes("/pr"));
  assert.ok(hrefsOf("support").includes("/faq"));
  assert.ok(!hrefsOf("support").some((href) => href === "/faq" && false));

  const labels = {
    awards: { th: th.footer.links.awards, en: en.footer.links.awards },
    faq: { th: th.footer.links.faq, en: en.footer.links.faq },
    pr: { th: th.footer.links.pr, en: en.footer.links.pr },
  };
  const defaults = defaultFooterConfig(th);
  const upgraded = ensureFooterPageLinks(defaults, labels);
  assert.deepEqual(upgraded, defaults, "ค่าเริ่มต้นมีลิงก์ครบแล้ว ⇒ ไม่เปลี่ยนอะไร");
  assert.deepEqual(footerErrorsOf(validateFooterConfig(upgraded)), []);

  /* จำลอง footer production เดิม (ยังไม่มี รางวัล/PR/FAQ) */
  const legacy = {
    ...defaults,
    groups: defaults.groups.map((group) => ({
      ...group,
      links: group.links.filter((link) => link.href !== "/about/awards" && link.href !== "/pr" && link.href !== "/faq"),
    })),
  };
  const filled = ensureFooterPageLinks(legacy, labels);
  const allHrefs = filled.groups.flatMap((group) => group.links.map((link) => link.href));
  assert.ok(allHrefs.includes("/about/awards"));
  assert.ok(allHrefs.includes("/pr"));
  assert.ok(allHrefs.includes("/faq"));
  assert.deepEqual(ensureFooterPageLinks(filled, labels), filled, "รันซ้ำต้องไม่เพิ่มซ้ำ");

  /* ค่าใน DB ที่เป็น JSON ต้องผ่าน parse + validate หลังเติม */
  const parsed = parseFooterConfig(JSON.parse(JSON.stringify(filled)) as unknown, th);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(footerErrorsOf(validateFooterConfig(parsed.config)), []);

  /* footer มือถือ (ลิงก์ลัด) ต้องเห็น รางวัล / PR / FAQ */
  const view = resolveFooterView(null, "th", th, {
    columns: [
      { id: "company", title: "Company", links: [{ id: "about", label: "About", href: "/th/about" }] },
    ],
    socials: [],
    contact: { address: "", phone: "", email: "" },
  });
  assert.ok(compactFooterLinks(view).some((link) => link.href === "/th/about"));
  const defaultView = resolveFooterView(null, "th", th, {
    columns: [
      {
        id: "company",
        title: th.footer.companyColumn,
        links: [
          { id: "about", label: th.footer.links.about, href: "/th/about" },
          { id: "awards", label: th.footer.links.awards, href: "/th/about/awards" },
        ],
      },
      { id: "products", title: th.footer.productsColumn, links: [{ id: "pr", label: th.footer.links.pr, href: "/th/pr" }] },
      { id: "support", title: th.footer.supportColumn, links: [{ id: "faq", label: th.footer.links.faq, href: "/th/faq" }] },
    ],
    socials: [],
    contact: { address: "", phone: "", email: "" },
  });
  const quick = compactFooterLinks(defaultView).map((link) => link.href);
  assert.ok(quick.includes("/th/about/awards"));
  assert.ok(quick.includes("/th/pr"));
  assert.ok(quick.includes("/th/faq"));
});

test("sitemap + meta: 3 หน้าอยู่ใน sitemap และคำอธิบาย 25–160 ตัวอักษร", () => {
  const footerRecords: readonly PageRecord[] = FOOTER_PAGE_IDS.map((id, index) => ({
    id,
    nameTh: th.footerPages[id].title,
    nameEn: en.footerPages[id].title,
    menuOrder: 100 + index * 10,
    inMenu: false,
    editor: "blocks",
    seo: EMPTY_PAGE_SEO,
  }));
  const entries = buildSitemapEntries({ siteUrl: SITE.url, pages: [...defaultPages(th), ...footerRecords], locales: LOCALES });
  for (const id of FOOTER_PAGE_IDS) {
    const pathValue = FOOTER_PAGE_PATHS[id];
    assert.ok(entries.some((entry) => entry.url === `${SITE.url}/th${pathValue}`), `${id}: ต้องอยู่ใน sitemap (TH)`);
    assert.ok(entries.some((entry) => entry.url === `${SITE.url}/en${pathValue}`), `${id}: ต้องอยู่ใน sitemap (EN)`);
  }

  for (const locale of [th, en]) {
    for (const id of FOOTER_PAGE_IDS) {
      const meta = locale.footerPages[id].meta;
      const description = metaDescriptionOf(meta.description);
      assert.ok(Array.from(description).length >= 25 && Array.from(description).length <= 160, `${id}: meta description ต้องอยู่ในช่วง 25–160`);
      assert.ok(meta.title.length <= 70, `${id}: meta title ต้องไม่เกิน 70`);
    }
  }
});

test("routes: ทั้ง 3 หน้ามีไฟล์ route จริงและใช้ตัวเรนเดอร์กลาง FooterBlockPage", () => {
  const routes: Readonly<Record<string, string>> = {
    awards: "app/[lang]/about/awards/page.tsx",
    faq: "app/[lang]/faq/page.tsx",
    pr: "app/[lang]/pr/page.tsx",
  };
  for (const id of FOOTER_PAGE_IDS) {
    const file = routes[id] ?? "";
    assert.ok(file !== "", `${id}: ต้องประกาศไฟล์ route`);
    assert.ok(existsSync(path.join(ROOT, file)), `${id}: ต้องมีไฟล์ ${file}`);
    const source = sourceOf(file);
    assert.ok(source.includes("<FooterBlockPage"), `${id}: ต้องใช้ FooterBlockPage`);
    assert.ok(source.includes(`loadPageSeo("${id}")`), `${id}: ต้องอ่าน SEO override ของหน้านี้`);
    assert.ok(source.includes("metaDescriptionOf("), `${id}: ต้องคุมความยาว meta description`);
  }
  assert.ok(existsSync(path.join(ROOT, "features/footer-pages/ui/footer-block-page.tsx")));
  assert.equal(FOOTER_PAGE_KEY, "chrome-footer");
});
