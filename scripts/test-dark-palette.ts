import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { stripComments } from "./source-scan.ts";
import { pageHeaderStyle } from "@/lib/page-copy/model";
import { blockSurfaceClass, firstBlockCurveTone, type BlockCurveTone } from "@/lib/blocks/style";
import { BLOCK_BACKGROUNDS, DEFAULT_BLOCK_STYLE, type BlockBackground, type BlockStyle } from "@/lib/blocks/types";
import { THEME_PALETTE_SLOTS } from "@/lib/chrome/theme";

/**
 * เทสต์ "สีพื้น/ตัวอักษร/เส้นของพาเลตต์ต้องเป็นโหมดมืดจริงเมื่อเปิด Dark mode" (รอบ 414)
 *
 * 🐞 เคสจริงจากเจ้าของ: ตั้ง navbar/footer/หัวหน้า/บล็อกแรกเป็นสีเหลือง (palette-3)
 * แล้วเปิดโหมดมืด → ยังเป็นสีเหลืองสว่าง ตัวอักษรไม่ขาว และเส้นขอบสว่างตัดกับพื้น
 *
 * เทสต์ชุดนี้ล็อก:
 *  - มี token เฉดเข้มครบ 6 ช่อง + ตัวอักษร/เส้นกลาง และผ่าน AA ทุกช่อง
 *  - คลาสพื้นทุกตระกูล (site-theme / block-theme / block legacy / chrome alias) ถูก override ใน `.dark`
 *  - override วางก่อน `.theme-text-palette-*` ⇒ สีตัวอักษรที่ผู้ใช้เลือกเองยังชนะ
 *  - ไม่ไป override `--theme-palette-*-bg` (จะทำให้ตัวอักษร palette ในโหมดมืดกลับด้าน)
 *  - คลาสที่ตัวเรนเดอร์จริงใช้ (breadcrumb/หน้า static/หัวหน้า) อยู่ในชุดที่ override
 */

const ROOT = process.cwd();
const CSS = readFileSync(path.join(ROOT, "app/globals.css"), "utf8");

function darkBlockOf(css: string): string {
  const match = /\.dark\s*\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(match !== null, "ไม่พบบล็อก .dark ใน app/globals.css");
  /* ตัดคอมเมนต์ก่อนตรวจ declaration — ใช้ตัวช่วยกลาง ไม่เขียนตัวตัดซ้ำ */
  return stripComments(match[1] ?? "");
}

function hexToken(block: string, name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  assert.ok(match !== null, `ไม่พบ token ${name}`);
  return (match[1] as string).toLowerCase();
}

function luminance(hex: string): number {
  const channels = (hex.replace("#", "").match(/../g) ?? []).map((part) => Number.parseInt(part, 16) / 255);
  const linear = channels.map((value) => (value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)));
  return 0.2126 * (linear[0] as number) + 0.7152 * (linear[1] as number) + 0.0722 * (linear[2] as number);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const RULES = Array.from(CSS.matchAll(/\.dark :where\(([^)]*)\)\s*\{([^}]*)\}/g)).map((match) => ({
  selectors: (match[1] ?? "").split(",").map((item) => item.trim().replace(/^\./, "")),
  body: match[2] ?? "",
}));

function ruleSelectorsFor(slot: number): readonly string[] {
  const token = `var(--dark-palette-${slot}-bg)`;
  const rule = RULES.find((entry) => entry.body.includes(token));
  assert.ok(rule !== undefined, `ไม่พบกฎโหมดมืดของ palette-${slot} (${token})`);
  return rule.selectors;
}

const styleWith = (background: BlockBackground): BlockStyle => ({ ...DEFAULT_BLOCK_STYLE, background });

