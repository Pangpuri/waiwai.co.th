import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  LEGACY_PRODUCT_PAGE_IDS,
  LEGACY_REDIRECTS,
  SUPPORTED_LANGS,
  legacyRedirectRules,
  localizedPath,
} from "@/lib/routing/redirects";

/**
 * เทสต์ "URL เก่า → 301" (X2.7 ส่วนที่ 2 · รอบที่ 150)
 *
 * กติกา: ทุกกฎต้องอ้างที่มาได้ · เป็น 301 · ครอบทุกภาษา · ไม่ชนกับเส้นทางที่ยังใช้อยู่
 * และต้องถูกผูกกับ `next.config.ts` จริง (ไม่ใช่ไฟล์ที่ไม่มีใครเรียก)
 */

test("redirects: ทุกกฎเป็น 301 และมีที่มา (ห้ามเดา URL)", () => {
  const rules = legacyRedirectRules();
  assert.ok(rules.length > 0, "ต้องมีกฎอย่างน้อย 1 ข้อ");
  for (const rule of rules) {
    assert.equal(rule.permanent, true, `ต้องเป็น 301: ${rule.source}`);
    assert.ok(rule.source.startsWith("/th/") || rule.source.startsWith("/en/"), "ต้นทางต้องมีภาษา");
    assert.ok(rule.destination.startsWith("/th") || rule.destination.startsWith("/en"), "ปลายทางต้องมีภาษา");
    assert.notEqual(rule.source, rule.destination, "ต้นทางกับปลายทางต้องไม่ซ้ำกัน (จะวนลูป)");
  }
  for (const entry of LEGACY_REDIRECTS) {
    assert.ok(entry.reason.trim().length > 10, `ทุกกฎต้องมีเหตุผล: ${entry.from}`);
  }
});

test("redirects: ครอบทุกภาษา (th/en) ของทุกกฎ", () => {
  const rules = legacyRedirectRules();
  assert.equal(rules.length, LEGACY_REDIRECTS.length * SUPPORTED_LANGS.length, "ต้องมีกฎครบทุกภาษา");
  const sources = rules.map((rule) => rule.source);
  assert.equal(new Set(sources).size, sources.length, "ห้ามมีต้นทางซ้ำ (กฎทับกันจะสับสน)");
  for (const lang of SUPPORTED_LANGS) {
    const first = LEGACY_REDIRECTS[0];
    assert.ok(first !== undefined, "ต้องมีกฎอย่างน้อย 1 ข้อ");
    assert.ok(sources.includes(localizedPath(first.from, lang)), `ต้องมีของภาษา ${lang}`);
  }
});

test("redirects: localizedPath เติมภาษาให้ถูก (รวมหน้าแรก)", () => {
  assert.equal(localizedPath("/where-to-buy", "th"), "/th/where-to-buy");
  assert.equal(localizedPath("/#where-to-buy", "en"), "/en#where-to-buy");
  assert.equal(localizedPath("/", "th"), "/th");
});

test("redirects: ต้องถูกผูกกับ next.config.ts จริง", () => {
  const config = readFileSync("next.config.ts", "utf8");
  assert.ok(config.includes("legacyRedirectRules"), "next.config ต้องใช้รายการจาก lib/routing/redirects");
  assert.ok(/async redirects\(\)/.test(config), "ต้องมี redirects() ใน next.config");
});

test("redirects: URL หน้าเว็บเดิม /pages/<id>-slug ของ 6 หมวดไปหน้าหมวดสินค้าใหม่", () => {
  const rules = legacyRedirectRules();
  const expected: readonly (readonly [string, string])[] = [
    ["40599", "/products/instant-noodles"],
    ["43534", "/products/dried-vermicelli"],
    ["15324", "/products/serda"],
    ["15235", "/products/quick-zabb"],
    ["40513", "/products/noodie"],
    ["15361", "/products/rod-ded"],
  ];

  for (const [sourceId, destination] of expected) {
    for (const lang of SUPPORTED_LANGS) {
      const rule = rules.find((item) => item.source === `/${lang}/pages/:slug(${sourceId}-.*)`);
      assert.ok(rule, `ต้องมีกฎของ ${sourceId} ภาษา ${lang}`);
      assert.equal(rule.destination, `/${lang}${destination}`, `ปลายทางของ ${sourceId} ภาษา ${lang} ต้องเป็นหน้าหมวดสินค้า`);
      assert.equal(rule.permanent, true);
    }
  }
});

