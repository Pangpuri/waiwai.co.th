import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BlockDocumentView } from "@/features/blocks/block-renderer";
import { loadBlockMediaSizes } from "@/lib/blocks/media-size-server";
import { loadLiveBlockDocument } from "@/lib/blocks/page-loader";

import { CATALOG_ITEMS } from "@/features/products/catalog";
import { ProductCategoryCard } from "@/features/products/ui/category-card";
import { Breadcrumb } from "@/features/shell/ui/breadcrumb";
import { buildAlternates, isLocale, localePath } from "@/lib/i18n/config";
import { getMessages, getMessagesFor } from "@/lib/i18n/dictionaries";
import { pageHeaderStyle } from "@/lib/page-copy/model";
import { loadPageSeo } from "@/lib/pages/repository";
import { mergeSiteCategories, siteCategoryName } from "@/lib/products/categories";
import { loadProductsPageCopy } from "@/lib/products/page-copy";
import { listProductCategoryCards } from "@/lib/products/repository";
import { withPageSeo } from "@/lib/seo/page-seo";
import { resolveNotice } from "@/lib/site-settings/model";

/*
  ต่ออายุเพจนี้เองทุก 5 นาที (ตาข่ายกันลืม) — กดเผยแพร่จากหลังบ้านจะสั่งให้สร้างใหม่ทันที (X1.7)
  ⚠️ ต้องเป็น **ค่าคงที่ literal** เท่านั้น · Next อ่านค่านี้จากซอร์สตอน build
     (ถ้าเขียน = PAGE_REVALIDATE_SECONDS จะพังด้วย "Invalid segment configuration export detected")
     เทสต์ scripts/test-isr.ts บังคับให้ค่านี้ตรงกับ PAGE_REVALIDATE_SECONDS ใน lib/cache/window.ts
*/
export const revalidate = 300;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/products">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);

  /* ค่า SEO จากหลังบ้าน (W2) — ไม่ตั้งค่า = ใช้ค่าเดิมจากพจนานุกรมเป๊ะ */
  return withPageSeo(lang, "/products", {
    // ชื่อหน้ามีคำว่า "ผลิตภัณฑ์" อยู่แล้ว จึงใช้ absolute ไม่ให้ต่อท้ายด้วยชื่อเว็บซ้ำ
    title: { absolute: messages.productsPage.meta.title },
    description: messages.productsPage.meta.description,
    alternates: buildAlternates(lang, "/products"),
    openGraph: {
      title: messages.productsPage.meta.title,
      description: messages.productsPage.meta.description,
    },
  }, () => loadPageSeo("products"));
}

export default async function ProductsPage({ params }: PageProps<"/[lang]/products">) {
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
  const liveDocument = await loadLiveBlockDocument("products");
  if (liveDocument !== null) {
    return (
      <BlockDocumentView
        document={liveDocument}
        language={lang}
        mediaSizes={await loadBlockMediaSizes(liveDocument)}
      />
    );
  }

  const m = messages.productsPage;
  /* ข้อความหัวหน้าแก้ได้จาก /admin/product-categories (รอบ 342) — ว่าง = ค่าเดิมจากพจนานุกรม */
  const pageCopy = await loadProductsPageCopy(lang);
  const eyebrow = resolveNotice(pageCopy.eyebrow, lang, m.eyebrow);
  const title = resolveNotice(pageCopy.title, lang, m.title);
  const intro = resolveNotice(pageCopy.intro, lang, m.intro);
  const header = pageHeaderStyle(pageCopy.background, pageCopy.textColor, pageCopy.textSize);

  /*
    ── หมวดที่แสดงบนหน้านี้มาจากไหน (รอบที่ 264 · มติ D25) ──────────────────────────
    **หมวดในโค้ด 6 ใบ + หมวดที่สร้างใหม่จากหลังบ้าน + ลำดับที่ผู้ดูแลจัด** (ซ่อนไว้ = ไม่แสดง)
    ค่าจากฐานข้อมูลทับค่าในโค้ด (ชื่อ/คำอธิบาย/ภาพ/โลโก้) — ไม่มี DB ⇒ หน้าตาเหมือนเดิมเป๊ะ
  */
  const categoryCards = await listProductCategoryCards();
  const builtInCategories = CATALOG_ITEMS.map((item) => ({
    slug: item.slug,
    name: m.items[item.id].name,
    imageAlt: m.items[item.id].imageAlt,
    imageSrc: item.image.src,
    imageWidth: item.image.width,
    imageHeight: item.image.height,
  }));
  const categories = mergeSiteCategories(builtInCategories, categoryCards, lang);

  return (
    <>
      <section className={header.sectionClass}>
        <div className="container-site py-12 lg:py-16">
          <Breadcrumb
            ariaLabel={messages.a11y.breadcrumb}
            items={[
              { label: messages.nav.home, href: localePath(lang, "/") },
              { label: messages.nav.products },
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

          {/* ข้อความบอกสถานะ "ตัวอย่างรออนุมัติ" — ใช้คอมโพเนนต์กลางให้เหมือนหน้า recipes/news */}
        </div>
      </section>

      <section className="container-site py-16 lg:py-24">
        {/* `category-card-grid` = คลาสเดียวกับพรีวิวหลังบ้านใช้บังคับ 1 คอลัมน์ (ดู app/globals.css) */}
        <ul className="category-card-grid grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category, index) => (
            <li key={category.slug}>
              <ProductCategoryCard
                eager={index === 0}
                name={siteCategoryName(category, lang)}
                imageSrc={category.logoSrc}
                imageWidth={category.logoWidth}
                imageHeight={category.logoHeight}
                imageAlt={category.imageAlt}
                href={localePath(lang, `/products/${category.slug}`)}
              />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
