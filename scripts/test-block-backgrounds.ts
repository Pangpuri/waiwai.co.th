import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { parseBlockDocument } from "@/lib/blocks/parse";
import { blockBackgroundChoices, STYLE_CHOICES, shellClass } from "@/lib/blocks/style";
import { BLOCK_THEME_CLASSES } from "@/lib/blocks/theme-colors";
import { BLOCK_BACKGROUNDS, DEFAULT_BLOCK_STYLE, createBlock, type BlockStyle } from "@/lib/blocks/types";
import { THEME_PALETTE_SLOTS } from "@/lib/chrome/theme";

/**
 * เทสต์ "สีพื้นหลังของบล็อกต้องตรงกับชื่อตัวเลือก" (รอบที่ 314)
 *
 * 🐞 เคสจริงจากเจ้าของ: *"ครีมเป็นครีม เทาเป็นครีม โปร่งเป็นขาว … ขาวเป็นขาว แดงเป็นขาว"*
 * - "เทาอ่อน" ชี้ไปที่ `bg-bg-subtle` (#fdf8e9) ซึ่งเป็น **โทนครีม** (ต่างจากครีมจริงแค่เฉด)
 * - "สีแบรนด์อ่อน" ชี้ไปที่ `bg-surface-raised` (#ffffff) ⇒ **ขาว** (ไม่มีกลิ่นแบรนด์เลย)
 * - ไม่มีตัวเลือก "ขาว" ที่ชัดเจน
 *
 * เทสต์ชุดนี้ล็อก 3 อย่าง:
 *  1. ทุกตัวเลือกต้องได้คลาส **ไม่ซ้ำกัน** (ห้ามมีสองตัวเลือกที่ให้ผลเหมือนกัน)
 *  2. ชื่อตัวเลือกต้องตรงกับคลาสที่ได้ (เทา → เทาจริง · แดงอ่อน → แดงอ่อนจริง · ขาว → ขาว)
 *  3. ตัวอักษร `--fg` บนทุกพื้นต้องผ่าน AA (≥ 4.5:1)
 */

const ROOT = process.cwd();
const sourceOf = (relative: string): string => readFileSync(path.join(ROOT, relative), "utf8");
const CSS = sourceOf("app/globals.css");

function tokenOf(css: string, name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  assert.ok(match !== null, `ไม่พบ token ${name}`);
  return (match[1] as string).toLowerCase();
}

function channels(hex: string): readonly number[] {
  return (hex.replace("#", "").match(/../g) ?? []).map((part) => Number.parseInt(part, 16));
}

