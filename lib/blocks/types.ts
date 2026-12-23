import type { LocalizedValue } from "@/lib/content/types";
import { BASE_PALETTE_IDS, type BasePaletteId } from "@/lib/blocks/palette";
import { FORM_KINDS, type FormKind } from "@/lib/forms/model";
import {
  THEME_PALETTE_SLOTS,
  THEME_TEXT_COLORS,
  THEME_TEXT_SIZES,
  type ThemePaletteSlot,
  type ThemeTextColor,
  type ThemeTextSize,
} from "@/lib/chrome/theme";

/**
 * โมเดล "บล็อกอิสระ" (page builder) — แกนใหม่ของหลังบ้าน ตามมติผู้ใช้ 2026-10-02
 *
 * หลักการที่ตกลงกัน
 * - หน้าเว็บ 1 หน้า = **รายการบล็อกเรียงกัน** เพิ่ม/ลบ/สลับ/ทำซ้ำได้อิสระ
 * - หน้าตา (สี/ฟอนต์/ระยะห่าง) **เลือกจากพรีเซ็ตของแบรนด์เท่านั้น** — ไม่มีช่องใส่ hex/ฟอนต์เอง
 *   ⇒ โหมดมืด · คอนทราสต์ · a11y · ความสม่ำเสมอแบรนด์ ยังตรวจได้ด้วยด่านเดิม
 * - ข้อความทุกชิ้นเป็น TH/EN (ค่า `en: ""` = ยังไม่มีคำแปล · มติ D3)
 * - เก็บเป็น **JSONB ต่อหน้า** แยก `draft` / `published` + ตารางประวัติ (ย้อนกลับได้)
 *
 * ทำไมเก็บ JSONB (ไม่ใช่ตาราง EAV เหมือน `content_field`)
 * - เนื้อหาแบบอิสระมีรูปทรงต่างกันทุกบล็อก (การ์ด 1-4 ใบ · ภาพซ้าย/ขวา · ข้อความล้วน)
 *   การยัดลง EAV จะได้คีย์ที่เดาไม่ได้และตรวจยาก ⇒ เอกสารเดียวต่อหน้า + ประวัติเป็นก้อน อ่าน/เขียนทั้งหน้าจบในรายการเดียว
 * - หน้าแรกเดิม (140 ฟิลด์มีโครง) ยังอยู่ใน `content_field` และไม่ถูกแตะ — ค่อยย้ายทีละส่วน
 */

export const BLOCK_TYPES = [
  "hero",
  "heading",
  "richText",
  "imageText",
  /* รอบที่ 259 — ภาพใหญ่ (ไม่ครอป · ไม่มีคำบรรยาย) ตามมติเจ้าของ 2026-10-10 */
  "image",
  "cards",
  "cta",
  "quote",
  "divider",
  "row",
  "table",
  "map",
  "form",
  "gallery",
  "rosterText",
  "recipeCards",
  /* รอบที่ 212 — บล็อกไดนามิก: ดึงข้อมูลจริงจากฐานข้อมูลตอนเรนเดอร์ */
  "productShowcase",
  "recipeShowcase",
  "newsShowcase",
  "marketplaceLinks",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export function isBlockType(value: string): value is BlockType {
  return (BLOCK_TYPES as readonly string[]).includes(value);
}

/* ── รุ่นของรูปทรงบล็อก (X1.1) ───────────────────────────────────────────────
 * ทุกบล็อกมีฟิลด์ `version` ⇒ วันที่รูปทรงเปลี่ยน (เพิ่มฟิลด์/ย้ายความหมาย) เราเพิ่มรุ่น
 * แล้วเขียนตัวย้ายเวอร์ชันไว้ที่ `lib/blocks/migrate.ts` — ข้อมูลเก่าเปิดได้เสมอ ไม่ต้องแก้มือ
 *
 * รุ่น 1 = บล็อกที่บันทึกก่อนรอบที่ 71 (ไม่มีฟิลด์ `version` ในข้อมูล)
 * รุ่น 2 = รุ่นปัจจุบัน: บล็อก `row` (แถว/คอลัมน์) ซ้อนได้ 1 ชั้น
 */
export const BLOCK_SCHEMA_VERSION = 2;
export const LEGACY_BLOCK_SCHEMA_VERSION = 1;

/* ── พรีเซ็ตของแบรนด์ (ค่าเดียวที่เลือกได้ — ไม่มี hex/ฟอนต์อิสระ) ───────────── */

export type BlockAlign = "left" | "center";
export type BlockWidth = "narrow" | "normal" | "wide" | "full";
export type BlockSpacing = "none" | "sm" | "md" | "lg";
/* `theme` = ตามสีธีมเว็บ; ที่เหลือ = ชาร์ทสีเริ่มต้นจาก lib/blocks/palette.ts */
export type BlockBackground = "none" | BasePaletteId | ThemePaletteSlot | "theme";
export type BlockSize = "sm" | "md" | "lg";

export const BLOCK_ALIGNS: readonly BlockAlign[] = ["left", "center"];
export const BLOCK_WIDTHS: readonly BlockWidth[] = ["narrow", "normal", "wide", "full"];
export const BLOCK_SPACINGS: readonly BlockSpacing[] = ["none", "sm", "md", "lg"];
export const BLOCK_BACKGROUNDS: readonly BlockBackground[] = [
  "none",
  ...BASE_PALETTE_IDS,
  ...THEME_PALETTE_SLOTS,
  "theme",
];
export const BLOCK_SIZES: readonly BlockSize[] = ["sm", "md", "lg"];

/**
 * ความกว้างของคอลัมน์ในบล็อก "แถว" (X1.1)
 * คิดบนกริด 12 ช่องของเดสก์ท็อป (ค่าเศษส่วนตรงเป๊ะ): ครึ่ง=6 · หนึ่งในสาม=4 · สองในสาม=8 · หนึ่งในสี่=3 · สามในสี่=9
 * ⇒ รวมกันไม่ควรเกิน 12 (validator เตือนถ้าเกิน) · มือถือทุกคอลัมน์เรียงลงมาเต็มความกว้าง
 */
export type BlockColumnWidth = "half" | "third" | "twoThirds" | "quarter" | "threeQuarters" | "full";

export const BLOCK_COLUMN_WIDTHS: readonly BlockColumnWidth[] = ["half", "third", "twoThirds", "quarter", "threeQuarters", "full"];

/** จำนวนช่องบนกริด 12 ที่ความกว้างแต่ละแบบกิน */
export const COLUMN_GRID_SPAN: Record<BlockColumnWidth, number> = {
  half: 6,
  third: 4,
  twoThirds: 8,
  quarter: 3,
  threeQuarters: 9,
  full: 12,
};

export type BlockStyle = {
  readonly align: BlockAlign;
  readonly width: BlockWidth;
  readonly spacing: BlockSpacing;
  readonly background: BlockBackground;
  readonly size: BlockSize;
  readonly textColor?: ThemeTextColor;
  readonly textSize?: ThemeTextSize;
};

export const BLOCK_TEXT_COLORS = THEME_TEXT_COLORS;
export const BLOCK_TEXT_SIZES = THEME_TEXT_SIZES;

export type BlockMedia = {
  /** พาธไฟล์ในโปรเจกต์ (มติ D9 — ห้ามเก็บ URL เต็ม) */
  readonly path: string;
  readonly altTh: string;
  readonly altEn: string;
  readonly hasWatermark: boolean;
};

/**
 * แผนที่มินิที่ฝังในการ์ด (รอบ 431) — ใช้กับหน้า /contact (โรงงาน 1 และ 2)
 * - `src` ต้องเป็น Google Maps embed (`https://www.google.com/maps/embed?...`) เท่านั้น
 * - `title` เป็นข้อความ TH/EN ใช้เป็นหัวแผนที่ + `title` ของ iframe (a11y)
 */
export type BlockCardMap = {
  readonly src: string;
  readonly title: LocalizedValue;
};

/** สีพื้นการ์ด: auto = ตามธีม (ค่าเริ่มต้น) · palette-N = ใช้ช่องสีของธีมเว็บ (รองรับ dark mode) */
export type BlockCardBackground = "auto" | ThemePaletteSlot;

export type BlockCard = {
  readonly title: LocalizedValue;
  readonly body: LocalizedValue;
  /** ลิงก์ภายในเว็บ (`/products`) หรือ mailto:/tel:/https:// — ตรวจด้วย `isSafeHref()` */
  readonly href: string;
  readonly image: BlockMedia | null;
  /** แผนที่ฝัง (ไม่บังคับ) — ไม่มี/undefined = การ์ดแบบเดิม */
  readonly map?: BlockCardMap | null;
  /** สีพื้นการ์ดตามธีม (ไม่บังคับ; ไม่มี/auto = พื้นการ์ดเดิม) */
  readonly background?: BlockCardBackground | null;
};

/**
 * การแสดงผลตามขนาดจอ (X1.6)
 * - `true` = แสดง · `false` = ซ่อน
 * - ไม่มีวัตถุนี้เลย = แสดงทุกขนาด (พฤติกรรมเดิมเป๊ะ)
 */
export type BlockVisibility = {
  readonly desktop: boolean;
  readonly tablet: boolean;
  readonly mobile: boolean;
};

/** ค่าเริ่มต้น: แสดงทุกขนาด */
export const VISIBLE_EVERYWHERE: BlockVisibility = { desktop: true, tablet: true, mobile: true };

/**
 * ขนาดจอที่ "ถูกซ่อน" — คืนอาร์เรย์ว่างเมื่อแสดงทุกขนาด (ผู้เรียกจะได้ไม่ใส่ attribute เลย)
 * ใช้เป็น `data-hide-on="mobile tablet"` แล้วให้ CSS ใน `app/globals.css` ซ่อนให้
 * ⚠️ ทำไมไม่ใช้คลาส `hidden md:block` ของ Tailwind: บล็อกมี `display` หลายแบบ (flex/grid)
 *    การสั่ง `block` ทับจะทำให้เลย์เอาต์เพี้ยน — `display:none` ใน CSS จึงปลอดภัยกว่า
 */
export function hiddenSizesOf(visibility: BlockVisibility | undefined): readonly ("desktop" | "tablet" | "mobile")[] {
  if (visibility === undefined) return [];
  const hidden: ("desktop" | "tablet" | "mobile")[] = [];
  if (!visibility.desktop) hidden.push("desktop");
  if (!visibility.tablet) hidden.push("tablet");
  if (!visibility.mobile) hidden.push("mobile");
  /* ซ่อนทุกขนาด = ไม่มีอะไรให้แสดง ⇒ ถือว่าไม่ต้องใส่ attribute (กันบล็อกหายเงียบ ๆ ในหลังบ้าน) */
  return hidden.length === 3 ? [] : hidden;
}

/** อ่านค่าจากข้อมูลดิบ (ไม่เชื่อข้อมูลจากเบราว์เซอร์) — ไม่มี/ผิดรูป = แสดงทุกขนาด */
export function readVisibility(value: unknown): BlockVisibility | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const desktop = record["desktop"];
  const tablet = record["tablet"];
  const mobile = record["mobile"];
  if (typeof desktop !== "boolean" || typeof tablet !== "boolean" || typeof mobile !== "boolean") return undefined;
  if (desktop && tablet && mobile) return undefined;
  return { desktop, tablet, mobile };
}

