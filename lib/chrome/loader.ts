import { cache } from "react";

import { isProductDetailPageLike } from "@/lib/blocks/product-detail";
import { loadDocumentRow } from "@/lib/blocks/repository";
import {
  NAVBAR_PAGE_KEY,
  applyPageMenu,
  defaultNavbarConfig,
  navbarErrorsOf,
  parseNavbarConfig,
  validateNavbarConfig,
  type NavbarConfig,
} from "@/lib/chrome/navbar";
import {
  FOOTER_PAGE_KEY,
  footerErrorsOf,
  parseFooterConfig,
  validateFooterConfig,
  type FooterConfig,
} from "@/lib/chrome/footer";
import {
  THEME_PAGE_KEY,
  defaultThemeConfig,
  legacyDimLevelOf,
  parseThemeConfig,
  themeErrorsOf,
  validateThemeConfig,
  type ThemeConfig,
} from "@/lib/chrome/theme";
import { MOURNING_PAGE_KEY } from "@/lib/mourning/config";
import { isDatabaseConfigured } from "@/lib/content/repository";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { defaultPages } from "@/lib/pages/model";
import { listPages } from "@/lib/pages/repository";
import type { Locale } from "@/lib/i18n/config";

/**
 * โหลดค่าตั้ง "แถบเมนู (navbar)" ฉบับที่เผยแพร่ มาใช้กับหน้าเว็บ (ผู้ใช้สั่ง รอบที่ 53)
 *
 * หลักการเดียวกับป้ายประกาศ: **ห้ามทำให้หน้าเว็บพังเพราะฐานข้อมูล**
 * - ยังไม่ตั้ง `DATABASE_URL` → `null` (ใช้เมนูเดิมในโค้ดเป๊ะ ๆ)
 * - ยังไม่มีแถวที่เผยแพร่ → `null`
 * - อ่านแล้วไม่ผ่านการตรวจ / อ่านไม่สำเร็จ → `null`
 *
 * หมายเหตุ: หน้าถูก prerender ตอน build (มติ D1) ⇒ อ่านฐานข้อมูลตอน build
 *   แก้แล้วต้อง rebuild (ผ่านปุ่มเผยแพร่/`REBUILD_HOOK_URL`) จึงเห็นผลบนเว็บจริง
 */
/**
 * โหลดค่าตั้ง "ท้ายเว็บ" ฉบับที่เผยแพร่ (W3)
 * หลักการเดียวกับแถบเมนู: ไม่มี DB / ไม่มีแถว / อ่านพลาด ⇒ `null` (ใช้ท้ายเว็บเดิมในโค้ดเป๊ะ ๆ)
 */
export const loadFooterConfig = cache(async (locale: Locale): Promise<FooterConfig | null> => {
  if (!isDatabaseConfigured()) return null;

  try {
    const messages = await getMessagesFor(locale);
    const row = await loadDocumentRow(FOOTER_PAGE_KEY, "published");
    if (row === null) return null;

    const parsed = parseFooterConfig(row.raw, messages);
    if (!parsed.ok) return null;
    if (footerErrorsOf(validateFooterConfig(parsed.config)).length > 0) return null;

    return parsed.config;
  } catch {
    return null;
  }
});

