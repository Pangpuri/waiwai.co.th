import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  CLARITY_CONSENT_DENIED,
  CLARITY_CONSENT_GRANTED,
  CLARITY_FIRST_PARTY_COOKIES,
  CLARITY_PROJECT_ID,
  CLARITY_SCRIPT_SRC,
  clarityAllowed,
} from "@/lib/clarity";
import { privacyPage as enPrivacy } from "@/lib/i18n/messages/areas/en/privacy";
import { privacyPage as thPrivacy } from "@/lib/i18n/messages/areas/th/privacy";

/**
 * ด่าน Microsoft Clarity (รอบ 430)
 *
 * คุม 3 เรื่อง
 * 1) รหัสโปรเจกต์/URL ตรงกับที่เจ้าของให้มา — กันสคริปต์ไปโหลดโปรเจกต์อื่น
 * 2) โหลดเฉพาะเมื่อ consent = "all" และไม่โหลดบนหน้าพรีวิว/หลังบ้าน
 * 3) นโยบายความเป็นส่วนตัว/คุกกี้พูดตรงกับสิ่งที่โค้ดทำ (ไม่แชร์ Microsoft Ads · ไม่โหลดถ้าเฉพาะที่จำเป็น)
 */

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (...parts: readonly string[]): string => readFileSync(path.join(ROOT, ...parts), "utf8");

test("clarity: รหัสโปรเจกต์และ URL ตรงกับของ waiwai.co.th", () => {
  assert.equal(CLARITY_PROJECT_ID, "zxgc4ulud9");
  assert.equal(CLARITY_SCRIPT_SRC, "https://www.clarity.ms/tag/zxgc4ulud9?ref=bwt");
  assert.deepEqual([...CLARITY_FIRST_PARTY_COOKIES], ["_clck", "_clsk"]);
});

test("clarity: consent mode ปิด ad storage เสมอ", () => {
  assert.equal(CLARITY_CONSENT_GRANTED.ad_Storage, "denied", "ห้ามแชร์กับ Microsoft Ads");
  assert.equal(CLARITY_CONSENT_GRANTED.analytics_Storage, "granted");
  assert.equal(CLARITY_CONSENT_DENIED.ad_Storage, "denied");
  assert.equal(CLARITY_CONSENT_DENIED.analytics_Storage, "denied");
});

test("clarity: โหลดเฉพาะ consent=all บนหน้าสาธารณะ (ไม่โหลด preview/หลังบ้าน)", () => {
  assert.equal(clarityAllowed({ consent: "all", pathname: "/th", locale: "th" }), true);
  assert.equal(clarityAllowed({ consent: "all", pathname: "/en/news/148172", locale: "en" }), true);
  assert.equal(clarityAllowed({ consent: "essential", pathname: "/th", locale: "th" }), false);
  assert.equal(clarityAllowed({ consent: null, pathname: "/th", locale: "th" }), false);
  assert.equal(clarityAllowed({ consent: "ALL", pathname: "/th", locale: "th" }), false);
  assert.equal(clarityAllowed({ consent: "all", pathname: "/th/preview/home", locale: "th" }), false);
  assert.equal(clarityAllowed({ consent: "all", pathname: "/admin/media", locale: "th" }), false);
});

test("clarity: component ฉีด script ลง head ตาม consent และเฝ้า attribute ของแถบคุกกี้", () => {
  const component = read("features", "analytics", "ui", "microsoft-clarity.tsx");
  assert.ok(component.includes("COOKIE_CONSENT_ATTRIBUTE"), "ต้องอ่าน attribute เดียวกับแถบคุกกี้");
  assert.ok(component.includes("clarityAllowed({ consent, pathname, locale })"), "ต้องใช้เงื่อนไขกลาง");
  assert.ok(component.includes("MutationObserver"), "ต้องตอบสนองเมื่อผู้ใช้กดยอมรับ/เปลี่ยนใจโดยไม่ reload");
  assert.ok(component.includes("document.head.appendChild(script)"), "ต้องวางแท็ก script ต่อท้าย <head>");
  assert.ok(component.includes("CLARITY_SCRIPT_SRC"), "ต้องใช้ URL กลาง ไม่พิมพ์ซ้ำ");
  assert.ok(component.includes("consentv2"), "ต้องส่ง Consent API v2");
  assert.ok(component.includes("CLARITY_CONSENT_GRANTED") && component.includes("CLARITY_CONSENT_DENIED"));
  assert.ok(!component.includes("dangerouslySetInnerHTML"), "ไม่ใช้ inline script ดิบ");
});

test("clarity: layout สาธารณะ mount component — หลังบ้านไม่อยู่ใน layout นี้", () => {
  const layout = read("app", "[lang]", "layout.tsx");
  assert.ok(layout.includes('import { MicrosoftClarity } from "@/features/analytics/ui/microsoft-clarity"'));
  assert.ok(layout.includes("<MicrosoftClarity locale={chromeLocale} />"));
  assert.ok(!layout.includes("<script src=\"https://www.clarity.ms"), "ห้ามวาง script ดิบใน head");
});

test("clarity: นโยบายความเป็นส่วนตัว TH/EN เปิดเผย Clarity และเงื่อนไขความยินยอม", () => {
  for (const [locale, dict] of [
    ["th", thPrivacy],
    ["en", enPrivacy],
  ] as const) {
    const text = `${dict.collectAnalyticsBody} ${dict.cookiesBody} ${dict.sharingBody}`;
    assert.ok(text.includes("Microsoft Clarity"), `${locale}: ต้องระบุ Microsoft Clarity`);
    assert.ok(text.includes("Microsoft Ads"), `${locale}: ต้องบอกว่าไม่แชร์กับ Microsoft Ads`);
    assert.ok(dict.cookiesBody.includes("_clck") && dict.cookiesBody.includes("_clsk"), `${locale}: ต้องระบุคุกกี้ Clarity`);
  }
});
