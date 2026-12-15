import assert from "node:assert/strict";
import { test } from "node:test";

import { buildHeaderCta } from "@/features/shell/nav";
import { setBlockText } from "@/lib/blocks/edit";
import {
  MARKETPLACE_CARD_TONE_VALUES,
  WHERE_TO_BUY_ANCHOR,
  defaultMarketplaceItems,
  marketplaceCardStyle,
  marketplaceCardTextSurface,
  marketplaceLinksView,
} from "@/lib/blocks/marketplace-links";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { createBlock, type MarketplaceLinksBlock } from "@/lib/blocks/types";
import { SITE } from "@/lib/site";
import { th } from "@/lib/i18n/messages/th";

import { codeOf } from "./source-scan.ts";

/**
 * เทสต์รอบที่ 244 — 🐞 เคสจริงจากเจ้าของ: *"พอย้ายบล็อคสั่งซื้อสินค้าออนไลน์ ปุ่มสั่งซื้อสินค้าที่หน้าบ้านใช้ไม่ได้จริง
 * แถมสไตล์กรอบของบล็อคสั่งซื้อสินค้าออนไลน์ที่เป็นสีเหลืองหายไปด้วย"*
 *
 * ## ต้นเหตุ (ทั้งสองอาการมาจากสาเหตุเดียว)
 * ดีไซน์เดิม (`features/home/ui/where-to-buy.tsx`) ทำ 2 อย่าง:
 *   1. `<section id="where-to-buy">` = **ปลายทางของปุ่ม "สั่งซื้อสินค้าออนไลน์" บนหัวเว็บ** (`HEADER_CTA`)
 *   2. การ์ด `bg-brand-yellow` + `text-accent-on-yellow` = **กรอบเหลืองของแบรนด์**
 * พอหน้าแรกหันมาระบายด้วย **บล็อก** (รอบที่ 241) ตัวเรนเดอร์บล็อก `marketplaceLinks` ไม่ได้ทำสองอย่างนี้
 * ⇒ ปุ่มบนหัวเว็บกดแล้วไม่ไปไหน · กรอบเหลืองหาย
 *
 * ## เทสต์นี้ล็อก "สัญญา" ทั้งสองข้อ
 * - anchor มาจาก **ค่าคงที่ตัวเดียว** (`WHERE_TO_BUY_ANCHOR`) ทั้งฝั่งปุ่ม (nav) และฝั่งปลายทาง (บล็อก/เลย์เอาต์โค้ด)
 * - บล็อกต้องวาดกรอบเหลือง + สีข้อความที่อ่านออกบนพื้นเหลือง (token เท่านั้น)
 */

test("where-to-buy: ปุ่มบนหัวเว็บชี้มาที่ anchor เดียวกับที่บล็อกปล่อยออกมา (แหล่งความจริงเดียว)", () => {
  /* ค่าคงที่ต้องตรงกับที่ใช้จริงใน URL (มีเทสต์กันแก้ชื่อพลาด) */
  assert.equal(WHERE_TO_BUY_ANCHOR, "where-to-buy");

  /* ฝั่งปุ่ม: href ที่ผู้ใช้เห็นจริงต้องลงท้ายด้วย anchor นี้ (ทั้ง /th และ /en) */
  for (const locale of ["th", "en"] as const) {
    const cta = buildHeaderCta(locale);
    assert.ok(
      cta.href.endsWith(`#${WHERE_TO_BUY_ANCHOR}`),
      `${locale}: ปุ่ม "สั่งซื้อสินค้าออนไลน์" ต้องชี้ไปที่ #${WHERE_TO_BUY_ANCHOR} (ได้ ${cta.href})`,
    );
  }

  /* ฝั่งปลายทาง: ตัวเรนเดอร์บล็อกต้องปล่อย id นี้ออกมา (ไม่งั้นปุ่มจะพาไปที่ว่าง — เคสจริงที่เจ้าของเจอ) */
  const renderer = codeOf("features/blocks/block-renderer.tsx");
  assert.ok(renderer.includes("id={WHERE_TO_BUY_ANCHOR}"), "บล็อก 'ที่ซื้อสินค้า' ต้องมี id={WHERE_TO_BUY_ANCHOR}");

  /* เลย์เอาต์โค้ดเดิม (หน้าที่ยังไม่ใช้บล็อก) ต้องใช้ค่าคงที่ตัวเดียวกัน ไม่พิมพ์ชื่อเอง */
  const legacy = codeOf("features/home/ui/where-to-buy.tsx");
  assert.ok(legacy.includes("id={WHERE_TO_BUY_ANCHOR}"), "เลย์เอาต์โค้ดต้องใช้ค่าคงที่เดียวกัน");
  assert.equal(legacy.includes('id="where-to-buy"'), false, "ห้ามพิมพ์ชื่อ anchor ซ้ำเอง");

  /* ฝั่งปุ่มก็ห้ามพิมพ์ชื่อ anchor เอง */
  const nav = codeOf("features/shell/nav.ts");
  assert.ok(nav.includes("anchor: WHERE_TO_BUY_ANCHOR"), "HEADER_CTA ต้องอ่านค่าคงที่");
  assert.equal(nav.includes('anchor: "where-to-buy"'), false, "ห้ามพิมพ์ชื่อ anchor ซ้ำเองใน nav");
});

