import { notFound } from "next/navigation";

import { BlockDocumentView } from "@/features/blocks/block-renderer";
import { BreadcrumbBar } from "@/features/shell/ui/breadcrumb";
import { loadBlockMediaSizes } from "@/lib/blocks/media-size-server";
import { loadNewsShowcaseData } from "@/lib/blocks/news-showcase-data";
import { loadLiveBlockDocument } from "@/lib/blocks/page-loader";
import { loadProductShowcaseData } from "@/lib/blocks/product-showcase-data";
import { loadRecipeShowcaseData } from "@/lib/blocks/recipe-showcase-data";
import { firstBlockSurfaceClass } from "@/lib/blocks/style";
import { buildBlockTemplate } from "@/lib/blocks/templates";
import { localePath, type Locale } from "@/lib/i18n/config";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import type { FooterPageId } from "@/lib/pages/footer-pages";

/**
 * ตัวเรนเดอร์กลางของหน้า "ส่วนท้ายเว็บ" (รอบ 428) — รางวัล · FAQ · ประชาสัมพันธ์
 *
 * - มีฉบับเผยแพร่ (`page_document` + `is_live`) ⇒ ใช้เอกสารจากฐานข้อมูล
 * - ยังไม่มี ⇒ ใช้เทมเพลตตั้งต้นในโค้ด (หน้าเว็บดูดีได้ทันที / ยังไม่มี DB ก็ไม่พัง)
 * - โหลดข้อมูลบล็อกไดนามิก (ข่าว/สินค้า/เมนู) ให้ครบเหมือนหน้าพรีวิว
 * - แถบ breadcrumb ใช้พื้นเดียวกับบล็อกแรก (theme-aware)
 */
export async function FooterBlockPage({
  pageId,
  lang,
  breadcrumbItems,
}: {
  readonly pageId: FooterPageId;
  readonly lang: Locale;
  /** รายการ breadcrumb ต่อจาก "หน้าแรก" (รายการสุดท้าย = หน้าปัจจุบัน) */
  readonly breadcrumbItems: readonly { readonly label: string; readonly href?: string }[];
}) {
  const messages = await getMessagesFor(lang);
  const liveDocument = await loadLiveBlockDocument(pageId);
  const document = liveDocument ?? buildBlockTemplate(pageId);
  if (document === null) notFound();

  const [mediaSizes, productData, recipeData, newsData] = await Promise.all([
    loadBlockMediaSizes(document),
    loadProductShowcaseData(document),
    loadRecipeShowcaseData(document),
    loadNewsShowcaseData(document),
  ]);

  return (
    <>
      <BreadcrumbBar
        ariaLabel={messages.a11y.breadcrumb}
        items={[
          { label: messages.nav.home, href: localePath(lang, "/") },
          ...breadcrumbItems,
        ]}
        surfaceClassName={firstBlockSurfaceClass(document.blocks)}
      />
      <BlockDocumentView
        heading={messages.footerPages[pageId].meta.title}
        document={document}
        language={lang}
        mediaSizes={mediaSizes}
        productData={productData}
        recipeData={recipeData}
        newsData={newsData}
      />
    </>
  );
}
