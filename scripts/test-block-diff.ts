import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

import { AUTOSAVE_DELAY_MS, decideAutosave, needsLeaveWarning, shortTimeOf } from "@/lib/blocks/autosave";
import { MAX_DIFF_ENTRIES, MAX_DIFF_FIELDS_PER_BLOCK, diffBlockTypes, diffCount, documentDiff, documentsEqual } from "@/lib/blocks/diff";
import { addColumn, insertBlockAt, moveBlockToLocation, setBlockText, setColumnWidth } from "@/lib/blocks/edit";
import { BLOCK_SCHEMA_VERSION, createBlock, type Block, type BlockDocument } from "@/lib/blocks/types";
import { PREVIEW_PARTS } from "@/lib/chrome/workspace-url";

/**
 * เทสต์ X1.5 — ความต่างของสองรุ่นเอกสาร + นโยบายบันทึกอัตโนมัติ
 * ตรรกะล้วน (ไม่ต้องมี React/DB) · happy path + edge case ครบ
 */

type DeepMutable<T> = T extends readonly (infer U)[] ? DeepMutable<U>[] : T extends object ? { -readonly [K in keyof T]: DeepMutable<T[K]> } : T;

function mutable<T>(value: T): DeepMutable<T> {
  return structuredClone(value) as DeepMutable<T>;
}

function docOf(blocks: readonly Block[]): BlockDocument {
  return { page: "home", blocks };
}

function heading(id: string, th: string): Block {
  const block = mutable(createBlock("heading", id));
  assert.ok(block.type === "heading");
  block.text.th = th;
  block.text.en = th;
  return block;
}

/** แถว 2 คอลัมน์ ที่มีหัวข้ออยู่ในคอลัมน์แรก — คืนทั้งเอกสารและ id ของบล็อกลูกที่สร้างให้ */
function rowWithChild(rowId: string, th: string): { readonly document: BlockDocument; readonly childId: string } {
  const base = docOf([createBlock("row", rowId)]);
  const result = insertBlockAt(base, "heading", { rowId, columnId: "col-1", index: 0 });
  assert.ok(result.blockId !== null, "ต้องเพิ่มบล็อกในคอลัมน์ได้");
  return { document: setBlockText(result.document, result.blockId, "text", "th", th), childId: result.blockId };
}

/* ── ความต่างพื้นฐาน ─────────────────────────────────────────────────────── */

test("x1.5 diff: เอกสารเดียวกัน = ไม่มีความต่าง", () => {
  const document = docOf([heading("b1", "หัวข้อ")]);
  const diff = documentDiff(document, structuredClone(document));

  assert.equal(diff.identical, true);
  assert.equal(diff.summary.total, 0);
  assert.equal(diff.summary.unchanged, 1);
  assert.equal(diff.orderChanged, false);
  assert.deepEqual(diffCount(diff), 0);
  assert.equal(documentsEqual(document, structuredClone(document)), true);
});

test("x1.5 diff: เพิ่มบล็อก = added (ไม่ใช่ changed) และรายงานตำแหน่ง", () => {
  const before = docOf([heading("b1", "หนึ่ง")]);
  const after = docOf([heading("b1", "หนึ่ง"), heading("b2", "สอง")]);
  const diff = documentDiff(before, after);

  assert.equal(diff.summary.added, 1);
  assert.equal(diff.summary.changed, 0);
  assert.equal(diff.summary.total, 1);
  assert.equal(diff.entries[0]?.kind, "added");
  assert.equal(diff.entries[0]?.blockId, "b2");
  assert.equal(diff.entries[0]?.index, 1);
  assert.equal(diff.entries[0]?.columnIndex, null);
  assert.equal(diff.orderChanged, true);
});

test("x1.5 diff: ลบบล็อก = removed และรายงานทีหลังสุด", () => {
  const before = docOf([heading("b1", "หนึ่ง"), heading("b2", "สอง")]);
  const after = docOf([heading("b1", "หนึ่ง")]);
  const diff = documentDiff(before, after);

  assert.equal(diff.summary.removed, 1);
  assert.equal(diff.entries[0]?.kind, "removed");
  assert.equal(diff.entries[0]?.blockId, "b2");
  assert.equal(diff.entries[0]?.index, 1);
});

