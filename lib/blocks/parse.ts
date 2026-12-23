import {
  BLOCK_ALIGNS,
  BLOCK_BACKGROUNDS,
  BLOCK_COLUMN_WIDTHS,
  BLOCK_SCHEMA_VERSION,
  BLOCK_SIZES,
  BLOCK_SPACINGS,
  BLOCK_TEXT_COLORS,
  BLOCK_TEXT_SIZES,
  BLOCK_WIDTHS,
  CTA_TONES,
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_LAYOUT,
  FORM_BLOCK_KINDS,
  LEGACY_BLOCK_SCHEMA_VERSION,
  MAX_BLOCKS_PER_COLUMN,
  MAX_BLOCKS_PER_PAGE,
  MAX_BLOCKS_TOTAL,
  MAX_BLOCK_DEPTH,
  MAX_CARDS,
  MAX_COLUMNS,
  GALLERY_IMAGE_SHAPES,
  MAX_GALLERY_ITEMS,
  MAX_MARKETPLACE_LINKS,
  MAX_RECIPE_ITEMS,
  MAX_ROSTER_MEMBERS,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  PAGE_LAYOUTS,
  countBlocks,
  emptyText,
  equalColumnWidth,
  isBlockType,
  isPageLayout,
  nextPrefixedId,
  readVisibility,
  HERO_ZOOM_MAX,
  HERO_ZOOM_MIN,
  MAX_HERO_SLIDES,
  type Block,
  type BlockCard,
  type BlockCardBackground,
  type BlockCardMap,
  type BlockColumn,
  type BlockColumnWidth,
  type BlockDocument,
  type BlockGalleryItem,
  type BlockMedia,
  type BlockStyle,
  type BlockTableRow,
  type HeroSlideItem,
  type MarketplaceBrand,
  type MarketplaceLinkItem,
  type PageLayout,
  type RecipeCardItem,
  type RosterMember,
} from "@/lib/blocks/types";
import { isBlockCardBackground } from "@/lib/blocks/card-style";
import { MARKETPLACE_CARD_TONE_VALUES } from "@/lib/blocks/marketplace-links";
import { showcaseOptionsFromUnknown } from "@/lib/blocks/product-showcase";
import { recipeShowcaseOptionsFromUnknown } from "@/lib/blocks/recipe-showcase";
import { newsShowcaseOptionsFromUnknown } from "@/lib/blocks/news-showcase";
import { migrateDocumentValue } from "@/lib/blocks/migrate";
import type { LocalizedValue } from "@/lib/content/types";
import { whereToBuy as whereToBuyEn } from "@/lib/i18n/messages/areas/en/home";
import { whereToBuy as whereToBuyTh } from "@/lib/i18n/messages/areas/th/home";

/**
 * แปลงสิ่งที่หน้าจอส่งมา (unknown) เป็นเอกสารบล็อกที่เชื่อถือได้
 *
 * เหมือน `lib/content/parse.ts`: **ไม่เชื่อข้อมูลจากเบราว์เซอร์** และ **ไม่โยน error**
 * บล็อกที่รูปทรงเสียหายจะถูกรายงานใน `problems` และถูกข้าม (ไม่ทำให้ทั้งหน้าพัง)
 *
 * ตั้งแต่รอบที่ 71 (X1.1)
 * - **ย้ายรุ่นก่อนอ่านเสมอ** (`migrateDocumentValue`) ⇒ ข้อมูลที่บันทึกด้วยรุ่นเก่าเปิดได้เหมือนเดิม
 * - อ่าน **บล็อกซ้อน** (`row` → คอลัมน์ → บล็อกลูก) ได้ 1 ชั้น · id ต้องไม่ซ้ำกัน **ทั้งหน้า** (รวมของที่ซ้อน)
 * - รุ่นที่ใหม่กว่ารุ่นที่ระบบรู้จัก = ข้ามบล็อกนั้นพร้อมรายงาน (กันเขียนทับข้อมูลของโค้ดรุ่นถัดไป)
 */

export type BlockParseOutcome =
  | { readonly ok: true; readonly document: BlockDocument }
  | { readonly ok: false; readonly problems: readonly string[] };

type ParseContext = {
  /** ความลึกปัจจุบัน (0 = ระดับหน้า) — ใช้กัน "แถวซ้อนแถว" */
  readonly depth: number;
  /** id ที่ใช้ไปแล้วทั้งหน้า (รวมบล็อกที่ซ้อน) */
  readonly seenIds: Set<string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(container: Record<string, unknown>, key: string, path: string, problems: string[]): string {
  const value = container[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    problems.push(`${path}: ต้องเป็นข้อความ`);
    return "";
  }
  return value;
}

function readText(container: Record<string, unknown>, key: string, path: string, problems: string[]): LocalizedValue {
  const value = container[key];
  if (value === undefined || value === null) return emptyText();
  if (!isRecord(value)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์ {th, en}`);
    return emptyText();
  }
  return {
    th: readString(value, "th", `${path}.th`, problems),
    en: readString(value, "en", `${path}.en`, problems),
  };
}

function readBoolean(container: Record<string, unknown>, key: string, path: string, problems: string[]): boolean {
  const value = container[key];
  if (value === undefined || value === null) return false;
  if (typeof value !== "boolean") {
    problems.push(`${path}: ต้องเป็น true/false`);
    return false;
  }
  return value;
}

function readMedia(container: Record<string, unknown>, key: string, path: string, problems: string[]): BlockMedia | null {
  const value = container[key];
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์ของภาพ`);
    return null;
  }

  const mediaPath = readString(value, "path", `${path}.path`, problems);
  if (mediaPath === "") return null;

  return {
    path: mediaPath,
    altTh: readString(value, "altTh", `${path}.altTh`, problems),
    altEn: readString(value, "altEn", `${path}.altEn`, problems),
    hasWatermark: readBoolean(value, "hasWatermark", `${path}.hasWatermark`, problems),
  };
}

