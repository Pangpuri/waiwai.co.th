import { PRIMARY_NAV, HEADER_CTA } from "@/features/shell/nav";
import { isSafeHref } from "@/lib/blocks/types";
import { DEFAULT_LOGO_SIZE, isLogoSize, type LogoSize } from "@/lib/chrome/logo-size";
import type { LocalizedValue } from "@/lib/content/types";
import type { Messages } from "@/lib/i18n/messages/th";
import {
  THEME_PALETTE_SLOTS,
  isThemePaletteSlot,
  isThemeTextColor,
  isThemeTextSize,
  themePaletteOptions,
  type SiteThemeId,
  type ThemePaletteSlot,
  type ThemeTextColor,
  type ThemeTextSize,
  type ThemeTextSurface,
} from "@/lib/chrome/theme";

/**
 * ตั้งค่า "แถบเมนู (navbar)" — ส่วนกลางของเว็บ แก้ได้จากหลังบ้าน (ผู้ใช้สั่ง รอบที่ 53)
 *
 * ผู้ใช้สั่ง: *"ปรับตั้งอัพโหลดไฟล์โลโก้บน navbar สไตล์ของ navbar ตำแหน่งปุ่มของ navbar
 *             เพิ่มปุ่ม เลือกสี มีไอคอนพื้นฐานให้ใช้ในปุ่มได้ — อันนี้ส่วน navbar ก่อน"*
 *
 * ⚠️ ข้อจำกัดที่ยึดตามมติของโปรเจกต์
 * - **สีเลือกจากพาเลตต์ 6 ตำแหน่งของธีมที่เลือก** พร้อมตัวเลือกพิเศษ — ไม่รับสีอิสระ/hex
 *   ⇒ โหมดมืด/คอนทราสต์/ด่าน check:dark ยังคุมได้ และตัวเรนเดอร์เลือกสีตัวอักษรบนพื้นให้เอง
 * - **ไอคอน = ชุดที่เขียนเอง** (`features/shell/ui/nav-icon.tsx`) ไม่เพิ่มไลบรารี
 * - ค่าเริ่มต้น = เมนูปัจจุบันในโค้ด ⇒ ถ้าฐานข้อมูลว่าง/ข้อมูลเสีย หน้าเว็บเหมือนเดิมเป๊ะ
 */

export const NAVBAR_PAGE_KEY = "chrome-navbar";
export const MAX_NAV_ITEMS = 10;
export const MAX_NAV_BUTTONS = 3;
export const MAX_NAV_LABEL_LENGTH = 40;
export const MAX_TOPBAR_MESSAGE_LENGTH = 200;
export const MAX_TOPBAR_LINK_LABEL_LENGTH = 40;
export const MAX_TOPBAR_HREF_LENGTH = 500;

/**
 * พื้นของ "แถบประกาศบนสุด" — ค่าที่เก็บรองรับสีแบรนด์/พาเลตต์และ special options (ไม่รับ hex)
 *
 * `auto` = slot 3 ของธีมในโหมดสว่าง และดำ/ขาวในโหมดมืด
 * `yellow` / `ink` / `brand` = ล็อกสีตามชื่อทั้งสองโหมด (เลือกดำ = ดำจริง)
 * `cream` / `surface` = ปรับตามโหมดเหมือนพื้นเว็บ (ขาวในโหมดสว่าง · เข้มในโหมดมืด)
 */
export type TopbarBackground =
  | "auto"
  | "yellow"
  | "cream"
  | "surface"
  | "ink"
  | "brand"
  | ThemePaletteSlot
  | "theme";

