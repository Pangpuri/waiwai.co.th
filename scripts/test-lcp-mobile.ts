import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { FAVICON_ICON_PX, faviconLinkFor, logoResponsiveSources } from "@/lib/brand/assets";
import { parseMediaResizeWidth } from "@/lib/media/image-info";

/**
 * LCP มือถือ (รอบ 410) — กันไม่ให้แก้กลับเป็นปัญหาเดิม
 *
 * สาเหตุที่วัดได้จริงบน production (Chrome mobile throttle 1.6 Mbps + CPU 4x):
 * 1. ป้ายประกาศไว้อาลัยมี `<img src={active.src}>` ตัว invisible โหลดไฟล์ต้นฉบับ 320KB ทุกหน้า
 *    → แย่ง bandwidth กับ LCP image
 * 2. Hero slider โหลดภาพทุกสไลด์พร้อมกัน (absolute ใน viewport ⇒ loading="lazy" ไม่ช่วย)
 * 3. Scroll reveal ซ่อน section 2 ไว้ก่อน JS hydrate → LCP ข้อความ/ภาพในจอแรกช้า
 * 4. การ์ดแรกของ recipes/news/certifications เป็น loading="lazy"
 */

const read = (path: string): string => readFileSync(path, "utf8");

test("LCP: ป้ายประกาศไว้อาลัยไม่มี <img> ตัวกำหนดขนาดที่โหลดไฟล์ต้นฉบับซ้ำ", () => {
  const notice = read("features/shell/ui/mourning-notice.tsx");
  const css = read("app/globals.css");

  assert.ok(!notice.includes("src={active.src}"), "ห้ามมี <img src={active.src}> ตัว invisible (โหลดต้นฉบับ 320KB)");
  assert.ok(!notice.includes('className="invisible block h-auto'), "ห้ามมี hidden sizer img");
  assert.ok(css.includes("div:has(> img[data-mourning-frame])"), "ยังต้องล็อกขนาดกรอบด้วย CSS :has()");
  const rule = css.slice(css.indexOf("div:has(> img[data-mourning-frame])"));
  assert.ok(rule.includes("aspect-ratio: 3 / 1") && rule.includes("overflow: hidden"));
});

test("LCP: hero slider รอภาพแรกโหลดก่อนแล้วค่อย mount สไลด์อื่น (มี fallback กันภาพแรกพัง)", () => {
  const slider = read("features/home/ui/hero-slider.tsx");

  assert.ok(slider.includes("const DEFERRED_SLIDES_FALLBACK_MS = 6000;"));
  assert.ok(slider.includes("const [othersReady, setOthersReady] = useState(false);"));
  assert.ok(slider.includes("if (total <= 1) return;"), "ภาพเดียวต้องไม่รอ/ไม่ defer");
  assert.ok(slider.includes("first?.addEventListener(\"error\", ready, { once: true });"), "ภาพแรก error ต้องปล่อยสไลด์อื่นต่อ");
  assert.ok(slider.includes("window.setTimeout(ready, DEFERRED_SLIDES_FALLBACK_MS)"), "ต้องมี timeout กันค้าง");
  assert.ok(slider.includes("position === 0 || othersReady || isActive ? ("), "สไลด์แรก/ที่กำลังแสดง/หลังพร้อมเท่านั้นที่ render");
  assert.ok(slider.includes("fetchPriority={position === 0 ? \"high\" : \"auto\"}"), "ภาพแรกยังต้อง high priority");
});

test("LCP: การ์ดแรกของ recipes / news / certifications ต้อง eager + fetchPriority high", () => {
  const facade = read("features/recipes/ui/video-facade.tsx");
  const recipeList = read("features/recipes/ui/recipe-video-list.tsx");
  assert.ok(facade.includes("loading={eager ? \"eager\" : \"lazy\"}"));
  assert.ok(facade.includes("fetchPriority={eager ? \"high\" : \"auto\"}"));
  assert.ok(recipeList.includes("eager={index === 0}"), "เมนูแรกต้อง eager");

  const newsList = read("features/news/ui/news-list.tsx");
  assert.ok(newsList.includes("loading={eager ? \"eager\" : \"lazy\"}"));
  assert.ok(newsList.includes("fetchPriority={eager ? \"high\" : \"auto\"}"));
  assert.ok(newsList.includes("<NewsCard record={record} language={language} strings={strings} eager={index === 0} />"));

  const gallery = read("features/about/ui/certification-gallery.tsx");
  assert.ok(gallery.includes("loading={index === 0 ? \"eager\" : \"lazy\"}"));
  assert.ok(gallery.includes("fetchPriority={index === 0 ? \"high\" : \"auto\"}"));
  assert.ok(gallery.includes("70vw"), "การ์ดใบรับรองมือถือต้องไม่ขอภาพ 1200w");
});

