import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * เทสต์กรอบเนื้อหาหลังบ้าน (รอบ 443) — ขนาด "การ์ด" มาตรฐานเดียวทุกหน้า
 *
 * คำสั่งเจ้าของ (2026-12-30):
 *   "ทำหลังบ้านให้มันใหญ่เป็นมาตรฐานเดียวกันทุกหน้า หมายถึงขนาดการ์ด … อ้างอิงไซส์
 *    admin/builder/chrome คือเต็มจอ … เว้นแค่หน้า admin/users และ admin/account …
 *    เต็มความกว้างกันไปเลย จะเล็กจะใหญ่ให้มันขึ้นอยู่กับจอผู้ใช้หลังบ้านเอง"
 *
 * กติกาที่ล็อกไว้:
 *  - หน้าหลังบ้านทุกหน้าจอเครื่องมือใช้ utility `admin-page` (width 100% · ไม่จำกัด max-width)
 *  - ห้ามมี `<main>` ของหน้าหลังบ้านที่ยังติด `max-w-*` หรือ `container-site` (ยกเว้นหน้าที่ตั้งใจให้แคบ)
 *  - หน้าแคบที่ตั้งใจ: users · account (คำสั่งเจ้าของ) + login · denied · not-found (หน้าพิเศษ)
 */

const ROOT = process.cwd();
const sourceOf = (relative: string): string => readFileSync(path.join(ROOT, relative), "utf8");

const WIDE_PAGES = [
  "app/admin/page.tsx",
  "app/admin/activity/page.tsx",
  "app/admin/builder/[page]/page.tsx",
  "app/admin/builder/chrome/page.tsx",
  "app/admin/careers/page.tsx",
  "app/admin/careers/new/page.tsx",
  "app/admin/careers/[id]/page.tsx",
  "app/admin/hero/page.tsx",
  "app/admin/inbox/page.tsx",
  "app/admin/manual/page.tsx",
  "app/admin/media/page.tsx",
  "app/admin/news/page.tsx",
  "app/admin/news/[id]/page.tsx",
  "app/admin/preview-links/page.tsx",
  "app/admin/product-categories/page.tsx",
  "app/admin/products/page.tsx",
  "app/admin/products/[id]/page.tsx",
  "app/admin/recipes/page.tsx",
  "app/admin/recipes/[id]/page.tsx",
  "app/admin/settings/page.tsx",
  "app/admin/trash/page.tsx",
] as const;

const NARROW_WIDTH_CLASSES: Readonly<Record<string, string>> = {
  "app/admin/users/page.tsx": "max-w-5xl",
  "app/admin/account/page.tsx": "max-w-3xl",
  "app/admin/login/page.tsx": "max-w-md",
  "app/admin/denied/page.tsx": "max-w-2xl",
  "app/admin/not-found.tsx": "max-w-2xl",
};

function walkPageFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walkPageFiles(full));
    else if (entry === "page.tsx") files.push(full);
  }
  return files;
}

test("admin layout: ทุกหน้าหลังบ้านใช้กรอบเต็มความกว้าง admin-page (ไม่มี max-w/container-site ใน <main>)", () => {
  for (const relative of WIDE_PAGES) {
    const source = sourceOf(relative);
    assert.ok(source.includes("admin-page"), `${relative}: ต้องใช้กรอบ admin-page`);

    const mainTags = source.match(/<main\b[^>]*>/g) ?? [];
    for (const tag of mainTags) {
      assert.ok(tag.includes("admin-page"), `${relative}: <main> ต้องมีคลาส admin-page (ได้ ${tag})`);
      assert.equal(/max-w-/.test(tag), false, `${relative}: <main> ต้องไม่จำกัด max-w (ได้ ${tag})`);
      assert.equal(tag.includes("container-site"), false, `${relative}: <main> ต้องไม่ใช้ container-site (ได้ ${tag})`);
    }
    assert.equal(source.includes("container-site"), false, `${relative}: ยังหลงเหลือ container-site`);
  }
});

