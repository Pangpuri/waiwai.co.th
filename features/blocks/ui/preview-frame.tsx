"use client";

import { useEffect, useState } from "react";

import { BlockDocumentView } from "@/features/blocks/block-renderer";
import type { ProductShowcaseData } from "@/lib/blocks/product-showcase-data";
import type { RecipeShowcaseData } from "@/lib/blocks/recipe-showcase-data";
import type { NewsShowcaseData } from "@/lib/blocks/news-showcase-data";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { parseThemeConfig } from "@/lib/chrome/theme";
import type { BlockDocument } from "@/lib/blocks/types";

/**
 * พรีวิวที่โหลดอยู่ใน "เปลือกของหน้าเว็บจริง" (หัวเว็บ · ท้ายเว็บ · ฟอนต์ · ธีม · โหมดมืด)
 *
 * ทำไมต้องเป็นไฟล์นี้
 * - หน้าจอหลังบ้านมีเลย์เอาต์ของตัวเอง (ไม่มีหัวเว็บ/ท้ายเว็บ/ฟอนต์แบรนด์) ⇒ พรีวิวในนั้นจะ "ดูไม่เหมือนเว็บจริง"
 * - หน้าจอนี้ถูกฝังใน `<iframe>` ของ **เส้นทางฝั่งเว็บจริง** (`/[lang]/preview/[page]`) จึงได้ทุกอย่างเหมือนหน้าจริง
 * - อัปเดตสดได้โดยไม่ต้องบันทึก: รับเอกสารจากหน้าจอหลังบ้านทาง `postMessage` (ตรวจ origin เดียวกัน + ผ่าน `parse` ก่อนเรนเดอร์)
 *
 * ผู้ใช้ "แก้ได้จากในพรีวิว" ผ่าน 2 ข้อความ
 * 1. `waiwai:select` — คลิกที่ข้อความ/การ์ด/ภาพส่วนไหน ส่ง `{blockId, field, cardIndex}` กลับไปให้หน้าจอโฟกัสช่องนั้น
 * 2. `waiwai:drop-image` — ลากไฟล์ภาพมาวางบนภาพในพรีวิว ส่งไฟล์กลับไปให้หน้าจออัปโหลดแล้วเปลี่ยนภาพให้
 */

export const PREVIEW_MESSAGE = "waiwai:preview";

/** รอบที่ 231: พรีวิวแจ้งหลังบ้านให้ "เลื่อนหน้าจอ" ไปหาบล็อกที่เลือก (พรีวิวเต็มความสูง — เลื่อนใน iframe ไม่ช่วย) */
export const PREVIEW_SCROLL_MESSAGE = "waiwai:preview-scroll";
export const SELECT_MESSAGE = "waiwai:select";

/**
 * id พิเศษที่ส่งกลับเมื่อผู้ใช้ **คลิกที่ป้ายประกาศเข้าเว็บ** ในพรีวิว
 * (ป้ายเป็นส่วนกลางของเว็บ ไม่ใช่บล็อกในหน้า — ผู้ใช้สั่ง รอบที่ 45: "อยากให้คลิกเลือกป้ายในพรีวิวได้")
 */
export const NOTICE_SELECT_ID = "__notice__";

/** id พิเศษเมื่อคลิกถูก "แถบเมนู (navbar)" — ส่วนกลางของเว็บ (ผู้ใช้สั่ง รอบที่ 53) */
export const NAVBAR_SELECT_ID = "__navbar__";
export const DROP_IMAGE_MESSAGE = "waiwai:drop-image";

/**
 * ข้อความ "ค่าตั้งแถบเมนูที่กำลังแก้" (สองทาง: หน้าจอแก้ → ตัวสร้าง → พรีวิว)
 * ผู้ใช้สั่ง รอบที่ 54: *"วางภาพแล้วโลโก้บน navbar ต้องเปลี่ยนทันที"* (hot reload ในพรีวิว)
 */
export const NAVBAR_MESSAGE = "waiwai:navbar";

/** live update ของ "ป้ายประกาศ" (รอบที่ 161) — ส่งค่าที่กำลังแก้ (ยังไม่บันทึก) เข้า iframe พรีวิว */
export const MOURNING_MESSAGE = "waiwai:mourning";

/** ชื่อ CustomEvent ภายในหน้าแอดมิน: ตัวแก้ป้ายประกาศยิง → workspace จับแล้วส่งเข้า iframe */
export const MOURNING_LIVE_EVENT = "waiwai:mourning-live";

/** ข้อความ "ค่าตั้งท้ายเว็บที่กำลังแก้" (W3) — หน้าจอแก้ → ตัวสร้าง → พรีวิว */
export const FOOTER_MESSAGE = "waiwai:footer";

