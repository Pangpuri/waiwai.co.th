import { localePath, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/th";
import type {
  NavIconKey,
  NavbarConfig,
  NavbarHeight,
  NavbarBackground,
  NavbarButtonTone,
  NavbarTopbar,
  TopbarBackground,
} from "@/lib/chrome/navbar";
import { textSurfaceForNavbarBackground } from "@/lib/chrome/navbar";
import { DEFAULT_LOGO_SIZE, NAVBAR_LOGO_HEIGHTS, logoHeightClass } from "@/lib/chrome/logo-size";
import {
  isDarkThemePaletteSlot,
  isThemePaletteSlot,
  safeThemeTextColor,
  themeTextColorClass,
  themeTextSizeClass,
  type SiteThemeId,
  type ThemePaletteSlot,
} from "@/lib/chrome/theme";
import type { NavLink } from "@/features/shell/nav";
import type { SectionCurveTone } from "@/features/shell/ui/section-curve";

/**
 * แปลง "ค่าตั้งแถบเมนู" → สิ่งที่ตัวเรนเดอร์ใช้จริง (pure — ทดสอบได้)
 *
 * ⚠️ หัวใจสำคัญ: `config = null` (ยังไม่ตั้งค่า/อ่านไม่ได้) ต้องให้ผล **เหมือนเว็บเดิมเป๊ะ**
 *    ⇒ หน้าเว็บไม่มีทางพังเพราะฐานข้อมูลว่าง และ diff ตอนรีวิวจะเห็นชัดว่าอะไรถูกเพิ่ม
 */

export type NavbarButtonView = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: NavIconKey;
  readonly tone: NavbarButtonTone;
  readonly className: string;
};

/** แถบประกาศด้านบนสุด — `null` = ไม่แสดง (ปิดไว้/ข้อความว่าง) */
export type TopbarView = {
  readonly className: string;
  readonly linkClassName: string;
  readonly message: string;
  /** ว่าง = ไม่มีลิงก์ */
  readonly linkLabel: string;
  /** ว่าง = ไม่มีลิงก์ */
  readonly href: string;
};

export type NavbarView = {
  /** แถบประกาศบนสุด (ข้อความ/ลิงก์/สี) */
  readonly topbar: TopbarView | null;
  /** คลาสของ `<header>` */
  readonly headerClass: string;
  /** ชั้นในสุดของแถว 1 (ความสูง) */
  readonly rowClass: string;
  /** ใช้สีตัวอักษรบนพื้นเข้มหรือไม่ (พื้นแดง/ดำ) */
  readonly onDark: boolean;
  /** คลาสของแถบเมนูหลัก */
  readonly navBarClass: string;
  readonly textColorClass: string;
  readonly textSizeClass: string;
  /** โทนของเนินขอบล่างแถบประกาศ — ต้องตรงกับพื้น navbar (ไม่ใช่ครีมตายตัว) */
  readonly curveTone: SectionCurveTone;
  readonly logo: NavbarConfig["logo"];
  readonly logoHeightClass: string;
  readonly links: readonly NavLink[];
  readonly labels: Readonly<Record<string, string>>;
  readonly buttonsLeft: readonly NavbarButtonView[];
  readonly buttonsRight: readonly NavbarButtonView[];
  /** ปุ่มแรกที่ใช้แทน CTA เดิม (ใช้ในเมนูมือถือ) */
  readonly mobileButtons: readonly NavbarButtonView[];
};

/*
 * ⚠️ บันไดขนาดโลโก้ย้ายไปอยู่ที่ `lib/chrome/logo-size.ts` (รอบที่ 310)
 * ต้นเหตุที่ต้องย้าย: ของเดิม `md` = `h-8 sm:h-9 lg:h-12` และ `lg` = `h-11 sm:h-12`
 * ⇒ ที่จอ ≥ 1024px ทั้งคู่ได้ 48px เท่ากัน ⇒ เลือก "ใหญ่" แล้วไม่เห็นความต่าง (เคสจริงจากเจ้าของ)
 */
const ROW_HEIGHTS: Readonly<Record<NavbarHeight, string>> = {
  compact: "h-14 lg:h-16",
  normal: "h-16 lg:h-[4.5rem]",
  tall: "h-20 lg:h-24",
};

