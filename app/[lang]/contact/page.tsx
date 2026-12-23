import type { Metadata } from "next";
import { SubmitForm } from "@/features/forms/ui/submit-form";
import { ContactFormFields } from "@/features/forms/ui/form-fields";
import Image from "next/image";
import { notFound } from "next/navigation";

import { BlockDocumentView } from "@/features/blocks/block-renderer";
import { MapEmbed } from "@/features/blocks/ui/map-embed";
import { loadBlockMediaSizes } from "@/lib/blocks/media-size-server";
import { loadLiveBlockDocument } from "@/lib/blocks/page-loader";
import { firstBlockSurfaceClass } from "@/lib/blocks/style";

import { CONTACT_PLANTS, MAP_IMAGE } from "@/features/contact/content";
import { attachContactFactoryMaps } from "@/lib/contact/document";
import { Breadcrumb, BreadcrumbBar } from "@/features/shell/ui/breadcrumb";
import { buildAlternates, isLocale, localePath } from "@/lib/i18n/config";
import { getMessages, getMessagesFor } from "@/lib/i18n/dictionaries";
import { loadPageSeo } from "@/lib/pages/repository";
import { withPageSeo } from "@/lib/seo/page-seo";
import { loadSiteSettings } from "@/lib/site-settings/loader";
import { resolveNotice } from "@/lib/site-settings/model";

/*
  ต่ออายุเพจนี้เองทุก 5 นาที (ตาข่ายกันลืม) — กดเผยแพร่จากหลังบ้านจะสั่งให้สร้างใหม่ทันที (X1.7)
  ⚠️ ต้องเป็น **ค่าคงที่ literal** เท่านั้น · Next อ่านค่านี้จากซอร์สตอน build
     (ถ้าเขียน = PAGE_REVALIDATE_SECONDS จะพังด้วย "Invalid segment configuration export detected")
     เทสต์ scripts/test-isr.ts บังคับให้ค่านี้ตรงกับ PAGE_REVALIDATE_SECONDS ใน lib/cache/window.ts
*/
export const revalidate = 300;

/**
 * หน้า /contact (ติดต่อเรา)
 *
 * - ช่องทางติดต่อ + ที่ตั้งโรงงาน (ข้อมูลจริงจากแผนที่/ประกาศของบริษัท)
 * - ฟอร์มติดต่อ **ใช้งานจริง** (X1.9 รอบที่ 66): ส่งเข้าฐานข้อมูล + ยินยอม PDPA + กับดักบอต
 *   ⚠️ รอบที่ 267: **เอาป้าย "ตัวอย่าง/ยังไม่เปิดใช้งาน" ออกแล้ว** (ล้าสมัย — มติเจ้าของ)
 *   และเพิ่มนโยบาย "กดเผยแพร่ = ขึ้นเว็บทันที" (มติ D27 ข้อ 3) ให้ตรงกับหน้าแรก/บริษัท
 * - แผนที่ที่ตั้งโรงงาน (ภาพที่บริษัททำเอง — ย่อขนาดด้วย sharp ก่อนใช้)
 */

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);

  /* ค่า SEO จากหลังบ้าน (W2) — ไม่ตั้งค่า = ใช้ค่าเดิมจากพจนานุกรมเป๊ะ */
  return withPageSeo(lang, "/contact", {
    title: { absolute: messages.contactPage.meta.title },
    description: messages.contactPage.meta.description,
    alternates: buildAlternates(lang, "/contact"),
    openGraph: {
      title: messages.contactPage.meta.title,
      description: messages.contactPage.meta.description,
    },
  }, () => loadPageSeo("contact"));
}

