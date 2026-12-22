import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { HERO_CARD_HREF, HERO_CARD_IMAGE } from "@/features/home/hero-card";
import {
  heroCardContentOf,
  heroCardDefaults,
  heroCardDraftOf,
  heroCardHrefFor,
  isExternalHeroCardHref,
  parseHeroCardInput,
} from "@/lib/content/home-card";
import { whereToBuyViewOf } from "@/lib/content/home-section";
import { SITE } from "@/lib/site";
import {
  AUTO_FRAME_RATIO_BOUNDS,
  PR_CARD_FRAMES,
  cardRatioOf,
  clampAutoRatio,
  frameOf,
  frameRatioOf,
  previewAspectOf,
} from "@/lib/hero/pr-card-frame";
import type { PageContent } from "@/lib/content/types";
import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";

/**
 * เทสต์ "การ์ดประกาศที่ขยับ" บนหน้าแรก (รอบที่ 200)
 *
 * ที่มา (คำเจ้าของ): *"เราเพียงแค่ต้องการแก้ไขเทมเพลตการ์ดที่มันแสดงอยู่ใน hardcode ตอนนี้ ที่เป็นการ์ดขยับ"*
 * ปัญหาเดิม: ข้อความการ์ดมาจาก **พจนานุกรมอย่างเดียว** ⇒ ช่องในหลังบ้าน (`/admin/content/home`)
 * มีอยู่จริงแต่ **ไม่มีผลกับหน้าเว็บ** (จอโกหกแบบเดียวกับบั๊กรอบ 199)
 *
 * เทสต์นี้รันได้โดยไม่ต้องมี DB (ตรรกะล้วน + สแกนซอร์ส)
 */
/**
 * ความลึกสูงสุดของฟอร์มที่ซ้อนกัน (1 = ไม่ซ้อน)
 * ⚠️ สแกนด้วย "สตริงล้วน" ไม่ใช้ regex — บทเรียนรอบ 203: regex ที่เขียนผ่านสคริปต์หลายชั้น
 * ทำให้ escaping เพี้ยน (`\b`, `\/`) แล้วเทสต์ให้ผลผิดโดยไม่มีใครรู้
 */
function maxFormDepth(source: string): number {
  const open = "<form";
  const close = "</form>";
  let depth = 0;
  let max = 0;
  let cursor = 0;
  while (cursor < source.length) {
    const nextOpen = source.indexOf(open, cursor);
    const nextClose = source.indexOf(close, cursor);
    if (nextOpen < 0 && nextClose < 0) break;
    if (nextOpen >= 0 && (nextClose < 0 || nextOpen < nextClose)) {
      depth += 1;
      max = Math.max(max, depth);
      cursor = nextOpen + open.length;
    } else {
      depth = Math.max(0, depth - 1);
      cursor = nextClose + close.length;
    }
  }
  return max;
}

function contentWithCard(overrides: {
  readonly title?: { th: string; en: string };
  readonly media?: { path: string; altTh: string; altEn: string };
  readonly fields?: Record<string, { th: string; en: string }>;
}): PageContent {
  return {
    page: "home",
    sections: {
      hero: {
        fields: {},
        items: {
          card: [
            {
              order: 1,
              fields: {
                title: { th: "", en: "" },
                body: { th: "", en: "" },
                linkLabel: { th: "", en: "" },
                href: { th: "", en: "" },
                ...overrides.fields,
                ...(overrides.title === undefined ? {} : { title: overrides.title }),
              },
              media:
                overrides.media === undefined
                  ? {}
                  : { image: { ...overrides.media, hasWatermark: false } },
            },
          ],
        },
      },
    },
  };
}

test("★ home card: ค่าเริ่มต้น = พฤติกรรมเดิมเป๊ะ (พจนานุกรม + ค่าคงที่ในโค้ด)", () => {
  const defaults = heroCardDefaults(th);
  assert.equal(defaults.title, th.hero.card.title);
  assert.equal(defaults.body, th.hero.card.body);
  assert.equal(defaults.linkLabel, th.hero.card.link);
  assert.equal(defaults.href, HERO_CARD_HREF, "ปลายทางเริ่มต้นยังเป็นค่าคงที่เดิม");
  assert.equal(defaults.image.src, HERO_CARD_IMAGE.src, "ภาพเริ่มต้นยังเป็นไฟล์เดิม");
  assert.equal(defaults.image.alt, th.hero.card.alt);

  /* ไม่มี DB/ยังไม่มีแถว = ค่าเริ่มต้น (หน้าเว็บไม่พัง) */
  assert.deepEqual(heroCardContentOf(null, th, "th"), defaults);
  assert.deepEqual(heroCardContentOf({ page: "home", sections: {} }, th, "th"), defaults);
});