/** ข้อความ "ธีมเว็บที่กำลังแก้" — ตัวแก้สีธีมส่งสดเข้า iframe พรีวิว */
export const THEME_MESSAGE = "waiwai:theme";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function closestAttribute(element: Element | null, attribute: string): string | null {
  const found = element?.closest(`[${attribute}]`);
  return found?.getAttribute(attribute) ?? null;
}

export function PreviewFrame({
  initialDocument,
  language,
  contactNotice,
  productData = null,
  recipeData = null,
  newsData = null,
}: {
  readonly initialDocument: BlockDocument;
  readonly language: "th" | "en";
  /**
   * ข้อความใต้ฟอร์มติดต่อจาก site settings (โหลดฝั่งเซิร์ฟเวอร์) — รอบ 337
   * ส่งมาเพื่อให้พรีวิวเห็นข้อความเดียวกับหน้าเว็บจริง
   */
  readonly contactNotice?: string;
  /** ข้อมูลจริงของบล็อกไดนามิก — โหลดจากเซิร์ฟเวอร์ (ห้ามโหลดในนี้: พรีวิวเป็น client) */
  readonly productData?: ProductShowcaseData | null;
  readonly recipeData?: RecipeShowcaseData | null;
  readonly newsData?: NewsShowcaseData | null;
}) {
  const [document, setDocument] = useState<BlockDocument>(initialDocument);
  /** บล็อกที่กำลังเลือกในหลังบ้าน (ส่งมาจากตัวสร้าง) — ใช้ตีกรอบทึบในพรีวิว */
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  /*
    รอบที่ 230: ตัวนับการเลือก — หลังบ้านส่ง "เลือกบล็อกเดิมซ้ำ" มา ค่า id ไม่เปลี่ยน
    ⇒ React ไม่ re-render ⇒ ผู้ใช้รู้สึกว่า "คลิกไม่ติด" ⇒ ใช้ตัวนับบังคับให้ effect ทำงานทุกครั้ง
  */
  const [selectionNonce, setSelectionNonce] = useState(0);

  /* รับฉบับร่างจากหน้าจอหลังบ้าน (แก้ปุ๊บเห็นปุ๊บ ยังไม่ต้องบันทึก) */
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      /* รับเฉพาะข้อความจากโดเมนเดียวกัน (กันหน้าอื่นในเบราว์เซอร์ส่งเนื้อหาเข้ามา) */
      if (event.origin !== window.location.origin) return;

      const data: unknown = event.data;
      if (!isRecord(data) || data["type"] !== PREVIEW_MESSAGE) return;

      /* ข้อมูลจากหน้าจอหลังบ้านต้องผ่านการตรวจรูปทรงก่อนเรนเดอร์เสมอ */
      const parsed = parseBlockDocument(initialDocument.page, data["document"]);
      if (parsed.ok) setDocument(parsed.document);

      /* บอกว่ากำลังเลือกบล็อกไหนอยู่ → ตัวเรนเดอร์ตีกรอบทึบให้ (L1) */
      setSelectedBlockId(typeof data["selectedId"] === "string" ? data["selectedId"] : null);
      setSelectionNonce((previous) => previous + 1);
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [initialDocument.page]);

  /* รับธีมที่กำลังแก้สด — เปลี่ยน attribute บน <html> และ overlay ตามระดับ dim ใน iframe นี้ */
  useEffect(() => {
    function onThemeMessage(event: MessageEvent): void {
      if (event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (typeof data !== "object" || data === null) return;
      if ((data as { type?: unknown }).type !== THEME_MESSAGE) return;

      const parsed = parseThemeConfig((data as { config?: unknown }).config);
      if (!parsed.ok) return;

      const root = globalThis.document.documentElement;
      root.setAttribute("data-site-theme", parsed.config.siteTheme);
      if (parsed.config.dimLevel === "off") {
        root.removeAttribute("data-site-dim");
      } else {
        root.setAttribute("data-site-dim", parsed.config.dimLevel);
      }

      const existing = root.ownerDocument.querySelector("[data-site-dim-overlay]");
      if (parsed.config.dimLevel === "off") {
        existing?.remove();
      } else if (existing === null) {
        const overlay = root.ownerDocument.createElement("div");
        overlay.setAttribute("data-site-dim-overlay", "");
        overlay.setAttribute("aria-hidden", "true");
        root.ownerDocument.body.appendChild(overlay);
      }
    }

    window.addEventListener("message", onThemeMessage);
    return () => window.removeEventListener("message", onThemeMessage);
  }, []);

  /*
    รอบที่ 230 (บั๊กจริงที่เจ้าของเจอ): คลิกบล็อกในรายการด้านซ้าย ⇒ พรีวิวต้อง **เลื่อนไปหาบล็อกนั้น**
    เดิมมีแค่ตีกรอบ ⇒ บล็อกที่อยู่นอกจอเหมือน "คลิกไม่ติด" · บล็อกที่ไม่เรนเดอร์ (ไม่มีข้อมูล) ก็ไม่มีอะไรให้เลื่อน
  */
  useEffect(() => {
    if (selectedBlockId === null) return;
    /* ⚠️ `document` ในไฟล์นี้คือเอกสารบล็อก (state) ⇒ ต้องใช้ `window.document` ของพรีวิว */
    const target = window.document.querySelector(`[data-block-id="${selectedBlockId}"]`);
    if (target === null) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    /*
      ⚠️ รอบที่ 234 — **ถอดการแจ้ง "สัดส่วนตำแหน่ง" กลับไปให้หลังบ้านออก**
      เพราะพรีวิวไม่มีการเลื่อนภายใน (iframe สูงเท่าเนื้อหา) ⇒ `scrollHeight` เชื่อถือไม่ได้
      ⇒ หลังบ้านคำนวณตำแหน่งผิด ⇒ เด้งไปล่างสุดทุกครั้ง (บั๊กที่เจ้าของเจอ)
      ⇒ เหลือเฉพาะ `scrollIntoView` ข้างบน (ใช้ได้เมื่อ iframe เลื่อนได้เอง เช่นพรีวิวเดี่ยว)
      การเลื่อนหน้าจอหลังบ้านจะทำจากฝั่งหลังบ้านโดยอ่าน DOM ของ iframe โดยตรง (งานถัดไป)
    */
  }, [selectedBlockId, selectionNonce]);

  /* ลากไฟล์ภาพมาวางในพรีวิว → หาว่าปล่อยบนส่วนไหน แล้วส่งไฟล์กลับไปให้หน้าจอ */
  useEffect(() => {
    function blockDrop(event: DragEvent) {
      event.preventDefault();
    }

    function onDrop(event: DragEvent) {
      event.preventDefault();

      const file = event.dataTransfer?.files?.item(0) ?? null;
      if (file === null || !file.type.startsWith("image/")) return;

      const element = window.document.elementFromPoint(event.clientX, event.clientY);
      const blockId = closestAttribute(element, "data-block-id");
      if (blockId === null || blockId === "") return;

      const cardIndexAttr = closestAttribute(element, "data-card-index");
      const cardIndex = cardIndexAttr === null ? null : Number.parseInt(cardIndexAttr, 10);

      if (window.parent === window) return;
      window.parent.postMessage(
        { type: DROP_IMAGE_MESSAGE, blockId, cardIndex: Number.isNaN(cardIndex ?? Number.NaN) ? null : cardIndex, file },
        window.location.origin,
      );
    }

    window.addEventListener("dragover", blockDrop);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", blockDrop);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  return (
    <div
      onClick={(event) => {
        if (window.parent === window) return;
        const target = event.target as HTMLElement | null;

        /* คลิกถูก "ป้ายประกาศเข้าเว็บ" → บอกหลังบ้านให้เปิดเมนูป้าย (ไม่ใช่บล็อกในหน้า) */
        if (target?.closest("[data-navbar]") != null) {
          window.parent.postMessage({ type: SELECT_MESSAGE, blockId: NAVBAR_SELECT_ID, field: null, cardIndex: null }, window.location.origin);
          return;
        }

        if (target?.closest("[data-mourning-notice]") != null) {
          window.parent.postMessage({ type: SELECT_MESSAGE, blockId: NOTICE_SELECT_ID, field: null, cardIndex: null }, window.location.origin);
          return;
        }

        const blockId = closestAttribute(target, "data-block-id");
        if (blockId === null || blockId === "") return;

        /* สิ่งที่คลิกอาจเป็นการ์ด (มี data-card-index) หรือฟิลด์ข้อความ (มี data-field) */
        const cardIndexAttr = closestAttribute(target, "data-card-index");
        const cardIndex = cardIndexAttr === null ? null : Number.parseInt(cardIndexAttr, 10);
        const field = closestAttribute(target, "data-field");

        window.parent.postMessage(
          {
            type: SELECT_MESSAGE,
            blockId,
            field,
            cardIndex: cardIndex !== null && !Number.isNaN(cardIndex) ? cardIndex : null,
          },
          window.location.origin,
        );
      }}
    >
      {/* editable = ติดป้าย data-field/data-card-index ให้คลิกแก้ได้ตรงส่วน */}
      <BlockDocumentView
        document={document}
        language={language}
        editable
        selectedBlockId={selectedBlockId}
        contactNotice={contactNotice}
        productData={productData}
        recipeData={recipeData}
        newsData={newsData}
      />
    </div>
  );
}
