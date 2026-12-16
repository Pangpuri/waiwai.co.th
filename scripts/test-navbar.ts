import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { PRIMARY_NAV } from "@/features/shell/nav";
import { resolveTopbarView } from "@/lib/chrome/navbar-view";
import { th } from "@/lib/i18n/messages/th";
import {
  MAX_NAV_BUTTONS,
  applyPageMenu,
  MAX_NAV_ITEMS,
  NAV_ICON_KEYS,
  NAVBAR_PAGE_KEY,
  defaultNavbarConfig,
  navbarButtonBackgroundChoices,
  navbarButtonTextColorOptions,
  navbarErrorsOf,
  parseNavbarConfig,
  validateNavbarConfig,
} from "@/lib/chrome/navbar";
import { SITE_THEMES, THEME_PALETTE_SLOTS, themePaletteOptions } from "@/lib/chrome/theme";

/** เทสต์ตั้งค่าแถบเมนู (ผู้ใช้สั่ง รอบที่ 53) — ต้องไม่เปลี่ยนพฤติกรรมเดิมเมื่อยังไม่ตั้งค่า */

test("navbar: ค่าเริ่มต้น = เมนูปัจจุบันในโค้ด (ไม่เปลี่ยนพฤติกรรมเดิม)", () => {
  const config = defaultNavbarConfig(th);

  assert.equal(config.items.length, PRIMARY_NAV.length);
  assert.deepEqual(config.items.map((item) => item.id), PRIMARY_NAV.map((item) => item.id));
  assert.deepEqual(config.items.map((item) => item.href), PRIMARY_NAV.map((item) => item.path));
  assert.equal(config.items[0]?.label.th, th.nav.home);

  assert.equal(config.buttons.length, 1, "ปุ่ม CTA เดิมยังอยู่");
  assert.equal(config.buttons[0]?.background, "palette-1");
  assert.equal(config.buttons[0]?.textColor, "auto");
  assert.equal(config.buttons[0]?.position, "right");

  assert.equal(config.logo, null, "ยังไม่มีไฟล์โลโก้ ⇒ ใช้ wordmark เดิม");
  assert.equal(config.topbar.enabled, true);
  assert.equal(config.topbar.message.th, th.topbar.announcement);
  assert.equal(config.topbar.linkLabel.th, th.topbar.announcementLink);
  assert.equal(config.topbar.href, "/news");
  assert.equal(config.topbar.background, "auto", "ค่าเริ่มต้น = เหลือง/แดง + ดำ/ขาวในโหมดมืด");
  assert.equal(navbarErrorsOf(validateNavbarConfig(config)).length, 0, "ค่าเริ่มต้นต้องผ่านการตรวจ");
});

test("navbar: คีย์ในฐานข้อมูลคือ chrome-navbar (ไม่ชนกับหน้าอื่น)", () => {
  assert.equal(NAVBAR_PAGE_KEY, "chrome-navbar");
});

test("navbar: อ่านค่าที่แก้จากหน้าจอได้ + เติมค่าเริ่มต้นให้ช่องที่ไม่ได้ส่ง", () => {
  const outcome = parseNavbarConfig(
    {
      background: "brand",
      height: "tall",
      logoSize: "lg",
      logo: { path: "/media/logo1", altTh: "โลโก้ไวไว" },
      topbar: {
        enabled: true,
        message: { th: "ประกาศใหม่", en: "New announcement" },
        linkLabel: { th: "อ่านต่อ", en: "Read more" },
        href: "/news",
        background: "ink",
      },
      items: [{ id: "home", label: { th: "หน้าแรก", en: "Home" }, href: "/", icon: "star" }],
      buttons: [{ id: "b1", label: { th: "สั่งซื้อ", en: "Shop" }, href: "https://shop.example", icon: "cart", tone: "contrast", position: "left" }],
    },
    th,
  );

  assert.equal(outcome.ok, true);
  assert.ok(outcome.ok);
  assert.equal(outcome.config.background, "brand");
  assert.equal(outcome.config.topbar.background, "ink");
  assert.equal(outcome.config.topbar.message.th, "ประกาศใหม่");
  assert.equal(outcome.config.logo?.path, "/media/logo1");
  assert.equal(outcome.config.items[0]?.icon, "star");
  assert.equal(outcome.config.buttons[0]?.background, "ink", "tone เก่า contrast ต้องแปลงเป็นพื้นดำ");
  assert.equal(outcome.config.buttons[0]?.textColor, "auto");
  assert.equal(outcome.config.buttons[0]?.position, "left");
});

