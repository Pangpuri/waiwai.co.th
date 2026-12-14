import { localePath, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/th";
import { textSurfaceForFooterBackground, type FooterBackground, type FooterConfig } from "@/lib/chrome/footer";
import { DEFAULT_LOGO_SIZE, FOOTER_LOGO_HEIGHTS, logoHeightClass } from "@/lib/chrome/logo-size";
import {
  isDarkThemePaletteSlot,
  isThemePaletteSlot,
  safeThemeTextColor,
  themeTextColorClass,
  themeTextSizeClass,
  type SiteThemeId,
  type ThemePaletteSlot,
} from "@/lib/chrome/theme";
import type { NavIconKey } from "@/lib/chrome/navbar";
import type { SectionCurveTone } from "@/features/shell/ui/section-curve";

/**
 * แปลงค่าตั้ง "ท้ายเว็บ" → สิ่งที่ตัวเรนเดอร์ใช้จริง (pure — ทดสอบได้)
 *
 * ⚠️ `config = null` (ยังไม่ตั้งค่า/อ่านไม่ได้) ต้องให้ผล **เหมือนเว็บเดิมเป๊ะ**
 *    ค่าเริ่มต้นในฟังก์ชันนี้จึงต้องตรงกับ `SiteFooter` เดิมทุกคลาส
 */

export type FooterViewLink = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: NavIconKey;
  readonly external: boolean;
};

export type FooterViewGroup = {
  readonly id: string;
  readonly title: string;
  readonly links: readonly FooterViewLink[];
};

export type FooterViewSocial = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: NavIconKey;
};

export type FooterView = {
  readonly footerClass: string;
  readonly onDark: boolean;
  readonly textColorClass: string;
  readonly textSizeClass: string;
  /** โทนของเนินขอบบนท้ายเว็บ — ต้องตรงกับพื้น footer (ไม่ใช่ครีมตายตัว) */
  readonly curveTone: SectionCurveTone;
  readonly logo: FooterConfig["logo"];
  /** คลาสความสูงของโลโก้ — มาจากค่าตั้ง "ขนาดโลโก้" (รอบที่ 310) */
  readonly logoHeightClass: string;
  readonly about: string;
  readonly contact: { readonly address: string; readonly phone: string; readonly email: string };
  readonly groups: readonly FooterViewGroup[];
  readonly socials: readonly FooterViewSocial[];
  readonly rights: string;
  /* ป้ายกำกับหัวข้อ (มาจากพจนานุกรม — ผู้ใช้แก้ไม่ได้ใน W3) */
  readonly labels: {
    readonly address: string;
    readonly phone: string;
    readonly email: string;
    readonly follow: string;
    readonly newWindow: string;
    readonly privacy: string;
    readonly cookies: string;
  };
  readonly privacyHref: string;
  readonly cookiesHref: string;
};

const BACKGROUNDS: Readonly<
  Record<FooterBackground, { readonly className: string; readonly onDark: boolean; readonly curveTone: SectionCurveTone }>
> = {
  cream: { className: "relative site-color-cream", onDark: false, curveTone: "site-cream" },
  surface: { className: "relative site-picked-white", onDark: false, curveTone: "site-white" },
  /* พื้น "ดำ" ต้องคงเป็นดำทั้ง light/dark — `bg-fg` กลายเป็นขาวในโหมดมืด (เคสจริง 2026-12-14) */
  ink: { className: "relative site-color-ink", onDark: true, curveTone: "site-ink" },
  brand: { className: "relative site-color-brand", onDark: true, curveTone: "site-brand" },
  theme: { className: "relative site-theme-surface", onDark: true, curveTone: "theme" },
  "palette-1": { className: "relative site-theme-palette-1", onDark: true, curveTone: "palette-1" },
  "palette-2": { className: "relative site-theme-palette-2", onDark: false, curveTone: "palette-2" },
  "palette-3": { className: "relative site-theme-palette-3", onDark: false, curveTone: "palette-3" },
  "palette-4": { className: "relative site-theme-palette-4", onDark: false, curveTone: "palette-4" },
  "palette-5": { className: "relative site-theme-palette-5", onDark: false, curveTone: "palette-5" },
  "palette-6": { className: "relative site-theme-palette-6", onDark: false, curveTone: "palette-6" },
};

const FOOTER_LEGACY_SLOTS: Partial<Record<FooterBackground, ThemePaletteSlot>> = {
  brand: "palette-1",
  cream: "palette-4",
  surface: "palette-6",
};

/** ลิงก์ในเว็บต้องเติม prefix ภาษา · ลิงก์นอก/mailto/tel คงเดิม */
export function resolveFooterHref(locale: Locale, href: string): string {
  if (href === "" || !href.startsWith("/")) return href;
  const [path, hash] = href.split("#");
  const base = localePath(locale, path === undefined || path === "" ? "/" : path);
  return hash === undefined || hash === "" ? base : `${base}#${hash}`;
}

