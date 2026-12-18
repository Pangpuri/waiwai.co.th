import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  blockCurveTone,
  blockSurfaceClass,
  firstBlockCurveTone,
  firstBlockSurfaceClass,
  shellClass,
  type BlockCurveTone,
} from "@/lib/blocks/style";
import { BLOCK_BACKGROUNDS, DEFAULT_BLOCK_STYLE, type BlockBackground, type BlockStyle } from "@/lib/blocks/types";

/**
 * เทสต์ "เนินโค้งกับแถบ breadcrumb ต้องกลืนกับพื้นของบล็อกแรก" (รอบ 413)
 *
 * 🐞 เคสจริงจากเจ้าของ:
 *  1. หน้าแรกเปลี่ยนบล็อกแรกเป็นสีเข้ม → เห็นเนินขาว/สีพื้นหน้าเว็บคั่นใต้ hero (เพราะเนินใช้ `bg` ตายตัว)
 *  2. `/about` · `/about/certifications` · `/about/executives` · `/contact` → แถบ breadcrumb พื้นขาว
 *     คั่นระหว่างเมนูกับบล็อกแรกที่มีพื้นสี (เพราะ BreadcrumbBar ไม่รู้สีของบล็อกแรก)
 *
 * เทสต์ชุดนี้ล็อก:
 *  - ทุกค่าพื้นหลังของบล็อก → โทนเนิน/คลาสพื้นของบล็อกแรกที่ตรงกับสีจริง
 *  - ไม่มีบล็อก / ยังไม่รู้สไตล์ → ถอยเป็นพื้นหน้าเว็บ (`bg` / `bg-bg`) ไม่พัง
 *  - ย้ายบล็อกแล้วผลลัพธ์เปลี่ยนตามบล็อกแรกจริง
 *  - สายไฟ UI ใช้ค่าที่คำนวณได้ ไม่กลับไปฮาร์ดโค้ด `tone="bg"`
 */

const ROOT = process.cwd();
const sourceOf = (relative: string): string => readFileSync(path.join(ROOT, relative), "utf8");
const CSS = sourceOf("app/globals.css");

const styleWith = (background: BlockBackground, extra: Partial<BlockStyle> = {}): BlockStyle => ({
  ...DEFAULT_BLOCK_STYLE,
  background,
  ...extra,
});

const blockOf = (style: BlockStyle): { readonly style: BlockStyle } => ({ style });

test("★ ทุกพื้นหลังของบล็อกจับคู่โทนเนินที่ใช้สีเดียวกันจริง", () => {
  const expected: Readonly<Record<BlockBackground, BlockCurveTone>> = {
    none: "bg",
    red: "palette-1",
    brand: "palette-2",
    yellow: "palette-3",
    cream: "palette-4",
    subtle: "palette-5",
    white: "palette-6",
    "palette-1": "palette-1",
    "palette-2": "palette-2",
    "palette-3": "palette-3",
    "palette-4": "palette-4",
    "palette-5": "palette-5",
    "palette-6": "palette-6",
    theme: "theme",
  };

  for (const background of BLOCK_BACKGROUNDS) {
    assert.equal(blockCurveTone(background), expected[background], `พื้นหลัง '${background}' ต้องได้โทนเนินที่ถูกต้อง`);
  }
});

test("เนิน palette ใช้ variable เดียวกับพื้นบล็อก (สีไม่เพี้ยนทั้งโหมดสว่าง/ธีมเทศกาล)", () => {
  for (let slot = 1; slot <= 6; slot += 1) {
    assert.ok(
      CSS.includes(`.site-theme-palette-${slot} { --theme-palette-slot-bg: var(--theme-palette-${slot}-bg)`),
      `เนิน palette-${slot} ต้องใช้ --theme-palette-${slot}-bg`,
    );
    assert.ok(
      CSS.includes(`.block-theme-palette-${slot} { background-color: var(--theme-palette-${slot}-bg)`),
      `บล็อก palette-${slot} ต้องใช้ --theme-palette-${slot}-bg`,
    );
  }
  assert.ok(
    CSS.includes("--theme-palette-1-bg: var(--palette-base-red)") &&
      CSS.includes("--site-palette-red-bg: var(--theme-palette-1-bg)"),
    "สีเดิม 'red' ต้อง alias ไปช่อง palette-1 เดียวกับเนิน",
  );
});