function readChoice<T extends string>(
  container: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
  path: string,
  problems: string[],
): T {
  const value = container[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    problems.push(`${path}: ต้องเป็นหนึ่งใน ${allowed.join(" | ")}`);
    return fallback;
  }
  return value as T;
}

function readIntChoice(
  container: Record<string, unknown>,
  key: string,
  allowed: readonly number[],
  fallback: number,
  path: string,
  problems: string[],
): number {
  const value = container[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "number" || !allowed.includes(value)) {
    problems.push(`${path}: ต้องเป็นหนึ่งใน ${allowed.join(" | ")}`);
    return fallback;
  }
  return value;
}

function readStyle(block: Record<string, unknown>, path: string, problems: string[]): BlockStyle {
  const style = isRecord(block["style"]) ? block["style"] : {};
  if (block["style"] !== undefined && !isRecord(block["style"])) {
    problems.push(`${path}.style: ต้องเป็นออบเจ็กต์`);
  }

  return {
    align: readChoice(style, "align", BLOCK_ALIGNS, DEFAULT_BLOCK_STYLE.align, `${path}.style.align`, problems),
    width: readChoice(style, "width", BLOCK_WIDTHS, DEFAULT_BLOCK_STYLE.width, `${path}.style.width`, problems),
    spacing: readChoice(style, "spacing", BLOCK_SPACINGS, DEFAULT_BLOCK_STYLE.spacing, `${path}.style.spacing`, problems),
    background: readChoice(style, "background", BLOCK_BACKGROUNDS, DEFAULT_BLOCK_STYLE.background, `${path}.style.background`, problems),
    size: readChoice(style, "size", BLOCK_SIZES, DEFAULT_BLOCK_STYLE.size, `${path}.style.size`, problems),
    textColor: readChoice(style, "textColor", BLOCK_TEXT_COLORS, DEFAULT_BLOCK_STYLE.textColor ?? "auto", `${path}.style.textColor`, problems),
    textSize: readChoice(style, "textSize", BLOCK_TEXT_SIZES, DEFAULT_BLOCK_STYLE.textSize ?? "md", `${path}.style.textSize`, problems),
  };
}

function readCardMap(container: Record<string, unknown>, path: string, problems: string[]): BlockCardMap | null {
  const value = container["map"];
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์ {src, title}`);
    return null;
  }
  return {
    src: readString(value, "src", `${path}.src`, problems),
    title: readText(value, "title", `${path}.title`, problems),
  };
}

function readCardBackground(
  container: Record<string, unknown>,
  path: string,
  problems: string[],
): BlockCardBackground | undefined {
  const value = container["background"];
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && isBlockCardBackground(value)) return value;
  problems.push(`${path}: ต้องเป็น auto หรือ palette-1…palette-6`);
  return undefined;
}

function readCards(container: Record<string, unknown>, path: string, problems: string[]): readonly BlockCard[] {
  const value = container["items"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.items: ต้องเป็นรายการ (array)`);
    return [];
  }

  if (value.length > MAX_CARDS) {
    problems.push(`${path}.items: เกินที่อนุญาต (${value.length} > ${MAX_CARDS}) — ตัดส่วนเกินทิ้ง`);
  }

  return value.slice(0, MAX_CARDS).map((entry, index) => {
    const cardPath = `${path}.items[${index}]`;
    if (!isRecord(entry)) {
      problems.push(`${cardPath}: ต้องเป็นออบเจ็กต์`);
      return { title: emptyText(), body: emptyText(), href: "", image: null };
    }
    const map = readCardMap(entry, `${cardPath}.map`, problems);
    const background = readCardBackground(entry, `${cardPath}.background`, problems);
    return {
      title: readText(entry, "title", `${cardPath}.title`, problems),
      body: readText(entry, "body", `${cardPath}.body`, problems),
      href: readString(entry, "href", `${cardPath}.href`, problems),
      image: readMedia(entry, "image", `${cardPath}.image`, problems),
      ...(map === null ? {} : { map }),
      ...(background === undefined ? {} : { background }),
    };
  });
}

/** อ่านข้อความ TH/EN จากค่าดิบตรง ๆ (ใช้กับรายการ เช่น หัวคอลัมน์/เซลล์/คำบรรยายภาพ) */
function toText(value: unknown, path: string, problems: string[]): LocalizedValue {
  if (value === undefined || value === null) return emptyText();
  if (!isRecord(value)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์ {th, en}`);
    return emptyText();
  }
  return {
    th: readString(value, "th", `${path}.th`, problems),
    en: readString(value, "en", `${path}.en`, problems),
  };
}

/** อ่านภาพจากค่าดิบตรง ๆ — ไม่มีพาธ = null (เหมือนกันทั้งระบบ) */
function toMedia(value: unknown, path: string, problems: string[]): BlockMedia | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์ของภาพ`);
    return null;
  }
  const mediaPath = readString(value, "path", `${path}.path`, problems);
  if (mediaPath === "") return null;
  return {
    path: mediaPath,
    altTh: readString(value, "altTh", `${path}.altTh`, problems),
    altEn: readString(value, "altEn", `${path}.altEn`, problems),
    hasWatermark: readBoolean(value, "hasWatermark", `${path}.hasWatermark`, problems),
  };
}