test("where-to-buy: กรอบสีเลือกได้ · ค่าเริ่มต้นเหลืองแบรนด์ · สีข้อความกำหนดเองได้", () => {
  const renderer = codeOf("features/blocks/block-renderer.tsx");
  const start = renderer.indexOf('case "marketplaceLinks"');
  const end = renderer.indexOf('case "newsShowcase"');
  assert.ok(start > 0 && end > start, "ต้องพบเคส marketplaceLinks ในตัวเรนเดอร์");
  const block = renderer.slice(start, end);

  /* ค่าเริ่มต้น (yellow) ต้องคงดีไซน์เดิม — สี/คู่สีข้อความอยู่ในชั้นข้อมูล ไม่ใช่ในตัวเรนเดอร์ */
  const styles = codeOf("lib/blocks/marketplace-links.ts");
  assert.ok(styles.includes("site-theme-palette-3"), "โทน yellow ต้องตรงกับ slot 3 ของธีมที่เลือก");
  assert.ok(styles.includes("text-accent-on-yellow"), "ข้อความบนพื้นเหลืองต้องใช้ text-accent-on-yellow");
  const yellow = marketplaceCardStyle("yellow");
  assert.equal(yellow.card, "site-theme-palette-3");
  assert.equal(yellow.eyebrow, "text-accent-on-yellow/80");
  assert.equal(yellow.body, "text-accent-on-yellow/90");
  assert.equal(yellow.note, "text-accent-on-yellow/80");

  /* ตัวเรนเดอร์ต้องอ่านคลาสจากวิว */
  assert.ok(block.includes("market.cardStyle.card"), "กรอบการ์ดต้องใช้สีจาก market.cardStyle");
  assert.ok(block.includes("market.cardStyle.eyebrow"), "eyebrow ต้องใช้สีจาก market.cardStyle");
  assert.ok(block.includes("market.cardStyle.body"), "body ต้องใช้สีจาก market.cardStyle");
  assert.ok(block.includes("market.cardStyle.note"), "retailNote ต้องใช้สีจาก market.cardStyle");
  assert.ok(block.includes("textColorOverride || market.cardStyle.eyebrow"), "สีข้อความที่เลือกต้อง override eyebrow ได้");
  assert.ok(block.includes("textColorOverride || market.cardStyle.body"), "สีข้อความที่เลือกต้อง override body ได้");
  assert.ok(block.includes('market.retailNote === "" ? null :'), "ค่าว่างต้องไม่แสดงบรรทัดหมายเหตุ");

  /* โทนเข้มต้องกลับด้านข้อความเป็น on-brand */
  const ink = marketplaceCardStyle("ink");
  assert.ok(ink.card.includes("bg-ink") && ink.card.includes("text-on-brand"));
  assert.ok(ink.eyebrow.includes("text-brand-yellow"));
  const theme = marketplaceCardStyle("theme");
  assert.equal(marketplaceCardStyle("brand").card, "site-theme-palette-1");
  assert.equal(marketplaceCardStyle("cream").card, "site-theme-palette-4");
  assert.ok(theme.card.includes("block-theme-card"), "โทนตามธีมต้องใช้คลาสกลาง");
  assert.ok(theme.eyebrow.includes("block-theme-accent-text"));
  assert.ok(theme.body.includes("block-theme-muted-text"));
  assert.equal(new Set(MARKETPLACE_CARD_TONE_VALUES).size, MARKETPLACE_CARD_TONE_VALUES.length, "โทนห้ามซ้ำ");
  assert.deepEqual([...MARKETPLACE_CARD_TONE_VALUES], [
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
  ]);
  assert.deepEqual(
    MARKETPLACE_CARD_TONE_VALUES.map((tone) => marketplaceCardTextSurface(tone)),
    ["palette-3", "palette-4", "palette-6", "palette-5", "ink", "palette-1", "palette-1", "palette-2", "palette-3", "palette-4", "palette-5", "palette-6", "theme"],
    "โทนการ์ดยังคงระบุพื้นผิวของตัวเอง แต่ตัวเลือกสีตัวอักษรใช้พาเลตต์ธีมได้ครบทุกสี",
  );

  /* ⚠️ การ์ดตามธีมเป็นผู้กำหนด foreground; ปุ่มร้านยังใช้พื้นขาวของตัวเอง */
  const fgOnYellow = block
    .split("\n")
    .filter((line) => line.includes("text-fg"))
    .filter((line) => !line.includes("block-theme-card") && !line.includes("bg-surface"));
  assert.deepEqual(fgOnYellow, [], "การ์ดตามธีมและปุ่มพื้นขาวต้องกำหนด foreground ผ่านคลาสพื้น");
  /* ปุ่มร้าน: ใช้พื้น raised ตามธีม และ foreground ที่จับคู่ไว้ */
  assert.ok(block.includes("block-theme-card block-theme-border text-fg"), "ปุ่มร้านต้องใช้ surface/foreground ตามธีม");
  /* anchor ต้องอยู่ในกรอบ (ไม่ลอยนอกการ์ด) */
  assert.ok(
    block.indexOf("id={WHERE_TO_BUY_ANCHOR}") < block.indexOf("market.cardStyle.card"),
    "anchor ต้องอยู่บนกรอบการ์ด (คลิกแล้วเลื่อนมาที่การ์ด ไม่ใช่ที่ว่างเหนือการ์ด)",
  );
  /* เลื่อนมาแล้วต้องไม่ถูกหัวเว็บบัง */
  assert.ok(block.includes("scroll-mt-40"), "ต้องมี scroll-mt กันหัวเว็บทับ (เหมือนดีไซน์เดิม)");
});

