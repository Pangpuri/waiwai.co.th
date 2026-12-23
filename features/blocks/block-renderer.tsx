import type { CSSProperties } from "react";

import Image from "next/image";

import {
  productShowcaseCardBackgroundClass,
  productShowcaseImageBackgroundClass,
  productShowcaseView,
} from "@/lib/blocks/product-showcase";
import type { ProductShowcaseData } from "@/lib/blocks/product-showcase-data";
import { recipeShowcaseView } from "@/lib/blocks/recipe-showcase";
import type { RecipeShowcaseData } from "@/lib/blocks/recipe-showcase-data";
import { WHERE_TO_BUY_ANCHOR, marketplaceLinksView } from "@/lib/blocks/marketplace-links";
import { newsShowcaseView } from "@/lib/blocks/news-showcase";
import type { NewsShowcaseData } from "@/lib/blocks/news-showcase-data";
import { firstMediaBlockId, type BlockMediaSizes, type MediaDimensions } from "@/lib/blocks/media-size";
import { blockCardBackgroundClass } from "@/lib/blocks/card-style";
import { isSafeMapEmbedSrc } from "@/lib/blocks/map-embed";
import { isTrackableMarketplaceId } from "@/lib/analytics/model";

import { TrackedLink } from "@/features/analytics/ui/tracked-link";
import { blockRenderStringsFor, type BlockRenderStrings } from "@/features/blocks/render-strings";
import { GalleryLightbox } from "@/features/blocks/ui/gallery-lightbox";
import { MapEmbed } from "@/features/blocks/ui/map-embed";
import { CareerFormFields, ContactFormFields } from "@/features/forms/ui/form-fields";
import { SubmitForm } from "@/features/forms/ui/submit-form";
import { NewsletterForm } from "@/features/home/ui/newsletter-form";
import { hiddenSizesOf, layoutOf, type Block, type BlockCard, type BlockDocument, type BlockMedia } from "@/lib/blocks/types";
import { BLOCK_THEME_CLASSES } from "@/lib/blocks/theme-colors";
import { themeTextColorClass, themeTextSizeClass } from "@/lib/chrome/theme";
import { HERO_SLIDESHOW_CLASS, heroSlideVars, heroSlideshowClass } from "@/lib/blocks/hero-slides";
import { localizedBlockHref } from "@/lib/blocks/href";
import { pageOutline } from "@/lib/blocks/outline";
import {
  alignClass,
  columnClass,
  containerClass,
  headingClass,
  heroHeightClass,
  landingTailClass,
  pageLayoutClass,
  rowGridClass,
  headingSizeClass,
  shellClass,
  sidebarAsideClass,
  sidebarMainClass,
  tocLinkClass,
} from "@/lib/blocks/style";

/**
 * ตัวเรนเดอร์บล็อก → HTML จริง (ใช้ **ทั้งหน้าจอพรีวิวในหลังบ้านและหน้าเว็บสาธารณะ**)
 *
 * ⚠️ ไฟล์นี้คือ "สัญญา 1:1" ที่ผู้ใช้ขอ: พรีวิวกับหน้าเว็บจริงเป็นโค้ดชุดเดียวกัน ⇒ สิ่งที่เห็นในหลังบ้านคือสิ่งที่จะได้จริง
 * - ใช้ได้ทั้ง Server Component และ Client Component → **ห้ามใส่ "use server"/"use client"** และห้าม import ของฝั่งเซิร์ฟเวอร์
 * - สี/ระยะ มาจาก `lib/blocks/style.ts` (พรีเซ็ตแบรนด์) เท่านั้น — ไม่มีคลาสสีดิบในไฟล์นี้
 * - a11y: หัวเรื่องใช้ h2/h3 (h1 เป็นของหน้า) · ภาพต้องมี alt (validator บังคับก่อนบันทึก) · ลิงก์ที่ไม่มีปลายทางจะไม่ถูกเรนเดอร์
 *
 * `editable` = true (ใช้ในพรีวิวหลังบ้าน) จะติดป้ายกำกับ `data-block-id` · `data-field` · `data-card-index` · `data-media`
 * ให้หน้าจอรู้ว่า "ผู้ใช้คลิกที่ส่วนไหน" แล้วเปิดช่องแก้ของส่วนนั้นได้ทันที
 */

type Language = "th" | "en";

type EditAttrs = {
  readonly "data-field"?: string;
  readonly "data-card-index"?: number;
  readonly "data-media"?: string;
};

function editAttrs(editable: boolean, field: string, extra: { readonly cardIndex?: number; readonly media?: boolean } = {}): EditAttrs {
  if (!editable) return {};
  return {
    "data-field": field,
    ...(extra.cardIndex === undefined ? {} : { "data-card-index": extra.cardIndex }),
    ...(extra.media === true ? { "data-media": field } : {}),
  };
}

function text(value: { th: string; en: string }, language: Language): string {
  const primary = value[language];
  if (primary.trim() !== "") return primary;
  /* ยังไม่มีคำแปล → แสดงภาษาต้นทางแทนช่องว่าง (ผู้ใช้จะเห็นว่ายังต้องเติม) */
  return value.th.trim() !== "" ? value.th : value.en;
}

function hasText(value: { th: string; en: string }): boolean {
  return value.th.trim() !== "" || value.en.trim() !== "";
}