test("คลาสพื้นของบล็อกแรกใช้คลาสพื้นชุดเดียวกับ shellClass (มี textColor ตามบล็อก)", () => {
  for (const background of BLOCK_BACKGROUNDS) {
    const style = styleWith(background);
    const surface = blockSurfaceClass(style);
    if (background === "none") {
      assert.ok(surface.startsWith("bg-bg "), "โปร่ง = พื้นหน้าเว็บ bg-bg");
    } else {
      const backgroundClass = shellClass(style).split(" ")[0] ?? "";
      assert.ok(backgroundClass !== "", `ต้องมีคลาสพื้นของ '${background}'`);
      assert.ok(surface.includes(backgroundClass), `'${background}' ต้องใช้คลาส ${backgroundClass}`);
    }
  }

  const explicitText = blockSurfaceClass(styleWith("palette-4", { textColor: "palette-6" }));
  assert.ok(explicitText.includes("block-theme-palette-4"), "ต้องมีคลาสพื้นตามบล็อก");
  assert.ok(explicitText.includes("theme-text-palette-6"), "ต้องส่งสีข้อความที่บล็อกเลือกมาด้วย");
});

test("ขอบของตรรกะ: ไม่มีบล็อก / ยังไม่รู้สไตล์ → พื้นหน้าเว็บ (ไม่ error)", () => {
  assert.equal(blockSurfaceClass(undefined), "bg-bg");
  assert.equal(firstBlockSurfaceClass([]), "bg-bg");
  assert.equal(firstBlockCurveTone([]), "bg");
  assert.equal(blockSurfaceClass(styleWith("none")), "bg-bg theme-text-auto");
});

test("ย้ายบล็อกแล้วสีของเนิน/breadcrumb เปลี่ยนตามบล็อกแรกจริง", () => {
  const blocks = [blockOf(styleWith("subtle")), blockOf(styleWith("red")), blockOf(styleWith("theme"))];

  assert.equal(firstBlockCurveTone(blocks), "palette-5");
  assert.ok(firstBlockSurfaceClass(blocks).includes("block-palette-subtle"));

  const reordered = [blocks[1], blocks[0], blocks[2]].filter((block): block is { readonly style: BlockStyle } => block !== undefined);
  assert.equal(firstBlockCurveTone(reordered), "palette-1");
  assert.ok(firstBlockSurfaceClass(reordered).includes("block-palette-red"));

  const themeFirst = [blocks[2], blocks[0]].filter((block): block is { readonly style: BlockStyle } => block !== undefined);
  assert.equal(firstBlockCurveTone(themeFirst), "theme");
  assert.ok(firstBlockSurfaceClass(themeFirst).includes("block-theme-surface"));
});

test("สายไฟ UI: hero ใช้โทนที่คำนวณได้ + 4 หน้า live-block ส่งพื้นบล็อกแรกให้ BreadcrumbBar", () => {
  const hero = sourceOf("features/home/ui/hero.tsx");
  assert.ok(hero.includes("const curveToneForNext: SectionCurveTone = hasTextBlock ? \"bg\" : curveTone;"), "hero ต้องเลือกโทนตามว่ามีชั้นข้อความหรือไม่");
  assert.ok(hero.includes("<SectionCurve tone={curveToneForNext} edge=\"bottom\" />"), "SectionCurve ต้องใช้โทนที่คำนวณได้");
  assert.ok(!hero.includes("<SectionCurve tone=\"bg\" edge=\"bottom\" />"), "ห้ามกลับไปฮาร์ดโค้ด tone=\"bg\"");

  const homeBlock = sourceOf("features/home/ui/home-block-page.tsx");
  assert.ok(homeBlock.includes("curveTone={firstBlockCurveTone(document.blocks)}"), "HomeBlockPage ต้องส่งโทนของบล็อกแรกเข้า Hero");

  const breadcrumb = sourceOf("features/shell/ui/breadcrumb.tsx");
  assert.ok(breadcrumb.includes("surfaceClassName"), "BreadcrumbBar ต้องรับคลาสพื้นจากผู้เรียก");
  assert.ok(breadcrumb.includes("<div className=\"container-site pt-6\">"), "ข้อความ breadcrumb ยังต้องอยู่ใน container-site");

  const pages = [
    "app/[lang]/about/page.tsx",
    "app/[lang]/about/certifications/page.tsx",
    "app/[lang]/about/executives/page.tsx",
    "app/[lang]/contact/page.tsx",
  ];

  for (const file of pages) {
    const source = sourceOf(file);
    const liveBranch = source.indexOf("if (liveDocument !== null)");
    const wiring = source.indexOf("surfaceClassName={firstBlockSurfaceClass(liveDocument.blocks)}");
    assert.ok(liveBranch >= 0, `${file}: ต้องมีเส้นทาง live document`);
    assert.ok(wiring > liveBranch, `${file}: ต้องส่งพื้นของบล็อกแรกให้ BreadcrumbBar ในเส้นทาง live document`);
  }
});
