import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { codeOf, stripComments } from "./source-scan.ts";

import { EN_HERO_SRC, HERO_SLIDES, heroSlidesForLocale, managedHeroSlideViews } from "@/features/home/slides";
import { en as messagesEn } from "@/lib/i18n/messages/en";
import { th as messagesTh } from "@/lib/i18n/messages/th";
import {
  MAX_HERO_PAGE_SLIDES,
  DEFAULT_HERO_ALT_TH,
  altFromFilename,
  clampFocus,
  clampZoom,
  DEFAULT_HERO_SETTING,
  HERO_CARD_BACKGROUNDS,
  HERO_EFFECTS,
  HERO_INTERVAL_MAX_MS,
  HERO_INTERVAL_MIN_MS,
  clampIntervalMs,
  EMPTY_HERO_SLIDE_DRAFT,
  fallbackHeroAltTh,
  focusFromObjectPosition,
  isHeroEffect,
  isHeroCardBackground,
  heroCardBackgroundClass,
  mediaIdFromPath,
  mergeHeroSlideDraft,
  parseHeroSetting,
  isLocalMediaPath,
  moveHeroPageSlide,
  parseHeroSlideInput,
  sortHeroPageSlides,
  type HeroPageSlide,
  type HeroSlideDraft,
} from "@/lib/hero/model";

/**
 * รอบที่ 184 · เฟส 1 ของโมดูล "สไลด์ & แคมเปญ" — ชั้นข้อมูล/โมเดล
 * ฟีดแบ็กเจ้าของ: *"แยกโมดูลจะจัดการง่ายกว่าไหม … จะมีการ์ดที่วางบนสไลด์ด้วย ที่ต้องทำพาเนลมาจัดการอัปเดตกิจกรรมหรือแคมเปญ"*
 * ⇒ เจ้าของเลือก "โมดูลแยก + เมนูใหม่" และเริ่มจาก "ย้าย 3 ภาพเดิมขึ้นก่อน"
 */

function slide(id: string, sortOrder: number): HeroPageSlide {
  return { id, sortOrder, mediaPath: `/slide/${id}.jpg`, altTh: `ภาพ ${id}`, altEn: "", focusX: 50, focusY: 50, zoom: 1, isActive: true };
}

test("hero module: ตรวจค่าที่รับจากฟอร์ม (พาธในเว็บ · alt ไทยบังคับ · บีบช่วงค่า)", () => {
  const good = parseHeroSlideInput({
    mediaPath: "  /slide/flavours-banner.jpg ",
    altTh: " ป้ายรสชาติ ",
    altEn: "",
    focusX: 500,
    focusY: -20,
    zoom: 9,
  });
  assert.equal(good.ok, true);
  assert.equal(good.ok ? good.value.mediaPath : "", "/slide/flavours-banner.jpg", "ตัดช่องว่างหัวท้าย");
  assert.equal(good.ok ? good.value.altTh : "", "ป้ายรสชาติ");
  assert.equal(good.ok ? good.value.focusX : -1, 100, "ค่าเกินถูกบีบ");
  assert.equal(good.ok ? good.value.focusY : -1, 0, "ค่าติดลบถูกบีบ");
  assert.equal(good.ok ? good.value.zoom : -1, 2, "ซูมเกินถูกบีบ");

  /* ภาพต้องเป็นพาธในเว็บ (ห้าม URL เต็ม — มติ D9) */
  for (const bad of ["", "   ", "https://example.com/a.jpg", "//cdn.example.com/a.jpg", "media/a.jpg"]) {
    const outcome = parseHeroSlideInput({ mediaPath: bad, altTh: "ก" });
    assert.equal(outcome.ok, false, `"${bad}" ต้องไม่ผ่าน`);
  }
  assert.equal(isLocalMediaPath("/media/abc123"), true);
  assert.equal(isLocalMediaPath("/slide/x.jpg"), true);

  /* alt ไทยบังคับ · อังกฤษไม่บังคับแต่ต้องไม่เดี่ยว */
  const noAlt = parseHeroSlideInput({ mediaPath: "/slide/x.jpg", altTh: "  " });
  assert.equal(noAlt.ok, false);
  assert.ok(!noAlt.ok && noAlt.problems.some((problem) => problem.includes("altTh")));

  /* ค่าที่ไม่ใช่ตัวเลข = ค่ากลาง (ไม่ระเบิด) และ isActive ไม่ส่งมา = เปิด */
  const sloppy = parseHeroSlideInput({ mediaPath: "/slide/x.jpg", altTh: "ก", focusX: "กลาง", zoom: null });
  assert.equal(sloppy.ok, true);
  assert.equal(sloppy.ok ? sloppy.value.focusX : -1, 50);
  assert.equal(sloppy.ok ? sloppy.value.zoom : -1, 1);
  assert.equal(sloppy.ok ? sloppy.value.isActive : false, true);
  assert.equal(parseHeroSlideInput({ mediaPath: "/slide/x.jpg", altTh: "ก", isActive: false }).ok && true, true);
  assert.equal(clampFocus(Number.NaN), 50);
  assert.equal(clampZoom(Number.POSITIVE_INFINITY), 1);
  assert.ok(MAX_HERO_PAGE_SLIDES >= 2 && MAX_HERO_PAGE_SLIDES <= 10, "เพดานสไลด์ต้องสมเหตุสมผล");
});