type BlockBase = {
  /** รหัสเฉพาะของบล็อกในหน้านี้ (ใช้เป็น React key และใช้อ้างตอนสลับ/ลบ) — **ห้ามซ้ำกันทั้งหน้า รวมบล็อกที่ซ้อนอยู่** */
  readonly id: string;
  /** รุ่นรูปทรงของบล็อก (X1.1) — ดู `BLOCK_SCHEMA_VERSION` และตัวย้ายที่ `lib/blocks/migrate.ts` */
  readonly version: number;
  readonly style: BlockStyle;
  /** ซ่อน/แสดงตามขนาดจอ (ไม่ระบุ = แสดงทุกขนาด) */
  readonly visibility?: BlockVisibility;
};

/**
 * ภาพหนึ่งใบใน "สไลด์" ของบล็อก hero (รอบที่ 183 · เฟส 2 ส่วน (ก))
 *
 * `focusX`/`focusY` = จุดที่ให้อยู่กลางกรอบ (เปอร์เซ็นต์ 0–100 ของภาพ) · `zoom` = ขยายภาพ (1 = พอดีกรอบ)
 * ⇒ สองค่านี้คือ "การครอบ/จัดตำแหน่ง" โดยไม่ต้องตัดไฟล์ภาพทิ้ง
 * · `image = null` = ยังไม่ได้เลือกภาพ (validator เตือน · หน้าเว็บข้ามใบนั้น)
 */
export type HeroSlideItem = {
  readonly id: string;
  readonly image: BlockMedia | null;
  readonly focusX: number;
  readonly focusY: number;
  readonly zoom: number;
};

/** จำนวนภาพสูงสุดในสไลด์ hero — เกินนี้ผู้ชมจำไม่ได้ว่าเห็นอะไรไปแล้ว */
export const MAX_HERO_SLIDES = 6;
export const HERO_ZOOM_MIN = 1;
export const HERO_ZOOM_MAX = 2;

export type HeroBlock = BlockBase & {
  readonly type: "hero";
  readonly title: LocalizedValue;
  readonly subtitle: LocalizedValue;
  readonly note: LocalizedValue;
  /** ภาพเดี่ยว (ของเดิม · ใช้เมื่อ `slides` ว่าง) — ยังเก็บไว้ให้เอกสารรุ่นก่อนทำงานเหมือนเดิม */
  readonly image: BlockMedia | null;
  /**
   * ภาพสไลด์ (รอบที่ 183) — **ว่าง/ไม่ระบุ = ใช้ `image` เดี่ยวเหมือนเดิมเป๊ะ**
   * มีมากกว่า 1 ใบ = หน้าเว็บหมุนภาพให้เอง (เฟส (ข)) · ใบแรกแสดงก่อน
   */
  readonly slides?: readonly HeroSlideItem[];
  readonly ctaLabel: LocalizedValue;
  readonly ctaHref: string;
};