export const TOPBAR_BACKGROUNDS: readonly {
  readonly value: TopbarBackground;
  readonly label: string;
  readonly swatchClass: string;
}[] = [
  { value: "auto", label: "อัตโนมัติ (ตามธีม · ดำในโหมดมืด)", swatchClass: "site-picked-yellow dark:site-color-ink" },
  { value: "yellow", label: "เหลือง (ตัวอักษรแดง)", swatchClass: "site-color-swatch-yellow" },
  { value: "cream", label: "ครีม", swatchClass: "site-color-swatch-cream" },
  { value: "surface", label: "ขาว", swatchClass: "site-color-swatch-white" },
  { value: "ink", label: "ดำ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-ink" },
  { value: "brand", label: "แดงแบรนด์ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-brand" },
  { value: "theme", label: "ตามธีมเว็บ", swatchClass: "site-theme-accent" },
];

/* ── พื้นแถบเมนู: slot ของพาเลตต์ปัจจุบันหรือ special option ─────────────── */

export type NavbarBackground =
  | "transparent"
  | "surface"
  | "cream"
  | "brand"
  | "ink"
  | ThemePaletteSlot
  | "theme";

export const NAVBAR_BACKGROUNDS: readonly {
  readonly value: NavbarBackground;
  readonly label: string;
  readonly swatchClass: string;
}[] = [
  { value: "surface", label: "ขาว", swatchClass: "site-color-swatch-white" },
  { value: "cream", label: "ครีม", swatchClass: "site-color-swatch-cream" },
  { value: "brand", label: "แดงแบรนด์", swatchClass: "site-color-swatch-brand" },
  { value: "ink", label: "ดำ", swatchClass: "site-color-swatch-ink" },
  { value: "transparent", label: "โปร่งใส (เห็นภาพด้านหลัง)", swatchClass: "site-color-swatch-none" },
  { value: "theme", label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
];

export function navbarBackgroundChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "ink" as const, label: "ดำ", swatchClass: "site-color-swatch-ink" },
    { value: "transparent" as const, label: "โปร่งใส (เห็นภาพด้านหลัง)", swatchClass: "site-color-swatch-none" },
    { value: "theme" as const, label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
  ];
}

export function textSurfaceForNavbarBackground(background: NavbarBackground): ThemeTextSurface {
  if (background === "transparent") return null;
  if (background === "theme") return "theme";
  if (background === "ink") return "ink";
  if (isThemePaletteSlot(background)) return background;
  if (background === "brand") return "palette-1";
  if (background === "cream") return "palette-4";
  return "palette-6";
}

export function topbarBackgroundChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "auto" as const, label: "อัตโนมัติ (ตามธีม · ดำในโหมดมืด)", swatchClass: "site-picked-yellow dark:site-color-ink" },
    { value: "ink" as const, label: "ดำ", swatchClass: "site-color-swatch-ink" },
    { value: "theme" as const, label: "ตามธีมเว็บ", swatchClass: "site-theme-accent" },
  ];
}

export type NavbarHeight = "compact" | "normal" | "tall";

export const NAVBAR_HEIGHTS: readonly { readonly value: NavbarHeight; readonly label: string }[] = [
  { value: "compact", label: "กะทัดรัด" },
  { value: "normal", label: "ปกติ" },
  { value: "tall", label: "สูง" },
];

/**
 * สีพื้นปุ่มบนแถบเมนู — 6 ตำแหน่งของพาเลตต์ตามธีมที่เลือก + ตัวเลือกพิเศษ
 * - `palette-1..6` ใช้สีตามธีมเว็บ (แบรนด์ / คริสต์มาส / Forest & Gold)
 * - `ink` = ดำ (คงที่ทั้งสองโหมด) · `outline` = โปร่งใส + เส้นขอบสีเดียวกับตัวอักษร
 */
export type NavbarButtonBackground = ThemePaletteSlot | "ink" | "outline";
export type NavbarButtonTextColor = "auto" | ThemePaletteSlot;

export const NAVBAR_BUTTON_BACKGROUNDS = [...THEME_PALETTE_SLOTS, "ink", "outline"] as const;
export const NAVBAR_BUTTON_TEXT_COLORS = ["auto", ...THEME_PALETTE_SLOTS] as const;

export function isNavbarButtonBackground(value: unknown): value is NavbarButtonBackground {
  return typeof value === "string" && (NAVBAR_BUTTON_BACKGROUNDS as readonly string[]).includes(value);
}