test("hero module (2026-11-10): แก้คำอธิบายภาพในช่องภาพต้องไม่ล้างพาธภาพ", () => {
  const base: HeroSlideDraft = { path: "/media/slide-1", altTh: "ภาพเดิม", altEn: "old alt" };

  /* happy path — ImageDrop ส่งมาเฉพาะ altTh เมื่อผู้ใช้พิมพ์คำอธิบาย ⇒ พาธ/อังกฤษต้องคงเดิม */
  assert.deepEqual(mergeHeroSlideDraft(base, { altTh: "ภาพใหม่" }), {
    path: "/media/slide-1",
    altTh: "ภาพใหม่",
    altEn: "old alt",
  });
  assert.deepEqual(mergeHeroSlideDraft(base, { altEn: "new alt" }).path, "/media/slide-1", "แก้ alt อังกฤษก็ต้องไม่ล้างภาพ");

  /* เปลี่ยนภาพจริง = พาธใหม่ทับของเดิม พร้อม alt ที่ส่งมาด้วย */
  assert.deepEqual(mergeHeroSlideDraft(base, { path: "/media/slide-2", altTh: "ภาพที่สอง", altEn: "" }), {
    path: "/media/slide-2",
    altTh: "ภาพที่สอง",
    altEn: "",
  });

  /* edge — กด "ลบภาพ" ส่ง path: "" มาชัด ๆ ⇒ ต้องล้างจริง (ไม่ใช่คืนค่าเดิม) */
  assert.deepEqual(mergeHeroSlideDraft(base, { path: "", altTh: "", altEn: "" }), EMPTY_HERO_SLIDE_DRAFT);

  /* edge — patch ที่ไม่มีฟิลด์ของฉบับร่าง (เช่น hasWatermark จาก ImageDrop) = ไม่เปลี่ยนอะไร */
  const unrelated: Partial<HeroSlideDraft> & { hasWatermark: boolean } = { hasWatermark: true };
  assert.deepEqual(mergeHeroSlideDraft(base, unrelated), base);

  /* กันถอยหลัง: หน้าจอต้องใช้ตัวช่วยนี้ ไม่ใช่เขียน path fallback เป็นค่าว่างเอง */
  const manager = readFileSync("features/admin/ui/hero-slide-manager.tsx", "utf8");
  assert.ok(manager.includes("mergeHeroSlideDraft"), "หน้าจอจัดการสไลด์ต้องใช้ mergeHeroSlideDraft");
  assert.ok(!manager.includes('path: next.path ?? ""'), "ห้ามล้างพาธเมื่อ patch ไม่ได้ส่ง path มา");
});

test("hero module (2026-11-10): คำอธิบายภาพ TH/EN มีช่องเดียว — อยู่ในฟอร์มบันทึก", () => {
  const manager = readFileSync("features/admin/ui/hero-slide-manager.tsx", "utf8");
  const imageDropAt = manager.indexOf("<ImageDrop");
  const saveFormAt = manager.indexOf("<form action={saveHeroSlideAction}");

  assert.ok(imageDropAt > 0 && saveFormAt > imageDropAt, "ต้องมีช่องภาพก่อนฟอร์มบันทึก (ไม่ซ้อนฟอร์ม)");

  /* ImageDrop ต้องไม่แสดงช่อง alt ของตัวเองซ้ำกับฟอร์มบันทึก */
  const imageDropBlock = manager.slice(imageDropAt, saveFormAt);
  assert.ok(imageDropBlock.includes("showAltFields={false}"), "ช่องภาพต้องปิดช่อง alt ภายใน");

  /* ชุดที่เหลือต้องเป็นช่องในฟอร์มบันทึก และผูกกับฉบับร่าง (ค่าที่แก้จึงถูกส่งตอนกดบันทึก) */
  const saveFormBlock = manager.slice(saveFormAt, manager.indexOf("</form>", saveFormAt));
  assert.ok(saveFormBlock.includes('name="altTh"'), "alt ไทยต้องอยู่ในฟอร์มบันทึก");
  assert.ok(saveFormBlock.includes('name="altEn"'), "alt อังกฤษต้องอยู่ในฟอร์มบันทึก");
  assert.ok(saveFormBlock.includes("value={draft.altTh}") && saveFormBlock.includes("value={draft.altEn}"));

  /* กันช่องซ้ำกลับมา: ทั้งไฟล์ต้องมีช่อง alt ไทย/อังกฤษ อย่างละจุดเท่านั้น */
  assert.equal((manager.match(/name="altTh"/g) ?? []).length, 1, "alt ไทยต้องมีจุดกรอกเดียว");
  assert.equal((manager.match(/name="altEn"/g) ?? []).length, 1, "alt อังกฤษต้องมีจุดกรอกเดียว");
});