test("★ โหมดมืด: เฉดพื้น 6 ช่อง + ตัวอักษร/เส้น ผ่านคอนทราสต์ AA ทุกช่อง", () => {
  const dark = darkBlockOf(CSS);
  const fg = hexToken(dark, "--dark-palette-fg");
  const fgMuted = hexToken(dark, "--dark-palette-fg-muted");
  const accent = hexToken(dark, "--accent");

  for (let slot = 1; slot <= 6; slot += 1) {
    const bg = hexToken(dark, `--dark-palette-${slot}-bg`);
    assert.ok(contrast(fg, bg) >= 4.5, `ตัวอักษรหลักบน dark-palette-${slot} ต้องผ่าน AA`);
    assert.ok(contrast(fgMuted, bg) >= 4.5, `ตัวอักษรรองบน dark-palette-${slot} ต้องผ่าน AA`);
    assert.ok(contrast(accent, bg) >= 4.5, `สี accent บน dark-palette-${slot} ต้องผ่าน AA`);
  }
  assert.match(dark, /--dark-palette-line:\s*rgb\(248 243 230 \/ 0\.14\)/, "เส้นต้องเป็นเฉดอ่อนเดียวกันทั้งชุด");
});

test("★ โหมดมืด: คลาสพื้นทุกตระกูลถูก override ครบทั้ง 6 ช่อง", () => {
  const expected: Readonly<Record<number, readonly string[]>> = {
    1: ["site-theme-palette-1", "block-theme-palette-1", "block-palette-red", "site-color-brand", "site-theme-accent"],
    2: ["site-theme-palette-2", "block-theme-palette-2", "block-palette-brand"],
    3: ["site-theme-palette-3", "block-theme-palette-3", "block-palette-yellow", "site-picked-yellow"],
    4: ["site-theme-palette-4", "block-theme-palette-4", "block-palette-cream", "site-color-cream"],
    5: ["site-theme-palette-5", "block-theme-palette-5", "block-palette-subtle", "site-color-subtle"],
    6: [
      "site-theme-palette-6",
      "block-theme-palette-6",
      "block-palette-white",
      "site-picked-white",
      "site-theme-surface",
      "block-theme-surface",
    ],
  };

  for (const [slotKey, classes] of Object.entries(expected)) {
    const selectors = ruleSelectorsFor(Number(slotKey));
    for (const className of classes) {
      assert.ok(selectors.includes(className), `palette-${slotKey}: ต้อง override .${className} ในโหมดมืด`);
    }
  }

  for (const rule of RULES) {
    assert.ok(rule.body.includes("background-color:"), "กฎต้องเปลี่ยนพื้น");
    assert.ok(rule.body.includes("color: var(--dark-palette-fg)"), "กฎต้องเปลี่ยนสีตัวอักษร");
    assert.ok(rule.body.includes("--fg: var(--dark-palette-fg)"), "กฎต้องตั้ง --fg ให้ลูก ๆ ใช้ต่อ");
    assert.ok(rule.body.includes("--fg-muted: var(--dark-palette-fg-muted)"), "กฎต้องตั้ง --fg-muted");
    assert.ok(rule.body.includes("border-color: var(--dark-palette-line)"), "กฎต้องคุมเส้นขอบไม่ให้ตีกับพื้นมืด");
  }
});

test("ขอบและลำดับ CSS: ไม่ override --theme-palette-* ใน .dark และสีตัวอักษรที่เลือกเองยังชนะ", () => {
  const dark = darkBlockOf(CSS);
  assert.doesNotMatch(dark, /--theme-palette-/, "ห้ามแก้ --theme-palette-*-bg/fg ใน .dark (จะกระทบสีตัวอักษร)");

  /* โหมดสว่างต้องไม่เปลี่ยน */
  assert.ok(CSS.includes("--theme-palette-3-bg: var(--palette-base-yellow);"), "สีเหลืองโหมดสว่างต้องคงเดิม");
  assert.ok(CSS.includes("--theme-palette-1-bg: var(--palette-base-red);"), "สีแดงโหมดสว่างต้องคงเดิม");

  const overrideIndex = CSS.indexOf(".dark :where(.site-theme-palette-1");
  const baseIndex = CSS.indexOf(".site-theme-palette-3 { --theme-palette-slot-bg");
  const textIndex = CSS.indexOf(".theme-text-palette-1,");
  assert.ok(overrideIndex > baseIndex, "override โหมดมืดต้องอยู่หลังคลาสพื้นรุ่นเดิม");
  assert.ok(overrideIndex < textIndex, "override โหมดมืดต้องอยู่ก่อน .theme-text-palette-* เพื่อให้สีตัวอักษรที่เลือกเองชนะ");
  assert.ok(
    CSS.indexOf(".theme-text-palette-6 { --theme-text-color: var(--theme-palette-6-bg); }") > overrideIndex,
    "ลำดับต้องทำให้ theme-text-palette ยังมีผลหลังกฎโหมดมืด",
  );
});

