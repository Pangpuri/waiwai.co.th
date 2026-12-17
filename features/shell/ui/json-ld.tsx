import type { Locale } from "@/lib/i18n/config";
import type { SiteSettings } from "@/lib/site-settings/model";
import {
  breadcrumbListJsonLd,
  newsArticleJsonLd,
  organizationJsonLd,
  websiteJsonLd,
  type BreadcrumbSchemaItem,
  type JsonLdObject,
  type NewsArticleSchemaInput,
} from "@/lib/seo/structured-data";

/**
 * ข้อมูลโครงสร้าง (JSON-LD) สำหรับเครื่องค้นหา (X1.4)
 *
 * ⚠️ ทำไมไม่ใช้ `InlineScript`
 *    `InlineScript` ออกแบบสำหรับสคริปต์ที่ต้องรัน "ก่อน paint" และสลับ `type` ระหว่าง
 *    `text/javascript` (ตอนส่ง HTML) กับ `text/plain` (ฝั่ง client) — ถ้าใช้กับ JSON-LD
 *    ฝั่ง client จะได้ `type="text/plain"` ซึ่งเครื่องค้นหาอ่านไม่ได้
 *    ที่นี่เป็น **Server Component** ⇒ ไม่มีปัญหา React 19 เตือนเรื่อง `<script>` ที่สร้างบน client
 *    (สคริปต์นี้อยู่ใน HTML ที่เรนเดอร์จากเซิร์ฟเวอร์เท่านั้น)
 *
 * ⚠️ ข้อมูลต้องมาจากค่าที่ตรวจแล้วเท่านั้น — ไม่ใส่ค่าที่ผู้ใช้อิสระกรอกลงไปโดยไม่ผ่าน parse
 *    และต้องไม่ทำให้หน้าเว็บพังถ้าค่าหาย (ประกอบออบเจ็กต์แบบ "มีก็ใส่ ไม่มีก็ไม่ใส่")
 * ⚠️ ตรรกะประกอบ payload อยู่ใน `lib/seo/structured-data.ts` (pure · มีเทสต์)
 */

function organizationPayload(locale: Locale, settings: SiteSettings): readonly JsonLdObject[] {
  const pick = (value: { readonly th: string; readonly en: string }): string =>
    locale === "en" && value.en.trim() !== "" ? value.en : value.th;
  const siteName = locale === "en" && settings.name.en.trim() !== "" ? settings.name.en : settings.name.th;

  return [
    organizationJsonLd({
      name: siteName,
      legalName: pick(settings.organization.legalName),
      address: pick(settings.organization.address),
      phone: settings.organization.phone,
      email: settings.organization.email,
      socials: settings.socials,
    }),
    websiteJsonLd({ siteName, locale }),
  ];
}

/**
 * วาง JSON-LD ลงหน้าเว็บ
 * - `kind="organization"` = องค์กร + เว็บไซต์ (ใช้ที่หน้าแรก)
 * - `kind="breadcrumb"` = เส้นทางหน้า (ใช้ที่หน้าย่อย — ออกให้อัตโนมัติจาก `Breadcrumb`)
 * - `kind="newsArticle"` = บทความข่าว (`/news/[id]`)
 */
export function JsonLd(
  props:
    | { readonly kind: "organization"; readonly locale: Locale; readonly settings: SiteSettings }
    | { readonly kind: "breadcrumb"; readonly items: readonly BreadcrumbSchemaItem[] }
    | { readonly kind: "newsArticle"; readonly article: NewsArticleSchemaInput },
) {
  const payload: readonly JsonLdObject[] =
    props.kind === "organization"
      ? organizationPayload(props.locale, props.settings)
      : props.kind === "newsArticle"
        ? [newsArticleJsonLd(props.article)]
        : [breadcrumbListJsonLd(props.items)];

  return (
    <>
      {payload.map((entry, index) => (
        <script
          key={index}
          type="application/ld+json"
          // เนื้อหาสร้างจากออบเจ็กต์ที่เราประกอบเอง (ค่าที่ผู้ใช้กรอกถูก escape ด้วย JSON.stringify)
          dangerouslySetInnerHTML={{ __html: JSON.stringify(entry).replace(/</g, "\u003c") }}
        />
      ))}
    </>
  );
}