export function isNavbarButtonTextColor(value: unknown): value is NavbarButtonTextColor {
  return typeof value === "string" && (NAVBAR_BUTTON_TEXT_COLORS as readonly string[]).includes(value);
}

/** ตัวเลือกพื้นปุ่ม: 6 สีของธีมที่เลือก + ดำ/เส้นขอบ (ไม่ปนสีของธีมอื่น) */
export function navbarButtonBackgroundChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "ink" as const, label: "ดำ", swatchClass: "site-color-swatch-ink" },
    { value: "outline" as const, label: "เส้นขอบ", swatchClass: "site-color-swatch-none" },
  ];
}

/** ตัวเลือกสีตัวอักษรปุ่ม: อัตโนมัติ + 6 สีของธีมที่เลือก */
export function navbarButtonTextColorOptions(siteTheme: SiteThemeId, autoLabel: string) {
  return [
    { value: "auto" as const, label: autoLabel, swatchClass: "site-color-swatch-none" },
    ...themePaletteOptions(siteTheme),
  ];
}

export type NavbarButtonPosition = "left" | "right";

export const NAVBAR_BUTTON_POSITIONS: readonly { readonly value: NavbarButtonPosition; readonly label: string }[] = [
  { value: "left", label: "ซ้ายของเมนู" },
  { value: "right", label: "ขวาของเมนู" },
];

/* ── ไอคอนพื้นฐาน (คีย์เท่านั้น — ตัว SVG อยู่ที่ features/shell/ui/nav-icon.tsx) ── */

export type NavIconKey =
  | "none"
  | "cart"
  | "phone"
  | "mail"
  | "pin"
  | "user"
  | "search"
  | "tag"
  | "star"
  | "arrow"
  | "line"
  | "facebook"
  | "youtube"
  | "shopee"
  | "lazada";

export const NAV_ICON_KEYS: readonly { readonly value: NavIconKey; readonly label: string }[] = [
  { value: "none", label: "ไม่มีไอคอน" },
  { value: "cart", label: "รถเข็น (สั่งซื้อ)" },
  { value: "phone", label: "โทรศัพท์" },
  { value: "mail", label: "อีเมล" },
  { value: "pin", label: "แผนที่/ที่อยู่" },
  { value: "user", label: "ผู้ใช้" },
  { value: "search", label: "ค้นหา" },
  { value: "tag", label: "ป้ายราคา/โปรโมชัน" },
  { value: "star", label: "ดาว/รางวัล" },
  { value: "arrow", label: "ลูกศร" },
  { value: "line", label: "LINE" },
  { value: "facebook", label: "Facebook" },
  { value: "youtube", label: "YouTube" },
  { value: "shopee", label: "Shopee" },
  { value: "lazada", label: "Lazada" },
];

export function isNavIconKey(value: unknown): value is NavIconKey {
  return typeof value === "string" && NAV_ICON_KEYS.some((entry) => entry.value === value);
}

/* ── โครงข้อมูล ───────────────────────────────────────────────────────────── */

export type NavbarLogo = {
  /** พาธในโปรเจกต์ (`/media/<id>`) — มติ D9 ห้ามเก็บ URL เต็ม */
  readonly path: string;
  readonly altTh: string;
  readonly altEn: string;
};

export type NavbarItem = {
  readonly id: string;
  readonly label: LocalizedValue;
  readonly href: string;
  readonly icon: NavIconKey;
};

export type NavbarButton = {
  readonly id: string;
  readonly label: LocalizedValue;
  readonly href: string;
  readonly icon: NavIconKey;
  readonly background: NavbarButtonBackground;
  readonly textColor: NavbarButtonTextColor;
  readonly position: NavbarButtonPosition;
};

