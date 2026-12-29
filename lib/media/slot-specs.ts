/**
 * สเปครูปภาพมาตรฐานของแต่ละตำแหน่งบนเว็บไซต์ (แหล่งความจริงเดียวสำหรับหลังบ้าน)
 *
 * ใช้แสดง tooltip / คำแนะนำข้างช่องอัปโหลดภาพในหลังบ้าน
 * เพื่อให้ทีมการตลาดเห็นขนาด (px), สัดส่วน, ชนิดไฟล์, และความโปร่งใสที่ต้องการทันที
 */

export type ImageSlotKey =
  | "heroBanner"
  | "prCard"
  | "categoryImage"
  | "categoryLogo"
  | "productImage"
  | "recipeCover"
  | "newsCover"
  | "marketplaceLogo"
  | "siteLogo"
  | "mourningNotice"
  | "certification"
  | "teamMember"
  | "singleImage"
  | "imageCard";

export type ImageSlotSpec = {
  readonly key: ImageSlotKey;
  readonly dimensions: string;
  readonly ratio: string;
  readonly fitLabel: string;
  readonly extensions: string;
  readonly transparencyRequired: boolean;
  readonly maxSize: string;
  readonly note?: string;
};

export const IMAGE_SLOT_SPECS: Readonly<Record<ImageSlotKey, ImageSlotSpec>> = {
  heroBanner: {
    key: "heroBanner",
    dimensions: "1920 × 800 px (หรือ 1920 × 1080 px)",
    ratio: "12:5 หรือ 16:9",
    fitLabel: "เต็มกรอบ (ครอปได้)",
    extensions: "JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
    note: "เว้น Safe Zone ตรงกลางและด้านซ้าย",
  },
  prCard: {
    key: "prCard",
    dimensions: "800 × 1000 px (หรือ 800 × 800 px)",
    ratio: "4:5 (แนะนำ) / 1:1 / 3:4 / 16:9 / auto",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG / JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  categoryImage: {
    key: "categoryImage",
    dimensions: "800 × 600 px",
    ratio: "4:3",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG / WebP",
    transparencyRequired: true,
    maxSize: "5 MB",
    note: "แนะนำตัดขอบว่างรอบสินค้าให้ชิด",
  },
  categoryLogo: {
    key: "categoryLogo",
    dimensions: "800 × 600 px",
    ratio: "4:3",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG / WebP",
    transparencyRequired: true,
    maxSize: "5 MB",
    note: "ต้องใช้พื้นหลังโปร่งใสสำหรับโลโก้",
  },
  productImage: {
    key: "productImage",
    dimensions: "600 × 600 px (หรือ 800 × 800 px)",
    ratio: "1:1",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG / WebP",
    transparencyRequired: true,
    maxSize: "5 MB",
    note: "แนะนำไดคัทพื้นหลังโปร่งใสและเว้นขอบเท่ากันทุก SKU",
  },
  recipeCover: {
    key: "recipeCover",
    dimensions: "1280 × 720 px (หรือ 800 × 450 px)",
    ratio: "16:9",
    fitLabel: "เต็มกรอบ (ครอปได้)",
    extensions: "JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
    note: "อย่าวางข้อความตรงกลางภาพ (มีปุ่ม Play ทับ)",
  },
  newsCover: {
    key: "newsCover",
    dimensions: "800 × 600 px",
    ratio: "4:3",
    fitLabel: "เต็มกรอบ (ครอปได้)",
    extensions: "JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  marketplaceLogo: {
    key: "marketplaceLogo",
    dimensions: "320 × 320 px",
    ratio: "1:1",
    fitLabel: "เต็มกรอบ (วงกลม)",
    extensions: "PNG / WebP",
    transparencyRequired: true,
    maxSize: "5 MB",
    note: "เว้นขอบว่างรอบโลโก้อย่างน้อย 10%",
  },
  siteLogo: {
    key: "siteLogo",
    dimensions: "800 × 175 px",
    ratio: "~4.57:1",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG",
    transparencyRequired: true,
    maxSize: "5 MB",
    note: "ต้องใช้พื้นหลังโปร่งใส และตัดขอบใสส่วนเกินออก",
  },
  mourningNotice: {
    key: "mourningNotice",
    dimensions: "1800 × 600 px",
    ratio: "3:1",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "JPG / PNG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  certification: {
    key: "certification",
    dimensions: "900 × 1200 px",
    ratio: "3:4",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "JPG / PNG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  teamMember: {
    key: "teamMember",
    dimensions: "600 × 800 px",
    ratio: "3:4",
    fitLabel: "เต็มกรอบ (ครอปได้)",
    extensions: "JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  singleImage: {
    key: "singleImage",
    dimensions: "กว้าง 1200–1600 px (สูงตามจริง)",
    ratio: "ตามไฟล์ต้นฉบับ",
    fitLabel: "เห็นเต็มใบ (ไม่ครอป)",
    extensions: "PNG / JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
  imageCard: {
    key: "imageCard",
    dimensions: "800 × 600 px",
    ratio: "4:3",
    fitLabel: "เต็มกรอบ (ครอปได้)",
    extensions: "JPG / WebP",
    transparencyRequired: false,
    maxSize: "5 MB",
  },
};

/** สรุปสเปคแบบข้อความเดียวสำหรับ `title` tooltip */
export function formatImageSpecSummary(spec: ImageSlotSpec): string {
  const parts = [
    `แนะนำ ${spec.dimensions}`,
    `สัดส่วน ${spec.ratio}`,
    spec.fitLabel,
    `ไฟล์ ${spec.extensions}`,
    spec.transparencyRequired ? "ต้องใช้พื้นหลังโปร่งใส" : "",
    `สูงสุด ${spec.maxSize}`,
    spec.note ?? "",
  ].filter((part) => part !== "");
  return parts.join(" · ");
}