/** อ่านรายการข้อความ TH/EN (หัวคอลัมน์ของตาราง) พร้อมเพดานจำนวน */
function readTextList(
  container: Record<string, unknown>,
  key: string,
  path: string,
  problems: string[],
  limit: number,
): readonly LocalizedValue[] {
  const value = container[key];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.${key}: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > limit) {
    problems.push(`${path}.${key}: เกินที่อนุญาต (${value.length} > ${limit}) — ตัดส่วนเกินทิ้ง`);
  }
  return value.slice(0, limit).map((raw, index) => toText(raw, `${path}.${key}[${index}]`, problems));
}

/** อ่านแถวของตาราง — **จัดช่องให้เท่าหัวคอลัมน์เสมอ** (ขาด = ว่าง · เกิน = ตัดทิ้ง) */
function readTableRows(
  entry: Record<string, unknown>,
  path: string,
  problems: string[],
  columnCount: number,
): readonly BlockTableRow[] {
  const value = entry["rows"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.rows: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > MAX_TABLE_ROWS) {
    problems.push(`${path}.rows: เกินที่อนุญาต (${value.length} > ${MAX_TABLE_ROWS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seen = new Set<string>();
  return value.slice(0, MAX_TABLE_ROWS).map((raw, index) => {
    const rowPath = `${path}.rows[${index}]`;
    const record = isRecord(raw) ? raw : {};
    if (!isRecord(raw)) problems.push(`${rowPath}: ต้องเป็นออบเจ็กต์`);

    let id = readString(record, "id", `${rowPath}.id`, problems);
    if (id === "" || seen.has(id)) {
      if (id !== "") problems.push(`${rowPath}.id: ซ้ำกับแถวก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = nextPrefixedId("row", seen);
    }
    seen.add(id);

    const cellsRaw = record["cells"];
    if (cellsRaw !== undefined && !Array.isArray(cellsRaw)) problems.push(`${rowPath}.cells: ต้องเป็นรายการ`);
    const cells = Array.isArray(cellsRaw) ? cellsRaw : [];
    const normalized = Array.from({ length: columnCount }, (_unused, cellIndex) =>
      toText(cells[cellIndex], `${rowPath}.cells[${cellIndex}]`, problems),
    );
    return { id, cells: normalized };
  });
}

/**
 * อ่าน "สไลด์" ของบล็อก hero (รอบที่ 183 · เฟส 2 ส่วน (ก)) — ฟิลด์เสริม
 * · ไม่ส่งมา/ไม่ใช่อาร์เรย์ = `[]` ⇒ เอกสารเดิมไม่เปลี่ยนพฤติกรรม (ยังใช้ `image` เดี่ยว)
 * · เกิน `MAX_HERO_SLIDES` = ตัดส่วนเกินพร้อม **รายงาน** (ไม่ทำให้เอกสารใช้ไม่ได้)
 * · `focusX`/`focusY` ถูกบีบให้อยู่ใน 0–100 · `zoom` อยู่ใน 1–2 (ค่าที่เพี้ยนใช้ค่าที่ปลอดภัย ไม่โยน error)
 */
function readHeroSlides(entry: Record<string, unknown>, path: string, problems: string[]): readonly HeroSlideItem[] {
  const raw = entry["slides"];
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    problems.push(`${path}.slides: ต้องเป็นรายการ`);
    return [];
  }
  if (raw.length > MAX_HERO_SLIDES) {
    problems.push(`${path}.slides: เกิน ${MAX_HERO_SLIDES} ภาพ — ส่วนที่เกินถูกตัดออก`);
  }

  const slides: HeroSlideItem[] = [];
  raw.slice(0, MAX_HERO_SLIDES).forEach((item, index) => {
    const itemPath = `${path}.slides[${index}]`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      problems.push(`${itemPath}: ต้องเป็นออบเจ็กต์`);
      return;
    }
    const record = item as Record<string, unknown>;
    slides.push({
      id: readString(record, "id", `${itemPath}.id`, problems),
      image: readMedia(record, "image", `${itemPath}.image`, problems),
      focusX: clampHeroPercent(record["focusX"], 50),
      focusY: clampHeroPercent(record["focusY"], 50),
      zoom: clampHeroZoom(record["zoom"]),
    });
  });

  return slides;
}