test("★ home card: ค่าที่ตั้งในหลังบ้านทับพจนานุกรม · ช่องว่างถอยค่าเดิม · แยกภาษา", () => {
  const content = contentWithCard({
    title: { th: "หัวข้อใหม่", en: "New title" },
    fields: {
      body: { th: "", en: "" },
      linkLabel: { th: "ไปดูเลย", en: "" },
      href: { th: "/products", en: "" },
    },
    media: { path: "/media/abc123", altTh: "คำอธิบายไทย", altEn: "English alt" },
  });

  const thai = heroCardContentOf(content, th, "th");
  assert.equal(thai.title, "หัวข้อใหม่");
  assert.equal(thai.body, th.hero.card.body, "ช่องที่เว้นว่าง = ใช้ค่าเดิม (ห้ามขึ้นช่องว่าง)");
  assert.equal(thai.linkLabel, "ไปดูเลย");
  assert.equal(thai.href, "/products", "ลิงก์ที่ตั้งในหลังบ้านต้องมีผล");
  assert.equal(thai.image.src, "/media/abc123", "ภาพที่ตั้งในหลังบ้านต้องมีผล");
  assert.equal(thai.image.alt, "คำอธิบายไทย");

  const eng = heroCardContentOf(content, en, "en");
  assert.equal(eng.title, "New title");
  assert.equal(eng.body, en.hero.card.body, "EN ว่าง = ถอยไปใช้ค่า EN ของพจนานุกรม");
  /* กติกาภาษาของโปรเจกต์: EN ว่าง ⇒ ถอยไปใช้ **ค่าไทยที่ตั้งไว้** (ไม่ใช่ค่า EN ของพจนานุกรม) */
  assert.equal(eng.linkLabel, "ไปดูเลย", "ป้ายลิงก์ EN ว่าง = ถอยไปใช้ค่าไทย");
  assert.equal(eng.image.alt, "English alt");
  /* ⚠️ บั๊กที่จับได้ระหว่างทำรอบ 200: เคยลืมเช็คภาษา ⇒ หน้าไทยโชว์ข้อความอังกฤษ */
  assert.equal(heroCardContentOf(contentWithCard({ title: { th: "ไทย", en: "English" } }), th, "th").title, "ไทย");
  /* ไม่ตั้งภาพในหลังบ้าน = ใช้ภาพ/คำอธิบายเดิมในโค้ด */
  assert.equal(heroCardContentOf(contentWithCard({}), th, "th").image.src, HERO_CARD_IMAGE.src);
});

test("★ home card: หน้าเว็บอ่านค่าจากหลังบ้าน + มีทางไปแก้ที่ช่องนั้น (ไม่ต้องเพิ่มแคมเปญ)", () => {
  const hero = readFileSync("features/home/ui/hero.tsx", "utf8");
  assert.ok(hero.includes("const card = heroCard ?? heroCardDefaults(messages)"), "ไม่มีค่าจากหลังบ้าน = ค่าเริ่มต้น");
  assert.ok(hero.includes("title: card.title") && hero.includes("body: card.body"), "การ์ดใช้ค่าที่ส่งเข้ามา");
  assert.ok(hero.includes("href={heroCardHrefFor(card.href, locale)}"), "ลิงก์การ์ดมาจากค่าที่ตั้งไว้ (รองรับลิงก์ภายนอก)");
  assert.ok(hero.includes("{heroSetting.showPrCard ? ("), "ตั้งค่าปิดแล้วต้องไม่ render การ์ด");
  assert.ok(
    hero.includes("absolute inset-x-0 top-6") &&
      hero.includes("lg:top-4") &&
      hero.includes('data-show-on-mobile={heroSetting.showPrCardMobile ? "true" : "false"}') &&
      hero.includes('data-show-on-tablet={heroSetting.showPrCardTablet ? "true" : "false"}'),
    "ตำแหน่งจอใหญ่ต้องขยับขึ้น และหน้าแรกต้องส่งค่าซ่อนตาม breakpoint",
  );
  assert.ok(hero.includes("relative flex justify-end"), "การ์ดต้องชิดขวาใน container");
  assert.ok(!hero.includes("title: m.card.title"), "ห้ามอ่านหัวข้อจากพจนานุกรมตรง ๆ อีก (นี่คือต้นเหตุ hardcode)");

  const loader = readFileSync("features/home/home-hero-view.ts", "utf8");
  const page = readFileSync("app/[lang]/page.tsx", "utf8");
  const blockPage = readFileSync("features/home/ui/home-block-page.tsx", "utf8");
  assert.ok(
    loader.includes("heroCardContentOf(homeContent, messages, locale)") &&
      page.includes("heroCard={homeHero.heroCard}") &&
      blockPage.includes("heroCard={view.heroCard}"),
    "หน้าแรกต้องส่งเนื้อหาการ์ดจากที่เก็บจริงเข้า Hero",
  );

  const cardUi = readFileSync("features/home/ui/hero-card.tsx", "utf8");
  assert.ok(cardUi.includes("image = { src: HERO_CARD_IMAGE.src"), "ค่าเริ่มต้นของภาพยังเป็นค่าคงที่เดิม");
  assert.ok(!cardUi.includes("src={HERO_CARD_IMAGE.src}"), "ภาพต้องมาจาก props (แก้จากหลังบ้านได้)");
  assert.ok(cardUi.includes("lg:-right-4"), "การ์ดต้องเลื่อนไปทางขวาเพิ่มบนจอใหญ่");

  /*
    ทางไปแก้ (รอบ 200 → 203): เดิมเป็นแผงบอกทางไปหน้าจอ "เนื้อหาแบบมีโครง"
    รอบ 203 เจ้าของสั่งให้ **ย้ายมาเป็นส่วนของตัวเองในหน้าแคมเปญ** ⇒ ตรวจว่ามีตัวแก้จริงที่นั่น (ดูเทสต์รอบ 203)
  */
  const adminHero = readFileSync("app/admin/hero/page.tsx", "utf8");
  assert.ok(adminHero.includes("HeroPrCardEditor"), "หน้าแคมเปญต้องมีตัวแก้การ์ด PR ของตัวเอง");
  assert.ok(adminHero.includes("s.wiggleCardHint"), "ต้องบอกว่าการ์ดนี้ไม่ใช่แคมเปญ");

  for (const locale of ["th", "en"]) {
    const area = readFileSync(`lib/i18n/messages/areas/${locale}/adminHero.ts`, "utf8");
    /* รอบที่ 205: คีย์ที่ยังใช้จริงคือ hint ใต้ตัวแก้ + ชุดคีย์ของตัวแก้ (prCard…) */
    for (const key of ["wiggleCardHint", "prCardTitle", "prCardSave"]) {
      assert.ok(area.includes(`${key}:`), `${locale} ต้องมีคีย์ ${key}`);
    }
  }
});

/**
 * ★ รอบที่ 203 — การ์ด PR แคมเปญต้องแก้ได้ **จากหน้าแคมเปญ** (ไม่ต้องเด้งไปหน้าเนื้อหารวม)
 * คำเจ้าของ: *"ย้ายมันไปไว้ส่วนแคมเปญ สามารถอัปโหลดรูปได้ เปลี่ยนข้อความสั้น ๆ ได้ เอามาเป็นส่วนของตัวเอง"*
 */