test("navbar buttons: เลือกสีพื้น/สีตัวอักษรตามพาเลตต์ของธีมที่เลือก", () => {
  for (const { value: siteTheme } of SITE_THEMES) {
    const palette = themePaletteOptions(siteTheme);

    const backgrounds = navbarButtonBackgroundChoices(siteTheme);
    const backgroundPalette = backgrounds.filter((option) =>
      THEME_PALETTE_SLOTS.includes(option.value as (typeof THEME_PALETTE_SLOTS)[number]),
    );
    assert.deepEqual(backgroundPalette, palette, `${siteTheme}: สีพื้นปุ่มต้องตรงกับ 6 สีของธีม`);
    assert.deepEqual(
      backgrounds
        .filter((option) => !THEME_PALETTE_SLOTS.includes(option.value as (typeof THEME_PALETTE_SLOTS)[number]))
        .map((option) => option.value),
      ["ink", "outline"],
      `${siteTheme}: ตัวเลือกพิเศษต้องมีแค่ดำ/เส้นขอบ`,
    );

    const textColors = navbarButtonTextColorOptions(siteTheme, "auto");
    assert.deepEqual(textColors.map((option) => option.value), ["auto", ...THEME_PALETTE_SLOTS]);
    assert.deepEqual(textColors.slice(1).map((option) => option.label), palette.map((option) => option.label));
    assert.deepEqual(textColors.slice(1).map((option) => option.swatchClass), palette.map((option) => option.swatchClass));
  }

  const parsed = parseNavbarConfig(
    {
      buttons: [
        {
          id: "shop-online",
          label: { th: "สั่งซื้อสินค้าออนไลน์", en: "Online Shop" },
          href: "/#where-to-buy",
          icon: "cart",
          background: "palette-3",
          textColor: "palette-6",
          position: "right",
        },
      ],
    },
    th,
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.config.buttons[0]?.background, "palette-3");
    assert.equal(parsed.config.buttons[0]?.textColor, "palette-6");
  }

  const invalid = parseNavbarConfig(
    {
      buttons: [
        { id: "x", label: { th: "ปุ่ม", en: "" }, href: "/", icon: "none", background: "palette-99", textColor: "neon" },
      ],
    },
    th,
  );
  assert.equal(invalid.ok, true);
  if (invalid.ok) {
    assert.equal(invalid.config.buttons[0]?.background, "palette-1", "ค่าสีพื้นไม่ถูกต้อง ⇒ ตำแหน่งสีเริ่มต้น");
    assert.equal(invalid.config.buttons[0]?.textColor, "auto", "ค่าสีตัวอักษรไม่ถูกต้อง ⇒ อัตโนมัติ");
  }
});

test("navbar: ค่าที่ไม่รู้จักถูกแทนด้วยค่าเริ่มต้น (ไม่พังทั้งก้อน)", () => {
  const outcome = parseNavbarConfig(
    { background: "ม่วงนีออน", height: "สูงมาก", icon: "x", topbar: { background: "ม่วงนีออน", enabled: "yes" } },
    th,
  );
  assert.equal(outcome.ok, true);
  assert.ok(outcome.ok);
  assert.equal(outcome.config.background, "surface");
  assert.equal(outcome.config.height, "normal");
  assert.equal(outcome.config.topbar.background, "auto", "พื้นแถบประกาศที่ไม่รู้จัก ⇒ อัตโนมัติ");
  assert.equal(outcome.config.topbar.enabled, true, "ค่า enabled ที่ไม่ใช่ boolean ⇒ ค่าเริ่มต้น");

  const nullTopbar = parseNavbarConfig({ topbar: null }, th);
  assert.equal(nullTopbar.ok, true, "topbar = null ถือว่าไม่ได้ตั้งค่า (ไม่ทำให้ navbar พัง)");
  if (nullTopbar.ok) assert.equal(nullTopbar.config.topbar.background, "auto");
});