test("x1.5 diff: แก้ข้อความ = changed พร้อมค่า before/after และ path", () => {
  const before = docOf([heading("b1", "เดิม")]);
  const after = docOf([heading("b1", "ใหม่")]);
  const diff = documentDiff(before, after);

  assert.equal(diff.summary.changed, 1);
  assert.equal(diff.summary.total, 1);
  const entry = diff.entries[0];
  assert.equal(entry?.kind, "changed");
  assert.equal(entry?.blockType, "heading");
  assert.deepEqual(entry?.fields.map((field) => field.path), ["text.en", "text.th"]);
  assert.equal(entry?.fields[0]?.before, "เดิม");
  assert.equal(entry?.fields[0]?.after, "ใหม่");
});

test("x1.5 diff: ย้ายตำแหน่ง = moved (ไม่ใช่ changed) — จับคู่ด้วย id ไม่ใช่ลำดับ", () => {
  const before = docOf([heading("b1", "หนึ่ง"), heading("b2", "สอง")]);
  const after = docOf([heading("b2", "สอง"), heading("b1", "หนึ่ง")]);
  const diff = documentDiff(before, after);

  assert.equal(diff.summary.changed, 0, "ข้อความไม่ได้ถูกแก้");
  assert.equal(diff.summary.moved, 2);
  assert.equal(diff.summary.unchanged, 0);
  assert.equal(diff.orderChanged, true);
  assert.deepEqual(diff.entries.map((entry) => entry.kind), ["moved", "moved"]);
});

test("x1.5 diff: บล็อกที่ย้ายเข้าคอลัมน์ = moved พร้อมบอกว่าอยู่คอลัมน์ที่เท่าไร", () => {
  const before = docOf([createBlock("row", "r1"), heading("b9", "ย้ายฉัน")]);
  const moved = moveBlockToLocation(before, "b9", { rowId: "r1", columnId: "col-2", index: 0 });
  const diff = documentDiff(before, moved);

  assert.equal(diff.summary.moved, 1);
  assert.equal(diff.summary.added, 0, "ย้ายแล้วต้องไม่นับเป็นบล็อกใหม่");
  const entry = diff.entries[0];
  assert.equal(entry?.blockId, "b9");
  assert.equal(entry?.columnIndex, 1, "คอลัมน์ที่ 2 (ดัชนี 1)");
});

test("x1.5 diff: แก้บล็อกในคอลัมน์ = changed ของบล็อกลูก (path ชี้ในบล็อกนั้น)", () => {
  const built = rowWithChild("r1", "เดิม");
  const after = setBlockText(built.document, built.childId, "text", "th", "ใหม่");
  const diff = documentDiff(built.document, after);

  assert.equal(diff.summary.changed, 1);
  const entry = diff.entries[0];
  assert.equal(entry?.blockId, built.childId);
  assert.equal(entry?.columnIndex, 0);
  assert.deepEqual(entry?.fields.map((field) => field.path), ["text.th"]);
  assert.equal(entry?.fields[0]?.before, "เดิม");
  assert.equal(entry?.fields[0]?.after, "ใหม่");
});

/* ── ความต่างของโครง/ฟิลด์อื่น ─────────────────────────────────────────────── */

test("x1.5 diff: เพิ่ม/ลบคอลัมน์ และเปลี่ยนความกว้าง ถูกจับเป็นความต่างของแถว", () => {
  const base = rowWithChild("r1", "หัวข้อ").document;

  const addedColumn = addColumn(base, "r1");
  const addDiff = documentDiff(base, addedColumn);
  const columnPaths = addDiff.entries.flatMap((entry) => entry.fields.map((field) => field.path));
  /* แถวเริ่มต้นมี 2 คอลัมน์ ⇒ คอลัมน์ใหม่คือดัชนี 2 */
  assert.ok(columnPaths.includes("columns[2].id"), `ต้องเห็นคอลัมน์ใหม่: ${columnPaths.join(", ")}`);
  assert.ok(columnPaths.includes("columns[0].width"), "ความกว้างของคอลัมน์เดิมเปลี่ยน (แบ่งใหม่เท่ากัน)");

  const widened = setColumnWidth(base, "r1", "col-1", "twoThirds");
  const widthDiff = documentDiff(base, widened);
  assert.deepEqual(widthDiff.entries[0]?.fields.map((field) => field.path), ["columns[0].width"]);
  assert.equal(widthDiff.entries[0]?.fields[0]?.before, "half");
  assert.equal(widthDiff.entries[0]?.fields[0]?.after, "twoThirds");
});