/** เปอร์เซ็นต์จุดโฟกัส (0–100) — ค่าที่ไม่ใช่ตัวเลขใช้ค่ากลาง (ภาพยังเห็นครบ) */
function clampHeroPercent(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** ระดับซูม (1–2) — ค่าที่ไม่ใช่ตัวเลขถือว่า "ไม่ซูม" */
function clampHeroZoom(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return HERO_ZOOM_MIN;
  return Math.min(HERO_ZOOM_MAX, Math.max(HERO_ZOOM_MIN, Math.round(value * 100) / 100));
}

/** อ่านภาพในแกลเลอรี — ใบที่ยังไม่เลือกภาพ (`image = null`) ยังเก็บไว้ได้ (validator เตือนเอง) */
function readGalleryItems(entry: Record<string, unknown>, path: string, problems: string[]): readonly BlockGalleryItem[] {
  const value = entry["items"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.items: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > MAX_GALLERY_ITEMS) {
    problems.push(`${path}.items: เกินที่อนุญาต (${value.length} > ${MAX_GALLERY_ITEMS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seen = new Set<string>();
  const items: BlockGalleryItem[] = [];
  value.slice(0, MAX_GALLERY_ITEMS).forEach((raw, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(raw)) {
      problems.push(`${itemPath}: ต้องเป็นออบเจ็กต์`);
      return;
    }

    let id = readString(raw, "id", `${itemPath}.id`, problems);
    if (id === "" || seen.has(id)) {
      if (id !== "") problems.push(`${itemPath}.id: ซ้ำกับภาพก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = nextPrefixedId("img", seen);
    }
    seen.add(id);

    items.push({
      id,
      image: toMedia(raw["image"], `${itemPath}.image`, problems),
      caption: toText(raw["caption"], `${itemPath}.caption`, problems),
    });
  });
  return items;
}

function readRosterMembers(entry: Record<string, unknown>, path: string, problems: string[]): readonly RosterMember[] {
  const value = entry["members"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.members: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > MAX_ROSTER_MEMBERS) {
    problems.push(`${path}.members: เกินที่อนุญาต (${value.length} > ${MAX_ROSTER_MEMBERS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seen = new Set<string>();
  const members: RosterMember[] = [];
  value.slice(0, MAX_ROSTER_MEMBERS).forEach((raw, index) => {
    const memberPath = `${path}.members[${index}]`;
    if (!isRecord(raw)) {
      problems.push(`${memberPath}: ต้องเป็นออบเจ็กต์`);
      return;
    }

    let id = readString(raw, "id", `${memberPath}.id`, problems);
    if (id === "" || seen.has(id)) {
      if (id !== "") problems.push(`${memberPath}.id: ซ้ำกับคนก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = nextPrefixedId("person", seen);
    }
    seen.add(id);

    members.push({
      id,
      name: toText(raw["name"], `${memberPath}.name`, problems),
      role: toText(raw["role"], `${memberPath}.role`, problems),
      image: toMedia(raw["image"], `${memberPath}.image`, problems),
    });
  });

  return members;
}

/** อ่านรายการเมนูอาหาร (บล็อก "เมนูอาหาร") — ใบที่ยังไม่มีภาพยังอยู่ได้ (validator เตือนเอง) */
function readRecipeItems(entry: Record<string, unknown>, path: string, problems: string[]): readonly RecipeCardItem[] {
  const value = entry["items"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.items: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > MAX_RECIPE_ITEMS) {
    problems.push(`${path}.items: เกินที่อนุญาต (${value.length} > ${MAX_RECIPE_ITEMS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seen = new Set<string>();
  const items: RecipeCardItem[] = [];
  value.slice(0, MAX_RECIPE_ITEMS).forEach((raw, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(raw)) {
      problems.push(`${itemPath}: ต้องเป็นออบเจ็กต์`);
      return;
    }

    let id = readString(raw, "id", `${itemPath}.id`, problems);
    if (id === "" || seen.has(id)) {
      if (id !== "") problems.push(`${itemPath}.id: ซ้ำกับเมนูก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = nextPrefixedId("recipe", seen);
    }
    seen.add(id);

    items.push({
      id,
      title: toText(raw["title"], `${itemPath}.title`, problems),
      body: toText(raw["body"], `${itemPath}.body`, problems),
      ingredients: toText(raw["ingredients"], `${itemPath}.ingredients`, problems),
      steps: toText(raw["steps"], `${itemPath}.steps`, problems),
      image: toMedia(raw["image"], `${itemPath}.image`, problems),
    });
  });

  return items;
}

/** อ่านแบรนด์ที่มุมปุ่ม — ค่าที่ไม่รู้จักถูกเพิกเฉย (ไม่ทำให้เอกสารพัง) */
function readMarketplaceBrand(value: unknown, path: string, problems: string[]): MarketplaceBrand | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    problems.push(`${path}: ต้องเป็นข้อความ (waiwai/serda)`);
    return null;
  }
  const brand = value.trim();
  if (brand === "") return null;
  if (brand === "waiwai" || brand === "serda") return brand;
  problems.push(`${path}: ค่าแบรนด์ไม่รู้จัก "${brand}" — ใช้ null`);
  return null;
}