test("★ topbar: ข้อความ/ลิงก์/พื้น เลือกได้ + auto รองรับโหมดมืด + ปิดแล้วไม่เรนเดอร์", () => {
  const base = defaultNavbarConfig(th).topbar;

  const auto = resolveTopbarView(base, "th", th);
  assert.ok(auto !== null);
  assert.equal(auto.message, th.topbar.announcement);
  assert.equal(auto.linkLabel, th.topbar.announcementLink);
  assert.equal(auto.href, "/th/news", "ลิงก์ในเว็บต้องเติม prefix ภาษา");
  assert.match(auto.className, /site-picked-yellow dark:site-color-ink/, "สีอัตโนมัติต้องตามตัวแปรสีธีมและสลับเป็นดำในโหมดมืด");
  assert.match(auto.linkClassName, /dark:text-on-brand/);

  const ink = resolveTopbarView(
    { ...base, background: "ink", message: { th: "ข้อความใหม่", en: "" }, href: "/contact" },
    "th",
    th,
  );
  assert.ok(ink !== null);
  assert.equal(ink.message, "ข้อความใหม่");
  assert.equal(ink.href, "/th/contact");
  assert.match(ink.className, /site-color-ink/);
  assert.doesNotMatch(ink.className, /bg-brand-yellow/);

  assert.equal(resolveTopbarView({ ...base, enabled: false }, "th", th), null, "ปิดไว้ = ไม่มีแถบ");
  assert.equal(
    resolveTopbarView({ ...base, message: { th: "   ", en: "" } }, "th", th),
    null,
    "ข้อความว่าง = ไม่มีแถบ",
  );

  const noLink = resolveTopbarView({ ...base, href: "", linkLabel: { th: "", en: "" } }, "th", th);
  assert.ok(noLink !== null);
  assert.equal(noLink.href, "", "ไม่มีลิงก์ = ไม่แสดงลิงก์");
  assert.equal(noLink.linkLabel, "");

  const external = resolveTopbarView(
    { ...base, href: "https://example.test/activity", linkLabel: { th: "กิจกรรม", en: "Activity" } },
    "en",
    th,
  );
  assert.equal(external?.href, "https://example.test/activity", "ลิงก์ภายนอกคงเดิม");
  assert.equal(external?.linkLabel, "Activity");

  /* สายไฟ UI: หน้าเว็บอ่านค่าจาก view และหน้าจอหลังบ้านมีช่องครบ */
  const header = readFileSync("features/shell/ui/site-header.tsx", "utf8");
  assert.ok(header.includes("view.topbar.message"), "หัวเว็บต้องใช้ข้อความจากค่าตั้ง");
  assert.ok(header.includes("view.topbar.href"), "หัวเว็บต้องใช้ลิงก์จากค่าตั้ง");
  assert.equal(header.includes("messages.topbar.announcement"), false, "ห้ามเหลือข้อความตายตัวในหัวเว็บ");

  const editor = readFileSync("features/admin/ui/navbar-editor.tsx", "utf8");
  assert.ok(editor.includes("topbarBackgroundChoices"), "หน้าจอต้องใช้พาเลตต์ตามธีมสำหรับแถบประกาศ");
  assert.ok(editor.includes("navbarTopbarMessageTh"), "หน้าจอต้องมีช่องข้อความไทย");
  assert.ok(editor.includes("setTopbar"), "หน้าจอต้องแก้ค่า topbar ได้");
});

test("navbar: เมนู/ปุ่ม ถูกตัดตามเพดาน", () => {
  const many = Array.from({ length: MAX_NAV_ITEMS + 5 }, (_unused, index) => ({
    id: `i${index}`,
    label: { th: `เมนู ${index}`, en: "" },
    href: "/x",
    icon: "none",
  }));
  const buttons = Array.from({ length: MAX_NAV_BUTTONS + 3 }, (_unused, index) => ({
    id: `b${index}`,
    label: { th: `ปุ่ม ${index}`, en: "" },
    href: "/y",
    icon: "none",
    background: "palette-1",
    textColor: "auto",
    position: "right",
  }));

  const outcome = parseNavbarConfig({ items: many, buttons }, th);
  assert.equal(outcome.ok, true);
  assert.ok(outcome.ok);
  assert.equal(outcome.config.items.length, MAX_NAV_ITEMS);
  assert.equal(outcome.config.buttons.length, MAX_NAV_BUTTONS);
});

