/**
 * “สีธีมเว็บ” (site theme) — แยกจาก “ป้ายประกาศ” โดยเจตนา
 *
 * - ป้ายประกาศ = เนื้อหา/ภาพ/ข้อความของ notice
 * - สีธีม = หน้าตาทั้งเว็บ เช่น ความซีดและพาเลตต์แบรนด์/เทศกาล
 *
 * เก็บที่ `page_document` คีย์ `chrome-theme` (draft/published/history เหมือนส่วนกลางอื่น)
 * ⚠️ ตรรกะล้วน ไม่มี Next/DB — parser/validator ใช้ทั้งหน้าเว็บและหลังบ้าน
 */

export const THEME_PAGE_KEY = "chrome-theme";

/**
 * ระดับความซีด — “สีจืดลง” ไม่ใช่ grayscale/ขาวดำ
 * `off` = ปกติ · 3 ระดับ = soft/medium/strong
 */
export const THEME_DIM_LEVELS = [
  { value: "off", label: "ไม่ซีด (ปิด)" },
  { value: "soft", label: "ซีดเล็กน้อย" },
  { value: "medium", label: "ซีดปานกลาง" },
  { value: "strong", label: "ซีดมาก" },
] as const;

export type ThemeDimLevel = (typeof THEME_DIM_LEVELS)[number]["value"];

export const DEFAULT_THEME_DIM_LEVEL: ThemeDimLevel = "off";

export const SITE_THEMES = [
  { value: "brand", label: "แบรนด์ปกติ" },
  { value: "christmas", label: "คริสต์มาส" },
  { value: "forest-gold", label: "Forest & Gold" },
] as const;

export type SiteThemeId = (typeof SITE_THEMES)[number]["value"];
export const DEFAULT_SITE_THEME: SiteThemeId = "brand";

export const THEME_PALETTE_SLOTS = [
  "palette-1",
  "palette-2",
  "palette-3",
  "palette-4",
  "palette-5",
  "palette-6",
] as const;

export type ThemePaletteSlot = (typeof THEME_PALETTE_SLOTS)[number];

export const THEME_TEXT_SIZES = ["sm", "md", "lg"] as const;
export type ThemeTextSize = (typeof THEME_TEXT_SIZES)[number];

export const THEME_TEXT_COLORS = ["auto", ...THEME_PALETTE_SLOTS] as const;
export type ThemeTextColor = (typeof THEME_TEXT_COLORS)[number];

export type ThemeTextSurface = ThemePaletteSlot | "ink" | "theme" | "none" | null;

export type ThemePaletteOption = {
  readonly value: ThemePaletteSlot;
  readonly label: string;
  readonly swatchClass: string;
};

const BRAND_PALETTE: readonly ThemePaletteOption[] = [
  { value: "palette-1", label: "แดง", swatchClass: "site-palette-swatch-red" },
  { value: "palette-2", label: "แดงอ่อน", swatchClass: "site-palette-swatch-brand" },
  { value: "palette-3", label: "เหลือง", swatchClass: "site-palette-swatch-yellow" },
  { value: "palette-4", label: "ครีม", swatchClass: "site-palette-swatch-cream" },
  { value: "palette-5", label: "เทา", swatchClass: "site-palette-swatch-subtle" },
  { value: "palette-6", label: "ขาว", swatchClass: "site-palette-swatch-white" },
];

export const CHRISTMAS_PALETTE = [
  { slot: "palette-1", id: "green", label: "เขียว", token: "christmas-green", swatchClass: "site-theme-swatch-green" },
  { slot: "palette-2", id: "green-light", label: "เขียวอ่อน", token: "christmas-green-light", swatchClass: "site-theme-swatch-green-light" },
  { slot: "palette-3", id: "red", label: "แดง", token: "christmas-red", swatchClass: "site-theme-swatch-red" },
  { slot: "palette-4", id: "red-light", label: "แดงอ่อน", token: "christmas-red-light", swatchClass: "site-theme-swatch-red-light" },
  { slot: "palette-5", id: "cream", label: "ครีม", token: "christmas-cream", swatchClass: "site-theme-swatch-cream" },
  { slot: "palette-6", id: "white", label: "ขาว", token: "christmas-white", swatchClass: "site-theme-swatch-white" },
] as const;

export const FOREST_GOLD_PALETTE = [
  { slot: "palette-1", id: "forest", label: "เขียวป่า", token: "forest-gold-green", swatchClass: "site-theme-swatch-forest" },
  { slot: "palette-2", id: "forest-deep", label: "เขียวเข้ม", token: "forest-gold-green-deep", swatchClass: "site-theme-swatch-forest-deep" },
  { slot: "palette-3", id: "gold", label: "ทองแชมเปญ", token: "forest-gold-gold", swatchClass: "site-theme-swatch-gold" },
  { slot: "palette-4", id: "gold-light", label: "ทองอ่อน", token: "forest-gold-gold-light", swatchClass: "site-theme-swatch-gold-light" },
  { slot: "palette-5", id: "cream", label: "ครีม", token: "forest-gold-cream", swatchClass: "site-theme-swatch-forest-cream" },
  { slot: "palette-6", id: "white", label: "ขาว", token: "forest-gold-white", swatchClass: "site-theme-swatch-forest-white" },
] as const;

export function themePaletteOptions(siteTheme: SiteThemeId): readonly ThemePaletteOption[] {
  if (siteTheme === "christmas") {
    return CHRISTMAS_PALETTE.map(({ slot, label, swatchClass }) => ({ value: slot, label, swatchClass }));
  }
  if (siteTheme === "forest-gold") {
    return FOREST_GOLD_PALETTE.map(({ slot, label, swatchClass }) => ({ value: slot, label, swatchClass }));
  }
  return BRAND_PALETTE;
}

