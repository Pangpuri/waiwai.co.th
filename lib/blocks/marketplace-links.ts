import { blocks as blocksEn } from "@/lib/i18n/messages/areas/en/blocks";
import { blocks as blocksTh } from "@/lib/i18n/messages/areas/th/blocks";
import { whereToBuy as whereToBuyEn } from "@/lib/i18n/messages/areas/en/home";
import { whereToBuy as whereToBuyTh } from "@/lib/i18n/messages/areas/th/home";
import { SITE } from "@/lib/site";
import type {
  BlockMedia,
  MarketplaceBrand,
  MarketplaceCardTone,
  MarketplaceLinkItem,
  MarketplaceLinksBlock,
} from "@/lib/blocks/types";
import { BLOCK_THEME_CLASSES } from "@/lib/blocks/theme-colors";
import { themePaletteOptions, type SiteThemeId, type ThemeTextSurface } from "@/lib/chrome/theme";

export type { MarketplaceCardTone } from "@/lib/blocks/types";
import type { Language } from "@/lib/content/home-section";
import type { LocalizedValue } from "@/lib/content/types";

/**
 * ชั้นข้อมูล + ตรรกะของ **บล็อก "ที่ซื้อสินค้า"** — รอบที่ 229 · รอบ 329 · รอบ 333
 *
 * รอบ 229: ย้ายเจ้าของมาเป็นตัวสร้างหน้าเว็บ โดยลิงก์ร้านมาจาก `SITE.marketplaces` (แหล่งความจริงเดียว)
 * รอบ 329 (คำเจ้าของ): *"ส่วนตั้งค่าบล็อคที่ 4 ที่ซื้อสินค้า ... มันควรอยู่ด้วยกัน เพราะเป็นปุ่มลิงค์ของส่วนนี้"*
 * ⇒ เพิ่ม `eyebrow` / `retailNote` / `items` ในบล็อก ⇒ แก้ข้อความ **และปุ่มลิงก์** ได้จากแผงบล็อกเดียว
 * รอบ 333 (คำเจ้าของ): เปลี่ยนปุ่มเป็น **โลโก้ร้าน** · Shopee/Lazada แยก 2 ร้าน (Waiwai · Serda)
 * ⇒ มีข้อความใต้ปุ่มและจุดสีแบรนด์ · LINE Shop ถูกถอด · รวม 7 ปุ่มจาก 5 แพลตฟอร์ม
 *
 * กติกาค่าเริ่มต้น (ไม่ทำให้ข้อมูลเก่า/หน้าเดิมเปลี่ยน):
 * - `items` ว่าง = ใช้รายการจาก `SITE.marketplaces` + ป้ายจากพจนานุกรม (พฤติกรรมเดิมเป๊ะ)
 * - เอกสารเก่าที่ไม่มี `retailNote` ได้ข้อความจากพจนานุกรมตอน parse; ค่าในบล็อกที่ว่าง = ซ่อนข้อความ
 * - รายการที่ไม่มีชื่อหรือไม่มีลิงก์ = **ข้าม** (ไม่เรนเดอร์ปุ่มที่พาไปที่ว่าง)
 * - รายการเก่าที่ไม่มี `logo`/`brand` = ยังแสดงได้ (ถอยไปเป็นปุ่มข้อความ)
 *
 * ## "สัญญากับดีไซน์เดิม" 2 ข้อ (รอบที่ 244 — 🐞 เคสจริงจากเจ้าของ)
 * 1. **anchor ปลายทางของปุ่มบนหัวเว็บ** — `id="where-to-buy"` + `HEADER_CTA.anchor` ชี้มาที่นี่
 * 2. **กรอบเหลืองของแบรนด์** — การ์ด `bg-brand-yellow` + `text-accent-on-yellow`
 * ⇒ ค่าคงที่นี้เป็น **แหล่งความจริงเดียว** ของชื่อ anchor (ใช้ทั้ง nav · บล็อก · เลย์เอาต์โค้ด)
 */
export const WHERE_TO_BUY_ANCHOR = "where-to-buy";

/* ── สีกรอบ "ที่ซื้อสินค้า" (รอบ 376) ───────────────────────────────────────
 * เดิมกรอบเหลืองถูกฝังในตัวเรนเดอร์ ⇒ เจ้าของขอให้เลือกสีได้จากบล็อก
 * ทุกสีเป็น token ของแบรนด์/ธีม (ไม่รับ hex) และคู่สีข้อความถูกจับคู่ให้อ่านออก
 */
