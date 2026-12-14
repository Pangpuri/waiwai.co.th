import type { LocalizedValue } from "@/lib/content/types";
import {
  THEME_PALETTE_SLOTS,
  isThemeTextColor,
  isThemeTextSize,
  themeTextColorClass,
  themeTextSizeClass,
  themePaletteOptions,
  type SiteThemeId,
  type ThemePaletteSlot,
  type ThemeTextColor,
  type ThemeTextSize,
} from "@/lib/chrome/theme";

/**
 * ข้อความหัวหน้าหน้าเนื้อหา (eyebrow / title / intro) — **ตรรกะล้วน ไม่มี Next/DB**
 *
 * ใช้ร่วมกันหลายหน้า:
 *   · `/products` → คีย์ `products-page-copy`
 *   · `/recipes` → คีย์ `recipes-page-copy`
 *   · `/news` → คีย์ `news-page-copy`
 *
 * ⚠️ แยกจากชั้นโหลด/บันทึก (`lib/page-copy/store.ts`) เพื่อให้
 *    · client component ใช้ชนิดได้โดยไม่ดึงโค้ดเซิร์ฟเวอร์
 *    · เทสต์รันด้วย `node --test` โดยไม่ต้องมี Next runtime
 */

export const MAX_PAGE_COPY_EYEBROW = 80;
export const MAX_PAGE_COPY_TITLE = 120;
export const MAX_PAGE_COPY_INTRO = 600;

/** พื้นของหัวหน้า — พาเลตต์ 6 ตำแหน่งของธีมปัจจุบันหรือ special option (ไม่รับ hex) */
export type PageHeaderBackground =
  | "subtle"
  | "cream"
  | "white"
  | "ink"
  | "brand"
  | ThemePaletteSlot
  | "theme"
  | "none";

export const DEFAULT_PAGE_HEADER_BACKGROUND: PageHeaderBackground = "subtle";

export const PAGE_HEADER_BACKGROUNDS: readonly {
  readonly value: PageHeaderBackground;
  readonly label: string;
  readonly swatchClass: string;
}[] = [
  { value: "subtle", label: "ครีมเทา (ค่าเดิม)", swatchClass: "site-color-swatch-subtle" },
  { value: "cream", label: "ครีม", swatchClass: "site-color-swatch-cream" },
  { value: "white", label: "ขาว", swatchClass: "site-color-swatch-white" },
  { value: "ink", label: "ดำ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-ink" },
  { value: "brand", label: "แดงแบรนด์ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-brand" },
  { value: "theme", label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
  { value: "none", label: "โปร่ง (ใช้พื้นหลังหน้า)", swatchClass: "site-color-swatch-none" },
];

export function pageHeaderBackgroundChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "ink" as const, label: "ดำ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-ink" },
    { value: "theme" as const, label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
    { value: "none" as const, label: "โปร่ง (ใช้พื้นหลังหน้า)", swatchClass: "site-color-swatch-none" },
  ];
}

export function textSurfaceForPageHeader(background: PageHeaderBackground) {
  if (background === "none") return null;
  if (background === "ink") return "ink";
  if (background === "theme") return "theme";
  if (background === "palette-1" || background === "palette-2" || background === "palette-3" ||
    background === "palette-4" || background === "palette-5" || background === "palette-6") return background;
  if (background === "brand") return "palette-1";
  if (background === "cream") return "palette-4";
  if (background === "white") return "palette-6";
  return "palette-5";
}

export type PageHeaderStyle = {
  readonly sectionClass: string;
  readonly eyebrowClass: string;
  readonly titleClass: string;
  readonly introClass: string;
  readonly dotClass: string;
};

/**
 * แปลงพื้นหัวหน้า → คลาสของส่วนหัว
 *
 * ⚠️ ทุกคลาสเป็น token ของธีม (ผ่าน check:dark) · พื้นเข้มสลับตัวอักษรเป็น on-brand
 * ⇒ เลือก "ดำ" แล้วหัวหน้าคงเป็นดำทั้ง light/dark และข้อความยังอ่านออก
 */
function paletteHeaderStyle(slot: ThemePaletteSlot): PageHeaderStyle {
  const className = `site-theme-${slot}`;
  return {
    sectionClass: `border-b border-line ${className}`,
    eyebrowClass: "text-accent",
    titleClass: "text-fg",
    introClass: "text-fg-muted",
    dotClass: className,
  };
}