test("★ home card: ตรวจค่าฟอร์มการ์ด (ตรรกะล้วน) — หัวข้อ/ข้อความต้องมี · มีภาพต้องมีคำอธิบาย · ลิงก์ต้องถูก", () => {
  const form = (values: Record<string, string>) => ({ get: (key: string) => values[key] ?? null });
  const base = { titleTh: "แคมเปญจากไวไว", bodyTh: "รวมแคมเปญและข่าวสารล่าสุด", href: "", imagePath: "", imageAltTh: "" };

  /* happy path: เว้นลิงก์ว่าง = ไปหน้าข่าวสาร (ค่าเริ่มต้นเดิม) */
  const ok = parseHeroCardInput(form(base));
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.href, HERO_CARD_HREF);
    assert.equal(ok.value.titleEn, "", "อังกฤษว่างได้ (ถอยไปใช้ไทย)");
  }

  /* ต้องมีหัวข้อไทย + ข้อความไทย (การ์ดเปล่าไม่ควรขึ้นเว็บ) */
  const noTitle = parseHeroCardInput(form({ ...base, titleTh: "   " }));
  assert.equal(noTitle.ok, false);
  if (!noTitle.ok) assert.deepEqual([...noTitle.problems], ["titleTh"]);
  const noBody = parseHeroCardInput(form({ ...base, bodyTh: "" }));
  assert.equal(noBody.ok, false);
  if (!noBody.ok) assert.deepEqual([...noBody.problems], ["bodyTh"]);

  /* มีภาพ = ต้องมีคำอธิบายภาพ (a11y) · พาธเต็ม URL ใช้ไม่ได้ (มติ D9) */
  const imgNoAlt = parseHeroCardInput(form({ ...base, imagePath: "/media/abc" }));
  assert.equal(imgNoAlt.ok, false);
  if (!imgNoAlt.ok) assert.deepEqual([...imgNoAlt.problems], ["imageAltTh"]);
  const badPath = parseHeroCardInput(form({ ...base, imagePath: "https://cdn.example.com/x.jpg", imageAltTh: "ภาพ" }));
  assert.equal(badPath.ok, false);
  if (!badPath.ok) assert.deepEqual([...badPath.problems], ["imagePath"]);
  const badHref = parseHeroCardInput(form({ ...base, href: "javascript:alert(1)" }));
  assert.equal(badHref.ok, false);
  if (!badHref.ok) assert.deepEqual([...badHref.problems], ["href"]);
  const external = parseHeroCardInput(form({ ...base, href: "https://example.com/promo" }));
  assert.equal(external.ok, true, "ลิงก์ภายนอก http(s) ใช้ได้");
  const tooLong = parseHeroCardInput(form({ ...base, titleTh: "ก".repeat(120) }));
  assert.equal(tooLong.ok, true);
  if (tooLong.ok) assert.equal(tooLong.value.titleTh.length, 80, "ตัดที่เพดานความยาว");

  /* ค่าตั้งต้นของฟอร์ม = ค่าที่บันทึกจริง (ว่าง = ว่าง ไม่ยัดค่าพจนานุกรมทับ) */
  const draft = heroCardDraftOf(null);
  assert.equal(draft.titleTh, "");
  assert.equal(draft.href, HERO_CARD_HREF, "ยังไม่มีค่า = ชี้หน้าข่าวสาร (ค่าเริ่มต้นเดิม)");
  assert.equal(heroCardDraftOf(contentWithCard({ title: { th: "เก็บไว้", en: "Stored" } })).titleEn, "Stored");
});

