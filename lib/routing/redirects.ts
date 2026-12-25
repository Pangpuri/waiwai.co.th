/**
 * ตัวเปลี่ยนเส้นทาง 301 สำหรับ **URL เก่าที่เราย้าย/ลบไปแล้ว** (X2.7 ส่วนที่ 2 · รอบที่ 150)
 *
 * ทำไมต้องมี: ผู้ใช้/เครื่องค้นหา/ลิงก์ที่แชร์ไว้อาจชี้ URL ที่เราเปลี่ยนไปแล้ว
 * ⇒ ต้องตอบ **301 (ย้ายถาวร)** ไปปลายทางใหม่ ไม่ปล่อย 404 (SEO เสีย + ผู้ใช้หลง)
 *
 * ⚠️ ข้อจำกัดสถาปัตยกรรม (สำคัญ)
 *   - **proxy/middleware อ่านฐานข้อมูลไม่ได้** (เอกสาร Next ห้าม + มีเทสต์สแกนซอร์สกันไว้)
 *     ⇒ รายการ 301 ที่นี่จึงเป็น **ค่าคงที่ในโค้ด** ใช้ผ่าน `next.config.ts` → `redirects()`
 *   - ประวัติ slug ที่มาจากฐานข้อมูล (ถ้าจะมีในอนาคต) ต้องทำ **ที่ระดับหน้า** (`permanentRedirect()`)
 *     ซึ่งอ่าน DB ได้อยู่แล้ว — ยังไม่ทำรอบนี้ เพราะยังไม่มีหน้าไหนที่ slug เปลี่ยนได้จากหลังบ้าน
 *     (หมวดสินค้า 6 หมวดถูก "ล็อก" ตามมติ Q-D · งานถัดไปถ้าจะเพิ่มหมวดใหม่ต้องออกแบบคู่กัน)
 *
 * กติกา
 *   1. ทุกกฎต้องมี **ที่มา** ว่าทำไมถึงย้าย (ห้ามเดา URL เอง)
 *   2. แยกทุกกฎเป็น 2 ภาษา (`/th/...` และ `/en/...`) — เว็บนี้ไม่มี URL ที่ไม่มีภาษา
 *   3. `permanent: true` เท่านั้น ⇒ **ย้ายถาวร** (Next ตอบ 308 ซึ่งเป็น permanent + รักษา method · ดีกว่า 302/307)
 *   4. ห้ามชนกับเส้นทางที่ยังใช้งานอยู่ (มีเทสต์ตรวจ)
 */

export type LegacyRedirect = {
  /** พาธเดิม (ไม่มีภาษา — จะถูกขยายเป็นทุกภาษา) */
  readonly from: string;
  /** พาธปลายทาง (ไม่มีภาษา — จะถูกขยายเป็นทุกภาษา) */
  readonly to: string;
  /** ที่มา/เหตุผล (ต้องอ้างได้ว่าใครสั่ง/รอบไหน) */
  readonly reason: string;
};

export const SUPPORTED_LANGS = ["th", "en"] as const;