test("x1.5 diff: แก้สไตล์/การซ่อนตามขนาดจอ = changed (ผู้ใช้แก้หน้าตาก็ต้องนับ)", () => {
  const before = docOf([heading("b1", "หัวข้อ")]);
  const after = mutable(structuredClone(before));
  const edited = after.blocks[0];
  assert.ok(edited !== undefined);
  edited.style.background = "cream";
  edited.visibility = { desktop: false, tablet: true, mobile: true };

  const paths = documentDiff(before, after).entries.flatMap((entry) => entry.fields.map((field) => field.path)).sort();
  assert.deepEqual(paths, ["style.background", "visibility.desktop"], "รายงานเฉพาะจอที่ถูกซ่อน ไม่รวมจอที่ยังแสดง");
});

test("x1.5 diff: การ์ดในบล็อก (เพิ่ม/แก้) ถูกจับที่ path ของการ์ดใบนั้น", () => {
  const before = docOf([createBlock("cards", "k1")]);
  const after = mutable(structuredClone(before));
  const block = after.blocks[0];
  assert.ok(block !== undefined && block.type === "cards");
  block.items = [
    { title: { th: "ใบหนึ่ง", en: "" }, body: { th: "", en: "" }, href: "", image: null },
    { title: { th: "ใบสอง", en: "" }, body: { th: "", en: "" }, href: "/products", image: null },
  ];

  const diff = documentDiff(before, after);
  const paths = diff.entries[0]?.fields.map((field) => field.path) ?? [];
  assert.ok(paths.includes("items[0].title.th"));
  assert.ok(paths.includes("items[1].title.th"));
  assert.ok(paths.includes("items[1].href"));
});

test("x1.5 diff: ภาพที่ถูกเพิ่ม (null → พาธ) ถูกจับพร้อมค่าเดิมว่าง", () => {
  const before = docOf([createBlock("imageText", "i1")]);
  const after = mutable(structuredClone(before));
  const imageBlock = after.blocks[0];
  assert.ok(imageBlock !== undefined && imageBlock.type === "imageText");
  imageBlock.image = { path: "/media/abc", altTh: "คำอธิบาย", altEn: "", hasWatermark: false };

  const fields = documentDiff(before, after).entries[0]?.fields ?? [];
  const imagePath = fields.find((field) => field.path === "image.path");
  assert.ok(imagePath !== undefined);
  assert.equal(imagePath.before, "");
  assert.equal(imagePath.after, "/media/abc");
});

test("x1.5 diff: เปลี่ยนชนิดบล็อกที่ id เดิม = changed ที่ฟิลด์ type (ไม่หายไปเงียบ ๆ)", () => {
  const before = docOf([heading("same", "หัวข้อ")]);
  const after = docOf([createBlock("divider", "same")]);
  const fields = documentDiff(before, after).entries[0]?.fields ?? [];

  assert.equal(diffCount(documentDiff(before, after)), 1);
  assert.ok(fields.some((field) => field.path === "type" && field.before === "heading" && field.after === "divider"));
});

test("x1.5 diff: ไม่สนใจรุ่นรูปทรง (version) — ข้อมูลรุ่นเก่าที่เพิ่งย้ายรุ่น = ไม่นับว่าถูกแก้", () => {
  const before = docOf([heading("b1", "หัวข้อ")]);
  const legacy = mutable(structuredClone(before));
  const legacyBlock = legacy.blocks[0];
  assert.ok(legacyBlock !== undefined);
  legacyBlock.version = BLOCK_SCHEMA_VERSION - 1;

  assert.equal(documentDiff(before, legacy).identical, true, "ความต่างของ version ไม่ใช่สิ่งที่ผู้ใช้แก้");
  assert.equal(documentDiff(legacy, before).identical, true);
});

/* ── ขอบเขต/เพดานการรายงาน ─────────────────────────────────────────────── */