test("where-to-buy: รายการในบล็อกเป็นแหล่งแรก · ว่าง/ไม่ครบ = ถอยไปค่าเริ่มต้นจาก SITE", () => {
  const base = createBlock("marketplaceLinks", "m1");
  assert.equal(base.type, "marketplaceLinks");
  if (base.type !== "marketplaceLinks") return;

  /* ไม่มีรายการในบล็อก = ใช้ SITE + ป้าย/โลโก้จากพจนานุกรม (พฤติกรรมเดิม) */
  const fallback = marketplaceLinksView(base, "th");
  assert.equal(fallback.items.length, SITE.marketplaces.length);
  assert.equal(fallback.items.length, 7, "ค่าเริ่มต้นต้องมี 7 ปุ่ม");
  assert.equal(fallback.items[0]?.href, SITE.marketplaces[0]?.href);
  assert.equal(fallback.items[0]?.label, th.whereToBuy.marketplaces.shopee);
  assert.equal(fallback.items[0]?.logo?.path, SITE.marketplaces[0]?.logo);
  assert.equal(fallback.items[0]?.logo?.alt, "Shopee");
  assert.equal(fallback.items[0]?.brand, SITE.marketplaces[0]?.brand);
  assert.equal(fallback.retailNote, "", "บล็อกที่เว้นหมายเหตุไว้ต้องไม่แสดงข้อความทดแทน");
  assert.equal(fallback.eyebrow, "");

  /* ชุดเริ่มต้นที่ใช้เติมลงบล็อก = ชุดเดียวกับ fallback (ชื่อ/ลิงก์/โลโก้มาจากแหล่งเดียว) */
  const defaults = defaultMarketplaceItems();
  assert.equal(defaults.length, SITE.marketplaces.length);
  assert.equal(defaults[0]?.href, SITE.marketplaces[0]?.href);
  assert.equal(defaults[0]?.label.th, th.whereToBuy.marketplaces.shopee);
  assert.equal(defaults[0]?.label.en, "Waiwai");
  assert.equal(defaults[0]?.logo?.altTh, "Shopee");
  assert.equal(defaults[0]?.brand, SITE.marketplaces[0]?.brand);
  assert.equal(defaults.some((item) => item.id === "lineShop"), false, "LINE Shop ต้องถูกถอด");

  /* Shopee/Lazada ต้องมีแบรนด์ Waiwai + Serda แยกกันชัดเจน */
  const shopeeBrands = defaults.filter((item) => item.logo?.altTh === "Shopee").map((item) => item.label.th);
  const lazadaBrands = defaults.filter((item) => item.logo?.altTh === "Lazada").map((item) => item.label.th);
  assert.deepEqual(shopeeBrands, ["Waiwai", "Serda"]);
  assert.deepEqual(lazadaBrands, ["Waiwai", "Serda"]);

  /* มีรายการในบล็อก = ใช้รายการนั้น (ชื่อ/ลิงก์/eyebrow/retailNote) */
  const custom: MarketplaceLinksBlock = {
    ...base,
    eyebrow: { th: "ช่องทางอย่างเป็นทางการ", en: "" },
    retailNote: { th: "", en: "" },
    items: [
      {
        id: "shop-1",
        label: { th: "ร้านทดสอบ", en: "Test shop" },
        href: "https://example.test/shop",
        logo: null,
        brand: null,
      },
    ],
  };
  const view = marketplaceLinksView(custom, "th");
  assert.deepEqual(view.items, [
    { id: "shop-1", label: "ร้านทดสอบ", href: "https://example.test/shop", logo: null, brand: null },
  ]);
  assert.equal(view.eyebrow, "ช่องทางอย่างเป็นทางการ");
  assert.equal(view.retailNote, "", "retailNote ว่าง = ไม่แสดง");
  assert.equal(marketplaceLinksView({ ...custom, retailNote: { th: "หมายเหตุใหม่", en: "Updated note" } }, "th").retailNote, "หมายเหตุใหม่");
  assert.equal(marketplaceLinksView({ ...custom, retailNote: { th: "หมายเหตุใหม่", en: "" } }, "en").retailNote, "", "หมายเหตุที่ว่างในภาษานั้นไม่ควรถอยไปแสดงภาษาอื่น");

  const editedDocument = setBlockText(
    { page: "home", blocks: [{ ...custom, retailNote: { th: "หมายเหตุเดิม", en: "Previous note" } }] },
    "m1",
    "retailNote",
    "th",
    "",
  );
  const parsedEditedDocument = parseBlockDocument("home", editedDocument);
  assert.equal(parsedEditedDocument.ok, true);
  if (parsedEditedDocument.ok) {
    const editedBlock = parsedEditedDocument.document.blocks[0];
    assert.equal(editedBlock?.type, "marketplaceLinks");
    if (editedBlock?.type === "marketplaceLinks") {
      assert.deepEqual(editedBlock.retailNote, { th: "", en: "Previous note" }, "การลบต้องคงค่า TH ว่างและไม่ลบ EN");
      assert.equal(marketplaceLinksView(editedBlock, "th").retailNote, "", "ค่าที่ลบแล้วต้องถึงหน้าบ้านเป็นค่าว่าง");
    }
  }
  assert.equal(view.isEmpty, false);

  /* รายการที่ไม่มีลิงก์ถูกข้าม → ถอยไปค่าเริ่มต้น (ไม่เรนเดอร์ปุ่มที่พาไปที่ว่าง) */
  const incomplete = marketplaceLinksView(
    {
      ...custom,
      items: [{ id: "shop-2", label: { th: "ยังไม่มีลิงก์", en: "" }, href: "", logo: null, brand: null }],
    },
    "th",
  );
  assert.equal(incomplete.items[0]?.id, SITE.marketplaces[0]?.id);
});