/**
 * คลาสสีปุ่ม navbar — ใช้ CSS vars เฉพาะ (`nav-button-*`) เพื่อไม่ให้ `--fg`/text utilities
 * ของแถบเมนู (พื้น/สีตัวอักษรตามธีม) มาทับสีพื้นหรือสีตัวอักษรของปุ่ม
 */
export const NAVBAR_BUTTON_BASE_CLASS =
  "rounded-full border px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90";

export function navbarButtonBackgroundClass(background: NavbarButtonBackground): string {
  return `nav-button-bg-${background}`;
}

export function navbarButtonTextColorClass(textColor: NavbarButtonTextColor): string {
  return textColor === "auto" ? "nav-button-text-auto" : `nav-button-text-${textColor}`;
}

export function navbarButtonClassName(
  button: Pick<NavbarButton, "background" | "textColor">,
): string {
  return `${NAVBAR_BUTTON_BASE_CLASS} ${navbarButtonBackgroundClass(button.background)} ${navbarButtonTextColorClass(button.textColor)}`;
}

/** แถบประกาศบนสุด — ข้อความ/ลิงก์/พื้น ปรับได้จากหน้าจอส่วนกลางของเว็บ */
export type NavbarTopbar = {
  readonly enabled: boolean;
  readonly message: LocalizedValue;
  readonly linkLabel: LocalizedValue;
  /** พาธในเว็บ (`/news`) หรือ URL ภายนอก — เก็บเป็นข้อความสั้น */
  readonly href: string;
  readonly background: TopbarBackground;
};

export type NavbarConfig = {
  readonly topbar: NavbarTopbar;
  readonly logo: NavbarLogo | null;
  /** ขนาดโลโก้ — แหล่งความจริงเดียวอยู่ที่ `lib/chrome/logo-size.ts` (รอบที่ 310) */
  readonly logoSize: LogoSize;
  readonly background: NavbarBackground;
  readonly textColor?: ThemeTextColor;
  readonly textSize?: ThemeTextSize;
  readonly height: NavbarHeight;
  readonly items: readonly NavbarItem[];
  readonly buttons: readonly NavbarButton[];
};

/* ── ค่าเริ่มต้น = เมนูปัจจุบันในโค้ด (ห้ามเปลี่ยนพฤติกรรมเดิม) ──────────────── */

export function defaultNavbarConfig(messages: Messages): NavbarConfig {
  const items: NavbarItem[] = PRIMARY_NAV.map((item) => ({
    id: item.id,
    label: { th: messages.nav[item.labelKey], en: messages.nav[item.labelKey] },
    href: item.anchor === undefined ? item.path : `${item.path}#${item.anchor}`,
    icon: "none",
  }));

  const buttons: NavbarButton[] = [
    {
      id: HEADER_CTA.id,
      label: { th: messages.nav[HEADER_CTA.labelKey], en: messages.nav[HEADER_CTA.labelKey] },
      href: HEADER_CTA.anchor === undefined ? HEADER_CTA.path : `${HEADER_CTA.path}#${HEADER_CTA.anchor}`,
      icon: "cart",
      background: "palette-1",
      textColor: "auto",
      position: "right",
    },
  ];

  return {
    topbar: {
      enabled: true,
      message: { th: messages.topbar.announcement, en: messages.topbar.announcement },
      linkLabel: { th: messages.topbar.announcementLink, en: messages.topbar.announcementLink },
      href: "/news",
      background: "auto",
    },
    logo: null,
    logoSize: DEFAULT_LOGO_SIZE,
    background: "surface",
    textColor: "auto",
    textSize: "md",
    height: "normal",
    items,
    buttons,
  };
}