export type HeadingBlock = BlockBase & {
  readonly type: "heading";
  readonly text: LocalizedValue;
  /** ระดับหัวเรื่อง — 2 หรือ 3 เท่านั้น (1 สงวนให้ h1 ของหน้า) */
  readonly level: 2 | 3;
};

export type RichTextBlock = BlockBase & {
  readonly type: "richText";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly ctaLabel: LocalizedValue;
  readonly ctaHref: string;
};

export type ImageTextBlock = BlockBase & {
  readonly type: "imageText";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly image: BlockMedia | null;
  readonly side: "left" | "right";
};

/**
 * บล็อก **"ภาพใหญ่"** (รอบที่ 259) — ภาพเดียวเต็มความกว้างของบล็อก **ไม่ครอป** และ **ไม่มีคำบรรยาย**
 *
 * ## ทำไมต้องมีชนิดใหม่ (ทั้งที่โปรเจกต์มีบล็อกภาพอยู่แล้ว)
 * บล็อกที่มีภาพทุกตัว (`imageText` · `cards` · `gallery` · `hero`) บังคับ **สัดส่วน 4:3 แล้ว `object-cover`**
 * ⇒ **ตัดขอบซ้าย/ขวาทิ้ง** (~3% ต่อข้าง) ซึ่งใช้กับ **ผัง/แผนภาพที่มีข้อความชิดขอบ** ไม่ได้
 * (เคสจริง 2026-10-10: ผังคณะผู้บริหารมีชื่อ-ตำแหน่งชิดขอบล่างซ้าย ⇒ ครอปแล้วข้อความขาด)
 *
 * ⇒ บล็อกนี้เรนเดอร์ภาพที่ **สัดส่วนจริงของไฟล์** (`h-auto w-full`) ไม่มีกรอบสัดส่วนบังคับ ⇒ ไม่ตัดอะไรทิ้ง
 * ⚠️ **ไม่มีฟิลด์หัวข้อ/คำบรรยาย โดยเจตนา** (มติเจ้าของ 2026-10-10: *"แค่โชว์ภาพ ภาพเดียว"*)
 *    ถ้าต้องการคำบรรยาย ให้ใช้ `imageText` หรือวาง `richText` ต่อท้าย
 */
export type ImageBlock = BlockBase & {
  readonly type: "image";
  readonly image: BlockMedia | null;
};

export type CardsBlock = BlockBase & {
  readonly type: "cards";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly columns: 1 | 2 | 3 | 4;
  readonly items: readonly BlockCard[];
};

/* `theme` = พื้น/ตัวอักษรตามสีธีมเว็บ (ยังไม่เพิ่มสีใหม่) */
export type CtaTone = "brand" | "neutral" | "theme";

export const CTA_TONES: readonly CtaTone[] = ["brand", "neutral", "theme"];

export type CtaBlock = BlockBase & {
  readonly type: "cta";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly label: LocalizedValue;
  readonly href: string;
  readonly tone: CtaTone;
};

export type QuoteBlock = BlockBase & {
  readonly type: "quote";
  readonly text: LocalizedValue;
  readonly attribution: LocalizedValue;
};

export type DividerBlock = BlockBase & {
  readonly type: "divider";
};

/**
 * คอลัมน์ในบล็อก "แถว" (X1.1)
 * - `blocks` = บล็อกลูกที่วางในคอลัมน์นี้ (**ซ้อนได้ 1 ชั้น** — แถวซ้อนแถวไม่ได้)
 * - id ของคอลัมน์ไม่ซ้ำกัน **ภายในแถวเดียวกัน** (คนละแถวใช้ id ซ้ำได้ ไม่กระทบการอ้างอิง)
 */
export type BlockColumn = {
  readonly id: string;
  readonly width: BlockColumnWidth;
  readonly blocks: readonly Block[];
};

/** บล็อก "แถว" — แบ่งหน้าเป็นคอลัมน์ แล้ววางบล็อกอื่นซ้อนในแต่ละคอลัมน์ */
export type RowBlock = BlockBase & {
  readonly type: "row";
  readonly columns: readonly BlockColumn[];
};

/* ── ชนิดบล็อกใหม่ รอบที่ 86 (ตาราง · แผนที่ · ฟอร์ม · แกลเลอรี) ─────────────── */

/** แถวของบล็อก "ตาราง" — เซลล์ทุกช่องเป็นข้อความ TH/EN (มติ D3) */
export type BlockTableRow = {
  readonly id: string;
  readonly cells: readonly LocalizedValue[];
};

/**
 * บล็อก "ตาราง" — หัวคอลัมน์ + แถวข้อมูล
 * ⚠️ บนจอมือถือ **เลื่อนแนวนอน** ได้ (ไม่บีบข้อความจนอ่านไม่ออก) — ดู `block-renderer.tsx`
 */
export type TableBlock = BlockBase & {
  readonly type: "table";
  readonly heading: LocalizedValue;
  /** คำบรรยายใต้ตาราง (ไม่บังคับ) */
  readonly caption: LocalizedValue;
  readonly columns: readonly LocalizedValue[];
  readonly rows: readonly BlockTableRow[];
  /** คอลัมน์แรกเป็น "หัวแถว" (ใส่ `<th scope="row">` ให้ screen reader อ่านถูก) */
  readonly firstColumnHeader: boolean;
};

/**
 * บล็อก "แผนที่" — **ภาพแผนที่** (มติ D9: เก็บพาธ) + คำบรรยาย + ลิงก์เปิดแผนที่จริง
 * ⚠️ ตั้งใจไม่ฝัง iframe/พิกัด: ไม่ส่ง IP ผู้เข้าชมไปบุคคลที่สาม และไม่เพิ่ม dependency
 *    (ตรงกับหน้า `/contact` เดิมที่ใช้ภาพแผนที่ที่บริษัททำเอง)
 */
export type MapBlock = BlockBase & {
  readonly type: "map";
  readonly heading: LocalizedValue;
  readonly caption: LocalizedValue;
  readonly image: BlockMedia | null;
  /** ลิงก์ "เปิดในแผนที่" — ตรวจด้วย `isSafeHref()` (https:// เท่านั้น) */
  readonly linkHref: string;
  readonly linkLabel: LocalizedValue;
};

/**
 * ชนิดฟอร์มที่ฝังในบล็อกได้ — **อ้างทะเบียนกลางตัวเดียวกับ Server Action** (`lib/forms/model.ts`)
 * (ฟอร์มจริง: เก็บลงฐานข้อมูล · มีกับดักบอต · ยินยอม PDPA · ตรวจซ้ำฝั่งเซิร์ฟเวอร์)
 */
