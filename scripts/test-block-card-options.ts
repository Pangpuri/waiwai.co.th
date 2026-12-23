import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { buildContactDocument } from "@/lib/contact/document";
import {
  BLOCK_CARD_BACKGROUNDS,
  blockCardBackgroundClass,
  isBlockCardBackground,
} from "@/lib/blocks/card-style";
import { setCardBackground, setCardMapSrc, setCardText } from "@/lib/blocks/edit";
import { parseBlockDocument } from "@/lib/blocks/parse";
import type { BlockDocument } from "@/lib/blocks/types";
import { documentErrorsOf, validateDocument } from "@/lib/blocks/validate";

/**
 * รอบ 432 — ตัวเลือกต่อการ์ดในบล็อก "การ์ด"
 * 1) แก้ลิงก์ Google Maps embed ต่อการ์ดได้ (ย้ายพิกัด/ย้ายหน้าได้อิสระ)
 * 2) เลือกสีพื้นการ์ดตามช่องสีของธีมเว็บได้ และโหมดมืดต้องไม่กลายเป็นพื้นสว่างทับตัวอักษร
 */

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (...parts: readonly string[]): string => readFileSync(path.join(ROOT, ...parts), "utf8");

function contactDocument(): BlockDocument {
  return structuredClone(buildContactDocument());
}

function cardsBlockOf(document: BlockDocument): Extract<BlockDocument["blocks"][number], { type: "cards" }> {
  const block = document.blocks.find((entry) => entry.type === "cards");
  assert.ok(block !== undefined && block.type === "cards", "ต้องพบบล็อกการ์ดในเอกสาร contact");
  return block;
}

test("card options: สีพื้นการ์ดรับเฉพาะ auto / palette-1…6 และคืนคลาสที่ถูกต้อง", () => {
  assert.deepEqual([...BLOCK_CARD_BACKGROUNDS], ["auto", "palette-1", "palette-2", "palette-3", "palette-4", "palette-5", "palette-6"]);
  for (const value of BLOCK_CARD_BACKGROUNDS) {
    assert.equal(isBlockCardBackground(value), true);
  }
  assert.equal(isBlockCardBackground("red"), false);
  assert.equal(isBlockCardBackground("#ff0000"), false);
  assert.equal(isBlockCardBackground("bg-white"), false);
  assert.equal(isBlockCardBackground(null), false);

  assert.equal(blockCardBackgroundClass(undefined), "block-theme-card");
  assert.equal(blockCardBackgroundClass(null), "block-theme-card");
  assert.equal(blockCardBackgroundClass("auto"), "block-theme-card");
  assert.equal(blockCardBackgroundClass("palette-1"), "site-theme-palette-1");
  assert.equal(blockCardBackgroundClass("palette-6"), "site-theme-palette-6");
});

test("card options: parser เก็บ background + map และปฏิเสธสีพื้นที่ไม่รู้จัก", () => {
  const document = contactDocument();
  const cards = cardsBlockOf(document);
  const targetIndex = cards.items.findIndex((card) => card.map !== undefined && card.map !== null);
  assert.ok(targetIndex >= 0, "ต้องมีการ์ดที่มีแผนที่ให้ทดสอบ");
  const withBackground = {
    ...document,
    blocks: document.blocks.map((block) =>
      block.type === "cards"
        ? {
            ...block,
            items: block.items.map((card, index) =>
              index === targetIndex ? { ...card, background: "palette-2" as const } : card,
            ),
          }
        : block,
    ),
  };

  const parsed = parseBlockDocument("contact", withBackground);
  assert.equal(parsed.ok, true, "background palette ต้องผ่าน parser");
  if (!parsed.ok) return;
  const parsedCards = cardsBlockOf(parsed.document);
  assert.equal(parsedCards.items[targetIndex]?.background, "palette-2");
  assert.ok(parsedCards.items[targetIndex]?.map, "map เดิมต้องถูกเก็บไว้");

  const bad = {
    ...withBackground,
    blocks: withBackground.blocks.map((block) =>
      block.type === "cards"
        ? {
            ...block,
            items: block.items.map((card, index) => (index === targetIndex ? { ...card, background: "red" } : card)),
          }
        : block,
    ),
  };
  const badParsed = parseBlockDocument("contact", bad);
  assert.equal(badParsed.ok, false, "สีพื้นที่ไม่รู้จักต้องถูกปฏิเสธ");
});