test("★ home card: จอแคมเปญมีตัวแก้ของการ์ดนี้เอง (ฟอร์มเดียว + อัปโหลดภาพ + visibility แยกจอ) — รอบที่ 203/391", () => {
  const page = readFileSync("app/admin/hero/page.tsx", "utf8");
  assert.ok(
    page.includes("showPrCardTablet={setting.showPrCardTablet}") &&
      page.includes("showPrCardMobile={setting.showPrCardMobile}"),
    "หน้าแคมเปญต้องส่งค่าการแสดงแยกตามอุปกรณ์ให้ตัวแก้",
  );
  assert.ok(page.includes("heroCardDraftOf(homeContent)"), "ค่าตั้งต้นต้องมาจากค่าที่บันทึกจริง");
  assert.ok(!page.includes('href="/admin/content/home#item-hero-card"'), "ไม่ต้องพาไปหน้าเนื้อหารวมอีก");
  assert.ok(page.includes('"card-saved": s.feedbackCardSaved'), "ต้องมีข้อความยืนยันผลการบันทึก");

  const editor = readFileSync("features/admin/ui/hero-pr-card-editor.tsx", "utf8");
  assert.ok(editor.includes("saveHeroCardAction"), "ฟอร์มต้องเรียก action ที่บันทึกการ์ด");
  assert.ok(editor.includes("<ImageDrop"), "ต้องอัปโหลด/เลือกภาพได้จากที่นี่");
  assert.ok(editor.includes('name="showPrCard"') && editor.includes('role="switch"'), "มีสวิตช์เปิด/ปิดป้ายแคมเปญ");
  assert.ok(editor.includes('name: "showPrCardTablet"') && editor.includes('name: "showPrCardMobile"'), "มีสวิตช์แยกแท็บเล็ตและมือถือ");
  for (const name of ["titleTh", "bodyTh", "linkLabelTh", "href", "imagePath", "imageAltTh"]) {
    assert.ok(editor.includes(`name="${name}"`), `ฟอร์มต้องมีช่อง ${name}`);
  }
  /*
    ⚠️ ต้องนับ "ความลึก" ของฟอร์ม ไม่ใช่จำนวน (บทเรียนจริงรอบ 203):
    เทสต์รอบแรกนับ `<form` เจอ 2 เพราะ **คอมเมนต์** มีคำว่า `<form>` · พอแก้เป็นนับจริงกลับเจอ
    **ฟอร์มซ้อนฟอร์มจริง** (ImageDrop มี `<form>` ของตัวเองอยู่ข้างใน) ซึ่ง React ฟ้อง hydration error
    และเบราว์เซอร์ตัดฟอร์มชั้นในทิ้ง ⇒ ปุ่มอัปโหลดพัง
  */
  assert.equal(maxFormDepth(editor), 1, "ห้ามมีฟอร์มซ้อนฟอร์ม (ImageDrop ต้องอยู่นอกฟอร์มบันทึก)");
  /* รอบ 204: ผังใหม่ = ภาพซ้าย · ข้อความขวา ⇒ ImageDrop อยู่ "ก่อน" ฟอร์ม (แต่ยังนอกฟอร์มเสมอ)
     ตัวคุมจริงคือความลึกของฟอร์มด้านบน (depth = 1) */
  assert.ok(editor.includes("previewFit=\"contain\""), "ภาพตัวอย่างต้องแสดงเต็มใบ (contain) ไม่ตัดขอบ");
  assert.ok(editor.includes("lg:grid-cols-2"), "ผังต้องเป็น 2 คอลัมน์ (ภาพซ้าย · ข้อความขวา)");

  const action = readFileSync("app/admin/hero/pr-card-actions.ts", "utf8");
  assert.ok(action.includes("parseHeroCardInput(formData)"), "ต้องตรวจค่าด้วยตรรกะล้วน");
  assert.ok(action.includes("savePageContent(HOME_PAGE_SPEC"), "บันทึกผ่านเส้นทางเดิมของหน้าเว็บ");
  assert.ok(action.includes("loaded.unknownKeys.length > 0"), "fail-closed เมื่อโครงเนื้อหาไม่ตรง (ไม่ทับข้อมูลส่วนอื่น)");
  for (const code of ["hero-card-save", 'refreshPublicSite("page")', 'saved=card-saved']) {
    assert.ok(action.includes(code), `action ต้องมี: ${code}`);
  }
  assert.ok(
    action.includes("saveHeroCardSettings(frame, cardBackground, showPrCard, showPrCardTablet, showPrCardMobile, user.email)"),
    "บันทึกสีพื้นและสถานะแยกจอไปกับการตั้งค่าการ์ด",
  );
});


/**
 * ★ รอบที่ 208 — "กรอบภาพการ์ดยืดหดตามสเกลภาพ" และเลือกเพดานสัดส่วนได้
 * คำเจ้าของ: *"เป็นไปได้ไหมที่หน้าต่างของแคมเปญจะยืดหดตามสเกลภาพที่ใส่ไป แต่ไม่ใช่ขนาดภาพ … แบบเลือกเพดานสัดส่วนได้ดีกว่าครับ"*
 */
test("★ pr card frame: กรอบตามภาพ/กรอบคงที่ + เพดานสัดส่วน (ตรรกะล้วน)", () => {
  /* 'auto' = ปล่อยให้ภาพกำหนด (หน้าต่างยืดหด) · ค่าอื่น = อัตราส่วนคงที่ */
  assert.equal(frameRatioOf("auto"), null);
  assert.equal(previewAspectOf("auto"), null);
  assert.equal(frameRatioOf("4:5"), 4 / 5);
  assert.equal(frameRatioOf("16:9"), 16 / 9);
  assert.equal(previewAspectOf("1:1"), 1);

  /* ค่าเพี้ยน/ว่าง = ค่าเริ่มต้น (auto) ไม่ throw */
  for (const bad of ["", "  ", "9:16", "huge", "AUTO"]) {
    assert.equal(frameOf(bad), "auto", `ค่า "${bad}" ต้องถอยไป auto`);
  }
  assert.equal(frameOf("3:4"), "3:4");
  assert.equal(frameOf(null), "auto");
  assert.deepEqual([...PR_CARD_FRAMES], ["auto", "1:1", "4:5", "3:4", "16:9"]);

  /* เพดานเมื่อ "ตามภาพ": ภาพสูงมาก → ไม่สูงกว่า 4:5 · ภาพกว้างมาก → ไม่กว้างกว่า 16:9 */
  assert.equal(clampAutoRatio(0.2), AUTO_FRAME_RATIO_BOUNDS.min);
  assert.equal(clampAutoRatio(5), AUTO_FRAME_RATIO_BOUNDS.max);
  assert.equal(clampAutoRatio(1), 1, "ภาพจัตุรัสอยู่ในเพดาน = คงเดิม");
  assert.equal(clampAutoRatio(Number.NaN), 4 / 5, "ค่าเสีย = ถอยไป 4:5");

  /* สัดส่วนที่การ์ดบนเว็บใช้จริง */
  assert.equal(cardRatioOf("1:1", { width: 3000, height: 500 }), 1, "เลือกกรอบไว้ = ใช้กรอบนั้น (ไม่สนใจภาพ)");
  assert.equal(cardRatioOf("auto", { width: 1407, height: 1759 }), 4 / 5, "auto + ภาพสูง → ชนเพดาน");
  assert.equal(cardRatioOf("auto", { width: 1000, height: 1000 }), 1);
  assert.equal(cardRatioOf("auto", undefined), 4 / 5, "ไม่รู้ขนาดภาพ = ค่าเดิม (4:5)");
  assert.equal(cardRatioOf("auto", { width: 0, height: 0 }), 4 / 5);
});

