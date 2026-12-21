/**
 * ไฟล์แบรนด์ที่ใช้จริงบนเว็บ (รอบที่ 109 · อัปเดตไอคอนรอบที่ 110) — **แหล่งความจริงเดียว** ของพาธ + ขนาด
 *
 * ที่มา: เจ้าของส่งไฟล์ต้นทางมาในโฟลเดอร์ `logo/` (ไม่ commit — ดู .gitignore)
 * - `logo/logo_navbar_footer.gif` (8192×1463 · โปร่งใส) → `public/brand/logo-navbar.png` (กว้าง 800 · 60 KB)
 * - `logo/logo_title.png` (1536×820 · โปร่งใส)     → การ์ดแชร์ `og-default.jpg` (1200×630)
 * - `logo/icon_web.png` (1302×1302 · **พื้นขาวทึบ**) → ไอคอนเว็บ/แอป (192 · 512 · apple-touch 180 · favicon.ico)
 *   · ⚠️ รอบที่ 110 เปลี่ยนไอคอนมาใช้ไฟล์นี้ตามที่เจ้าของสั่ง (เดิมตัดจาก `logo_title.png`)
 *   · เตรียมไฟล์: ตัด **ขอบขาว** รอบลายออกให้เหลือกรอบจัตุรัสเล็กสุดที่ยังคลุมลายทั้งเส้น
 *     (ลายกินความกว้าง 100% · ความสูง 41% ของกรอบ — สูงกว่านี้ไม่ได้ถ้าไม่ตัดลายออก)
 *
 * อัปเดต 2026-10-22 (เจ้าของส่ง `public/brand/waiwai_logo.png` 1000×250):
 * - ไฟล์เดิมมี **ขอบขาว/ขอบจาง (halo)** รอบลาย ⇒ บนพื้นเข้มดูแตก
 * - ไฟล์ใหม่พื้นหลังโปร่งใสจริง + ความละเอียดสูงกว่า ⇒ เตรียมเป็น
 *   `public/brand/logo-navbar-2026.png` (ตัดขอบโปร่งใส + palette PNG 988×216 · ~68 KB)
 *   · ใช้เฉพาะขั้นตอนเตรียมไฟล์ (System.Drawing/sharp) — **ไม่เพิ่ม dependency ในโปรเจกต์**
 *
 * ⚠️ กติกา
 * - **ห้ามอ้างไฟล์ใน `logo/` จากโค้ดเว็บ** (โฟลเดอร์นั้นไม่ถูก commit ⇒ build บนเซิร์ฟเวอร์จะพัง)
 * - ขนาดในไฟล์นี้ต้องตรงกับไฟล์จริง — มีเทสต์ตรวจทุกครั้ง (`scripts/test-brand-assets.ts`)
 * - เปลี่ยนภาพเมื่อไร ต้องอัปเดตตัวเลขที่นี่ + เตรียมไฟล์ใหม่ (ขั้นตอนอยู่ใน PRODUCT_ROADMAP § 10)
 */

/** โลโก้ใน navbar/footer — ฉบับ 2026 พื้นหลังโปร่งใส (988×216 = 4.57:1) */
export const BRAND_LOGO = { path: "/brand/logo-navbar-2026.png", width: 988, height: 216 } as const;

/**
 * ไอคอนเว็บ/แอป — เรียงจากเล็กไปใหญ่ (ประกาศทั้งคู่ใน `<link rel="icon">`)
 * · 192 = ขนาดมาตรฐาน Android/Chrome · 512 = ใช้ทำไอคอนแอป/PWA ในอนาคต
 */
export const BRAND_ICONS = [
  { path: "/brand/icon-192.png", sizes: "192x192", width: 192, height: 192 },
  { path: "/brand/icon-512.png", sizes: "512x512", width: 512, height: 512 },
] as const;

/** ไอคอนแอปของ iOS — พื้นขาว (ไฟล์ต้นทางเป็นพื้นขาวอยู่แล้ว) */
export const BRAND_APPLE_TOUCH_ICON = {
  path: "/brand/apple-touch-icon.png",
  sizes: "180x180",
  width: 180,
  height: 180,
} as const;

/** การ์ดแชร์ลิงก์ (OG) ค่าเริ่มต้น — หลังบ้าน (ตั้งค่าส่วนกลาง) override ได้ */
export const BRAND_OG_IMAGE = { path: "/brand/og-default.jpg", width: 1200, height: 630 } as const;

/** favicon มาตรฐาน — วางเป็นไฟล์นิ่งที่ `public/favicon.ico` (เบราว์เซอร์ร้องขอพาธนี้เอง) */
export const BRAND_FAVICON = { path: "/favicon.ico" } as const;

/** ทุกไฟล์ที่ต้องมีบนดิสก์ (ใช้ในเทสต์/enforcement) */
export const BRAND_ASSET_PATHS: readonly string[] = [
  BRAND_LOGO.path,
  ...BRAND_ICONS.map((icon) => icon.path),
  BRAND_APPLE_TOUCH_ICON.path,
  BRAND_OG_IMAGE.path,
  BRAND_FAVICON.path,
];

/* ── ภาพอัปโหลดในคลัง (`/media/<id>`) — ขอขนาดย่อจากเส้นทาง /media/[id] ───────── */

const MEDIA_ASSET_PATH = /^\/media\/[A-Za-z0-9_-]{8,32}$/;

/** ขนาดไอคอนเว็บเมื่อหลังบ้านตั้ง favicon เป็นภาพในคลัง (ลด 149KB → ไม่กี่ KB) */
export const FAVICON_ICON_PX = 64;

/** ความกว้างที่เสนอให้เบราว์เซอร์เลือกระดับภาพโลโก้ (mobile DPR 3 ใช้ ~640w ไม่ใช่ต้นฉบับ) */
export const LOGO_SRCSET_WIDTHS = [192, 384, 640, 960] as const;

function isMediaAssetPath(path: string): boolean {
  return MEDIA_ASSET_PATH.test(path);
}

/**
 * แปลง favicon ที่ผู้ดูแลอัปโหลด (`/media/<id>`) ให้ชี้ไปภาพย่อ 64×64 PNG
 * - พาธอื่น (เช่น /brand/... หรือ URL ภายนอก) คงเดิม
 */
export function faviconLinkFor(path: string): string | { readonly url: string; readonly type: string; readonly sizes: string }[] {
  const value = path.trim();
  if (!isMediaAssetPath(value)) return value;
  return [{ url: `${value}?icon=${FAVICON_ICON_PX}`, type: "image/png", sizes: `${FAVICON_ICON_PX}x${FAVICON_ICON_PX}` }];
}

/**
 * สร้าง src/srcSet สำหรับโลโก้ที่อัปโหลดจากหลังบ้าน — ให้ `/media/[id]?w=` ย่อตามขนาดจริง
 * ⚠️ พาธที่ไม่ใช่ `/media/<id>` (เช่นไฟล์ใน public/) คืน null ⇒ ใช้ `<img src>` เดิม
 */
export function logoResponsiveSources(path: string): { readonly src: string; readonly srcSet: string } | null {
  const value = path.trim();
  if (!isMediaAssetPath(value)) return null;
  return {
    src: `${value}?w=640`,
    srcSet: LOGO_SRCSET_WIDTHS.map((width) => `${value}?w=${width} ${width}w`).join(", "),
  };
}