/* ── อ่านข้อมูลจากหลังบ้าน (ไม่เชื่อข้อมูลที่ส่งมา) ─────────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toText(value: unknown, fallback: LocalizedValue): LocalizedValue {
  if (!isRecord(value)) return fallback;
  const th = typeof value["th"] === "string" ? value["th"].slice(0, MAX_NAV_LABEL_LENGTH) : fallback.th;
  const en = typeof value["en"] === "string" ? value["en"].slice(0, MAX_NAV_LABEL_LENGTH) : fallback.en;
  return { th, en };
}

/** ข้อความแถบประกาศยาวกว่าป้ายเมนู — แยกเพดานแต่ยังตัดที่ชั้นอ่านข้อมูล */
function toTopbarText(value: unknown, fallback: LocalizedValue, max: number): LocalizedValue {
  if (!isRecord(value)) return fallback;
  const th = typeof value["th"] === "string" ? value["th"].slice(0, max) : fallback.th;
  const en = typeof value["en"] === "string" ? value["en"].slice(0, max) : fallback.en;
  return { th, en };
}

function toChoice<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/**
 * ข้อมูล "หน้า" ที่เกี่ยวข้องกับเมนู (W1 — ผู้ใช้สั่ง รอบที่ 61: "เมนูก็คงเอาไว้ตามหน้า")
 * • `labels` = ชื่อเมนูที่มาจากตาราง `page` (คีย์ = id ของเมนู/หน้า)
 * • `hidden` = หน้าที่ถูกตั้ง "ไม่แสดงในเมนู"
 */
export type PageMenuInfo = {
  readonly labels: Readonly<Record<string, { readonly th: string; readonly en: string }>>;
  readonly hidden: readonly string[];
};

/**
 * ใช้ "ชื่อหน้า" ทับป้ายเมนูของ navbar + ซ่อนเมนูที่หน้าถูกปิดไว้
 *
 * ⚠️ กฎความปลอดภัย: ถ้าการซ่อนจะทำให้ **เมนูไม่เหลืออะไรเลย** ⇒ คืนค่าเดิม (ไม่ทำเมนูหายทั้งแถบ)
 * ⚠️ ไม่แตะรายการที่ไม่มีหน้าคู่กัน (เช่นปุ่มที่เพิ่มเอง) — ชื่อที่ตั้งในหน้าจอ navbar ยังมีผลตามเดิม
 */
export function applyPageMenu(config: NavbarConfig, info: PageMenuInfo): NavbarConfig {
  const hidden = new Set(info.hidden);
  const kept = config.items.filter((item) => !hidden.has(item.id));
  const items = kept.length === 0 ? config.items : kept;

  return {
    ...config,
    items: items.map((item) => {
      const label = info.labels[item.id];
      if (label === undefined) return item;
      return { ...item, label: { th: label.th, en: label.en } };
    }),
  };
}

export type NavbarParseResult =
  | { readonly ok: true; readonly config: NavbarConfig }
  | { readonly ok: false; readonly problems: readonly string[] };