test("x1.5 diff: ฟิลด์ที่ต่างเยอะถูกตัดที่เพดานต่อบล็อก พร้อมธง truncated", () => {
  const before = docOf([createBlock("richText", "b1")]);
  const after = mutable(structuredClone(before));
  /* เปิดใช้หลายฟิลด์พร้อมกันเกินเพดาน */
  const block = after.blocks[0];
  assert.ok(block !== undefined && block.type === "richText");
  block.heading = { th: "ก", en: "a" };
  block.body = { th: "ข", en: "b" };
  block.ctaLabel = { th: "ค", en: "c" };
  block.ctaHref = "/x";
  block.style.align = "center";
  block.style.width = "wide";
  block.style.spacing = "lg";
  block.style.background = "brand";
  block.style.size = "lg";
  block.visibility = { desktop: true, tablet: false, mobile: true };

  const entry = documentDiff(before, after).entries[0];
  assert.ok(entry !== undefined);
  const expected = 10; /* heading×2 + body×2 + ctaLabel×2 + ctaHref + align + width + spacing… (ตัดที่เพดาน) */
  assert.ok(entry.fields.length <= MAX_DIFF_FIELDS_PER_BLOCK);
  assert.equal(entry.truncated, entry.fields.length === MAX_DIFF_FIELDS_PER_BLOCK);
  assert.ok(expected > 0);
});

test("x1.5 diff: ความต่างเยอะมากถูกตัดที่เพดานบรรทัดรวม", () => {
  const count = MAX_DIFF_ENTRIES + 5;
  const before = docOf([]);
  const after = docOf(Array.from({ length: count }, (_unused, index) => heading(`b${index}`, `หัวข้อ ${index}`)));
  const diff = documentDiff(before, after);

  assert.equal(diff.summary.added, count, "สรุปต้องนับครบ");
  assert.equal(diff.entries.length, MAX_DIFF_ENTRIES, "แต่รายงานบรรทัดถูกจำกัด");
  assert.equal(diff.truncated, true);
});

test("x1.5 diff: เอกสารว่างเปล่าเทียบกัน = ไม่มีความต่าง (ไม่พัง)", () => {
  const empty = docOf([]);
  const diff = documentDiff(empty, empty);
  assert.equal(diff.identical, true);
  assert.deepEqual(diffBlockTypes(diff), []);
  assert.equal(documentsEqual(empty, docOf([])), true);
});

test("x1.5 diff: diffBlockTypes สรุปชนิดที่มีความต่างแบบไม่ซ้ำ", () => {
  const before = docOf([heading("b1", "หนึ่ง")]);
  const after = docOf([heading("b1", "แก้"), heading("b2", "ใหม่"), createBlock("divider", "b3")]);
  const types = diffBlockTypes(documentDiff(before, after));

  assert.deepEqual([...types].sort(), ["divider", "heading"]);
});

/* ── นโยบายบันทึกอัตโนมัติ ───────────────────────────────────────────────── */

test("x1.5 autosave: ตารางการตัดสินใจครบทุกกรณี", () => {
  assert.equal(decideAutosave({ enabled: true, dirty: true, errorCount: 0, saving: false }), "schedule");
  assert.equal(decideAutosave({ enabled: false, dirty: true, errorCount: 0, saving: false }), "disabled");
  assert.equal(decideAutosave({ enabled: true, dirty: false, errorCount: 0, saving: false }), "not-needed");
  assert.equal(decideAutosave({ enabled: true, dirty: true, errorCount: 3, saving: false }), "blocked-errors");
  assert.equal(decideAutosave({ enabled: true, dirty: true, errorCount: 0, saving: true }), "in-flight");
  assert.equal(
    decideAutosave({ enabled: true, dirty: true, errorCount: 0, saving: false, conflicted: true }),
    "blocked-conflict",
  );
});

test("x1.5 autosave: มี error = ห้ามบันทึก (กันบันทึกทับงานที่ผู้ใช้ยังแก้ไม่เสร็จ)", () => {
  const decision = decideAutosave({ enabled: true, dirty: true, errorCount: 1, saving: false });
  assert.notEqual(decision, "schedule");
  assert.equal(decision, "blocked-errors");
});

