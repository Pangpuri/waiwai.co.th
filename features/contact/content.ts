import type { Messages } from "@/lib/i18n/messages/th";

/**
 * ข้อมูลหน้า /contact — pure module (ไม่มี JSX, ไม่มีข้อความที่แสดงบนหน้า)
 *
 * ที่มา:
 *  - `contact/formcontact.txt` = รายการหัวข้อ (เรื่องที่ติดต่อ) และช่องในฟอร์ม
 *  - `contact/*.jpg` = แผนที่ที่ตั้งโรงงาน (ภาพที่บริษัททำเอง — illustrated map ไม่ใช่ screenshot)
 *
 * ⚠️ ฟอร์มนี้ **ยังไม่เปิดใช้งาน** (ไม่มีฝั่งรับข้อมูล) จึงเป็นตัวอย่างรออนุมัติ — ดู PRODUCT_ROADMAP.md § 9
 */

export type ContactTopicId = keyof Messages["contactPage"]["topics"];

/** หัวข้อ "เรื่องที่ติดต่อ" — เรียงตามลำดับในฟอร์มต้นฉบับ */
export const CONTACT_TOPICS: readonly ContactTopicId[] = [
  "productIssue",
  "orderDomestic",
  "orderInternational",
  "marketingSupport",
  "salesAndFleet",
  "supplierOffer",
  "quickTerrace",
];

export type ContactFieldId = "name" | "email" | "phone" | "subject" | "details";

/** ช่องกรอกในฟอร์ม (ตามต้นฉบับ ทุกช่องเป็นคำถามที่จำเป็น) */
export const CONTACT_FIELDS: readonly ContactFieldId[] = [
  "name",
  "email",
  "phone",
  "subject",
  "details",
];

/**
 * แผนที่ที่ตั้งโรงงาน — ย่อจากภาพต้นฉบับ 11222×6614 (6.0MB) เหลือ 2560px (291KB)
 * ด้วย `sharp` ที่ติดมากับ Next อยู่แล้ว (ไม่ได้เพิ่ม dependency)
 * ไฟล์ต้นฉบับยังอยู่ในโฟลเดอร์ `contact/` ที่ root (ไม่ commit / ไม่ลบ)
 */
export const MAP_IMAGE = {
  src: "/contact/om-yai-map.jpg",
  width: 2560,
  height: 1509,
} as const;

/**
 * เบอร์โทรตามที่พิมพ์อยู่บนแผนที่ของผู้ใช้: `0-2811-5101-6` และ `0-2811-6210-6`
 * (รูปแบบ "5101-6" คือช่วงเบอร์ 5101 ถึง 5106 → ลิงก์ `tel:` กดได้ทีละเบอร์ จึงใช้เบอร์แรกของช่วง)
 *
 * ⚠️ ต้นฉบับอีกไฟล์ (`Work with Wai Wai.txt`) พิมพ์ว่า `02-811-5101-5` — เลขท้ายไม่ตรงกัน
 *    ยังไม่แก้ให้ตรงกันเอง เพราะไม่รู้ว่าไฟล์ไหนถูก → ต้องให้บริษัท ยืนยัน (PRODUCT_ROADMAP.md § 9)
 */
export const CONTACT_PHONES: readonly { readonly display: string; readonly tel: string }[] = [
  { display: "02-811-5101-6", tel: "+6628115101" },
  { display: "02-811-6210-6", tel: "+6628116210" },
];

/**
 * ที่ตั้งโรงงาน — ใช้ถ้อยคำเดียวกับหน้า /about เพื่อไม่ให้ข้อมูลขัดกันเอง
 * (เลขไปรษณีย์ 73160 มาจากประกาศรับสมัครของฝ่ายบุคคล ส่วนโรงงาน 2 ไม่มีเลขไปรษณีย์ในข้อมูลที่มี)
 *
 * เก็บเป็น "คีย์ของพจนานุกรม" (literal type) ไม่ใช่ข้อความ → index ได้แบบ type-safe
 */
/**
 * Google Maps embed ของแต่ละโรงงาน (รอบ 431 · เจ้าของส่งโค้ด iframe มาให้)
 * ⚠️ ต้องเป็น URL เดิมที่เจ้าของให้ — ห้ามเดา/เปลี่ยนพิกัดเอง
 */
export const PLANT_MAP_EMBEDS = {
  omYai:
    "https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d31009.34055345732!2d100.2728296!3d13.7082989!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30e2955d7c5f4395%3A0xee848505289ebf77!2z4Lia4Lij4Li04Lip4Lix4LiXIOC5guC4o-C4h-C4h-C4suC4meC4nOC4peC4tOC4leC4oOC4seC4k-C5jOC4reC4suC4q-C4suC4o-C5hOC4l-C4oiDguIjguLPguIHguLHguJQgKOC5hOC4p-C5hOC4pyk!5e0!3m2!1sth!2sth!4v1798011297973!5m2!1sth!2sth",
  raiKhing:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d7752.139570741916!2d100.2693521447644!3d13.714223169683182!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30e29546dbdbad8d%3A0xf91ee4a6f268399a!2z4Lia4Lij4Li04Lip4Lix4LiXLiDguYLguKPguIfguIfguLLguJnguJzguKXguLTguJXguKDguLHguJPguJHguYzguK3guLLguKvguLLguKPguYTguJfguKIgKOC5guC4o-C4h-C4h-C4suC4mSAyKQ!5e0!3m2!1sth!2sth!4v1798011471660!5m2!1sth!2sth",
} as const;

export type ContactPlant = {
  readonly id: "omYai" | "raiKhing";
  readonly nameKey: "plant1" | "plant2";
  readonly addressKey: "plant1Address" | "plant2Address";
  /** เบอร์โทรของโรงงานนั้น — แสดงในการ์ดเดียวกับที่อยู่ (รอบ 342) */
  readonly phone: { readonly display: string; readonly tel: string };
  /** Google Maps embed ของโรงงานนี้ (แสดงเป็นการ์ดมินิแยกชัดเจนต่อโรงงาน) */
  readonly mapSrc: string;
  readonly mapTitleKey: "plant1MapTitle" | "plant2MapTitle";
};

export const CONTACT_PLANTS: readonly ContactPlant[] = [
  {
    id: "omYai",
    nameKey: "plant1",
    addressKey: "plant1Address",
    phone: CONTACT_PHONES[0] ?? { display: "", tel: "" },
    mapSrc: PLANT_MAP_EMBEDS.omYai,
    mapTitleKey: "plant1MapTitle",
  },
  {
    id: "raiKhing",
    nameKey: "plant2",
    addressKey: "plant2Address",
    phone: CONTACT_PHONES[1] ?? { display: "", tel: "" },
    mapSrc: PLANT_MAP_EMBEDS.raiKhing,
    mapTitleKey: "plant2MapTitle",
  },
];