test("redirects: /pages/* อื่น ๆ และ /articles/* ของเว็บเดิมต้องไม่ปล่อย 404", () => {
  const rules = legacyRedirectRules();
  for (const lang of SUPPORTED_LANGS) {
    const pagesCatchAll = rules.find((item) => item.source === `/${lang}/pages/:slug*`);
    assert.ok(pagesCatchAll, `ต้องมี catch-all /${lang}/pages/:slug*`);
    assert.equal(pagesCatchAll.destination, `/${lang}`, "หน้าเว็บเดิมที่ไม่รู้จักต้องไปหน้าแรก");

    const articles = rules.find((item) => item.source === `/${lang}/articles/:slug*`);
    assert.ok(articles, `ต้องมีกฎ /${lang}/articles/:slug*`);
    assert.equal(articles.destination, `/${lang}/recipes`, "บทความเมนูอาหารเดิมต้องไปหน้าเมนูอาหาร");
  }

  /* กฎเฉพาะของ 40599 ต้องมาก่อน catch-all (ไม่งั้น /pages/40599-... จะตกไปหน้าแรกแทนหน้าหมวด) */
  const sources = rules.map((item) => item.source);
  assert.ok(
    sources.indexOf("/th/pages/:slug(40599-.*)") < sources.indexOf("/th/pages/:slug*"),
    "กฎ 40599 ต้องอยู่ก่อน catch-all",
  );
});

test("redirects: พาธเว็บเดิมที่ Googlebot ยังเจอ 404 (products/category · เมนูต่อสตริง · /ja/pages)", () => {
  const rules = legacyRedirectRules();
  const expected: readonly (readonly [string, string])[] = [
    ["/products/category/:slug(38554-.*)", "/products/quick-zabb"],
    ["/products/category/:slug*", "/products"],
    ["/products-products-allProducts", "/products"],
    ["/recipes-products-recipes", "/recipes"],
    ["/news-products-news", "/news"],
    ["/careers-company-careers", "/careers"],
    ["/contact-support-contact", "/contact"],
    ["/ja/pages/:slug*", "/"],
    ["/search/:slug*", "/"],
  ];
  for (const [from, to] of expected) {
    for (const lang of SUPPORTED_LANGS) {
      const rule = rules.find((item) => item.source === `/${lang}${from}`);
      assert.ok(rule, `ต้องมีกฎ /${lang}${from}`);
      assert.equal(rule.destination, `/${lang}${to === "/" ? "" : to}`);
    }
  }
});

test("redirects: หน้าเว็บเดิม /pages/<id>-… ของบริษัท ความเป็นส่วนตัว และสินค้าส่งออกไปหน้าถูกต้อง", () => {
  const rules = legacyRedirectRules();
  const expected: readonly (readonly [string, string])[] = [
    ["11561", "/about"],
    ["39625", "/privacy"],
    ["15154", "/products/instant-noodles"],
  ];

  for (const [sourceId, destination] of expected) {
    for (const lang of SUPPORTED_LANGS) {
      const rule = rules.find((item) => item.source === `/${lang}/pages/:slug(${sourceId}-.*)`);
      assert.ok(rule, `ต้องมีกฎของ ${sourceId} ภาษา ${lang}`);
      assert.equal(rule.destination, `/${lang}${destination}`, `ปลายทางของ ${sourceId} ภาษา ${lang}`);
      assert.equal(rule.permanent, true);
    }
  }

  /* ต้องมาก่อน catch-all ไม่งั้น /pages/<id>-… จะตกไปหน้าแรก */
  for (const lang of SUPPORTED_LANGS) {
    const catchAllIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug*`);
    assert.ok(catchAllIndex >= 0, `ต้องมี catch-all ของภาษา ${lang}`);
    for (const [sourceId] of expected) {
      const ruleIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug(${sourceId}-.*)`);
      assert.ok(ruleIndex >= 0 && ruleIndex < catchAllIndex, `กฎ ${sourceId} ภาษา ${lang} ต้องอยู่ก่อน catch-all`);
    }
  }
});

