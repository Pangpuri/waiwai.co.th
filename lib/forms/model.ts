import { isValidEmail } from "@/lib/validate";

/**
 * ตรรกะฟอร์มหน้าเว็บ (X1.9) — **บริสุทธิ์ ทดสอบได้ ไม่ต้องมี Next/DB**
 *
 * มติผู้ใช้ รอบที่ 64: ทุกฟอร์ม **เก็บลงฐานข้อมูล** ไม่พึ่งอีเมล
 * ⇒ ต้องตรวจให้ครบที่นี่ (ฝั่งเซิร์ฟเวอร์) เพราะ HTML attribute กันได้แค่คนที่ใช้เบราว์เซอร์ปกติ
 */

export const FORM_KINDS = ["contact", "newsletter", "careers"] as const;
export type FormKind = (typeof FORM_KINDS)[number];

export type FormLocale = "th" | "en";

export const MAX_NAME_LENGTH = 120;
export const MAX_EMAIL_LENGTH = 160;
export const MAX_PHONE_LENGTH = 40;
/**
 * ช่อง `topic`: ฟอร์มติดต่อใช้รหัสหัวข้อสั้น ๆ · ฟอร์มสมัครงานใช้ "ตำแหน่ง (ฝ่าย)"
 * (ชื่อตำแหน่ง ≤200 + ฝ่าย ≤120 + วงเล็บ/ช่องว่าง 3 = 323) ⇒ เผื่อให้เก็บครบโดยไม่ถูกตัด
 */
export const MAX_TOPIC_LENGTH = 330;
export const MAX_SUBJECT_LENGTH = 200;
export const MAX_MESSAGE_LENGTH = 4000;
export const MIN_MESSAGE_LENGTH = 10;

/** จำกัดความถี่: ส่งได้ไม่เกิน 5 ครั้ง / 10 นาที ต่ออีเมล */
export const MAX_SUBMISSIONS_PER_WINDOW = 5;
/** เพดานรวมต่อฟอร์มในหน้าต่างเดียวกัน — กันบอทสุ่มอีเมลยิงรัว (นับเฉพาะแถวที่ไม่ใช่ spam) */
export const MAX_SUBMISSIONS_PER_FORM_WINDOW = 20;
export const SUBMISSION_WINDOW_MS = 10 * 60 * 1000;
/** ข้อความที่มีลิงก์เกินจำนวนนี้ถือว่าสแปม (ค่าเริ่มต้น 3 ลิงก์) */
export const MAX_MESSAGE_URLS = 3;

export type FieldIssue = {
  readonly field: string;
  readonly code: string;
};

export type SubmissionDraft = {
  readonly form: FormKind;
  /** ภาษาของหน้าที่ส่งฟอร์ม — ใช้เลือกภาษาอีเมลตอบกลับอัตโนมัติ (ค่าเริ่มต้น th) */
  readonly locale: FormLocale;
  readonly email: string;
  readonly name: string;
  readonly phone: string;
  readonly topic: string;
  readonly subject: string;
  readonly message: string;
  readonly consent: boolean;
  readonly payload: Readonly<Record<string, string>>;
};

export function isFormKind(value: unknown): value is FormKind {
  return typeof value === "string" && (FORM_KINDS as readonly string[]).includes(value);
}