/** พื้นหลัง = token เท่านั้น + บอกว่าต้องใช้สีตัวอักษรแบบ "บนพื้นเข้ม" หรือไม่ */
const BACKGROUNDS: Readonly<
  Record<
    NavbarBackground,
    { readonly header: string; readonly nav: string; readonly onDark: boolean; readonly curveTone: SectionCurveTone }
  >
> = {
  surface: {
    header: "sticky top-0 z-40 border-b border-line site-picked-white backdrop-blur-md",
    nav: "hidden border-t border-line lg:block",
    onDark: false,
    curveTone: "site-white",
  },
  cream: {
    header: "sticky top-0 z-40 border-b border-line site-color-cream backdrop-blur-md",
    nav: "hidden border-t border-line lg:block",
    onDark: false,
    curveTone: "site-cream",
  },
  transparent: {
    header: "sticky top-0 z-40 bg-transparent",
    nav: "hidden lg:block",
    onDark: false,
    /* โปร่งใส = ไม่มีเนินสี ไม่งั้นจะกลายเป็นแถบสีของ section มาทับภาพ */
    curveTone: "transparent",
  },
  brand: {
    /* เส้นคั่น/ขอบเป็น on-brand (แดงบนแดงเดิมมองไม่เห็น) — รอบที่ 313 */
    header: "sticky top-0 z-40 border-b border-on-brand/25 site-color-brand",
    nav: "hidden border-t border-on-brand/25 lg:block",
    onDark: true,
    curveTone: "site-brand",
  },
  theme: {
    header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-surface",
    nav: "hidden border-t border-on-brand/25 lg:block site-theme-surface",
    onDark: true,
    curveTone: "theme",
  },
  ink: {
    /*
     * พื้น "ดำ" ต้องคงเป็นดำทั้ง light/dark — ใช้ `bg-ink` (token คงที่)
     * ห้ามใช้ `bg-fg` เพราะโหมดมืด `--fg` เป็นสีขาว ⇒ หัวเว็บกลายเป็นขาว (เคสจริง 2026-12-14)
     */
    header: "sticky top-0 z-40 border-b border-on-brand/20 site-color-ink",
    nav: "hidden border-t border-on-brand/20 lg:block",
    onDark: true,
    curveTone: "site-ink",
  },
  "palette-1": {
  header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-palette-1",
  nav: "hidden border-t border-on-brand/25 lg:block",
  onDark: true,
  curveTone: "palette-1",
  },
  "palette-2": {
  header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-palette-2",
  nav: "hidden border-t border-on-brand/25 lg:block",
  onDark: false,
  curveTone: "palette-2",
  },
  "palette-3": {
  header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-palette-3",
  nav: "hidden border-t border-on-brand/25 lg:block",
  onDark: false,
  curveTone: "palette-3",
  },
  "palette-4": {
  header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-palette-4",
  nav: "hidden border-t border-on-brand/25 lg:block",
  onDark: false,
  curveTone: "palette-4",
  },
  "palette-5": {
  header: "sticky top-0 z-40 border-b border-on-brand/25 site-theme-palette-5",
  nav: "hidden border-t border-on-brand/25 lg:block",
  onDark: false,
  curveTone: "palette-5",
  },
  "palette-6": {
  header: "sticky top-0 z-40 border-b border-line site-theme-palette-6",
  nav: "hidden border-t border-line lg:block",
  onDark: false,
  curveTone: "palette-6",
  },
};

/**
 * แถบประกาศบนสุด — พื้น/ตัวอักษร/ลิงก์ จับคู่กันเป็นชุดที่อ่านออก
 * `auto` = ค่าเริ่มต้น: เหลือง/แดงในโหมดสว่าง และดำ/ขาวในโหมดมืด (เคสจริง 2026-12-14)
 */
const TOPBAR_SPECIAL_STYLES: Readonly<
  Record<"auto" | "ink" | "theme", { readonly className: string; readonly linkClassName: string }>
> = {
  auto: {
    className: "site-picked-yellow dark:site-color-ink",
    linkClassName: "text-accent-on-yellow dark:text-on-brand",
  },
  ink: {
    className: "site-color-ink",
    linkClassName: "text-on-brand",
  },
  theme: {
    className: "relative site-theme-accent",
    linkClassName: "text-on-brand",
  },
};

const TOPBAR_LEGACY_SLOTS: Partial<Record<TopbarBackground, ThemePaletteSlot>> = {
  brand: "palette-1",
  yellow: "palette-3",
  cream: "palette-4",
  surface: "palette-6",
};