test("LCP: ภาพข่าวมือถือเลือก 828w ไม่ใช่ 1080w (ประหยัด bandwidth)", () => {
  const body = read("features/news/ui/news-body.tsx");
  assert.ok(body.includes('sizes="(max-width: 480px) 70vw, (max-width: 768px) 92vw, 720px"'));
});

test("LCP: โลโก้ที่อัปโหลด (header/footer) ต้องไม่แย่ง bandwidth กับภาพ LCP", () => {
  const header = read("features/shell/ui/site-header.tsx");
  const footer = read("features/shell/ui/site-footer.tsx");

  assert.ok(header.includes("fetchPriority=\"low\""), "โลโก้ header ต้องเป็น fetchPriority low");
  assert.ok(footer.includes("loading=\"lazy\""), "โลโก้ footer ต้อง lazy (อยู่ใต้จอแรก)");
});

test("LCP: แกลเลอรีบล็อก (หน้าตรวจสอบ/ใบรับรอง) มือถือต้องไม่ขอภาพ 1200w", () => {
  const gallery = read("features/blocks/ui/gallery-lightbox.tsx");
  assert.ok(gallery.includes("2: \"(max-width: 640px) 70vw, 50vw\""));
  assert.ok(gallery.includes("3: \"(max-width: 640px) 70vw, (max-width: 1024px) 50vw, 33vw\""));
  assert.ok(gallery.includes("4: \"(max-width: 640px) 70vw, (max-width: 1024px) 50vw, 25vw\""));
  assert.ok(!gallery.includes("640px) 100vw"), "ห้ามเหลือ sizes 100vw บนมือถือ");
});

/* ── รอบ 415: ลดไฟล์ที่โหลดทุกหน้า (favicon · ฟอนต์ preload · โลโก้ header) ─── */

test("LCP: favicon ที่อัปโหลดในคลังถูกขอเป็นภาพย่อ 64px ไม่ใช่ PNG 1302px", () => {
  const generated = faviconLinkFor("/media/SkU8apoETVk2");
  assert.ok(Array.isArray(generated), "favicon ในคลังต้องประกาศเป็นรายการไอคอนพร้อม sizes");
  assert.equal(generated[0]?.url, `/media/SkU8apoETVk2?icon=${FAVICON_ICON_PX}`);
  assert.equal(generated[0]?.type, "image/png");
  assert.equal(generated[0]?.sizes, `${FAVICON_ICON_PX}x${FAVICON_ICON_PX}`);

  /* พาธอื่นต้องไม่ถูกเติม query */
  assert.equal(faviconLinkFor("/brand/icon-192.png"), "/brand/icon-192.png");
  assert.equal(faviconLinkFor("/favicon.ico"), "/favicon.ico");
  assert.equal(faviconLinkFor(""), "");

  const layout = read("app/[lang]/layout.tsx");
  assert.ok(layout.includes("faviconLinkFor(settings.favicon)"), "layout ต้องใช้ตัวแปลง favicon จากคลัง");
});

test("LCP: โลโก้ header ที่อัปโหลดใช้ srcSet ย่อตามขนาดจริง (ไม่โหลดต้นฉบับ 46KB บนมือถือ)", () => {
  const sources = logoResponsiveSources("/media/3IKYSbevfiGt");
  assert.ok(sources !== null, "พาธ /media/<id> ต้องได้ srcSet");
  assert.equal(sources.src, "/media/3IKYSbevfiGt?w=640");
  assert.ok(sources.srcSet.includes("/media/3IKYSbevfiGt?w=192 192w"));
  assert.ok(sources.srcSet.includes("/media/3IKYSbevfiGt?w=640 640w"));
  assert.equal(logoResponsiveSources("/brand/logo-navbar-2026.png"), null, "ไฟล์ใน public/ ใช้ src เดิม");

  const header = read("features/shell/ui/site-header.tsx");
  assert.ok(header.includes("logoResponsiveSources(view.logo.path)"));
  assert.ok(header.includes("srcSet={logoSources?.srcSet}"));
  assert.ok(header.includes('sizes={logoSources === null ? undefined : "(max-width: 640px) 46vw'));
});