test("★ pr card frame: ต่อสายจริง — จอเลือกได้ · บันทึกลง hero_setting · การ์ดบนเว็บใช้สัดส่วน", () => {
  const editor = readFileSync("features/admin/ui/hero-pr-card-editor.tsx", "utf8");
  assert.ok(editor.includes('name="imageFrame"'), "จอต้องมีช่องเลือกกรอบภาพ");
  assert.ok(editor.includes("PR_CARD_FRAMES.map"), "ตัวเลือกต้องมาจากทะเบียนกลาง (ไม่พิมพ์ซ้ำ)");
  assert.ok(editor.includes("previewAspect={previewAspectOf(frame)}"), "พรีวิวต้องเปลี่ยนตามกรอบที่เลือก");
  assert.ok(editor.includes('name="cardBackground"'), "ตัวเลือกสีพื้นต้องส่งค่าพร้อมฟอร์ม");
  assert.ok(editor.includes("themePaletteOptions(themeConfig.siteTheme)"), "สีต้องมาจากพาเลตต์ธีมปัจจุบัน");
  assert.ok(editor.includes("useAdminSiteTheme()"), "หน้าตัวเลือกต้องตามธีมที่เลือกในหลังบ้าน");
  assert.ok(editor.includes("frameRatioOf(frame) ?? naturalPreviewRatio"), "พรีวิวต้องใช้สัดส่วนที่เลือกหรือสัดส่วนภาพจริง");
  assert.ok(editor.includes("strings.prCardPreview"), "ต้องมีตัวอย่างการ์ดหน้าบ้านในฟอร์ม");
  assert.ok(editor.includes("setPreviewText"), "ข้อความตัวอย่างต้องเปลี่ยนตามค่าที่กำลังพิมพ์");

  const drop = readFileSync("features/admin/ui/image-drop.tsx", "utf8");
  assert.ok(drop.includes("previewAspect"), "ImageDrop ต้องรับสัดส่วนกรอบพรีวิว");
  assert.ok(drop.includes("max-h-[32rem] object-contain"), "โหมดตามภาพต้องเห็นเต็มใบ + มีเพดานความสูง");
  assert.ok(drop.includes("aspectRatio"), "โหมดเลือกกรอบต้องใช้ aspect-ratio จริง");

  const action = readFileSync("app/admin/hero/pr-card-actions.ts", "utf8");
  assert.ok(
    action.includes("saveHeroCardSettings(frame, cardBackground, showPrCard, showPrCardTablet, showPrCardMobile, user.email)"),
    "action ต้องบันทึกกรอบ สีพื้น และสถานะการแสดง",
  );
  assert.ok(action.includes('formData.get("imageFrame")'), "ต้องอ่านกรอบจากฟอร์ม");
  assert.ok(action.includes("hero-card-save:${frame}"), "audit ต้องบอกกรอบที่ใช้");

  const repo = readFileSync("lib/hero/repository.ts", "utf8");
  assert.ok(
    repo.includes("pr_card_frame") &&
      repo.includes("pr_card_background") &&
      repo.includes("show_pr_card_tablet") &&
      repo.includes("show_pr_card_mobile"),
    "ชั้นข้อมูลต้องอ่าน/เขียนกรอบ สีพื้น และสถานะแยกจอ",
  );

  const card = readFileSync("features/home/ui/hero-card.tsx", "utf8");
  assert.ok(card.includes("aspectRatio: `${ratio}`"), "กล่องการ์ดบนเว็บต้องยืดหดตามสัดส่วน");
  assert.ok(card.includes("relative block h-auto w-20"), "กรอบรูปต้องเป็น block เพื่อให้ width/height/aspect ratio มีผล");
  assert.ok(card.includes('className="object-contain"'), "ภาพการ์ดต้องเห็นเต็มใบ (ไม่ตัดขอบ)");
  assert.ok(card.includes("heroCardBackgroundClass(background)"), "สีพื้นจากการตั้งค่าต้องมีผลกับการ์ดจริง");
  const hero = readFileSync("features/home/ui/hero.tsx", "utf8");
  assert.ok(hero.includes("background={heroSetting.prCardBackground}"), "หน้าแรกต้องส่งการตั้งค่าสีพื้นให้การ์ด");

  const loader = readFileSync("features/home/home-hero-view.ts", "utf8");
  assert.ok(loader.includes("cardRatioOf(heroSetting.prCardFrame") && loader.includes("loadMediaSizes"), "loader hero ต้องคิดสัดส่วนจากกรอบ + ขนาดภาพจริง");

  for (const locale of ["th", "en"]) {
    const area = readFileSync(`lib/i18n/messages/areas/${locale}/adminHero.ts`, "utf8");
    for (const key of [
      "prCardFieldFrame",
      "prCardFrameLabels",
      "prCardFieldBackground",
      "prCardBackgroundAuto",
      "prCardBackgroundHint",
      "prCardVisibility",
      "prCardResponsiveVisibility",
      "prCardVisibilityTablet",
      "prCardVisibilityMobile",
    ]) {
      assert.ok(area.includes(`${key}:`), `${locale} ต้องมีคีย์ ${key}`);
    }
  }

  const migration = readFileSync("db/migrations/0058-hero-card-visibility.sql", "utf8");
  const responsiveMigration = readFileSync("db/migrations/0059-hero-card-responsive-visibility.sql", "utf8");
  const backgroundMigration = readFileSync("db/migrations/0060-hero-card-theme-background.sql", "utf8");
  const schema = readFileSync("db/schema.sql", "utf8");
  assert.ok(migration.includes("add column if not exists show_pr_card boolean not null default true"));
  assert.ok(responsiveMigration.includes("show_pr_card_tablet boolean not null default true"));
  assert.ok(responsiveMigration.includes("show_pr_card_mobile boolean not null default true"));
  assert.ok(backgroundMigration.includes("pr_card_background text not null default 'auto'"));
  assert.ok(schema.includes("show_pr_card boolean not null default true"));
  assert.ok(schema.includes("show_pr_card_tablet boolean not null default true"));
  assert.ok(schema.includes("show_pr_card_mobile boolean not null default true"));
  assert.ok(schema.includes("pr_card_background text not null default 'auto'"));
});

