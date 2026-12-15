import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  CHROME_PRESET_KINDS,
  chromePresetCounts,
  chromePresetPageKey,
  chromePresetPreview,
  defaultChromePresetPayload,
  parseChromePresetPayload,
  validateChromePresetConfig,
} from "@/lib/chrome/presets";
import {
  CHRISTMAS_PALETTE,
  FOREST_GOLD_PALETTE,
  THEME_DIM_LEVELS,
  THEME_PAGE_KEY,
  defaultThemeConfig,
  isThemeDimLevel,
  legacyDimLevelOf,
  parseThemeConfig,
} from "@/lib/chrome/theme";
import { CHROME_PARTS, PREVIEW_PART_OF, isPreviewPart } from "@/lib/chrome/workspace-url";
import { th } from "@/lib/i18n/messages/th";
import { parseMourningConfig } from "@/lib/mourning/config";

/**
 * “สีธีมเว็บ” แยกจากป้ายประกาศ — คุมสัญญาสำคัญ:
 * - 3 ระดับ + ปิด · สีจืด (saturate) ไม่ใช่ grayscale
 * - ข้อมูลเก่าจาก mourning ยังอ่านได้
 * - ส่วนกลาง/พรีวิว/พรีเซ็ตรู้จัก theme ครบ
 */

test("site theme: ค่าเริ่มต้น = off · มี 3 ระดับจริง", () => {
  assert.deepEqual(defaultThemeConfig(), { dimLevel: "off", siteTheme: "brand" });
  assert.deepEqual(
    THEME_DIM_LEVELS.map((entry) => entry.value),
    ["off", "soft", "medium", "strong"],
  );
  assert.equal(isThemeDimLevel("strong"), true);
  assert.equal(isThemeDimLevel("grayscale"), false);
});

test("site theme: parse รับค่าที่ถูกต้อง · ค่าแปลกถูกปฏิเสธ · ไม่มีคีย์ = off", () => {
  for (const level of ["off", "soft", "medium", "strong"] as const) {
    const parsed = parseThemeConfig({ dimLevel: level, siteTheme: "christmas" });
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.config.dimLevel, level);
      assert.equal(parsed.config.siteTheme, "christmas");
    }
  }

  const empty = parseThemeConfig({});
  assert.equal(empty.ok, true);
  if (empty.ok) {
    assert.equal(empty.config.dimLevel, "off");
    assert.equal(empty.config.siteTheme, "brand");
  }

  assert.equal(parseThemeConfig({ dimLevel: "yes" }).ok, false);
  assert.equal(parseThemeConfig(null).ok, false);
});

test("site theme: ค่า legacy จากป้ายประกาศเดิมยังไม่หาย", () => {
  assert.equal(legacyDimLevelOf({ dimLevel: "strong" }), "strong");
  assert.equal(legacyDimLevelOf({ dimSite: true }), "medium");
  assert.equal(legacyDimLevelOf({ dimSite: false }), null);
  assert.equal(legacyDimLevelOf({}), null);
});

test("site theme: mourning ไม่เก็บ dimLevel อีกต่อไป (ย้ายไป theme แล้ว)", () => {
  const parsed = parseMourningConfig({ dimLevel: "strong" }, th);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal("dimLevel" in parsed.config, false);
});

test("site theme: layout ใช้ค่าจาก theme + overlay ยังไม่บังการกด", () => {
  const layout = readFileSync("app/[lang]/layout.tsx", "utf8");
  assert.ok(layout.includes("loadThemeConfig"), "layout ต้องโหลดสีธีมเว็บ");
  assert.ok(layout.includes('data-site-theme={themeConfig.siteTheme}'), "layout ต้องติด site theme");
  assert.ok(
    layout.includes('data-site-dim={themeConfig.dimLevel === "off" ? undefined : themeConfig.dimLevel}'),
    "layout ต้องติดธงระดับจาก theme",
  );
  assert.ok(layout.includes('data-site-dim-overlay=""'), "layout ต้องมี overlay กลาง");

  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(css.includes("[data-site-dim-overlay]"));
  assert.ok(css.includes("pointer-events: none"), "overlay ต้องไม่บังการกด");
  assert.ok(css.includes("backdrop-filter: saturate("), "ต้องลดความสดของสี ไม่ใช่ขาวดำ");
  assert.equal(css.includes("grayscale("), false, "ห้ามใช้ grayscale ทั้งเว็บ");
  assert.ok(css.includes('html[data-site-dim="soft"] [data-site-dim-overlay]'));
  assert.ok(css.includes('html[data-site-dim="strong"] [data-site-dim-overlay]'));
  assert.ok(css.includes("z-index: 55"));
});