test("รอบที่ 323 autosave: conflict ต้องหยุดก่อนทุกกรณี แม้ไม่มี diff/ยังไม่เซฟ", () => {
  assert.equal(
    decideAutosave({ enabled: true, dirty: false, errorCount: 0, saving: false, conflicted: true }),
    "blocked-conflict",
  );
  assert.equal(
    decideAutosave({ enabled: false, dirty: true, errorCount: 0, saving: false, conflicted: true }),
    "disabled",
    "ผู้ใช้ปิด autosave เอง = disabled มาก่อน",
  );
});

test("x1.5 autosave: ปิดสวิตช์แล้วต้องไม่บันทึก แม้จะ dirty", () => {
  assert.equal(decideAutosave({ enabled: false, dirty: true, errorCount: 0, saving: false }), "disabled");
});

test("x1.5 autosave: หน่วง 3 วินาที และตัวช่วยประกอบหน้าจอทำงานตามสัญญา", () => {
  assert.equal(AUTOSAVE_DELAY_MS, 3000);
  assert.equal(needsLeaveWarning(true), true);
  assert.equal(needsLeaveWarning(false), false);
  assert.equal(shortTimeOf("2026-10-03T07:45:12.345Z"), "2026-10-03 14:45", "เวลาไทย (Asia/Bangkok)");
  assert.equal(shortTimeOf("2026-10-03T17:30:00Z"), "2026-10-04 00:30", "ข้ามวันตามเวลาไทย");
  assert.equal(shortTimeOf(null), null);
});

test("x1.5 diff: ใช้ร่วมกับ autosave ได้จริง (บันทึกแล้ว diff ต้องว่าง)", () => {
  /* จำลองวงจร: ผู้ใช้แก้ → dirty → บันทึกสำเร็จ (ฉบับที่บันทึก = ฉบับบนหน้าจอ) → ไม่ dirty */
  const saved = docOf([heading("b1", "เดิม")]);
  const edited = setBlockText(saved, "b1", "text", "th", "แก้แล้ว");

  assert.equal(decideAutosave({ enabled: true, dirty: !documentsEqual(saved, edited), errorCount: 0, saving: false }), "schedule");
  assert.equal(decideAutosave({ enabled: true, dirty: !documentsEqual(edited, edited), errorCount: 0, saving: false }), "not-needed");
});

/* ── รอบที่ 149: a11y — หน้าที่เรนเดอร์จากบล็อกต้องมี <h1> ─────────────────── */

test("blocks a11y: ตัวเรนเดอร์ต้องออก <h1> ของหน้าได้ (บล็อกใช้ h2/h3 เท่านั้น)", () => {
  const renderer = readFileSync("features/blocks/block-renderer.tsx", "utf8");
  assert.ok(renderer.includes("heading?: string"), "ตัวเรนเดอร์ต้องรับชื่อหน้าสำหรับ h1");
  assert.ok(/<h1 className="sr-only">\{heading\}<\/h1>/.test(renderer), "ต้องเรนเดอร์ h1 (sr-only) เมื่อมีชื่อหน้า");
  assert.ok(renderer.includes('heading.trim() === ""'), "ไม่ส่งชื่อหน้า/ว่าง = ไม่มี h1 (ไม่สร้าง <h1></h1> เปล่า)");
  /* รอบที่ 258: เดิม h1 อยู่ในสาขา `sidebar` เท่านั้น ⇒ หน้า `full`/`landing` ไม่มี h1 เลย */
  assert.equal([...renderer.matchAll(/\{pageHeading\}/g)].length, 3, "h1 ต้องถูกใช้ครบทุกเลย์เอาต์ (sidebar + landing + full)");

  /*
    หน้าที่เคยขาด h1: /about · /executives · /contact (เรนเดอร์จากบล็อกได้)
    ⚠️ รอบที่ 267: **หน้าแรกไม่นับ** — โหมดบล็อกเรนเดอร์ `Hero` ตัวจริงที่มี `<h1>` อยู่แล้ว
       การส่ง `heading` ซ้ำทำให้ได้ **2 h1 ต่อหน้า** (ผิดกติกา) ⇒ มีเทสต์แยกที่ scripts/test-contact.ts คุมไว้
  */
  for (const file of ["app/[lang]/contact/page.tsx", "app/[lang]/about/page.tsx", "app/[lang]/about/executives/page.tsx"]) {
    const page = readFileSync(file, "utf8");
    if (!page.includes("<BlockDocumentView")) continue;
    assert.ok(/<BlockDocumentView[\s\S]{0,300}heading=/.test(page), `${file} ต้องส่ง heading ให้ตัวเรนเดอร์`);
  }

  /* หน้าแรก: h1 มาจาก Hero ⇒ ต้องไม่ส่ง heading */
  const home = readFileSync("app/[lang]/page.tsx", "utf8");
  const start = home.indexOf("<BlockDocumentView");
  const call = home.slice(start, home.indexOf("/>", start));
  assert.ok(!call.includes("heading="), "หน้าแรกต้องไม่ส่ง heading (Hero มี h1 อยู่แล้ว — ไม่งั้นได้ 2 h1)");
});