export function isThemePaletteSlot(value: unknown): value is ThemePaletteSlot {
  return (THEME_PALETTE_SLOTS as readonly unknown[]).includes(value);
}

export function isThemeTextSize(value: unknown): value is ThemeTextSize {
  return typeof value === "string" && (THEME_TEXT_SIZES as readonly string[]).includes(value);
}

export function isThemeTextColor(value: unknown): value is ThemeTextColor {
  return typeof value === "string" && (THEME_TEXT_COLORS as readonly string[]).includes(value);
}

export function themeTextColorOptions(siteTheme: SiteThemeId, _surface: ThemeTextSurface, autoLabel: string) {
  const paletteOptions = themePaletteOptions(siteTheme);

  return [
    { value: "auto" as const, label: autoLabel, swatchClass: "site-color-swatch-none" },
    ...paletteOptions,
  ];
}

export function safeThemeTextColor(
  _siteTheme: SiteThemeId,
  _surface: ThemeTextSurface,
  color: ThemeTextColor | undefined,
): ThemeTextColor {
  if (color === undefined || color === "auto") return "auto";
  return isThemeTextColor(color) ? color : "auto";
}

export function themeTextColorClass(color: ThemeTextColor | undefined): string {
  return color === undefined || color === "auto" ? "theme-text-auto" : `theme-text-${color}`;
}

export function themeTextSizeClass(size: ThemeTextSize | undefined): string {
  return `theme-text-size-${size ?? "md"}`;
}

export function paletteValueForSelection<T extends string>(
  value: T,
  legacySlots: Partial<Record<T, ThemePaletteSlot>>,
): T | ThemePaletteSlot {
  return legacySlots[value] ?? (value as T | ThemePaletteSlot);
}

export function isDarkThemePaletteSlot(slot: ThemePaletteSlot, siteTheme: SiteThemeId): boolean {
  if (slot === "palette-1") return true;
  return siteTheme === "forest-gold" && slot === "palette-2";
}

export function isThemeDimLevel(value: unknown): value is ThemeDimLevel {
  return value === "off" || value === "soft" || value === "medium" || value === "strong";
}

export function isSiteThemeId(value: unknown): value is SiteThemeId {
  return value === "brand" || value === "christmas" || value === "forest-gold";
}

export type ThemeConfig = {
  readonly dimLevel: ThemeDimLevel;
  readonly siteTheme: SiteThemeId;
};

export function defaultThemeConfig(): ThemeConfig {
  return { dimLevel: DEFAULT_THEME_DIM_LEVEL, siteTheme: DEFAULT_SITE_THEME };
}

/* ── อ่านข้อมูลจาก DB/ฟอร์ม (ไม่เชื่อข้อมูลที่ส่งมา) ───────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type ThemeParseResult =
  | { readonly ok: true; readonly config: ThemeConfig }
  | { readonly ok: false; readonly problems: readonly string[] };

export function parseThemeConfig(raw: unknown): ThemeParseResult {
  if (!isRecord(raw)) return { ok: false, problems: ["ข้อมูลที่ส่งมาไม่ใช่ออบเจ็กต์"] };

  if (raw["dimLevel"] !== undefined && !isThemeDimLevel(raw["dimLevel"])) {
    return { ok: false, problems: ["dimLevel: ต้องเป็น off | soft | medium | strong"] };
  }

  return {
    ok: true,
    config: {
      dimLevel: isThemeDimLevel(raw["dimLevel"]) ? raw["dimLevel"] : DEFAULT_THEME_DIM_LEVEL,
      siteTheme: isSiteThemeId(raw["siteTheme"]) ? raw["siteTheme"] : DEFAULT_SITE_THEME,
    },
  };
}

/**
 * ค่า legacy จากป้ายประกาศรุ่นก่อน (ตอนที่ dimLevel ยังอยู่ใน MourningConfig)
 * - `dimLevel` ที่ถูกต้อง → ใช้ค่านั้น
 * - `dimSite: true` (บูลีนรุ่นแรก) → medium
 * - ไม่มี/ใช้ไม่ได้ → null (ให้ผู้เรียกถอยค่าเริ่มต้น)
 */
export function legacyDimLevelOf(raw: unknown): ThemeDimLevel | null {
  if (!isRecord(raw)) return null;
  if (isThemeDimLevel(raw["dimLevel"])) return raw["dimLevel"];
  if (raw["dimSite"] === true) return "medium";
  return null;
}

export type ThemeIssue = {
  readonly severity: "error" | "warning";
  readonly code: string;
  readonly path: string;
  readonly detail: string | null;
};

/** ตอนนี้มีฟิลด์เดียวและ type บังคับค่าที่ถูกต้องแล้ว — เก็บ hook ไว้ให้ส่วนอื่นเรียกเหมือนกัน */
export function validateThemeConfig(config: ThemeConfig): readonly ThemeIssue[] {
  if (!isThemeDimLevel(config.dimLevel)) {
    return [{ severity: "error", code: "theme-dim", path: "dimLevel", detail: "ระดับความซีดไม่ถูกต้อง" }];
  }
  if (!isSiteThemeId(config.siteTheme)) {
    return [{ severity: "error", code: "theme-id", path: "siteTheme", detail: "ธีมเว็บไซต์ไม่ถูกต้อง" }];
  }
  return [];
}

export function themeErrorsOf(issues: readonly ThemeIssue[]): readonly ThemeIssue[] {
  return issues.filter((entry) => entry.severity === "error");
}