test("christmas theme: มี 6 สีและเชื่อม chrome/header/block/page copy", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(css.includes('html:not(.dark)[data-site-theme="christmas"]'), "ธีมคริสต์มาสต้องทำงานเฉพาะโหมดสว่าง");
  assert.equal(CHRISTMAS_PALETTE.length, 6);
  assert.deepEqual(
    CHRISTMAS_PALETTE.map((entry) => entry.label),
    ["เขียว", "เขียวอ่อน", "แดง", "แดงอ่อน", "ครีม", "ขาว"],
  );
  assert.ok(css.includes("--block-theme-surface: var(--christmas-green);"));
  assert.ok(css.includes(".site-theme-surface"), "chrome/header ต้องใช้คลาสตามธีม");
  assert.ok(css.includes("--theme-palette-3-bg: var(--palette-base-yellow);"), "slot 3 ของธีมแบรนด์ต้องเป็นเหลือง");
  assert.ok(css.includes("--theme-palette-5-bg: var(--christmas-cream);"), "slot 5 ของคริสต์มาสต้องเป็นครีม");
  assert.ok(css.includes("--theme-palette-4-bg: var(--forest-gold-gold-light);"), "slot 4 ของ Forest & Gold ต้องเป็นทองอ่อน");
  assert.ok(css.includes(".site-palette-swatch-red { background-color: var(--palette-base-red);"), "ชาร์ทแบรนด์ต้องไม่เปลี่ยนตามธีม");
  assert.ok(css.includes(".site-palette-swatch-brand { background-color: var(--palette-base-red-light);"), "แดงอ่อนในชาร์ทแบรนด์ต้องคงที่");
  assert.ok(css.includes(".site-palette-swatch-cream { background-color: var(--palette-base-cream);"), "ครีมในชาร์ทแบรนด์ต้องคงที่");
  assert.equal((css.match(/--theme-palette-1-bg:/g) ?? []).length, 3, "แต่ละธีมต้องกำหนด slot 1 ของตัวเอง");
  assert.ok(css.includes(".site-theme-palette-1 { --theme-palette-slot-bg: var(--theme-palette-1-bg);"));
  assert.ok(css.includes(".block-palette-cream { background-color: var(--site-palette-cream-bg);"));

  const navbar = readFileSync("lib/chrome/navbar.ts", "utf8");
  const footer = readFileSync("lib/chrome/footer.ts", "utf8");
  const pageCopy = readFileSync("lib/page-copy/model.ts", "utf8");
  assert.match(navbar, /value: "theme", label: "ตามธีมเว็บ", swatchClass:/);
  assert.match(footer, /value: "theme", label: "ตามธีมเว็บ", swatchClass:/);
  assert.match(pageCopy, /value: "theme", label: "ตามธีมเว็บ", swatchClass:/);
});

