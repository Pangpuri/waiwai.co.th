import type { HeroPageSlide } from "@/lib/hero/model";

import type { Messages } from "@/lib/i18n/messages/th";

/**
 * ภาพสไลด์ฉากหลังของ hero หน้าแรก
 *
 * เป็น pure module (ไม่แตะ DOM) → unit test ตรวจได้ว่าไฟล์มีจริงและขนาดตรงกับที่ประกาศ
 * ข้อความ alt อยู่ในพจนานุกรม (`hero.slides.<id>.alt`) — ที่นี่เก็บเฉพาะรหัส/ไฟล์/สี
 *
 * ⚠️ ทั้งสามรูปเป็น "ภาพตัวอย่างรอการตลาดอนุมัติ" (ผู้ใช้ให้มาจากโฟลเดอร์ `slide/`)
 *    รูป `event` (event2.jpg) ยังมีลายน้ำ "METAS NEWS" ของเพจต้นทางติดมาด้วย → ห้ามใช้จริงจนกว่าจะเปลี่ยน
 */

/** ภาพ Hero ภาษาอังกฤษ (migration 0049) — ใช้เป็นค่าเริ่มต้นของสไลด์ locale=en */
export const EN_HERO_SRC = "/slide/en-hero.gif";

/**
 * สไลด์ EN ค่าเริ่มต้น — ใช้เมื่อ **ไม่มีสไลด์ locale=en ในฐานข้อมูล**
 * (ยังไม่ตั้งค่า / ปิดใช้งาน / อ่านฐานข้อมูลไม่สำเร็จ)
 *
 * ⚠️ ห้ามถอยไปใช้ `HERO_SLIDES` (ชุดภาษาไทย) เมื่อภาษาคือ EN — ผู้ชมจะเห็นสไลด์ไทยทั้งหน้า EN
 * (เคสจริง ธ.ค. 2026: role อ่านล่ม ⇒ หน้า EN ถอยไปสไลด์ไทย แล้วเข้าใจว่า "สไลด์ EN ไม่เปลี่ยน")
 */
export const EN_HERO_DEFAULT = {
  id: "en-hero-default",
  src: EN_HERO_SRC,
  width: 2400,
  height: 800,
  objectPosition: "center center",
} as const;

/**
 * ภาพ GIF ต้องโหลด **ตรงจากไฟล์ต้นฉบับ** (ไม่ผ่าน `/_next/image`)
 *
 * ทำไม
 * - GIF แบบ animated ถูก optimizer ข้ามอยู่แล้ว แต่ GIF เฟรมเดียว (static) จะถูกแปลงเป็น WebP
 * - เจอจริงบนเซิร์ฟเวอร์ (ธ.ค. 2026): cache ของ optimizer ค้างที่ `w=1920&q=75` ของ `en-hero.gif`
 *   ⇒ คำขอค้างไม่ตอบ → hero เป็นพื้นเทา · ขณะที่ไฟล์ GIF ตรง ๆ ตอบ 200 ปกติ
 * - `unoptimized` ทำให้เบราว์เซอร์โหลดไฟล์ต้นฉบับ → ไม่ผูกกับ cache entry ที่เสีย
 *
 * ภาพอื่น (JPEG/WebP/พาธ `/media/...`) ยังผ่าน optimizer ตามปกติ
 */
export function isGifSource(src: string): boolean {
  return /\.gif(?:[?#].*)?$/i.test(src.trim());
}

export type HeroSlideId = keyof Messages["hero"]["slides"];

export type HeroSlide = {
  readonly id: HeroSlideId;
  /** path ใต้ public/ */
  readonly src: string;
  /** ขนาดจริงของไฟล์ — ใช้คำนวณสัดส่วน กันภาพกระตุก */
  readonly width: number;
  readonly height: number;
  /**
   * จุดที่ให้ภาพอยู่กลางกรอบ (CSS object-position)
   * ภาพจะถูกครอปเพราะกรอบ hero กว้างกว่าภาพ → ต้องเลือกจุดที่ยังเห็นหน้าคน/ซองสินค้า
   */
  readonly objectPosition: string;
  /**
   * สถานะการอนุมัติภาพ (รอบที่ 108) — เจ้าของสั่งให้ "ทำเครื่องหมายรอภาพ" ให้ชัด
   * - `"pending-owner"` = ภาพตัวอย่าง ยังรอเจ้าของ/การตลาดอนุมัติ
   * - `"watermarked"`  = **ยังมีลายน้ำของเพจต้นทางติดอยู่ในภาพ** ⇒ ห้ามใช้ขึ้นจริงก่อนเปลี่ยน
   * ทั้งสองกรณี หน้าเว็บจะติดป้ายกำกับบนสไลด์ให้เห็น (ข้อความในพจนานุกรม `hero.sampleImageBadge`/`hero.watermarkedImageBadge`)
   */
  readonly reviewStatus: "pending-owner" | "watermarked";
};

export const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: "flavours",
    src: "/slide/flavours-banner.jpg",
    width: 1693,
    height: 845,
    // ป้าย 2 รสซ้าย/ขวา — เอาตรงกลางไว้ให้เห็นทั้งสองฝั่ง (ฝั่งซ้ายจะถูกฉากมืดกับข้อความทับ)
    objectPosition: "center center",
    reviewStatus: "pending-owner",
  },
  {
    id: "event",
    src: "/slide/event2.jpg",
    width: 1280,
    height: 720,
    // ผู้บริหารถือซอง WOW หน้าเวที "54th ANNIVERSARY" — ผู้แสดงอยู่ค่อนไปทางขวา จึงดันกรอบขึ้นเล็กน้อย
    objectPosition: "center 35%",
    reviewStatus: "watermarked",
  },
  {
    id: "promotion",
    src: "/slide/products.jpg",
    width: 1200,
    height: 675,
    // ป้ายเปิดตัว WOW 3 รส (พื้นเหลือง) — หัวข้ออยู่ช่วงบน จึงดันกรอบขึ้นเล็กน้อยไม่ให้ข้อความถูกตัด
    objectPosition: "center 35%",
    reviewStatus: "pending-owner",
  },
];