test("hero module (2026-11-10): alt ว่างได้ — เติมชื่อไฟล์เป็นคำอธิบายสำรอง", () => {
  assert.equal(altFromFilename("promo-summer.webp"), "promo-summer", "ตัดนามสกุล");
  assert.equal(altFromFilename("folder/hero.JPG"), "hero", "ตัดโฟลเดอร์ + นามสกุลตัวพิมพ์ใหญ่");
  assert.equal(altFromFilename("ไม่มีนามสกุล"), "ไม่มีนามสกุล");
  assert.equal(altFromFilename(""), "");

  assert.equal(mediaIdFromPath("/media/AbC_123-xyz"), "AbC_123-xyz");
  assert.equal(mediaIdFromPath("/media/AbC_123-xyz?x=1"), "", "พาธที่มี query ไม่ใช่ id ของคลัง");
  assert.equal(mediaIdFromPath("/slide/hero.jpg"), "");

  /* happy path: ภาพในคลังใช้ชื่อไฟล์จริง · ไม่พบชื่อไฟล์ = ชื่อกลาง · ไฟล์ในโปรเจกต์ = ชื่อไฟล์จากพาธ */
  assert.equal(fallbackHeroAltTh("/media/AbC_123", "summer sale.png"), "summer sale");
  assert.equal(fallbackHeroAltTh("/media/AbC_123", null), DEFAULT_HERO_ALT_TH);
  assert.equal(fallbackHeroAltTh("/slide/hero.jpg"), "hero");
  assert.equal(fallbackHeroAltTh(""), "", "ไม่มีภาพ = ไม่ต้องมี alt");

  const actions = readFileSync("app/admin/hero/actions.ts", "utf8");
  assert.ok(actions.includes("resolveHeroAltTh"), "action ต้องเติม alt สำรองก่อนบันทึก");
  assert.ok(actions.includes("findMediaFilename"), "ภาพในคลังต้องอ่านชื่อไฟล์จริง");
  assert.ok(!actions.includes('if (altTh === "" && mediaPath !== "") return;'), "ห้ามปฏิเสธ alt ว่างแบบเงียบ");

  const manager = readFileSync("features/admin/ui/hero-slide-manager.tsx", "utf8");
  assert.ok(manager.includes("heroAdminAltOptionalHint"), "หน้าจอต้องบอกว่าเว้นว่างได้");

  for (const locale of ["th", "en"]) {
    const area = readFileSync(`lib/i18n/messages/areas/${locale}/adminHero.ts`, "utf8");
    assert.ok(area.includes("heroAdminAltOptionalHint"), `พจนานุกรม ${locale} ต้องมีคำอธิบายว่าเว้นว่างได้`);
  }
});

test("hero module: เรียงลำดับ/ย้ายสไลด์ได้ และผลนิ่งเมื่อลำดับเท่ากัน", () => {
  const slides = [slide("b", 2), slide("a", 1), slide("c", 1)];
  assert.deepEqual(sortHeroPageSlides(slides).map((item) => item.id), ["a", "c", "b"], "ลำดับเท่ากันใช้ id ให้ผลนิ่ง");

  /* อาร์เรย์ตั้งต้น = [b, a, c] ⇒ ย้าย a ขึ้น = สลับกับ b */
  const moved = moveHeroPageSlide(slides, "a", -1);
  assert.deepEqual(moved.map((item) => item.id), ["a", "b", "c"], "ย้ายขึ้นหนึ่งช่อง");
  assert.deepEqual(moveHeroPageSlide(slides, "b", -1), slides, "ใบแรกย้ายขึ้นไม่ได้ (คืนค่าเดิม)");
  assert.deepEqual(moveHeroPageSlide(slides, "c", 1), slides, "ใบสุดท้ายย้ายลงไม่ได้ (คืนค่าเดิม)");
  assert.deepEqual(moveHeroPageSlide(slides, "ไม่มีอยู่", -1), slides, "id ที่ไม่มี = ไม่ทำอะไร");
  assert.deepEqual(sortHeroPageSlides([]), []);
});

test("hero module: migration 0027 + สคีมา ตรงกัน (ตาราง/คอลัมน์/ดัชนี/ตรวจช่วงค่า)", () => {
  const migration = readFileSync("db/migrations/0027-hero-slides.sql", "utf8");
  const schema = readFileSync("db/schema.sql", "utf8");

  for (const piece of [
    "create table if not exists hero_slide",
    "media_path",
    "alt_th",
    "focus_x",
    "zoom numeric(4, 2)",
    "is_active",
    "deleted_at",
    "deleted_by",
    "create index if not exists hero_slide_order_idx",
  ]) {
    assert.ok(migration.includes(piece), `migration ต้องมี ${piece}`);
  }
  /* รันซ้ำได้ (idempotent) — ด่าน check:migrations บังคับอยู่แล้ว ที่นี่กันถอยหลัง */
  assert.ok(!/drop table/i.test(migration), "ห้าม drop table ในไฟล์ migration");
  assert.ok(migration.includes("check (focus_x between 0 and 100)"), "ต้องมีการตรวจช่วงจุดโฟกัส");
  assert.ok(migration.includes("check (zoom between 1 and 2)"), "ต้องมีการตรวจช่วงซูม");
  assert.ok(schema.includes("create table if not exists hero_slide"), "schema.sql (เอกสาร) ต้องมีตารางนี้ด้วย");
  assert.ok(/migration 0027/.test(schema), "schema.sql ต้องบอกว่ารอบไหนสร้างตารางนี้");
});