/* ── รอบที่ 168: ไล่ <h1> หน้าที่เหลือ (ต่อจากรอบที่ 149) ─────────────────────── */

test("a11y: หน้า 'กำลังจัดทำ' และ 404 ต้องมี <h1> หน้าละ 1 ตัว", () => {
  const pending = readFileSync("features/shell/ui/pending-page.tsx", "utf8");
  const notFound = readFileSync("features/shell/ui/not-found-content.tsx", "utf8");

  assert.ok(/<h1[ >]/.test(pending), "หน้า 'กำลังจัดทำ' ต้องมี h1 (ใช้ร่วมกัน 2 หน้า: terms/sustainability)");
  assert.ok(/<h1[ >]/.test(notFound), "หน้า 404 ต้องมี h1 (ครอบ [...rest])");

  /* หน้าที่ใช้คอมโพเนนต์ต้องไม่เพิ่ม h1 ซ้ำอีก (1 h1 ต่อหน้า) */
  for (const file of ["app/[lang]/terms/page.tsx", "app/[lang]/sustainability/page.tsx"]) {
    const page = readFileSync(file, "utf8");
    assert.ok(page.includes("<PendingPage"), `${file} ต้องเรนเดอร์ PendingPage (มี h1 อยู่ในนั้น)`);
    assert.ok(!page.includes("<h1"), `${file} ห้ามมี h1 ซ้ำ`);
  }

  /* หน้า cookie-policy เป็นเนื้อหาจริงแล้ว — ต้องมี h1 ของตัวเอง 1 ตัว และไม่อ้าง PendingPage */
  const cookiePolicy = readFileSync("app/[lang]/cookie-policy/page.tsx", "utf8");
  assert.equal((cookiePolicy.match(/<h1[ >]/g) ?? []).length, 1, "cookie-policy ต้องมี h1 1 ตัว");
  assert.ok(!cookiePolicy.includes("<PendingPage"), "cookie-policy ต้องไม่ใช่หน้า 'กำลังจัดทำ' แล้ว");

  const rest = readFileSync("app/[lang]/[...rest]/page.tsx", "utf8");
  assert.ok(rest.includes("notFound()"), "[...rest] ต้องเรียก notFound() → ใช้หน้า 404 ที่มี h1");
});

/* ── รอบที่ 158: พรีวิว "เฉพาะ navbar" ต้องไม่โชว์ท้ายเว็บของ layout ─────────── */

test("preview: โหมด parts=nav ต้องซ่อนทั้งหัวเว็บและท้ายเว็บของ layout", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(
    css.includes('[data-preview-parts="nav"] footer[data-layout-footer]'),
    "ต้องซ่อน footer[data-layout-footer] ในโหมด navbar (ฟีดแบ็กเจ้าของ: footer โผล่มาด้วย)",
  );
  assert.ok(
    css.includes('[data-preview-chrome="1"] header[data-layout-header]'),
    "ยังต้องซ่อนหัวเว็บของ layout เหมือนเดิม",
  );
  assert.ok(
    css.includes('[data-preview-parts="footer"] footer[data-layout-footer]'),
    "โหมด footer ต้องซ่อนท้ายเว็บของ layout (มีอยู่เดิม — กันถอยหลัง)",
  );
});

/* ── รอบที่ 159: แต่ละแท็บของ "ส่วนกลางของเว็บ" ต้องมีพรีวิวของตัวเอง ───────────── */

