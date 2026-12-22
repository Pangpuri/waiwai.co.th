import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FooterBlockPage } from "@/features/footer-pages/ui/footer-block-page";
import { buildAlternates, isLocale, localePath } from "@/lib/i18n/config";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { loadPageSeo } from "@/lib/pages/repository";
import { metaDescriptionOf } from "@/lib/seo/meta-description";
import { withPageSeo } from "@/lib/seo/page-seo";

/* ต่ออายุเพจนี้เองทุก 5 นาที — ค่า literal ตามกติกา Next/ISR ของโปรเจกต์ */
export const revalidate = 300;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/about/awards">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};

  const messages = await getMessagesFor(lang);
  const meta = messages.footerPages.awards.meta;
  const description = metaDescriptionOf(meta.description);

  return withPageSeo(
    lang,
    "/about/awards",
    {
      title: { absolute: meta.title },
      description,
      alternates: buildAlternates(lang, "/about/awards"),
      openGraph: { title: meta.title, description },
    },
    () => loadPageSeo("awards"),
  );
}

export default async function AwardsPage({ params }: PageProps<"/[lang]/about/awards">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  const messages = await getMessagesFor(lang);
  return (
    <FooterBlockPage
      pageId="awards"
      lang={lang}
      breadcrumbItems={[
        { label: messages.nav.about, href: localePath(lang, "/about") },
        { label: messages.footerPages.awards.breadcrumb },
      ]}
    />
  );
}