test("color controls: dropdown แสดงสวอตช์และใช้ค่าที่เลือกกับ editor/preview เดิม", () => {
  const swatch = readFileSync("features/admin/ui/color-swatch-select.tsx", "utf8");
  assert.ok(swatch.includes("option.swatchClass"), "แต่ละตัวเลือกต้องแสดง swatch class");
  assert.ok(swatch.includes("aria-pressed={option.value === selectedValue}"), "ตัวเลือกที่เลือกต้องประกาศสถานะให้เทคโนโลยีช่วยเหลือ");
  assert.ok(swatch.includes('name === undefined ? null : <input type="hidden"'), "ค่าฟอร์มเดิมต้องถูก submit");

  const blockBuilder = readFileSync("features/admin/ui/block-builder.tsx", "utf8");
  const navbarEditor = readFileSync("features/admin/ui/navbar-editor.tsx", "utf8");
  const footerEditor = readFileSync("features/admin/ui/footer-editor.tsx", "utf8");
  const pageCopyForm = readFileSync("features/admin/ui/page-copy-form.tsx", "utf8");
  const productsPageCopyForm = readFileSync("features/admin/ui/products-page-copy-form.tsx", "utf8");
  const adminLayout = readFileSync("app/admin/layout.tsx", "utf8");
  const themeProvider = readFileSync("features/admin/ui/site-theme-provider.tsx", "utf8");
  const css = readFileSync("app/globals.css", "utf8");

  for (const editor of [blockBuilder, navbarEditor, footerEditor, pageCopyForm, productsPageCopyForm]) {
    assert.ok(editor.includes("ColorSwatchSelect"), "ทุกจุดเลือกสีต้องใช้ dropdown swatch กลาง");
  }
  assert.ok(adminLayout.includes('data-site-theme={themeConfig.siteTheme}'), "หน้าแก้ไขต้องเริ่มจากธีมที่โหลดไว้");
  assert.ok(themeProvider.includes("document.documentElement.dataset.siteTheme = themeConfig.siteTheme"), "เปลี่ยนธีมแล้ว swatch ต้องเปลี่ยนสีทันที");
  assert.ok(css.includes(".site-theme-palette-1 { --theme-palette-slot-bg:"), "สวอตช์ของ dropdown ต้องอ่านสีจาก slot ปัจจุบัน");
  assert.ok(css.includes(".site-palette-swatch-cream { background-color: var(--palette-base-cream);"), "ชาร์ทแบรนด์เดิมต้องคงสีอ้างอิงเดิม");
  assert.ok(blockBuilder.includes("setBlockStyle(document, block.id"), "บล็อกต้องส่งสีที่เลือกเข้า document preview");
  assert.ok(navbarEditor.includes('type: "waiwai:navbar", config'), "navbar ต้องส่ง config สดเข้า preview");
  assert.ok(footerEditor.includes('type: "waiwai:footer", config'), "footer ต้องส่ง config สดเข้า preview");
});

test("Forest & Gold: มี 6 สีองค์กรและเชื่อม theme bridge/preset/preview", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(css.includes('html:not(.dark)[data-site-theme="forest-gold"]'), "Forest & Gold ต้องทำงานเฉพาะโหมดสว่าง");
  assert.equal(FOREST_GOLD_PALETTE.length, 6);
  assert.deepEqual(
    FOREST_GOLD_PALETTE.map((entry) => entry.label),
    ["เขียวป่า", "เขียวเข้ม", "ทองแชมเปญ", "ทองอ่อน", "ครีม", "ขาว"],
  );
  assert.ok(css.includes("--forest-gold-green: #174b3a"));
  assert.ok(css.includes("--forest-gold-green-deep: #0f3328"));
  assert.ok(css.includes("--forest-gold-gold: #c7a45a"));
  assert.ok(css.includes("--forest-gold-gold-light: #e8d7a6"));
  assert.ok(css.includes("--forest-gold-cream: #f7f1e6"));
  assert.ok(css.includes("--forest-gold-white: #ffffff"));
  assert.ok(css.includes("--block-theme-surface: var(--forest-gold-green);"));

  const parsed = parseThemeConfig({ dimLevel: "soft", siteTheme: "forest-gold" });
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.config.siteTheme, "forest-gold");

  const preset = parseChromePresetPayload("theme", { dimLevel: "medium", siteTheme: "forest-gold" }, th);
  assert.deepEqual(preset, { kind: "theme", config: { dimLevel: "medium", siteTheme: "forest-gold" } });
  if (preset !== null) {
    assert.ok(chromePresetPreview(preset).some((entry) => entry.label === "Forest & Gold"));
  }
});

