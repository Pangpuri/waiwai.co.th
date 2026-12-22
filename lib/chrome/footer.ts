import { buildFooterColumns } from "@/features/shell/nav";
import { isSafeHref } from "@/lib/blocks/types";
import { DEFAULT_LOGO_SIZE, isLogoSize, type LogoSize } from "@/lib/chrome/logo-size";
import type { NavIconKey } from "@/lib/chrome/navbar";
import { isNavIconKey } from "@/lib/chrome/navbar";
import type { LocalizedValue } from "@/lib/content/types";
import type { Messages } from "@/lib/i18n/messages/th";
import { SITE } from "@/lib/site";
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
 * ตั้งค่า "ท้ายเว็บ (footer)" — ส่วนกลางของเว็บ แก้ได้จากหลังบ้าน (W3)
 *
 * ตามแผน WP-model: *"Layout Templates — เค้าโครงหน้าหลัก เช่น Header, Footer … ที่เลือกสลับสไตล์ได้"*
 * ⚠️ ค่าเริ่มต้น = ท้ายเว็บปัจจุบันในโค้ดเป๊ะ ๆ ⇒ **ไม่ตั้งค่า = หน้าเว็บเหมือนเดิมทุกไบต์**
 * ⚠️ สีเลือกจากพาเลตต์ 6 ตำแหน่งของธีมปัจจุบันหรือ special option · ไอคอนใช้ชุดที่เขียนเอง (`nav-icon.tsx`)
 */

export const FOOTER_PAGE_KEY = "chrome-footer";
export const MAX_FOOTER_GROUPS = 4;
export const MAX_FOOTER_LINKS = 8;
export const MAX_FOOTER_SOCIALS = 6;
export const MAX_FOOTER_LABEL_LENGTH = 40;
/**
 * เพดานของ "ข้อความยาว" (คำอธิบายท้ายเว็บ · ที่อยู่ · ข้อความลิขสิทธิ์)
 *
 * 🐞 รอบที่ 312 (เคสจริงจากเจ้าของ): ที่อยู่เต็ม "42/1 ถนนเพชรเกษม ตำบลอ้อมใหญ่ อำเภอสามพราน จ.นครปฐม"
 * ถูกตัดเหลือ "…อำเภอสามพร" เพราะ **ทุกช่อง** ใช้เพดาน 40 ตัวอักษรของ label ป้ายสั้น
 * ⇒ แยกเพดานของข้อความยาวออกจาก label และ **ไม่ตัดเงียบ ๆ** (เกินเพดาน = รายงานปัญหา ไม่บันทึก)
 */
export const MAX_FOOTER_TEXT_LENGTH = 600;

export type FooterBackground = "surface" | "cream" | "ink" | "brand" | ThemePaletteSlot | "theme";

export const FOOTER_BACKGROUNDS: readonly {
  readonly value: FooterBackground;
  readonly label: string;
  readonly swatchClass: string;
}[] = [
  { value: "cream", label: "ครีม (ค่าเดิม)", swatchClass: "site-color-swatch-cream" },
  { value: "surface", label: "ขาว", swatchClass: "site-color-swatch-white" },
  { value: "ink", label: "ดำ", swatchClass: "site-color-swatch-ink" },
  { value: "brand", label: "แดงแบรนด์", swatchClass: "site-color-swatch-brand" },
  { value: "theme", label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
];

export function footerBackgroundChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "ink" as const, label: "ดำ", swatchClass: "site-color-swatch-ink" },
    { value: "theme" as const, label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
  ];
}

export function textSurfaceForFooterBackground(background: FooterBackground): ThemeTextSurface {
  if (background === "theme") return "theme";
  if (background === "ink") return "ink";
  if (isThemePaletteSlot(background)) return background;
  if (background === "brand") return "palette-1";
  if (background === "cream") return "palette-4";
  return "palette-6";
}

export type FooterLink = {
  readonly id: string;
  readonly label: LocalizedValue;
  readonly href: string;
  readonly icon: NavIconKey;
};

export type FooterGroup = {
  readonly id: string;
  readonly title: LocalizedValue;
  readonly links: readonly FooterLink[];
};

export type FooterSocial = {
  readonly id: string;
  readonly label: LocalizedValue;
  readonly href: string;
  readonly icon: NavIconKey;
};

export type FooterLogo = {
  readonly path: string;
  readonly altTh: string;
  readonly altEn: string;
};