export const FORM_BLOCK_KINDS = FORM_KINDS;
export type FormBlockKind = FormKind;

export function isFormBlockKind(value: string): value is FormBlockKind {
  return (FORM_BLOCK_KINDS as readonly string[]).includes(value);
}

/** บล็อก "ฟอร์ม" — ฝังฟอร์มจริงของเว็บ (ติดต่อ/ข่าวสาร/สมัครงาน) โดยใช้ระบบเดิมทั้งชุด */
export type FormBlock = BlockBase & {
  readonly type: "form";
  readonly kind: FormBlockKind;
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
};

/** รูปหนึ่งใบในบล็อก "แกลเลอรี" — `image = null` คือยังไม่ได้เลือกภาพ (validator เตือน · หน้าเว็บข้ามใบนั้น) */
export type BlockGalleryItem = {
  readonly id: string;
  readonly image: BlockMedia | null;
  readonly caption: LocalizedValue;
};

/** บล็อก "แกลเลอรี + lightbox" — คลิกภาพแล้วเปิดดูเต็มจอ (เขียนเอง · ไม่เพิ่ม dependency) */
/**
 * สัดส่วน "ช่องภาพ" ของแกลเลอรี (รอบที่ 262)
 *
 * - `landscape` (ค่าเริ่มต้น) = กรอบ 4:3 + `object-cover` → ดูเป็นชุดภาพถ่าย (ตัดขอบได้)
 * - `portrait` = กรอบ **A4 (1:1.414)** + `object-contain` → **ไม่ตัดอะไรทิ้งเลย** เหมาะกับ
 *   **เอกสาร/ใบรับรอง** (ภาพใบรับรองทุกใบของบริษัทเป็น A4 ตั้ง 1:1.414 อยู่แล้ว ⇒ เต็มกรอบพอดี)
 *
 * มติเจ้าของ 2026-10-10 (หน้า "ใบรับรองมาตรฐาน"): *"เหลือเพียงแค่รูปของใบรับรองเปล่า ๆ กดขยายดูได้พอแล้ว
 * คำอธิบายภาพก็ไม่ต้องนะ เค้าโครงก็แบบเดียวกับหน้าบ้าน"* ⇒ หน้าเว็บใช้ `portrait` เลียนแบบการ์ดหน้าบ้าน
 * (หน้าบ้านใช้กรอบ 3:4 + `object-contain`) — ที่นี่ใช้ A4 เพื่อให้เต็มกรอบและไม่ต้องมีแถบว่าง
 */
export const GALLERY_IMAGE_SHAPES = ["landscape", "portrait"] as const;
export type GalleryImageShape = (typeof GALLERY_IMAGE_SHAPES)[number];

export type GalleryBlock = BlockBase & {
  readonly type: "gallery";
  readonly heading: LocalizedValue;
  readonly items: readonly BlockGalleryItem[];
  readonly columns: 2 | 3 | 4;
  readonly imageShape: GalleryImageShape;
};

/* ── ชนิดบล็อกใหม่ รอบที่ 88 (รายชื่อคณะผู้บริหาร) ────────────────────────────── */
/* หมายเหตุ: บล็อก "กระดานรับสมัครงาน" (jobBoard) ถูกถอดออกทั้งชนิดในรอบที่ 266
   เพราะตำแหน่งจริงย้ายไปอยู่ฐานข้อมูล + จอ /admin/careers แล้ว (มติเจ้าของ) */

/**
 * คนหนึ่งคนในบล็อก "รายชื่อคณะผู้บริหาร" — **ชื่อ/ตำแหน่งเป็นข้อความ**
 * (ค้นหาได้ · คัดลอกได้ · โปรแกรมอ่านหน้าจออ่านได้ ⇒ ต่างจากชื่อที่พิมพ์อยู่ในภาพ)
 * `image = null` = ไม่มีภาพรายบุคคล (ไม่ใช่ error — บางองค์กรไม่ให้ภาพรายบุคคล)
 */
export type RosterMember = {
  readonly id: string;
  readonly name: LocalizedValue;
  readonly role: LocalizedValue;
  readonly image: BlockMedia | null;
};

/** บล็อก "รายชื่อคณะผู้บริหาร" — ชื่อ–ตำแหน่งเป็นข้อความ (ภาพรายบุคคลไม่บังคับ) */
export type RosterTextBlock = BlockBase & {
  readonly type: "rosterText";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly columns: 2 | 3 | 4;
  readonly members: readonly RosterMember[];
};

/* ── ชนิดบล็อกใหม่ รอบที่ 101 (เมนูอาหาร) ───────────────────────────────────── */

/**
 * เมนูอาหารหนึ่งรายการในบล็อก "เมนูอาหาร"
 *
 * - ข้อความทุกช่องเป็น TH/EN (มติ D3 — EN เป็น *คำเตือน* ไม่บล็อกการเผยแพร่)
 * - `image = null` = ยังไม่ได้เลือกภาพ (validator เตือน · หน้าเว็บยังแสดงการ์ดโดยไม่มีภาพ)
 * - `ingredients`/`steps` เป็น **ข้อความหลายบรรทัด** (ขึ้นบรรทัดใหม่ตามที่ผู้ใช้พิมพ์)
 *   ⇒ หน้าเว็บแสดงแบบ **พับ/ขยายได้** (`<details>`) เพื่อไม่ให้หน้าเมนูยาวเกินอ่าน
 */
export type RecipeCardItem = {
  readonly id: string;
  readonly title: LocalizedValue;
  readonly body: LocalizedValue;
  readonly ingredients: LocalizedValue;
  readonly steps: LocalizedValue;
  readonly image: BlockMedia | null;
};

/**
 * บล็อก "เมนูอาหาร" — การ์ดเมนู + ส่วนผสม + วิธีทำ
 *
 * ต่างจากบล็อก "การ์ด" (`cards`) ตรงที่มี **ส่วนผสม/วิธีทำ** ต่อเมนู และไม่มีลิงก์ออก
 * (หน้าเมนูอาหารไม่มีหน้ารายละเอียดแยก — ตกลงกับเจ้าของรอบที่ 101)
 * ⚠️ EN ไม่บังคับสำหรับเนื้อหาที่การตลาดเพิ่มเอง (มติ D3) — ตัวตรวจจะเตือนอย่างเดียว
 */
/** บล็อก "หมวดสินค้า + สินค้าแนะนำ" (ไดนามิก) — เก็บแค่ตัวเลือก แล้วดึงข้อมูลจริงตอนเรนเดอร์ (รอบที่ 212) */
export type ProductShowcaseCardBackground = "auto" | ThemePaletteSlot;

