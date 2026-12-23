/**
 * Microsoft Clarity — ค่าคงที่และการตัดสินใจโหลด (ตรรกะล้วน ทดสอบได้)
 *
 * กติกาความเป็นส่วนตัวของเว็บนี้
 * - **โหลดเฉพาะเมื่อผู้ใช้กด "ยอมรับทั้งหมด"** (`localStorage` ค่า `all`) เท่านั้น
 * - ตัวเลือก "เฉพาะที่จำเป็น" = ไม่โหลดสคริปต์ Clarity เลย
 * - ไม่โหลดในหน้าพรีวิว (`/<lang>/preview/...`) และหลังบ้าน (`/admin` อยู่นอก layout นี้อยู่แล้ว)
 * - ส่ง `ad_Storage: "denied"` เสมอ เพื่อไม่ให้เชื่อมกับ Microsoft Ads / ไม่ตั้งคุกกี้โฆษณา
 *   (ใช้เพื่อวิเคราะห์ UX: heatmap/session replay เท่านั้น)
 * - ข้อความในหน้า `/cookie-policy` และ `/privacy` ต้องตรงกับค่าคงที่ในไฟล์นี้
 */

import { isTrackablePageViewPath } from "@/lib/analytics/model";

/** รหัสโปรเจกต์ Clarity ของ waiwai.co.th (ให้มาจากเจ้าของ — ห้ามเปลี่ยนเอง) */
export const CLARITY_PROJECT_ID = "zxgc4ulud9";

/** URL ของแท็ก Clarity (ตามโค้ดที่ Microsoft ให้มา) */
export const CLARITY_SCRIPT_SRC = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}?ref=bwt`;

/** id ของแท็ก script ที่เราสร้าง — กันการฉีดซ้ำเมื่อ effect ทำงานหลายครั้ง */
export const CLARITY_SCRIPT_ID = "ms-clarity-script";

/** คุกกี้ first-party ที่ Clarity ใช้ (ต้องตรงกับ `lib/cookie-policy.ts`) */
export const CLARITY_FIRST_PARTY_COOKIES = ["_clck", "_clsk"] as const;

/**
 * สัญญาณความยินยอมที่ส่งให้ Clarity (Consent API v2)
 * - analytics_Storage = granted → ใช้ทำ heatmap/session replay ได้
 * - ad_Storage = denied → ไม่แชร์ข้อมูลกับ Microsoft Ads และไม่ใช้คุกกี้โฆษณา
 */
export const CLARITY_CONSENT_GRANTED = {
  ad_Storage: "denied",
  analytics_Storage: "granted",
} as const;

/** ถอน/ปฏิเสธความยินยอม — ให้ Clarity หยุดบันทึกและลบคุกกี้ที่เกี่ยวข้อง */
export const CLARITY_CONSENT_DENIED = {
  ad_Storage: "denied",
  analytics_Storage: "denied",
} as const;

export type ClarityConsentValue = "all" | "essential" | null;

/**
 * ควรโหลด Clarity บนหน้าปัจจุบันไหม
 * - ต้องมี consent = "all" เท่านั้น
 * - ต้องเป็นหน้าสาธารณะที่ track ได้ (ตัด `/preview` ออกเหมือน page view)
 */
export function clarityAllowed(input: {
  readonly consent: string | null;
  readonly pathname: string;
  readonly locale: string;
}): boolean {
  if (input.consent !== "all") return false;
  return isTrackablePageViewPath(input.pathname, input.locale);
}