export type FooterConfig = {
  readonly logo: FooterLogo | null;
  /** ขนาดโลโก้ — แหล่งความจริงเดียวอยู่ที่ `lib/chrome/logo-size.ts` (รอบที่ 310) */
  readonly logoSize: LogoSize;
  readonly about: LocalizedValue;
  readonly contact: {
    readonly address: LocalizedValue;
    readonly phone: string;
    readonly email: string;
  };
  readonly groups: readonly FooterGroup[];
  readonly socials: readonly FooterSocial[];
  readonly rights: LocalizedValue;
  readonly background: FooterBackground;
  readonly textColor?: ThemeTextColor;
  readonly textSize?: ThemeTextSize;
};

/* ── ค่าเริ่มต้น = ท้ายเว็บปัจจุบัน (ห้ามเปลี่ยนพฤติกรรมเดิม) ─────────────────── */

export function defaultFooterConfig(messages: Messages): FooterConfig {
  const columns = buildFooterColumns("th");

  const groups: FooterGroup[] = columns.map((column) => ({
    id: column.id,
    title: { th: messages.footer[column.titleKey], en: messages.footer[column.titleKey] },
    links: column.links.map((link) => ({
      id: `${column.id}-${link.labelKey}`,
      label: { th: messages.footer.links[link.labelKey], en: messages.footer.links[link.labelKey] },
      /* เก็บเป็นพาธ (ไม่รวม prefix ภาษา) — ตัวแปลงเป็น URL จริงอยู่ที่ footer-view */
      href: link.href.replace(/^\/(th|en)(?=\/|$)/, "") || "/",
      icon: "none" as const,
    })),
  }));

  const socials: FooterSocial[] = SITE.social.map((item) => ({
    id: item.id,
    label: { th: item.label, en: item.label },
    href: item.href,
    icon: isNavIconKey(item.id) ? item.id : "none",
  }));

  return {
    logo: null,
    logoSize: DEFAULT_LOGO_SIZE,
    about: { th: messages.footer.about, en: messages.footer.about },
    contact: {
      address: { th: SITE.contact.address, en: SITE.contact.addressEn },
      phone: SITE.contact.phone,
      email: SITE.contact.email,
    },
    groups,
    socials,
    rights: { th: messages.footer.rights, en: messages.footer.rights },
    background: "cream",
    textColor: "auto",
    textSize: "md",
  };
}

/* ── อ่านข้อมูลจากหลังบ้าน (ไม่เชื่อข้อมูลที่ส่งมา) ─────────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * อ่านข้อความสองภาษา + บังคับเพดานความยาว
 *
 * ⚠️ รอบที่ 312: **ห้ามตัดเงียบ ๆ** — ถ้าเกินเพดานให้ใส่ปัญหาเพื่อให้การบันทึกล้มเหลว
 * (ผู้ใช้เห็นข้อความบอกชื่อช่อง) แทนที่จะเก็บข้อความที่ถูกตัดแล้วเข้าใจผิดว่าบันทึกครบ
 */
function toText(
  value: unknown,
  fallback: LocalizedValue,
  limit: number,
  path: string,
  problems: string[],
): LocalizedValue {
  if (!isRecord(value)) return fallback;
  const th = typeof value["th"] === "string" ? value["th"] : fallback.th;
  const en = typeof value["en"] === "string" ? value["en"] : fallback.en;

  if (th.length > limit) problems.push(`${path}.th: ยาวเกิน ${limit} ตัวอักษร (มี ${th.length})`);
  if (en.length > limit) problems.push(`${path}.en: ยาวเกิน ${limit} ตัวอักษร (มี ${en.length})`);

  return { th: th.slice(0, limit), en: en.slice(0, limit) };
}

export type FooterParseResult =
  | { readonly ok: true; readonly config: FooterConfig }
  | { readonly ok: false; readonly problems: readonly string[] };