function image(
  media: BlockMedia | null,
  language: Language,
  className: string,
  sizes = "(min-width: 1024px) 640px, 100vw",
  mediaSizes?: BlockMediaSizes,
  eager = false,
) {
  if (media === null || media.path === "") return null;
  const alt = language === "en" ? (media.altEn.trim() === "" ? media.altTh : media.altEn) : media.altTh;
  const dimensions: MediaDimensions | undefined = mediaSizes?.[media.path];

  /*
    มีขนาดจริง (โหลดไว้ที่เซิร์ฟเวอร์) ⇒ next/image
    - `width`/`height` ทำให้เบราว์เซอร์กันพื้นที่/สัดส่วนไว้ก่อนภาพมา (กัน CLS)
    - `sizes` ทำให้เบราว์เซอร์เลือกไฟล์เล็กลงบนมือถือผ่าน srcset (ช่วย LCP)
    - ภาพแรกของหน้า/แถบ hero ใช้ eager + fetchPriority high (ไม่หน่วงด้วย lazy)
    ⚠️ ไม่มีขนาด (พรีวิวหลังบ้าน/ไฟล์หาย) ⇒ ถอยไปใช้ <img> ธรรมดาเหมือนเดิม
  */
  if (dimensions !== undefined && dimensions.width > 0 && dimensions.height > 0) {
    return (
      <Image
        src={media.path}
        alt={alt}
        width={dimensions.width}
        height={dimensions.height}
        sizes={sizes}
        className={className}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={media.path}
      alt={alt}
      className={className}
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

/** ปุ่ม — ถ้าไม่มีปลายทางที่ปลอดภัย จะไม่เรนเดอร์ลิงก์ (กันปุ่มที่กดแล้วเงียบ) */
function actionLink(
  label: { th: string; en: string },
  href: string,
  language: Language,
  tone: "brand" | "outline" = "brand",
  editable = false,
  field = "ctaLabel",
) {
  if (!hasText(label) || href.trim() === "") return null;

  const className =
    tone === "brand"
      ? "bg-brand-red text-on-brand focus-visible:ring-ring inline-block rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      : "border-line text-fg hover:bg-surface-raised focus-visible:ring-ring inline-block rounded-xl border px-5 py-2.5 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none";

  return (
    <a href={localizedBlockHref(href, language)} className={className} {...editAttrs(editable, field)}>
      {text(label, language)}
    </a>
  );
}

function CardView({
  card,
  index,
  language,
  editable,
  mediaSizes,
  eager = false,
}: {
  readonly card: BlockCard;
  readonly index: number;
  readonly language: Language;
  readonly editable: boolean;
  readonly mediaSizes?: BlockMediaSizes;
  readonly eager?: boolean;
}) {
  const body = (
    <>
      {card.image === null ? null : (
        <span {...editAttrs(editable, "image", { cardIndex: index, media: true })}>
          {image(
            card.image,
            language,
            "block-theme-raised aspect-[4/3] w-full rounded-xl object-cover",
            "(min-width: 1024px) 640px, 100vw",
            mediaSizes,
            eager,
          )}
        </span>
      )}
      {hasText(card.title) ? (
        <h3 className="text-fg mt-3 text-base font-semibold" {...editAttrs(editable, "title", { cardIndex: index })}>
          {text(card.title, language)}
        </h3>
      ) : null}
      {hasText(card.body) ? (
        <p className="text-fg-muted mt-1 text-sm whitespace-pre-line" {...editAttrs(editable, "body", { cardIndex: index })}>
          {text(card.body, language)}
        </p>
      ) : null}
    </>
  );

  /*
    สีพื้นการ์ด: `auto` = พื้นการ์ดเดิม · `palette-N` = ใช้ช่องสีของธีมเว็บ (`.site-theme-palette-N`)
    ⚠️ ห้ามใส่ `block-theme-card` คู่กับ palette — กฎ CSS ของ `block-theme-card` จะทับสีที่เลือก
       และใน `.dark` มี override ของ `.site-theme-palette-N` ให้เป็นเฉดเข้มอยู่แล้ว (ตัวอักษรอ่านได้)
  */
  const customBackground = card.background !== undefined && card.background !== null && card.background !== "auto";
  const shellClass = `${blockCardBackgroundClass(card.background)} block-theme-border rounded-2xl border p-4`;
  const map = card.map ?? null;
  const mapTitleSource = map === null ? "" : text(map.title, language).trim() === "" ? text(card.title, language) : text(map.title, language);
  const mapEmbed =
    map !== null && isSafeMapEmbedSrc(map.src) ? (
      <MapEmbed src={map.src} title={mapTitleSource} className="mt-4" />
    ) : null;

  /*
    การ์ดที่มีแผนที่ฝังอยู่ (หน้า /contact) — ห้ามเอา iframe ไปไว้ใน <a> (จะกดแผนที่ไม่ได้/HTML ไม่ถูกต้อง)
    ⇒ ทำการ์ดเป็นกล่อง border ชัดเจน แล้วให้เฉพาะเนื้อหาข้อความเป็นลิงก์ (ถ้ามี) · แผนที่วางแยกด้านล่าง
  */
  if (mapEmbed !== null) {
    return (
      <div
        className={`${shellClass} border-line-strong border-2`}
        data-card-index={editable ? index : undefined}
        data-card-map=""
        data-card-background={card.background ?? "auto"}
      >
        {card.href.trim() === "" ? (
          body
        ) : (
          <a
            href={localizedBlockHref(card.href, language)}
            className="focus-visible:ring-ring block focus-visible:ring-2 focus-visible:outline-none"
          >
            {body}
          </a>
        )}
        {mapEmbed}
      </div>
    );
  }

  if (card.href.trim() === "") {
    return (
      <div
        className={shellClass}
        data-card-index={editable ? index : undefined}
        data-card-background={card.background ?? "auto"}
      >
        {body}
      </div>
    );
  }

  return (
    <a
      href={localizedBlockHref(card.href, language)}
      className={`${shellClass} ${
        customBackground ? "" : "hover:bg-surface-raised"
      } focus-visible:ring-ring block focus-visible:ring-2 focus-visible:outline-none`}
      data-card-index={editable ? index : undefined}
      data-card-background={card.background ?? "auto"}
    >
      {body}
    </a>
  );
}

function BlockView({
  block,
  language,
  editable,
  selectedBlockId,
  strings,
  nested = false,
  productData = null,
  recipeData = null,
  newsData = null,
  mediaSizes,
  eager = false,
  eagerBlockId = null,
}: {
  readonly block: Block;
  readonly language: Language;
  readonly editable: boolean;
  readonly selectedBlockId: string | null;
  /** ข้อความของบล็อกที่ต้องใช้พจนานุกรม (แกลเลอรี/ฟอร์ม) — เตรียมไว้ครั้งเดียวที่ BlockDocumentView */
  readonly strings: BlockRenderStrings;
  /** true = บล็อกนี้อยู่ในคอลัมน์ของ "แถว" (X1.1) ⇒ ไม่ใส่ระยะขอบข้างซ้ำ */
  readonly nested?: boolean;
  /** ขนาดภาพจริง (พาธ → width/height) — โหลดที่เซิร์ฟเวอร์ ใช้กัน CLS + ทำ srcset */
  readonly mediaSizes?: BlockMediaSizes;
  /** true = บล็อกนี้มีภาพแรกของหน้าจอ ⇒ ภาพแรกโหลดแบบ eager/fetchPriority high */
  readonly eager?: boolean;
  /** id ของบล็อกแรกที่มีภาพในเอกสาร (ส่งต่อให้บล็อกลูกในแถวรู้ว่าตนคือภาพแรกหรือไม่) */
  readonly eagerBlockId?: string | null;
  /**
   * ข้อมูลจริงของบล็อกไดนามิก (คีย์ = id ของบล็อก) — โหลดที่เซิร์ฟเวอร์ด้วย `loadProductShowcasesFor()`
   * · ว่าง/ไม่มีคีย์ = บล็อกนั้นไม่เรนเดอร์ (รอบที่ 213)
   */
  readonly productData?: ProductShowcaseData | null;
  /** ข้อมูลจริงของบล็อก "เมนูล่าสุด" (รอบที่ 222) */
  readonly recipeData?: RecipeShowcaseData | null;
  /** ข้อมูลจริงของบล็อก "ข่าวล่าสุด" (รอบที่ 223) */
  readonly newsData?: NewsShowcaseData | null;
}) {
  const shell = [
    shellClass(block.style),
    themeTextColorClass(block.style.textColor),
    themeTextSizeClass(block.style.textSize),
  ]
    .filter((value) => value !== "")
    .join(" ");
  const container = containerClass(block.style, nested);
  const align = alignClass(block.style);
  const heading = headingClass(block.style);

  const inner = (() => {
    switch (block.type) {
      case "hero": {
        const media = image(
          block.image,
          language,
          /*
            มือถือ: แสดงภาพเต็มความสูงตามสัดส่วนจริง (ไม่บังคับความสูงขั้นต่ำ)
            เพราะภาพแบนเนอร์กว้าง (เช่น 800×367) จะถูก object-cover ตัดซ้าย/ขวาจนหาย
            — ตั้งแต่จอ sm ขึ้นไปยังใช้ความสูงขั้นต่ำตามขนาดบล็อกเหมือนเดิม
          */
          `bg-bg-subtle w-full rounded-2xl object-cover max-sm:h-auto max-sm:min-h-0 max-sm:object-contain ${heroHeightClass(block.style)}`,
          "100vw",
          mediaSizes,
          eager,
        );
        /*
          สไลด์หลายภาพ (รอบที่ 183 · เฟส (ข)) — มีสไลด์ที่เลือกภาพแล้ว ≥1 ใบ ⇒ หมุนให้เองด้วย **CSS ล้วน ไม่มี JS**
          · ใบที่ 1 แสดงก่อน แล้วไล่ต่อตาม `--hero-delay` (แต่ละใบมีสล็อตของตัวเองในรอบเดียว)
          · จุดโฟกัส + ซูม ส่งผ่าน CSS variable ⇒ `globals.css` ใส่ `object-position`/`scale()` ให้ตัว <img>
            (ครอบ/จัดตำแหน่งได้โดยไม่ต้องตัดไฟล์ภาพ)
          · ไม่มีสไลด์/สไลด์ยังไม่เลือกภาพ ⇒ ถอยไปใช้ `image` เดี่ยว (พฤติกรรมเดิมเป๊ะ)
          ⚠️ ค่าที่เปลี่ยนตามใบอยู่ใน CSS variable (ไม่ใช่ inline style) เพื่อให้ keyframes/reduced-motion คุมได้จากที่เดียว
        */
        const slideMedia = (block.slides ?? []).filter((slide) => slide.image !== null);
        const visual =
          slideMedia.length === 0 ? (
            media === null ? null : <span {...editAttrs(editable, "image", { media: true })}>{media}</span>
          ) : (
            <span
              {...editAttrs(editable, "slides", { media: true })}
              className={`bg-bg-subtle ${HERO_SLIDESHOW_CLASS} ${heroSlideshowClass(slideMedia.length)} relative block w-full overflow-hidden rounded-2xl ${heroHeightClass(block.style)}`}
            >
              {slideMedia.map((slide, index) => (
                <span
                  key={slide.id}
                  className="hero-slide absolute inset-0 block"
                  /* ⚠️ CSS variable ไม่มีในชนิดของ React ⇒ cast เป็น CSSProperties (ไม่ใช่ `any`) */
                  style={heroSlideVars(index, slideMedia.length, slide) as CSSProperties}
                >
                  {image(slide.image, language, "h-full w-full object-cover", "100vw", mediaSizes, eager && index === 0)}
                </span>
              ))}
            </span>
          );
        return (
          <div className={`${container} flex flex-col gap-5`}>
            {visual}
            <div className={`flex flex-col gap-3 ${align}`}>
              {/*
                ⚠️ รอบที่ 258: เดิมเรนเดอร์ `<h2>` **เสมอ** ⇒ แบนเนอร์ที่มีแต่ภาพ (ไม่มีหัวข้อ) ได้ `<h2></h2>` เปล่า ๆ
                ⇒ แก้ให้ตรงกับ `subtitle`/`note` คือ "ไม่มีข้อความ = ไม่มีแท็ก" (เหมือน `richText.heading`)
              */}
              {hasText(block.title) ? (
                <h2 className={heading} {...editAttrs(editable, "title")}>
                  {text(block.title, language)}
                </h2>
              ) : null}
              {hasText(block.subtitle) ? (
                <p className="text-fg text-lg" {...editAttrs(editable, "subtitle")}>
                  {text(block.subtitle, language)}
                </p>
              ) : null}
              {actionLink(block.ctaLabel, block.ctaHref, language, "brand", editable, "ctaLabel")}
              {hasText(block.note) ? (
                <p className="text-fg-muted text-xs" {...editAttrs(editable, "note")}>
                  {text(block.note, language)}
                </p>
              ) : null}
            </div>
          </div>
        );
      }

      case "heading":
        return (
          <div className={container}>
            {block.level === 2 ? (
              <h2 className={heading} {...editAttrs(editable, "text")}>
                {text(block.text, language)}
              </h2>
            ) : (
              <h3 className={`${heading} text-xl sm:text-2xl`} {...editAttrs(editable, "text")}>
                {text(block.text, language)}
              </h3>
            )}
          </div>
        );

      case "richText":
        return (
          <div className={`${container} flex flex-col gap-3 ${align}`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}
            {hasText(block.body) ? (
              <p className="text-fg-muted text-base whitespace-pre-line" {...editAttrs(editable, "body")}>
                {text(block.body, language)}
              </p>
            ) : null}
            {actionLink(block.ctaLabel, block.ctaHref, language, "outline", editable, "ctaLabel")}
          </div>
        );

      /*
        ── ภาพใหญ่ (รอบที่ 259) — **ไม่ครอป** ──────────────────────────────────────────────────
        ⚠️ ห้ามใส่กรอบสัดส่วน (`aspect-*`) หรือ `object-cover` เด็ดขาด — บล็อกนี้มีไว้เพื่อแสดง
        ผัง/แผนภาพที่มีข้อความชิดขอบ ⇒ `h-auto w-full` = คงสัดส่วนจริงของไฟล์ ไม่ตัดอะไรทิ้ง
        (บล็อกภาพอื่นบังคับ 4:3 + cover ⇒ ตัดขอบ ~3% ต่อข้าง ซึ่งตัดชื่อในผังคณะผู้บริหารขาด)
        ไม่มีหัวข้อ/คำบรรยายโดยเจตนา (มติเจ้าของ 2026-10-10: "แค่โชว์ภาพ ภาพเดียว")
      */
      case "image": {
        /*
          ⚠️ `sizes` ต้องตรงกับกล่องจริง (`wide` = max-w-6xl 1152px − px-4 32px = 1120px)
          ค่าเริ่มต้นของตัวช่วยคือ 640px ซึ่งเป็นของบล็อก 2 คอลัมน์ ⇒ ใส่ผิดจะทำให้เครื่องมือ
          ที่ใช้ `srcset` โหลดภาพเล็กเกินไป (ภาพเบลอ) · ตอนนี้ยังเป็น `<img src>` ตรง ๆ (sizes ไม่มีผล)
          แต่ใส่ค่าให้ถูกไว้ เพื่อไม่ให้กลายเป็นกับดักเมื่อเปลี่ยนไปใช้ `next/image`
        */
        const media = image(
          block.image,
          language,
          "border-line bg-bg-subtle h-auto w-full rounded-2xl border",
          "(min-width: 1152px) 1120px, 100vw",
          mediaSizes,
          eager,
        );
        return (
          <div className={container}>
            {/* ยังไม่เลือกภาพ = ไม่มีอะไรเรนเดอร์ (แต่ยังเหลือเปลือกบล็อกให้เลือก/แก้ในหลังบ้านได้) */}
            {media === null ? null : <span {...editAttrs(editable, "image", { media: true })}>{media}</span>}
          </div>
        );
      }

      case "imageText": {
        const media = image(
          block.image,
          language,
          "bg-bg-subtle aspect-[4/3] w-full rounded-2xl object-cover",
          "(min-width: 1024px) 640px, 100vw",
          mediaSizes,
          eager,
        );
        return (
          <div className={`${container} grid items-center gap-6 md:grid-cols-2`}>
            <div className={block.side === "left" ? "md:order-1" : "md:order-2"}>
              {media === null ? null : <span {...editAttrs(editable, "image", { media: true })}>{media}</span>}
            </div>
            <div className={`flex flex-col gap-3 ${block.side === "left" ? "md:order-2" : "md:order-1"} ${align}`}>
              {hasText(block.heading) ? (
                <h2 className={heading} {...editAttrs(editable, "heading")}>
                  {text(block.heading, language)}
                </h2>
              ) : null}
              {hasText(block.body) ? (
                <p className="text-fg-muted text-base whitespace-pre-line" {...editAttrs(editable, "body")}>
                  {text(block.body, language)}
                </p>
              ) : null}
            </div>
          </div>
        );
      }

      case "cards": {
        const gridClass =
          block.columns === 1
            ? "grid gap-4"
            : block.columns === 2
              ? "grid gap-4 sm:grid-cols-2"
              : block.columns === 3
                ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4";

        return (
          <div className={`${container} flex flex-col gap-5`}>
            <div className={`flex flex-col gap-2 ${align}`}>
              {hasText(block.heading) ? (
                <h2 className={heading} {...editAttrs(editable, "heading")}>
                  {text(block.heading, language)}
                </h2>
              ) : null}
              {hasText(block.body) ? (
                <p className="text-fg-muted text-base" {...editAttrs(editable, "body")}>
                  {text(block.body, language)}
                </p>
              ) : null}
            </div>
            <div className={gridClass}>
              {block.items.map((card, index) => (
                <CardView
                  key={`${card.href}-${index}`}
                  card={card}
                  index={index}
                  language={language}
                  editable={editable}
                  mediaSizes={mediaSizes}
                  eager={eager && index === 0}
                />
              ))}
            </div>
          </div>
        );
      }

      case "cta": {
        const tone =
          block.tone === "brand" ? "bg-surface-raised" : block.tone === "neutral" ? "bg-surface" : BLOCK_THEME_CLASSES.raised;
        return (
          <div className={container}>
            <div className={`border-line ${tone} flex flex-col items-center gap-4 rounded-2xl border p-6 text-center`}>
              {hasText(block.heading) ? (
                <h2 className={heading} {...editAttrs(editable, "heading")}>
                  {text(block.heading, language)}
                </h2>
              ) : null}
              {hasText(block.body) ? (
                <p className="text-fg-muted text-base" {...editAttrs(editable, "body")}>
                  {text(block.body, language)}
                </p>
              ) : null}
              {actionLink(block.label, block.href, language, "brand", editable, "label")}
            </div>
          </div>
        );
      }

      case "quote":
        return (
          <div className={`${container} flex flex-col gap-2 ${align}`}>
            <blockquote className="text-fg text-xl font-medium" {...editAttrs(editable, "text")}>
              “{text(block.text, language)}”
            </blockquote>
            {hasText(block.attribution) ? (
              <p className="text-fg-muted text-sm" {...editAttrs(editable, "attribution")}>
                — {text(block.attribution, language)}
              </p>
            ) : null}
          </div>
        );

      case "divider":
        return (
          <div className={container}>
            <hr className="border-line" />
          </div>
        );

      /* ── ตาราง (รอบที่ 86) — เลื่อนแนวนอนได้บนจอมือถือ ไม่บีบข้อความจนอ่านไม่ออก ── */
      case "table":
        return (
          <div className={`${container} flex flex-col gap-3`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}

            <div className="block-theme-card block-theme-border overflow-x-auto rounded-2xl border">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="block-theme-raised">
                  <tr>
                    {block.columns.map((column, index) => (
                      <th
                        key={`col-${index}`}
                        scope="col"
                        className="text-fg border-line border-b px-4 py-3 font-semibold whitespace-nowrap"
                      >
                        {text(column, language)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row) => (
                    <tr key={row.id} className="border-line border-b last:border-0">
                      {row.cells.map((cell, cellIndex) =>
                        block.firstColumnHeader && cellIndex === 0 ? (
                          <th key={`cell-${cellIndex}`} scope="row" className="text-fg px-4 py-3 text-left align-top font-semibold">
                            {text(cell, language)}
                          </th>
                        ) : (
                          <td key={`cell-${cellIndex}`} className="text-fg-muted px-4 py-3 align-top">
                            {text(cell, language)}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {hasText(block.caption) ? (
              <p className="text-fg-muted text-xs" {...editAttrs(editable, "caption")}>
                {text(block.caption, language)}
              </p>
            ) : null}
          </div>
        );

      /* ── แผนที่ (รอบที่ 86) — ภาพแผนที่ + คำบรรยาย + ลิงก์เปิดแผนที่ (ไม่ฝัง iframe/พิกัด) ── */
      case "map": {
        const media = image(
          block.image,
          language,
          "border-line bg-bg-subtle w-full rounded-2xl border object-cover",
          "(min-width: 1024px) 640px, 100vw",
          mediaSizes,
          eager,
        );
        return (
          <div className={`${container} flex flex-col gap-3`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}

            {media === null ? null : (
              <figure className="flex flex-col gap-2">
                <span {...editAttrs(editable, "image", { media: true })}>{media}</span>
                {hasText(block.caption) ? (
                  <figcaption className="text-fg-muted text-xs" {...editAttrs(editable, "caption")}>
                    {text(block.caption, language)}
                  </figcaption>
                ) : null}
              </figure>
            )}

            {block.linkHref.trim() !== "" && hasText(block.linkLabel) ? (
              <a
                href={block.linkHref}
                target="_blank"
                rel="noreferrer"
                className="text-link focus-visible:ring-ring w-fit text-sm font-semibold underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
                {...editAttrs(editable, "linkLabel")}
              >
                {text(block.linkLabel, language)}
              </a>
            ) : null}
          </div>
        );
      }

      /* ── ฟอร์ม (รอบที่ 86) — ฝังฟอร์มจริงของเว็บ (ระบบเดิม: DB · กับดักบอต · PDPA) ── */
      case "form":
        return (
          <div className={`${container} flex flex-col gap-3`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}
            {hasText(block.body) ? (
              <p className="text-fg-muted text-sm" {...editAttrs(editable, "body")}>
                {text(block.body, language)}
              </p>
            ) : null}

            {block.kind === "newsletter" ? (
              <div className="mt-2 max-w-3xl">
                <NewsletterForm labels={strings.form.newsletter} />
              </div>
            ) : block.kind === "contact" ? (
              <SubmitForm
                formKind="contact"
                lang={language}
                className="mt-2 max-w-3xl"
                strings={strings.form.contact.submit}
                notice={
                  <p className="block-theme-card block-theme-border text-fg-muted rounded-2xl border px-4 py-3 text-xs leading-relaxed">
                    {strings.form.contact.notice}
                  </p>
                }
              >
                <ContactFormFields strings={strings.form.contact.fields} />
              </SubmitForm>
            ) : (
              <SubmitForm formKind="careers" lang={language} className="mt-2 max-w-3xl" strings={strings.form.careers.submit}>
                <CareerFormFields strings={strings.form.careers.fields} />
              </SubmitForm>
            )}
          </div>
        );

      /* ── แกลเลอรี + lightbox (รอบที่ 86) — เขียนเอง ไม่เพิ่ม dependency ── */
      case "gallery": {
        const visible = block.items.flatMap((item) => {
          if (item.image === null || item.image.path === "") return [];
          const alt = language === "en" ? (item.image.altEn.trim() === "" ? item.image.altTh : item.image.altEn) : item.image.altTh;
          return [
            {
              id: item.id,
              path: item.image.path,
              alt,
              caption: hasText(item.caption) ? text(item.caption, language) : "",
            },
          ];
        });

        return (
          <div className={`${container} flex flex-col gap-4`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}
            {visible.length === 0 ? null : (
              <GalleryLightbox items={visible} columns={block.columns} shape={block.imageShape} strings={strings.gallery} eagerFirst={eager} />
            )}
          </div>
        );
      }

      /* ── รายชื่อคณะผู้บริหาร (รอบที่ 88) — ชื่อ/ตำแหน่งเป็นข้อความ (ค้นหา/คัดลอก/อ่านออกเสียงได้) ── */
      case "rosterText": {
        const cols =
          block.columns === 2
            ? "sm:grid-cols-2"
            : block.columns === 4
              ? "sm:grid-cols-2 lg:grid-cols-4"
              : "sm:grid-cols-2 lg:grid-cols-3";

        return (
          <div className={`${container} flex flex-col gap-4`}>
            {hasText(block.heading) ? (
              <h2 className={heading} {...editAttrs(editable, "heading")}>
                {text(block.heading, language)}
              </h2>
            ) : null}
            {hasText(block.body) ? (
              <p className="text-fg-muted text-sm" {...editAttrs(editable, "body")}>
                {text(block.body, language)}
              </p>
            ) : null}

            {block.members.length === 0 ? null : (
              <ul className={`grid gap-4 ${cols}`}>
                {block.members.map((member, index) => (
                  <li key={member.id} className="block-theme-card block-theme-border flex flex-col gap-3 rounded-2xl border p-4">
                    {member.image === null
                      ? null
                      : image(
                          member.image,
                          language,
                          "block-theme-raised aspect-[3/4] w-full rounded-xl object-cover",
                          "(min-width: 1024px) 640px, 100vw",
                          mediaSizes,
                          eager && index === 0,
                        )}
                    <div>
                      <p className="text-fg text-base font-semibold">{text(member.name, language)}</p>
                      {hasText(member.role) ? (
                        <p className="text-fg-muted mt-1 text-sm">{text(member.role, language)}</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }

      /* ── เมนูอาหาร (รอบที่ 101) — การ์ดเมนู + ส่วนผสม/วิธีทำแบบพับได้ (ไม่ต้องใช้ JS) ── */
      case "productShowcase": {
        /*
          บล็อกไดนามิก (รอบที่ 213) — ข้อมูลจริงโหลดจากเซิร์ฟเวอร์แล้วส่งลงมาเป็น props
          ⚠️ ตัวเรนเดอร์นี้ถูกใช้ใน "พรีวิวที่แก้ได้" (client) ⇒ **ห้ามยิงฐานข้อมูลเอง**
          · ไม่มีข้อมูล/ว่าง = ไม่เรนเดอร์ (ห้ามขึ้นกล่องเปล่าบนหน้าเว็บ)
        */
        if (productData === null) return null;
        const showcase = productShowcaseView(productData.categories, productData.highlights, block, language);
        if (showcase.isEmpty) return null;
        const cardBackgroundClass = productShowcaseCardBackgroundClass(block.cardBackground);
        const imageBackgroundClass = productShowcaseImageBackgroundClass(block.imageBackground);
        const showcaseGrid =
          block.columns === 1
            ? "grid gap-5"
            : block.columns === 2
              ? "grid gap-5 sm:grid-cols-2"
              : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";
        return (
          <div className={`${container} flex flex-col gap-6`}>
            <div className={`flex flex-col gap-2 ${align}`}>
              {block.heading[language].trim() === "" ? null : (
                <h2 className="text-fg text-2xl font-semibold">{block.heading[language]}</h2>
              )}
              {block.body[language].trim() === "" ? null : (
                <p className="text-fg-muted text-sm">{block.body[language]}</p>
              )}
            </div>
            <h3 className="text-fg text-xl font-semibold">{strings.showcase.categoriesTitle}</h3>
            <ul className={showcaseGrid}>
              {showcase.categories.map((category) => (
                /*
                  การ์ดหมวด — **ต้องมีภาพของหมวด** (รอบที่ 244 · 🐞 เคสจริงจากเจ้าของ: "โลโก้หมวดสินค้าหายหมด
                  เหลือแต่บล็อกข้อความ") · วิวส่ง `category.image` มาให้อยู่แล้ว แต่ตัวเรนเดอร์เคยไม่วาด
                  ⇒ ทำตามดีไซน์เดิม (`features/home/ui/products-showcase.tsx`): แผงภาพพื้นจาง + ลิงก์ทั้งการ์ด
                  · ไม่มีภาพ = ไม่มีแผงภาพ (การ์ดยังใช้ได้ ไม่มีกล่องเปล่า)

                  ⚠️ รอบที่ 247: ลิงก์ต้องผ่าน `localizedBlockHref()` เหมือนทุกบล็อก (บทเรียนรอบ 101)
                  ไม่งั้นหน้า `/en` กดการ์ดแล้วได้ 307 → หน้า **ไทย** (ผู้ชม EN หลุดภาษา)
                */
                <li
                  key={category.id}
                  className={`${cardBackgroundClass} product-showcase-card block-theme-border flex overflow-hidden rounded-xl border`}
                >
                  <a href={localizedBlockHref(category.href, language)} className="group flex h-full w-full flex-col">
                    {category.image === null ? null : (
                      <span className={`${imageBackgroundClass} flex aspect-[4/3] w-full items-center justify-center p-3 sm:aspect-auto sm:h-40 sm:p-4`}>
                        <Image
                          src={category.image}
                          alt={category.title}
                          width={320}
                          height={160}
                          sizes="(max-width: 640px) 92vw, 320px"
                          className="h-full w-auto max-w-full object-contain transition-transform group-hover:scale-105"
                        />
                      </span>
                    )}
                    <span className="flex flex-1 flex-col gap-2 p-4">
                      <span className="text-fg text-sm font-semibold">{category.title}</span>
                      {category.description.trim() === "" ? null : (
                        <span className="text-fg-muted text-xs">{category.description}</span>
                      )}
                      {block.showCount ? <span className="text-fg-muted text-[11px]">({category.productCount})</span> : null}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            {!block.showFeatured || showcase.featured.length === 0 ? null : (
              <>
                {/* สินค้าแนะนำ (รอบที่ 219) — เด่น 1 ตัวต่อหมวดตามจำนวนที่ตั้งไว้ · ลิงก์ไปหมวดของสินค้านั้น */}
                <h3 className="text-fg text-xl font-semibold">{strings.showcase.featuredTitle}</h3>
                <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
                  {showcase.featured.map((product) => (
                    <li
                      key={product.id}
                      className={`${cardBackgroundClass} product-showcase-card block-theme-border overflow-hidden rounded-xl border p-3`}
                    >
                      {/* ⚠️ รอบที่ 247: ลิงก์สินค้าเด่นต้องผ่าน localizedBlockHref() ด้วย (หน้า /en ต้องไม่เด้งไปไทย) */}
                      <a href={localizedBlockHref(product.href, language)} className="group block h-full">
                        {product.image === null ? null : (
                          <span className={`${imageBackgroundClass} flex h-36 items-center justify-center rounded-xl p-3`}>
                            <Image src={product.image} alt={product.title} width={160} height={160} sizes="160px" className="h-auto max-h-32 w-auto object-contain" />
                          </span>
                        )}
                        <span className="text-fg-muted mt-3 block text-xs font-semibold tracking-wide uppercase">
                          {showcase.categories.find((category) => category.id === product.categoryId)?.title ?? ""}
                        </span>
                        <span className="text-fg mt-1 block text-sm font-semibold">{product.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {block.ctaLabel[language].trim() === "" || block.ctaHref.trim() === "" ? null : (
              /* ปุ่มท้ายส่วน (รอบที่ 220) — เก็บ "พาธกลาง" แล้วเติม /<ภาษา> ด้วยตัวช่วยเดียวกับบล็อกอื่น */
              <a
                href={localizedBlockHref(block.ctaHref, language)}
                className="border-line-strong text-fg hover:bg-bg-subtle inline-flex w-fit items-center gap-2 rounded-full border-2 px-5 py-3 text-sm font-bold"
              >
                {block.ctaLabel[language]}
              </a>
            )}
          </div>
        );
      }
      case "marketplaceLinks": {
        /*
          บล็อก "ที่ซื้อสินค้า" (รอบที่ 229) — ลิงก์ร้านจริงจากค่าคงที่ของโปรเจกต์ · ไม่มีข้อมูล = ไม่เรนเดอร์

          รอบที่ 244 (🐞 เคสจริงจากเจ้าของ): ตอนหน้าแรกหันมาใช้บล็อก (รอบ 241) ของ 2 อย่างของดีไซน์เดิมหลุดไป
          · `id={WHERE_TO_BUY_ANCHOR}` = ปลายทางของปุ่ม "สั่งซื้อสินค้าออนไลน์" บนหัวเว็บ (`HEADER_CTA`)
            ⇒ ถ้าไม่มี ปุ่มบนหัวเว็บ "กดแล้วไม่ไปไหนเลย" (เจ้าของเจอจริง)
          · **การ์ดกรอบสี** — ค่าเริ่มต้น = เหลืองแบรนด์ (`bg-brand-yellow` + `text-accent-on-yellow`)
            ตามดีไซน์เดิม · รอบ 376 เจ้าของขอให้เลือกสีกรอบได้จากแผงบล็อก (`cardTone`)
            ⇒ สี/คู่สีข้อความมาจาก `marketplaceCardStyle()` ที่เดียว (token เท่านั้น)
        */
        const market = marketplaceLinksView(block, language);
        if (market.isEmpty) return null;
        const textColorOverride =
          block.style.textColor === undefined || block.style.textColor === "auto"
            ? ""
            : themeTextColorClass(block.style.textColor);
        return (
          <div className={container}>
            <div
              id={WHERE_TO_BUY_ANCHOR}
              className={`${market.cardStyle.card} scroll-mt-40 rounded-3xl px-6 py-12 sm:px-10 lg:px-14 lg:py-16`}
            >
              <div className={`flex flex-col gap-2 ${align}`}>
                {market.eyebrow === "" ? null : (
                  <p className={`${textColorOverride || market.cardStyle.eyebrow} text-xs font-bold tracking-[0.18em] uppercase`}>{market.eyebrow}</p>
                )}
                {block.heading[language].trim() === "" ? null : (
                  <h2 className={`font-bold ${headingSizeClass(block.style)} ${textColorOverride}`}>{block.heading[language]}</h2>
                )}
                {block.body[language].trim() === "" ? null : (
                  <p className={`${textColorOverride || market.cardStyle.body} text-sm sm:text-base`}>{block.body[language]}</p>
                )}
              </div>
              <ul className="mt-9 flex flex-wrap justify-center gap-4">
                {market.items.map((item) => (
                  <li key={item.id} className="w-[calc(50%-0.5rem)] sm:w-[calc(33.333%-0.667rem)] lg:w-[calc(25%-0.75rem)]">
                    <TrackedLink
                      href={item.href}
                      event={
                        isTrackableMarketplaceId(item.id)
                          ? { type: "store_click", targetId: item.id, source: "home" }
                          : null
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      ariaLabel={
                        item.logo === null
                          ? `${item.label} (${market.newTabLabel})`
                          : `${item.logo.alt} · ${item.label} (${market.newTabLabel})`
                      }
                      className="group block-theme-card block-theme-border text-fg hover:border-line-strong focus-visible:ring-ring relative flex h-full min-h-36 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border px-4 py-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {item.logo === null ? null : (
                        <span className="bg-on-brand flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-sm sm:size-16">
                          <Image
                            src={item.logo.path}
                            alt={item.logo.alt}
                            width={160}
                            height={160}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            unoptimized
                          />
                        </span>
                      )}
                      <span className="text-sm font-bold leading-tight">
                        {item.brand === null ? null : (
                          <span
                            aria-hidden="true"
                            className={`mr-1.5 inline-block size-2.5 rounded-full align-middle ${
                              item.brand === "waiwai" ? "bg-brand-red" : "bg-fg"
                            }`}
                          />
                        )}
                        {item.label}
                      </span>
                      <span className="sr-only"> {market.newTabLabel}</span>
                    </TrackedLink>
                  </li>
                ))}
              </ul>
              {market.retailNote === "" ? null : (
                <p className={`${textColorOverride || market.cardStyle.note} mt-7 text-sm`}>{market.retailNote}</p>
              )}
            </div>
          </div>
        );
      }
      case "newsShowcase": {
        /* บล็อกไดนามิก "ข่าวล่าสุด" (รอบที่ 223) · ไม่มีข้อมูล = ไม่เรนเดอร์ · ลิงก์ไปหน้าข่าวรายชิ้น */
        if (newsData === null) return null;
        const newsView = newsShowcaseView(newsData.news, block, language);
        if (newsView.isEmpty) return null;
        const newsGrid =
          block.columns === 1
            ? "grid gap-5"
            : block.columns === 2
              ? "grid gap-5 sm:grid-cols-2"
              : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";
        return (
          <div className={`${container} flex flex-col gap-6`}>
            <div className={`flex flex-col gap-2 ${align}`}>
              {block.heading[language].trim() === "" ? null : (
                <h2 className="text-fg text-2xl font-semibold">{block.heading[language]}</h2>
              )}
              {block.body[language].trim() === "" ? null : <p className="text-fg-muted text-sm">{block.body[language]}</p>}
            </div>
            <ul className={newsGrid}>
              {newsView.items.map((item) => (
                <li key={item.id} className="block-theme-card block-theme-border rounded-xl border p-3">
                  <a href={localizedBlockHref(item.href, language)} className="flex flex-col gap-2">
                    {item.image === null ? null : (
                      <Image src={item.image} alt={item.title} width={640} height={360} sizes="(max-width: 640px) 100vw, 400px" className="h-auto w-full rounded-lg object-cover" />
                    )}
                    {item.dateLabel === "" ? null : <span className="text-fg-muted text-xs">{item.dateLabel}</span>}
                    <span className="text-fg text-sm font-bold">{item.title}</span>
                    {item.excerpt === "" ? null : <span className="text-fg-muted text-xs">{item.excerpt}</span>}
                  </a>
                </li>
              ))}
            </ul>
            {block.ctaLabel[language].trim() === "" || block.ctaHref.trim() === "" ? null : (
              <a href={localizedBlockHref(block.ctaHref, language)} className="border-line-strong text-fg hover:bg-bg-subtle inline-flex w-fit items-center gap-2 rounded-full border-2 px-5 py-3 text-sm font-bold">
                {block.ctaLabel[language]}
              </a>
            )}
          </div>
        );
      }
      case "recipeShowcase": {
        /* บล็อกไดนามิก "เมนูล่าสุด" (รอบที่ 222) · ไม่มีข้อมูล = ไม่เรนเดอร์ · ไม่เล่นวิดีโอในบล็อก (มติ D20) */
        if (recipeData === null) return null;
        const recipeView = recipeShowcaseView(recipeData.recipes, block, language);
        if (recipeView.isEmpty) return null;
        const recipeHref = localizedBlockHref(block.ctaHref.trim() === "" ? "/recipes" : block.ctaHref, language);
        const recipeGrid =
          block.columns === 1
            ? "grid gap-5"
            : block.columns === 2
              ? "grid gap-5 sm:grid-cols-2"
              : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";
        return (
          <div className={`${container} flex flex-col gap-6`}>
            <div className={`flex flex-col gap-2 ${align}`}>
              {block.heading[language].trim() === "" ? null : (
                <h2 className="text-fg text-2xl font-semibold">{block.heading[language]}</h2>
              )}
              {block.body[language].trim() === "" ? null : <p className="text-fg-muted text-sm">{block.body[language]}</p>}
            </div>
            <ul className={recipeGrid}>
              {recipeView.items.map((recipe) => (
                <li key={recipe.id} className="block-theme-card block-theme-border rounded-xl border p-3">
                  <a href={recipeHref} className="flex flex-col gap-2">
                    {recipe.image === null ? null : (
                      <Image src={recipe.image} alt={recipe.title} width={640} height={360} sizes="(max-width: 640px) 100vw, 400px" className="h-auto w-full rounded-lg object-cover" />
                    )}
                    <span className="text-fg text-sm font-semibold">{recipe.title}</span>
                    {recipe.dateLabel === "" ? null : <span className="text-fg-muted text-xs">{recipe.dateLabel}</span>}
                  </a>
                </li>
              ))}
            </ul>
            {block.ctaLabel[language].trim() === "" ? null : (
              <a href={recipeHref} className="border-line-strong text-fg hover:bg-bg-subtle inline-flex w-fit items-center gap-2 rounded-full border-2 px-5 py-3 text-sm font-bold">
                {block.ctaLabel[language]}
              </a>
            )}
          </div>
        );
      }
      case "recipeCards": {
        const gridClass =
          block.columns === 1
            ? "grid gap-5"
            : block.columns === 2
              ? "grid gap-5 sm:grid-cols-2"
              : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

        return (
          <div className={`${container} flex flex-col gap-5`}>
            <div className={`flex flex-col gap-2 ${align}`}>
              {hasText(block.heading) ? (
                <h2 className={heading} {...editAttrs(editable, "heading")}>
                  {text(block.heading, language)}
                </h2>
              ) : null}
              {hasText(block.body) ? (
                <p className="text-fg-muted text-base" {...editAttrs(editable, "body")}>
                  {text(block.body, language)}
                </p>
              ) : null}
            </div>

            <ul className={gridClass}>
              {block.items.map((item, index) => (
                <li
                  key={item.id}
                  /* data-card-index ใช้ทั้งคลิกเลือกในพรีวิว และลากภาพมาวางทับ (เหมือนบล็อกการ์ด) */
                  data-card-index={editable ? index : undefined}
                  className="block-theme-card block-theme-border flex flex-col rounded-2xl border p-4"
                >
                  {item.image === null ? null : (
                    <span {...editAttrs(editable, "image", { cardIndex: index, media: true })}>
                      {image(
                        item.image,
                        language,
                        "block-theme-raised aspect-[4/3] w-full rounded-xl object-cover",
                        "(min-width: 1024px) 640px, 100vw",
                        mediaSizes,
                        eager && index === 0,
                      )}
                    </span>
                  )}

                  {hasText(item.title) ? (
                    <h3 className="text-fg mt-3 text-base font-semibold" {...editAttrs(editable, "title", { cardIndex: index })}>
                      {text(item.title, language)}
                    </h3>
                  ) : null}
                  {hasText(item.body) ? (
                    <p className="text-fg-muted mt-1 text-sm whitespace-pre-line" {...editAttrs(editable, "body", { cardIndex: index })}>
                      {text(item.body, language)}
                    </p>
                  ) : null}

                  {hasText(item.ingredients) || hasText(item.steps) ? (
                    <details className="border-line mt-3 rounded-xl border px-3 py-2">
                      <summary className="text-fg focus-visible:ring-ring cursor-pointer text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
                        {strings.recipe.detailsLabel}
                      </summary>
                      <div className="mt-3 flex flex-col gap-3">
                        {hasText(item.ingredients) ? (
                          <div {...editAttrs(editable, "ingredients", { cardIndex: index })}>
                            <p className="text-fg-muted text-xs font-semibold">{strings.recipe.ingredientsLabel}</p>
                            <p className="text-fg mt-1 text-sm whitespace-pre-line">{text(item.ingredients, language)}</p>
                          </div>
                        ) : null}
                        {hasText(item.steps) ? (
                          <div {...editAttrs(editable, "steps", { cardIndex: index })}>
                            <p className="text-fg-muted text-xs font-semibold">{strings.recipe.stepsLabel}</p>
                            <p className="text-fg mt-1 text-sm whitespace-pre-line">{text(item.steps, language)}</p>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      }

      /*
        แถว (คอลัมน์) — X1.1
        - เดสก์ท็อป: กริด 12 ช่อง แต่ละคอลัมน์เลือกความกว้างจากพรีเซ็ตแบรนด์ได้
        - มือถือ/แท็บเล็ต: เรียงลงมาทีละคอลัมน์ (อ่านง่ายกว่าบีบ 4 คอลัมน์ในจอแคบ)
        - บล็อกลูกเรนเดอร์ด้วย `BlockView` ตัวเดียวกัน ⇒ พรีวิว = หน้าเว็บจริงเสมอ (สัญญา 1:1)
      */
      case "row":
        return (
          <div className={rowGridClass()}>
            {block.columns.map((column) => (
              <div
                key={column.id}
                /* ⚠️ ใส่เฉพาะโหมดแก้ไข — ถ้าใส่ `undefined` React จะยังส่งคีย์นี้ไปในเพย์โหลด RSC ของหน้าเว็บจริง */
                {...(editable ? { "data-column-id": column.id } : {})}
                className={`flex min-w-0 flex-col gap-4 ${columnClass(column.width)}`}
              >
                {column.blocks.map((child) => (
                  <BlockView
                    key={child.id}
                    block={child}
                    language={language}
                    editable={editable}
                    selectedBlockId={selectedBlockId}
                    productData={productData}
                    recipeData={recipeData}
                    newsData={newsData}
                    strings={strings}
                    mediaSizes={mediaSizes}
                    eager={child.id === eagerBlockId}
                    eagerBlockId={eagerBlockId}
                    nested
                  />
                ))}
              </div>
            ))}
          </div>
        );

    }
  })();

  return (
    <section
      /* anchor สำหรับสารบัญของเลย์เอาต์ `sidebar` (X1.8) — id ของบล็อกไม่ซ้ำกันทั้งหน้า (validator บังคับ) */
      id={block.id}
      className={shell}
      data-block-id={block.id}
      data-block-type={block.type}
      /* ธงนี้มีเฉพาะ "โหมดแก้ไข" (พรีวิวหลังบ้าน) ⇒ CSS ตีกรอบตอนชี้ได้โดยไม่กระทบหน้าเว็บจริง */
      data-editable={editable ? "" : undefined}
      data-selected={selectedBlockId === block.id ? "" : undefined}
      /* ซ่อนตามขนาดจอ (X1.6) — แสดงทุกขนาด = ไม่มี attribute ⇒ DOM เหมือนเดิมเป๊ะ */
      data-hide-on={hiddenSizesOf(block.visibility).join(" ") || undefined}
    >
      {inner}
    </section>
  );
}

/**
 * เรนเดอร์ทั้งเอกสาร
 * `editable` = true → ติดป้าย `data-*` ให้หน้าจอหลังบ้าน "คลิกแก้ตรงส่วนนั้น" ได้ (หน้าเว็บจริงไม่ต้องใช้)
 */
export function BlockDocumentView({
  document,
  language = "th",
  editable = false,
  selectedBlockId = null,
  heading = "",
  contactNotice,
  productData,
  recipeData,
  newsData,
  mediaSizes,
}: {
  readonly document: BlockDocument;
  readonly language?: Language;
  readonly editable?: boolean;
  /** บล็อกที่กำลังเลือกอยู่ในหลังบ้าน (ใช้ตีกรอบทึบในพรีวิว) */
  readonly selectedBlockId?: string | null;
  /** ชื่อหน้าสำหรับ <h1> (a11y · รอบที่ 149) — ว่าง = ไม่มี h1 */
  readonly heading?: string;
  /**
   * ขนาดจริงของภาพในเอกสาร (โหลดที่เซิร์ฟเวอร์ด้วย `loadBlockMediaSizes()`)
   * — ไม่ส่ง = ใช้ `<img>` ธรรมดา (พรีวิวหลังบ้านยังทำงานได้)
   */
  readonly mediaSizes?: BlockMediaSizes;
  /**
   * ข้อความใต้ฟอร์มติดต่อที่ผู้ดูแลแก้จาก `/admin/settings` (รอบ 337)
   * ไม่ส่ง/ว่าง = ใช้ข้อความเดิมจากพจนานุกรม (ไม่กระทบหน้าอื่นที่ไม่มีฟอร์มติดต่อ)
   */
  readonly contactNotice?: string;
  /** ข้อมูลจริงของบล็อกไดนามิก (รอบที่ 213) — ผู้เรียก (หน้าเว็บ/พรีวิว) เป็นคนโหลดให้ */
  readonly productData?: ProductShowcaseData | null;
  readonly recipeData?: RecipeShowcaseData | null;
  readonly newsData?: NewsShowcaseData | null;
}) {
  if (document.blocks.length === 0) return null;

  const baseStrings = blockRenderStringsFor(language);
  /* แทนเฉพาะ "ข้อความใต้ฟอร์มติดต่อ" — ป้าย/ข้อความอื่นยังมาจากพจนานุกรมเดิมทั้งหมด */
  const strings: BlockRenderStrings =
    contactNotice === undefined || contactNotice.trim() === ""
      ? baseStrings
      : {
          ...baseStrings,
          form: {
            ...baseStrings.form,
            contact: { ...baseStrings.form.contact, notice: contactNotice },
          },
        };
  /* เลย์เอาต์อ่านตามภาษาของหน้านี้ (X1.8 ต่อ · รอบที่ 92) — หน้าอังกฤษแยกเลย์เอาต์ได้ */
  const layout = layoutOf(document, language);

  /* ภาพแรกที่ผู้ชมเห็นจริง = บล็อกแรกที่มีภาพ (ข้ามบล็อกหัวข้อ/ข้อความที่ไม่มีภาพ) */
  const eagerBlockId = firstMediaBlockId(document.blocks);

  const renderBlocks = (blocks: readonly Block[]) =>
    blocks.map((block) => (
      <BlockView
        key={block.id}
        block={block}
        language={language}
        editable={editable}
        selectedBlockId={selectedBlockId}
        productData={productData}
        recipeData={recipeData}
        newsData={newsData}
        strings={strings}
        mediaSizes={mediaSizes}
        eager={block.id === eagerBlockId}
        eagerBlockId={eagerBlockId}
      />
    ));

  /*
    ── h1 ของหน้า (a11y · รอบที่ 149 · ขยายรอบที่ 258) ────────────────────────────────────────────
    หน้าที่เรนเดอร์จากบล็อกไม่มี `<h1>` จากที่อื่นเลย ⇒ ใส่ให้ **ทุกเลย์เอาต์** เป็นข้อความสำหรับ screen reader
    ⚠️ เดิมใส่เฉพาะเลย์เอาต์ `sidebar` ⇒ หน้า `full` (ค่าเริ่มต้น) กับ `landing` ไม่มี h1 เลย
       (เจอจริงตอนทำหน้าบริษัท: พอถอดหัวข้อที่แบนเนอร์ออก หน้าเหลือแต่ `<h2>` ⇒ ผิดเกต "1 h1 ต่อหน้า")
    ⚠️ `heading` ว่าง = ไม่ใส่ (ไม่สร้าง `<h1></h1>` เปล่า ๆ)
  */
  const pageHeading = heading.trim() === "" ? null : <h1 className="sr-only">{heading}</h1>;

  /*
    เลย์เอาต์ "มีสารบัญด้านข้าง" (X1.8)
    - สารบัญสร้างจากหัวข้อในบล็อกอัตโนมัติ (`pageOutline`) — ไม่มีข้อมูลซ้ำที่หลุดจากเนื้อหา
    - วาง aside **ก่อน** เนื้อหาใน DOM ⇒ บนมือถือผู้ใช้เห็นสารบัญก่อน (ช่วยหน้าเนื้อหายาว)
    - น้อยกว่า 2 หัวข้อ = ไม่แสดงสารบัญ (validator เตือนไว้แล้ว) และเนื้อหายังเต็มความกว้างปกติ
  */
  if (layout === "sidebar") {
    const outline = pageOutline(document, language);

    return (
      <div className="bg-bg text-fg">
        {/* h1 ของหน้า (a11y) — ตัวแปรกลาง `pageHeading` ด้านบน (ใช้ร่วมทุกเลย์เอาต์ตั้งแต่รอบที่ 258) */}
        {pageHeading}
        <div className={pageLayoutClass("sidebar")}>
          {outline.length < 2 ? null : (
            <nav aria-label={strings.layout.tocLabel} className={sidebarAsideClass()}>
              <p className="text-fg-muted px-4 text-xs font-semibold tracking-wide uppercase">{strings.layout.tocLabel}</p>
              <ul className="mt-2 flex flex-col">
                {outline.map((entry) => (
                  <li key={entry.id} className={entry.level === 2 ? "ps-4" : undefined}>
                    <a href={`#${entry.id}`} className={tocLinkClass()}>
                      {entry.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <div className={sidebarMainClass()}>{renderBlocks(document.blocks)}</div>
        </div>
      </div>
    );
  }

  /*
    เลย์เอาต์ "หน้าแลนดิ้ง" (X1.8) — บล็อกแรกเต็มตามที่ตั้งไว้ (ปกติคือ hero เต็มความกว้าง)
    ที่เหลือกึ่งกลางแคบ ⇒ สายตาจับจุดเริ่มแล้วอ่านยาวได้สบาย
  */
  if (layout === "landing") {
    const [first, ...rest] = document.blocks;

    return (
      <div className="bg-bg text-fg">
        {pageHeading}
        {first === undefined ? null : renderBlocks([first])}
        {rest.length === 0 ? null : <div className={landingTailClass()}>{renderBlocks(rest)}</div>}
      </div>
    );
  }

  /* `full` = ค่าเริ่มต้น (ไม่ระบุเลย์เอาต์) — บล็อกเรียงลงมาที่ความกว้างของแต่ละบล็อก (พฤติกรรมเดิมเป๊ะ) */
  return (
    <div className="bg-bg text-fg">
      {pageHeading}
      {renderBlocks(document.blocks)}
    </div>
  );
}

export type { Language as BlockLanguage };