/**
 * URL เก่าที่รู้จัก (ทุกกฎต้องยืนยันได้จากประวัติ repo — ดู § 10 ของ roadmap)
 *
 * 1. `/where-to-buy` — **ลบหน้า** ตามคำสั่งเจ้าของ (รอบที่ 112: "สินค้าขายตามร้านทั่วไปอยู่แล้ว")
 *    · ปุ่ม/ส่วน "ที่ซื้อสินค้าออนไลน์" ยังอยู่บนหน้าแรกที่ `id="where-to-buy"` ⇒ 301 ไปที่ส่วนนั้น
 * 2. หมวดสินค้า 4 พาธที่ **เคยลิงก์ผิด** (รอบที่ 108 พบว่าหน้าแรกฝัง slug เอง)
 *    `packet-noodles` · `cup-noodles` · `ready-to-cook` · `seasoning` ⇒ 301 ไปหน้าหมวดสินค้า
 * 4. หน้าเว็บเดิมของ waiwai.co.th (CMS เก่า): `/th/pages/<id>-<slug>` → หน้าหมวดสินค้าใหม่
 *    (6 หมวดที่ map source_id ได้จาก `scripts/import-products.ts`) เช่น
 *    `/th/pages/40599-ไวไว-1` = หมวดบะหมี่กึ่งสำเร็จรูป → `/th/products/instant-noodles`
 *    · 15154 = หน้าหมวดส่งออกบะหมี่กึ่งสำเร็จรูป (`workplan11_11.txt`) → instant-noodles
 *    · 11561 = หน้าบริษัท (`scripts/import-about.ts`) → `/about`
 *    · 39625 = นโยบายความเป็นส่วนตัวเดิม → `/privacy`
 *    · หน้า detail สินค้าในประเทศทุกชิ้น (`source_id` ในตาราง `product`) → หน้าหมวดของสินค้านั้น
 * 5. หน้าเว็บเดิมอื่น ๆ ที่ไม่มีคู่ในเว็บใหม่: `/pages/*` → หน้าแรก (กัน AI/Google เจอ 404)
 *    และบทความเมนูอาหารเดิม `/articles/*` → `/recipes`
 */

/**
 * หน้า detail สินค้าเว็บเดิม (`/th/pages/<source_id>-<slug>`) → หน้าหมวดสินค้าใหม่
 *
 * ที่มา: คอลัมน์ `source_id` ของตาราง `product` (ตลาดในประเทศ = เลขหน้าเว็บเดิมจริง
 * ตรวจจาก `source_url` เช่น `/th/pages/16473-…`) — หน้าเว็บใหม่ไม่มีหน้าสินค้ารายชิ้น
 * จึงพาไปหน้าหมวดที่มีสินค้าชิ้นนั้นอยู่ (ตรงกับหน้าที่ Google ควรส่งผู้ใช้ต่อ)
 *
 * ⚠️ สินค้าส่งออก (`x<pageId><seq>`) อ้างหน้าหมวดเดิมอยู่แล้ว ⇒ ไม่ต้องมีกฎรายชิ้น
 */
export const LEGACY_PRODUCT_PAGE_IDS: Readonly<Record<string, readonly string[]>> = {
  "dried-vermicelli": ["16473", "19215", "19216", "19217", "19219", "43531"],
  "instant-noodles": [
    "14704",
    "14707",
    "14716",
    "14717",
    "14737",
    "14739",
    "14809",
    "14849",
    "14850",
    "14853",
    "14874",
    "14879",
    "19520",
    "20476",
    "27913",
    "27922",
    "42228",
    "46111",
    "46112",
    "46704",
    "46705",
    "46706",
  ],
  noodie: ["19218", "40514", "42709"],
  "quick-zabb": [
    "15131",
    "15134",
    "15135",
    "15136",
    "15244",
    "15246",
    "15247",
    "15248",
    "15250",
    "15253",
  ],
  "rod-ded": ["15369", "15401", "15414", "15415"],
  serda: ["15263", "15338", "15341", "15344", "15346", "15349", "15353", "19072", "44007"],
};

function legacyProductPageRedirects(): readonly LegacyRedirect[] {
  const entries: LegacyRedirect[] = [];
  for (const [categoryId, ids] of Object.entries(LEGACY_PRODUCT_PAGE_IDS)) {
    for (const id of ids) {
      entries.push({
        from: `/pages/:slug(${id}-.*)`,
        to: `/products/${categoryId}`,
        reason: `หน้า detail สินค้าเว็บเดิม ${id} → หมวด ${categoryId} (source_id จากตาราง product)`,
      });
    }
  }
  return entries;
}