export type ProductShowcaseBlock = BlockBase & {
  readonly type: "productShowcase";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  /** ปุ่มท้ายส่วน (เช่น "ดูผลิตภัณฑ์ทั้งหมด") — ว่าง = ไม่มีปุ่ม (รอบที่ 220) */
  readonly ctaLabel: LocalizedValue;
  readonly ctaHref: string;
  /** พื้นการ์ดหมวดและสินค้าแนะนำ — auto = พื้นตามธีมเว็บ และคงพื้นมืดมาตรฐานใน dark mode */
  readonly cardBackground: ProductShowcaseCardBackground;
  /** พื้นด้านหลังภาพหมวดและสินค้าแนะนำ — ปรับแยกจากพื้นการ์ดได้ */
  readonly imageBackground: ProductShowcaseCardBackground;
  readonly columns: 1 | 2 | 3;
  readonly showFeatured: boolean;
  readonly featuredPerCategory: number;
  readonly categoryIds: readonly string[];
  /** สินค้าที่เลือกเอง (id จากฐานข้อมูล) — ว่าง = อัตโนมัติ N ตัวแรกต่อหมวด */
  readonly featuredProductIds: readonly string[];
  readonly showCount: boolean;
};

/** บล็อก "เมนูล่าสุด" (ไดนามิก) — เก็บแค่ตัวเลือก ดึงเมนูจริงตอนเรนเดอร์ (รอบที่ 222) */
export type RecipeShowcaseBlock = BlockBase & {
  readonly type: "recipeShowcase";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly columns: 1 | 2 | 3;
  readonly limit: number;
  readonly showDates: boolean;
  readonly ctaLabel: LocalizedValue;
  readonly ctaHref: string;
};

/** บล็อก "ข่าวล่าสุด" (ไดนามิก) — เก็บแค่ตัวเลือก ดึงข่าวจริงตอนเรนเดอร์ (รอบที่ 223) */
export type NewsShowcaseBlock = BlockBase & {
  readonly type: "newsShowcase";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly columns: 1 | 2 | 3;
  readonly limit: number;
  readonly showDates: boolean;
  readonly showExcerpts: boolean;
  readonly ctaLabel: LocalizedValue;
  readonly ctaHref: string;
};

/** แบรนด์ของรายการ (Shopee/Lazada มีร้านแยก 2 แบรนด์) */
export type MarketplaceBrand = "waiwai" | "serda";

/** สีกรอบการ์ด "ที่ซื้อสินค้า" — ชุดแบรนด์ + ตามธีมเว็บ (รอบ 376/378) */
export type MarketplaceCardTone =
  | "yellow"
  | "cream"
  | "white"
  | "subtle"
  | "ink"
  | "brand"
  | ThemePaletteSlot
  | "theme";

/** บล็อก "ที่ซื้อสินค้า" (ไดนามิก) — รอบที่ 229 · 329 · 333 · 376 */
export type MarketplaceLinkItem = {
  readonly id: string;
  /** ข้อความใต้ปุ่ม เช่น Waiwai · Serda · TikTok Shop */
  readonly label: LocalizedValue;
  readonly href: string;
  /** โลโก้แพลตฟอร์มที่ใช้เป็นภาพหลักบนปุ่ม (null = แสดงเป็นปุ่มข้อความ) */
  readonly logo: BlockMedia | null;
  /** แบรนด์ของรายการ — null = ไม่มีจุดสีแบรนด์ */
  readonly brand: MarketplaceBrand | null;
};

export type MarketplaceLinksBlock = BlockBase & {
  readonly type: "marketplaceLinks";
  /** ข้อความเล็กเหนือหัวข้อ (ย้ายมาจากหน้าจอเนื้อหาหน้าแรกเดิม) — ว่างได้ */
  readonly eyebrow: LocalizedValue;
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  /** หมายเหตุร้านค้าปลีก — เว้นว่างได้และจะไม่แสดง */
  readonly retailNote: LocalizedValue;
  /** สีกรอบการ์ด — ค่าเริ่มต้น = เหลืองแบรนด์ (ดีไซน์เดิม) */
  readonly cardTone: MarketplaceCardTone;
  /** รายการช่องทางที่แก้ได้ — ว่าง = ค่าเริ่มต้นจาก `SITE.marketplaces` */
  readonly items: readonly MarketplaceLinkItem[];
};

export type RecipeCardsBlock = BlockBase & {
  readonly type: "recipeCards";
  readonly heading: LocalizedValue;
  readonly body: LocalizedValue;
  readonly columns: 1 | 2 | 3;
  readonly items: readonly RecipeCardItem[];
};

/* ── เลย์เอาต์ของทั้งหน้า (X1.8 · เอกสาร 5.5) ─────────────────────────────────
 * ต้นทางกำหนดว่า "Layout templates selectable per page (full width, with sidebar, landing)
 * — limited to what the template supports" ⇒ เราให้เลือก 3 แบบที่ทำได้จริงในโมเดลบล็อกนี้:
 *
 * - `full`    = ค่าเริ่มต้น: บล็อกเรียงลงมา ที่ความกว้างของแต่ละบล็อก (พฤติกรรมเดิมเป๊ะ)
 * - `sidebar` = **สารบัญด้านข้าง** สร้างอัตโนมัติจากหัวข้อในหน้า (เดสก์ท็อป = 2 คอลัมน์ · มือถือ = สารบัญขึ้นก่อน)
 * - `landing` = หน้าแลนดิ้ง: บล็อกแรกเต็มตามที่ตั้งไว้ · บล็อกที่เหลือ **กึ่งกลางแคบ** (อ่านสบาย)
 *
 * ⚠️ ไม่ระบุ = `full` ⇒ เอกสารเก่า/เทมเพลตเดิมและหน้าเว็บที่ใช้อยู่ **ไม่เปลี่ยน DOM**
 * ⚠️ ไม่มี migration: เก็บใน `page_document.document` (JSONB) ที่มีอยู่แล้ว — เพิ่มฟิลด์ optional
 */
export const PAGE_LAYOUTS = ["full", "sidebar", "landing"] as const;
export type PageLayout = (typeof PAGE_LAYOUTS)[number];
export const DEFAULT_PAGE_LAYOUT: PageLayout = "full";

export function isPageLayout(value: string): value is PageLayout {
  return (PAGE_LAYOUTS as readonly string[]).includes(value);
}

export type Block =
  | HeroBlock
  | HeadingBlock
  | RichTextBlock
  | ImageTextBlock
  | ImageBlock
  | CardsBlock
  | CtaBlock
  | QuoteBlock
  | DividerBlock
  | RowBlock
  | TableBlock
  | MapBlock
  | FormBlock
  | GalleryBlock
  | RosterTextBlock
  | RecipeCardsBlock
  | ProductShowcaseBlock
  | RecipeShowcaseBlock
  | NewsShowcaseBlock
  | MarketplaceLinksBlock;

export function isRowBlock(block: Block): block is RowBlock {
  return block.type === "row";
}

