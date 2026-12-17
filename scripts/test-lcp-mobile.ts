import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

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