test("LCP: query ย่อภาพรับเฉพาะตัวเลขในช่วงที่กำหนด · ฟอนต์ทั้งสองไม่ preload", () => {
  assert.equal(parseMediaResizeWidth("64", 512), 64);
  assert.equal(parseMediaResizeWidth("640"), 640);
  assert.equal(parseMediaResizeWidth("640", 512), null, "เกินเพดานของ icon ต้องไม่ผ่าน");
  assert.equal(parseMediaResizeWidth("0"), null);
  assert.equal(parseMediaResizeWidth("-10"), null);
  assert.equal(parseMediaResizeWidth("abc"), null);
  assert.equal(parseMediaResizeWidth("9999"), null);
  assert.equal(parseMediaResizeWidth(null), null);

  const layout = read("app/[lang]/layout.tsx");
  assert.equal((layout.match(/preload: false/g) ?? []).length, 2, "ฟอนต์ heading + body ต้องปิด preload ทั้งคู่");

  const route = read("app/media/[id]/route.ts");
  assert.ok(route.includes('import sharp from "sharp"'), "เส้นทาง /media ต้องใช้ sharp ย่อภาพ");
  assert.ok(route.includes("parseMediaResizeWidth"));
  assert.ok(route.includes('query.get("icon")') && route.includes('query.get("w")'));
  assert.ok(route.includes("immutable"), "รูปย่อต้อง cache ได้ถาวรตาม id+query");
});

/* ── รอบ 417: ลด JS ที่ไม่จำเป็น + ป้ายประกาศโหลดภาพตามการกด ─────────────────── */

test("LCP: ป้ายประกาศไว้อาลัยโหลดเฉพาะภาพที่แสดง · ภาพถัดไปโหลดตอนผู้ใช้กด", () => {
  const notice = read("features/shell/ui/mourning-notice.tsx");

  assert.ok(notice.includes("const [mounted, setMounted] = useState<readonly number[]>([0]);"), "เริ่มต้นต้อง mount เฉพาะภาพแรก");
  assert.ok(notice.includes("if (!mounted.includes(position) && position !== activeIndex) return null;"), "ภาพที่ยังไม่ถูกเปิดต้องไม่ถูก render");
  assert.ok(notice.includes('loading={isActiveFrame ? "eager" : "lazy"}'), "ภาพที่กำลังแสดงต้อง eager · ภาพเก่าที่ค้างไว้ lazy");
  assert.ok(!notice.includes('loading={position === 0 ? "eager" : "lazy"}'), "ห้ามโหลดภาพทุกใบตั้งแต่เปิดหน้าต่าง");
  assert.ok(
    notice.includes("const activeIndex = advanceIndex(index, total, 0);"),
    "ต้อง normalize index เดิมด้วย step 0 (ค่าเริ่มต้น advanceIndex คือ +1)",
  );
  assert.ok(notice.includes("const showSlide = useCallback((next: number) =>"), "การเปลี่ยนภาพต้องจดว่าภาพไหนถูกเปิดแล้ว");
});

test("JS: โมดูลที่ถูกดึงเข้า client preview ต้องไม่ import พจนานุกรมก้อนรวม (กัน JS บวม ~90KB)", () => {
  const clientReachable = [
    "lib/blocks/product-showcase.ts",
    "lib/blocks/recipe-showcase.ts",
    "lib/blocks/news-showcase.ts",
    "lib/blocks/marketplace-links.ts",
    "lib/blocks/parse.ts",
    "lib/blocks/migrate.ts",
    "features/blocks/render-strings.ts",
  ];
  for (const file of clientReachable) {
    const source = read(file);
    assert.ok(!source.includes('from "@/lib/i18n/messages/th"'), `${file}: ห้าม import พจนานุกรมก้อนรวม TH`);
    assert.ok(!source.includes('from "@/lib/i18n/messages/en"'), `${file}: ห้าม import พจนานุกรมก้อนรวม EN`);
  }

  /* product-showcase ต้องใช้เฉพาะพื้นที่ catalog (productsPage.items) */
  const showcase = read("lib/blocks/product-showcase.ts");
  assert.ok(showcase.includes('from "@/lib/i18n/messages/areas/th/catalog"'));
  assert.ok(showcase.includes('from "@/lib/i18n/messages/areas/en/catalog"'));
  assert.ok(!showcase.includes("th.productsPage") && !showcase.includes("en.productsPage"));
});
