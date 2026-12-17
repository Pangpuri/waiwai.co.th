import assert from "node:assert/strict";
import { test } from "node:test";

import { collectMediaPaths, firstMediaBlockId, mediaIdOfPath } from "@/lib/blocks/media-size";
import {
  createBlock,
  type Block,
  type BlockDocument,
  type BlockMedia,
  type CardsBlock,
  type HeroBlock,
  type ImageBlock,
  type RowBlock,
} from "@/lib/blocks/types";

/**
 * เทสต์ขนาดภาพของบล็อก (CLS/LCP)
 *
 * ตรรกะล้วน: ดึง id จากพาธ · ไล่เก็บพาธภาพทั้งเอกสาร · หาบล็อกแรกที่มีภาพ
 */

function media(path: string): BlockMedia {
  return { path, altTh: "ภาพทดสอบ", altEn: "Test image", hasWatermark: false };
}

function docOf(blocks: readonly Block[]): BlockDocument {
  return { page: "home", blocks };
}

function cardsBlock(id: string): CardsBlock {
  const block = createBlock("cards", id);
  if (block.type !== "cards") throw new Error("expected cards block");
  return { ...block, items: [] };
}

function heroBlock(id: string): HeroBlock {
  const block = createBlock("hero", id);
  if (block.type !== "hero") throw new Error("expected hero block");
  return { ...block, image: null, slides: [] };
}

function imageBlock(id: string, image: BlockMedia | null = null): ImageBlock {
  const block = createBlock("image", id);
  if (block.type !== "image") throw new Error("expected image block");
  return { ...block, image };
}

function rowBlock(id: string, columns: RowBlock["columns"]): RowBlock {
  const block = createBlock("row", id);
  if (block.type !== "row") throw new Error("expected row block");
  return { ...block, columns };
}

test("mediaIdOfPath: รับพาธคลังภาพเท่านั้น — URL/พาธอื่น/query ต้องไม่ถูกมองเป็น id", () => {
  assert.equal(mediaIdOfPath("/media/Abcdefgh1234"), "Abcdefgh1234");
  assert.equal(mediaIdOfPath("  /media/a_b-C12345  "), "a_b-C12345");

  assert.equal(mediaIdOfPath("/media/short"), null, "id สั้นกว่า 8 ตัวไม่ใช่รูปแบบจริง");
  assert.equal(mediaIdOfPath("/media/Abcdefgh1234?w=640"), null, "มี query string = ไม่ใช่พาธคลังตรง ๆ");
  assert.equal(mediaIdOfPath("/contact/om-yai-map.jpg"), null, "ไฟล์ใน public ไม่ใช่คลังภาพ");
  assert.equal(mediaIdOfPath("https://example.com/media/Abcdefgh1234"), null, "ห้ามรับ URL เต็ม");
  assert.equal(mediaIdOfPath("/media/Abcdefgh1234/extra"), null);
  assert.equal(mediaIdOfPath(""), null);
});

test("collectMediaPaths: เก็บภาพทุกที่ในเอกสาร (รวมการ์ด/สไลด์) ตัดซ้ำ และไม่เก็บ URL/พาธหนีออกนอกเว็บ", () => {
  const heading = createBlock("heading", "h1");
  const cards: CardsBlock = {
    ...cardsBlock("c1"),
    items: [
      { title: { th: "ก", en: "A" }, body: { th: "", en: "" }, href: "", image: media("/media/Abcdefgh1111") },
      { title: { th: "ข", en: "B" }, body: { th: "", en: "" }, href: "", image: media("/media/Abcdefgh1111") },
      { title: { th: "ค", en: "C" }, body: { th: "", en: "" }, href: "", image: media("https://example.com/remote.jpg") },
      { title: { th: "ง", en: "D" }, body: { th: "", en: "" }, href: "", image: media("/contact/om-yai-map.jpg") },
      { title: { th: "จ", en: "E" }, body: { th: "", en: "" }, href: "", image: media("/../secret.png") },
    ],
  };

  const hero: HeroBlock = {
    ...heroBlock("hero1"),
    image: media("/media/Abcdefgh2222"),
    slides: [
      { id: "s1", image: media("/media/Abcdefgh3333"), focusX: 50, focusY: 50, zoom: 1 },
      { id: "s2", image: media("/media/Abcdefgh3333"), focusX: 50, focusY: 50, zoom: 1 },
    ],
  };

  const paths = collectMediaPaths({ page: "home", blocks: [heading, cards, hero] });

  assert.deepEqual(paths, [
    "/media/Abcdefgh1111",
    "/contact/om-yai-map.jpg",
    "/media/Abcdefgh2222",
    "/media/Abcdefgh3333",
  ]);
});

test("firstMediaBlockId: ข้ามบล็อกที่ไม่มีภาพ และหาได้ถึงบล็อกลูกในแถว", () => {
  const heading = createBlock("heading", "h1");
  const richText = createBlock("richText", "r1");
  const image = imageBlock("img1", media("/media/Abcdefgh1111"));

  assert.equal(firstMediaBlockId([heading, richText, image]), "img1");
  assert.equal(firstMediaBlockId([heading, richText]), null, "ไม่มีภาพเลย = null");

  /* แถวที่คอลัมน์แรกไม่มีภาพ แต่คอลัมน์ถัดไปมี ⇒ ต้องเจอบล็อกลูกนั้น */
  const row = rowBlock("row1", [
    { id: "col1", width: "half", blocks: [createBlock("heading", "child-h")] },
    { id: "col2", width: "half", blocks: [image] },
  ]);
  assert.equal(firstMediaBlockId([heading, row]), "img1");
});

test("firstMediaBlockId: hero ที่มีทั้งภาพเดี่ยวและสไลด์ = บล็อก hero เป็นภาพแรก", () => {
  const heading = createBlock("heading", "h1");
  const hero: HeroBlock = {
    ...heroBlock("hero1"),
    image: media("/media/Abcdefgh2222"),
    slides: [{ id: "s1", image: media("/media/Abcdefgh3333"), focusX: 50, focusY: 50, zoom: 1 }],
  };

  assert.equal(firstMediaBlockId([heading, hero]), "hero1");
});

test("collectMediaPaths: เอกสารว่าง/Object แปลก ๆ ต้องไม่โยน error", () => {
  assert.deepEqual(collectMediaPaths(docOf([])), []);
  assert.deepEqual(collectMediaPaths(null), []);
  assert.deepEqual(collectMediaPaths({ page: "x" }), []);
});
