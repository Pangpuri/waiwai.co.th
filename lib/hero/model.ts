/**
 * โมดูล "สไลด์ & แคมเปญ" — ชั้นโมเดล (ตรรกะล้วน · ทดสอบได้โดยไม่ต้องมี DB)
 *
 * รอบที่ 184 · เฟส 1: สไลด์ของ hero หน้าแรกย้ายจากโค้ด (`features/home/slides.ts`) ขึ้นฐานข้อมูล
 * ⇒ การตลาดแก้ภาพ/ตำแหน่ง/ลำดับได้เองจากหลังบ้าน และเตรียมที่ให้ "การ์ดบนสไลด์" + ช่วงเวลาแคมเปญในเฟสถัดไป
 *
 * กติกาสำคัญ (ยึดของเดิมทั้งโปรเจกต์)
 * - เก็บ **พาธ** ไม่เก็บ URL เต็ม (มติ D9) · ภาพในคลัง = `/media/<id>` · ไฟล์ในโปรเจกต์ = `/slide/...`
 * - จุดโฟกัส 0–100 · ซูม 1–2 (ค่าเดียวกับ `lib/blocks/hero-slides.ts` รอบ 183 — ใช้ตัวช่วยเดียวกัน)
 * - ยังไม่เลือกภาพ/ไม่มีพาธ = **ไม่ผ่าน** (ต่างจากบล็อกที่ปล่อยเป็นคำเตือน เพราะสไลด์หน้าแรกต้องมีภาพจริง)
 */

import { HERO_ZOOM_MAX, HERO_ZOOM_MIN } from "@/lib/blocks/types";
import { isThemePaletteSlot, THEME_PALETTE_SLOTS } from "@/lib/chrome/theme";

/** จำนวนสไลด์สูงสุดที่แสดงบนหน้าแรก (เกินนี้ผู้ชมจำไม่ได้ว่าเห็นอะไรไปแล้ว) */
export const MAX_HERO_PAGE_SLIDES = 6;

/** สไลด์หนึ่งใบของหน้าแรก */
export const HERO_SLIDE_LOCALES = ["th", "en"] as const;
export type HeroSlideLocale = (typeof HERO_SLIDE_LOCALES)[number];

export function isHeroSlideLocale(value: string): value is HeroSlideLocale {
  return (HERO_SLIDE_LOCALES as readonly string[]).includes(value);
}

export type HeroPageSlide = {
  readonly id: string;
  readonly sortOrder: number;
  /** ภาษาเป้าหมาย (migration 0049/0050) — ไม่ระบุ = ไทย (ข้อมูลเก่า) */
  readonly locale?: HeroSlideLocale;
  readonly mediaPath: string;
  readonly altTh: string;
  readonly altEn: string;
  readonly focusX: number;
  readonly focusY: number;
  readonly zoom: number;
  readonly isActive: boolean;
};

/**
 * ฉบับร่างของช่องภาพในหน้าจอจัดการสไลด์ (ยังไม่บันทึก)
 * ใช้ร่วมกับ `ImageDrop` ที่ส่ง patch มาเฉพาะช่องที่ผู้ใช้แก้
 */
export type HeroSlideDraft = {
  readonly path: string;
  readonly altTh: string;
  readonly altEn: string;
};

/** ฉบับร่างตั้งต้นของสไลด์ที่ยังไม่มีภาพ */
export const EMPTY_HERO_SLIDE_DRAFT: HeroSlideDraft = { path: "", altTh: "", altEn: "" };

/**
 * รวม patch จากช่องภาพเข้ากับฉบับร่าง โดย **ช่องที่ patch ไม่ได้ส่งมาต้องคงค่าเดิม**
 *
 * ⚠️ บั๊กจริง 2026-11-10: `ImageDrop` ส่ง `{ altTh }` มาเมื่อแก้คำอธิบายภาพเท่านั้น
 * แต่หน้าจอเดิมเขียน `path: next.path ?? ""` ⇒ พาธภาพถูกล้าง ภาพหายทันทีที่พิมพ์คำอธิบาย
 * (ค่า `path: ""` ที่ส่งมาชัด ๆ ยังต้องล้างได้จริง — ผู้ใช้กด "ลบภาพ")
 */