export const MARKETPLACE_CARD_TONE_VALUES: readonly MarketplaceCardTone[] = [
  "yellow",
  "cream",
  "white",
  "subtle",
  "ink",
  "brand",
  "palette-1",
  "palette-2",
  "palette-3",
  "palette-4",
  "palette-5",
  "palette-6",
  "theme",
];

export const MARKETPLACE_CARD_TONES: readonly { readonly value: MarketplaceCardTone; readonly label: string }[] = [
  { value: "yellow", label: "เหลืองแบรนด์ (ค่าเดิม)" },
  { value: "cream", label: "ครีม" },
  { value: "white", label: "ขาว" },
  { value: "subtle", label: "เทาอ่อน" },
  { value: "ink", label: "ดำ (ตัวอักษรขาว)" },
  { value: "brand", label: "แดงแบรนด์ (ตัวอักษรขาว)" },
  { value: "theme", label: "ตามธีมเว็บ" },
];

export function marketplaceCardToneChoices(siteTheme: SiteThemeId) {
  return [
    ...themePaletteOptions(siteTheme),
    { value: "ink" as const, label: "ดำ (ตัวอักษรขาว)", swatchClass: "site-color-swatch-ink" },
    { value: "theme" as const, label: "ตามธีมเว็บ", swatchClass: "site-theme-surface" },
  ];
}

export type MarketplaceCardStyle = {
  readonly card: string;
  readonly eyebrow: string;
  readonly body: string;
  readonly note: string;
};