test("redirects: หน้า detail สินค้าเว็บเดิมทุกชิ้น → หน้าหมวดสินค้าที่มีสินค้านั้น", () => {
  const rules = legacyRedirectRules();
  const entries = Object.entries(LEGACY_PRODUCT_PAGE_IDS);
  const totalIds = entries.reduce((sum, [, ids]) => sum + ids.length, 0);
  assert.equal(totalIds, 54, "ต้องครอบคลุมสินค้าในประเทศ 54 ชิ้นจากตาราง product");
  assert.equal(new Set(entries.flatMap(([, ids]) => ids)).size, totalIds, "source_id ต้องไม่ซ้ำกัน");

  for (const [categoryId, ids] of entries) {
    for (const id of ids) {
      for (const lang of SUPPORTED_LANGS) {
        const rule = rules.find((item) => item.source === `/${lang}/pages/:slug(${id}-.*)`);
        assert.ok(rule, `ต้องมีกฎของสินค้า ${id} ภาษา ${lang}`);
        assert.equal(rule.destination, `/${lang}/products/${categoryId}`, `ปลายทางของสินค้า ${id}`);
        assert.equal(rule.permanent, true);
      }
    }
  }

  /* ต้องมาก่อน catch-all */
  for (const lang of SUPPORTED_LANGS) {
    const catchAllIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug*`);
    assert.ok(catchAllIndex >= 0, `ต้องมี catch-all ของภาษา ${lang}`);
    for (const [, ids] of entries) {
      for (const id of ids) {
        const ruleIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug(${id}-.*)`);
        assert.ok(ruleIndex >= 0 && ruleIndex < catchAllIndex, `กฎสินค้า ${id} ภาษา ${lang} ต้องอยู่ก่อน catch-all`);
      }
    }
  }

  /* ตัวอย่างจริงจาก source_url ในตาราง product */
  const sample: readonly (readonly [string, string])[] = [
    ["16473", "dried-vermicelli"],
    ["14704", "instant-noodles"],
    ["19218", "noodie"],
    ["15136", "quick-zabb"],
    ["15369", "rod-ded"],
    ["15263", "serda"],
  ];
  for (const [id, categoryId] of sample) {
    const rule = rules.find((item) => item.source === `/th/pages/:slug(${id}-.*)`);
    assert.equal(rule?.destination, `/th/products/${categoryId}`, `ตัวอย่างสินค้า ${id}`);
  }
});

test("redirects: หน้าคณะผู้บริหารเดิม 30746 → /about/executives และหน้าร่วมงานเดิม 11874 → /careers (มาก่อน catch-all)", () => {
  const rules = legacyRedirectRules();
  const expected: readonly (readonly [string, string])[] = [
    ["30746", "/about/executives"],
    ["11874", "/careers"],
  ];

  for (const [sourceId, destination] of expected) {
    for (const lang of SUPPORTED_LANGS) {
      const rule = rules.find((item) => item.source === `/${lang}/pages/:slug(${sourceId}-.*)`);
      assert.ok(rule, `ต้องมีกฎ ${sourceId} ภาษา ${lang}`);
      assert.equal(rule.destination, `/${lang}${destination}`, `ปลายทางของ ${sourceId} ภาษา ${lang}`);
      assert.equal(rule.permanent, true);

      /* ต้องมาก่อน catch-all /pages/:slug* ไม่งั้นจะตกไปหน้าแรก */
      const catchAllIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug*`);
      const ruleIndex = rules.findIndex((item) => item.source === `/${lang}/pages/:slug(${sourceId}-.*)`);
      assert.ok(catchAllIndex >= 0 && ruleIndex >= 0 && ruleIndex < catchAllIndex, `กฎ ${sourceId} ต้องอยู่ก่อน catch-all`);
    }
  }

  /* ต้องไม่มีกฎที่ลืม prefix /pages (keeps old broken rule from coming back) */
  assert.ok(
    !rules.some((item) => item.source.includes("/30746-") && !item.source.includes("/pages/")),
    "ต้นทางของ 30746 ต้องเป็น /pages/...",
  );
  assert.ok(
    !rules.some((item) => item.source.includes("/11874-") && !item.source.includes("/pages/")),
    "ต้นทางของ 11874 ต้องเป็น /pages/...",
  );
});