export function mergeHeroSlideDraft(base: HeroSlideDraft, patch: Partial<HeroSlideDraft>): HeroSlideDraft {
  return {
    path: patch.path ?? base.path,
    altTh: patch.altTh ?? base.altTh,
    altEn: patch.altEn ?? base.altEn,
  };
}

/** alt สำรองเมื่อผู้ใช้เว้นคำอธิบายภาพว่าง (ไม่ปล่อยให้ภาพไม่มีคำอธิบาย) */
export const DEFAULT_HERO_ALT_TH = "ภาพสไลด์หน้าแรก";

/** ดึง id ของภาพในคลังจากพาธ `/media/<id>` (พาธอื่นคืนสตริงว่าง) */
export function mediaIdFromPath(mediaPath: string): string {
  const match = /^\/media\/([A-Za-z0-9_-]+)$/.exec(mediaPath.trim());
  return match?.[1] ?? "";
}

/** ชื่อไฟล์ → คำอธิบายภาพแบบอ่านง่าย (ตัดโฟลเดอร์/นามสกุลออก) */
export function altFromFilename(filename: string): string {
  const base = filename.trim().split(/[\\/]/).pop() ?? "";
  return base.replace(/\.[a-z0-9]+$/i, "").trim();
}

/**
 * คำอธิบายภาพสำรอง: ใช้ชื่อไฟล์จริงของภาพก่อน · ถ้าเป็นภาพในคลังและหาไม่พบ ใช้ชื่อกลาง
 *
 * ใช้ตอนบันทึกเมื่อผู้ใช้เว้นช่อง alt ว่าง — เจ้าของเลือก (2026-11-10) ว่า
 * "เว้นว่างได้ แต่ต้องมีชื่อภาพไว้แสดงผล" ⇒ ไม่ปล่อย alt ว่างและไม่ต้องแก้ schema
 */
export function fallbackHeroAltTh(mediaPath: string, mediaFilename: string | null = null): string {
  if (mediaPath.trim() === "") return "";
  const fromMedia = altFromFilename(mediaFilename ?? "");
  if (fromMedia !== "") return fromMedia;
  if (mediaIdFromPath(mediaPath) !== "") return DEFAULT_HERO_ALT_TH;
  return altFromFilename(mediaPath) || DEFAULT_HERO_ALT_TH;
}

/** ค่าที่รับจากฟอร์มหลังบ้าน (ยังไม่ผ่านการตรวจ) */
export type HeroSlideInput = {
  readonly mediaPath: string;
  readonly locale?: HeroSlideLocale;
  readonly altTh: string;
  readonly altEn: string;
  readonly focusX: number;
  readonly focusY: number;
  readonly zoom: number;
  readonly isActive: boolean;
};

export type HeroSlideParseOutcome =
  | { readonly ok: true; readonly value: HeroSlideInput }
  | { readonly ok: false; readonly problems: readonly string[] };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** บีบจุดโฟกัสให้เป็นจำนวนเต็ม 0–100 (ค่าที่ไม่ใช่ตัวเลข = กลางภาพ) */
export function clampFocus(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(Math.round(value), 0, 100) : 50;
}

/** บีบระดับซูมให้อยู่ใน 1–2 (ทศนิยม 2 ตำแหน่ง · ค่าที่ไม่ใช่ตัวเลข = ไม่ซูม) */
export function clampZoom(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return HERO_ZOOM_MIN;
  return clamp(Math.round(value * 100) / 100, HERO_ZOOM_MIN, HERO_ZOOM_MAX);
}

