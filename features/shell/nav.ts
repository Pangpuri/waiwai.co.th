import type { NavIconKey } from "@/lib/chrome/navbar";
import { localePath, type Locale } from "@/lib/i18n/config";
import { WHERE_TO_BUY_ANCHOR } from "@/lib/blocks/marketplace-links";
import type { Messages } from "@/lib/i18n/messages/th";

/**
 * แบบจำลองเมนู — pure module ไม่แตะ DOM/Next.js
 * เรียงเมนูหลักตาม IA เดิมของ waiwai.co.th (ตรวจจริง 2026-09-22)
 */

export type NavLabelKey = keyof Messages["nav"];
export type FooterLinkKey = keyof Messages["footer"]["links"];

export type NavDefinition = {
  readonly id: string;
  readonly labelKey: NavLabelKey;
  /** path แบบไม่รวม prefix ภาษา */
  readonly path: string;
  /**
   * ถ้ามี = ลิงก์ไปยัง anchor ในหน้านั้น (ไม่ต้องใส่ `#`)
   * ใช้กับปุ่ม "สั่งซื้อสินค้าออนไลน์" ที่พาไปยังส่วนช่องทางสั่งซื้อในหน้าแรก
   */
  readonly anchor?: string;
  /** true = ต้องตรงทั้งหมดจึงถือว่า active (ใช้กับหน้าแรก) */
  readonly exact: boolean;
};

export type NavLink = {
  readonly id: string;
  readonly labelKey: NavLabelKey;
  readonly href: string;
  readonly exact: boolean;
  /** ไอคอนที่เลือกจากหลังบ้าน (ไม่บังคับ — ของเดิมไม่มีไอคอน) */
  readonly icon?: NavIconKey;
};

/**
 * เมนูหลัก — ยึดรายการตามเว็บเดิม waiwai.co.th (ผู้ใช้ยืนยัน 2026-09-25)
 * ลำดับ: หน้าแรก · บริษัท · ใบรับรองมาตรฐาน · คณะผู้บริหาร · ผลิตภัณฑ์ ·
 *        เมนูอาหาร · ข่าวสาร & กิจกรรม · ร่วมงานกับไวไว · ติดต่อเรา
 *
 * ⚠️ บางปลายทางยังไม่ถูกสร้าง (ดู PRODUCT_ROADMAP.md § 9) — ตั้งใจให้เมนูตรง IA ก่อน
 *    ผู้ใช้จะทยอยส่งข้อมูลทีละส่วน แล้วค่อยเติมหน้าปลายทาง
 */
export const PRIMARY_NAV: readonly NavDefinition[] = [
  { id: "home", labelKey: "home", path: "/", exact: true },
  { id: "about", labelKey: "about", path: "/about", exact: true },
  { id: "certifications", labelKey: "certifications", path: "/about/certifications", exact: true },
  { id: "executives", labelKey: "executives", path: "/about/executives", exact: true },
  { id: "products", labelKey: "products", path: "/products", exact: false },
  { id: "recipes", labelKey: "recipes", path: "/recipes", exact: false },
  { id: "news", labelKey: "news", path: "/news", exact: false },
  { id: "careers", labelKey: "careers", path: "/careers", exact: false },
  { id: "contact", labelKey: "contact", path: "/contact", exact: false },
];

/**
 * ปุ่มหลักบน header (CTA) = "สั่งซื้อสินค้าออนไลน์"
 *
 * ยังไม่มีหน้า /where-to-buy จึงพาไปยังส่วน "ที่ซื้อสินค้า" ในหน้าแรก ที่มีปุ่ม
 * ปุ่มโลโก้ร้านค้า 7 ปุ่มอยู่จริง — ไม่ปล่อยให้ปุ่มหลักของเว็บไป 404
 * (เมื่อทำหน้า /where-to-buy เสร็จ ให้เปลี่ยน path กลับมาเป็น "/where-to-buy")
 */
export const HEADER_CTA: NavDefinition = {
  id: "shop-online",
  labelKey: "shopOnline",
  path: "/",
  /* รอบที่ 244: ชื่อ anchor มาจากแหล่งเดียวกับที่ตัวเรนเดอร์บล็อกใช้ — ห้ามพิมพ์ซ้ำ */
  anchor: WHERE_TO_BUY_ANCHOR,
  exact: false,
};

function toNavLink(item: NavDefinition, locale: Locale): NavLink {
  const base = localePath(locale, item.path);
  const href = item.anchor === undefined ? base : `${base}#${item.anchor}`;

  return {
    id: item.id,
    labelKey: item.labelKey,
    href,
    exact: item.exact,
  };
}

/** เมนูหลักของภาษาเป้าหมาย (ไม่รวมปุ่ม CTA) */
export function buildPrimaryNav(locale: Locale): readonly NavLink[] {
  return PRIMARY_NAV.map((item) => toNavLink(item, locale));
}

/** ปุ่ม CTA บน header ของภาษาเป้าหมาย */
export function buildHeaderCta(locale: Locale): NavLink {
  return toNavLink(HEADER_CTA, locale);
}

/** normalize path ก่อนเทียบ: ตัด trailing slash และ query ออก */
export function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split("?")[0]?.split("#")[0] ?? "";
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery;
}