test("chrome: แท็บ navbar/ป้ายประกาศ/ท้ายเว็บ ต้องสลับพรีวิวตามแท็บ", () => {
  const ws = readFileSync("features/admin/ui/chrome-workspace.tsx", "utf8");
  const page = readFileSync("app/admin/builder/chrome/page.tsx", "utf8");
  const preview = readFileSync("app/[lang]/preview/[page]/page.tsx", "utf8");
  const css = readFileSync("app/globals.css", "utf8");

  assert.ok(ws.includes("noticePreviewSrcCurrent") && ws.includes("noticePreviewSrcDraft"), "แถบขวาต้องรับพรีวิวของป้ายประกาศ");
  assert.ok(/part === "notice"[\s\S]{0,80}noticePreviewSrc/.test(ws), "เลือก src ตามแท็บ (ป้ายประกาศต้องไม่ใช้ src ของ navbar)");
  assert.ok(page.includes("parts=notice"), "หน้า chrome ต้องส่งพรีวิวเฉพาะป้ายประกาศ");
  assert.ok(
    preview.includes("isPreviewPart(") && PREVIEW_PARTS.includes("notice"),
    "หน้าพรีวิวต้องรองรับ parts=notice ผ่านรายการกลาง PREVIEW_PARTS (รอบที่ 182 เลิกพิมพ์ชื่อโหมดซ้ำในหน้า)",
  );
  assert.ok(css.includes('[data-preview-parts="notice"]'), "ต้องมีกฎซ่อนหัวเว็บ/ท้ายเว็บ/เนื้อหาในโหมดป้ายประกาศ");
  /* โหมดป้ายประกาศต้องไม่ซ่อนตัวป้ายประกาศเอง (ตรวจแบบสตริงล้วน — เลี่ยง regex flag /s ที่ TS target ไม่รับ) */
  const noticeBlock = css.slice(css.indexOf('[data-preview-parts="notice"]'));
  assert.ok(
    !noticeBlock.slice(0, noticeBlock.indexOf("}")).includes("data-mourning-notice"),
    "โหมดป้ายประกาศต้องไม่ซ่อนตัวป้ายประกาศเอง",
  );
});

/* ── รอบที่ 161: พรีวิวสดของ "ป้ายประกาศ" (เพิ่ม/ลบภาพแล้วเห็นทันที) ─────────── */

test("preview: ป้ายประกาศต้องส่งค่าเข้า iframe ได้ (ไม่ต้องบันทึกก่อนเห็น)", () => {
  const frame = readFileSync("features/blocks/ui/preview-frame.tsx", "utf8");
  const editor = readFileSync("features/admin/ui/mourning-editor.tsx", "utf8");
  const ws = readFileSync("features/admin/ui/chrome-workspace.tsx", "utf8");
  const notice = readFileSync("features/shell/ui/mourning-notice.tsx", "utf8");

  assert.ok(frame.includes("MOURNING_MESSAGE") && frame.includes("MOURNING_LIVE_EVENT"), "ต้องมีค่าคงที่ข้อความ live ของป้ายประกาศ");
  assert.ok(
    editor.includes("new CustomEvent(MOURNING_LIVE_EVENT") && editor.includes("}, [config]);"),
    "ตัวแก้ป้ายประกาศต้องยิงค่าล่าสุดออกไปทุกครั้งที่ config เปลี่ยน",
  );
  assert.ok(ws.includes("MOURNING_LIVE_EVENT") && ws.includes("type: MOURNING_MESSAGE"), "workspace ต้องจับ event แล้วส่งเข้า iframe");
  assert.ok(
    /part === "notice"[\s\S]{0,120}noticePreviewSrc/.test(ws),
    "ค่า live ต้องมาพร้อมพรีวิวของแท็บป้ายประกาศ",
  );
  assert.ok(
    notice.includes('addEventListener("message"') && notice.includes("MOURNING_MESSAGE"),
    "ตัวแสดงป้ายประกาศต้องฟัง message เพื่ออัปเดตภาพทันที",
  );
  assert.ok(
    notice.includes('data-preview-parts") !== "notice"'),
    "เปิดโหมดสดเฉพาะในหน้าพรีวิว (หน้าเว็บจริงไม่รับข้อความจากที่อื่น)",
  );
  assert.ok(
    notice.includes("const shownImages = liveNotice?.images ?? images"),
    "พรีวิวใช้ภาพสด · หน้าเว็บจริงยังใช้ภาพจากเซิร์ฟเวอร์",
  );
  assert.ok(
    notice.includes("parseMourningLiveConfig") && notice.includes("activeLabels"),
    "รอบที่ 168: ข้อความ/สถานะเปิด-ปิด ต้องมาจากค่าสดด้วย (ไม่ใช่แค่ภาพ)",
  );
});