/** พาธต้องเป็นพาธภายในเว็บ (ห้าม URL เต็ม/ห้ามว่าง) — มติ D9 */
export function isLocalMediaPath(value: string): boolean {
  const path = value.trim();
  if (path === "" || !path.startsWith("/")) return false;
  return !path.startsWith("//") && !/^[a-z][a-z0-9+.-]*:/i.test(path);
}

/**
 * ตรวจค่าที่ส่งมาจากฟอร์ม/เบราว์เซอร์ก่อนบันทึก (ไม่เชื่อข้อมูลที่มาจากข้างนอก)
 * - ภาพต้องเป็นพาธในเว็บ · **alt ไทยต้องมี** สำหรับผู้เรียกที่ไม่มีข้อมูลชื่อไฟล์ (เช่น ตัวนำเข้า)
 *   · หน้าจอหลังบ้านเว้นว่างได้ แล้วใช้ `fallbackHeroAltTh()` เติมชื่อไฟล์ก่อนบันทึก (เจ้าของเลือก 2026-11-10)
 * - อังกฤษไม่บังคับแต่ถ้ามีต้องคู่กัน
 * - ช่วงค่าถูก "บีบ" ไม่ "ปฏิเสธ" (ผู้ใช้เลื่อนแถบแล้วเกินขอบไม่ควรถูกด่า)
 */
export function parseHeroSlideInput(raw: unknown): HeroSlideParseOutcome {
  const problems: string[] = [];
  const record = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  const mediaPath = typeof record["mediaPath"] === "string" ? record["mediaPath"].trim() : "";
  if (!isLocalMediaPath(mediaPath)) {
    problems.push("mediaPath: ต้องเป็นพาธภายในเว็บ (ขึ้นต้นด้วย /) และห้ามเป็น URL เต็ม");
  }

  const altTh = typeof record["altTh"] === "string" ? record["altTh"].trim() : "";
  if (altTh === "") problems.push("altTh: ต้องมีคำอธิบายภาพภาษาไทย (a11y)");

  const altEn = typeof record["altEn"] === "string" ? record["altEn"].trim() : "";
  if (altEn !== "" && altTh === "") problems.push("altEn: มีคำอธิบายอังกฤษแต่ไม่มีไทย");

  const localeRaw = textOf(record["locale"]);
  const locale: HeroSlideLocale = isHeroSlideLocale(localeRaw) ? localeRaw : "th";

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    value: {
      mediaPath,
      locale,
      altTh,
      altEn,
      focusX: clampFocus(record["focusX"]),
      focusY: clampFocus(record["focusY"]),
      zoom: clampZoom(record["zoom"]),
      isActive: record["isActive"] !== false,
    },
  };
}

/** เรียงสไลด์ตามลำดับที่ตั้งไว้ (ค่าน้อยก่อน · ลำดับเท่ากันใช้ id ให้ผลนิ่ง) */
/** อ่านค่าภาษาจากค่าดิบ (ไม่รู้จัก = ไทย) */
function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * เลือกสไลด์ที่แสดงตามภาษา — **หนึ่งสไลด์อยู่ได้ภาษาหรือภาษาเดียว**
 * (รอบ 342 ต่อ: ตัดตัวเลือก "ทั้งสองภาษา" ออก เพราะอ่านแล้วสับสนกับพฤติกรรมเดิม)
 * → คืนเฉพาะสไลด์ของภาษานั้น · ไม่มี = คืน [] (หน้าเว็บถอยไปใช้เทมเพลตเดิม)
 */
export function selectHeroSlidesForLocale(
  slides: readonly HeroPageSlide[],
  locale: "th" | "en",
): readonly HeroPageSlide[] {
  return slides.filter((slide) => (slide.locale ?? "th") === locale);
}

