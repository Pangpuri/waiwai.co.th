import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { BASE_PALETTE } from "@/lib/blocks/palette";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { blockBackgroundChoices, shellClass } from "@/lib/blocks/style";
import { BLOCK_THEME_CLASSES, BLOCK_THEME_VARIABLES } from "@/lib/blocks/theme-colors";
import { BLOCK_BACKGROUNDS, CTA_TONES, DEFAULT_BLOCK_STYLE, createBlock } from "@/lib/blocks/types";
import { THEME_PALETTE_SLOTS, themePaletteOptions } from "@/lib/chrome/theme";

/**
 * สะพานสีบล็อก → ธีมเว็บ (รอบ 378)
 *
 * รอบนี้ **ยังไม่เพิ่มสี** — เพียงทำให้ตัวเลือก `theme` ของบล็อกชี้ไปที่ variable/คลาสกลาง
 * เพื่อให้ธีมเทศกาลในอนาคต override ที่ `--block-theme-*` แล้วบล็อกเปลี่ยนตามได้ทั้งชุด
 */

const CSS = readFileSync("app/globals.css", "utf8");

test("block theme bridge: variable/คลาสกลางถูกประกาศครบใน globals.css", () => {
  for (const name of Object.values(BLOCK_THEME_VARIABLES)) {
    assert.ok(CSS.includes(`${name}:`), `ต้องประกาศ ${name}`);
  }
  for (const className of Object.values(BLOCK_THEME_CLASSES)) {
    assert.ok(CSS.includes(`.${className} {`), `ต้องมีคลาส .${className}`);
  }
});

test("product surfaces: โลโก้และพื้นที่แสดงสินค้าตามพาเลตต์ และกลับเป็นพื้นผิวมืดใน dark mode", () => {
  assert.ok(CSS.includes("--block-theme-product-media: var(--surface-raised);"));
  assert.ok(CSS.includes("--block-theme-product-section: var(--bg-subtle);"));
  assert.ok(CSS.includes("--block-theme-product-media: var(--christmas-green-light);"));
  assert.ok(CSS.includes("--block-theme-product-section: var(--christmas-green-light);"));
  assert.ok(CSS.includes("--block-theme-product-media: var(--forest-gold-gold-light);"));
  assert.ok(CSS.includes("--block-theme-product-section: var(--forest-gold-gold-light);"));
  assert.equal((CSS.match(/--block-theme-product-media: var\(--surface-raised\);/g) ?? []).length, 3);
  assert.equal((CSS.match(/--block-theme-product-section: var\(--bg-subtle\);/g) ?? []).length, 3);
  assert.ok(CSS.includes(".block-theme-product-media {"));
  assert.ok(CSS.includes(".block-theme-product-section {"));

  for (const [path, className] of [
    ["features/products/ui/category-card.tsx", "block-theme-product-media"],
    ["features/home/ui/products-showcase.tsx", "block-theme-product-media"],
    ["features/products/ui/product-list.tsx", "block-theme-product-section"],
    ["features/products/ui/product-market-tabs.tsx", "block-theme-product-section"],
    ["app/[lang]/products/[slug]/page.tsx", "block-theme-product-media"],
  ] as const) {
    assert.ok(readFileSync(path, "utf8").includes(className), `${path} must use ${className}`);
  }
});

test("block theme bridge: ค่าเริ่มต้น alias โทเคนเดิม (ยังไม่เพิ่มสี)", () => {
  assert.ok(CSS.includes("--block-theme-surface: var(--surface);"));
  assert.ok(CSS.includes("--block-theme-raised: var(--surface-raised);"));
  assert.ok(CSS.includes("--block-theme-card: var(--bg-cream);"));
  assert.ok(CSS.includes("--block-theme-accent: var(--accent);"));
  assert.ok(CSS.includes("--block-theme-accent-surface: var(--brand-red);"));
  assert.ok(CSS.includes("--block-theme-muted-text: var(--fg-muted);"));
});

test("block theme bridge: ตัวเลือก theme ถูก parse และคงค่าไว้ทุกจุด", () => {
  const heading = {
    ...createBlock("heading", "h1"),
    style: { ...DEFAULT_BLOCK_STYLE, background: "theme" as const },
  };
  const cta = { ...createBlock("cta", "c1"), tone: "theme" as const };
  const market = { ...createBlock("marketplaceLinks", "m1"), cardTone: "theme" as const };

  const parsed = parseBlockDocument("home", { page: "home", blocks: [heading, cta, market] });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.document.blocks[0]?.style.background, "theme");
  const parsedCta = parsed.document.blocks[1];
  assert.ok(parsedCta?.type === "cta");
  if (parsedCta?.type === "cta") assert.equal(parsedCta.tone, "theme");
  const parsedMarket = parsed.document.blocks[2];
  assert.ok(parsedMarket?.type === "marketplaceLinks");
  if (parsedMarket?.type === "marketplaceLinks") assert.equal(parsedMarket.cardTone, "theme");
});

test("block theme bridge: CTA มีตัวเลือก theme และตัวเรนเดอร์ใช้คลาสกลาง", () => {
  assert.ok(CTA_TONES.includes("theme"));
  const renderer = readFileSync("features/blocks/block-renderer.tsx", "utf8");
  assert.ok(renderer.includes("BLOCK_THEME_CLASSES.raised"));
});

test("base palette: เรียงตามเจ้าของ (แดง/แดงอ่อน/เหลือง/ครีม/เทา/ขาว)", () => {
  assert.deepEqual(
    BASE_PALETTE.map((entry) => entry.id),
    ["red", "brand", "yellow", "cream", "subtle", "white"],
  );
  assert.deepEqual(
    BASE_PALETTE.map((entry) => entry.label),
    ["แดง", "แดงอ่อน", "เหลือง", "ครีม", "เทา", "ขาว"],
  );
});

test("base palette: ตัวเลือกในบล็อกตรงกับชาร์ทเป๊ะ", () => {
  assert.ok(THEME_PALETTE_SLOTS.every((slot) => BLOCK_BACKGROUNDS.includes(slot)));
  for (const siteTheme of ["brand", "christmas", "forest-gold"] as const) {
    const options = blockBackgroundChoices(siteTheme);
    assert.deepEqual(options.slice(1, 7), themePaletteOptions(siteTheme));
    assert.deepEqual(options.map((entry) => entry.value), ["none", ...THEME_PALETTE_SLOTS, "theme"]);
  }
});

test("base palette: คลาสพื้นบล็อกตรงกับชาร์ท + แดง/เหลืองสลับสีข้อความ", () => {
  for (const entry of BASE_PALETTE) {
    const classes = shellClass({ ...DEFAULT_BLOCK_STYLE, background: entry.id });
    assert.ok(classes.includes(entry.blockClass), `${entry.id}: ต้องได้คลาส ${entry.blockClass}`);
  }
  assert.ok(CSS.includes(".block-palette-red :where(.text-fg, .text-fg-muted)"));
  assert.ok(CSS.includes(".block-palette-yellow :where(.text-fg, .text-fg-muted)"));
});

test("base palette: เมนูสีธีมเว็บแสดงชาร์ทจากแหล่งเดียว", () => {
  const editor = readFileSync("features/admin/ui/theme-editor.tsx", "utf8");
  assert.ok(editor.includes("BASE_PALETTE.map"), "ชาร์ทต้องมาจาก BASE_PALETTE");
  assert.ok(editor.includes("themePaletteTitle"));
});
