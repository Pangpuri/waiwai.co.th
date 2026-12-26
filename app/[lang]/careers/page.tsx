import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";


import { buildBoard, buildPostingBoard } from "@/features/careers/board";
import { CAREERS_CONTACT } from "@/features/careers/contact";
import { JOBS } from "@/features/careers/jobs";
import { isDatabaseConfigured } from "@/db/pool";
import { jobDepartment, jobTitle } from "@/lib/careers/model";
import { listJobPostings } from "@/lib/careers/repository";
import { loadCareersPageCopy } from "@/lib/careers/page-copy";
import { ApplicationForm } from "@/features/careers/ui/application-form";
import { JobBoard } from "@/features/careers/ui/job-board";
import { CareersPageView } from "@/features/analytics/ui/careers-page-view";
import { Breadcrumb } from "@/features/shell/ui/breadcrumb";
import { buildAlternates, isLocale, localePath } from "@/lib/i18n/config";
import { getMessages, getMessagesFor } from "@/lib/i18n/dictionaries";
import { pageHeaderStyle } from "@/lib/page-copy/model";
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
 * หน้า /careers (ร่วมงานกับไวไว)
 *
 * เว็บเดิมแสดงเป็นตารางทึบ ๆ — หน้านี้เปลี่ยนเป็นการ์ด + กรองตามฝ่าย (ผู้ใช้ขอ 2026-09-25)
 * ข้อมูลจริง 20 ตำแหน่งจาก `Work with Wai Wai.txt` (ดู features/careers/jobs.ts)
 *
 * หน้าทั้งหน้ายัง prerender เป็น static: การกรองทำที่ฝั่ง client ไม่ใช้ searchParams
 */

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/careers">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);

  /* ค่า SEO จากหลังบ้าน (W2) — ไม่ตั้งค่า = ใช้ค่าเดิมจากพจนานุกรมเป๊ะ */
  return withPageSeo(lang, "/careers", {
    title: { absolute: messages.careersPage.meta.title },
    description: messages.careersPage.meta.description,
    alternates: buildAlternates(lang, "/careers"),
    openGraph: {
      title: messages.careersPage.meta.title,
      description: messages.careersPage.meta.description,
    },
  }, () => loadPageSeo("careers"));
}