/**
 * เมนูนี้ตรงกับหน้าปัจจุบันหรือไม่
 * - exact = true ต้องเท่ากันเท่านั้น (หน้าแรก ไม่ควร active ทุกหน้า)
 * - exact = false ให้ active กับหน้าลูกด้วย เช่น /products/tom-yum
 */
export function isActivePath(
  currentPath: string,
  href: string,
  exact = false,
): boolean {
  const current = normalizePath(currentPath);
  const target = normalizePath(href);

  if (current === target) return true;
  if (exact) return false;

  return current.startsWith(`${target}/`);
}

/**
 * id ของเมนูที่ควร active — เลือกตัวที่ path ตรง "ยาวที่สุด" เพียงตัวเดียว
 *
 * เหตุผล: เมนูหลักมีทั้งเมนูแม่และเมนูลูก ("บริษัท" = /about และ
 * "ใบรับรองมาตรฐาน" = /about/certifications) ถ้าเช็ค isActivePath ทีละอัน
 * ทั้งสองจะ active พร้อมกัน → ที่นี่ให้เมนูที่เฉพาะเจาะจงที่สุดชนะ
 * คืน null เมื่อไม่มีเมนูใดตรง (เช่นหน้าที่ยังไม่มีในเมนู)
 */
export function activeNavId(
  currentPath: string,
  links: readonly { readonly id: string; readonly href: string; readonly exact: boolean }[],
): string | null {
  let bestId: string | null = null;
  let bestLength = -1;

  for (const link of links) {
    if (!isActivePath(currentPath, link.href, link.exact)) continue;

    const length = normalizePath(link.href).length;
    if (length > bestLength) {
      bestId = link.id;
      bestLength = length;
    }
  }

  return bestId;
}

/*
  ── เมนูส่วนท้าย ───────────────────────────────────────────

  ⚠️ รอบที่ 111 (เจ้าของสั่ง): **ตัด 4 ลิงก์ที่พาไปหน้าที่เป็น "กำลังจัดทำ" ออกก่อน**
  (`/sustainability` · `/where-to-buy` · `/cookie-policy` · `/terms`)
  · หน้าปลายทาง (PENDING_PAGE_IDS) **ยังอยู่** — ไม่ลบ route เพื่อไม่กระทบหน้าอื่น และพร้อมใส่ลิงก์กลับเมื่อมีเนื้อหาจริง
  · นโยบายคุกกี้ยังเข้าถึงได้จาก **แถบแจ้งคุกกี้** (เป็นหน้าที่จำเป็นต่อการใช้งาน ไม่ใช่ลิงก์ในเมนู)
  · รอบที่ 335: `/cookie-policy` มีเนื้อหาจริงแล้ว ⇒ เพิ่มลิงก์ในแถวล่างของท้ายเว็บ (ข้างนโยบายความเป็นส่วนตัว)
  · พอได้เนื้อหาจริงของหน้าไหน ⇒ ใส่ลิงก์กลับเข้าคอลัมน์ที่ถูกต้อง + เอาชื่อออกจาก PENDING_PAGE_IDS
*/

type FooterColumnTitleKey = "companyColumn" | "productsColumn" | "supportColumn";

export type FooterLinkDefinition = {
  readonly labelKey: FooterLinkKey;
  readonly path: string;
};

export type FooterColumnDefinition = {
  readonly id: string;
  readonly titleKey: FooterColumnTitleKey;
  readonly links: readonly FooterLinkDefinition[];
};

export const FOOTER_COLUMNS: readonly FooterColumnDefinition[] = [
  {
    id: "company",
    titleKey: "companyColumn",
    links: [
      { labelKey: "about", path: "/about" },
      { labelKey: "executives", path: "/about/executives" },
      { labelKey: "certifications", path: "/about/certifications" },
      /* รอบ 428: หน้า "ส่วนท้ายเว็บ" — รางวัล · FAQ · ประชาสัมพันธ์ */
      { labelKey: "awards", path: "/about/awards" },
      { labelKey: "careers", path: "/careers" },
    ],
  },
  {
    id: "products",
    titleKey: "productsColumn",
    links: [
      { labelKey: "allProducts", path: "/products" },
      { labelKey: "recipes", path: "/recipes" },
      { labelKey: "news", path: "/news" },
      { labelKey: "pr", path: "/pr" },
    ],
  },
  {
    id: "support",
    titleKey: "supportColumn",
    links: [
      { labelKey: "contact", path: "/contact" },
      { labelKey: "faq", path: "/faq" },
      { labelKey: "privacy", path: "/privacy" },
    ],
  },
];

export function buildFooterColumns(
  locale: Locale,
): readonly {
  readonly id: string;
  readonly titleKey: FooterColumnTitleKey;
  readonly links: readonly { readonly labelKey: FooterLinkKey; readonly href: string }[];
}[] {
  return FOOTER_COLUMNS.map((column) => ({
    id: column.id,
    titleKey: column.titleKey,
    links: column.links.map((link) => ({
      labelKey: link.labelKey,
      href: localePath(locale, link.path),
    })),
  }));
}
