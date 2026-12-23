"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  CLARITY_CONSENT_DENIED,
  CLARITY_CONSENT_GRANTED,
  CLARITY_SCRIPT_ID,
  CLARITY_SCRIPT_SRC,
  clarityAllowed,
} from "@/lib/clarity";
import { COOKIE_CONSENT_ATTRIBUTE } from "@/lib/cookie-consent";

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[][] };

type WindowWithClarity = Window & { clarity?: ClarityFunction };

/**
 * โหลด Microsoft Clarity ตามรหัสโปรเจกต์ของ waiwai.co.th
 *
 * ทำไมไม่วาง `<script>` ดิบใน `<head>` ตรง ๆ
 * - เว็บนี้ต้องขอความยินยอมก่อน (คุกกี้/การบันทึกพฤติกรรม) — สคริปต์ที่ฝังใน head จะรันทันที
 *   ก่อนผู้ใช้ตอบแถบคุกกี้ ⇒ ขัดนโยบายคุกกี้และ PDPA
 * - component นี้เฝ้า `data-cookie-consent` บน `<html>` (ค่าเดียวกับแถบคุกกี้)
 *   แล้วจึงสร้างแท็ก `<script async>` ต่อท้าย `document.head` **เฉพาะตอน consent = "all"**
 * - ถ้าผู้ใช้เปลี่ยนเป็น "เฉพาะที่จำเป็น" หรือล้างคำตอบ → ส่งสัญญาณปฏิเสธให้ Clarity
 * - หน้าพรีวิวไม่โหลด (ใช้ `clarityAllowed` ตัวเดียวกับ `PageViewTracker`)
 * - ส่ง `ad_Storage: "denied"` เสมอ ⇒ ไม่แชร์ข้อมูลกับ Microsoft Ads
 */
export function MicrosoftClarity({ locale }: { readonly locale: string }) {
  const pathname = usePathname();
  const injected = useRef(false);

  useEffect(() => {
    const sync = (): void => {
      const consent = document.documentElement.getAttribute(COOKIE_CONSENT_ATTRIBUTE);
      const allowed = clarityAllowed({ consent, pathname, locale });
      const w = window as WindowWithClarity;

      if (allowed) {
        if (w.clarity === undefined) {
          const queued: ClarityFunction = (...args) => {
            queued.q ??= [];
            queued.q.push(args);
          };
          queued.q = [];
          w.clarity = queued;
        }

        /* ส่งสัญญาณก่อนโหลด/stretch รอบแรก และทุกครั้งที่กลับมา consent all */
        w.clarity("consentv2", CLARITY_CONSENT_GRANTED);

        if (!injected.current && document.getElementById(CLARITY_SCRIPT_ID) === null) {
          const script = document.createElement("script");
          script.id = CLARITY_SCRIPT_ID;
          script.async = true;
          script.src = CLARITY_SCRIPT_SRC;
          document.head.appendChild(script);
          injected.current = true;
        }
        return;
      }

      /* ไม่ได้ยินยอม (หรืออยู่หน้าพรีวิว) — ถ้า Clarity ถูกโหลดไปแล้วให้สั่งหยุดบันทึก */
      if (w.clarity !== undefined) {
        w.clarity("consentv2", CLARITY_CONSENT_DENIED);
      }
    };

    sync();

    /* แถบคุกกี้เปลี่ยน attribute บน <html> โดยไม่ reload หน้า ⇒ ต้องเฝ้า DOM */
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [COOKIE_CONSENT_ATTRIBUTE],
    });
    return () => observer.disconnect();
  }, [locale, pathname]);

  return null;
}
