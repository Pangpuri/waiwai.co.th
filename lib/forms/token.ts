import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Time-trap token สำหรับฟอร์มสาธารณะ (contact / careers / newsletter)
 *
 * แนวคิด: หน้าเว็บอยู่ใน ISR (render ล่วงหน้า) ⇒ ใส่เวลาที่เซิร์ฟเวอร์ตอน render ลงฟอร์มไม่ได้
 * จึงให้เบราว์เซอร์ขอ token สดจาก `GET /api/forms/token` ตอนเปิดฟอร์ม แล้วแนบกลับมาตอนส่ง
 * - token = `v1.<payload base64url>.<HMAC-SHA256 base64url>`
 * - payload = `{ f: form, t: issuedAt(ms), n: nonce }`
 * - เซิร์ฟเวอร์ตรวจ: ลายเซ็นถูกต้อง · ฟอร์มตรง · ไม่ใช่เวลาอนาคต · ใช้เวลาเติม ≥ MIN_AGE · ไม่เกิน MAX_AGE
 * ข้อจำกัดที่ตั้งใจ: ไม่เก็บ IP/คุกกี้/ข้อมูลส่วนบุคคล และไม่เรียกบริการภายนอก
 * ต้องตั้ง `FORM_TOKEN_SECRET` แยกจากคีย์หลังบ้าน (ห้ามใช้คีย์หลังบ้านกับโค้ดหน้าบ้าน)
 */
export const FORM_TOKEN_VERSION = "v1";
export const FORM_TOKEN_MIN_AGE_MS = 1500;
export const FORM_TOKEN_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export const FORM_TOKEN_FUTURE_SKEW_MS = 60 * 1000;

export type FormTokenVerdict = "ok" | "missing" | "invalid" | "too-fast" | "expired";

type TokenPayload = {
  readonly f: string;
  readonly t: number;
  readonly n: string;
};

function signatureOf(body: string, secret: string): string {
  return createHmac("sha256", secret).update(`${FORM_TOKEN_VERSION}:${body}`).digest("base64url");
}

/** ออก token ใหม่ — `now` เป็น ms (ส่งเข้ามาเพื่อทดสอบได้) */
export function signFormToken(form: string, now: number, secret: string): string {
  if (secret.trim() === "") throw new Error("Form token secret is not configured");
  const payload: TokenPayload = {
    f: form,
    t: Math.floor(now),
    n: randomBytes(12).toString("hex"),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${FORM_TOKEN_VERSION}.${body}.${signatureOf(body, secret)}`;
}

/** ตรวจ token — คืนเหตุผลที่อ่านได้ (ไม่โยน error) */
export function verifyFormToken(token: string, expectedForm: string, now: number, secret: string): FormTokenVerdict {
  if (secret.trim() === "") return "invalid";
  const trimmed = token.trim();
  if (trimmed === "") return "missing";

  const parts = trimmed.split(".");
  if (parts.length !== 3) return "invalid";
  const [version, body, signature] = parts;
  if (version !== FORM_TOKEN_VERSION || body === undefined || signature === undefined || body === "" || signature === "") {
    return "invalid";
  }

  const expectedSignature = signatureOf(body, secret);
  const actualBytes = Buffer.from(signature, "utf8");
  const expectedBytes = Buffer.from(expectedSignature, "utf8");
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) return "invalid";

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return "invalid";
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return "invalid";
  const record = parsed as Record<string, unknown>;
  if (record["f"] !== expectedForm) return "invalid";
  if (typeof record["t"] !== "number" || !Number.isFinite(record["t"])) return "invalid";
  if (typeof record["n"] !== "string" || !/^[a-f0-9]{16,64}$/.test(record["n"])) return "invalid";

  const issuedAt = record["t"];
  if (issuedAt > now + FORM_TOKEN_FUTURE_SKEW_MS) return "invalid";
  const age = now - issuedAt;
  if (age < FORM_TOKEN_MIN_AGE_MS) return "too-fast";
  if (age > FORM_TOKEN_MAX_AGE_MS) return "expired";
  return "ok";
}

/** secret ของ token ฟอร์มหน้าเว็บ — ต้องตั้ง `FORM_TOKEN_SECRET` แยกต่างหาก (ไม่ใช้คีย์หลังบ้าน) */
export function formTokenSecretOf(env: Readonly<Record<string, string | undefined>>): string {
  return env["FORM_TOKEN_SECRET"]?.trim() ?? "";
}