test("card options: validator ยังกันแผนที่ไปโดเมนอื่น แม้แก้ผ่านหลังบ้าน", () => {
  const document = contactDocument();
  const cards = cardsBlockOf(document);
  const targetIndex = cards.items.findIndex((card) => card.map !== undefined && card.map !== null);
  assert.ok(targetIndex >= 0, "ต้องมีการ์ดที่มีแผนที่ให้ทดสอบ");
  const unsafe = {
    ...document,
    blocks: document.blocks.map((block) =>
      block.type === "cards"
        ? {
            ...block,
            items: block.items.map((card, index) =>
              index === targetIndex && card.map
                ? { ...card, map: { ...card.map, src: "https://evil.example/maps/embed?pb=1" } }
                : card,
            ),
          }
        : block,
    ),
  };
  const parsed = parseBlockDocument("contact", unsafe);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const errors = documentErrorsOf(validateDocument(parsed.document));
  assert.ok(errors.some((entry) => entry.code === "card-map-unsafe-src"), "ต้องมี error card-map-unsafe-src");
});

test("card options: แก้ลิงก์แผนที่ต่อการ์ดได้ · ล้าง = เอาแผนที่ออก · ไม่กระทบการ์ดอื่น", () => {
  const document = contactDocument();
  const cards = cardsBlockOf(document);
  const target = cards.items.find((card) => card.map !== undefined && card.map !== null);
  assert.ok(target !== undefined, "ต้องมีการ์ดที่มีแผนที่");
  const targetIndex = cards.items.indexOf(target);
  const otherIndex = cards.items.findIndex((_, index) => index !== targetIndex);
  const otherBefore = JSON.stringify(cards.items[otherIndex]);

  const moved = "https://www.google.com/maps/embed?pb=!1m14!moved-location";
  const edited = setCardMapSrc(document, cards.id, targetIndex, moved);
  const editedCards = cardsBlockOf(edited);
  assert.equal(editedCards.items[targetIndex]?.map?.src, moved);
  assert.equal(JSON.stringify(editedCards.items[otherIndex]), otherBefore, "การ์ดอื่นต้องไม่เปลี่ยน");
  assert.equal(editedCards.items[targetIndex]?.map?.title.th, target.map?.title.th, "หัวแผนที่เดิมต้องคงอยู่");

  const removed = setCardMapSrc(edited, cards.id, targetIndex, "   ");
  assert.equal(cardsBlockOf(removed).items[targetIndex]?.map ?? null, null, "ลิงก์ว่าง = เอาแผนที่ออก");

  /* การ์ดที่ยังไม่มีแผนที่: ใส่ลิงก์แล้วสร้าง map โดยใช้ชื่อการ์ดเป็นหัวแผนที่ */
  const withoutMap = contactDocument();
  const plainCards = cardsBlockOf(withoutMap);
  const plainIndex = plainCards.items.findIndex((card) => card.map === undefined || card.map === null);
  assert.ok(plainIndex >= 0, "ต้องมีการ์ดที่ไม่มีแผนที่ (การ์ดเบอร์โทร)");
  const added = setCardMapSrc(withoutMap, plainCards.id, plainIndex, moved);
  const addedCard = cardsBlockOf(added).items[plainIndex];
  assert.equal(addedCard?.map?.src, moved);
  assert.equal(addedCard?.map?.title.th, addedCard?.title.th);
});

