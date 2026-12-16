import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { buildFooterColumns, buildHeaderCta, buildPrimaryNav } from "@/features/shell/nav";
import { defaultFooterConfig } from "@/lib/chrome/footer";
import { resolveFooterView } from "@/lib/chrome/footer-view";
import { defaultNavbarConfig, navbarButtonClassName } from "@/lib/chrome/navbar";
import { resolveNavbarView } from "@/lib/chrome/navbar-view";
import { th } from "@/lib/i18n/messages/th";
import { SITE } from "@/lib/site";

/**
 * เทสต์ "ตัวอักษรบนพื้นแบรนด์ต้องไม่จม" (รอบที่ 313)
 *
 * 🐞 เคสจริงจากเจ้าของ: *"ส่วนของแดงแบรนด์ ตัวอักษรจม เพราะอักษรเป็นสีดำ"*
 * - ดำ `--fg` (#17161a) บนแดง `--brand-red` (#e60012) = **3.75:1** ⇒ ไม่ผ่าน AA (4.5:1)
 * - ขาว `--on-brand` บนแดง = **4.80:1** ⇒ ผ่าน AA
 *
 * เทสต์ชุดนี้ล็อก 3 อย่าง:
 *  1. token ต้องผ่าน AA จริง (คำนวณจากค่าใน `app/globals.css` — ไม่ hardcode ตัวเลขไว้ในเทสต์)
 *  2. โซนที่พื้นเป็นแดง/ดำ ต้องสลับ "ชุดคลาส" ของลูกให้เป็น on-brand (ไม่ปล่อยให้ใช้ `text-fg`)
 *  3. ปุ่มแบรนด์บนพื้นแดงต้องไม่เป็นแดงบนแดง (ต้องกลับด้านเป็นปุ่มขาว)
 */

const ROOT = process.cwd();
const sourceOf = (relative: string): string => readFileSync(path.join(ROOT, relative), "utf8");