function luminance(hex: string): number {
  const linear = channels(hex).map((value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (linear[0] as number) + 0.7152 * (linear[1] as number) + 0.0722 * (linear[2] as number);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** ผสมสีโปร่งใส (opacity) ทับพื้นขาว — ใช้หาค่าสีจริงของ `bg-brand-red/10` บนหน้าเว็บ */
function blendOverWhite(hex: string, alpha: number): string {
  const base = channels(hex);
  const mixed = base.map((value) => Math.round(value * alpha + 255 * (1 - alpha)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

const styleWith = (background: BlockStyle["background"]): BlockStyle => ({ ...DEFAULT_BLOCK_STYLE, background });

test("★ ทุกตัวเลือกพื้นหลังต้องได้คลาสไม่ซ้ำกัน (ต้นเหตุ 'เทา = ครีม' / 'แดง = ขาว')", () => {
  const classes = BLOCK_BACKGROUNDS.map((background) => shellClass(styleWith(background)).trim());
  const nonEmpty = classes.filter((value) => value !== "");

  assert.equal(new Set(classes).size, classes.length, `มีตัวเลือกที่ให้คลาสซ้ำกัน: ${classes.join(" | ")}`);
  assert.equal(new Set(nonEmpty).size, nonEmpty.length, `มีตัวเลือกที่ให้สีเดียวกัน: ${nonEmpty.join(" | ")}`);
});

test("ชื่อตัวเลือกต้องตรงกับสีที่ได้ (แดง/แดงอ่อน/เหลือง/ครีม/เทา/ขาว)", () => {
  /* shellClass รวมระยะห่าง (py-*) มาด้วย ⇒ ตรวจเฉพาะคลาสสี */
  assert.ok(shellClass(styleWith("red")).includes("block-palette-red"), "แดง = แดงแบรนด์");
  assert.ok(shellClass(styleWith("brand")).includes("block-palette-brand"), "แดงอ่อน = คลาสพาเลตต์ที่ปรับตามธีมได้");
  assert.ok(shellClass(styleWith("yellow")).includes("block-palette-yellow"), "เหลือง = เหลืองแบรนด์");
  assert.ok(shellClass(styleWith("cream")).includes("block-palette-cream"), "ครีม = คลาสครีม");
  assert.ok(shellClass(styleWith("subtle")).includes("block-palette-subtle"), "เทา = คลาสเทากลาง");
  assert.ok(shellClass(styleWith("white")).includes("block-palette-white"), "ขาว = คลาสพาเลตต์ที่ปรับตามธีมได้");
  assert.ok(shellClass(styleWith("theme")).includes(BLOCK_THEME_CLASSES.surface), "ตามธีมเว็บ = คลาสกลางของธีม");
  assert.equal(shellClass(styleWith("none")).trim(), "py-10", "โปร่ง = ไม่มีคลาสพื้นหลัง (เหลือแต่ระยะห่าง)");
});

test("ตัวเลือกในหน้าจอ = ค่าที่ระบบรับจริง (ไม่มีตัวเลือกผี/ค่าที่เลือกไม่ได้)", () => {
  const accepted = new Set(BLOCK_BACKGROUNDS);
  for (const siteTheme of ["brand", "christmas", "forest-gold"] as const) {
    const choices = blockBackgroundChoices(siteTheme);
    const values = choices.map((entry) => entry.value);
    assert.deepEqual(values, ["none", ...THEME_PALETTE_SLOTS, "theme"]);
    for (const value of values) assert.ok(accepted.has(value), `${siteTheme}: ${value} ต้อง parse ได้`);
  }
  assert.ok(STYLE_CHOICES.background.some((entry) => entry.value === "none"), "ยังรองรับค่าโปร่ง");
});

test("เทา ≠ ครีม: โทนเทาต้องเป็นกลาง (ค่าสีใกล้กันทั้งสามช่อง) มากกว่าครีม", () => {
  const cream = channels(tokenOf(CSS, "--bg-cream"));
  const neutral = channels(tokenOf(CSS, "--bg-muted"));
  const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);

  assert.ok(spread(cream) > spread(neutral), `ครีมต้องติดโทนอุ่นกว่าเทา — ครีม ${spread(cream)} / เทา ${spread(neutral)}`);
  assert.ok(spread(neutral) <= 10, `เทาต้องใกล้เคียงสีกลาง (spread ≤ 10) — ได้ ${spread(neutral)}`);
});

test("ตัวอักษรบนทุกพื้นของบล็อกต้องผ่าน AA (≥ 4.5:1)", () => {
  const foreground = tokenOf(CSS, "--fg");
  const cases: readonly [string, string, string][] = [
    ["แดง", tokenOf(CSS, "--brand-red"), tokenOf(CSS, "--on-brand")],
    ["แดงอ่อน", blendOverWhite(tokenOf(CSS, "--brand-red"), 0.1), foreground],
    ["เหลือง", tokenOf(CSS, "--brand-yellow"), tokenOf(CSS, "--accent-on-yellow")],
    ["ครีม", tokenOf(CSS, "--bg-cream"), foreground],
    ["เทา", tokenOf(CSS, "--bg-muted"), foreground],
    ["ขาว", "#ffffff", foreground],
    ["ตามธีมเว็บ (ค่าเริ่มต้น = surface)", tokenOf(CSS, "--surface"), foreground],
  ];

  for (const [name, surface, text] of cases) {
    const ratio = contrast(text, surface);
    assert.ok(ratio >= 4.5, `ข้อความบนพื้น ${name} ต้องผ่าน AA — ได้ ${ratio.toFixed(2)}:1`);
  }
});

test("parse: รับค่า 'white' ที่เพิ่มใหม่ได้ และค่าที่ไม่รู้จักถูกปฏิเสธอย่างเปิดเผย", () => {
  const accepted = { ...createBlock("divider", "b1"), style: { ...DEFAULT_BLOCK_STYLE, background: "white" } };
  const okParsed = parseBlockDocument("home", { page: "home", blocks: [accepted] });

  assert.equal(okParsed.ok, true);
  assert.ok(okParsed.ok);
  assert.equal(okParsed.document.blocks[0]?.style.background, "white", "ค่า 'white' ต้องไม่ถูกตีกลับเป็นค่าเริ่มต้น");

  const bogus = { ...createBlock("divider", "b2"), style: { ...DEFAULT_BLOCK_STYLE, background: "ม่วงนีออน" } };
  const rejected = parseBlockDocument("home", { page: "home", blocks: [bogus] });
  assert.equal(rejected.ok, false, "ค่าที่ไม่รู้จักต้องถูกปฏิเสธ (ไม่ใช่ตัดเงียบ ๆ)");
  assert.ok(!rejected.ok);
  assert.ok(
    rejected.problems.some((problem) => problem.includes("style.background")),
    `ต้องบอกช่องที่ผิด (ได้: ${rejected.problems.join(" · ")})`,
  );
});

test("หน้าจอหลังบ้าน: ตัวเลือกพื้นหลังใช้ palette ตามธีมที่เลือก", () => {
  const builder = sourceOf("features/admin/ui/block-builder.tsx");
  assert.ok(builder.includes("blockBackgroundChoices(siteTheme)"), "ต้องสร้างตัวเลือกจากธีมที่กำลังแก้");
  assert.ok(builder.includes("options={backgroundChoices}"), "ตัวเลือกที่สร้างต้องเป็นตัวเลือกใน UI");
  assert.ok(builder.includes("paletteValueForSelection(block.style.background"), "ค่าสีเดิมต้องย้ายไป palette slot");
});
