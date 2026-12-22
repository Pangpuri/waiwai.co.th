import { isFormKind } from "@/lib/forms/model";
import { formTokenSecretOf, signFormToken } from "@/lib/forms/token";

export const dynamic = "force-dynamic";

/**
 * ออก time-trap token ให้ฟอร์มสาธารณะ (contact / careers / newsletter)
 * - ไม่มีฐานข้อมูล ไม่มีข้อมูลส่วนบุคคล — แค่ HMAC ของ (form, เวลาออก, nonce)
 * - `no-store` เสมอ: token ต้องสดทุกครั้งที่เปิดฟอร์ม (หน้าเว็บเป็น ISR)
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const form = url.searchParams.get("form");
  if (!isFormKind(form)) {
    return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  }

  const secret = formTokenSecretOf(process.env);
  if (secret === "") {
    console.error("[forms] token endpoint disabled: FORM_TOKEN_SECRET is not configured");
    return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  }

  const token = signFormToken(form, Date.now(), secret);
  return Response.json({ token }, { headers: { "cache-control": "no-store" } });
}