export function resolveFooterView(
  config: FooterConfig | null,
  locale: Locale,
  messages: Messages,
  fallback: {
    readonly columns: readonly {
      readonly id: string;
      readonly title: string;
      readonly links: readonly { readonly id: string; readonly label: string; readonly href: string }[];
    }[];
    readonly socials: readonly { readonly id: string; readonly label: string; readonly href: string }[];
    /** ข้อมูลติดต่อเดิม (จาก lib/site.ts) — ใช้เมื่อยังไม่ตั้งค่าในหลังบ้าน */
    readonly contact: { readonly address: string; readonly phone: string; readonly email: string };
  },
  siteTheme: SiteThemeId = "brand",
): FooterView {
  const labels = {
    address: messages.footer.contactAddress,
    phone: messages.footer.contactPhone,
    email: messages.footer.contactEmail,
    follow: messages.footer.followColumn,
    newWindow: messages.a11y.newWindow,
    privacy: messages.footer.links.privacy,
    cookies: messages.footer.links.cookies,
  };

  /* ── ยังไม่ตั้งค่า: ของเดิมทั้งดุ้น ── */
  if (config === null) {
    return {
      footerClass: BACKGROUNDS.cream.className,
      onDark: false,
      textColorClass: themeTextColorClass("auto"),
      textSizeClass: themeTextSizeClass("md"),
      curveTone: BACKGROUNDS.cream.curveTone,
      logo: null,
      logoHeightClass: logoHeightClass(FOOTER_LOGO_HEIGHTS, DEFAULT_LOGO_SIZE),
      about: messages.footer.about,
      contact: fallback.contact,
      groups: fallback.columns.map((column) => ({
        id: column.id,
        title: column.title,
        links: column.links.map((link) => ({
          id: link.id,
          label: link.label,
          href: link.href,
          icon: "none",
          external: false,
        })),
      })),
      socials: fallback.socials.map((item) => ({ id: item.id, label: item.label, href: item.href, icon: "none" })),
      rights: messages.footer.rights,
      labels,
      privacyHref: localePath(locale, "/privacy"),
      cookiesHref: localePath(locale, "/cookie-policy"),
    };
  }

  const background = BACKGROUNDS[config.background];
  const backgroundSlot = isThemePaletteSlot(config.background)
    ? config.background
    : FOOTER_LEGACY_SLOTS[config.background];
  const pick = (value: { readonly th: string; readonly en: string }): string =>
    locale === "en" && value.en.trim() !== "" ? value.en : value.th;

  return {
    footerClass: background.className,
    onDark: backgroundSlot === undefined ? background.onDark : isDarkThemePaletteSlot(backgroundSlot, siteTheme),
    textColorClass: themeTextColorClass(
      safeThemeTextColor(siteTheme, textSurfaceForFooterBackground(config.background), config.textColor),
    ),
    textSizeClass: themeTextSizeClass(config.textSize),
    curveTone: background.curveTone,
    logo: config.logo,
    logoHeightClass: logoHeightClass(FOOTER_LOGO_HEIGHTS, config.logoSize),
    about: pick(config.about),
    contact: {
      address: pick(config.contact.address),
      phone: config.contact.phone,
      email: config.contact.email,
    },
    groups: config.groups.map((group) => ({
      id: group.id,
      title: pick(group.title),
      links: group.links.map((link) => ({
        id: link.id,
        label: pick(link.label),
        href: resolveFooterHref(locale, link.href),
        icon: link.icon,
        external: /^https?:/i.test(link.href),
      })),
    })),
    socials: config.socials.map((item) => ({
      id: item.id,
      label: pick(item.label),
      href: item.href,
      icon: item.icon,
    })),
    rights: pick(config.rights),
    labels,
    privacyHref: localePath(locale, "/privacy"),
    cookiesHref: localePath(locale, "/cookie-policy"),
  };
}

/**
 * ลิงก์ "เมนูลัด" สำหรับท้ายเว็บบนมือถือ (2026-11-12)
 *
 * ทำไมต้องมี: footer มือถือยาว ~820px — เมนู 3 คอลัมน์กินพื้นที่มาก และลิงก์ส่วนใหญ่ซ้ำกับ header
 * ⇒ รวบเป็นลิงก์แถวเดียวแบบ wrap โดย
 * - ตัด `privacy`/`cookies` ที่ซ้ำกับแถวลิขสิทธิ์ด้านล่างอยู่แล้ว
 * - ตัดลิงก์ที่ href ซ้ำกัน (เช่น FAQ กับ Contact ที่ชี้หน้าเดียวกัน)
 * - จำกัดจำนวน (ค่าเริ่มต้น 8) เพื่อไม่ให้กลับยาวอีกถ้าผู้ดูแลเพิ่มลิงก์ในอนาคต
 *
 * ⚠️ ตรรกะล้วน (ไม่แตะ DOM) ⇒ เทสต์ได้ · ลิงก์จริงยังคงอยู่ใน `groups` สำหรับจอใหญ่/SEO
 */
export function compactFooterLinks(view: FooterView, limit = 8): readonly FooterViewLink[] {
  const max = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 8;
  const seen = new Set<string>();
  const links: FooterViewLink[] = [];

  for (const group of view.groups) {
    for (const link of group.links) {
      if (link.href === view.privacyHref || link.href === view.cookiesHref) continue;
      if (seen.has(link.href)) continue;
      seen.add(link.href);
      links.push(link);
      if (links.length >= max) return links;
    }
  }

  return links;
}