export type BlockDocument = {
  readonly page: string;
  readonly blocks: readonly Block[];
  /**
   * เลย์เอาต์ของทั้งหน้า (X1.8) — **ไม่ระบุ = `full`** (ค่าเริ่มต้น/เอกสารเดิม)
   * ดูความหมายของแต่ละแบบที่ `PAGE_LAYOUTS`
   */
  readonly layout?: PageLayout;
  /**
   * เลย์เอาต์เฉพาะ **หน้าภาษาอังกฤษ** (X1.8 ต่อ · รอบที่ 92) — ไม่ระบุ = ใช้ค่าเดียวกับไทย
   *
   * เหตุผล: หน้าเดียวกันสองภาษามีความยาวเนื้อหาไม่เท่ากัน (อังกฤษมักยาวกว่า) ⇒ "สารบัญด้านข้าง"
   * อาจเหมาะกับภาษาหนึ่งและไม่เหมาะกับอีกภาษาหนึ่ง
   * ⚠️ canonical: ค่าที่เท่ากับค่าไทย = **ไม่เก็บฟิลด์** (เอกสารเดิม/หน้าเว็บไม่เปลี่ยนรูป)
   */
  readonly layoutEn?: PageLayout;
};

/** ภาษาที่เลย์เอาต์แยกได้ (ใช้เป็นพารามิเตอร์ของ `layoutOf`/`setPageLayout`) */
export type BlockDocumentLanguage = "th" | "en";

/**
 * เลย์เอาต์ที่ใช้จริงของเอกสาร (ไม่ระบุ = `full`) — ใช้ทั้งตัวเรนเดอร์และ validator
 * `language` = "en" จะอ่านค่าที่แยกไว้ก่อน แล้วถอยไปใช้ค่าไทย
 */
export function layoutOf(document: BlockDocument, language: BlockDocumentLanguage = "th"): PageLayout {
  if (language === "en") return document.layoutEn ?? document.layout ?? DEFAULT_PAGE_LAYOUT;
  return document.layout ?? DEFAULT_PAGE_LAYOUT;
}

/* ── แคตตาล็อกบล็อก (ใช้สร้างเมนู "เพิ่มบล็อก" และสร้างค่าเริ่มต้น) ───────────── */

export type BlockCatalogEntry = {
  readonly type: BlockType;
  /** ชื่อที่แสดงในเมนู (ภาษาไทย — อยู่ในไฟล์ .ts ไม่ผิดกฎ i18n) */
  readonly label: string;
  readonly hint: string;
};

export const BLOCK_CATALOG: readonly BlockCatalogEntry[] = [
  { type: "hero", label: "แบนเนอร์เปิดหน้า", hint: "ภาพใหญ่ + หัวข้อ + ปุ่ม" },
  { type: "heading", label: "หัวข้อ", hint: "หัวเรื่องสั้น ๆ คั่นกลางหน้า" },
  { type: "richText", label: "ข้อความ", hint: "หัวข้อ + ย่อหน้า (+ ปุ่มถ้าต้องการ)" },
  { type: "imageText", label: "ภาพ + ข้อความ", hint: "ภาพข้างหนึ่ง ข้อความอีกข้าง" },
  /* รอบที่ 259 — ภาพใหญ่ ไม่ครอป ไม่มีคำบรรยาย (มติเจ้าของ: "แค่โชว์ภาพ") */
  { type: "image", label: "ภาพใหญ่", hint: "ภาพเดียวเต็มความกว้าง ไม่ครอป (เหมาะกับผัง/แผนภาพ)" },
  { type: "cards", label: "การ์ด", hint: "การ์ด 1-4 คอลัมน์ พร้อมภาพ" },
  { type: "cta", label: "ปุ่มเชิญชวน", hint: "กล่องเน้น + ปุ่ม" },
  { type: "quote", label: "คำกล่าว", hint: "ข้อความอ้างอิง + ผู้กล่าว" },
  { type: "divider", label: "เส้นคั่น", hint: "เว้นวรรคด้วยเส้นบาง" },
  { type: "row", label: "แถว (คอลัมน์)", hint: "แบ่งเป็น 1-4 คอลัมน์ แล้ววางบล็อกซ้อนในแต่ละคอลัมน์" },
  { type: "table", label: "ตาราง", hint: "หัวคอลัมน์ + แถวข้อมูล (เลื่อนแนวนอนได้บนมือถือ)" },
  { type: "map", label: "แผนที่", hint: "ภาพแผนที่ + คำบรรยาย + ลิงก์เปิดแผนที่" },
  { type: "form", label: "ฟอร์ม", hint: "ฝังฟอร์มจริง (ติดต่อ · ข่าวสาร · สมัครงาน)" },
  { type: "gallery", label: "แกลเลอรี", hint: "ชุดภาพ + เปิดดูเต็มจอ (lightbox) · เลือกสัดส่วนช่องภาพได้ (ภาพถ่าย/เอกสาร)" },
  { type: "rosterText", label: "รายชื่อคณะผู้บริหาร", hint: "ชื่อ–ตำแหน่งเป็นข้อความ (ค้นหา/อ่านออกเสียงได้)" },
  { type: "recipeCards", label: "เมนูอาหาร", hint: "การ์ดเมนู + ส่วนผสม + วิธีทำ (กดขยายดูบนหน้าเว็บ)" },
  { type: "marketplaceLinks", label: "ที่ซื้อสินค้า", hint: "ข้อความ + ปุ่มโลโก้ร้านค้า 7 ปุ่ม (Shopee/Lazada แยก Waiwai · Serda) — เว้นว่าง = ใช้ค่าเริ่มต้น" },
  { type: "newsShowcase", label: "ข่าวล่าสุด", hint: "ดึงข่าว/กิจกรรมล่าสุดจากฐานข้อมูล (ภาพ/วันที่/คำโปรย) — เลือกจำนวนได้" },
  { type: "recipeShowcase", label: "เมนูล่าสุด", hint: "ดึงเมนูล่าสุดจากฐานข้อมูล (ภาพ/ชื่อ/วันที่) — เลือกจำนวนได้" },
  {
    type: "productShowcase",
    label: "หมวดสินค้า + สินค้าแนะนำ",
    hint: "ดึงข้อมูลจริงจากฐานข้อมูล (ภาพ/จำนวนสินค้า) — เลือกหมวดและจำนวนได้",
  },
];

export const DEFAULT_BLOCK_STYLE: BlockStyle = {
  align: "left",
  width: "normal",
  spacing: "md",
  background: "none",
  size: "md",
  textColor: "auto",
  textSize: "md",
};