export function parseNavbarConfig(raw: unknown, messages: Messages): NavbarParseResult {
  const fallback = defaultNavbarConfig(messages);
  if (!isRecord(raw)) return { ok: false, problems: ["ข้อมูลที่ส่งมาไม่ใช่ออบเจ็กต์"] };

  const problems: string[] = [];

  /* โลโก้: ไม่มี = ใช้ wordmark เดิม · มี = ต้องมีพาธ + คำอธิบายภาพไทย */
  let logo: NavbarLogo | null = null;
  const rawLogo = raw["logo"];
  if (rawLogo !== null && rawLogo !== undefined) {
    if (!isRecord(rawLogo)) {
      problems.push("logo: ต้องเป็นออบเจ็กต์หรือ null");
    } else {
      const path = typeof rawLogo["path"] === "string" ? rawLogo["path"].trim() : "";
      if (path === "") {
        logo = null;
      } else {
        logo = {
          path,
          altTh: typeof rawLogo["altTh"] === "string" ? rawLogo["altTh"] : "",
          altEn: typeof rawLogo["altEn"] === "string" ? rawLogo["altEn"] : "",
        };
      }
    }
  }

  const rawItems = raw["items"];
  if (rawItems !== undefined && !Array.isArray(rawItems)) problems.push("items: ต้องเป็นรายการ (array)");
  const itemList = Array.isArray(rawItems) ? rawItems.slice(0, MAX_NAV_ITEMS) : fallback.items;

  const items: NavbarItem[] = [];
  itemList.forEach((entry, index) => {
    if (!isRecord(entry)) {
      problems.push(`items[${index}]: ต้องเป็นออบเจ็กต์`);
      return;
    }
    const href = typeof entry["href"] === "string" ? entry["href"].trim() : "";
    items.push({
      id: typeof entry["id"] === "string" && entry["id"] !== "" ? entry["id"] : `item-${index + 1}`,
      label: toText(entry["label"], { th: "", en: "" }),
      href,
      icon: isNavIconKey(entry["icon"]) ? entry["icon"] : "none",
    });
  });

  const rawButtons = raw["buttons"];
  if (rawButtons !== undefined && !Array.isArray(rawButtons)) problems.push("buttons: ต้องเป็นรายการ (array)");
  const buttonList = Array.isArray(rawButtons) ? rawButtons.slice(0, MAX_NAV_BUTTONS) : fallback.buttons;

  const buttons: NavbarButton[] = [];
  buttonList.forEach((entry, index) => {
    if (!isRecord(entry)) {
      problems.push(`buttons[${index}]: ต้องเป็นออบเจ็กต์`);
      return;
    }
    /* ค่าเก่า `tone` (brand/contrast/outline) → แปลงเป็นสีพื้น/สีตัวอักษรเพื่อไม่ให้ข้อมูลเดิมพัง */
    const legacyTone = typeof entry["tone"] === "string" ? entry["tone"] : "";
    const legacyBackground: NavbarButtonBackground =
      legacyTone === "contrast" ? "ink" : legacyTone === "outline" ? "outline" : "palette-1";

    buttons.push({
      id: typeof entry["id"] === "string" && entry["id"] !== "" ? entry["id"] : `button-${index + 1}`,
      label: toText(entry["label"], { th: "", en: "" }),
      href: typeof entry["href"] === "string" ? entry["href"].trim() : "",
      icon: isNavIconKey(entry["icon"]) ? entry["icon"] : "none",
      background: isNavbarButtonBackground(entry["background"]) ? entry["background"] : legacyBackground,
      textColor: isNavbarButtonTextColor(entry["textColor"]) ? entry["textColor"] : "auto",
      position: toChoice(entry["position"], ["left", "right"] as const, "right"),
    });
  });

  /* แถบประกาศบนสุด — ข้อมูลเก่าที่ไม่มีคีย์นี้ใช้ค่าเริ่มต้น (ข้อความจากพจนานุกรม) */
  const rawTopbar = raw["topbar"];
  if (rawTopbar !== undefined && rawTopbar !== null && !isRecord(rawTopbar)) problems.push("topbar: ต้องเป็นออบเจ็กต์");
  const topbarRecord = isRecord(rawTopbar) ? rawTopbar : {};
  const topbar: NavbarTopbar = {
    enabled: typeof topbarRecord["enabled"] === "boolean" ? topbarRecord["enabled"] : fallback.topbar.enabled,
    message: toTopbarText(topbarRecord["message"], fallback.topbar.message, MAX_TOPBAR_MESSAGE_LENGTH),
    linkLabel: toTopbarText(topbarRecord["linkLabel"], fallback.topbar.linkLabel, MAX_TOPBAR_LINK_LABEL_LENGTH),
    href:
      typeof topbarRecord["href"] === "string"
        ? topbarRecord["href"].trim().slice(0, MAX_TOPBAR_HREF_LENGTH)
        : fallback.topbar.href,
    background: toChoice(
      topbarRecord["background"],
      ["auto", "yellow", "cream", "surface", "ink", "brand", ...THEME_PALETTE_SLOTS, "theme"] as const,
      fallback.topbar.background,
    ),
  };

  const config: NavbarConfig = {
    topbar,
    logo,
    logoSize: isLogoSize(raw["logoSize"]) ? raw["logoSize"] : fallback.logoSize,
    background: toChoice(
      raw["background"],
      ["transparent", "surface", "cream", "brand", "ink", ...THEME_PALETTE_SLOTS, "theme"] as const,
      fallback.background,
    ),
    textColor: isThemeTextColor(raw["textColor"]) ? raw["textColor"] : "auto",
    textSize: isThemeTextSize(raw["textSize"]) ? raw["textSize"] : "md",
    height: toChoice(raw["height"], ["compact", "normal", "tall"] as const, fallback.height),
    items,
    buttons,
  };

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, config };
}