export default async function CareersPage({ params }: PageProps<"/[lang]/careers">) {
  const { lang } = await params;

  // ภาษาที่ไม่รองรับ → 404 (ไม่ใช่ 500) เหมือนหน้าอื่น
  if (!isLocale(lang)) notFound();
  const messages = await getMessages(lang);

  /*
    ── เนื้อหาของหน้านี้มาจากไหน (รอบที่ 266) ────────────────────────────────────
    หน้า /careers **ไม่มีตัวสร้างหน้า/เทมเพลตบล็อกแล้ว** (มติเจ้าของ: ตัวสร้างเดิมไม่เคยใช้งาน
    และเนื้อหาจริงย้ายไปอยู่ที่ "ประกาศรับสมัครงาน" ในฐานข้อมูล + จอ `/admin/careers` — รอบที่ 265)
    ⇒ หน้านี้เรนเดอร์จากเลย์เอาต์ในโค้ดเสมอ โดยดึง **ตำแหน่งที่เปิดรับจากฐานข้อมูล**
  */

  const m = messages.careersPage;

  /*
    ข้อความท้ายหน้า (รอบ 337) — ผู้ดูแลแก้จาก `/admin/settings`
    เว้นว่าง = ข้อความเดิมจากพจนานุกรม
  */
  const [siteSettings, pageCopy] = await Promise.all([loadSiteSettings(lang), loadCareersPageCopy(lang)]);
  const careersNotice = resolveNotice(siteSettings.notices.careers, lang, m.note);
  const eyebrow = resolveNotice(pageCopy.eyebrow, lang, m.eyebrow);
  const title = resolveNotice(pageCopy.title, lang, m.title);
  const intro = resolveNotice(pageCopy.intro, lang, m.intro);
  const header = pageHeaderStyle(pageCopy.background, pageCopy.textColor, pageCopy.textSize);

  /*
    ── "ตำแหน่งที่เปิดรับ" มาจากไหน (รอบที่ 265 · มติ D26) ──────────────────────────
    1. **ประกาศในฐานข้อมูล** (`job_posting`) = แหล่งความจริงใหม่ — ฝ่ายบุคคลเพิ่ม/แก้/ลบเองได้จาก
       `/admin/careers` (มีทั้งฉบับร่าง/เผยแพร่/ถังขยะ)
    2. **ยังไม่ได้ตั้งฐานข้อมูล** (เดโม/เครื่อง dev ที่ไม่มี `DATABASE_URL`) ⇒ ถอยไปใช้ข้อมูลตั้งต้นในโค้ด
       (`JOBS` + พจนานุกรม) **หน้าตาเหมือนเดิมเป๊ะ** ⇒ หน้าเว็บไม่พังเพราะไม่มีฐานข้อมูล
    ตัวแปลงทั้งสองทางคืนชนิด `Board` เดียวกัน ⇒ หน้าจอ `JobBoard` (client) ใช้ตัวเดิม

    ⚠️ **ตั้งใจให้ต่างกัน** (บทเรียนจากคำถาม "ลบหลายประกาศแล้ว"): ถ้าฐานข้อมูล **พร้อมใช้** แล้ว
       แต่ไม่มีประกาศที่เผยแพร่ ⇒ ต้องแสดง **กระดานว่าง** ตามความจริง (ผู้ดูแลลบเอง = ต้องหายจริง)
       **ห้าม** ถอยไปโชว์รายการตั้งต้นในโค้ด ไม่งั้นประกาศที่ลบไปแล้วจะ "ฟื้น" ขึ้นมาเอง
  */
  const postings = await listJobPostings();
  const databaseReady = isDatabaseConfigured();
  const board = databaseReady ? buildPostingBoard(postings, messages, lang) : buildBoard(messages);

  return (
    <>
      <CareersPageView />
      <section className={header.sectionClass}>
        <div className="container-site py-12 lg:py-16">
          <Breadcrumb
            ariaLabel={messages.a11y.breadcrumb}
            items={[
              { label: messages.nav.home, href: localePath(lang, "/") },
              { label: messages.nav.careers },
            ]}
          />

          <p className={`mt-8 inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase ${header.eyebrowClass}`}>
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${header.dotClass}`} />
            {eyebrow}
          </p>

          <h1 className={`mt-4 max-w-3xl font-display text-4xl leading-[1.12] font-extrabold tracking-tight sm:text-5xl ${header.titleClass}`}>
            {title}
          </h1>

          <p className={`mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${header.introClass}`}>
            {intro}
          </p>

        </div>
      </section>

      <section className="container-site py-16 lg:py-24">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
          {m.boardTitle}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fg-muted">{m.boardIntro}</p>

        <div className="mt-8">
          <JobBoard board={board} />
        </div>
      </section>

      <section id="careers-application" className="border-t border-line bg-bg-subtle">
        <div className="container-site py-16 lg:py-24">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
            {m.applyTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fg-muted">{m.applyIntro}</p>

          {/* ฟอร์มสมัครงานออนไลน์ (X1.9 ส่วนที่ 2): ใบสมัคร + เรซูเม่ เข้าฐานข้อมูลของบริษัทจริง */}
          <h3 className="font-display text-fg mt-10 text-xl font-bold">{m.applyFormTitle}</h3>
          <p className="text-fg-muted mt-2 max-w-2xl text-sm leading-relaxed">{m.applyFormIntro}</p>
          {/* ช่องเลือกตำแหน่งใช้ **ชุดเดียวกับกระดานที่แสดง** ⇒ ลบ/เพิ่มประกาศแล้วเปลี่ยนตาม */}
          <ApplicationForm
            messages={messages}
            lang={lang}
            positions={
              databaseReady
                ? postings.map((posting) => ({
                    id: posting.id,
                    title: jobTitle(posting, lang),
                    department: jobDepartment(posting, lang),
                  }))
                : JOBS.map((job) => ({
                    id: job.id,
                    title: m.jobs[job.id].title,
                    department: m.departments[job.department],
                  }))
            }
          />

          <dl className="mt-8 grid gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <dt className="text-xs font-bold tracking-[0.14em] text-fg-muted uppercase">
                {m.applyEmailLabel}
              </dt>
              <dd className="mt-2">
                <a
                  href={`mailto:${CAREERS_CONTACT.email}`}
                  className="text-base font-semibold text-link underline-offset-4 hover:underline"
                >
                  {CAREERS_CONTACT.email}
                </a>
              </dd>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5">
              <dt className="text-xs font-bold tracking-[0.14em] text-fg-muted uppercase">
                {m.applyPhoneLabel}
              </dt>
              <dd className="mt-2 text-base font-semibold text-fg">
                <a href={`tel:${CAREERS_CONTACT.phone.tel}`} className="text-link hover:underline">
                  {CAREERS_CONTACT.phone.display}
                </a>{" "}
                {m.applyExtLabel} {CAREERS_CONTACT.phone.ext}
                <span className="mx-2 text-fg-muted">·</span>
                <span className="text-xs font-semibold text-fg-muted">{m.applyMobileLabel}</span>{" "}
                <a href={`tel:${CAREERS_CONTACT.mobile.tel}`} className="text-link hover:underline">
                  {CAREERS_CONTACT.mobile.display}
                </a>
              </dd>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5">
              <dt className="text-xs font-bold tracking-[0.14em] text-fg-muted uppercase">
                {m.applyAddressLabel}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-fg">
                {m.companyName}
                <br />
                {m.address}
              </dd>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5">
              <dt className="text-xs font-bold tracking-[0.14em] text-fg-muted uppercase">
                {m.applyContactLabel}
              </dt>
              <dd className="mt-2 text-base font-semibold text-fg">{m.contactPerson}</dd>
            </div>
          </dl>

          <Link
            href={localePath(lang, "/about")}
            className="mt-8 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-line-strong"
          >
            {m.aboutLink}
            <span aria-hidden="true" className="text-accent">
              →
            </span>
          </Link>

          <p className="mt-8 max-w-3xl rounded-2xl border border-line bg-surface px-5 py-4 text-xs leading-relaxed text-fg-muted">
            {careersNotice}
          </p>
        </div>
      </section>
    </>
  );
}
