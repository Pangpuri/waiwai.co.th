import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlockDocumentView } from "@/features/blocks/block-renderer";
import { loadBlockMediaSizes } from "@/lib/blocks/media-size-server";
import { loadLiveBlockDocument } from "@/lib/blocks/page-loader";
import { firstBlockSurfaceClass } from "@/lib/blocks/style";

import { buildCertificationCards } from "@/features/about/certifications";
import { CertificationGallery } from "@/features/about/ui/certification-gallery";
import { Breadcrumb, BreadcrumbBar } from "@/features/shell/ui/breadcrumb";
import { buildAlternates, isLocale, localePath } from "@/lib/i18n/config";
import { getMessages, getMessagesFor } from "@/lib/i18n/dictionaries";
import { loadPageSeo } from "@/lib/pages/repository";
import { withPageSeo } from "@/lib/seo/page-seo";

/*
  ต่ออายุเพจนี้เองทุก 5 นาที (ตาข่ายกันลืม) — กดเผยแพร่จากหลังบ้านจะสั่งให้สร้างใหม่ทันที (X1.7)
  ⚠️ ต้องเป็น **ค่าคงที่ literal** เท่านั้น · Next อ่านค่านี้จากซอร์สตอน build
     (ถ้าเขียน = PAGE_REVALIDATE_SECONDS จะพังด้วย "Invalid segment configuration export detected")
     เทสต์ scripts/test-isr.ts บังคับให้ค่านี้ตรงกับ PAGE_REVALIDATE_SECONDS ใน lib/cache/window.ts
*/
export const revalidate = 300;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/about/certifications">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);

  /* ค่า SEO จากหลังบ้าน (W2) — ไม่ตั้งค่า = ใช้ค่าเดิมจากพจนานุกรมเป๊ะ */
  return withPageSeo(lang, "/about/certifications", {
    // ชื่อหน้ามีคำว่า "ใบรับรองมาตรฐาน" อยู่แล้ว จึงใช้ absolute ไม่ให้ต่อท้ายด้วยชื่อเว็บซ้ำ
    title: { absolute: messages.about.certifications.meta.title },
    description: messages.about.certifications.meta.description,
    alternates: buildAlternates(lang, "/about/certifications"),
    openGraph: {
      title: messages.about.certifications.meta.title,
      description: messages.about.certifications.meta.description,
    },
  }, () => loadPageSeo("certifications"));
}

export default async function CertificationsPage({
  params,
}: PageProps<"/[lang]/about/certifications">) {
  const { lang } = await params;

  // ภาษาที่ไม่รองรับ → 404 (ไม่ใช่ 500) เหมือนหน้าอื่น
  if (!isLocale(lang)) notFound();
  const messages = await getMessages(lang);

  /*
    ── เนื้อหาของหน้านี้มาจากไหน (S2 · รอบที่ 83) ────────────────────────────────
    1. ถ้าหลังบ้าน **กดเผยแพร่ (มติ 2026-10-09: หน้าแรกขึ้นเว็บทันที · หน้าอื่นยังไม่ขึ้นเว็บ)** ⇒ เรนเดอร์เอกสารบล็อกที่เผยแพร่
       (ตัวเรนเดอร์เดียวกับพรีวิว ⇒ "สิ่งที่เห็นตอนแก้ = สิ่งที่ขึ้นเว็บ" 1:1)
    2. ถ้าไม่ ⇒ ใช้เลย์เอาต์ที่ออกแบบไว้ด้านล่างเหมือนเดิม **ไม่มีการเปลี่ยนแปลงโดยไม่ตั้งใจ**
    หน้าเว็บยังเปิดได้เสมอ แม้ไม่มีฐานข้อมูล (เดโม) หรือฐานข้อมูลล่ม — ตัวโหลดคืน null ให้เอง
    ⚠️ เทมเพลตยังไม่ครอบคลุมทุกส่วน (ดู `blockCoverageGaps`) — หลังบ้านจะเตือนก่อนเปิดสวิตช์
  */
  const liveDocument = await loadLiveBlockDocument("certifications");
  if (liveDocument !== null) {
    /* ⚠️ ต้องส่ง `heading` ⇒ ตัวเรนเดอร์ใส่ `<h1 class="sr-only">` ให้ (a11y · มติเจ้าของ 2026-10-10:
       หน้าเหลือแต่ภาพ ไม่มีหัวข้อบนจอ ⇒ h1 สำหรับโปรแกรมอ่านหน้าจอยังต้องมี — บทเรียนรอบ 258/259) */
    return (
      <>
        <BreadcrumbBar
          ariaLabel={messages.a11y.breadcrumb}
          items={[
            { label: messages.nav.home, href: localePath(lang, "/") },
            { label: messages.nav.about, href: localePath(lang, "/about") },
            { label: messages.about.certifications.breadcrumb },
          ]}
          /* พื้นแถบ breadcrumb = พื้นของบล็อกแรกที่อยู่ติดลงไป (รอบ 413) */
          surfaceClassName={firstBlockSurfaceClass(liveDocument.blocks)}
        />
        <BlockDocumentView
          document={liveDocument}
          language={lang}
          heading={messages.about.certifications.meta.title}
          mediaSizes={await loadBlockMediaSizes(liveDocument)}
        />
      </>
    );
  }

  const m = messages.about.certifications;
  const cards = buildCertificationCards(messages, lang);

  return (
    <>
      <section className="site-theme-palette-5 border-b border-line">
        <div className="container-site py-12 lg:py-16">
          <Breadcrumb
            ariaLabel={messages.a11y.breadcrumb}
            items={[
              { label: messages.nav.home, href: localePath(lang, "/") },
              { label: messages.nav.about, href: localePath(lang, "/about") },
              { label: m.breadcrumb },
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
        <CertificationGallery
          cards={cards}
          labels={{
            open: m.openLabel,
            close: m.closeLabel,
            dialog: m.dialogLabel,
            issuer: m.labels.issuer,
            certificateNo: m.labels.certificateNo,
            site: m.labels.site,
            validPeriod: m.labels.validPeriod,
          }}
        />

        <p className="mt-10 max-w-3xl rounded-2xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-fg-muted">
          {m.note}
        </p>
      </section>
    </>
  );
}