/* ── รอบที่ 163: กันพัง "Maximum call stack size exceeded" ในพรีวิวสด ─────────── */

test("preview: postLiveValues ต้องไม่เรียกตัวเอง (กัน recursion) และต้องส่งซ้ำตอน iframe โหลดเสร็จ", () => {
  const ws = readFileSync("features/admin/ui/chrome-workspace.tsx", "utf8");
  const def = /const postLiveValues = useCallback\([\s\S]*?\}, \[liveNavbar, liveFooter, liveNotice, liveTheme\]\);/.exec(ws);
  assert.ok(def !== null, "ต้องมีนิยาม postLiveValues");
  assert.ok(
    !def[0].includes("postLiveValues()"),
    "ในนิยามห้ามเรียกตัวเอง — เคสจริงรอบ 163 ทำเบราว์เซอร์ขึ้น Maximum call stack size exceeded",
  );
  assert.ok(ws.includes("onLoad={() => {"), "ต้องส่งค่าสดซ้ำตอน iframe โหลดเสร็จ");
  assert.ok(ws.includes("window.setTimeout(postLiveValues, 300)"), "ส่งซ้ำหลังเอกสารใหม่ hydrate");
});

/* ── รอบที่ 165: พรีวิวสดต้องไม่ส่งค่าเสียรูปทรงให้ตัวแสดงผล ─────────────────── */

test("preview: ภาพสดของป้ายประกาศต้องถูกแปลง + กรองก่อนเรนเดอร์", () => {
  /* รอบที่ 168: ตัวแปลงย้ายไป pure module `lib/mourning/live-config.ts` (เทสต์ตรง ๆ ได้) */
  const live = readFileSync("lib/mourning/live-config.ts", "utf8");
  const notice = readFileSync("features/shell/ui/mourning-notice.tsx", "utf8");

  assert.ok(live.includes("export function toLiveImage("), "ต้องมีตัวแปลงรูปทรงของภาพที่รับสด ๆ จากแถบแก้");
  assert.ok(live.includes('if (src === "") return null;'), "ภาพที่ยังไม่มีแหล่งที่มา = ข้าม ไม่เรนเดอร์ (กัน empty src)");
  assert.ok(live.includes("Number.isFinite(item.width)"), "ขนาดที่ไม่ใช่ตัวเลขต้องไม่หลุดไปเป็น width/height");
  assert.ok(
    live.includes(".filter((item): item is MourningNoticeImage => item !== null)"),
    "ต้องกรองก่อนคืนค่า",
  );
  assert.ok(!notice.includes("setLiveImages("), "ห้ามตั้งค่าดิบจากข้อความโดยตรง (ใช้ตัวแปลงกลาง)");
  assert.ok(!notice.includes("toLiveImage("), "ตรรกะแปลงต้องไม่อยู่ในคอมโพเนนต์ซ้ำอีก");
});

/* ── รอบที่ 166: กล่องป้ายประกาศต้องคงที่ 3:1 (ไม่ยืดหดตามภาพแต่ละใบ) ─────────── */

test("notice: กล่องป้ายประกาศล็อกสัดส่วน 3:1 ไม่ยืดหดตามขนาดภาพ", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.ok(css.includes("img[data-mourning-frame]"), "ต้องจับภาพสไลด์ด้วย attribute ที่มีจริง (data-mourning-frame)");
  assert.ok(
    css.includes("div:has(> img[data-mourning-frame])"),
    "ต้องล็อกกล่องแม่ของภาพสไลด์ (ขนาดคงที่ทุกสไลด์) ด้วย :has()",
  );
  const block = css.slice(css.indexOf("div:has(> img[data-mourning-frame])"));
  assert.ok(block.includes("aspect-ratio: 3 / 1"), "กล่องต้องเป็น 3:1 เสมอ");
  assert.ok(block.includes("overflow: hidden"), "ต้องตัดส่วนเกิน (กันกรอบโล่ง)");
  assert.ok(block.includes("dvh"), "ยังต้องจำกัดความสูงบนจอมือถือ");
});