const NAVBAR_LEGACY_SLOTS: Partial<Record<NavbarBackground, ThemePaletteSlot>> = {
  brand: "palette-1",
  cream: "palette-4",
  surface: "palette-6",
};

function themePaletteClass(slot: ThemePaletteSlot): string {
  return `site-theme-${slot}`;
}

function topbarStyleOf(background: TopbarBackground, siteTheme: SiteThemeId) {
  if (background === "auto" || background === "ink" || background === "theme") {
    return TOPBAR_SPECIAL_STYLES[background];
  }
  const slot = isThemePaletteSlot(background) ? background : TOPBAR_LEGACY_SLOTS[background];
  if (slot === undefined) return TOPBAR_SPECIAL_STYLES.auto;
  return {
    className: themePaletteClass(slot),
    linkClassName: isDarkThemePaletteSlot(slot, siteTheme) ? "text-on-brand" : "text-accent",
  };
}

const BUTTON_TONES: Readonly<Record<NavbarButtonTone, string>> = {
  brand: "rounded-full bg-brand-red px-5 py-2.5 text-sm font-semibold text-on-brand transition-opacity hover:opacity-90",
  contrast: "rounded-full bg-fg px-5 py-2.5 text-sm font-semibold text-bg transition-opacity hover:opacity-90",
  outline: "rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-fg transition-colors hover:bg-bg-subtle",
};

/**
 * ปุ่มบนพื้นเข้ม/พื้นแดง (รอบที่ 313 · เคสจริงจากเจ้าของ: "ตัวอักษรจม")
 * - พื้นแดง: ปุ่มแดง (`bg-brand-red`) จะกลืนหายไปกับพื้น ⇒ กลับด้านเป็นปุ่มขาว + ตัวอักษรแดง (4.8:1)
 * - พื้นดำ (`ink`): ตัวอักษร/เส้นขอบต้องเป็น on-brand ไม่ใช่ `text-fg`
 */
const BUTTON_TONES_ON_DARK: Readonly<Record<NavbarButtonTone, string>> = {
  brand: "rounded-full bg-on-brand px-5 py-2.5 text-sm font-semibold text-brand-red transition-opacity hover:opacity-90",
  contrast: "rounded-full bg-on-brand px-5 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90",
  outline:
    "rounded-full border border-on-brand/50 px-5 py-2.5 text-sm font-semibold text-on-brand transition-colors hover:bg-on-brand/10",
};

/** แปลงปลายทาง: ลิงก์ในเว็บต้องเติม prefix ภาษา · ลิงก์นอก/mailto/tel/anchor คงเดิม */
export function resolveHref(locale: Locale, href: string): string {
  if (!href.startsWith("/")) return href;
  const [path, hash] = href.split("#");
  const base = localePath(locale, path === undefined || path === "" ? "/" : path);
  return hash === undefined || hash === "" ? base : `${base}#${hash}`;
}

/** เลือกข้อความตามภาษา — ว่าง = ถอยไปภาษาไทย (กติกาเดียวกับ footer) */
function pickLocalized(value: { readonly th: string; readonly en: string }, locale: Locale): string {
  return locale === "en" && value.en.trim() !== "" ? value.en : value.th;
}

/**
 * แปลงค่าตั้งแถบประกาศ → สิ่งที่หัวเว็บใช้
 * - ปิดไว้/ข้อความว่าง = `null` (ไม่เรนเดอร์ทั้งแถบ)
 * - ลิงก์ว่าง = ไม่แสดงป้ายลิงก์
 * - `auto` เปลี่ยนเป็นดำ/ขาวเองในโหมดมืด
 */
export function resolveTopbarView(
  topbar: NavbarTopbar | null,
  locale: Locale,
  messages: Messages,
  siteTheme: SiteThemeId = "brand",
): TopbarView | null {
  const config: NavbarTopbar =
    topbar === null
      ? {
          enabled: true,
          message: { th: messages.topbar.announcement, en: messages.topbar.announcement },
          linkLabel: { th: messages.topbar.announcementLink, en: messages.topbar.announcementLink },
          href: "/news",
          background: "auto",
        }
      : topbar;

  if (!config.enabled) return null;

  const message = pickLocalized(config.message, locale).trim();
  if (message === "") return null;

  const linkLabel = pickLocalized(config.linkLabel, locale).trim();
  const rawHref = config.href.trim();
  const href = rawHref === "" || linkLabel === "" ? "" : resolveHref(locale, rawHref);
  const style = topbarStyleOf(config.background, siteTheme);

  return {
    className: `relative ${style.className}`,
    linkClassName: style.linkClassName,
    message,
    linkLabel: href === "" ? "" : linkLabel,
    href,
  };
}