/** อ่านรายการช่องทางจำหน่ายของบล็อก "ที่ซื้อสินค้า" — ไม่ระบุ = ใช้ค่าเริ่มต้นจาก SITE */
function readMarketplaceItems(
  entry: Record<string, unknown>,
  path: string,
  problems: string[],
): readonly MarketplaceLinkItem[] {
  const value = entry["items"];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${path}.items: ต้องเป็นรายการ`);
    return [];
  }
  if (value.length > MAX_MARKETPLACE_LINKS) {
    problems.push(`${path}.items: เกินที่อนุญาต (${value.length} > ${MAX_MARKETPLACE_LINKS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seen = new Set<string>();
  const items: MarketplaceLinkItem[] = [];
  value.slice(0, MAX_MARKETPLACE_LINKS).forEach((raw, index) => {
    const itemPath = `${path}.items[${index}]`;
    if (!isRecord(raw)) {
      problems.push(`${itemPath}: ต้องเป็นออบเจ็กต์`);
      return;
    }

    let id = readString(raw, "id", `${itemPath}.id`, problems);
    if (id === "" || seen.has(id)) {
      if (id !== "") problems.push(`${itemPath}.id: ซ้ำกับช่องทางก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = nextPrefixedId("shop", seen);
    }
    seen.add(id);

    items.push({
      id,
      label: toText(raw["label"], `${itemPath}.label`, problems),
      href: readString(raw, "href", `${itemPath}.href`, problems),
      logo: toMedia(raw["logo"], `${itemPath}.logo`, problems),
      brand: readMarketplaceBrand(raw["brand"], `${itemPath}.brand`, problems),
    });
  });

  return items;
}

/** จำนวนคอลัมน์ของเมนูอาหาร (1 | 2 | 3) — การ์ดเมนูมีส่วนผสม/วิธีทำ จึงไม่ควรเกิน 3 คอลัมน์ */
function readRecipeColumns(container: Record<string, unknown>, path: string, problems: string[]): 1 | 2 | 3 {
  const value = readIntChoice(container, "columns", [1, 2, 3], 2, path, problems);
  if (value === 1) return 1;
  if (value === 3) return 3;
  return 2;
}

/** จำนวนคอลัมน์ของแกลเลอรี (2 | 3 | 4) */
function readGalleryColumns(container: Record<string, unknown>, path: string, problems: string[]): 2 | 3 | 4 {
  const value = readIntChoice(container, "columns", [2, 3, 4], 3, path, problems);
  return value === 2 ? 2 : value === 4 ? 4 : 3;
}

function readColumns(container: Record<string, unknown>, path: string, problems: string[]): 1 | 2 | 3 | 4 {
  const value = readIntChoice(container, "columns", [1, 2, 3, 4], 3, path, problems);
  if (value === 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  return 4;
}

/** สร้าง id ใหม่ที่ยังไม่ถูกใช้ทั้งหน้า (ผลซ้ำได้ — ไม่ใช้การสุ่ม) */
function freshBlockId(seen: Set<string>): string {
  let index = seen.size + 1;
  let candidate = `block-${index}`;
  while (seen.has(candidate)) {
    index += 1;
    candidate = `block-${index}`;
  }
  return candidate;
}

/** สร้าง id คอลัมน์ใหม่ที่ไม่ซ้ำภายในแถวเดียว */
function freshColumnId(seen: Set<string>): string {
  let index = seen.size + 1;
  let candidate = `col-${index}`;
  while (seen.has(candidate)) {
    index += 1;
    candidate = `col-${index}`;
  }
  return candidate;
}

/**
 * อ่านรุ่นของบล็อก
 * - ไม่มีฟิลด์ = รุ่น 1 (ข้อมูลก่อนรอบที่ 71) ⇒ ถือว่าใช้ได้ (ตัวย้ายรุ่นประทับรุ่นให้แล้ว/จะประทับตอนบันทึก)
 * - รุ่นใหม่กว่ารุ่นที่โค้ดนี้รู้จัก = **ข้ามบล็อกนี้พร้อมรายงาน** (ไม่เดา ไม่เขียนทับ)
 */
function readBlockVersion(entry: Record<string, unknown>, path: string, problems: string[]): number | null {
  const raw = entry["version"];
  if (raw === undefined || raw === null) return LEGACY_BLOCK_SCHEMA_VERSION;

  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
    problems.push(`${path}.version: ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป`);
    return null;
  }
  if (raw > BLOCK_SCHEMA_VERSION) {
    problems.push(`${path}.version: บล็อกถูกบันทึกด้วยรุ่นใหม่กว่า (${raw} > ${BLOCK_SCHEMA_VERSION}) — ข้ามบล็อกนี้`);
    return null;
  }
  return raw;
}

/** อ่านคอลัมน์ของบล็อก "แถว" (พร้อมบล็อกลูกด้านใน) */
function readRowColumns(
  entry: Record<string, unknown>,
  path: string,
  problems: string[],
  context: ParseContext,
): readonly BlockColumn[] {
  const value = entry["columns"];
  if (!Array.isArray(value)) {
    problems.push(`${path}.columns: ต้องเป็นรายการคอลัมน์`);
    return [];
  }
  if (value.length === 0) {
    problems.push(`${path}.columns: ต้องมีอย่างน้อย 1 คอลัมน์`);
    return [];
  }
  if (value.length > MAX_COLUMNS) {
    problems.push(`${path}.columns: จำนวนเกินที่อนุญาต (${value.length} > ${MAX_COLUMNS}) — ตัดส่วนเกินทิ้ง`);
  }

  const seenColumnIds = new Set<string>();
  const defaultWidth = equalColumnWidth(Math.min(value.length, MAX_COLUMNS));

  return value.slice(0, MAX_COLUMNS).map((raw, index): BlockColumn => {
    const columnPath = `${path}.columns[${index}]`;
    if (!isRecord(raw)) {
      problems.push(`${columnPath}: ต้องเป็นออบเจ็กต์`);
      const id = freshColumnId(seenColumnIds);
      seenColumnIds.add(id);
      return { id, width: defaultWidth, blocks: [] };
    }

    let id = readString(raw, "id", `${columnPath}.id`, problems);
    if (id === "" || seenColumnIds.has(id)) {
      if (id !== "") problems.push(`${columnPath}.id: ซ้ำกับคอลัมน์ก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = freshColumnId(seenColumnIds);
    }
    seenColumnIds.add(id);

    const width = readChoice<BlockColumnWidth>(raw, "width", BLOCK_COLUMN_WIDTHS, defaultWidth, `${columnPath}.width`, problems);
    const blocks = readBlockList(raw["blocks"] ?? [], `${columnPath}.blocks`, problems, {
      depth: context.depth + 1,
      seenIds: context.seenIds,
    }, MAX_BLOCKS_PER_COLUMN);

    return { id, width, blocks };
  });
}

/** อ่านบล็อกหนึ่งก้อน (เรียกซ้ำได้สำหรับบล็อกลูกในคอลัมน์) */
function readBlock(entry: unknown, path: string, problems: string[], context: ParseContext): Block | null {
  if (!isRecord(entry)) {
    problems.push(`${path}: ต้องเป็นออบเจ็กต์`);
    return null;
  }

  const rawType = entry["type"];
  if (typeof rawType !== "string" || !isBlockType(rawType)) {
    problems.push(`${path}.type: ไม่รู้จักชนิดบล็อก "${String(rawType)}" — ข้ามบล็อกนี้`);
    return null;
  }

  /* ซ้อนได้ 1 ชั้น: "แถวในแถว" ถูกปฏิเสธ (กันเลย์เอาต์พัง + กันข้อมูลลึกไม่จำกัด) */
  if (rawType === "row" && context.depth >= MAX_BLOCK_DEPTH) {
    problems.push(`${path}.type: ซ้อนแถวในแถวไม่ได้ (ลึกเกิน ${MAX_BLOCK_DEPTH} ชั้น) — ข้ามบล็อกนี้`);
    return null;
  }

  const version = readBlockVersion(entry, path, problems);
  if (version === null) return null;

  const id = readString(entry, "id", `${path}.id`, problems);
  const style = readStyle(entry, path, problems);
  /* ซ่อน/แสดงตามขนาดจอ (X1.6) — ค่าผิดรูป/แสดงทุกขนาด = ไม่ใส่ฟิลด์ (พฤติกรรมเดิมเป๊ะ) */
  const visibility = readVisibility(entry["visibility"]);
  /* ผลลัพธ์ที่ได้เป็น "รุ่นปัจจุบัน" เสมอ (ผ่านตัวย้ายรุ่นมาแล้ว) */
  const base =
    visibility === undefined
      ? { id, version: BLOCK_SCHEMA_VERSION, style }
      : { id, version: BLOCK_SCHEMA_VERSION, style, visibility };

  switch (rawType) {
    case "hero":
      return {
        ...base,
        type: "hero",
        title: readText(entry, "title", `${path}.title`, problems),
        subtitle: readText(entry, "subtitle", `${path}.subtitle`, problems),
        note: readText(entry, "note", `${path}.note`, problems),
        image: readMedia(entry, "image", `${path}.image`, problems),
        slides: readHeroSlides(entry, path, problems),
        ctaLabel: readText(entry, "ctaLabel", `${path}.ctaLabel`, problems),
        ctaHref: readString(entry, "ctaHref", `${path}.ctaHref`, problems),
      };
    case "heading":
      return {
        ...base,
        type: "heading",
        text: readText(entry, "text", `${path}.text`, problems),
        level: readIntChoice(entry, "level", [2, 3], 2, `${path}.level`, problems) === 3 ? 3 : 2,
      };
    case "richText":
      return {
        ...base,
        type: "richText",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        ctaLabel: readText(entry, "ctaLabel", `${path}.ctaLabel`, problems),
        ctaHref: readString(entry, "ctaHref", `${path}.ctaHref`, problems),
      };
    case "imageText":
      return {
        ...base,
        type: "imageText",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        image: readMedia(entry, "image", `${path}.image`, problems),
        side: readChoice(entry, "side", ["left", "right"] as const, "right", `${path}.side`, problems),
      };
    /* รอบที่ 259 — ภาพใหญ่: มีแค่ภาพ (ไม่มีหัวข้อ/คำบรรยาย ⇒ ไม่มีอะไรให้อ่านเพิ่ม) */
    case "image":
      return {
        ...base,
        type: "image",
        image: readMedia(entry, "image", `${path}.image`, problems),
      };
    case "cards":
      return {
        ...base,
        type: "cards",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        columns: readColumns(entry, `${path}.columns`, problems),
        items: readCards(entry, path, problems),
      };
    case "cta":
      return {
        ...base,
        type: "cta",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        label: readText(entry, "label", `${path}.label`, problems),
        href: readString(entry, "href", `${path}.href`, problems),
        tone: readChoice(entry, "tone", CTA_TONES, "brand", `${path}.tone`, problems),
      };
    case "quote":
      return {
        ...base,
        type: "quote",
        text: readText(entry, "text", `${path}.text`, problems),
        attribution: readText(entry, "attribution", `${path}.attribution`, problems),
      };
    case "divider":
      return { ...base, type: "divider" };
    case "table": {
      const columns = readTextList(entry, "columns", path, problems, MAX_TABLE_COLUMNS);
      if (columns.length === 0) problems.push(`${path}.columns: ต้องมีอย่างน้อย 1 คอลัมน์`);
      return {
        ...base,
        type: "table",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        caption: readText(entry, "caption", `${path}.caption`, problems),
        columns,
        rows: readTableRows(entry, path, problems, columns.length),
        firstColumnHeader: readBoolean(entry, "firstColumnHeader", `${path}.firstColumnHeader`, problems),
      };
    }
    case "map":
      return {
        ...base,
        type: "map",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        caption: readText(entry, "caption", `${path}.caption`, problems),
        image: readMedia(entry, "image", `${path}.image`, problems),
        linkHref: readString(entry, "linkHref", `${path}.linkHref`, problems),
        linkLabel: readText(entry, "linkLabel", `${path}.linkLabel`, problems),
      };
    case "form":
      return {
        ...base,
        type: "form",
        kind: readChoice(entry, "kind", FORM_BLOCK_KINDS, "contact", `${path}.kind`, problems),
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
      };
    case "gallery":
      return {
        ...base,
        type: "gallery",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        items: readGalleryItems(entry, path, problems),
        columns: readGalleryColumns(entry, `${path}.columns`, problems),
        /* รอบที่ 262 — ไม่ระบุ = "landscape" (เอกสารเดิมไม่เปลี่ยนพฤติกรรม) */
        imageShape: readChoice(entry, "imageShape", GALLERY_IMAGE_SHAPES, "landscape", `${path}.imageShape`, problems),
      };
    case "rosterText":
      return {
        ...base,
        type: "rosterText",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        /* ใช้ตัวอ่าน 2|3|4 ตัวเดียวกับแกลเลอรี (ความหมายเดียวกัน: จำนวนคอลัมน์ของกริด) */
        columns: readGalleryColumns(entry, `${path}.columns`, problems),
        members: readRosterMembers(entry, path, problems),
      };
    case "recipeCards":
      return {
        ...base,
        type: "recipeCards",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        columns: readRecipeColumns(entry, `${path}.columns`, problems),
        items: readRecipeItems(entry, path, problems),
      };
    case "productShowcase": {
      /* บล็อกไดนามิก — อ่านเฉพาะ "ตัวเลือก" (ข้อมูลจริงมาจากฐานข้อมูล) */
      const options = showcaseOptionsFromUnknown(entry);
      return {
        ...base,
        type: "productShowcase",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        ctaLabel: readText(entry, "ctaLabel", `${path}.ctaLabel`, problems),
        ctaHref: readString(entry, "ctaHref", `${path}.ctaHref`, problems),
        ...options,
      };
    }
    case "recipeShowcase": {
      /* บล็อกไดนามิก (รอบที่ 222) — อ่านเฉพาะ "ตัวเลือก" (เมนูจริงมาจากฐานข้อมูล) */
      const options = recipeShowcaseOptionsFromUnknown(entry);
      return {
        ...base,
        type: "recipeShowcase",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        ctaLabel: readText(entry, "ctaLabel", `${path}.ctaLabel`, problems),
        ctaHref: readString(entry, "ctaHref", `${path}.ctaHref`, problems),
        ...options,
      };
    }
    case "newsShowcase": {
      /* บล็อกไดนามิก (รอบที่ 223) — อ่านเฉพาะ "ตัวเลือก" (ข่าวจริงมาจากฐานข้อมูล) */
      const options = newsShowcaseOptionsFromUnknown(entry);
      return {
        ...base,
        type: "newsShowcase",
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        ctaLabel: readText(entry, "ctaLabel", `${path}.ctaLabel`, problems),
        ctaHref: readString(entry, "ctaHref", `${path}.ctaHref`, problems),
        ...options,
      };
    }
    case "marketplaceLinks":
      return {
        ...base,
        type: "marketplaceLinks",
        eyebrow: readText(entry, "eyebrow", `${path}.eyebrow`, problems),
        heading: readText(entry, "heading", `${path}.heading`, problems),
        body: readText(entry, "body", `${path}.body`, problems),
        retailNote: Object.prototype.hasOwnProperty.call(entry, "retailNote")
          ? readText(entry, "retailNote", `${path}.retailNote`, problems)
          : { th: whereToBuyTh.retailNote, en: whereToBuyEn.retailNote },
        cardTone: readChoice(entry, "cardTone", MARKETPLACE_CARD_TONE_VALUES, "yellow", `${path}.cardTone`, problems),
        items: readMarketplaceItems(entry, path, problems),
      };
    case "row":
      return { ...base, type: "row", columns: readRowColumns(entry, path, problems, context) };
  }
}

/**
 * อ่านรายการบล็อก (ใช้ทั้งระดับหน้าและระดับคอลัมน์)
 * - `limit` = เพดานของภาชนะนั้น (หน้า 60 · คอลัมน์ 12)
 * - **id ซ้ำกันทั้งหน้า** ⇒ สร้างรหัสใหม่ให้พร้อมรายงาน (หน้าจอจะได้ไม่สับสนว่ากำลังเลือกก้อนไหน)
 */
function readBlockList(
  raw: unknown,
  path: string,
  problems: string[],
  context: ParseContext,
  limit: number,
): Block[] {
  if (!Array.isArray(raw)) {
    problems.push(`${path}: ต้องเป็นรายการ (array)`);
    return [];
  }

  if (raw.length > limit) {
    problems.push(`${path}: จำนวนเกินที่อนุญาต (${raw.length} > ${limit}) — ตัดส่วนเกินทิ้ง`);
  }

  const blocks: Block[] = [];
  raw.slice(0, limit).forEach((entry, index) => {
    const block = readBlock(entry, `${path}[${index}]`, problems, context);
    if (block === null) return;

    let id = block.id;
    if (id === "" || context.seenIds.has(id)) {
      if (id !== "") problems.push(`${path}[${index}].id: ซ้ำกับบล็อกก่อนหน้า — สร้างรหัสใหม่ให้`);
      id = freshBlockId(context.seenIds);
    }
    context.seenIds.add(id);
    blocks.push({ ...block, id });
  });

  return blocks;
}

/**
 * อ่านเลย์เอาต์ของหน้า (X1.8)
 * - ไม่ระบุ หรือ `full` ⇒ **ไม่ใส่ฟิลด์** (ค่าเริ่มต้น ⇒ รูปทรงข้อมูลเดิม เอกสารเดิมไม่เปลี่ยนรูป)
 * - ค่าที่ไม่รู้จัก ⇒ รายงานปัญหา + ถือว่า `full` (ไม่เดา ไม่ทำให้ทั้งหน้าพัง)
 */
function readLayout(
  source: Record<string, unknown>,
  problems: string[],
  field = "layout",
  keepDefault = false,
): PageLayout | undefined {
  const value = source[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !isPageLayout(value)) {
    problems.push(`${field}: ต้องเป็นหนึ่งใน ${PAGE_LAYOUTS.join(" | ")}`);
    return undefined;
  }
  /*
    `full` = ค่าเริ่มต้น ⇒ ไม่เก็บฟิลด์ **สำหรับ `layout` (ไทย)**
    ⚠️ แต่สำหรับ `layoutEn` ค่า `full` มีความหมาย (ไทยเป็น sidebar แต่อังกฤษเต็มความกว้าง) ⇒ ต้องเก็บ
  */
  if (value === DEFAULT_PAGE_LAYOUT && !keepDefault) return undefined;
  return value;
}

export function parseBlockDocument(page: string, raw: unknown): BlockParseOutcome {
  const problems: string[] = [];

  if (!isRecord(raw)) {
    return { ok: false, problems: ["ข้อมูลที่ส่งมาไม่ใช่ออบเจ็กต์"] };
  }

  /* ย้ายรุ่นก่อนอ่าน (X1.1) — ข้อมูลเก่าเปิดได้เสมอ · ผลซ้ำได้ถ้าเป็นรุ่นปัจจุบันอยู่แล้ว */
  const migrated = migrateDocumentValue(raw);
  const source = isRecord(migrated) ? migrated : raw;

  const rawBlocks = source["blocks"];
  if (!Array.isArray(rawBlocks)) {
    return { ok: false, problems: ["ไม่พบ blocks ในข้อมูลที่ส่งมา"] };
  }

  const context: ParseContext = { depth: 0, seenIds: new Set<string>() };
  const blocks = readBlockList(rawBlocks, "blocks", problems, context, MAX_BLOCKS_PER_PAGE);

  const total = countBlocks(blocks);
  if (total > MAX_BLOCKS_TOTAL) {
    problems.push(`จำนวนบล็อกรวมทุกชั้นเกินที่อนุญาต (${total} > ${MAX_BLOCKS_TOTAL}) — ตัดส่วนเกินทิ้ง`);
  }

  const layout = readLayout(source, problems);
  /*
    เลย์เอาต์ของหน้าอังกฤษ (X1.8 ต่อ · รอบที่ 92)
    ⚠️ canonical: เท่ากับค่าไทย (หรือไม่ระบุ) = **ไม่เก็บฟิลด์** ⇒ เอกสารเดิมไม่เปลี่ยนรูป
  */
  const layoutEnRaw = readLayout(source, problems, "layoutEn", true);
  const layoutEn = layoutEnRaw === (layout ?? DEFAULT_PAGE_LAYOUT) ? undefined : layoutEnRaw;

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return { ok: true, document: withLayouts({ page, blocks }, layout, layoutEn) };
}

/** ประกอบเอกสารโดยใส่เฉพาะฟิลด์เลย์เอาต์ที่มีค่าจริง (ไม่ใส่คีย์ที่ไม่มีค่า) */
function withLayouts(
  base: { readonly page: string; readonly blocks: readonly Block[] },
  layout: PageLayout | undefined,
  layoutEn: PageLayout | undefined,
): BlockDocument {
  if (layout === undefined) return layoutEn === undefined ? base : { ...base, layoutEn };
  return layoutEn === undefined ? { ...base, layout } : { ...base, layout, layoutEn };
}

/** แปลงเอกสารกลับเป็นค่าที่ส่งเป็น JSON ได้ (ใช้กับฟอร์ม/PG jsonb) */
export function documentToJson(document: BlockDocument): unknown {
  return JSON.parse(JSON.stringify(document)) as unknown;
}
