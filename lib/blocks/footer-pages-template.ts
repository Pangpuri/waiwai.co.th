import { CERTIFICATE_IDS, AWARD_ITEM_IDS } from "@/features/about/content";
import { TEMPLATE_BLOCK_VERSION, templateBlockId, templateStyle } from "@/lib/blocks/template-kit";
import type { Block, BlockDocument, BlockCard } from "@/lib/blocks/types";
import { en } from "@/lib/i18n/messages/en";
import { th } from "@/lib/i18n/messages/th";

/**
 * เทมเพลตตั้งต้นของหน้า "ส่วนท้ายเว็บ" 3 หน้า (รอบ 428)
 * - awards: รางวัลและเกียรติยศ — ใช้ข้อมูลจาก `about.awards` เดิม (ไม่แต่งชื่อ/รางวัลใหม่)
 * - faq: คำถามที่พบบ่อย — การสมัครงาน + การติดต่อ/แจ้งเรื่อง (ข้อเท็จจริงจากหน้า careers/contact)
 * - pr: ประชาสัมพันธ์ — ข่าวล่าสุด (dynamic) + ผลิตภัณฑ์ไวไว ว้าว (WOW) + ช่องทางติดต่อ
 *
 * ทุกบล็อกใช้พื้นจากพาเลตต์ของธีม (`palette-*` / `theme`) ⇒ เปลี่ยนชุดสีที่เลือกแล้วหน้าตาเปลี่ยนตาม
 * และแก้ไข/ย้าย/เพิ่มบล็อกได้จาก `/admin/builder/<page>`
 */

function cardsOf(
  items: readonly { readonly title: string; readonly titleEn: string; readonly body: string; readonly bodyEn: string; readonly href?: string }[],
): readonly BlockCard[] {
  return items.map((item) => ({
    title: { th: item.title, en: item.titleEn },
    body: { th: item.body, en: item.bodyEn },
    href: item.href ?? "",
    image: null,
  }));
}

/* ── 1) รางวัลและเกียรติยศ (/about/awards) ─────────────────────────────────── */

export function buildAwardsTemplate(): BlockDocument {
  const page = th.footerPages.awards;
  const pageEn = en.footerPages.awards;
  const about = th.about.awards;
  const aboutEn = en.about.awards;

  const awardCards = AWARD_ITEM_IDS.map((id) => {
    const item = about.items[id];
    const itemEn = aboutEn.items[id];
    return {
      title: item.title,
      titleEn: itemEn.title,
      body: item.description,
      bodyEn: itemEn.description,
    };
  });

  const certificateCards = CERTIFICATE_IDS.map((id) => {
    const item = about.certificates[id];
    const itemEn = aboutEn.certificates[id];
    return {
      title: item.title,
      titleEn: itemEn.title,
      body: item.description,
      bodyEn: itemEn.description,
    };
  });

  const blocks: Block[] = [
    {
      id: templateBlockId(0),
      version: TEMPLATE_BLOCK_VERSION,
      type: "hero",
      style: templateStyle({ background: "palette-3", size: "lg", align: "left" }),
      title: { th: page.title, en: pageEn.title },
      subtitle: { th: page.intro, en: pageEn.intro },
      note: { th: "", en: "" },
      image: null,
      ctaLabel: { th: about.certificatesCta, en: aboutEn.certificatesCta },
      ctaHref: "/about/certifications",
    },
    {
      id: templateBlockId(1),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cards",
      style: templateStyle({ background: "theme", width: "wide" }),
      heading: { th: page.awardsHeading, en: pageEn.awardsHeading },
      body: { th: "", en: "" },
      columns: 3,
      items: cardsOf(awardCards),
    },
    {
      id: templateBlockId(2),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cards",
      style: templateStyle({ background: "palette-5", width: "wide" }),
      heading: { th: page.certificatesHeading, en: pageEn.certificatesHeading },
      body: { th: "", en: "" },
      columns: 3,
      items: cardsOf(certificateCards),
    },
    {
      id: templateBlockId(3),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cta",
      style: templateStyle({ background: "palette-4", width: "wide" }),
      heading: { th: about.certificatesTitle, en: aboutEn.certificatesTitle },
      body: { th: about.body, en: aboutEn.body },
      label: { th: about.certificatesCta, en: aboutEn.certificatesCta },
      href: "/about/certifications",
      tone: "theme",
    },
  ];

  return { page: "awards", blocks };
}

/* ── 2) คำถามที่พบบ่อย (/faq) ─────────────────────────────────────────────── */

