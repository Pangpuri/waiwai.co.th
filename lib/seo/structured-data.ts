import type { Locale } from "@/lib/i18n/config";
import { SITE } from "@/lib/site";

/**
 * ตัวสร้างข้อมูลโครงสร้าง (JSON-LD / schema.org) — ตรรกะล้วน ทดสอบได้
 *
 * แยกจาก `features/shell/ui/json-ld.tsx` เพราะ
 * - component วาง `<script>` ฝั่งเซิร์ฟเวอร์เท่านั้น
 * - ตรรกะการประกอบ payload ควรถูกทดสอบตรง ๆ โดยไม่ต้องเรนเดอร์ React
 *
 * กติกา: ไม่ใส่ค่าที่ผู้ใช้กรอกโดยไม่ผ่าน parse · ช่องที่ว่าง = ไม่ใส่คีย์นั้น
 * (กัน Google อ่านค่าว่างเป็นข้อมูลผิด)
 */

export type JsonLdObject = Readonly<Record<string, unknown>>;

/** พาธในเว็บ → URL เต็มบนโดเมน canonical (มติ: ใช้ www.waiwai.co.th) */
export function absoluteUrlOf(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "") return SITE.url;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${SITE.url}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

export type OrganizationSchemaInput = {
  readonly name: string;
  readonly legalName: string;
  readonly address: string;
  readonly phone: string;
  readonly email: string;
  readonly socials: readonly string[];
};

export function organizationJsonLd(input: OrganizationSchemaInput): JsonLdObject {
  const name = input.name.trim();
  const legalName = input.legalName.trim();
  const address = input.address.trim();
  const phone = input.phone.trim();
  const email = input.email.trim();
  const socials = input.socials.map((value) => value.trim()).filter((value) => value !== "");

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    ...(legalName === "" ? {} : { legalName }),
    url: SITE.url,
    ...(address === "" ? {} : { address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "TH" } }),
    ...(phone === "" ? {} : { telephone: phone }),
    ...(email === "" ? {} : { email }),
    ...(socials.length === 0 ? {} : { sameAs: socials }),
  };
}

export function websiteJsonLd(input: { readonly siteName: string; readonly locale: Locale }): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.siteName.trim(),
    url: SITE.url,
    inLanguage: input.locale === "th" ? "th-TH" : "en",
  };
}

export type BreadcrumbSchemaItem = {
  readonly name: string;
  readonly path: string;
};

/**
 * BreadcrumbList — `path` ว่าง = รายการปัจจุบัน (ไม่ต้องมี `item` ตามแนวทาง Google)
 * รายการที่ไม่มีชื่อจะถูกตัดทิ้ง และ position ถูกนับใหม่ให้ต่อเนื่อง
 */
export function breadcrumbListJsonLd(items: readonly BreadcrumbSchemaItem[]): JsonLdObject {
  const allowed = items.filter((item) => item.name.trim() !== "");

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: allowed.map((item, index) => {
      const path = item.path.trim();
      return {
        "@type": "ListItem",
        position: index + 1,
        name: item.name.trim(),
        ...(path === "" ? {} : { item: absoluteUrlOf(path) }),
      };
    }),
  };
}

export type NewsArticleSchemaInput = {
  readonly headline: string;
  readonly description: string;
  /** พาธ localized ของข่าว เช่น `/th/news/148172` */
  readonly path: string;
  /** พาธภาพ (`/media/<id>`) หรือ null */
  readonly imagePath: string | null;
  /** `YYYY-MM-DDTHH:MM` เวลาไทย หรือ null */
  readonly publishedLocal: string | null;
  readonly language: Locale;
  readonly publisherName: string;
  readonly publisherLogoPath: string;
};

function bangkokLocalToIso(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00+07:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}+07:00`;
  return trimmed;
}

export function newsArticleJsonLd(input: NewsArticleSchemaInput): JsonLdObject {
  const headline = input.headline.trim();
  const description = input.description.trim();
  const imagePath = input.imagePath === null ? "" : input.imagePath.trim();
  const published = bangkokLocalToIso(input.publishedLocal);
  const publisherName = input.publisherName.trim();
  const publisherLogoPath = input.publisherLogoPath.trim();

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline,
    ...(description === "" ? {} : { description }),
    ...(imagePath === "" ? {} : { image: [absoluteUrlOf(imagePath)] }),
    ...(published === null ? {} : { datePublished: published, dateModified: published }),
    author: { "@type": "Organization", name: publisherName },
    publisher: {
      "@type": "Organization",
      name: publisherName,
      ...(publisherLogoPath === ""
        ? {}
        : { logo: { "@type": "ImageObject", url: absoluteUrlOf(publisherLogoPath) } }),
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrlOf(input.path) },
    url: absoluteUrlOf(input.path),
    inLanguage: input.language === "th" ? "th-TH" : "en",
  };
}