export const loadNavbarConfig = cache(async (locale: Locale): Promise<NavbarConfig | null> => {
  /* ไม่มีฐานข้อมูล = ใช้เมนูในโค้ดล้วน ๆ (เร็วสุด · ไม่ต้องพึ่ง DB เลย) */
  if (!isDatabaseConfigured()) return null;

  try {
    const messages = await getMessagesFor(locale);

    /*
      ชื่อเมนูมาจาก "ชื่อหน้า" (ตาราง page) — W1 · ผู้ใช้สั่ง "เมนูก็คงเอาไว้ตามหน้า"
      ⚠️ บทเรียน รอบที่ 61: ต้องใช้ชื่อหน้า **แม้ยังไม่มีแถว navbar ที่เผยแพร่**
         (เดิมคืน null ก่อน ⇒ หน้าเว็บใช้พจนานุกรม แล้วชื่อหน้าที่แก้ไปไม่มีผลเลย)
      ⚠️ รอบที่ 286 (D-281-2): หน้า detail ของหมวดสินค้า **ไม่ขึ้นเมนูหลักเสมอ** (มติ D30)
         ⇒ กรองที่ตัวอ่านด้วย ไม่พึ่ง `in_menu` ในฐานข้อมูลอย่างเดียว
    */
    const pages = await listPages(defaultPages(messages));
    const labels: Record<string, { th: string; en: string }> = {};
    const hidden: string[] = [];
    for (const page of pages) {
      if (page.inMenu && !isProductDetailPageLike(page.id)) {
        labels[page.id] = { th: page.nameTh, en: page.nameEn.trim() === "" ? page.nameTh : page.nameEn };
      } else {
        hidden.push(page.id);
      }
    }

    const row = await loadDocumentRow(NAVBAR_PAGE_KEY, "published");
    const base = defaultNavbarConfig(messages);
    if (row === null) return applyPageMenu(base, { labels, hidden });

    const parsed = parseNavbarConfig(row.raw, messages);
    if (!parsed.ok) return applyPageMenu(base, { labels, hidden });
    if (navbarErrorsOf(validateNavbarConfig(parsed.config)).length > 0) return applyPageMenu(base, { labels, hidden });

    return applyPageMenu(parsed.config, { labels, hidden });
  } catch {
    return null;
  }
});

/**
 * โหลด “สีธีมเว็บ” ฉบับเผยแพร่ — ใช้กับ layout ทุกหน้า
 *
 * ถ้ายังไม่มีแถว `chrome-theme` → อ่านค่าซีดจาก `mourning` เดิมชั่วคราว
 * (ข้อมูลรุ่นก่อนเคยเก็บ dimLevel/dimSite ไว้ในป้ายประกาศ) → ไม่ทำให้ค่าที่เคยตั้งหาย
 * ไม่มี DB/อ่านพลาด = ค่าเริ่มต้น (ปิด) — ห้ามทำให้หน้าเว็บพัง
 */
export const loadThemeConfig = cache(async (): Promise<ThemeConfig> => {
  if (!isDatabaseConfigured()) return defaultThemeConfig();

  try {
    const row = await loadDocumentRow(THEME_PAGE_KEY, "published");
    if (row !== null) {
      const parsed = parseThemeConfig(row.raw);
      if (parsed.ok && themeErrorsOf(validateThemeConfig(parsed.config)).length === 0) return parsed.config;
    }

    const legacy = await loadDocumentRow(MOURNING_PAGE_KEY, "published");
    const level = legacy === null ? null : legacyDimLevelOf(legacy.raw);
    return level === null ? defaultThemeConfig() : { dimLevel: level, siteTheme: "brand" };
  } catch {
    return defaultThemeConfig();
  }
});

/** ค่าที่หน้าจอหลังบ้านควรแสดง: ฉบับร่าง → ฉบับเผยแพร่ → ค่า legacy จากป้ายประกาศ → ค่าเริ่มต้น */
export async function loadThemeConfigForEditing(): Promise<ThemeConfig> {
  if (!isDatabaseConfigured()) return defaultThemeConfig();

  try {
    for (const source of ["draft", "published"] as const) {
      const row = await loadDocumentRow(THEME_PAGE_KEY, source);
      if (row === null) continue;
      const parsed = parseThemeConfig(row.raw);
      if (parsed.ok && themeErrorsOf(validateThemeConfig(parsed.config)).length === 0) return parsed.config;
    }

    for (const source of ["draft", "published"] as const) {
      const legacy = await loadDocumentRow(MOURNING_PAGE_KEY, source);
      const level = legacy === null ? null : legacyDimLevelOf(legacy.raw);
      if (level !== null) return { dimLevel: level, siteTheme: "brand" };
    }

    return defaultThemeConfig();
  } catch {
    return defaultThemeConfig();
  }
}