test("seasonal palettes: โหมดมืดไม่รับ override สีของธีมเทศกาล", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.doesNotMatch(
    css,
    /(?:\.dark html|html\.dark)\[data-site-theme="(?:christmas|forest-gold)"\]/,
    "โหมดมืดต้องไม่ override tokens ด้วยสีธีมเทศกาล",
  );
  assert.ok(css.includes("--surface: #1c1811;"), "โหมดมืดต้องคงพื้นผิวมาตรฐาน");
  assert.ok(css.includes("--fg: #f8f3e6;"), "โหมดมืดต้องคงสีตัวอักษรมาตรฐาน");
});

test("christmas theme: ตัวแก้ส่งสดเข้า iframe พรีวิวและ iframe เปลี่ยน attribute/theme/overlay", () => {
  const editor = readFileSync("features/admin/ui/theme-editor.tsx", "utf8");
  const workspace = readFileSync("features/admin/ui/chrome-workspace.tsx", "utf8");
  const frame = readFileSync("features/blocks/ui/preview-frame.tsx", "utf8");

  assert.ok(editor.includes('type: "waiwai:theme"'), "ThemeEditor ต้องส่งค่าแก้สด");
  assert.ok(workspace.includes("THEME_MESSAGE"), "workspace ต้องรับ/ส่งต่อ theme");
  assert.ok(workspace.includes("liveTheme"), "workspace ต้องเก็บค่าธีมล่าสุดเพื่อส่งซ้ำ");
  assert.ok(frame.includes('root.setAttribute("data-site-theme"'), "iframe ต้องแก้ธีมทั้งหน้า");
  assert.ok(frame.includes('setAttribute("data-site-dim"'), "iframe ต้องแก้ระดับซีดสด");
  assert.ok(frame.includes('querySelector("[data-site-dim-overlay]")'), "iframe ต้องเพิ่ม/ลบ overlay");
  assert.ok(frame.includes("THEME_MESSAGE"), "PreviewFrame ต้องรับธีมจากหน้าหลังบ้าน");
});

test("site theme: มีแท็บของตัวเองในส่วนกลาง + พรีวิวโหมด theme", () => {
  assert.ok((CHROME_PARTS as readonly string[]).includes("theme"));
  assert.equal(PREVIEW_PART_OF.theme, "theme");
  assert.equal(isPreviewPart("theme"), true);

  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(css.includes('html[data-preview-parts="theme"] [data-mourning-notice]'), "พรีวิว theme ต้องซ่อนป้ายประกาศ");

  const workspace = readFileSync("features/admin/ui/chrome-workspace.tsx", "utf8");
  assert.ok(workspace.includes('{ key: "theme", label: strings.partTheme }'));
  assert.ok(workspace.includes('{part === "theme" ? themeEditor : null}'));
});

test("site theme: พรีเซ็ต kind theme ครบวงจร (หน้าเว็บ/แยกคีย์/ตรวจ/ตัวอย่าง)", () => {
  assert.ok((CHROME_PRESET_KINDS as readonly string[]).includes("theme"));
  assert.equal(chromePresetPageKey("theme"), THEME_PAGE_KEY);

  const fallback = defaultChromePresetPayload("theme", th);
  assert.deepEqual(fallback, { kind: "theme", config: { dimLevel: "off", siteTheme: "brand" } });

  const parsed = parseChromePresetPayload("theme", { dimLevel: "medium", siteTheme: "christmas" }, th);
  assert.deepEqual(parsed, { kind: "theme", config: { dimLevel: "medium", siteTheme: "christmas" } });
  if (parsed === null) throw new Error("theme preset ต้อง parse ได้");
  assert.deepEqual(validateChromePresetConfig(parsed), []);
  assert.deepEqual(chromePresetCounts(parsed), { primary: 0, secondary: 0, enabled: null });
  assert.deepEqual(chromePresetPreview(parsed), [
    { group: null, label: "คริสต์มาส", value: "christmas" },
    { group: null, label: "ซีดปานกลาง", value: "medium" },
  ]);
});
