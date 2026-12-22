import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FooterBlockPage } from "@/features/footer-pages/ui/footer-block-page";
import { buildAlternates, isLocale } from "@/lib/i18n/config";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { loadPageSeo } from "@/lib/pages/repository";
import { metaDescriptionOf } from "@/lib/seo/meta-description";
import { withPageSeo } from "@/lib/seo/page-seo";

/* ต่ออายุเพจนี้เองทุก 5 นาที — ค่า literal ตามกติกา Next/ISR ของโปรเจกต์ */
export const revalidate = 300;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/faq">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);
  const meta = messages.footerPages.faq.meta;
  const description = metaDescriptionOf(meta.description);

  return withPageSeo(
    lang,
    "/faq",
    {
      title: { absolute: meta.title },
      description,
      alternates: buildAlternates(lang, "/faq"),
      openGraph: { title: meta.title, description },
    },
    () => loadPageSeo("faq"),
  );
}

export default async function FaqPage({ params }: PageProps<"/[lang]/faq">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  const messages = await getMessagesFor(lang);
  return (
    <FooterBlockPage
      pageId="faq"
      lang={lang}
      breadcrumbItems={[{ label: messages.footerPages.faq.breadcrumb }]}
    />
  );
}
