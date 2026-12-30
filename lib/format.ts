import type { Locale } from "./i18n/config";

const INTL_LOCALE: Record<Locale, string> = {
  th: "th-TH",
  en: "en-GB",
};

/**
 * แปลงวันที่ ISO เป็นข้อความตามภาษา
 * คืนสตริงว่างถ้าวันที่ใช้ไม่ได้ — ดีกว่าปล่อยให้หน้าจอขึ้น "Invalid Date"
 */
export function formatDate(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

const BANGKOK_STAMP_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

type BangkokStampParts = {
  readonly year: string;
  readonly month: string;
  readonly day: string;
  readonly hour: string;
  readonly minute: string;
};

function bangkokStampPartsOf(value: string | Date | null | undefined): BangkokStampParts | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = BANGKOK_STAMP_FORMAT.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? "";
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  const hour = pick("hour");
  const minute = pick("minute");
  if (year === "" || month === "" || day === "" || hour === "" || minute === "") return null;
  return { year, month, day, hour, minute };
}

/**
 * เวลาของ log/ร่องรอยในหลังบ้าน → "YYYY-MM-DD HH:mm" ตามเวลาไทย (Asia/Bangkok)
 * ⚠️ ค่าใน DB เป็น `timestamptz` (UTC instant) — ห้ามตัดสตริง ISO ตรง ๆ (จะได้เวลา UTC คลาด 7 ชม.)
 * คืนสตริงว่างเมื่อไม่มีค่า/ค่าเพี้ยน — ไม่โยน error
 */
export function formatBangkokStamp(value: string | Date | null | undefined): string {
  const parts = bangkokStampPartsOf(value);
  return parts === null ? "" : `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** วันที่แบบวันเดียว → "YYYY-MM-DD" ตามเวลาไทย (Asia/Bangkok) · คืนสตริงว่างเมื่อค่าเพี้ยน */
export function formatBangkokDate(value: string | Date | null | undefined): string {
  const parts = bangkokStampPartsOf(value);
  return parts === null ? "" : `${parts.year}-${parts.month}-${parts.day}`;
}

/** แปลงตัวเลขเป็นรูปแบบของภาษา เช่น 1,250 → "1,250" / "๑,๒๕๐" */
export function formatNumber(value: number, locale: Locale): string {
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

/**
 * ปีที่แสดงบนหน้าจอได้ — รับเฉพาะปี 4 หลัก
 * กันค่าเพี้ยนจากแหล่งข้อมูลภายนอก (เช่น CMS) ไม่ให้หลุดไปเป็น "NaN" หรือปีติดลบบนหน้าจอ
 */
export function isDisplayableYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1000 && value <= 9999;
}

/**
 * แปลงปี (ค.ศ. ในข้อมูลต้นทาง) เป็นข้อความตามภาษา
 * - ไทย: ICU แปลงเป็นพุทธศักราชให้เอง → 1972 = "2515"
 * - อังกฤษ: ค.ศ. → "1972"
 * คืนสตริงว่างถ้าปีนั้นแสดงไม่ได้ (ผู้เรียกต้องข้ามรายการนั้น ไม่ใช่ปล่อยให้หน้าพัง)
 */
export function formatYear(year: number, locale: Locale): string {
  if (!isDisplayableYear(year)) return "";

  // ปี >= 1000 จึงเติมศูนย์ได้ตรงเสมอ และใช้ UTC เพื่อไม่ให้ปีเลื่อนตาม timezone ของเครื่องที่รัน
  const date = new Date(`${year}-01-01T00:00:00Z`);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