export function parseFooterConfig(raw: unknown, messages: Messages): FooterParseResult {
  const fallback = defaultFooterConfig(messages);
  if (!isRecord(raw)) return { ok: false, problems: ["ข้อมูลที่ส่งมาไม่ใช่ออบเจ็กต์"] };

  const problems: string[] = [];

  let logo: FooterLogo | null = null;
  const rawLogo = raw["logo"];
  if (isRecord(rawLogo)) {
    const path = typeof rawLogo["path"] === "string" ? rawLogo["path"].trim() : "";
    if (path !== "") {
      logo = {
        path,
        altTh: typeof rawLogo["altTh"] === "string" ? rawLogo["altTh"] : "",
        altEn: typeof rawLogo["altEn"] === "string" ? rawLogo["altEn"] : "",
      };
    }
  }

  const rawGroups = raw["groups"];
  if (rawGroups !== undefined && !Array.isArray(rawGroups)) problems.push("groups: ต้องเป็นรายการ");
  const groupList = Array.isArray(rawGroups) ? rawGroups.slice(0, MAX_FOOTER_GROUPS) : fallback.groups;

  const groups: FooterGroup[] = [];
  groupList.forEach((entry, index) => {
    if (!isRecord(entry)) {
      problems.push(`groups[${index}]: ต้องเป็นออบเจ็กต์`);
      return;
    }
    const rawLinks = Array.isArray(entry["links"]) ? entry["links"].slice(0, MAX_FOOTER_LINKS) : [];
    const links: FooterLink[] = [];
    rawLinks.forEach((link, linkIndex) => {
      if (!isRecord(link)) {
        problems.push(`groups[${index}].links[${linkIndex}]: ต้องเป็นออบเจ็กต์`);
        return;
      }
      links.push({
        id: typeof link["id"] === "string" && link["id"] !== "" ? link["id"] : `${index}-${linkIndex}`,
        label: toText(link["label"], { th: "", en: "" }, MAX_FOOTER_LABEL_LENGTH, `groups[${index}].links[${linkIndex}].label`, problems),
        href: typeof link["href"] === "string" ? link["href"].trim() : "",
        icon: isNavIconKey(link["icon"]) ? link["icon"] : "none",
      });
    });

    groups.push({
      id: typeof entry["id"] === "string" && entry["id"] !== "" ? entry["id"] : `group-${index + 1}`,
      title: toText(entry["title"], { th: "", en: "" }, MAX_FOOTER_LABEL_LENGTH, `groups[${index}].title`, problems),
      links,
    });
  });

  const rawSocials = raw["socials"];
  if (rawSocials !== undefined && !Array.isArray(rawSocials)) problems.push("socials: ต้องเป็นรายการ");
  const socialList = Array.isArray(rawSocials) ? rawSocials.slice(0, MAX_FOOTER_SOCIALS) : fallback.socials;

  const socials: FooterSocial[] = [];
  socialList.forEach((entry, index) => {
    if (!isRecord(entry)) {
      problems.push(`socials[${index}]: ต้องเป็นออบเจ็กต์`);
      return;
    }
    socials.push({
      id: typeof entry["id"] === "string" && entry["id"] !== "" ? entry["id"] : `social-${index + 1}`,
      label: toText(entry["label"], { th: "", en: "" }, MAX_FOOTER_LABEL_LENGTH, `socials[${index}].label`, problems),
      href: typeof entry["href"] === "string" ? entry["href"].trim() : "",
      icon: isNavIconKey(entry["icon"]) ? entry["icon"] : "none",
    });
  });

  const rawContact = isRecord(raw["contact"]) ? raw["contact"] : {};

  const config: FooterConfig = {
    logo,
    logoSize: isLogoSize(raw["logoSize"]) ? raw["logoSize"] : fallback.logoSize,
    about: toText(raw["about"], fallback.about, MAX_FOOTER_TEXT_LENGTH, "about", problems),
    contact: {
      address: toText(rawContact["address"], fallback.contact.address, MAX_FOOTER_TEXT_LENGTH, "contact.address", problems),
      phone: typeof rawContact["phone"] === "string" ? rawContact["phone"].slice(0, 40) : fallback.contact.phone,
      email: typeof rawContact["email"] === "string" ? rawContact["email"].slice(0, 80) : fallback.contact.email,
    },
    groups,
    socials,
    rights: toText(raw["rights"], fallback.rights, MAX_FOOTER_TEXT_LENGTH, "rights", problems),
    background: (["surface", "cream", "ink", "brand", ...THEME_PALETTE_SLOTS, "theme"] as const).includes(raw["background"] as FooterBackground)
      ? (raw["background"] as FooterBackground)
      : fallback.background,
    textColor: isThemeTextColor(raw["textColor"]) ? raw["textColor"] : "auto",
    textSize: isThemeTextSize(raw["textSize"]) ? raw["textSize"] : "md",
  };

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, config };
}

/* ── ตรวจความถูกต้อง ──────────────────────────────────────────────────────── */

export type FooterIssue = {
  readonly severity: "error" | "warning";
  readonly code: string;
  readonly path: string;
  readonly detail: string | null;
};