test("navbar: ตรวจความถูกต้อง — เมนูว่าง/ลิงก์อันตราย/โลโก้ไม่มีคำอธิบาย", () => {
  const base = defaultNavbarConfig(th);

  const noItems = { ...base, items: [] };
  assert.ok(navbarErrorsOf(validateNavbarConfig(noItems)).some((entry) => entry.code === "no-items"));

  const badHref = { ...base, items: [{ id: "x", label: { th: "อันตราย", en: "" }, href: "javascript:alert(1)", icon: "none" as const }] };
  assert.ok(navbarErrorsOf(validateNavbarConfig(badHref)).some((entry) => entry.code === "bad-href"));

  const noAlt = { ...base, logo: { path: "/media/a", altTh: "", altEn: "" } };
  assert.ok(navbarErrorsOf(validateNavbarConfig(noAlt)).some((entry) => entry.code === "missing-alt"));

  const urlLogo = { ...base, logo: { path: "https://example.test/logo.png", altTh: "โลโก้", altEn: "" } };
  assert.ok(navbarErrorsOf(validateNavbarConfig(urlLogo)).some((entry) => entry.code === "media-path-is-url"));

  const emptyTopbar = { ...base, topbar: { ...base.topbar, message: { th: "  ", en: "" } } };
  assert.ok(navbarErrorsOf(validateNavbarConfig(emptyTopbar)).some((entry) => entry.path === "topbar.message.th"));

  const badTopbarHref = { ...base, topbar: { ...base.topbar, href: "javascript:alert(1)" } };
  assert.ok(navbarErrorsOf(validateNavbarConfig(badTopbarHref)).some((entry) => entry.path === "topbar.href"));

  const missingLinkLabel = { ...base, topbar: { ...base.topbar, linkLabel: { th: "", en: "Read" } } };
  assert.ok(navbarErrorsOf(validateNavbarConfig(missingLinkLabel)).some((entry) => entry.path === "topbar.linkLabel.th"));

  /* ปิดแถบไว้ = ไม่ต้องมีข้อความ/ลิงก์ (แต่ปุ่มบันทึกยังใช้ได้) */
  const disabled = {
    ...base,
    topbar: { ...base.topbar, enabled: false, message: { th: "", en: "" }, linkLabel: { th: "", en: "" }, href: "javascript:alert(1)" },
  };
  assert.equal(navbarErrorsOf(validateNavbarConfig(disabled)).length, 0);
});

test("navbar: รายการไอคอนมีครบตามที่ประกาศ และมี 'ไม่มีไอคอน'", () => {
  assert.ok(NAV_ICON_KEYS.length >= 10);
  assert.equal(NAV_ICON_KEYS[0]?.value, "none");
  assert.equal(new Set(NAV_ICON_KEYS.map((entry) => entry.value)).size, NAV_ICON_KEYS.length, "คีย์ไอคอนห้ามซ้ำ");
});

/* ── ชื่อเมนูมาจาก "ชื่อหน้า" (W1 — รอบที่ 61) ─────────────────────────────── */

test("applyPageMenu: ใช้ชื่อหน้าทับป้ายเมนูของ navbar", () => {
  const base = defaultNavbarConfig(th);
  const next = applyPageMenu(base, { labels: { products: { th: "สินค้าของเรา", en: "Our products" } }, hidden: [] });

  const products = next.items.find((item) => item.id === "products");
  assert.equal(products?.label.th, "สินค้าของเรา");
  assert.equal(products?.label.en, "Our products");

  /* รายการที่ไม่มีหน้าคู่กันต้องไม่ถูกแตะ */
  assert.equal(next.items.length, base.items.length);
  assert.equal(next.items[0]?.label.th, base.items[0]?.label.th);
});

test("applyPageMenu: หน้าที่ปิด 'แสดงในเมนู' ถูกซ่อน", () => {
  const base = defaultNavbarConfig(th);
  const next = applyPageMenu(base, { labels: {}, hidden: ["news", "careers"] });

  assert.equal(next.items.some((item) => item.id === "news"), false);
  assert.equal(next.items.some((item) => item.id === "careers"), false);
  assert.equal(next.items.length, base.items.length - 2);
});

test("applyPageMenu: ถ้าซ่อนจนไม่เหลือเมนูเลย = คงของเดิม (ไม่ทำเมนูหายทั้งแถบ)", () => {
  const base = defaultNavbarConfig(th);
  const next = applyPageMenu(base, { labels: {}, hidden: base.items.map((item) => item.id) });
  assert.equal(next.items.length, base.items.length);
});

test("applyPageMenu: ปุ่มที่เพิ่มเองไม่ถูกแตะ (ไม่ใช่หน้า)", () => {
  const base = defaultNavbarConfig(th);
  const next = applyPageMenu(base, { labels: { "my-button": { th: "ไม่ควรใช้", en: "nope" } }, hidden: [] });
  assert.equal(next.buttons.length, base.buttons.length);
  assert.equal(next.buttons[0]?.label.th, base.buttons[0]?.label.th);
});
