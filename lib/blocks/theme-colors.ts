/**
 * “สะพานสีของบล็อก” — จุดเชื่อมระหว่างตัวเลือกสีในบล็อกกับสีธีมเว็บในอนาคต
 *
 * หลักการ
 * - ตัวเลือก `theme` ของบล็อก **ไม่ผูกกับสีใดสีหนึ่ง** แต่ใช้คลาส/variable กลางชุดนี้
 * - ค่าเริ่มต้นใน `app/globals.css` ชี้กลับไปยังโทเคนเดิม (ยังไม่เพิ่มสีใหม่)
 * - ธีมเทศกาล override `--block-theme-*` เฉพาะโหมดสว่างที่ `html:not(.dark)[data-site-theme=...]`
 *   ⇒ โหมดมืดคง design tokens เดิม ส่วนบล็อกที่เลือก “ตามธีมเว็บ” เปลี่ยนตามธีมในโหมดสว่าง
 *
 * ⚠️ ไฟล์นี้เป็น “ชื่อสัญญา” เท่านั้น — ห้ามใส่ hex หรือคลาสสีดิบ
 */

/** ชื่อ CSS variable ที่ธีมเว็บในอนาคตจะ override — แหล่งเดียวที่หน้าจอตั้งค่าธีมควรใช้ */
export const BLOCK_THEME_VARIABLES = {
  surface: "--block-theme-surface",
  onSurface: "--block-theme-on-surface",
  raised: "--block-theme-raised",
  onRaised: "--block-theme-on-raised",
  card: "--block-theme-card",
  onCard: "--block-theme-on-card",
  productMedia: "--block-theme-product-media",
  productSection: "--block-theme-product-section",
  accent: "--block-theme-accent",
  accentSurface: "--block-theme-accent-surface",
  onAccent: "--block-theme-on-accent",
  mutedText: "--block-theme-muted-text",
  border: "--block-theme-border",
} as const;

/**คลาสกลางที่บล็อกใช้ — ต้องมีนิยามใน `app/globals.css` (มีเทสต์กันถอยหลัง) */
export const BLOCK_THEME_CLASSES = {
  surface: "block-theme-surface",
  raised: "block-theme-raised",
  card: "block-theme-card",
  productMedia: "block-theme-product-media",
  productSection: "block-theme-product-section",
  accentSurface: "block-theme-accent-surface",
  accentText: "block-theme-accent-text",
  mutedText: "block-theme-muted-text",
  border: "block-theme-border",
} as const;

export type BlockThemeRole = keyof typeof BLOCK_THEME_CLASSES;