test("สีตัวอักษร palette ที่เลือกเองในโหมดมืดต้องสว่าง อ่านออก (ไม่กลายเป็นสีเข้มบนพื้นเข้ม)", () => {
  const expected: Readonly<Record<number, string>> = {
    1: "var(--accent)",
    2: "var(--palette-base-red-light)",
    3: "var(--palette-base-yellow)",
    4: "var(--palette-base-cream)",
    5: "var(--palette-base-subtle)",
    6: "var(--palette-base-white)",
  };
  for (const [slot, token] of Object.entries(expected)) {
    assert.ok(
      CSS.includes(`.dark .theme-text-palette-${slot} { --theme-text-color: ${token}; }`),
      `theme-text-palette-${slot} ต้องมีค่าสีตัวอักษรโหมดมืด (${token})`,
    );
  }
  assert.ok(
    CSS.indexOf(".dark .theme-text-palette-6 {") >
      CSS.indexOf(".theme-text-palette-6 { --theme-text-color: var(--theme-palette-6-bg); }"),
    "กฎสีตัวอักษรโหมดมืดต้องอยู่หลังกฎพื้นฐาน",
  );
});

test("คลาสที่ตัวเรนเดอร์จริงใช้ (breadcrumb · เนิน · หัวหน้า) ถูกคลุมด้วยกฎโหมดมืด", () => {
  for (const background of BLOCK_BACKGROUNDS) {
    const surface = blockSurfaceClass(styleWith(background)).split(" ")[0] ?? "";
    if (background === "none") continue;
    assert.ok(
      RULES.some((rule) => rule.selectors.includes(surface)),
      `คลาสพื้นของบล็อก '${background}' (${surface}) ต้องมี override ในโหมดมืด`,
    );
  }

  for (const background of BLOCK_BACKGROUNDS) {
    const tone: BlockCurveTone = firstBlockCurveTone([{ style: styleWith(background) }]);
    if (tone === "bg") continue;
    const curveClass = tone === "theme" ? "site-theme-surface" : `site-theme-${tone}`;
    assert.ok(
      RULES.some((rule) => rule.selectors.includes(curveClass)),
      `เนินของบล็อก '${background}' (${curveClass}) ต้องเปลี่ยนสีตามโหมดมืด`,
    );
  }

  for (const slot of THEME_PALETTE_SLOTS) {
    const headerClass = pageHeaderStyle(slot).sectionClass;
    assert.ok(headerClass.includes(`site-theme-${slot}`), `หัวหน้าหน้า ${slot} ต้องใช้คลาสพาเลตต์`);
    assert.ok(ruleSelectorsFor(Number(slot.replace("palette-", ""))).includes(`site-theme-${slot}`));
  }
});

test("เส้นของหัวเว็บ/ขีดใต้เมนูในโหมดมืดต้องไม่เป็นเส้นขาวจัดตัดกับพื้นเข้ม", () => {
  const navbar = readFileSync(path.join(ROOT, "lib/chrome/navbar-view.ts"), "utf8");
  assert.ok(
    navbar.includes('nav: "hidden border-t border-on-brand/25 dark:border-on-brand/15 lg:block"'),
    "เส้นบนแถบเมนูต้องลดความสว่างในโหมดมืด",
  );

  const desktopNav = readFileSync(path.join(ROOT, "features/shell/ui/desktop-nav.tsx"), "utf8");
  assert.ok(
    desktopNav.includes("bg-brand-red dark:bg-brand-yellow"),
    "ขีดใต้เมนูที่เลือกต้องเห็นชัดบนพื้นเข้ม (เหลืองในโหมดมืด)",
  );
});