test("hero module: แปลง object-position เดิม → จุดโฟกัส (ใช้ตอนย้ายสไลด์ขึ้นฐานข้อมูล)", () => {
  assert.deepEqual(focusFromObjectPosition("center center"), { x: 50, y: 50 });
  assert.deepEqual(focusFromObjectPosition("center 35%"), { x: 50, y: 35 }, "ค่าจริงของภาพงานฉลอง/ภาพเปิดตัว 3 รส");
  assert.deepEqual(focusFromObjectPosition("20% 35%"), { x: 20, y: 35 });
  assert.deepEqual(focusFromObjectPosition("left top"), { x: 0, y: 0 });
  assert.deepEqual(focusFromObjectPosition("right bottom"), { x: 100, y: 100 });
  assert.deepEqual(focusFromObjectPosition("50%"), { x: 50, y: 50 }, "ให้ค่าเดียว = แกน x");
  assert.deepEqual(focusFromObjectPosition(""), { x: 50, y: 50 }, "ว่าง = กลางภาพ");
  assert.deepEqual(focusFromObjectPosition("ไม่รู้จัก"), { x: 50, y: 50 }, "อ่านไม่ได้ = กลางภาพ (ไม่เดา)");
  assert.deepEqual(focusFromObjectPosition("150% -5%"), { x: 100, y: 0 }, "บีบให้อยู่ในช่วง 0–100");

  /* สคริปต์นำเข้าต้องไม่ทับลำดับที่คนจัดไว้ + ต้องมีโหมดดูผล */
  const script = readFileSync("scripts/import-hero-slides.ts", "utf8");
  assert.ok(script.includes("preserveOrder: true"), "ตัวนำเข้าต้องคง sort_order เดิม (บทเรียนรอบ 140)");
  assert.ok(script.includes("--dry-run"), "ต้องมีโหมดดูผลอย่างเดียว");
  assert.ok(!/\bdelete\b/i.test(stripComments(script)), "ตัวนำเข้าต้องไม่ลบข้อมูล");
});