export default async function ContactPage({ params }: PageProps<"/[lang]/contact">) {
  const { lang } = await params;

  // ภาษาที่ไม่รองรับ → 404 (ไม่ใช่ 500) เหมือนหน้าอื่น
  if (!isLocale(lang)) notFound();
  const messages = await getMessages(lang);

  /*
    ข้อความใต้ฟอร์มติดต่อ (รอบ 337) — ผู้ดูแลแก้จาก `/admin/settings`
    เว้นว่าง = ข้อความเดิมจากพจนานุกรม (ทั้งเลย์เอาต์โค้ดด้านล่างและบล็อกฟอร์มที่เผยแพร่)
  */
  const siteSettings = await loadSiteSettings(lang);
  const contactNotice = resolveNotice(siteSettings.notices.contactForm, lang, messages.contactPage.note);

  /*
    ── เนื้อหาของหน้านี้มาจากไหน (S2 · รอบที่ 82) ────────────────────────────────
    1. ถ้าหลังบ้าน **กดเผยแพร่ (มติ 2026-10-09: หน้าแรกขึ้นเว็บทันที · หน้าอื่นยังไม่ขึ้นเว็บ)** ⇒ เรนเดอร์เอกสารบล็อกที่เผยแพร่
       (ตัวเรนเดอร์เดียวกับพรีวิว ⇒ "สิ่งที่เห็นตอนแก้ = สิ่งที่ขึ้นเว็บ" 1:1)
    2. ถ้าไม่ ⇒ ใช้เลย์เอาต์ที่ออกแบบไว้ด้านล่างเหมือนเดิม **ไม่มีการเปลี่ยนแปลงโดยไม่ตั้งใจ**
    หน้าเว็บยังเปิดได้เสมอ แม้ไม่มีฐานข้อมูล (เดโม) หรือฐานข้อมูลล่ม — ตัวโหลดคืน null ให้เอง
  */
  const liveRaw = await loadLiveBlockDocument("contact");
  /* ตาข่ายกันลืม: เอกสารใน DB ที่เผยแพร่ก่อนรอบ 431 ยังไม่มีฟิลด์ map ⇒ เติมมินิแมปโรงงาน 1/2 ให้ */
  const liveDocument = liveRaw === null ? null : attachContactFactoryMaps(liveRaw);
  if (liveDocument !== null) {
    /*
      ⚠️ ต้องส่ง `heading` เสมอ (a11y · 1 h1 ต่อหน้า) — เอกสารบล็อกไม่มี h1 ในตัวเอง
      เคสจริงรอบที่ 267: เผยแพร่แล้วหน้า /contact **ไม่มี h1 เลย** เพราะไม่ได้ส่งค่านี้
    */
    return (
      <>
        <BreadcrumbBar
          ariaLabel={messages.a11y.breadcrumb}
          items={[
            { label: messages.nav.home, href: localePath(lang, "/") },
            { label: messages.nav.contact },
          ]}
          /* พื้นแถบ breadcrumb = พื้นของบล็อกแรกที่อยู่ติดลงไป (รอบ 413) */
          surfaceClassName={firstBlockSurfaceClass(liveDocument.blocks)}
        />
        <BlockDocumentView
          document={liveDocument}
          language={lang}
          heading={messages.contactPage.title}
          contactNotice={contactNotice}
          mediaSizes={await loadBlockMediaSizes(liveDocument)}
        />
      </>
    );
  }

  const m = messages.contactPage;

  return (
    <>
      <section className="site-theme-palette-5 border-b border-line">
        <div className="container-site py-12 lg:py-16">
          <Breadcrumb
            ariaLabel={messages.a11y.breadcrumb}
            items={[
              { label: messages.nav.home, href: localePath(lang, "/") },
              { label: messages.nav.contact },
            ]}
          />

          <p className="mt-8 inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-accent uppercase">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-red" />
            {m.eyebrow}
          </p>

          <h1 className="mt-4 max-w-3xl font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-fg sm:text-5xl">
            {m.title}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
            {m.intro}
          </p>
        </div>
      </section>

      <section className="container-site py-16 lg:py-24">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
          {m.channelsTitle}
        </h2>

        {/* มือถือ: เบอร์โทรอยู่ในการ์ดโรงงานเดียวกัน — ไม่ต้องเรียง เบอร์ · เบอร์ · โรงงาน 1 · โรงงาน 2 */}
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {CONTACT_PLANTS.map((plant) => (
            <div key={plant.id} className="border-line-strong bg-surface rounded-2xl border-2 p-5">
              <h3 className="text-xs font-bold tracking-[0.14em] text-fg-muted uppercase">
                {m.addressLabel}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-fg">
                <span className="font-semibold">{m[plant.nameKey]}</span>
                <br />
                {m[plant.addressKey]}
              </p>
              <p className="mt-3 text-sm text-fg">
                <span className="font-semibold">{m.phoneLabel}:</span>{" "}
                <a href={`tel:${plant.phone.tel}`} className="text-link underline-offset-4 hover:underline">
                  {plant.phone.display}
                </a>
              </p>
              {/* มินิแมปแยกต่อโรงงาน — กรอบหนา + หัวแผนที่ระบุเลขโรงงานกันสับสน */}
              <MapEmbed src={plant.mapSrc} title={m[plant.mapTitleKey]} className="mt-4" />
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-line bg-bg-subtle">
        <div className="container-site py-16 lg:py-24">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
            {m.formTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fg-muted">{m.formIntro}</p>

          {/* 
            ฟอร์มจริง (X1.9): ส่งเข้าฐานข้อมูลของบริษัท · ตรวจซ้ำฝั่งเซิร์ฟเวอร์ · มีกับดักบอต
            ช่องกรอกยังเรนเดอร์จากฝั่งเซิร์ฟเวอร์ (SEO/ไม่มี JS ก็เห็นครบ) — ตัวครอบเป็น client
          */}
          <SubmitForm
            formKind="contact"
            lang={lang}
            className="mt-8 max-w-3xl"
            strings={{
              submit: m.submit,
              submitting: m.formSubmitting,
              consent: m.consent,
              sent: m.formSent,
              notificationFailed: m.formNotificationFailed,
              invalid: m.formInvalid,
              rateLimited: m.formRateLimited,
              unavailable: m.formUnavailable,
              consentRequired: m.formConsentRequired,
              fileInvalid: m.formFileError,
            }}
            notice={
              <p className="border-line bg-surface text-fg-muted rounded-2xl border px-4 py-3 text-xs leading-relaxed">{contactNotice}</p>
            }
          >
            <ContactFormFields
              strings={{
                topicLabel: m.topicLabel,
                topicPlaceholder: m.topicPlaceholder,
                topics: m.topics,
                nameLabel: m.nameLabel,
                namePlaceholder: m.namePlaceholder,
                emailLabel: m.emailLabel,
                emailPlaceholder: m.emailPlaceholder,
                phoneLabel: m.phoneFieldLabel,
                phonePlaceholder: m.phonePlaceholder,
                subjectLabel: m.subjectLabel,
                subjectPlaceholder: m.subjectPlaceholder,
                detailsLabel: m.detailsLabel,
                detailsPlaceholder: m.detailsPlaceholder,
                fileLabel: m.fileLabel,
                fileHint: m.fileHint,
                requiredNote: m.requiredNote,
              }}
            />
          </SubmitForm>
        </div>
      </section>

      <section className="container-site py-16 lg:py-24">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
          {m.mapTitle}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fg-muted">{m.mapCaption}</p>

        <figure className="mt-8">
          <Image
            src={MAP_IMAGE.src}
            alt={m.mapAlt}
            width={MAP_IMAGE.width}
            height={MAP_IMAGE.height}
            sizes="(min-width: 1280px) 1200px, 100vw"
            className="h-auto w-full rounded-2xl border border-line bg-surface"
          />
        </figure>
      </section>
    </>
  );
}