/** จำนวนบล็อกสูงสุดต่อหน้า (นับรวมบล็อกที่ซ้อนอยู่ในคอลัมน์) — กันเอกสารบวมและกันหน้าจอหลังบ้านหน่วง */
export const MAX_BLOCKS_PER_PAGE = 60;
/** เพดานรวมทั้งหน้า (นับทุกชั้น) — กันเอกสารบวมจริง ๆ */
export const MAX_BLOCKS_TOTAL = 120;
/** จำนวนคอลัมน์สูงสุดในแถวเดียว */
export const MAX_COLUMNS = 4;
/** จำนวนบล็อกตรงในคอลัมน์เดียว */
export const MAX_BLOCKS_PER_COLUMN = 12;
/**
 * ความลึกที่ซ้อนได้ (ชั้น)
 * 1 = วางบล็อกในคอลัมน์ของแถวได้ แต่ **แถวซ้อนแถวไม่ได้**
 * เหตุผล: กันเลย์เอาต์พังบนมือถือ · กันข้อมูลลึกไม่จำกัดที่แก้/ตรวจยาก · พอเพียงกับหน้าเว็บองค์กร
 */
export const MAX_BLOCK_DEPTH = 1;
/** จำนวนการ์ดสูงสุดในบล็อกเดียว */
export const MAX_CARDS = 12;
/** จำนวนคอลัมน์/แถวสูงสุดในบล็อก "ตาราง" (กันตารางยักษ์ที่อ่านไม่ไหว) */
export const MAX_TABLE_COLUMNS = 8;
export const MAX_TABLE_ROWS = 30;
/** จำนวนภาพสูงสุดในบล็อก "แกลเลอรี" (กันหน้าโหลดหนักจากภาพไม่จำกัด) */
export const MAX_GALLERY_ITEMS = 24;
/** จำนวนตำแหน่งงานสูงสุดในบล็อก "กระดานรับสมัครงาน" (ของจริงตอนนี้ 20 ตำแหน่ง — เผื่อ) */
export const MAX_JOB_ITEMS = 60;
/** จำนวนคนสูงสุดในบล็อก "รายชื่อคณะผู้บริหาร" */
export const MAX_ROSTER_MEMBERS = 24;
/** จำนวนเมนูสูงสุดในบล็อก "เมนูอาหาร" (เทศกาลหนึ่งไม่ควรมีเกินนี้) */
export const MAX_RECIPE_ITEMS = 24;
/** จำนวนช่องทางจำหน่ายสูงสุดในบล็อก "ที่ซื้อสินค้า" (เดิม EAV ใช้เพดาน 12) */
export const MAX_MARKETPLACE_LINKS = 12;

export function emptyText(): LocalizedValue {
  return { th: "", en: "" };
}

/** สร้างบล็อกใหม่ตามชนิด พร้อมค่าเริ่มต้นที่พร้อมแก้ */
export function createBlock(type: BlockType, id: string): Block {
  const style: BlockStyle =
    type === "hero"
      ? { ...DEFAULT_BLOCK_STYLE, size: "lg", width: "full" }
      : /* ตาราง/แกลเลอรี/รายชื่อ/เมนูอาหาร/ภาพใหญ่ เริ่มที่ "กว้าง" — เนื้อหาแบบตาราง/ภาพชุด/รายการอ่านยากถ้าแคบ */
        type === "table" || type === "gallery" || type === "rosterText" || type === "recipeCards" || type === "image"
        ? { ...DEFAULT_BLOCK_STYLE, width: "wide" }
        : { ...DEFAULT_BLOCK_STYLE };
  const base = { id, version: BLOCK_SCHEMA_VERSION, style };

  switch (type) {
    case "hero":
      return {
        ...base,
        type: "hero",
        title: emptyText(),
        subtitle: emptyText(),
        note: emptyText(),
        image: null,
        ctaLabel: emptyText(),
        ctaHref: "",
      };
    case "heading":
      return { ...base, type: "heading", text: emptyText(), level: 2 };
    case "richText":
      return { ...base, type: "richText", heading: emptyText(), body: emptyText(), ctaLabel: emptyText(), ctaHref: "" };
    case "imageText":
      return { ...base, type: "imageText", heading: emptyText(), body: emptyText(), image: null, side: "right" };
    /* รอบที่ 259 — ภาพใหญ่ (ไม่มีหัวข้อ/คำบรรยาย โดยเจตนา: "แค่โชว์ภาพ") */
    case "image":
      return { ...base, type: "image", image: null };
    case "cards":
      return { ...base, type: "cards", heading: emptyText(), body: emptyText(), columns: 3, items: [] };
    case "cta":
      return { ...base, type: "cta", heading: emptyText(), body: emptyText(), label: emptyText(), href: "", tone: "brand" };
    case "quote":
      return { ...base, type: "quote", text: emptyText(), attribution: emptyText() };
    case "divider":
      return { ...base, type: "divider" };
    case "row":
      /* เริ่มด้วย 2 คอลัมน์แบ่งครึ่ง (ผู้ใช้เพิ่ม/ลด/ปรับความกว้างได้ในแผงตั้งค่า) */
      return { ...base, type: "row", columns: createColumns(2) };
    case "table":
      /* เริ่มด้วย 2 คอลัมน์ + 1 แถว (หัวตารางว่าง = validator เตือนให้กรอกก่อนเผยแพร่) */
      return {
        ...base,
        type: "table",
        heading: emptyText(),
        caption: emptyText(),
        columns: [emptyText(), emptyText()],
        rows: [{ id: "row-1", cells: [emptyText(), emptyText()] }],
        firstColumnHeader: false,
      };
    case "map":
      return { ...base, type: "map", heading: emptyText(), caption: emptyText(), image: null, linkHref: "", linkLabel: emptyText() };
    case "form":
      return { ...base, type: "form", kind: "contact", heading: emptyText(), body: emptyText() };
    case "gallery":
      return { ...base, type: "gallery", heading: emptyText(), items: [], columns: 3, imageShape: "landscape" };
    case "rosterText":
      return { ...base, type: "rosterText", heading: emptyText(), body: emptyText(), columns: 3, members: [] };
    case "recipeCards":
      /* เริ่มด้วย 2 คอลัมน์ + รายการว่าง (ผู้ใช้กด "เพิ่มเมนู" หรือเริ่มจากเทมเพลต) */
      return { ...base, type: "recipeCards", heading: emptyText(), body: emptyText(), columns: 2, items: [] };
    case "marketplaceLinks":
      return {
        ...base,
        type: "marketplaceLinks",
        eyebrow: emptyText(),
        heading: emptyText(),
        body: emptyText(),
        retailNote: emptyText(),
        cardTone: "yellow",
        items: [],
      };
    case "newsShowcase":
      return { ...base, type: "newsShowcase", heading: emptyText(), body: emptyText(), columns: 3, limit: 3, showDates: true, showExcerpts: true, ctaLabel: emptyText(), ctaHref: "" };
    case "recipeShowcase":
      return { ...base, type: "recipeShowcase", heading: emptyText(), body: emptyText(), columns: 3, limit: 3, showDates: true, ctaLabel: emptyText(), ctaHref: "" };
    case "productShowcase":
      /* บล็อกไดนามิก — ไม่มีรายการในเอกสาร (ข้อมูลมาจากฐานข้อมูล) */
      return {
        ...base,
        type: "productShowcase",
        heading: emptyText(),
        body: emptyText(),
        ctaLabel: emptyText(),
        ctaHref: "",
        cardBackground: "auto",
        imageBackground: "auto",
        columns: 3,
        showFeatured: true,
        featuredPerCategory: 1,
        categoryIds: [],
        featuredProductIds: [],
        showCount: true,
      };
  }
}