test("where-to-buy: ชื่อร้าน/ลิงก์มาจากแหล่งความจริงเดียว + ไม่มีข้อมูล = ไม่เรนเดอร์", () => {
  const marketplace = codeOf("lib/blocks/marketplace-links.ts");
  /* ลิงก์ร้านต้องมาจาก SITE (fallback) + รายการที่แก้ในบล็อก (แหล่งแรก) */
  assert.ok(marketplace.includes("SITE"), "ต้องอ่านลิงก์ร้านเริ่มต้นจาก SITE");
  assert.ok(marketplace.includes("block.items"), "ต้องอ่านรายการที่แก้ในบล็อก");
  const renderer = codeOf("features/blocks/block-renderer.tsx");
  assert.ok(renderer.includes("marketplaceLinksView(block, language)"), "ตัวเรนเดอร์ต้องใช้วิวจากชั้นข้อมูล");
  assert.ok(renderer.includes("if (market.isEmpty) return null"), "ไม่มีข้อมูลร้าน = ไม่เรนเดอร์บล็อก");
  assert.ok(renderer.includes("item.logo"), "ตัวเรนเดอร์ต้องใช้โลโก้เป็นภาพหลักบนปุ่ม");
  assert.ok(renderer.includes("item.brand"), "ตัวเรนเดอร์ต้องแสดงจุดสีแบรนด์");
  assert.ok(renderer.includes("hover:-translate-y-1"), "ปุ่มต้องมีเอฟเฟกต์เมื่อชี้");
  assert.ok(renderer.includes("cursor-pointer"), "ปุ่มต้องแสดง pointer");
  assert.ok(renderer.includes("rounded-2xl"), "ปุ่มต้องมีขอบมน");

  /* แผงแก้ต้องมีปุ่มเพิ่ม/ลบ + ช่องชื่อ/ลิงก์/โลโก้/ป้ายแบรนด์ (ย้ายมาจากหน้าจอเนื้อหาเดิม) */
  const builder = codeOf("features/admin/ui/block-builder.tsx");
  for (const needle of [
    "addMarketplaceLink",
    "removeMarketplaceLink",
    "setMarketplaceLinkLabel",
    "setMarketplaceLinkHref",
    "setMarketplaceLinkLogo",
    "setMarketplaceLinkBrand",
    "setMarketplaceCardTone",
    "seedMarketplaceItems",
    "blockMarketplaceLinks",
    "blockMarketplaceCardTone",
    "blockMarketplaceLogoLabel",
    "blockMarketplaceBrandLabel",
    "blockMarketplaceBrandWaiwai",
    "blockUseDefaultMarketplaceLinks",
  ]) {
    assert.ok(builder.includes(needle), `แผงบล็อกต้องมี: ${needle}`);
  }

  const start = builder.indexOf('case "marketplaceLinks":');
  const end = builder.indexOf('case "newsShowcase":');
  const marketplaceInspector = builder.slice(start, end);
  const bodyInput = marketplaceInspector.indexOf('idBase={`${base}-body`}');
  const cardTone = marketplaceInspector.indexOf('id={`${base}-market-card-tone`}');
  const styleControls = marketplaceInspector.indexOf("{styleSection}");
  const links = marketplaceInspector.indexOf("strings.blockMarketplaceLinks");
  const logoUpload = marketplaceInspector.indexOf("<ImageDrop");
  assert.ok(bodyInput >= 0 && bodyInput < cardTone, "ชุดสีกรอบควรอยู่ติดกับช่องข้อความ");
  assert.ok(cardTone < styleControls && styleControls < links, "ชุดตั้งค่าบล็อกควรอยู่หลังข้อความและก่อนรายการร้าน");
  assert.ok(links < logoUpload, "การตั้งค่าสี/ขนาดต้องมาก่อนการอัปโหลดโลโก้ร้าน");
  assert.ok(builder.includes('{block.type === "marketplaceLinks" ? null : styleSection}'), "ชุดตั้งค่าห้ามซ้ำท้ายแผงร้านค้า");
});