test("card options: เปลี่ยนสีพื้นการ์ดได้ และชื่อการ์ดที่ผูกกับหัวแผนที่อัปเดตตาม", () => {
  const document = contactDocument();
  const cards = cardsBlockOf(document);
  const index = cards.items.findIndex((card) => card.map !== undefined && card.map !== null);
  assert.ok(index >= 0, "ต้องมีการ์ดที่มีแผนที่ให้ทดสอบ");
  const colored = setCardBackground(document, cards.id, index, "palette-1");
  assert.equal(cardsBlockOf(colored).items[index]?.background, "palette-1");
  const back = setCardBackground(colored, cards.id, index, "auto");
  assert.equal(cardsBlockOf(back).items[index]?.background, "auto");

  /* การ์ดที่มี map.title = title เดิม → แก้ชื่อแล้วหัวแผนที่ตาม (แผนที่ที่ตั้งชื่อเองไม่ถูกแตะ) */
  const customMapDoc = {
    ...document,
    blocks: document.blocks.map((block) =>
      block.type === "cards"
        ? {
            ...block,
            items: block.items.map((card, cardIndex) =>
              cardIndex === index
                ? { ...card, map: card.map === undefined || card.map === null ? null : { ...card.map, title: { ...card.title } } }
                : card,
            ),
          }
        : block,
    ),
  };
  const renamed = setCardText(customMapDoc, cards.id, index, "title", "th", "โรงงานทดสอบ");
  const renamedCard = cardsBlockOf(renamed).items[index];
  assert.equal(renamedCard?.map?.title.th, "โรงงานทดสอบ", "หัวแผนที่ที่ผูกกับชื่อการ์ดต้องตามชื่อใหม่");
});

test("card options: หน้าบ้านใช้สีตามธีม + โหมดมืด override และไม่ฝัง iframe ใน <a>", () => {
  const renderer = read("features", "blocks", "block-renderer.tsx");
  assert.ok(renderer.includes("blockCardBackgroundClass(card.background)"), "ตัวเรนเดอร์ต้องใช้คลาสสีพื้นการ์ดกลาง");
  assert.ok(renderer.includes("data-card-background={card.background ?? \"auto\"}"), "มี marker ให้ตรวจ");
  /* การ์ดที่มีแผนที่ต้องไม่ห่อ iframe ด้วย <a> */
  const mapCardStart = renderer.indexOf("if (mapEmbed !== null)");
  const mapCardEnd = renderer.indexOf("\n  if (card.href.trim() === \"\")", mapCardStart);
  const mapCardSource = renderer.slice(mapCardStart, mapCardEnd);
  assert.ok(mapCardStart >= 0 && mapCardEnd > mapCardStart, "ต้องพบบล็อกการ์ดแผนที่");
  assert.ok(renderer.includes("<MapEmbed"), "การ์ดแผนที่ต้องเรนเดอร์ MapEmbed");
  assert.ok(mapCardSource.includes("{mapEmbed}"), "iframe ต้องอยู่นอกลิงก์ <a>");
  assert.ok(!mapCardSource.includes("<a\n") || mapCardSource.indexOf("{mapEmbed}") > mapCardSource.indexOf("</a>"), "iframe ต้องอยู่หลังลิงก์ ไม่ได้ซ้อนใน <a>");

  const mapEmbed = read("features", "blocks", "ui", "map-embed.tsx");
  assert.ok(mapEmbed.includes("category-section-palette"), "หัวแผนที่ต้องรีเซ็ตสีตัวอักษรไม่ให้รับสีขาวจากพื้นการ์ด");

  const css = read("app", "globals.css");
  assert.ok(css.includes(".dark :where(.site-theme-palette-1"), "โหมดมืดต้องมี override ของ palette");
  assert.ok(css.includes("--dark-palette-1-bg"), "โหมดมืดใช้เฉดเข้มของธีม ไม่ใช่สีแดงสดทับทั้งการ์ด");
});

test("card options: หลังบ้านมีช่องแก้ลิงก์แผนที่ + เลือกสีพื้นการ์ดต่อใบ", () => {
  const builder = read("features", "admin", "ui", "block-builder.tsx");
  assert.ok(builder.includes("setCardMapSrc("), "ต้องมีช่องแก้ลิงก์แผนที่");
  assert.ok(builder.includes("setCardBackground("), "ต้องมีช่องเลือกสีพื้นการ์ด");
  assert.ok(builder.includes("strings.blockCardMapLink") && builder.includes("strings.blockCardBackground"));
  assert.ok(builder.includes("showcaseCardBackgroundChoices"), "ใช้ตัวเลือกช่องสีของธีมเว็บเดียวกับส่วนอื่น");
});