test("hero module: ชั้นอ่านฝั่งเว็บต้อง fallback ปลอดภัย (ไม่มี DB/ตารางหาย = คืน [] ไม่ throw)", () => {
  const repository = readFileSync("lib/hero/repository.ts", "utf8");
  assert.ok(repository.includes("PUBLIC_HERO_CONDITION"), "ต้องมีเงื่อนไขกลางของฝั่งเว็บ");
  assert.ok(repository.includes("deleted_at is null and is_active"), "เงื่อนไขต้องกันทั้งของในถังและของที่ปิดไว้");
  assert.ok(repository.includes("if (!isDatabaseConfigured()) return [];"), "ไม่มี DB = คืนรายการว่างทันที");
  assert.ok(repository.includes("await readQuery<"), "ฝั่งเว็บต้องอ่านผ่านประตูอ่านอย่างเดียว (readQuery)");
  assert.ok(/catch \{[\s\S]{0,120}return \[\];/.test(repository), "อ่านพังต้องกลืนแล้วคืนรายการว่าง (หน้าเว็บห้ามพังเพราะ DB)");
  assert.ok(repository.includes("listHeroPageSlidesForAdmin"), "หลังบ้านใช้ getPool (สิทธิ์เต็ม) แยกจากฝั่งเว็บ");
});

test("hero module: ต่อสายหน้าแรก — สไลด์จากฐานข้อมูล + ถอยไปเทมเพลตเมื่อว่าง", () => {
  /* ตัวแปลง (ตรรกะล้วน) */
  const rows = [
    { id: "flavours", sortOrder: 10, mediaPath: "/slide/a.jpg", altTh: "ไทย ก", altEn: "EN A", focusX: 50, focusY: 50, zoom: 1, isActive: true },
    { id: "event", sortOrder: 20, mediaPath: "/slide/b.jpg", altTh: "ไทย ข", altEn: "", focusX: 0, focusY: 100, zoom: 1.5, isActive: true },
  ];
  const th = managedHeroSlideViews(rows, "th");
  assert.equal(th.length, 2);
  assert.deepEqual(th[0], { id: "flavours", src: "/slide/a.jpg", alt: "ไทย ก", objectPosition: "50% 50%" });
  assert.equal(managedHeroSlideViews(rows, "en")[0]?.alt, "EN A", "อังกฤษมีค่า = ใช้ค่าอังกฤษ");
  assert.equal(managedHeroSlideViews(rows, "en")[1]?.alt, "ไทย ข", "อังกฤษว่าง = ถอยไปใช้ไทย");
  assert.equal(th[1]?.objectPosition, "0% 100%", "จุดโฟกัสกลายเป็น object-position");
  assert.equal(th[0]?.reviewStatus, undefined, "สไลด์จากหลังบ้านต้องไม่มีป้าย 'รออนุมัติ'");
  assert.deepEqual(managedHeroSlideViews([], "th"), [], "ไม่มีข้อมูล = รายการว่าง (หน้าแรกถอยไปเทมเพลต)");

  /* หน้าแรกต้องถอยไปเทมเพลตเสมอเมื่อไม่มีสไลด์จากหลังบ้าน */
  const hero = readFileSync("features/home/ui/hero.tsx", "utf8");
  assert.ok(hero.includes("dbSlides = []"), "ต้องมีค่าเริ่มต้นเป็นรายการว่าง");
  assert.ok(
    hero.includes("heroSlidesForLocale(locale, dbSlides, messages)"),
    "ต้องเลือกสไลด์ตามภาษาผ่านตัวช่วยกลาง (ไม่ใช้เทมเพลตไทยบนหน้า EN)",
  );
  assert.equal(
    /templateSlides|HERO_SLIDES\.map/.test(hero),
    false,
    "คอมโพเนนต์ต้องไม่ถอยไปสไลด์เทมเพลตเอง — ตรรกะรวมอยู่ใน heroSlidesForLocale",
  );

  const loader = readFileSync("features/home/home-hero-view.ts", "utf8");
  assert.ok(loader.includes("listHeroPageSlides(locale)"), "loader hero ต้องอ่านสไลด์จากชั้นข้อมูลของโมดูล");
  assert.ok(loader.includes("managedHeroSlideViews("), "loader hero ต้องแปลงวิวผ่านตัวช่วยกลาง");
  const page = readFileSync("app/[lang]/page.tsx", "utf8");
  assert.ok(page.includes("loadHomeHeroView("), "หน้าแรกต้องใช้ loader hero ตัวกลาง");
  assert.ok(page.includes("homeHero.slides"), "หน้าแรกต้องส่งสไลด์เข้า hero");
  assert.ok(page.includes("revalidate = 300"), "หน้าแรกยังต้องเป็น ISR 300 วิเหมือนเดิม");
});

test("heroSlidesForLocale: EN ไม่มีสไลด์ใน DB ต้องถอยไปภาพ EN — ห้ามใช้สไลด์เทมเพลตไทย", () => {
  const dbSlides = [
    { id: "hero-en", src: "/slide/en-hero.gif", alt: "EN banner", objectPosition: "50% 50%" },
  ];

  /* มีสไลด์ของภาษานั้น = ใช้ของหลังบ้านตามเดิม (ไม่คัดลอก/ไม่แปลงซ้ำ) */
  assert.equal(heroSlidesForLocale("en", dbSlides, messagesEn), dbSlides);

  /* ไม่มีสไลด์ใน DB: EN ต้องได้ภาพ EN หนึ่งใบ + alt อังกฤษ */
  const enFallback = heroSlidesForLocale("en", [], messagesEn);
  assert.equal(enFallback.length, 1, "ภาพ EN ค่าเริ่มต้นต้องมีใบเดียว");
  assert.equal(enFallback[0]?.src, EN_HERO_SRC);
  assert.equal(enFallback[0]?.alt, messagesEn.hero.slides.enHero.alt);
  assert.ok(enFallback[0]?.alt.trim() !== "", "alt ต้องไม่ว่าง (a11y)");
  assert.equal(enFallback[0]?.reviewStatus, undefined, "ภาพค่าเริ่มต้นไม่ใช่ภาพตัวอย่างที่ต้องติดป้าย");
  assert.ok(
    enFallback.every((slide) => HERO_SLIDES.every((thai) => slide.src !== thai.src)),
    "ห้ามถอยไปใช้ภาพใด ๆ ของชุดเทมเพลตไทย",
  );

  /* ไม่มีสไลด์ใน DB: TH ยังใช้เทมเพลตเดิมครบทุกใบ + alt ไทย */
  const thFallback = heroSlidesForLocale("th", [], messagesTh);
  assert.deepEqual(
    thFallback.map((slide) => slide.src),
    HERO_SLIDES.map((slide) => slide.src),
    "TH ต้องคงสไลด์เทมเพลตเดิม",
  );
  for (const slide of thFallback) assert.ok(slide.alt.trim() !== "", `${slide.id}: ต้องมี alt ไทย`);
});

test("hero module: หลังบ้าน — เมนูในไซด์บาร์ + หน้าจอ /admin/hero (สิทธิ์ · อ่านผ่านชั้นข้อมูล)", () => {
  const layout = readFileSync("app/admin/layout.tsx", "utf8");
  /*
    รอบที่ 242: หลังบ้านเหลือเมนูชุดเดียว = ไซด์บาร์ (ถอดแถบลิงก์ด้านบนที่ซ้ำออกตามคำสั่งเจ้าของ)
    ⇒ ตรวจแค่ลำดับในไซด์บาร์: "สไลด์ & แคมเปญ" ต้องอยู่ต่อจาก "ส่วนกลางของเว็บ"
  */
  assert.equal(layout.includes("chromeTitle"), false, "ต้องไม่มีเมนูลิงก์ด้านบนชุดที่สองแล้ว (รอบ 242)");
  const sidebarChrome = layout.indexOf("{ href: \"/admin/builder/chrome\", label: messages.admin.navChrome }");
  const sidebarHero = layout.indexOf("{ href: \"/admin/hero\", label: messages.admin.navHero }");
  assert.ok(sidebarChrome > 0 && sidebarHero > sidebarChrome, "ไซด์บาร์ต้องมีสไลด์ & แคมเปญ ต่อจากส่วนกลางของเว็บ");
  assert.ok(layout.includes('"/admin/hero"'), "เมนูต้องมี /admin/hero");
  assert.ok(layout.includes("sidebarPermission[item.href] ?? \"content\""), "เมนูต้องผูกสิทธิ์ (ค่าเริ่มต้น = content)");

  /* หน้าจอ: ตรวจสิทธิ์ + อ่านผ่านชั้นข้อมูล (ไม่ประกอบ SQL เองในหน้าจอ) */
  const page = codeOf("app/admin/hero/page.tsx");
  assert.ok(page.includes('requireAdminUser("content")'), "หน้าจอต้องตรวจสิทธิ์ก่อนอ่านข้อมูล");
  assert.ok(page.includes("listHeroPageSlidesForAdmin()"), "ต้องอ่านผ่านชั้นข้อมูลของโมดูล");
  assert.ok(page.includes("heroAdminNextStep"), "ต้องบอกผู้ใช้ว่าเฟสถัดไปทำอะไร (ไม่ให้เข้าใจว่าจบแล้ว)");

  /* คีย์พจนานุกรมครบสองภาษา */
  const th = readFileSync("lib/i18n/messages/areas/th/adminHero.ts", "utf8");
  const en = readFileSync("lib/i18n/messages/areas/en/adminHero.ts", "utf8");
  for (const key of ["navHero", "heroAdminTitle", "heroAdminIntro", "heroAdminCount", "heroAdminEmpty", "heroAdminActive", "heroAdminInactive", "heroAdminFocus", "heroAdminZoom", "heroAdminSeeSite", "heroAdminNextStep"]) {
    assert.ok(th.includes(`${key}:`), `พจนานุกรมไทยต้องมี ${key}`);
    assert.ok(en.includes(`${key}:`), `พจนานุกรมอังกฤษต้องมี ${key}`);
  }
});

test("hero module (เอฟเฟค): อ่านค่าตั้งค่าจากฐานข้อมูล/ฟอร์ม — บีบช่วงค่า ไม่โยน error", () => {
  assert.deepEqual(parseHeroSetting({ effect: "slide", intervalMs: 8000 }), {
    effect: "slide",
    intervalMs: 8000,
    prCardFrame: "auto",
    prCardBackground: "auto",
    showPrCard: true,
    showPrCardTablet: true,
    showPrCardMobile: true,
  });
  assert.deepEqual(parseHeroSetting({ effect: "zoom", interval_ms: 3000 }), {
    effect: "zoom",
    intervalMs: 3000,
    prCardFrame: "auto",
    prCardBackground: "auto",
    showPrCard: true,
    showPrCardTablet: true,
    showPrCardMobile: true,
  }, "รองรับชื่อคอลัมน์แบบ DB");
  assert.deepEqual(
    parseHeroSetting({ effect: "ไม่รู้จัก", intervalMs: 999999 }),
    {
      effect: "fade",
      intervalMs: HERO_INTERVAL_MAX_MS,
      prCardFrame: "auto",
      prCardBackground: "auto",
      showPrCard: true,
      showPrCardTablet: true,
      showPrCardMobile: true,
    },
    "ค่าเพี้ยน = ค่าเริ่มต้น + บีบเพดาน",
  );
  /* กรอบการ์ด PR (รอบที่ 208) — อ่านจากทั้งชื่อ camelCase และชื่อคอลัมน์ DB */
  assert.equal(parseHeroSetting({ pr_card_frame: "16:9" }).prCardFrame, "16:9");
  assert.equal(parseHeroSetting({ imageFrame: "1:1" }).prCardFrame, "1:1");
  assert.equal(parseHeroSetting({ pr_card_frame: "9:16" }).prCardFrame, "auto", "ค่าเพี้ยน = auto");
  assert.equal(parseHeroSetting({ pr_card_background: "palette-3" }).prCardBackground, "palette-3");
  assert.equal(parseHeroSetting({ prCardBackground: "palette-6" }).prCardBackground, "palette-6");
  assert.equal(parseHeroSetting({ pr_card_background: "url(#unsafe)" }).prCardBackground, "auto", "ค่าพื้นหลังที่ไม่รู้จัก = พื้นเดิม");
  assert.deepEqual(HERO_CARD_BACKGROUNDS, ["auto", "palette-1", "palette-2", "palette-3", "palette-4", "palette-5", "palette-6"]);
  assert.equal(isHeroCardBackground("palette-3"), true);
  assert.equal(isHeroCardBackground("url(#unsafe)"), false);
  assert.equal(heroCardBackgroundClass("auto"), "bg-surface/95");
  assert.equal(heroCardBackgroundClass("palette-3"), "site-theme-palette-3");
  assert.equal(parseHeroSetting({ show_pr_card: false }).showPrCard, false, "อ่านค่าปิดจากฐานข้อมูล");
  assert.equal(parseHeroSetting({ showPrCard: true }).showPrCard, true, "อ่านค่าที่เปิดจากโมเดล");
  assert.equal(parseHeroSetting({ show_pr_card: "invalid" }).showPrCard, true, "ค่าผิดรูปถอยไปเปิดเพื่อคงพฤติกรรมเดิม");
  assert.deepEqual(
    parseHeroSetting({ show_pr_card_tablet: false, show_pr_card_mobile: "false" }),
    { ...DEFAULT_HERO_SETTING, showPrCardTablet: false, showPrCardMobile: false },
    "อ่านค่าซ่อนแยกตาม breakpoint จากชื่อคอลัมน์ฐานข้อมูล",
  );
  assert.deepEqual(
    parseHeroSetting({ showPrCardTablet: "invalid", showPrCardMobile: true }),
    DEFAULT_HERO_SETTING,
    "ค่า breakpoint ที่ผิดรูปต้องคงค่าเริ่มต้นที่แสดง",
  );
  assert.deepEqual(parseHeroSetting(undefined), DEFAULT_HERO_SETTING);
  assert.equal(clampIntervalMs(500), HERO_INTERVAL_MIN_MS, "เร็วเกินถูกบีบ");
  assert.equal(clampIntervalMs("abc"), DEFAULT_HERO_SETTING.intervalMs);
  assert.ok(HERO_EFFECTS.includes("fade") && HERO_EFFECTS.includes("slide") && HERO_EFFECTS.includes("zoom") && HERO_EFFECTS.includes("none"));
  assert.equal(new Set(HERO_EFFECTS).size, HERO_EFFECTS.length, "เอฟเฟคต้องไม่ซ้ำ");
  assert.equal(isHeroEffect("fade"), true);
  assert.equal(isHeroEffect("FADE"), false, "ตัวพิมพ์ต้องตรงเป๊ะ");

  /* ต่อสายจริง: CSS มีทุกเอฟเฟค · ตัวเลื่อนรับค่า · หน้าแรกอ่านค่าจากชั้นข้อมูล */
  const css = readFileSync("app/globals.css", "utf8");
  for (const effect of HERO_EFFECTS) {
    assert.ok(css.includes(`[data-effect="${effect}"]`), `CSS ต้องมีเอฟเฟค ${effect}`);
  }
  assert.ok(/prefers-reduced-motion: reduce\)[\s\S]{0,200}\[data-hero-slide\] \{\s*transition: none/.test(css), "โหมดลดการเคลื่อนไหวต้องตัดภาพทันที");
  const slider = readFileSync("features/home/ui/hero-slider.tsx", "utf8");
  assert.ok(slider.includes("data-effect={effect}") && slider.includes("intervalMs"), "ตัวเลื่อนต้องรับเอฟเฟค/ความเร็วจากข้อมูล");
  const loader = readFileSync("features/home/home-hero-view.ts", "utf8");
  assert.ok(loader.includes("loadHeroSetting()"), "loader hero ต้องอ่านค่าตั้งค่าจากชั้นข้อมูล");
  const page = readFileSync("app/[lang]/page.tsx", "utf8");
  assert.ok(page.includes("heroSetting={homeHero.heroSetting}"), "หน้าแรกต้องส่งค่าตั้งค่าเข้า hero");
  const admin = readFileSync("app/admin/hero/page.tsx", "utf8");
  assert.ok(admin.includes("saveHeroSettingAction") && admin.includes("HERO_EFFECTS.map"), "จอหลังบ้านต้องมีฟอร์มเลือกเอฟเฟค");
  const actions = readFileSync("app/admin/hero/actions.ts", "utf8");
  assert.ok(actions.includes("saveHeroSettingAction") && actions.includes("parseHeroSetting"), "action ต้องตรวจค่าด้วยตัวช่วยกลาง");
});


test("hero module (ถังขยะ): ประตูอยู่ใน SQL + ลบถาวรต้องยืนยัน + จอมีปุ่มกู้คืน/ลบถาวร", () => {
  const repo = readFileSync("lib/hero/repository.ts", "utf8");
  assert.ok(/restoreHeroPageSlide[\s\S]{0,400}deleted_at is not null/.test(repo), "กู้คืนต้องทำได้เฉพาะของในถัง");
  assert.ok(/deleteHeroPageSlideForever[\s\S]{0,200}delete from hero_slide where id = \$1 and deleted_at is not null/.test(repo), "ลบถาวรต้องมีประตูใน SQL");
  assert.ok(repo.includes("listTrashedHeroPageSlides"), "ต้องมีตัวอ่านถังขยะสำหรับหลังบ้าน");

  /*
    ★ รอบที่ 197 — บั๊กจริง: `timestamptz` ของ Postgres กลับมาเป็น **Date** แต่ชั้นข้อมูลประกาศชนิดเป็น `string`
    ⇒ หน้าจอ `/admin/hero` พังทั้งหน้า (`iso.slice is not a function`) ⇒ ล็อกกติกาไว้ที่นี่
  */
  assert.ok(repo.includes("toIsoStamp(row.deleted_at)"), "ต้องแปลง deleted_at เป็น ISO string ที่ชั้นข้อมูล");
  assert.ok(!repo.includes("row.deleted_at ??") && !repo.includes("deletedAt: row.deleted_at"), "ห้ามส่งค่า deleted_at ดิบ (Date) ขึ้นหน้าจอ");
  assert.ok(repo.includes("readonly deleted_at: Date | string | null"), "ชนิดของแถวต้องบอกความจริงว่าเป็น Date ได้");
  assert.ok(
    /function toIsoStamp\(value: Date \| string \| null\)[\s\S]{0,220}Number\.isFinite\(ms\)/.test(repo),
    "ตัวแปลงต้องกันค่าวันที่เพี้ยน (คืนสตริงว่าง ไม่โยน error)",
  );

  const actions = readFileSync("app/admin/hero/actions.ts", "utf8");
  assert.ok(actions.includes("restoreHeroSlideAction") && actions.includes("deleteHeroSlideForeverAction"), "ต้องมี action กู้คืน/ลบถาวร");
  assert.ok(/deleteHeroSlideForeverAction[\s\S]{0,600}formData\.get\("confirm"\) !== "yes"/.test(actions), "ลบถาวรต้องบังคับยืนยันที่ฝั่งเซิร์ฟเวอร์");
  assert.ok(actions.includes('detail: "restore"') && actions.includes('detail: "purge"'), "ต้องมี audit ทั้งกู้คืนและลบถาวร");

  const page = readFileSync("app/admin/hero/page.tsx", "utf8");
  assert.ok(page.includes("listTrashedHeroPageSlides()"), "จอหลังบ้านต้องอ่านถังขยะ");
  assert.ok(page.includes("heroTrashTitle") && page.includes("heroRestore") && page.includes("heroPurge"), "ต้องมีหัวข้อ/ปุ่มกู้คืน/ลบถาวร");
  assert.ok(page.includes('name="confirm" value="yes"'), "ปุ่มลบถาวรต้องมีช่องยืนยัน");

  for (const locale of ["th", "en"]) {
    const area = readFileSync(`lib/i18n/messages/areas/${locale}/adminHero.ts`, "utf8");
    for (const key of ["heroTrashTitle", "heroTrashHint", "heroTrashEmpty", "heroTrashDeletedAt", "heroRestore", "heroPurge", "heroPurgeConfirm", "heroTrashNote"]) {
      assert.ok(area.includes(`${key}:`), `พื้นที่ ${locale} ต้องมี ${key}`);
    }
  }
});

test("hero module (เฟส 3): ช่องเลือกภาพต้องอยู่ **นอก** ฟอร์มบันทึก (กัน <form> ซ้อน <form>)", () => {
  const manager = readFileSync("features/admin/ui/hero-slide-manager.tsx", "utf8");
  const imgAt = manager.indexOf("<ImageDrop");
  const formAt = manager.indexOf("<form action={saveHeroSlideAction}");
  assert.ok(imgAt > 0, "ต้องมีช่องเลือกภาพในตัวจัดการ");
  assert.ok(formAt > 0, "ต้องมีฟอร์มบันทึกของสไลด์");
  /*
    บทเรียนรอบ 129 + 188: `ImageDrop` เรนเดอร์ `<form>` ของตัวเอง
    ⇒ ถ้าวางในฟอร์มบันทึก เบราว์เซอร์จะตัดฟอร์มชั้นในทิ้งและ React ขึ้น hydration error
    ⇒ ต้องเป็น "พี่น้อง" กัน (ช่องภาพอยู่นอกฟอร์ม · ค่าที่เลือกส่งผ่านช่องซ่อน `mediaPath`)
  */
  assert.ok(imgAt < formAt, "ช่องเลือกภาพต้องอยู่ก่อนฟอร์มบันทึก (ไม่ซ้อนกัน)");
  assert.ok(manager.includes('name="mediaPath" value={draft.path}'), "ค่าภาพต้องส่งผ่านช่องซ่อนในฟอร์มบันทึก");
});