export function resolveNavbarView(
  config: NavbarConfig | null,
  locale: Locale,
  messages: Messages,
  fallbackLinks: readonly NavLink[],
  fallbackCta: { readonly href: string; readonly label: string },
  siteTheme: SiteThemeId = "brand",
): NavbarView {
  /* ── ยังไม่ตั้งค่า: ของเดิมทั้งดุ้น (ห้ามเปลี่ยน) ── */
  if (config === null) {
    const labels: Record<string, string> = {};
    for (const link of fallbackLinks) labels[link.id] = messages.nav[link.labelKey];

    return {
      topbar: resolveTopbarView(null, locale, messages, siteTheme),
      headerClass: BACKGROUNDS.surface.header,
      rowClass: ROW_HEIGHTS.normal,
      onDark: false,
      navBarClass: BACKGROUNDS.surface.nav,
      textColorClass: themeTextColorClass("auto"),
      textSizeClass: themeTextSizeClass("md"),
      curveTone: BACKGROUNDS.surface.curveTone,
      logo: null,
      logoHeightClass: logoHeightClass(NAVBAR_LOGO_HEIGHTS, DEFAULT_LOGO_SIZE),
      links: fallbackLinks,
      labels,
      buttonsLeft: [],
      buttonsRight: [
        {
          id: "cta",
          label: fallbackCta.label,
          href: fallbackCta.href,
          icon: "none",
          tone: "brand",
          className: BUTTON_TONES.brand,
        },
      ],
      mobileButtons: [
        {
          id: "cta",
          label: fallbackCta.label,
          href: fallbackCta.href,
          icon: "none",
          tone: "brand",
          className: BUTTON_TONES.brand,
        },
      ],
    };
  }

  const background = BACKGROUNDS[config.background];
  const backgroundSlot = isThemePaletteSlot(config.background)
    ? config.background
    : NAVBAR_LEGACY_SLOTS[config.background];
  const onDark = backgroundSlot === undefined ? background.onDark : isDarkThemePaletteSlot(backgroundSlot, siteTheme);
  const textColorClass = themeTextColorClass(
    safeThemeTextColor(siteTheme, textSurfaceForNavbarBackground(config.background), config.textColor),
  );
  const textSizeClass = themeTextSizeClass(config.textSize);
  const labels: Record<string, string> = {};

  const links: NavLink[] = config.items.map((item) => {
    const label = item.label[locale].trim() === "" ? item.label.th : item.label[locale];
    labels[item.id] = label;
    return {
      id: item.id,
      /* ใช้ labelKey ของตัวเองเป็น "fallback" เท่านั้น — ข้อความจริงมาจาก `labels` */
      labelKey: "home",
      href: resolveHref(locale, item.href),
      exact: item.href === "/" || item.href === "",
      icon: item.icon,
    };
  });

  /* บนพื้นเข้ม/พื้นแดงต้องใช้ชุดคลาสกลับด้าน ไม่งั้นปุ่มแดงจมไปกับพื้น */
  const tones = onDark ? BUTTON_TONES_ON_DARK : BUTTON_TONES;

  const toButton = (button: NavbarConfig["buttons"][number]): NavbarButtonView => ({
    id: button.id,
    label: button.label[locale].trim() === "" ? button.label.th : button.label[locale],
    href: resolveHref(locale, button.href),
    icon: button.icon,
    tone: button.tone,
    className: tones[button.tone],
  });

  const all = config.buttons.map(toButton);

  return {
    topbar: resolveTopbarView(config.topbar, locale, messages, siteTheme),
    headerClass: background.header,
    rowClass: ROW_HEIGHTS[config.height],
    onDark,
    navBarClass: background.nav,
    textColorClass,
    textSizeClass,
    curveTone: background.curveTone,
    logo: config.logo,
    logoHeightClass: logoHeightClass(NAVBAR_LOGO_HEIGHTS, config.logoSize),
    links,
    labels,
    buttonsLeft: all.filter((_entry, index) => config.buttons[index]?.position === "left"),
    buttonsRight: all.filter((_entry, index) => config.buttons[index]?.position === "right"),
    mobileButtons: all,
  };
}