/* ── คอลัมน์ของบล็อก "แถว" (X1.1) ─────────────────────────────────────────── */

/** ความกว้างที่ทำให้คอลัมน์ N คอลัมน์แบ่งเท่ากันบนกริด 12 */
export function equalColumnWidth(count: number): BlockColumnWidth {
  if (count <= 1) return "full";
  if (count === 2) return "half";
  if (count === 3) return "third";
  return "quarter";
}

/** สร้างคอลัมน์เริ่มต้น `count` คอลัมน์ แบ่งเท่ากัน (id ในแถว: col-1, col-2, …) */
export function createColumns(count: number): readonly BlockColumn[] {
  const total = Math.max(1, Math.min(count, MAX_COLUMNS));
  const width = equalColumnWidth(total);
  return Array.from({ length: total }, (_unused, index) => ({
    id: `col-${index + 1}`,
    width,
    blocks: [] as readonly Block[],
  }));
}

/** id คอลัมน์ใหม่ที่ไม่ซ้ำกับคอลัมน์ที่มีอยู่ในแถวเดียวกัน */
export function nextColumnId(columns: readonly BlockColumn[]): string {
  let index = columns.length + 1;
  const used = new Set(columns.map((column) => column.id));
  let candidate = `col-${index}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `col-${index}`;
  }
  return candidate;
}

/** ลิงก์ที่ยอมรับได้ — กัน `javascript:` และค่าที่ไม่ใช่ลิงก์ (ความปลอดภัย) */
export function isSafeHref(href: string): boolean {
  const value = href.trim();
  if (value === "") return true;
  if (value.startsWith("/") || value.startsWith("#")) return true;
  if (value.startsWith("mailto:") || value.startsWith("tel:")) return true;
  return /^https:\/\/[^\s]+$/i.test(value);
}

/** สร้าง id ใหม่ที่ไม่ซ้ำกับชุด id ที่ใช้ไปแล้ว (ใช้กับการทำซ้ำ/วางพรีเซ็ตที่ต้องตั้ง id หลายก้อน) */
export function nextBlockIdFrom(used: ReadonlySet<string>): string {
  let index = used.size + 1;
  let candidate = `block-${index}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `block-${index}`;
  }
  return candidate;
}

/** สร้าง id ใหม่ที่ไม่ซ้ำกับที่มีอยู่ — **นับบล็อกที่ซ้อนอยู่ในคอลัมน์ด้วย** (ไม่ใช้สุ่ม เพื่อให้ผลซ้ำได้ในเทสต์) */
export function nextBlockId(existing: readonly Block[]): string {
  return nextBlockIdFrom(new Set(collectBlockIds(existing)));
}

/**
 * สร้าง id ที่มีคำนำหน้าและไม่ซ้ำกับชุดที่ใช้แล้ว
 * ใช้กับ "id ภายในบล็อก" เช่น แถวของตาราง (`row-`) และภาพในแกลเลอรี (`img-`)
 * (ไม่ใช้การสุ่ม ⇒ ผลซ้ำได้ในเทสต์)
 */
export function nextPrefixedId(prefix: string, used: ReadonlySet<string>): string {
  let index = used.size + 1;
  let candidate = `${prefix}-${index}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${prefix}-${index}`;
  }
  return candidate;
}

/* ── เดินดูบล็อกทั้งหน้า (รวมบล็อกที่ซ้อน) ───────────────────────────────────
 * ใช้ร่วมกันหลายที่ เพื่อไม่ให้แต่ละที่มีตรรกะเดินต้นไม้คนละชุด (ต้นเหตุบั๊กคลาสสิก):
 * `lib/blocks/validate.ts` (ตรวจเนื้อหา) · `lib/blocks/migrate.ts` (นับรุ่นข้อมูล) · หน้าจอหลังบ้าน
 */

export type BlockNode = {
  readonly block: Block;
  /** เส้นทางในเอกสาร เช่น `blocks[2].columns[0].blocks[1]` (ใช้ชี้จุดที่ผิด) */
  readonly path: string;
  /** แถวที่บรรจุบล็อกนี้ (null = ระดับหน้า) */
  readonly rowId: string | null;
  /** คอลัมน์ที่บรรจุบล็อกนี้ (null = ระดับหน้า) */
  readonly columnId: string | null;
};

/**
 * เดินบล็อกจากบนลงล่าง (แถวก่อน แล้วจึงลูกในคอลัมน์) — ลำดับเดียวกับที่หน้าเว็บเรนเดอร์จริง
 * `pathPrefix` ใช้เปลี่ยนคำนำหน้าของเส้นทาง (ค่าเริ่มต้น `blocks` = รูตของเอกสาร)
 */
export function walkBlocks(blocks: readonly Block[], pathPrefix = "blocks"): readonly BlockNode[] {
  const nodes: BlockNode[] = [];

  blocks.forEach((block, index) => {
    const path = `${pathPrefix}[${index}]`;
    nodes.push({ block, path, rowId: null, columnId: null });

    if (!isRowBlock(block)) return;
    block.columns.forEach((column, columnIndex) => {
      const columnPrefix = `${path}.columns[${columnIndex}].blocks`;
      column.blocks.forEach((child, childIndex) => {
        nodes.push({
          block: child,
          path: `${columnPrefix}[${childIndex}]`,
          rowId: block.id,
          columnId: column.id,
        });
      });
    });
  });

  return nodes;
}

/** จำนวนบล็อกรวมทุกชั้น */
export function countBlocks(blocks: readonly Block[]): number {
  return walkBlocks(blocks).length;
}

/** id ของบล็อกทั้งหมด (รวมที่ซ้อนอยู่) — ใช้กัน id ซ้ำทั้งหน้า */
export function collectBlockIds(blocks: readonly Block[]): readonly string[] {
  return walkBlocks(blocks).map((node) => node.block.id);
}

/** ตำแหน่งของบล็อกในเอกสาร: `rowId`/`columnId` = null แปลว่าอยู่ระดับหน้า */
export type BlockLocation = {
  readonly rowId: string | null;
  readonly columnId: string | null;
  readonly index: number;
};

/** หาตำแหน่งของบล็อก (รวมที่ซ้อนในคอลัมน์) — ไม่พบ = null */
export function findBlockLocation(document: BlockDocument, id: string): BlockLocation | null {
  const index = document.blocks.findIndex((block) => block.id === id);
  if (index >= 0) return { rowId: null, columnId: null, index };

  for (const row of document.blocks) {
    if (!isRowBlock(row)) continue;
    for (const column of row.columns) {
      const childIndex = column.blocks.findIndex((child) => child.id === id);
      if (childIndex >= 0) return { rowId: row.id, columnId: column.id, index: childIndex };
    }
  }

  return null;
}