/**
 * ★ รอบที่ 209 — ต่อสาย "ที่ซื้อสินค้า" ให้อ่านค่าจากหลังบ้าน (ส่วนแรกของงานหน้าบ้านที่ไม่ใช่สไลด์)
 * คำเจ้าของ: *"ศึกษาโครงสร้างหน้าแรก … แก้ไขส่วนไหนได้บ้าง โดยเก็บส่วน hardcode เป็นค่าเริ่มต้น ไว้ในฐานข้อมูลก่อน"*
 */
test("★ home section: 'ที่ซื้อสินค้า' อ่านจากหลังบ้าน + ถอยค่าเริ่มต้น (ตรรกะล้วน)", () => {
  const withSection = (section: PageContent["sections"][string]): PageContent => ({ page: "home", sections: { whereToBuy: section } });
  const item = (order: number, fields: Record<string, { th: string; en: string }>) => ({ order, fields, media: {} });

  /* ไม่มีข้อมูลในที่เก็บ = ใช้ค่าเริ่มต้นจากพจนานุกรม + ช่องทางจากโค้ด (SITE) */
  const fallbackView = whereToBuyViewOf(null, th, "th", SITE.marketplaces);
  assert.equal(fallbackView.eyebrow, th.whereToBuy.eyebrow);
  assert.equal(fallbackView.title, th.whereToBuy.title);
  assert.equal(fallbackView.retailNote, th.whereToBuy.retailNote);
  assert.equal(fallbackView.marketplaces.length, SITE.marketplaces.length, "ว่าง = ใช้ช่องทางเริ่มต้นครบ");
  assert.equal(fallbackView.marketplaces[0]?.href, SITE.marketplaces[0]?.href);
  assert.ok((fallbackView.marketplaces[0]?.label ?? "") !== "", "ป้ายต้องมาจากพจนานุกรม ไม่ใช่ id ดิบ");
  assert.equal(fallbackView.marketplaces[0]?.analyticsId, SITE.marketplaces[0]?.id, "fallback ใช้ id ช่องทางกลางได้");

  /* มีข้อมูลในที่เก็บ = ทับค่าเริ่มต้น (ข้อความ + ช่องทาง) */
  const stored = whereToBuyViewOf(
    withSection({
      fields: {
        title: { th: "หัวข้อจากหลังบ้าน", en: "Title from admin" },
        retailNote: { th: "", en: "" },
      },
      items: {
        marketplaces: [
          item(2, { name: { th: "ช่องทางที่ 2", en: "Channel 2" }, href: { th: "https://b.example", en: "" } }),
          item(1, { name: { th: "ช่องทางที่ 1", en: "" }, href: { th: "https://a.example", en: "" } }),
        ],
      },
    }),
    th,
    "th",
    SITE.marketplaces,
  );
  assert.equal(stored.title, "หัวข้อจากหลังบ้าน", "ค่าที่ตั้งในหลังบ้านต้องชนะ");
  assert.equal(stored.retailNote, th.whereToBuy.retailNote, "ช่องที่เว้นว่าง = ค่าเดิม");
  assert.deepEqual(stored.marketplaces.map((row) => row.href), ["https://a.example", "https://b.example"], "เรียงตามลำดับที่บันทึก");
  assert.equal(stored.marketplaces[0]?.label, "ช่องทางที่ 1");
  assert.equal(stored.marketplaces[0]?.analyticsId, null, "ช่องทางที่จับคู่ไม่ได้ = ไม่ส่งสถิติ (กันนับผิด)");

  /* รายการจาก DB ที่ใช้ชื่อ نمایش "Waiwai"/"Serda" ต้องได้ analyticsId กลางจาก href — บัคเดิมส่งชื่อไปให้ API ปฏิเสธ */
  const knownStored = whereToBuyViewOf(
    withSection({
      fields: {},
      items: {
        marketplaces: [
          item(1, { name: { th: "Waiwai", en: "Waiwai" }, href: { th: SITE.marketplaces[0]?.href ?? "", en: "" } }),
          item(2, { name: { th: "Serda", en: "Serda" }, href: { th: SITE.marketplaces[1]?.href ?? "", en: "" } }),
        ],
      },
    }),
    th,
    "th",
    SITE.marketplaces,
  );
  assert.deepEqual(knownStored.marketplaces.map((row) => row.label), ["Waiwai", "Serda"]);
  assert.deepEqual(
    knownStored.marketplaces.map((row) => row.analyticsId),
    [SITE.marketplaces[0]?.id, SITE.marketplaces[1]?.id],
    "event store_click ต้องใช้ id กลาง (shopee / shopee-serda) ไม่ใช่ชื่อที่แสดง",
  );
  assert.equal(whereToBuyViewOf(withSection({ fields: {}, items: { marketplaces: [item(1, { name: { th: "ช่องทางที่ 1", en: "Channel 1" }, href: { th: "https://a.example", en: "" } })] } }), en, "en", SITE.marketplaces).marketplaces[0]?.label, "Channel 1", "EN ใช้เมื่อมีจริง");

  /* ช่องทางที่ไม่มีลิงก์ = ข้าม (ไม่เรนเดอร์ปุ่มพาไปที่ว่าง) */
  const noHref = whereToBuyViewOf(
    withSection({ fields: {}, items: { marketplaces: [item(1, { name: { th: "ไม่มีลิงก์", en: "" }, href: { th: "", en: "" } })] } }),
    th,
    "th",
    SITE.marketplaces,
  );
  assert.deepEqual(noHref.marketplaces.map((row) => row.href), SITE.marketplaces.map((row) => row.href), "ไม่มีรายการที่ใช้ได้ = ถอยไปค่าเริ่มต้น");

  /* ต่อสายจริง: คอมโพเนนต์ไม่ถือค่าคงที่เอง + หน้าแรกส่งวิวเข้าไป */
  const ui = readFileSync("features/home/ui/where-to-buy.tsx", "utf8");
  assert.ok(!ui.includes("SITE.marketplaces"), "คอมโพเนนต์ต้องไม่ฝังรายการช่องทางเองแล้ว");
  assert.ok(ui.includes("view.marketplaces.map"), "ต้องเรนเดอร์จากวิวที่ส่งเข้ามา");
  assert.ok(ui.includes("view.retailNote") && ui.includes("view.eyebrow"), "ข้อความต้องมาจากวิว");
  assert.ok(ui.includes("marketplace.analyticsId"), "event ต้องอ้าง analyticsId กลาง");
  assert.ok(!ui.includes("targetId: marketplace.id"), "ห้ามส่งชื่อ/id ที่แสดงเป็น targetId ของสถิติ");
  const page = readFileSync("app/[lang]/page.tsx", "utf8");
  assert.ok(page.includes("whereToBuyViewOf(homeHero.homeContent, messages, lang, SITE.marketplaces)"), "หน้าแรกต้องประกอบวิวจากที่เก็บจริง");
  assert.ok(page.includes("<WhereToBuy messages={messages} view={whereToBuyView} />"), "ต้องส่งวิวเข้าเซกชัน");
  /* ค่าเริ่มต้นใน DB (seed) ต้องดึงลิงก์จริงจาก SITE — ไม่พิมพ์ซ้ำ */
  const seed = readFileSync("lib/content/home-seed.ts", "utf8");
  assert.ok(seed.includes("href: notLocalized(marketplace.href)"), "seed ต้องเก็บลิงก์จริงของแต่ละช่องทาง");
});

