import Link from "next/link";

import { localePath, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/th";
import { SITE } from "@/lib/site";

import type { FooterConfig } from "@/lib/chrome/footer";
import { compactFooterLinks, resolveFooterView } from "@/lib/chrome/footer-view";
import type { SiteThemeId } from "@/lib/chrome/theme";

import { buildFooterColumns } from "../nav";
import { BackToTop } from "./back-to-top";
import { BrandMark } from "./brand-mark";
import { LangSwitch } from "./lang-switch";
import { NavIcon } from "./nav-icon";
import { SectionCurve } from "./section-curve";

type SiteFooterProps = {
  readonly locale: Locale;
  readonly messages: Messages;
  /** ค่าตั้งท้ายเว็บจากหลังบ้าน (W3) — `null` = ใช้ของเดิมในโค้ดเป๊ะ ๆ */
  readonly footer?: FooterConfig | null;
  readonly siteTheme?: SiteThemeId;
  /**
   * true = นี่คือท้ายเว็บของ layout หลัก (ติดธง `data-layout-footer`)
   * ใช้ให้พรีวิวซ่อนท้ายเว็บนี้ได้ โดยไม่โดน "ท้ายเว็บสด" ที่พรีวิวเรนเดอร์เอง (บทเรียนเดียวกับหัวเว็บ)
   */
  readonly layoutFooter?: boolean;
};

export function SiteFooter({
  locale,
  messages,
  footer = null,
  siteTheme = "brand",
  layoutFooter = false,
}: SiteFooterProps) {
  const columns = buildFooterColumns(locale);
  const { contact: siteContact, social } = SITE;
  const year = new Date().getFullYear();

  const view = resolveFooterView(footer, locale, messages, {
    columns: columns.map((column) => ({
      id: column.id,
      title: messages.footer[column.titleKey],
      links: column.links.map((link) => ({ id: `${column.id}-${link.labelKey}`, label: messages.footer.links[link.labelKey], href: link.href })),
    })),
    socials: social.map((item) => ({ id: item.id, label: item.label, href: item.href })),
    contact: {
      address: locale === "en" && siteContact.addressEn.trim() !== "" ? siteContact.addressEn : siteContact.address,
      phone: siteContact.phone,
      email: siteContact.email,
    },
  }, siteTheme);

  const contact = view.contact;
  /* มือถือ: รวบเมนูเป็นลิงก์ลัดแถวเดียว (ตัดลิงก์ซ้ำกับหัวเว็บ/แถวลิขสิทธิ์) — จอใหญ่ยังใช้ 3 คอลัมน์เดิม */
  const quickLinks = compactFooterLinks(view);

  /*
   * พื้นแดง/พื้นดำ (onDark) — รอบที่ 313 (เคสจริงเจ้าของ: "ตัวอักษรจม")
   * ข้อความในท้ายเว็บเคยระบุสีเอง (`text-fg` / `text-fg-muted` / `border-line` = โทนสว่าง)
   * ⇒ บนพื้นแดงจึงเป็นตัวอักษรดำบนแดง (3.75:1 ไม่ผ่าน AA) · โหมดนี้สลับเป็น on-brand ทั้งชุด
   */
  const onDark = view.onDark;
  const customTextColor = view.textColorClass !== "theme-text-auto";
  const textStrong = customTextColor ? "text-fg" : onDark ? "text-on-brand" : "text-fg";
  const textSoft = customTextColor ? "text-fg-muted" : onDark ? "text-on-brand/85" : "text-fg-muted";
  const hoverStrong = customTextColor ? "hover:text-fg" : onDark ? "hover:text-on-brand" : "hover:text-accent";
  const divider = onDark ? "border-t border-on-brand/25" : "border-t border-line";

  return (
    <footer
      className={`${view.footerClass} ${view.textColorClass} ${view.textSizeClass}`}
      data-site-footer=""
      data-layout-footer={layoutFooter ? "" : undefined}
    >
      {/* ขอบบนโค้งนุ่มแทนเส้นตรง — เนินของแถบนี้ต้องเป็นสีเดียวกับพื้น footer ที่เลือก */}
      <SectionCurve tone={view.curveTone} edge="top" />

      <div className="container-site grid gap-8 py-10 sm:gap-10 sm:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)] lg:gap-16">
        <div>
          {view.logo === null ? (
            <BrandMark locale={locale} label={messages.meta.siteName} logoHeightClass={view.logoHeightClass} />
          ) : (
            <Link href={localePath(locale, "/")} className="inline-flex items-center">
              {/* โลโก้ท้ายเว็บที่อัปโหลดจากหลังบ้าน */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={view.logo.path}
                alt={locale === "th" ? view.logo.altTh : view.logo.altEn.trim() === "" ? view.logo.altTh : view.logo.altEn}
                data-site-logo=""
                /*
                  LCP (รอบ 411): โลโก้ท้ายเว็บอยู่ใต้จอแรกและไฟล์ต้นฉบับ 68KB
                  ⇒ lazy ไม่ให้ถูกโหลด/แย่ง bandwidth กับภาพ LCP ตอนเปิดหน้า
                */
                loading="lazy"
                decoding="async"
                /* กันล้นมือถือ: โลโก้ท้ายเว็บอยู่แถวของตัวเอง แต่ยังกันไฟล์ที่กว้างผิดปกติ (46% ของจอ) */
                className={`${view.logoHeightClass} w-auto max-w-[46vw] object-contain object-left`}
              />
            </Link>
          )}
          <p className={`mt-4 line-clamp-2 max-w-sm text-sm leading-relaxed sm:mt-5 sm:line-clamp-none ${textSoft}`}>
            {view.about}
          </p>

          {/* แสดงเฉพาะช่องที่มีข้อมูลจริง — ไม่ใส่ข้อมูลติดต่อสมมติ */}
          {contact.address || contact.phone || contact.email ? (
            <dl className={`mt-4 space-y-1.5 text-sm sm:mt-6 sm:space-y-2 ${textSoft}`}>
              {contact.address ? (
                <div>
                  <dt className={`font-semibold ${textStrong}`}>{view.labels.address}</dt>
                  <dd className="mt-0.5 whitespace-pre-line">{contact.address}</dd>
                </div>
              ) : null}
              {contact.phone ? (
                <div>
                  <dt className={`font-semibold ${textStrong}`}>{view.labels.phone}</dt>
                  <dd className="mt-0.5">{contact.phone}</dd>
                </div>
              ) : null}
              {contact.email ? (
                <div>
                  <dt className={`font-semibold ${textStrong}`}>{view.labels.email}</dt>
                  <dd className="mt-0.5">
                    <a
                      className={`${customTextColor ? "text-fg" : onDark ? "text-on-brand" : "text-link"} underline underline-offset-4`}
                      href={`mailto:${contact.email}`}
                    >
                      {contact.email}
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>

        {quickLinks.length === 0 ? null : (
          <div className="sm:hidden" data-footer-quick-links="">
            <nav aria-label={messages.a11y.footerNavigation}>
              <ul className="flex flex-wrap gap-x-4 gap-y-2">
                {quickLinks.map((link) => (
                  <li key={`${link.href}-${link.id}`}>
                    <Link href={link.href} className={`text-sm ${textSoft} transition-colors ${hoverStrong}`}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        )}

        <div className="hidden sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8">
          {view.groups.map((column) => (
            <nav key={column.id} aria-label={column.title}>
              <h2 className={`font-display text-sm font-bold tracking-wide ${textStrong}`}>
                {column.title}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={`${column.id}-${link.id}`}>
                    <Link
                      href={link.href}
                      className={
                        link.icon === "none"
                          ? `text-sm ${textSoft} transition-colors ${hoverStrong}`
                          : `inline-flex items-center gap-1.5 text-sm ${textSoft} transition-colors ${hoverStrong}`
                      }
                    >
                      {link.icon === "none" ? null : <NavIcon name={link.icon} />}
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      {view.socials.length > 0 ? (
        <div className={`container-site ${divider} py-5 sm:py-6`}>
          <h2 className={`font-display text-sm font-bold ${textStrong}`}>{view.labels.follow}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {view.socials.map((item) => (
              <li key={item.id}>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={
                    customTextColor
                      ? "rounded-full border border-line-strong px-4 py-1.5 text-sm font-medium text-fg transition-colors hover:bg-surface"
                      : onDark
                      ? "rounded-full border border-on-brand/50 px-4 py-1.5 text-sm font-medium text-on-brand transition-colors hover:bg-on-brand/10"
                      : "rounded-full border border-line-strong px-4 py-1.5 text-sm font-medium text-fg transition-colors hover:bg-surface"
                  }
                >
                  {item.icon === "none" ? null : (
                    <span className="inline-flex items-center gap-1.5">
                      <NavIcon name={item.icon} />
                      {item.label}
                    </span>
                  )}
                  {item.icon === "none" ? item.label : null}
                  <span className="sr-only"> {view.labels.newWindow}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={divider}>
        <div className="container-site flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-6">
          <p className={`text-xs ${textSoft}`}>
            © {year} {messages.meta.siteName}. {view.rights}
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href={view.privacyHref}
              className={`text-xs ${textSoft} transition-colors ${hoverStrong}`}
            >
              {view.labels.privacy}
            </Link>
            <Link
              href={view.cookiesHref}
              className={`text-xs ${textSoft} transition-colors ${hoverStrong}`}
            >
              {view.labels.cookies}
            </Link>
            <LangSwitch current={locale} variant="footer" onDark={onDark} />
          </div>
        </div>
      </div>

      <BackToTop label={messages.actions.backToTop} />
    </footer>
  );
}