const MARKETPLACE_CARD_STYLES: Readonly<Record<MarketplaceCardTone, MarketplaceCardStyle>> = {
  yellow: {
    card: "site-theme-palette-3",
    eyebrow: "text-accent-on-yellow/80",
    body: "text-accent-on-yellow/90",
    note: "text-accent-on-yellow/80",
  },
  cream: {
    card: "site-theme-palette-4",
    eyebrow: "text-accent",
    body: "text-fg-muted",
    note: "text-fg-muted",
  },
  white: {
    card: "site-theme-palette-6",
    eyebrow: "text-accent",
    body: "text-fg-muted",
    note: "text-fg-muted",
  },
  subtle: {
    card: "site-theme-palette-5",
    eyebrow: "text-accent",
    body: "text-fg-muted",
    note: "text-fg-muted",
  },
  ink: {
    card: "bg-ink text-on-brand",
    eyebrow: "text-brand-yellow",
    body: "text-on-brand/85",
    note: "text-on-brand/80",
  },
  brand: {
    card: "site-theme-palette-1",
    eyebrow: "text-on-brand/80",
    body: "text-on-brand/90",
    note: "text-on-brand/80",
  },
  "palette-1": {
    card: "site-theme-palette-1",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  "palette-2": {
    card: "site-theme-palette-2",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  "palette-3": {
    card: "site-theme-palette-3",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  "palette-4": {
    card: "site-theme-palette-4",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  "palette-5": {
    card: "site-theme-palette-5",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  "palette-6": {
    card: "site-theme-palette-6",
    eyebrow: "text-fg-muted",
    body: "text-fg",
    note: "text-fg-muted",
  },
  theme: {
    card: BLOCK_THEME_CLASSES.card,
    eyebrow: BLOCK_THEME_CLASSES.accentText,
    body: BLOCK_THEME_CLASSES.mutedText,
    note: BLOCK_THEME_CLASSES.mutedText,
  },
};

export function marketplaceCardStyle(tone: MarketplaceCardTone): MarketplaceCardStyle {
  return MARKETPLACE_CARD_STYLES[tone];
}

export function marketplaceCardTextSurface(tone: MarketplaceCardTone): ThemeTextSurface {
  switch (tone) {
    case "yellow":
      return "palette-3";
    case "cream":
      return "palette-4";
    case "white":
      return "palette-6";
    case "subtle":
      return "palette-5";
    case "ink":
      return "ink";
    case "brand":
      return "palette-1";
    case "theme":
      return "theme";
    case "palette-1":
    case "palette-2":
    case "palette-3":
    case "palette-4":
    case "palette-5":
    case "palette-6":
      return tone;
  }
}

/** ภาพหนึ่งใบในปุ่มร้าน — `path` เป็นพาธในโปรเจกต์/`/media/<id>` (มติ D9) */
export type MarketplaceMediaView = {
  readonly path: string;
  readonly alt: string;
};

export type MarketplaceLinkView = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  /** โลโก้แพลตฟอร์ม (null = แสดงเป็นปุ่มข้อความ) */
  readonly logo: MarketplaceMediaView | null;
  /** แบรนด์ของรายการ (null = ไม่มีจุดสีแบรนด์) */
  readonly brand: MarketplaceBrand | null;
};

export type MarketplaceLinksView = {
  /** ข้อความเล็กเหนือหัวข้อ (ว่าง = ไม่แสดง) */
  readonly eyebrow: string;
  readonly items: readonly MarketplaceLinkView[];
  /** หมายเหตุร้านค้าปลีก (ท้ายส่วน) */
  readonly retailNote: string;
  /** ข้อความสำหรับ screen reader ของลิงก์ที่เปิดแท็บใหม่ */
  readonly newTabLabel: string;
  /** คลาสของกรอบ/ข้อความตามสีที่เลือกในบล็อก */
  readonly cardStyle: MarketplaceCardStyle;
  readonly isEmpty: boolean;
};

function pick(value: LocalizedValue, language: Language): string {
  return language === "en" && value.en.trim() !== "" ? value.en : value.th;
}

/** เลือกคำอธิบายภาพตามภาษา — ว่าง = ถอยไปใช้ข้อความของปุ่ม (ไม่ปล่อย alt ว่าง) */
function pickMedia(media: BlockMedia | null, language: Language, fallbackAlt: string): MarketplaceMediaView | null {
  if (media === null) return null;
  const path = media.path.trim();
  if (path === "") return null;

  const preferred = language === "en" && media.altEn.trim() !== "" ? media.altEn : media.altTh;
  return { path, alt: preferred.trim() === "" ? fallbackAlt : preferred.trim() };
}

/**
 * รายการเริ่มต้น (7 ปุ่มจาก 5 แพลตฟอร์ม) ในรูป "รายการที่แก้ได้"
 * - Shopee/Lazada มี 2 ร้าน (Waiwai · Serda) ⇒ ข้อความใต้ปุ่ม + จุดสีแบรนด์ช่วยแยกให้ชัด
 * - ใช้เมื่อเจ้าของกด "ใช้รายการเริ่มต้น" ในแผงบล็อก ⇒ ได้ชื่อ/ลิงก์/โลโก้มาแก้ทีละปุ่ม
 * - เป็นชุดเดียวกับ fallback ของ `marketplaceLinksView` (ไม่ต้องคีย์ซ้ำ)
 */
export function defaultMarketplaceItems(): readonly MarketplaceLinkItem[] {
  const thLabels = whereToBuyTh.marketplaces as Readonly<Record<string, string>>;
  const enLabels = whereToBuyEn.marketplaces as Readonly<Record<string, string>>;
  const thPlatforms = whereToBuyTh.platforms as Readonly<Record<string, string>>;
  const enPlatforms = whereToBuyEn.platforms as Readonly<Record<string, string>>;

  return SITE.marketplaces.map((marketplace) => {
    const labelTh = thLabels[marketplace.id] ?? marketplace.id;
    const labelEn = enLabels[marketplace.id] ?? marketplace.id;
    return {
      id: marketplace.id,
      label: { th: labelTh, en: labelEn },
      href: marketplace.href,
      logo: {
        path: marketplace.logo,
        altTh: thPlatforms[marketplace.platform] ?? marketplace.platform,
        altEn: enPlatforms[marketplace.platform] ?? marketplace.platform,
        hasWatermark: false,
      },
      brand: marketplace.brand,
    };
  });
}

export function marketplaceLinksView(block: MarketplaceLinksBlock, language: Language): MarketplaceLinksView {
  /* รายการที่แก้ในบล็อก — ใช้เมื่อมีอย่างน้อย 1 รายการที่ "มีชื่อ + มีลิงก์" จริง */
  const customItems: readonly MarketplaceLinkView[] = block.items
    .map((item) => {
      const label = pick(item.label, language).trim();
      return {
        id: item.id,
        label,
        href: item.href.trim(),
        logo: pickMedia(item.logo, language, label),
        brand: item.brand,
      };
    })
    .filter((item) => item.label !== "" && item.href !== "");

  const items: readonly MarketplaceLinkView[] =
    customItems.length > 0
      ? customItems
      : defaultMarketplaceItems().map((item) => {
          const label = pick(item.label, language);
          return {
            id: item.id,
            label,
            href: item.href,
            logo: pickMedia(item.logo, language, label),
            brand: item.brand,
          };
        });

  const retailNote = (language === "en" ? block.retailNote.en : block.retailNote.th).trim();

  return {
    eyebrow: pick(block.eyebrow, language).trim(),
    items,
    retailNote,
    newTabLabel: language === "en" ? blocksEn.marketplaceOpenInNewTab : blocksTh.marketplaceOpenInNewTab,
    cardStyle: marketplaceCardStyle(block.cardTone),
    isEmpty: items.length === 0,
  };
}