test("admin layout: หน้าหลังบ้านใหม่ที่มี <main> ต้องถูกบังคับมาตรฐานเดียวกันอัตโนมัติ (สแกนทุก page.tsx)", () => {
  const narrowSet = new Set(Object.keys(NARROW_WIDTH_CLASSES).map((file) => path.join(ROOT, file)));
  const pages = walkPageFiles(path.join(ROOT, "app", "admin"));
  assert.ok(pages.length >= 20, "ต้องพบหน้าหลังบ้านครบ (กันสแกนพลาดโฟลเดอร์)");

  for (const full of pages) {
    const relative = path.relative(ROOT, full).split(path.sep).join("/");
    if (narrowSet.has(full)) continue;

    const source = readFileSync(full, "utf8");
    const mainTags = source.match(/<main\b[^>]*>/g) ?? [];
    if (mainTags.length === 0) {
      /* หน้าทางผ่าน/404 ที่ไม่มี markup (redirect / notFound) หรือหน้า hero ที่ใช้ div ครอบ */
      if (relative === "app/admin/hero/page.tsx") {
        assert.ok(source.includes("admin-page"), "app/admin/hero/page.tsx ต้องใช้ admin-page");
      }
      continue;
    }
    for (const tag of mainTags) {
      assert.ok(tag.includes("admin-page"), `${relative}: <main> ใหม่ต้องใช้ admin-page (ได้ ${tag})`);
      assert.equal(/max-w-/.test(tag), false, `${relative}: <main> ใหม่ห้ามจำกัด max-w (ได้ ${tag})`);
    }
  }
});

test("admin layout: หน้า users/account (คำสั่งเจ้าของ) และ login/error คงกรอบแคบเดิม", () => {
  for (const [relative, widthClass] of Object.entries(NARROW_WIDTH_CLASSES)) {
    const source = sourceOf(relative);
    assert.ok(source.includes(widthClass), `${relative}: ต้องคงความกว้างเดิม (${widthClass})`);
    assert.equal(source.includes("admin-page"), false, `${relative}: ต้องไม่ถูกเปลี่ยนเป็น admin-page`);
  }
});

test("admin layout: utility admin-page เต็มความกว้าง ไม่มี max-width และยังคง padding มือถือ/เดสก์ท็อป", () => {
  const css = sourceOf("app/globals.css");
  const start = css.indexOf("@utility admin-page");
  assert.ok(start >= 0, "ต้องมี @utility admin-page ใน app/globals.css");
  const block = css.slice(start, css.indexOf("\n}", start) + 2);
  assert.ok(block.includes("width: 100%"), "admin-page ต้องกว้าง 100%");
  assert.ok(block.includes("max-width: none"), "admin-page ต้องไม่จำกัด max-width (ขนาดขึ้นกับจอผู้ใช้)");
  assert.ok(block.includes("padding-inline: 1.25rem"), "padding มือถือต้องเป็น 1.25rem");
  assert.ok(block.includes("padding-inline: 2rem"), "padding เดสก์ท็อปต้องเป็น 2rem");

  /* หน้าเว็บสาธารณะยังใช้ container-site (max 80rem) เหมือนเดิม — ห้ามเปลี่ยนพ่วง */
  const publicStart = css.indexOf("@utility container-site");
  assert.ok(publicStart >= 0);
  const publicBlock = css.slice(publicStart, css.indexOf("\n}", publicStart) + 2);
  assert.ok(publicBlock.includes("max-width: 80rem"), "container-site ของหน้าบ้านต้องคง max-width 80rem");
});

test("admin layout: โครง layout หลังบ้านเปิดพื้นที่เนื้อหา flex-1 ให้การ์ดเต็มความกว้างจริง", () => {
  const layout = sourceOf("app/admin/layout.tsx");
  assert.ok(layout.includes('className="min-w-0 flex-1"'), "เนื้อหาหลังบ้านต้องเป็น flex-1 (กว้างตามพื้นที่เหลือของจอ)");
});
