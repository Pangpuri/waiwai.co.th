import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { NewsBody } from "@/features/news/ui/news-body";
import { Breadcrumb } from "@/features/shell/ui/breadcrumb";
import { JsonLd } from "@/features/shell/ui/json-ld";
import { BRAND_LOGO } from "@/lib/brand/assets";
import { buildAlternates, isLocale, localePath, type Locale } from "@/lib/i18n/config";
import { getMessages, getMessagesFor } from "@/lib/i18n/dictionaries";
import { loadMediaSizes } from "@/lib/media/repository";
import { newsBodyImageIds } from "@/lib/news/body";
import { fillTemplate } from "@/lib/i18n/template";
import { formatNewsDate, formatViewCount, legacyNewsSourceIdOf, newsPathOfSourceId } from "@/lib/news/model";
import { listNewsSourceIds, loadNewsBySourceId, type NewsRecord } from "@/lib/news/repository";
import { metaDescriptionOf } from "@/lib/seo/meta-description";
import { withPageSeo } from "@/lib/seo/page-seo";

export const revalidate = 300;

/**
 * prerender ทุกข่าวที่มีในฐานข้อมูลตอน build (ให้เป็น ● static + ISR เหมือนหน้าอื่น)
 *
 * ⚠️ `dynamicParams` ปล่อยเป็นค่าเริ่มต้น (true) **โดยเจตนา**
 * - ข่าวใหม่ที่นำเข้าทีหลังยังเปิดได้ทันที (เรนเดอร์ครั้งแรกแล้ว cache 300 วิ) โดยไม่ต้อง build ใหม่
 * - เครื่องที่ไม่มี DB ตอน build (เช่น CI งานแรก) จะได้รายการว่าง ⇒ ยังเปิดได้ตามปกติ (ไม่ 404)
 */
export async function generateStaticParams() {
  const sourceIds = await listNewsSourceIds();
  return sourceIds.map((id) => ({ id }));
}

/**
 * หน้ารายละเอียดข่าว `/news/<source_id>` (หน้า /news · รอบที่ 105)
 *
 * มติเจ้าของ 2026-10-05: ทำ **หน้ารายละเอียดต่อข่าว** (ไม่ใช้โมดัล) เพราะ
 * - มี URL ของตัวเอง (แชร์/บุ๊กมาร์กได้) และขึ้นต้นด้วย id เดียวกับเว็บเดิม (`/th/news/<id>-<slug>`) ⇒ ทำ 301 ตรงรุ่นได้ในอนาคต
 * - ไม่ต้องเพิ่ม JS — เนื้อหาเป็น Server Component ล้วน (รูป lazy ตามค่าเริ่มต้น)
 *
 * ⚠️ ยัง `noindex` (ทั้งส่วนข่าวยังเป็น "หน้าตัวอย่างรออนุมัติ") — ต้องมีมติเจ้าของก่อนเปิด index
 * ⚠️ `params.id` เป็น **source_id ตัวเลข** (ไม่ใช้ slug ไทยของเว็บเดิม: มีอักขระ `!"` และเครื่องหมายคำพูดปนมาด้วย)
 */

function titleOf(record: NewsRecord, language: Locale): string {
  const english = record.titleEn.trim();
  return language === "en" && english !== "" ? english : record.titleTh;
}

function excerptOf(record: NewsRecord, language: Locale): string {
  const english = record.excerptEn.trim();
  if (language === "en" && english !== "") return english;
  return record.excerptTh.trim();
}

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/news/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!isLocale(lang)) return {};

  const record = await loadNewsBySourceId(id);
  if (record === null) return {};

  const messages = await getMessagesFor(lang);
  const title = titleOf(record, lang);
  /* excerpt ข่าวมักยาวเกิน 160 → ตัดให้อยู่ในช่วงที่ Bing/Google แนะนำ */
  const description = metaDescriptionOf(excerptOf(record, lang));

  /*
    รอบที่ 338: ข่าวแต่ละชิ้นมี SEO override ของตัวเองในตาราง `news`
    (หัวข้อ/คำอธิบาย/รูปแชร์/noindex) · เว้นว่าง = ค่าเดิมจากข้อมูลข่าว + พจนานุกรมเป๊ะ
  */
  return withPageSeo(
    lang,
    newsPathOfSourceId(record.sourceId),
    {
      title: { absolute: `${title} — ${messages.newsPage.title}` },
      description: description === "" ? messages.newsPage.meta.description : description,
      alternates: buildAlternates(lang, newsPathOfSourceId(record.sourceId)),
      /* รอบที่ 173 (มติเจ้าของ): เปิด index — ข่าวมีเนื้อหาจริง · หลังบ้านสั่ง noindex กลับได้ผ่าน withPageSeo */
      openGraph: {
        title,
        description: description === "" ? messages.newsPage.meta.description : description,
        images: record.coverPath === null ? undefined : [{ url: record.coverPath, alt: title }],
      },
    },
    async () => record.seo,
  );
}