export const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  {
    from: "/where-to-buy",
    to: "/#where-to-buy",
    reason: "ลบหน้าตามคำสั่งเจ้าของ (รอบที่ 112) — เนื้อหายังอยู่บนหน้าแรกที่ id=where-to-buy",
  },
  /* รอบ 428: `/about/awards` มีหน้าจริงแล้ว (ลิงก์จาก footer) ⇒ ไม่มี redirect ที่นี่อีก */
  { from: "/products/packet-noodles", to: "/products", reason: "slug เก่าที่เคยลิงก์ผิด (รอบที่ 108)" },
  { from: "/products/cup-noodles", to: "/products", reason: "slug เก่าที่เคยลิงก์ผิด (รอบที่ 108)" },
  { from: "/products/ready-to-cook", to: "/products", reason: "slug เก่าที่เคยลิงก์ผิด (รอบที่ 108)" },
  { from: "/products/seasoning", to: "/products", reason: "slug เก่าที่เคยลิงก์ผิด (รอบที่ 108)" },
  /* ── หน้าเว็บเดิม waiwai.co.th: /<lang>/pages/<id>-<slug> (source_id จาก scripts/import-products.ts) ── */
  {
    from: "/pages/:slug(40599-.*)",
    to: "/products/instant-noodles",
    reason: "หน้าเว็บเดิม 40599 = หมวดบะหมี่กึ่งสำเร็จรูป → หน้าหมวดสินค้าใหม่",
  },
  {
    from: "/pages/:slug(43534-.*)",
    to: "/products/dried-vermicelli",
    reason: "หน้าเว็บเดิม 43534 = หมวดเส้นหมี่และก๋วยเตี๋ยวอบแห้ง → หน้าหมวดสินค้าใหม่",
  },
  {
    from: "/pages/:slug(15324-.*)",
    to: "/products/serda",
    reason: "หน้าเว็บเดิม 15324 = หมวดบะหมี่กึ่งสำเร็จรูปซือดะ → หน้าหมวดสินค้าใหม่",
  },
  {
    from: "/pages/:slug(15235-.*)",
    to: "/products/quick-zabb",
    reason: "หน้าเว็บเดิม 15235 = หมวดบะหมี่กึ่งสำเร็จรูปกึ่งสำเร็จรูป/กึ่งปรุงสำเร็จ → หน้าหมวดสินค้าใหม่",
  },
  {
    from: "/pages/:slug(40513-.*)",
    to: "/products/noodie",
    reason: "หน้าเว็บเดิม 40513 = หมวดนูดดี้ → หน้าหมวดสินค้าใหม่",
  },
  {
    from: "/pages/:slug(15361-.*)",
    to: "/products/rod-ded",
    reason: "หน้าเว็บเดิม 15361 = หมวดผงปรุงสำเร็จ → หน้าหมวดสินค้าใหม่",
  },
  /* ── หน้าเว็บเดิม /pages/<id>-… ที่ map ได้จากข้อมูลจริง (static + product detail) ── */
  {
    from: "/pages/:slug(11561-.*)",
    to: "/about",
    reason: "หน้าเว็บเดิม 11561 = บริษัท → /about (scripts/import-about.ts)",
  },
  {
    from: "/pages/:slug(39625-.*)",
    to: "/privacy",
    reason: "หน้าเว็บเดิม 39625 = นโยบายความเป็นส่วนตัวเดิม → /privacy",
  },
  {
    from: "/pages/:slug(15154-.*)",
    to: "/products/instant-noodles",
    reason: "หน้าเว็บเดิม 15154 = หมวดบะหมี่กึ่งสำเร็จรูป (หน้าส่งออก) → หน้าหมวดใหม่",
  },
  {
    from: "/pages/:slug(30746-.*)",
    to: "/about/executives",
    reason: "หน้าคณะผู้บริหารเดิม /pages/30746-คณะผู้บริหาร → หน้า /about/executives (กัน 404)",
  },
  {
    from: "/pages/:slug(11874-.*)",
    to: "/careers",
    reason: "เดิมคือหน้าร่วมงานไวไว /pages/11874-ร่วมงานไวไว → หน้า careers (กัน 404)",
  },
  ...legacyProductPageRedirects(),
  {
    from: "/pages/:slug*",
    to: "/",
    reason: "หน้า CMS เว็บเดิม /pages/<id>-<slug> ที่ไม่มีคู่ในเว็บใหม่ → หน้าแรก (กัน 404)",
  },
  {
    from: "/articles/:slug*",
    to: "/recipes",
    reason: "หน้าบทความ/เมนูอาหารเว็บเดิม /articles/<id>-<slug> → หน้าเมนูอาหารใหม่",
  },
  /* ── พาธเว็บเดิมที่ Googlebot ยังตี 404 (พบใน access log 15/12) ───────────── */
  {
    from: "/products/category/:slug(38554-.*)",
    to: "/products/quick-zabb",
    reason: "พาธหมวดสินค้าเว็บเดิม /products/category/38554 = Quick Zabb → หน้าหมวดใหม่",
  },
  {
    from: "/products/category/:slug*",
    to: "/products",
    reason: "พาธหมวดสินค้าเว็บเดิม /products/category/* → หน้ารวมสินค้า (กัน 404)",
  },
  {
    from: "/products-products-allProducts",
    to: "/products",
    reason: "ลิงก์เมนูเว็บเดิมที่ต่อสตริงผิด (products-allProducts) → หน้าสินค้า",
  },
  {
    from: "/recipes-products-recipes",
    to: "/recipes",
    reason: "ลิงก์เมนูเว็บเดิมที่ต่อสตริงผิด (recipes) → หน้าเมนูอาหาร",
  },
  {
    from: "/news-products-news",
    to: "/news",
    reason: "ลิงก์เมนูเว็บเดิมที่ต่อสตริงผิด (news) → หน้าข่าวสาร",
  },
  {
    from: "/careers-company-careers",
    to: "/careers",
    reason: "ลิงก์เมนูเว็บเดิมที่ต่อสตริงผิด (careers) → หน้าประกาศงาน",
  },
  {
    from: "/contact-support-contact",
    to: "/contact",
    reason: "ลิงก์เมนูเว็บเดิมที่ต่อสตริงผิด (contact) → หน้าติดต่อเรา",
  },
  {
    from: "/ja/pages/:slug*",
    to: "/",
    reason: "URL เก่าที่มีภาษา /ja/ ปนจากเว็บเดิม → หน้าแรกของภาษาที่ร้องขอ",
  },
  {
    from: "/search/:slug*",
    to: "/",
    reason: "หน้าค้นหาเว็บเดิม (/search?category_id=...) ที่ยังติดในผลค้นหา → หน้าแรก (กัน 404)",
  },
];

export type NextRedirectRule = {
  readonly source: string;
  readonly destination: string;
  readonly permanent: true;
};

/** ประกอบ "ที่อยู่เต็ม" จากพาธที่ไม่มีภาษา (เติม `/th` หรือ `/en` ให้ทุกภาษา) */
export function localizedPath(path: string, lang: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  if (suffix === "/") return `/${lang}`;
  /* "/#where-to-buy" = หน้าแรก + anchor ⇒ ต้องเป็น "/th#where-to-buy" ไม่ใช่ "/th/#where-to-buy" */
  if (suffix.startsWith("/#")) return `/${lang}${suffix.slice(1)}`;
  return `/${lang}${suffix}`;
}

/** แปลงเป็นรูปแบบที่ `next.config.ts` → `redirects()` ใช้ (ทุกภาษาของทุกกฎ) */
export function legacyRedirectRules(): readonly NextRedirectRule[] {
  const rules: NextRedirectRule[] = [];
  for (const entry of LEGACY_REDIRECTS) {
    for (const lang of SUPPORTED_LANGS) {
      rules.push({
        source: localizedPath(entry.from, lang),
        destination: localizedPath(entry.to, lang),
        permanent: true,
      });
    }
  }
  return rules;
}