/*
  ★ บัคจริงจากเจ้าของ: ในหน้า admin/hero การ์ด PR แคมเปญ พิมพ์/ลบข้อความในช่องไทยแล้วหน้าแตกทันที
  ต้นเหตุ: อ่าน `event.currentTarget.value` ภายใน setState updater — React เคลียร์ currentTarget
  หลังจบ event handler ⇒ updater ทำงานแล้วเจอ null
*/
test("admin/hero PR card: พิมพ์/ลบข้อความต้องไม่พัง — capture ค่าก่อน setState + แสดงคำเตือนกรุณาใส่ข้อมูล", () => {
  const editor = readFileSync("features/admin/ui/hero-pr-card-editor.tsx", "utf8");

  for (const key of ["title", "body", "linkLabel"]) {
    assert.ok(
      !editor.includes(`${key}: event.currentTarget.value`),
      `${key}: ห้ามอ่าน event.currentTarget ใน setState updater`,
    );
  }
  assert.ok(
    (editor.match(/const value = event\.currentTarget\.value;/g) ?? []).length >= 3,
    "ทั้ง 3 ช่องไทยต้อง capture ค่าก่อนเรียก setState",
  );
  assert.ok(editor.includes("missingRequired"), "ต้องมีสถานะแจ้งเตือนช่องบังคับว่าง");
  assert.ok(editor.includes("strings.prCardRequired"), "ต้องแสดงข้อความกรุณาใส่ข้อมูล");
  assert.ok(editor.includes('role="alert"'), "คำเตือนต้องประกาศให้โปรแกรมอ่านหน้าจอ");
  assert.ok(editor.includes("aria-invalid={missingRequired.titleTh || undefined}"));
  assert.ok(editor.includes("aria-invalid={missingRequired.bodyTh || undefined}"));

  const thHero = readFileSync("lib/i18n/messages/areas/th/adminHero.ts", "utf8");
  const enHero = readFileSync("lib/i18n/messages/areas/en/adminHero.ts", "utf8");
  assert.ok(thHero.includes('prCardRequired: "กรุณาใส่ข้อมูล"'), "ข้อความไทยต้องตรงตามที่เจ้าของระบุ");
  assert.ok(enHero.includes("prCardRequired:"), "ต้องมีคำแปลอังกฤษคู่กัน");

  /* บัคแบบเดียวกันในสวิตช์เปิด/ปิดป้ายประกาศ — แก้ไว้พร้อมกัน */
  const mourning = readFileSync("features/admin/ui/mourning-editor.tsx", "utf8");
  assert.ok(!mourning.includes("enabled: event.target.checked"), "ห้ามอ่าน event.target ใน setState updater");
  assert.ok(mourning.includes("const checked = event.currentTarget.checked;"));
});