export default async function NewsDetailPage({ params }: PageProps<"/[lang]/news/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();

  const record = await loadNewsBySourceId(id);
  if (record === null) {
    /* URL ข่าวเว็บเดิม `/news/<source_id>-<slug>` → 308 ไปพาธใหม่ `/news/<source_id>` */
    const legacySourceId = legacyNewsSourceIdOf(id);
    if (legacySourceId !== null) {
      const legacy = await loadNewsBySourceId(legacySourceId);
      if (legacy !== null) permanentRedirect(localePath(lang, newsPathOfSourceId(legacy.sourceId)));
    }
    notFound();
  }

  const messages = await getMessages(lang);
  const m = messages.newsPage;
  const title = titleOf(record, lang);
  const date = formatNewsDate(record.publishedLocal, lang, true);
  const viewLabel = fillTemplate(m.dbViewCount, { count: formatViewCount(record.viewCount, lang) });
  const sizes = await loadMediaSizes(newsBodyImageIds(record.body));
  const articlePath = localePath(lang, newsPathOfSourceId(record.sourceId));
  const articleImagePath = record.seo.ogImagePath.trim() !== "" ? record.seo.ogImagePath : record.coverPath;

  return (
    <>
      <JsonLd
        kind="newsArticle"
        article={{
          headline: title,
          description: excerptOf(record, lang),
          path: articlePath,
          imagePath: articleImagePath,
          publishedLocal: record.publishedLocal,
          language: lang,
          publisherName: messages.meta.siteName,
          publisherLogoPath: BRAND_LOGO.path,
        }}
      />
      <section className="site-theme-palette-5 border-b border-line">
        <div className="container-site py-10 lg:py-14">
          <Breadcrumb
            ariaLabel={messages.a11y.breadcrumb}
            items={[
              { label: messages.nav.home, href: localePath(lang, "/") },
              { label: messages.nav.news, href: localePath(lang, "/news") },
              { label: title },
            ]}
          />

          <h1 className="mt-8 max-w-4xl font-display text-3xl leading-[1.15] font-extrabold tracking-tight text-fg sm:text-4xl">
            {title}
          </h1>

          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-fg-muted">
            {date === "" ? null : <span>{`${m.dbPublished} ${date}`}</span>}
            <span>{viewLabel}</span>
          </p>
        </div>
      </section>

      <article className="container-site py-10 lg:py-14">
        {/*
          ไม่เรนเดอร์ภาพปกซ้ำในเนื้อข่าว (รอบ 364 · คำสั่งเจ้าของ 2026-11-21)
          - ภาพปกที่นำเข้ามาเป็นรุ่นย่อ 400×300 สำหรับการ์ดในหน้ารายการ
          - ภาพในเนื้อข่าวเป็นรุ่น 1024×768 (หรือ fallback) และมักเป็นภาพเดียวกัน
            ⇒ เอามาแสดงในบทความอีกครั้งจะได้ภาพซ้ำที่ความละเอียดต่ำและเบลอ
          - ภาพปกยังใช้ต่อใน metadata (Open Graph) โดยไม่แสดงบนหน้า
        */}
        <div className="mx-auto max-w-3xl">
          <NewsBody blocks={record.body} sizes={sizes} />
        </div>

        <p className="mx-auto mt-12 max-w-3xl border-t border-line pt-6">
          <Link href={localePath(lang, "/news")} className="text-sm font-bold text-accent hover:underline">
            {m.dbBackToNews}
          </Link>
        </p>

        {/* ตัวนับวิว: <img> 1×1 ที่ขอทุกครั้งที่เปิดหน้า แม้ HTML จะมาจาก cache (ไม่เพิ่ม JS) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={localePath(lang, `/news/${record.sourceId}/view`)}
          alt=""
          width={1}
          height={1}
          className="sr-only"
          loading="eager"
        />
      </article>
    </>
  );
}