/* ── ตรวจความถูกต้อง (ใช้ทั้งหน้าจอหลังบ้านและตอนโหลดไปใช้) ─────────────────── */

export type NavbarIssue = {
  readonly severity: "error" | "warning";
  readonly code: string;
  readonly path: string;
  readonly detail: string | null;
};

export function validateNavbarConfig(config: NavbarConfig): readonly NavbarIssue[] {
  const issues: NavbarIssue[] = [];

  if (config.items.length === 0) {
    issues.push({ severity: "error", code: "no-items", path: "items", detail: "ต้องมีเมนูอย่างน้อย 1 รายการ" });
  }

  const seen = new Set<string>();
  config.items.forEach((item, index) => {
    const path = `items[${index}]`;
    if (item.label.th.trim() === "") {
      issues.push({ severity: "error", code: "empty-th", path: `${path}.label.th`, detail: null });
    }
    if (item.href === "") {
      issues.push({ severity: "error", code: "empty-href", path: `${path}.href`, detail: null });
    } else if (!isSafeHref(item.href)) {
      issues.push({ severity: "error", code: "bad-href", path: `${path}.href`, detail: null });
    }
    if (seen.has(item.id)) {
      issues.push({ severity: "error", code: "duplicate-id", path: `${path}.id`, detail: null });
    }
    seen.add(item.id);
  });

  config.buttons.forEach((button, index) => {
    const path = `buttons[${index}]`;
    if (button.label.th.trim() === "") {
      issues.push({ severity: "error", code: "empty-th", path: `${path}.label.th`, detail: null });
    }
    if (button.href === "") {
      issues.push({ severity: "error", code: "empty-href", path: `${path}.href`, detail: null });
    } else if (!isSafeHref(button.href)) {
      issues.push({ severity: "error", code: "bad-href", path: `${path}.href`, detail: null });
    }
  });

  /* แถบประกาศ: เปิดอยู่ต้องมีข้อความไทย · ลิงก์ (ถ้ามี) ต้องปลอดภัยและมีป้าย */
  if (config.topbar.enabled) {
    if (config.topbar.message.th.trim() === "") {
      issues.push({ severity: "error", code: "empty-th", path: "topbar.message.th", detail: null });
    }
    if (config.topbar.href !== "") {
      if (!isSafeHref(config.topbar.href)) {
        issues.push({ severity: "error", code: "bad-href", path: "topbar.href", detail: null });
      }
      if (config.topbar.linkLabel.th.trim() === "") {
        issues.push({ severity: "error", code: "empty-th", path: "topbar.linkLabel.th", detail: null });
      }
    }
  }

  if (config.logo !== null) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(config.logo.path) || config.logo.path.startsWith("//")) {
      issues.push({ severity: "error", code: "media-path-is-url", path: "logo.path", detail: "ต้องเก็บเป็นพาธ (มติ D9)" });
    } else if (!config.logo.path.startsWith("/")) {
      issues.push({ severity: "error", code: "bad-path", path: "logo.path", detail: "พาธต้องขึ้นต้นด้วย /" });
    }
    if (config.logo.altTh.trim() === "") {
      issues.push({ severity: "error", code: "missing-alt", path: "logo.altTh", detail: "โลโก้ต้องมีคำอธิบายภาพ" });
    }
  }

  return issues;
}

export function navbarErrorsOf(issues: readonly NavbarIssue[]): readonly NavbarIssue[] {
  return issues.filter((entry) => entry.severity === "error");
}