export function buildFaqTemplate(): BlockDocument {
  const page = th.footerPages.faq;
  const pageEn = en.footerPages.faq;

  const careerItems = Object.values(page.careersItems).map((item, index) => {
    const itemEn = Object.values(pageEn.careersItems)[index];
    return {
      title: item.question,
      titleEn: itemEn?.question ?? "",
      body: item.answer,
      bodyEn: itemEn?.answer ?? "",
    };
  });

  const contactItems = Object.values(page.contactItems).map((item, index) => {
    const itemEn = Object.values(pageEn.contactItems)[index];
    return {
      title: item.question,
      titleEn: itemEn?.question ?? "",
      body: item.answer,
      bodyEn: itemEn?.answer ?? "",
    };
  });

  const channelItems = [
    {
      title: page.channels.careers.title,
      titleEn: pageEn.channels.careers.title,
      body: page.channels.careers.body,
      bodyEn: pageEn.channels.careers.body,
      href: "/careers",
    },
    {
      title: page.channels.contact.title,
      titleEn: pageEn.channels.contact.title,
      body: page.channels.contact.body,
      bodyEn: pageEn.channels.contact.body,
      href: "/contact",
    },
  ];

  const blocks: Block[] = [
    {
      id: templateBlockId(0),
      version: TEMPLATE_BLOCK_VERSION,
      type: "hero",
      style: templateStyle({ background: "palette-3", size: "lg", align: "left" }),
      title: { th: page.title, en: pageEn.title },
      subtitle: { th: page.intro, en: pageEn.intro },
      note: { th: "", en: "" },
      image: null,
      ctaLabel: { th: "", en: "" },
      ctaHref: "",
    },
    {
      id: templateBlockId(1),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cards",
      style: templateStyle({ background: "theme", width: "wide" }),
      heading: { th: page.careersHeading, en: pageEn.careersHeading },
      body: { th: page.careersBody, en: pageEn.careersBody },
      columns: 2,
      items: cardsOf(careerItems),
    },
    {
      id: templateBlockId(2),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cards",
      style: templateStyle({ background: "palette-5", width: "wide" }),
      heading: { th: page.contactHeading, en: pageEn.contactHeading },
      body: { th: page.contactBody, en: pageEn.contactBody },
      columns: 2,
      items: cardsOf(contactItems),
    },
    {
      id: templateBlockId(3),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cards",
      style: templateStyle({ background: "palette-4", width: "wide" }),
      heading: { th: page.channelsHeading, en: pageEn.channelsHeading },
      body: { th: "", en: "" },
      columns: 2,
      items: cardsOf(channelItems),
    },
    {
      id: templateBlockId(4),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cta",
      style: templateStyle({ background: "theme", width: "wide" }),
      heading: { th: page.channels.contact.title, en: pageEn.channels.contact.title },
      body: { th: page.note, en: pageEn.note },
      label: { th: page.channels.contact.title, en: pageEn.channels.contact.title },
      href: "/contact",
      tone: "theme",
    },
  ];

  return { page: "faq", blocks };
}

/* ── 3) ประชาสัมพันธ์ (/pr) ───────────────────────────────────────────────── */

/**
 * ผลิตภัณฑ์ไวไว ว้าว (Waiwai WOW) ที่มีในฐานข้อมูล production (id จากตาราง `product`)
 * - ถ้าฐานข้อมูลอื่นไม่มี id เหล่านี้ บล็อกจะแสดงเท่าที่มี (ไม่ทำให้หน้าพัง)
 * - แก้ไขรายการได้จากแผงบล็อก "ผลิตภัณฑ์" ในตัวสร้างหน้าเว็บ
 */
export const PR_WOW_PRODUCT_IDS = ["p46705", "p46704", "p46112", "p46706", "p46111"] as const;

export function buildPrTemplate(): BlockDocument {
  const page = th.footerPages.pr;
  const pageEn = en.footerPages.pr;

  const blocks: Block[] = [
    {
      id: templateBlockId(0),
      version: TEMPLATE_BLOCK_VERSION,
      type: "hero",
      style: templateStyle({ background: "palette-3", size: "lg", align: "left" }),
      title: { th: page.title, en: pageEn.title },
      subtitle: { th: page.intro, en: pageEn.intro },
      note: { th: "", en: "" },
      image: null,
      ctaLabel: { th: page.newsCta, en: pageEn.newsCta },
      ctaHref: "/news",
    },
    {
      id: templateBlockId(1),
      version: TEMPLATE_BLOCK_VERSION,
      type: "newsShowcase",
      style: templateStyle({ background: "theme", width: "wide" }),
      heading: { th: page.newsHeading, en: pageEn.newsHeading },
      body: { th: page.newsBody, en: pageEn.newsBody },
      columns: 3,
      limit: 6,
      showDates: true,
      showExcerpts: true,
      ctaLabel: { th: page.newsCta, en: pageEn.newsCta },
      ctaHref: "/news",
    },
    {
      id: templateBlockId(2),
      version: TEMPLATE_BLOCK_VERSION,
      type: "productShowcase",
      style: templateStyle({ background: "palette-5", width: "wide" }),
      heading: { th: page.wowHeading, en: pageEn.wowHeading },
      body: { th: page.wowBody, en: pageEn.wowBody },
      ctaLabel: { th: page.productsCta, en: pageEn.productsCta },
      ctaHref: "/products",
      cardBackground: "auto",
      imageBackground: "auto",
      columns: 3,
      showFeatured: true,
      featuredPerCategory: 3,
      categoryIds: ["instant-noodles"],
      featuredProductIds: [...PR_WOW_PRODUCT_IDS],
      showCount: true,
    },
    {
      id: templateBlockId(3),
      version: TEMPLATE_BLOCK_VERSION,
      type: "cta",
      style: templateStyle({ background: "palette-4", width: "wide" }),
      heading: { th: page.contactHeading, en: pageEn.contactHeading },
      body: { th: page.contactBody, en: pageEn.contactBody },
      label: { th: page.contactCta, en: pageEn.contactCta },
      href: "/contact",
      tone: "theme",
    },
  ];

  return { page: "pr", blocks };
}