function read(fields: Readonly<Record<string, string>>, key: string, max: number): string {
  const value = fields[key];
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export type ValidationResult =
  /** ผ่าน: `spam` = ต้องบันทึกเป็นสแปม (กับดักบอต) — ผู้ใช้ยังเห็นข้อความ "สำเร็จ" */
  | { readonly ok: true; readonly value: SubmissionDraft; readonly spam: boolean }
  | { readonly ok: false; readonly issues: readonly FieldIssue[]; readonly spam: boolean };

/**
 * ตรวจข้อมูลที่ส่งมาจากฟอร์ม
 *
 * - **กับดักบอต (honeypot)**: ช่อง `website` ต้องว่าง — มนุษย์มองไม่เห็น แต่บอตมักกรอก
 *   ⇒ ถ้ากรอก = ตอบ "สำเร็จ" แต่บันทึกเป็น `spam` (ไม่บอกบอตว่าโดนจับได้)
 * - ฟอร์มไหนต้องการอะไร: ติดต่อ = ชื่อ/อีเมล/หัวข้อ/รายละเอียด · รับข่าวสาร = อีเมล · สมัครงาน = ชื่อ/อีเมล/ตำแหน่ง
 * - **ต้องยินยอม (PDPA) ทุกฟอร์ม** — ไม่ยินยอม = ไม่รับ
 */
/**
 * ปรับชื่อช่องจาก "หน้าเว็บรุ่นเก่า" ให้เป็นชื่อที่ validator ใช้ (รอบที่ 296)
 *
 * 🐞 ต้นเหตุของบั๊กจริง: ฟอร์มติดต่อที่หน้าจอเคยตั้งชื่อช่องข้อความว่า `details`
 * แต่ `validateSubmission` อ่าน `message` ⇒ **กรอกครบแล้วระบบตอบ "ข้อมูลไม่ครบ" และไม่บันทึกอะไรเลย**
 * (นักการตลาดกรอกฟอร์มจริงแล้วไม่มีข้อความเข้าหลังบ้าน)
 *
 * ทำไมต้องมีตัวช่วยนี้ ไม่ใช่แก้ที่หน้าจออย่างเดียว
 * - หน้าเว็บถูก cache (ISR 300 วิ) + เบราว์เซอร์ที่เปิดค้างไว้จะยังส่ง `details` อยู่ช่วงหนึ่ง
 * - ฟอร์มในบล็อกของหน้าตัวสร้างใช้คอมโพเนนต์เดียวกัน ⇒ ต้องกันทั้งสองทาง
 * - ที่นี่คือ "ประตูเดียว" ที่ทุกฟอร์มผ่านก่อนตรวจ (ทั้งหน้าจอโค้ดและบล็อก)
 */
export function normalizeSubmissionFields(fields: Readonly<Record<string, string>>): Record<string, string> {
  const next: Record<string, string> = { ...fields };

  /* ชื่อช่องข้อความ: `message` = ชื่อจริง · `details` = ชื่อเดิมของฟอร์มติดต่อ (เก็บไว้เพื่อความเข้ากันได้) */
  if (read(next, "message", MAX_MESSAGE_LENGTH) === "" && read(next, "details", MAX_MESSAGE_LENGTH) !== "") {
    next["message"] = next["details"] ?? "";
  }

  return next;
}

export function validateSubmission(form: unknown, fields: Readonly<Record<string, string>>): ValidationResult {
  const issues: FieldIssue[] = [];
  const spam = read(fields, "website", 200) !== "";

  if (!isFormKind(form)) {
    return { ok: false, issues: [{ field: "form", code: "unknown-form" }], spam: false };
  }

  const email = read(fields, "email", MAX_EMAIL_LENGTH);
  const name = read(fields, "name", MAX_NAME_LENGTH);
  const locale: FormLocale = read(fields, "lang", 8) === "en" ? "en" : "th";
  const consent = fields["consent"] === "1" || fields["consent"] === "on" || fields["consent"] === "true";

  if (email === "" || !isValidEmail(email)) issues.push({ field: "email", code: "invalid-email" });
  if (!consent) issues.push({ field: "consent", code: "consent-required" });

  const phone = read(fields, "phone", MAX_PHONE_LENGTH);
  const topic = read(fields, "topic", MAX_TOPIC_LENGTH);
  const subject = read(fields, "subject", MAX_SUBJECT_LENGTH);
  const message = read(fields, "message", MAX_MESSAGE_LENGTH);

  if (form === "contact") {
    if (name === "") issues.push({ field: "name", code: "required" });
    if (topic === "") issues.push({ field: "topic", code: "required" });
    if (subject === "") issues.push({ field: "subject", code: "required" });
    if (message.length < MIN_MESSAGE_LENGTH) issues.push({ field: "message", code: "too-short" });
  }

  if (form === "careers") {
    if (name === "") issues.push({ field: "name", code: "required" });
    if (topic === "") issues.push({ field: "topic", code: "required" });
  }

  if (issues.length > 0) return { ok: false, issues, spam };

  /* เก็บฟิลด์เพิ่มเติมของแต่ละฟอร์ม (ไม่เก็บ honeypot และไม่เก็บฟิลด์ภายในของ React/Next เช่น $ACTION_*) */
  const payload: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key.startsWith("$")) continue;
    if (key === "website" || key === "formToken" || key === "consent" || key === "form" || key === "lang") continue;
    if (typeof value !== "string") continue;
    if (["email", "name", "phone", "topic", "subject", "message"].includes(key)) continue;
    payload[key.slice(0, 40)] = value.trim().slice(0, 500);
  }

  return {
    ok: true,
    spam,
    value: { form, locale, email, name, phone, topic, subject, message, consent, payload },
  };
}

/**
 * ตรวจความถี่การส่ง (X1.9) — กันคน/bot ยิงรัว
 * @param recentAt เวลาที่ส่งในหน้าต่างล่าสุด (ms)
 */
export function evaluateSubmissionRate(recentAt: readonly number[], now: number): { readonly blocked: boolean; readonly retryAfterMs: number } {
  return evaluateRateWindow(recentAt, now, MAX_SUBMISSIONS_PER_WINDOW);
}

/** เพดานรวมต่อฟอร์ม (สุ่มอีเมลไม่ช่วยให้ผ่าน) — ใช้หน้าต่างเวลาเดียวกับต่ออีเมล */
export function evaluateFormSubmissionRate(
  recentAt: readonly number[],
  now: number,
): { readonly blocked: boolean; readonly retryAfterMs: number } {
  return evaluateRateWindow(recentAt, now, MAX_SUBMISSIONS_PER_FORM_WINDOW);
}

function evaluateRateWindow(
  recentAt: readonly number[],
  now: number,
  max: number,
): { readonly blocked: boolean; readonly retryAfterMs: number } {
  const inWindow = recentAt.filter((at) => now - at <= SUBMISSION_WINDOW_MS);
  if (inWindow.length < max) return { blocked: false, retryAfterMs: 0 };

  const oldest = inWindow.reduce((earliest, at) => Math.min(earliest, at), now);
  return { blocked: true, retryAfterMs: Math.max(0, oldest + SUBMISSION_WINDOW_MS - now) };
}

/** นับจำนวนลิงก์ (http/https/www.) ในข้อความ — ใช้เป็นสัญญาณสแปมเบื้องต้น */
export function countMessageUrls(text: string): number {
  const matches = text.match(/https?:\/\/|www\./gi);
  return matches === null ? 0 : matches.length;
}

/**
 * ตรวจเนื้อหาแบบง่าย: หัวข้อ + ข้อความยาวมีลิงก์เกิน `MAX_MESSAGE_URLS` ⇒ สงสัยสแปม
 * (ไม่ใช้รายการคำต้องห้าม เพื่อเลี่ยงตีความผิดกับข้อความธุรกิจปกติ)
 */
export function looksLikeSpamContent(input: { readonly subject: string; readonly message: string }): boolean {
  return countMessageUrls(`${input.subject}\n${input.message}`) > MAX_MESSAGE_URLS;
}