/*
  ★ บัคจริงจากเจ้าของ (รอบ 420): การ์ดขยับบนหน้าแรกไม่ตรงกับพรีวิว
  - ปุ่มปิดบนจอใหญ่เคยลอยมุมขวาบน + ใช้ overlay สีเทา ⇒ คนละสี/คนละตำแหน่งกับพรีวิว
  - เลือกพื้นการ์ดสีแดงแล้วปุ่มกลายเป็นขาว X จมหาย (text-fg-muted โดนพาเลตต์ย้อมเป็นสีขาว)
*/
test("★ PR card: การ์ดจริงกับพรีวิวใช้ปุ่มปิด/ผังเดียวกัน และปุ่มปิดอ่านได้ทุกสีการ์ด", () => {
  const actual = readFileSync("features/home/ui/hero-card.tsx", "utf8");
  const preview = readFileSync("features/admin/ui/hero-pr-card-editor.tsx", "utf8");
  const model = readFileSync("lib/hero/model.ts", "utf8");
  const css = readFileSync("app/globals.css", "utf8");

  /* ใช้คลาสกลางตัวเดียวกัน — ไม่มีทางหลุดจากกันอีก */
  assert.equal((actual.match(/HERO_CARD_CLOSE_BUTTON_CLASS/g) ?? []).length, 2, "การ์ดจริง import + ใช้คลาสกลาง");
  assert.equal((preview.match(/HERO_CARD_CLOSE_BUTTON_CLASS/g) ?? []).length, 2, "พรีวิว import + ใช้คลาสกลาง");
  assert.ok(model.includes("hero-card-close grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-bold"));

  /* ปุ่มปิดต้องอยู่ในแถวล่างเหมือนพรีวิว ไม่ลอยมุมและไม่ใช้ overlay สีเทา */
  assert.ok(!actual.includes("bg-overlay"), "ปุ่มปิดต้องไม่ใช้ overlay สีเทาอีก");
  const closeButtonRegion = actual.slice(actual.indexOf("aria-label={labels.close}"), actual.indexOf("aria-label={labels.close}") + 320);
  assert.ok(!closeButtonRegion.includes("absolute"), "ปุ่มปิดต้องไม่ลอย absolute บนจอใหญ่");
  assert.ok(actual.includes("justify-between gap-3 border-t border-line pt-2.5 lg:mt-3"), "แถวควบคุมของการ์ดจริง");
  assert.ok(preview.includes("mt-3 flex items-center justify-between gap-3 border-t border-line pt-2.5"), "แถวควบคุมของพรีวิวตรงกัน");

  /* ผัง/เงา/พื้นการ์ดให้ตรงกัน (พรีวิว = การ์ดจริงบนจอใหญ่) */
  assert.ok(preview.includes("flex w-56 flex-col gap-0"), "พรีวิวต้องใช้ gap-0 + mt-3 เหมือนการ์ดจริงบนจอใหญ่");
  assert.ok(actual.includes("shadow-2xl backdrop-blur-sm") && preview.includes("shadow-2xl backdrop-blur-sm"), "เงา/ฉากหลังโปร่งแสงตรงกัน");
  assert.ok(actual.includes("heroCardBackgroundClass(background)") && preview.includes("heroCardBackgroundClass(background)"), "สีพื้นใช้ตัวช่วยเดียวกัน");

  /* สีปุ่มปิดไม่ขึ้นกับพาเลตต์การ์ด: พื้น surface + ตัว X สีฐานของธีม (dark เปลี่ยนเอง) */
  assert.ok(css.includes(".hero-card-close {"));
  assert.ok(css.includes("background-color: var(--surface);"));
  assert.ok(css.includes("color: var(--theme-default-fg-muted);"));
  assert.ok(css.includes(".hero-card-close:not(:disabled):hover"));
  assert.ok(!css.includes("hero-card-close { color: var(--fg-muted)"), "ห้ามใช้ --fg-muted ที่ถูกพาเลตต์ย้อม");
});

/*
  ★ คำขอเจ้าของ (รอบ 420): ปุ่มการ์ด PR ต้องรองรับลิงก์ภายนอก เช่น Facebook ของไวไว
  และกดแล้วเปิดแท็บใหม่ — โดยลิงก์ภายในเว็บยังเติม prefix ภาษาเหมือนเดิม
*/
test("★ PR card: ลิงก์ภายนอก http(s) ใช้ได้ เปิดแท็บใหม่ และไม่ถูก localePath ต่อ prefix", () => {
  const facebook = "https://www.facebook.com/waiwai";
  assert.equal(isExternalHeroCardHref(facebook), true);
  assert.equal(isExternalHeroCardHref("HTTPS://example.com/Promo"), true, "ตัวพิมพ์ใหญ่ก็ต้องรู้จัก");
  assert.equal(isExternalHeroCardHref("/news"), false);
  assert.equal(isExternalHeroCardHref("javascript:alert(1)"), false);

  /* ปลายทางจริง: ภายนอกคงเดิมทั้งสองภาษา · ภายในเติม prefix · ว่าง = /news ของภาษา */
  assert.equal(heroCardHrefFor(facebook, "th"), facebook);
  assert.equal(heroCardHrefFor(facebook, "en"), facebook);
  assert.equal(heroCardHrefFor("/news", "th"), "/th/news");
  assert.equal(heroCardHrefFor("/news", "en"), "/en/news");
  assert.equal(heroCardHrefFor("", "th"), "/th/news");
  assert.equal(heroCardHrefFor("", "en"), "/en/news");

  /* ตรวจค่าฟอร์ม: ลิงก์ Facebook ผ่าน · javascript: ยังถูกปฏิเสธ */
  const form = (values: Record<string, string>) => ({ get: (key: string) => values[key] ?? null });
  const base = { titleTh: "แคมเปญ", bodyTh: "ข้อความ", href: "", imagePath: "", imageAltTh: "" };
  const ok = parseHeroCardInput(form({ ...base, href: facebook }));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.value.href, facebook);
  const bad = parseHeroCardInput(form({ ...base, href: "javascript:alert(1)" }));
  assert.equal(bad.ok, false);

  /* ต่อสายจริง: หน้า hero ต้องใช้ heroCardHrefFor (ไม่ใช่ localePath ตรง ๆ) */
  const hero = readFileSync("features/home/ui/hero.tsx", "utf8");
  assert.ok(hero.includes("heroCardHrefFor(card.href, locale)"));
  assert.ok(!hero.includes("href={localePath(locale, card.href)}"), "ห้ามเอา URL ภายนอกไปต่อ prefix ภาษา");

  /* การ์ดจริง: ภายนอก = <a target=_blank rel=noopener noreferrer> · ภายใน = next/link */
  const card = readFileSync("features/home/ui/hero-card.tsx", "utf8");
  assert.ok(card.includes("isExternalHeroCardHref(href)"));
  assert.ok(card.includes('target="_blank"'));
  assert.ok(card.includes('rel="noopener noreferrer"'));
  assert.ok(card.includes("<Link"));

  /* ฟอร์มหลังบ้านบอกวิธีใส่ลิงก์ภายนอกชัดเจน */
  const editor = readFileSync("features/admin/ui/hero-pr-card-editor.tsx", "utf8");
  assert.ok(editor.includes("strings.prCardHrefHint"));
  const thHero = readFileSync("lib/i18n/messages/areas/th/adminHero.ts", "utf8");
  const enHero = readFileSync("lib/i18n/messages/areas/en/adminHero.ts", "utf8");
  assert.ok(thHero.includes("prCardHrefHint:") && thHero.includes("https://"));
  assert.ok(enHero.includes("prCardHrefHint:") && enHero.includes("https://"));
});