const PAGE_HEADER_STYLES: Readonly<Record<PageHeaderBackground, PageHeaderStyle>> = {
  subtle: {
    sectionClass: "border-b border-line site-theme-palette-5",
    eyebrowClass: "text-accent",
    titleClass: "text-fg",
    introClass: "text-fg-muted",
    dotClass: "bg-brand-red",
  },
  cream: {
    sectionClass: "border-b border-line site-theme-palette-4",
    eyebrowClass: "text-accent",
    titleClass: "text-fg",
    introClass: "text-fg-muted",
    dotClass: "bg-brand-red",
  },
  white: {
    sectionClass: "border-b border-line site-theme-palette-6",
    eyebrowClass: "text-accent",
    titleClass: "text-fg",
    introClass: "text-fg-muted",
    dotClass: "bg-brand-red",
  },
  ink: {
    sectionClass: "border-b border-on-brand/20 site-color-ink",
    eyebrowClass: "text-brand-yellow",
    titleClass: "text-on-brand",
    introClass: "text-on-brand/85",
    dotClass: "bg-brand-yellow",
  },
  brand: {
    sectionClass: "border-b border-on-brand/20 site-theme-palette-1",
    eyebrowClass: "text-on-brand",
    titleClass: "text-on-brand",
    introClass: "text-on-brand/85",
    dotClass: "bg-brand-yellow",
  },
  theme: {
    sectionClass: "border-b border-on-brand/20 site-theme-surface",
    eyebrowClass: "text-on-brand",
    titleClass: "text-on-brand",
    introClass: "text-on-brand/85",
    dotClass: "site-theme-accent",
  },
  none: {
    sectionClass: "border-b border-line",
    eyebrowClass: "text-accent",
    titleClass: "text-fg",
    introClass: "text-fg-muted",
    dotClass: "bg-brand-red",
  },
  "palette-1": paletteHeaderStyle("palette-1"),
  "palette-2": paletteHeaderStyle("palette-2"),
  "palette-3": paletteHeaderStyle("palette-3"),
  "palette-4": paletteHeaderStyle("palette-4"),
  "palette-5": paletteHeaderStyle("palette-5"),
  "palette-6": paletteHeaderStyle("palette-6"),
};

export function pageHeaderStyle(
  background: PageHeaderBackground,
  textColor: ThemeTextColor = "auto",
  textSize: ThemeTextSize = "md",
): PageHeaderStyle {
  const style = PAGE_HEADER_STYLES[background];
  return {
    ...style,
    sectionClass: `${style.sectionClass} ${themeTextColorClass(textColor)} ${themeTextSizeClass(textSize)}`,
  };
}

function isPageHeaderBackground(value: unknown): value is PageHeaderBackground {
  return value === "subtle" || value === "cream" || value === "white" || value === "ink" || value === "brand" ||
    (THEME_PALETTE_SLOTS as readonly unknown[]).includes(value) || value === "theme" || value === "none";
}

export type PageCopy = {
  readonly eyebrow: LocalizedValue;
  readonly title: LocalizedValue;
  readonly intro: LocalizedValue;
  /** สีพื้นส่วนหัว — ค่าเริ่มต้นคือครีมเทาเดิม (ข้อมูลเก่าที่ไม่มีคีย์นี้ยังอ่านได้) */
  readonly background: PageHeaderBackground;
  readonly textColor?: ThemeTextColor;
  readonly textSize?: ThemeTextSize;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function readLocalized(value: unknown, max: number): LocalizedValue {
  const record = isRecord(value) ? value : {};
  return {
    th: readText(record["th"], max),
    en: readText(record["en"], max),
  };
}

/** แปลง JSON จาก DB/ฟอร์ม — คืน null เมื่อรูปทรงไม่ใช่ออบเจ็กต์ */
export function parsePageCopy(raw: unknown): PageCopy | null {
  if (!isRecord(raw)) return null;
  return {
    eyebrow: readLocalized(raw["eyebrow"], MAX_PAGE_COPY_EYEBROW),
    title: readLocalized(raw["title"], MAX_PAGE_COPY_TITLE),
    intro: readLocalized(raw["intro"], MAX_PAGE_COPY_INTRO),
    background: isPageHeaderBackground(raw["background"]) ? raw["background"] : DEFAULT_PAGE_HEADER_BACKGROUND,
    textColor: isThemeTextColor(raw["textColor"]) ? raw["textColor"] : "auto",
    textSize: isThemeTextSize(raw["textSize"]) ? raw["textSize"] : "md",
  };
}

/** เติมช่องว่างด้วยข้อความเดิม (ใช้ทั้งหน้าเว็บและหน้าจอแก้ไข) */
export function withPageCopyFallback(copy: PageCopy, fallback: PageCopy): PageCopy {
  const pick = (value: string, fallbackValue: string): string => (value.trim() === "" ? fallbackValue : value);
  return {
    eyebrow: {
      th: pick(copy.eyebrow.th, fallback.eyebrow.th),
      en: pick(copy.eyebrow.en, fallback.eyebrow.en),
    },
    title: {
      th: pick(copy.title.th, fallback.title.th),
      en: pick(copy.title.en, fallback.title.en),
    },
    intro: {
      th: pick(copy.intro.th, fallback.intro.th),
      en: pick(copy.intro.en, fallback.intro.en),
    },
    background: copy.background,
    textColor: copy.textColor ?? fallback.textColor ?? "auto",
    textSize: copy.textSize ?? fallback.textSize ?? "md",
  };
}

/** ค่าเริ่มต้นของหน้าเมื่อยังไม่เคยตั้งค่า — ใช้ข้อความจากพจนานุกรมของภาษานั้น */
export function defaultPageCopy(eyebrow: string, title: string, intro: string): PageCopy {
  return {
    eyebrow: { th: eyebrow, en: eyebrow },
    title: { th: title, en: title },
    intro: { th: intro, en: intro },
    background: DEFAULT_PAGE_HEADER_BACKGROUND,
    textColor: "auto",
    textSize: "md",
  };
}