export function validateFooterConfig(config: FooterConfig): readonly FooterIssue[] {
  const issues: FooterIssue[] = [];

  if (config.groups.length === 0) {
    issues.push({ severity: "error", code: "no-groups", path: "groups", detail: "ต้องมีอย่างน้อย 1 คอลัมน์" });
  }

  const seen = new Set<string>();
  config.groups.forEach((group, index) => {
    const base = `groups[${index}]`;
    if (group.title.th.trim() === "") {
      issues.push({ severity: "error", code: "empty-th", path: `${base}.title.th`, detail: null });
    }
    if (seen.has(group.id)) issues.push({ severity: "error", code: "duplicate-id", path: `${base}.id`, detail: null });
    seen.add(group.id);

    group.links.forEach((link, linkIndex) => {
      const path = `${base}.links[${linkIndex}]`;
      if (link.label.th.trim() === "") issues.push({ severity: "error", code: "empty-th", path: `${path}.label.th`, detail: null });
      if (link.href === "") issues.push({ severity: "error", code: "empty-href", path: `${path}.href`, detail: null });
      else if (!isSafeHref(link.href)) issues.push({ severity: "error", code: "bad-href", path: `${path}.href`, detail: null });
    });
  });

  config.socials.forEach((social, index) => {
    const path = `socials[${index}]`;
    if (social.label.th.trim() === "") issues.push({ severity: "error", code: "empty-th", path: `${path}.label.th`, detail: null });
    if (social.href !== "" && !isSafeHref(social.href)) {
      issues.push({ severity: "error", code: "bad-href", path: `${path}.href`, detail: null });
    }
  });

  if (config.contact.email !== "" && !config.contact.email.includes("@")) {
    issues.push({ severity: "error", code: "bad-email", path: "contact.email", detail: null });
  }

  if (config.logo !== null) {
    if (config.logo.path.includes("://") || config.logo.path.startsWith("//")) {
      issues.push({ severity: "error", code: "media-path-is-url", path: "logo.path", detail: "ต้องเป็นพาธ (มติ D9)" });
    } else if (!config.logo.path.startsWith("/")) {
      issues.push({ severity: "error", code: "bad-path", path: "logo.path", detail: "พาธต้องขึ้นต้นด้วย /" });
    }
    if (config.logo.altTh.trim() === "") {
      issues.push({ severity: "error", code: "missing-alt", path: "logo.altTh", detail: "โลโก้ต้องมีคำอธิบายภาพ" });
    }
  }

  return issues;
}

export function footerErrorsOf(issues: readonly FooterIssue[]): readonly FooterIssue[] {
  return issues.filter((entry) => entry.severity === "error");
}

export type FooterPageLinkLabels = {
  readonly awards: LocalizedValue;
  readonly faq: LocalizedValue;
  readonly pr: LocalizedValue;
};

/**
 * เติมลิงก์หน้า "ส่วนท้ายเว็บ" (รางวัล · FAQ · ประชาสัมพันธ์) ให้กับ footer ที่บันทึกไว้แล้ว (รอบ 428)
 * - idempotent: มี href อยู่แล้ว = ไม่เพิ่มซ้ำ
 * - FAQ เดิมที่เคยชี้ `/contact` (ชื่อ support-faq) → เปลี่ยนเป็น `/faq`
 * - ใช้ตอนอัปเกรดค่าที่บันทึกใน DB (production มี chrome-footer ของตัวเอง) และเทสต์ได้
 */
export function ensureFooterPageLinks(config: FooterConfig, labels: FooterPageLinkLabels): FooterConfig {
  const groups = config.groups.map((group) => {
    if (group.id === "company") {
      if (group.links.some((link) => link.href === "/about/awards")) return group;
      return {
        ...group,
        links: [
          ...group.links,
          { id: "company-awards", label: labels.awards, href: "/about/awards", icon: "none" as const },
        ],
      };
    }

    if (group.id === "products") {
      if (group.links.some((link) => link.href === "/pr")) return group;
      return {
        ...group,
        links: [...group.links, { id: "products-pr", label: labels.pr, href: "/pr", icon: "none" as const }],
      };
    }

    if (group.id === "support") {
      const links = [...group.links];
      if (links.some((link) => link.href === "/faq")) return group;
      const legacyIndex = links.findIndex(
        (link) => link.id === "support-faq" || (link.href === "/contact" && /faq/i.test(link.id)),
      );
      if (legacyIndex >= 0) {
        links[legacyIndex] = { id: "support-faq", label: labels.faq, href: "/faq", icon: "none" as const };
        return { ...group, links };
      }

      const faqLink: FooterLink = { id: "support-faq", label: labels.faq, href: "/faq", icon: "none" };
      const privacyIndex = links.findIndex((link) => link.href === "/privacy" || link.href === "/cookie-policy");
      if (privacyIndex >= 0) links.splice(privacyIndex, 0, faqLink);
      else links.push(faqLink);
      return { ...group, links };
    }

    return group;
  });

  return { ...config, groups };
}