/** ข้อมูลสไลด์ + alt ที่แปลแล้ว (ประกอบใน Server Component แล้วส่งเข้า Client Component) */
/**
 * วิวสไลด์ที่ส่งเข้า `HeroSlider`
 * - เทมเพลตเดิม (`HERO_SLIDES`) ส่งครบทุกฟิลด์
 * - **สไลด์จากฐานข้อมูล** (โมดูล "สไลด์ & แคมเปญ" · รอบที่ 184) ไม่มี width/height/สถานะอนุมัติ
 *   ⇒ ฟิลด์เหล่านั้นเป็นตัวเลือก · ไม่ส่ง `reviewStatus` = ไม่มีป้ายกำกับบนสไลด์ (ภาพที่เจ้าของใส่เองไม่ใช่ภาพตัวอย่าง)
 */
export type HeroSlideView = {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly objectPosition: string;
  readonly width?: number;
  readonly height?: number;
  readonly reviewStatus?: HeroSlide["reviewStatus"];
};

/**
 * แปลงสไลด์จากฐานข้อมูล → วิวที่ `HeroSlider` ใช้ (ตรรกะล้วน · เทสต์ได้โดยไม่มี DOM/DB)
 * · alt: ไทยเป็นหลัก · อังกฤษว่าง = ถอยไปใช้ไทย (แบบเดียวกับสินค้า/เมนู)
 * · จุดโฟกัส (เก็บเป็นเปอร์เซ็นต์อยู่แล้ว) → `object-position` = `"X% Y%"`
 * ⚠️ ซูมยังไม่ถูกใช้ที่นี่ (HeroSlider ยังไม่รองรับ) — ค่อยต่อตอนทำหน้าจอ/เอฟเฟค
 */
export function managedHeroSlideViews(
  slides: readonly HeroPageSlide[],
  locale: "th" | "en",
): readonly HeroSlideView[] {
  return slides.map((slide) => ({
    id: slide.id,
    src: slide.mediaPath,
    alt: locale === "en" && slide.altEn.trim() !== "" ? slide.altEn : slide.altTh,
    objectPosition: `${slide.focusX}% ${slide.focusY}%`,
  }));
}

/**
 * เลือกชุดสไลด์ที่ `HeroSlider` ต้องแสดง — **แยกตามภาษาเสมอ**
 *
 * - มีสไลด์จากหลังบ้านของภาษานั้น ⇒ ใช้ของหลังบ้าน (เรียงลำดับแล้ว)
 * - ไม่มี (ยังไม่ตั้ง / ปิดใช้งาน / อ่าน DB ไม่สำเร็จ) ⇒ ถอยเป็น **ค่าเริ่มต้นของภาษานั้น**
 *   · TH = สไลด์เทมเพลตเดิมใน `HERO_SLIDES`
 *   · EN = ภาพ `en-hero.gif` หนึ่งใบ **ห้ามใช้สไลด์เทมเพลตไทย**
 *
 * ตรรกะล้วน (ไม่แตะ DB/DOM) ⇒ มีเทสต์คุมที่ `scripts/test-hero-module.ts`
 */
export function heroSlidesForLocale(
  locale: "th" | "en",
  dbSlides: readonly HeroSlideView[],
  messages: Messages,
): readonly HeroSlideView[] {
  if (dbSlides.length > 0) return dbSlides;

  if (locale === "en") {
    return [
      {
        id: EN_HERO_DEFAULT.id,
        src: EN_HERO_DEFAULT.src,
        alt: messages.hero.slides.enHero.alt,
        objectPosition: EN_HERO_DEFAULT.objectPosition,
        width: EN_HERO_DEFAULT.width,
        height: EN_HERO_DEFAULT.height,
      },
    ];
  }

  return HERO_SLIDES.map((slide) => ({
    ...slide,
    alt: messages.hero.slides[slide.id].alt,
  }));
}