export function sortHeroPageSlides(slides: readonly HeroPageSlide[]): readonly HeroPageSlide[] {
  return [...slides].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** ย้ายสไลด์ขึ้น/ลงในรายการ (ใช้ทั้งหน้าจอหลังบ้านและเทสต์) */
export function moveHeroPageSlide(
  slides: readonly HeroPageSlide[],
  id: string,
  delta: number,
): readonly HeroPageSlide[] {
  const from = slides.findIndex((slide) => slide.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= slides.length) return slides;
  const next = [...slides];
  const moved = next[from];
  const target = next[to];
  if (moved === undefined || target === undefined) return slides;
  next[from] = target;
  next[to] = moved;
  return next;
}

/**
 * แปลง `object-position` ของเดิม (`features/home/slides.ts`) ให้เป็นจุดโฟกัสร้อยละ
 * รูปแบบที่รองรับ: `"center center"` · `"center 35%"` · `"20% 35%"` (คำสำคัญ: left/center/right · top/center/bottom)
 * ⚠️ อ่านไม่ได้ = กลางภาพ (ไม่เดา) — ใช้ตอนย้ายสไลด์เดิมขึ้นฐานข้อมูล
 */
export function focusFromObjectPosition(value: string): { readonly x: number; readonly y: number } {
  const parts = value.trim().toLowerCase().split(/\s+/).filter((part) => part !== "");
  if (parts.length === 0) return { x: 50, y: 50 };
  const [first = "", second = ""] = parts;
  if (parts.length === 1) return { x: axisValue(first, 50), y: 50 };
  return { x: axisValue(first, 50), y: axisValue(second, 50) };
}

function axisValue(token: string, fallback: number): number {
  if (token.endsWith("%")) {
    const parsed = Number.parseFloat(token.slice(0, -1));
    return Number.isFinite(parsed) ? clamp(parsed, 0, 100) : fallback;
  }
  /* คำสำคัญของ CSS — ใช้ค่ากลางของช่วงนั้น ๆ */
  if (token === "left" || token === "top") return 0;
  if (token === "right" || token === "bottom") return 100;
  return fallback;
}

/* ── เอฟเฟคเปลี่ยนภาพ + ความเร็ว (รอบที่ 185) ────────────────────────────────────
   ค่าเหล่านี้เป็นของ "hero ทั้งชุด" (ไม่ใช่รายใบ) — เก็บในตาราง `hero_setting` แถวเดียว
   ⚠️ ที่นี่เป็นแค่ค่าที่อนุญาต/การบีบช่วง — การแสดงผลจริงอยู่ที่ CSS (`[data-effect=…]`)
*/

import { DEFAULT_PR_CARD_FRAME, frameOf, type PrCardFrame } from "@/lib/hero/pr-card-frame";

export const HERO_EFFECTS = ["fade", "slide", "zoom", "none"] as const;
export type HeroEffect = (typeof HERO_EFFECTS)[number];

/** เวลาต่อภาพที่ให้เลือก (มิลลิวินาที) — เร็ว/ปกติ/ช้า */
export const HERO_SPEED_PRESETS: readonly number[] = [3000, 5000, 8000];

export const HERO_INTERVAL_MIN_MS = 2000;
export const HERO_INTERVAL_MAX_MS = 15000;

export const HERO_CARD_BACKGROUNDS = ["auto", ...THEME_PALETTE_SLOTS] as const;
export type HeroCardBackground = (typeof HERO_CARD_BACKGROUNDS)[number];

export function isHeroCardBackground(value: unknown): value is HeroCardBackground {
  return value === "auto" || isThemePaletteSlot(value);
}

const HERO_CARD_BACKGROUND_CLASSES: Readonly<Record<HeroCardBackground, string>> = {
  auto: "bg-surface/95",
  "palette-1": "site-theme-palette-1",
  "palette-2": "site-theme-palette-2",
  "palette-3": "site-theme-palette-3",
  "palette-4": "site-theme-palette-4",
  "palette-5": "site-theme-palette-5",
  "palette-6": "site-theme-palette-6",
};

export function heroCardBackgroundClass(background: HeroCardBackground): string {
  return HERO_CARD_BACKGROUND_CLASSES[background];
}

/**
 * คลาสปุ่มปิดของการ์ด PR — ใช้ **ตัวเดียวกันทั้งการ์ดจริงและพรีวิวหลังบ้าน**
 * (สี/พื้นผิวอยู่ใน `app/globals.css` `.hero-card-close` เพื่อไม่ให้สีพาเลตต์ของการ์ดย้อมสี X จนจม)
 */
export const HERO_CARD_CLOSE_BUTTON_CLASS =
  "hero-card-close grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-bold transition-colors";

export type HeroSetting = {
  readonly effect: HeroEffect;
  readonly intervalMs: number;
  /** กรอบภาพของการ์ด PR (รอบที่ 208) — 'auto' = ยืดหดตามสเกลภาพ */
  readonly prCardFrame: PrCardFrame;
  /** สีพื้นของการ์ด PR — ช่องสีจะอิงตามพาเลตต์ของธีมเว็บปัจจุบัน */
  readonly prCardBackground: HeroCardBackground;
  /** เปิดแสดงป้าย PR บนหน้าแรก */
  readonly showPrCard: boolean;
  /** แสดงป้าย PR บนแท็บเล็ต (เมื่อสวิตช์หลักเปิด) */
  readonly showPrCardTablet: boolean;
  /** แสดงป้าย PR บนมือถือ (เมื่อสวิตช์หลักเปิด) */
  readonly showPrCardMobile: boolean;
};

export const DEFAULT_HERO_SETTING: HeroSetting = {
  effect: "fade",
  intervalMs: 5000,
  prCardFrame: DEFAULT_PR_CARD_FRAME,
  prCardBackground: "auto",
  showPrCard: true,
  showPrCardTablet: true,
  showPrCardMobile: true,
};

export function isHeroEffect(value: string): value is HeroEffect {
  return (HERO_EFFECTS as readonly string[]).includes(value);
}

/** บีบเวลาต่อภาพให้อยู่ในช่วงที่อ่านทัน (ค่าที่ไม่ใช่ตัวเลข = ค่าเริ่มต้น) */
export function clampIntervalMs(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_HERO_SETTING.intervalMs;
  return Math.min(HERO_INTERVAL_MAX_MS, Math.max(HERO_INTERVAL_MIN_MS, Math.round(value)));
}

/** อ่านค่าเอฟเฟค/ความเร็วจากค่าดิบ (ฐานข้อมูล/ฟอร์ม) — ค่าที่ไม่รู้จักถอยไปใช้ค่าเริ่มต้น ไม่โยน error */
export function parseHeroSetting(raw: unknown): HeroSetting {
  const record = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const effect = typeof record["effect"] === "string" ? record["effect"] : "";
  const interval = record["intervalMs"] ?? record["interval_ms"];
  const frame = record["prCardFrame"] ?? record["pr_card_frame"] ?? record["imageFrame"];
  const cardBackground = record["prCardBackground"] ?? record["pr_card_background"];
  const showPrCard = record["showPrCard"] ?? record["show_pr_card"];
  const showPrCardTablet = record["showPrCardTablet"] ?? record["show_pr_card_tablet"];
  const showPrCardMobile = record["showPrCardMobile"] ?? record["show_pr_card_mobile"];
  return {
    effect: isHeroEffect(effect) ? effect : DEFAULT_HERO_SETTING.effect,
    intervalMs: clampIntervalMs(typeof interval === "string" ? Number(interval) : interval),
    prCardFrame: frameOf(typeof frame === "string" ? frame : ""),
    prCardBackground: isHeroCardBackground(cardBackground) ? cardBackground : DEFAULT_HERO_SETTING.prCardBackground,
    showPrCard: showPrCard !== false && showPrCard !== "false",
    showPrCardTablet: showPrCardTablet !== false && showPrCardTablet !== "false",
    showPrCardMobile: showPrCardMobile !== false && showPrCardMobile !== "false",
  };
}