function tokenOf(css: string, name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  assert.ok(match !== null, `ไม่พบ token ${name} ใน app/globals.css`);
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

const CSS = sourceOf("app/globals.css");
const AA_NORMAL_TEXT = 4.5;

test("★ token: ขาว --on-brand บนแดง --brand-red ต้องผ่าน AA (และดำ --fg ต้องไม่ผ่าน = ต้นเหตุเดิม)", () => {
  const brandRed = tokenOf(CSS, "--brand-red");
  const onBrand = tokenOf(CSS, "--on-brand");
  const foreground = tokenOf(CSS, "--fg");

  assert.equal(onBrand, "#ffffff", "ตัวอักษรบนพื้นแบรนด์ต้องเป็นขาวบริสุทธิ์ (4.80:1)");

  const onBrandRatio = contrast(onBrand, brandRed);
  assert.ok(
    onBrandRatio >= AA_NORMAL_TEXT,
    `ขาวบนแดงต้องผ่าน AA — ได้ ${onBrandRatio.toFixed(2)}:1 (ต้องการ ≥ ${AA_NORMAL_TEXT})`,
  );

  const fgRatio = contrast(foreground, brandRed);
  assert.ok(
    fgRatio < AA_NORMAL_TEXT,
    `ยืนยันโจทย์เดิม: ดำบนแดงต้องไม่ผ่าน AA — ได้ ${fgRatio.toFixed(2)}:1`,
  );
});

test("seasonal palettes: สีข้อความบนพื้นอ่อนผ่าน AA และไม่ override โหมดมืด", () => {
  const white = tokenOf(CSS, "--christmas-white");
  const christmasRed = tokenOf(CSS, "--christmas-red");
  const christmasGreenLight = tokenOf(CSS, "--christmas-green-light");
  const christmasRedLight = tokenOf(CSS, "--christmas-red-light");
  const seasonalInk = tokenOf(CSS, "--forest-gold-green-deep");

  assert.ok(contrast(white, christmasRed) >= AA_NORMAL_TEXT, "ตัวอักษรขาวบนแดงคริสต์มาสต้องผ่าน AA");
  assert.ok(contrast(seasonalInk, christmasGreenLight) >= AA_NORMAL_TEXT, "ตัวอักษรเข้มบนเขียวอ่อนต้องผ่าน AA");
  assert.ok(contrast(seasonalInk, christmasRedLight) >= AA_NORMAL_TEXT, "ตัวอักษรเข้มบนแดงอ่อนต้องผ่าน AA");
  assert.ok(contrast(seasonalInk, tokenOf(CSS, "--forest-gold-gold")) >= AA_NORMAL_TEXT, "ตัวอักษรเข้มบนทองต้องผ่าน AA");

  assert.ok(CSS.includes('html:not(.dark)[data-site-theme="christmas"]'), "คริสต์มาสต้องใช้เฉพาะโหมดสว่าง");
  assert.ok(CSS.includes('html:not(.dark)[data-site-theme="forest-gold"]'), "Forest & Gold ต้องใช้เฉพาะโหมดสว่าง");
  assert.doesNotMatch(
    CSS,
    /(?:\.dark html|html\.dark)\[data-site-theme="(?:christmas|forest-gold)"\]/,
    "ธีมเทศกาลต้องไม่ override สีของโหมดมืด",
  );
});

const navbarFallback = () => ({
  links: buildPrimaryNav("th"),
  cta: { href: buildHeaderCta("th").href, label: th.nav[buildHeaderCta("th").labelKey] },
});

const footerFallback = () => ({
  columns: buildFooterColumns("th").map((column) => ({
    id: column.id,
    title: th.footer[column.titleKey],
    links: column.links.map((link) => ({ id: `${column.id}-${link.labelKey}`, label: th.footer.links[link.labelKey], href: link.href })),
  })),
  socials: SITE.social.map((item) => ({ id: item.id, label: item.label, href: item.href })),
  contact: { address: SITE.contact.address, phone: SITE.contact.phone, email: SITE.contact.email },
});

test("navbar: ปุ่มใช้คลาสสีเฉพาะตามพาเลตต์ ไม่ถูกกฎ inherit ของพื้นแถบเมนูทับ", () => {
  const base = defaultNavbarConfig(th);
  const fallback = navbarFallback();

  const view = resolveNavbarView(
    { ...base, background: "brand", logo: { path: "/media/logo", altTh: "โลโก้", altEn: "" } },
    "th",
    th,
    fallback.links,
    fallback.cta,
  );

  assert.equal(view.onDark, true);

  const brandButton = view.buttonsRight[0];
  assert.ok(brandButton !== undefined);
  assert.match(brandButton.className, /nav-button-bg-palette-1/);
  assert.match(brandButton.className, /nav-button-text-auto/);
  assert.doesNotMatch(
    brandButton.className,
    /\b(bg-brand-red|text-on-brand|text-fg|bg-fg)\b/,
    "ห้ามใช้คลาสเดิมที่ถูกกฎ inherit/--fg ของพื้นแถบเมนู override (ต้นเหตุอักษรแดงจมพื้นแดง)",
  );

  const explicit = resolveNavbarView(
    {
      ...base,
      background: "palette-3",
      buttons: base.buttons.map((button) => ({ ...button, background: "palette-3" as const, textColor: "palette-6" as const })),
    },
    "th",
    th,
    fallback.links,
    fallback.cta,
  );
  const explicitButton = explicit.buttonsRight[0];
  assert.ok(explicitButton !== undefined);
  assert.match(explicitButton.className, /nav-button-bg-palette-3/);
  assert.match(explicitButton.className, /nav-button-text-palette-6/);
});

test("navbar: พื้นสว่างยังใช้ปุ่มเริ่มต้น palette-1 + auto (คลาสเฉพาะ)", () => {
  const base = defaultNavbarConfig(th);
  const fallback = navbarFallback();

  const view = resolveNavbarView({ ...base, background: "surface" }, "th", th, fallback.links, fallback.cta);

  assert.equal(view.onDark, false);
  const button = view.buttonsRight[0];
  assert.ok(button !== undefined);
  assert.equal(button.background, "palette-1");
  assert.equal(button.textColor, "auto");
  assert.match(button.className, /nav-button-bg-palette-1/);
  assert.match(button.className, /nav-button-text-auto/);
});

test("★ navbar/footer พื้น 'ดำ': ใช้ token คงที่ (ไม่พลิกเป็นขาวในโหมดมืด) และปุ่มขาวอ่านออก", () => {
  const ink = tokenOf(CSS, "--ink");
  const white = tokenOf(CSS, "--on-brand");

  assert.ok(contrast(white, ink) >= AA_NORMAL_TEXT, `ขาวบนพื้นดำต้องผ่าน AA — ได้ ${contrast(white, ink).toFixed(2)}:1`);
  assert.ok(CSS.includes("--color-ink: var(--ink);"), "ต้องประกาศ --color-ink เพื่อให้ Tailwind สร้าง bg-ink/text-ink");

  /* token ต้องไม่ถูกทับใน .dark — ถ้าทับ พื้นดำจะกลับไปพลิกตามโหมดอีก */
  const darkScope = /\.dark\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
  assert.notEqual(darkScope, "", "ไม่พบบล็อก .dark ใน app/globals.css");
  assert.doesNotMatch(darkScope, /--ink\s*:/, "ห้ามประกาศ --ink ซ้ำใน .dark (ต้องคงค่าดำเดิม)");

  const base = defaultNavbarConfig(th);
  const fallback = navbarFallback();
  const whiteButtons = base.buttons.map((button) => ({ ...button, background: "palette-6" as const, textColor: "auto" as const }));

  const inkNav = resolveNavbarView(
    { ...base, background: "ink", buttons: whiteButtons },
    "th",
    th,
    fallback.links,
    fallback.cta,
  );
  assert.equal(inkNav.onDark, true);
  assert.match(inkNav.headerClass, /site-color-ink/);
  assert.doesNotMatch(inkNav.headerClass, /bg-fg/, "พื้นดำต้องไม่ใช้ --fg (โหมดมืดจะกลายเป็นขาว)");
  assert.match(inkNav.navBarClass, /border-on-brand\/20/);
  assert.equal(inkNav.curveTone, "site-ink", "เนินขอบล่างแถบประกาศต้องดำตาม navbar");

  const inkButton = inkNav.buttonsRight[0];
  assert.ok(inkButton !== undefined);
  assert.match(inkButton.className, /nav-button-bg-palette-6/, "ปุ่มขาวบนพื้นดำใช้คลาสพาเลตต์ตามที่เลือก");
  assert.match(inkButton.className, /nav-button-text-auto/);
  assert.doesNotMatch(inkButton.className, /\b(bg-on-brand|text-ink|text-fg|bg-fg)\b/, "ห้ามใช้คลาสเก่าที่โดน --fg override");
  assert.ok(
    CSS.includes(".nav-button-bg-palette-6 { background-color: var(--theme-palette-6-bg); --nav-button-auto-fg: var(--theme-palette-6-fg);"),
    "ปุ่มสีขาวต้องใช้คู่ bg/fg ของ slot 6 (อ่านออกทั้งสองโหมด)",
  );
  assert.ok(
    CSS.includes(".nav-button-bg-ink { background-color: var(--ink); --nav-button-auto-fg: var(--on-brand);"),
    "ปุ่มดำต้องใช้พื้น ink คงที่ + ตัวอักษร on-brand",
  );

  const inkFooter = resolveFooterView({ ...defaultFooterConfig(th), background: "ink" }, "th", th, footerFallback());
  assert.equal(inkFooter.onDark, true);
  assert.match(inkFooter.footerClass, /site-color-ink/);
  assert.doesNotMatch(inkFooter.footerClass, /bg-fg/, "ท้ายเว็บพื้นดำต้องไม่ใช้ --fg");
  assert.equal(inkFooter.curveTone, "site-ink", "เนินขอบบนต้องดำตาม footer (เดิมเป็นครีมตายตัว)");

  /* edge: พื้นสว่าง + ปุ่มดำที่เลือกเองต้องได้คลาสปุ่มดำ ไม่ใช่ bg-fg */
  const inkButtons = base.buttons.map((button) => ({ ...button, background: "ink" as const, textColor: "auto" as const }));
  const lightNav = resolveNavbarView(
    { ...base, background: "surface", buttons: inkButtons },
    "th",
    th,
    fallback.links,
    fallback.cta,
  );
  assert.doesNotMatch(lightNav.headerClass, /bg-ink/);
  assert.equal(lightNav.curveTone, "site-white");
  assert.match(lightNav.buttonsRight[0]?.className ?? "", /nav-button-bg-ink/);
  assert.match(lightNav.buttonsRight[0]?.className ?? "", /nav-button-text-auto/);
  assert.doesNotMatch(lightNav.buttonsRight[0]?.className ?? "", /\bbg-fg\b/);
});

test("navbar buttons: CSS ครบทุก slot · seasonal override เฉพาะโหมดสว่าง · ไม่ใช้คลาสที่โดน inherit", () => {
  for (const slot of [1, 2, 3, 4, 5, 6] as const) {
    assert.ok(
      CSS.includes(`.nav-button-bg-palette-${slot} { background-color: var(--theme-palette-${slot}-bg); --nav-button-auto-fg: var(--theme-palette-${slot}-fg);`),
      `ต้องมีคลาสพื้นปุ่ม palette-${slot} ที่ไม่ผูกกับ --fg ของแถบเมนู`,
    );
    assert.ok(
      CSS.includes(`.nav-button-text-palette-${slot} { color: var(--nav-button-palette-${slot}); }`),
      `ต้องมีคลาสสีตัวอักษรปุ่ม palette-${slot}`,
    );
    assert.ok(CSS.includes(`--nav-button-palette-${slot}:`), `ต้องมีตัวแปรสีตัวอักษรปุ่ม palette-${slot}`);
  }
  assert.ok(CSS.includes(".nav-button-bg-outline { background-color: transparent; border-color: currentColor; }"));
  assert.ok(CSS.includes(".nav-button-text-auto { color: var(--nav-button-auto-fg, inherit); }"));

  /* สี seasonal ต้องอยู่ใต้ html:not(.dark) เท่านั้น — โหมดมืดไม่รับสีเทศกาล */
  const christmasBlock = /html:not\(\.dark\)\[data-site-theme="christmas"\]\s*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? "";
  const forestBlock = /html:not\(\.dark\)\[data-site-theme="forest-gold"\]\s*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? "";
  assert.match(christmasBlock, /--nav-button-palette-1:\s*var\(--christmas-green\)/);
  assert.match(forestBlock, /--nav-button-palette-1:\s*var\(--forest-gold-green\)/);
  const darkBlock = /\.dark\s*\{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? "";
  assert.doesNotMatch(darkBlock, /--nav-button-palette-/, "โหมดมืดห้าม override สีปุ่มด้วยสี seasonal");
  assert.doesNotMatch(CSS, /html\.dark\[data-site-theme="(?:christmas|forest-gold)"\]\s*\{[^}]*--nav-button-palette-/);

  /* regression: ปุ่มต้องไม่ใช้คลาส text/bg ที่กฎ inherit ของพื้นแถบเมนูยึดไปแล้ว */
  const bugClass = navbarButtonClassName({ background: "palette-3", textColor: "palette-6" });
  assert.match(bugClass, /nav-button-bg-palette-3/);
  assert.match(bugClass, /nav-button-text-palette-6/);
  assert.doesNotMatch(bugClass, /\b(bg-fg|text-bg|text-fg|text-on-brand|bg-brand-red)\b/);
});

test("★ เนินขอบ navbar/footer เปลี่ยนตามพื้นจริง (ไม่ใช่ครีมตายตัว)", () => {
  const navbarBase = defaultNavbarConfig(th);
  const fallback = navbarFallback();
  const navbarTones = [
    ["surface", "site-white"],
    ["cream", "site-cream"],
    ["transparent", "transparent"],
    ["brand", "site-brand"],
    ["ink", "site-ink"],
  ] as const;

  for (const [background, expected] of navbarTones) {
    const view = resolveNavbarView({ ...navbarBase, background }, "th", th, fallback.links, fallback.cta);
    assert.equal(view.curveTone, expected, `navbar '${background}' ต้องได้เนิน '${expected}'`);
  }

  const footerBase = defaultFooterConfig(th);
  const footerTones = [
    ["cream", "site-cream"],
    ["surface", "site-white"],
    ["ink", "site-ink"],
    ["brand", "site-brand"],
  ] as const;

  for (const [background, expected] of footerTones) {
    const view = resolveFooterView({ ...footerBase, background }, "th", th, footerFallback());
    assert.equal(view.curveTone, expected, `footer '${background}' ต้องได้เนิน '${expected}'`);
  }

  /* สายไฟ UI: เนินต้องอ่านจาก view ไม่ใช่ค่าคงที่ */
  assert.ok(
    sourceOf("features/shell/ui/site-footer.tsx").includes('<SectionCurve tone={view.curveTone} edge="top" />'),
    "footer ต้องส่ง curveTone ให้ SectionCurve",
  );
  assert.ok(
    sourceOf("features/shell/ui/site-header.tsx").includes('<SectionCurve tone={view.curveTone} edge="bottom" size="sm" />'),
    "header ต้องส่ง curveTone ให้ SectionCurve",
  );

  /* แหล่งความจริงของคลาสเนิน: ink/brand/transparent ต้องมีจริงใน TONE */
  const curveSource = sourceOf("features/shell/ui/section-curve.tsx");
  assert.ok(curveSource.includes('ink: "bg-ink"'), "เนิน ink ต้องใช้ bg-ink");
  assert.ok(curveSource.includes('brand: "bg-brand-red"'), "เนิน brand ต้องใช้ bg-brand-red");
  assert.ok(curveSource.includes('transparent: "bg-transparent"'), "เนิน transparent ต้องไม่มีสีพื้น");
});

test("footer: พื้น 'แดงแบรนด์' = onDark · พื้นครีม/ขาว = ปกติ", () => {
  const base = defaultFooterConfig(th);
  const fallback = footerFallback();

  assert.equal(resolveFooterView({ ...base, background: "brand" }, "th", th, fallback).onDark, true);
  assert.equal(resolveFooterView({ ...base, background: "ink" }, "th", th, fallback).onDark, true);
  assert.equal(resolveFooterView({ ...base, background: "cream" }, "th", th, fallback).onDark, false);
  assert.equal(resolveFooterView({ ...base, background: "surface" }, "th", th, fallback).onDark, false);
});

test("หน้าจอจริง: ท้ายเว็บสลับสีข้อความ/เส้นคั่นตาม onDark (ไม่ปล่อย text-fg ค้าง)", () => {
  const footer = sourceOf("features/shell/ui/site-footer.tsx");

  assert.ok(footer.includes("const onDark = view.onDark;"), "ต้องอ่าน onDark จาก view");
  assert.ok(footer.includes('onDark ? "text-on-brand" : "text-fg"'), "หัวข้อต้องสลับเป็น on-brand");
  assert.ok(footer.includes('onDark ? "text-on-brand/85" : "text-fg-muted"'), "ข้อความรองต้องสลับเป็น on-brand");
  assert.ok(footer.includes('onDark ? "border-t border-on-brand/25" : "border-t border-line"'), "เส้นคั่นต้องสลับสี");

  /* ห้ามเหลือคลาสสีมืดแบบติดตายในโซนที่ใช้ onDark */
  const hardcoded = footer.match(/className="[^"]*text-fg(?:-muted)?"/g) ?? [];
  assert.deepEqual(hardcoded, [], `ห้ามเหลือ text-fg แบบติดตาย (พบ ${hardcoded.length} จุด)`);
});

test("หัวเว็บ: ส่ง onDark ให้ตัวควบคุมทั้งหมด (สลับภาษา/ธีม/เมนูมือถือ)", () => {
  const header = sourceOf("features/shell/ui/site-header.tsx");

  assert.ok(header.includes("<LangSwitch current={locale} onDark={view.onDark} />"), "LangSwitch ต้องได้ onDark");
  assert.ok(header.includes("onDark={view.onDark}\n              labels={{"), "ThemeToggle ต้องได้ onDark");
  assert.ok(header.includes("onDark={view.onDark}"), "MobileNav ต้องได้ onDark");

  for (const file of ["features/shell/ui/lang-switch.tsx", "features/shell/ui/theme-toggle.tsx", "features/shell/ui/mobile-nav.tsx"]) {
    const source = sourceOf(file);
    assert.ok(source.includes("onDark"), `${file}: ต้องรองรับ onDark`);
    assert.ok(source.includes("on-brand"), `${file}: ต้องมีคลาส on-brand สำหรับพื้นเข้ม`);
  }
});
