import Link from "next/link";

import { heroTextsDefaults, type HeroTexts } from "@/lib/content/home-hero";
import { SectionCurve, type SectionCurveTone } from "@/features/shell/ui/section-curve";
import { localePath, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/th";

import { heroCardDefaults, heroCardHrefFor, type HeroCardContent } from "@/lib/content/home-card";
import { DEFAULT_HERO_SETTING, type HeroSetting } from "@/lib/hero/model";
import { heroSlidesForLocale, type HeroSlideView } from "../slides";
import { HeroCard } from "./hero-card";
import { HeroSlider } from "./hero-slider";

type HeroProps = {
  readonly locale: Locale;
  readonly messages: Messages;
  /**
   * สไลด์จากหลังบ้าน (โมดูล "สไลด์ & แคมเปญ") — **ว่าง = ใช้สไลด์ในเทมเพลตเหมือนเดิมเป๊ะ**
   * หน้าแรกต้องไม่พังเพราะฐานข้อมูล: ตัวอ่านคืน `[]` เมื่อไม่มี DB/ตารางหาย/อ่านไม่สำเร็จ
   */
  readonly dbSlides?: readonly HeroSlideView[];
  /** เอฟเฟค + ความเร็วจากหลังบ้าน (รอบที่ 185) — ไม่ส่ง = ค่าเริ่มต้น (จาง 5 วิ) */
  readonly heroSetting?: HeroSetting;
  /** การ์ดแคมเปญจากหลังบ้าน (คีย์ = id สไลด์) — รอบที่ 188 */
  /**
   * เนื้อหา "การ์ดประกาศที่ขยับ" (รอบที่ 200) — ค่าที่ตั้งในหลังบ้านทับพจนานุกรม
   * ไม่ส่งมา = พจนานุกรมล้วน (พฤติกรรมเดิมเป๊ะ)
   */
  readonly heroCard?: HeroCardContent;
  /**
   * ข้อความ TH/EN ของ hero (รอบที่ 250) — **หลังบ้าน (EAV) ทับพจนานุกรม**
   * ไม่ส่งมา = พจนานุกรมล้วน (พฤติกรรมเดิมเป๊ะ)
   */
  readonly texts?: HeroTexts;
  /**
   * โทนของเนินโค้งใต้อภาพ hero — ต้องเป็นสีพื้นของ "สิ่งที่อยู่ถัดลงไป"
   * (รอบ 413): ถ้าไม่มีชั้นข้อความ hero สิ่งถัดไปคือบล็อกแรก ⇒ ผู้เรียกส่งโทนของบล็อกแรกมา
   * ไม่ส่ง = `bg` (พื้นหน้าเว็บเหมือนเดิม)
   */
  readonly curveTone?: SectionCurveTone;
};

/**
 * Hero หน้าแรก — **แถบภาพสไลด์เต็มความกว้าง และข้อความอยู่ใต้ภาพ** (ไม่ทับกัน)
 *
 * รอบที่ 21: การตลาดขอให้ย้ายข้อความลงมาใต้สไลด์ เพราะเดิมข้อความทับอยู่บนภาพ
 * (อ่านยาก และบังสินค้าในภาพ) → hero จึงแบ่งเป็น 2 ชั้นชัดเจน
 *   1. **แถบภาพ** — สไลด์ + เนินโค้ง + การ์ดประกาศที่แปะอยู่บนภาพ
 *   2. **บล็อกข้อความ** — อยู่บนพื้นหน้าเว็บปกติ (สีจึงเป็นสีของพื้น ไม่ใช่สีบนภาพ)
 *
 * ผลที่ตามมาโดยตั้งใจ:
 *  - ข้อความไม่ต้องใช้เงา/ออร่าช่วยอ่านบนภาพอีก → ถอด `text-shadow-photo` และ `text-glow-soft`
 *    ออกจาก globals.css (ค่าอยู่ในประวัติ git ถ้าจะกลับไปทับบนภาพอีกครั้ง)
 *  - สีข้อความบนพื้นสว่าง/มืดต้องผ่านคอนทราสต์ทั้งสองโหมด → มีเทสต์คุมใน scripts/test-hero-contrast.ts
 *
 * เป็น Server Component: ประกอบข้อความ alt จากพจนานุกรมแล้วส่งข้อมูลธรรมดาเข้า Client Component
 */
export function Hero({
  locale,
  messages,
  dbSlides = [],
  heroSetting = DEFAULT_HERO_SETTING,
  heroCard,
  texts: heroTexts,
  curveTone = "bg",
}: HeroProps) {
  const m = messages.hero;
  /* ข้อความ: ค่าที่ส่งมา (จากหลังบ้าน) หรือค่าเริ่มต้นจากพจนานุกรม (รอบที่ 250) */
  const texts = heroTexts ?? heroTextsDefaults(messages);
  /*
    รอบที่ 331 (คำสั่งเจ้าของ 2026-11-05): ช่องที่เว้นว่าง = **ไม่แสดง** (ไม่ถอยค่าเริ่มต้น)
    · hasHeading = มีหัวข้อจริง (title หรือ titleAccent) ⇒ ถ้าไม่มี เหลือ h1 แบบ sr-only
    · hasTextBlock = false ⇒ ไม่เรนเดอร์ชั้นข้อความทั้งก้อน (ไม่เหลือ py-12 ว่างใต้ภาพ)
  */
  const hasHeading = texts.title !== "" || texts.titleAccent !== "";
  const hasTextBlock = texts.eyebrow !== "" || hasHeading || texts.body !== "" || texts.ctaLabel !== "";
  /*
    เนินโค้งต้องเป็นสีของ "สิ่งที่อยู่ใต้แถบภาพ" จริง ๆ
    - มีชั้นข้อความ hero ⇒ ชั้นข้อความอยู่บน `bg-bg` ⇒ เนินเป็น `bg`
    - ไม่มีชั้นข้อความ ⇒ บล็อกแรกของเอกสารอยู่ติดใต้แถบภาพ ⇒ เนินใช้สีของบล็อกแรก (`curveTone`)
  */
  const curveToneForNext: SectionCurveTone = hasTextBlock ? "bg" : curveTone;
  /* เนื้อหาการ์ด: ค่าที่ส่งมา (จากหลังบ้าน) หรือค่าเริ่มต้นจากพจนานุกรม */
  const card = heroCard ?? heroCardDefaults(messages);

  /*
    สไลด์: มีของหลังบ้านของภาษานี้ ⇒ ใช้ของหลังบ้าน
    ไม่มี/อ่านไม่ได้ ⇒ ค่าเริ่มต้น **ของภาษานั้น** (TH = เทมเพลตไทย · EN = ภาพ EN)
    ⚠️ ห้ามถอยไปสไลด์เทมเพลตไทยบนหน้า EN — ตรรกะรวมอยู่ที่ `heroSlidesForLocale` (มีเทสต์)
  */
  const slides: readonly HeroSlideView[] = heroSlidesForLocale(locale, dbSlides, messages);

  return (
    <section className="relative isolate bg-bg">
      {/*
        a11y: ทุกหน้าต้องมี h1 หนึ่งตัว — ถ้าเจ้าของซ่อนหัวข้อ (title + titleAccent ว่าง)
        ให้เหลือ h1 แบบอ่านออกเสียงเท่านั้น (sr-only · ไม่แสดงบนจอ) · อยู่บนสุดของ section
      */}
      {hasHeading ? null : <h1 className="sr-only">{messages.meta.siteName}</h1>}

      {/*
        ── ชั้นที่ 1: แถบภาพสไลด์ ────────────────────────────────────────────────
        ความสูง: จอเล็ก 24rem (384px) · lg 36rem (576px) — ปรับได้ที่ min-h-* สองจุดนี้
        (เดิม 34rem/44rem สูงเพราะมีข้อความอยู่ในแถบ · ย้ายข้อความออกแล้วจึงลดลง)
        ⚠️ แถบยิ่งเตี้ย ภาพยิ่งถูกครอปมาก (ภาพเป็น 16:9/2:1) — สเปกภาพอยู่ใน README
      */}
      <div className="relative min-h-[24rem] overflow-hidden bg-overlay text-on-brand lg:min-h-[36rem]">
        <HeroSlider
          slides={slides}
          effect={heroSetting.effect}
          intervalMs={heroSetting.intervalMs}
          labels={{
            gallery: m.galleryLabel,
            gotoSlide: m.gotoSlide,
            pause: m.pauseSlides,
            play: m.playSlides,
          }}
        />

        {/*
          การ์ดประกาศ — "สติกเกอร์บนภาพ" ตามที่ผู้ใช้เลือก (รอบที่ 21)
          · ขยับชิดขอบบน/ขวาเพิ่มบนจอใหญ่; จอเล็กคงตำแหน่งเดิมและเลือกซ่อนได้แยก
          ตัวครอบเป็น pointer-events-none เพื่อไม่ให้บังการกดสไลด์/ปุ่มของ slider
        */}
        {heroSetting.showPrCard ? (
          <div
            data-hero-card-wrapper=""
            data-show-on-mobile={heroSetting.showPrCardMobile ? "true" : "false"}
            data-show-on-tablet={heroSetting.showPrCardTablet ? "true" : "false"}
            className="pointer-events-none absolute inset-x-0 top-6 z-20 sm:top-8 lg:top-4"
          >
            <div className="container-site relative flex justify-end">
              <HeroCard
                href={heroCardHrefFor(card.href, locale)}
                image={card.image}
                ratio={card.imageRatio ?? 4 / 5}
                background={heroSetting.prCardBackground}
                labels={{
                  title: card.title,
                  body: card.body,
                  link: card.linkLabel,
                  close: m.card.close,
                  muteToday: m.card.muteToday,
                  alt: card.image.alt,
                }}
              />
            </div>
          </div>
        ) : null}

        {/* ขอบล่างโค้งนุ่ม — สีพื้นของส่วนถัดไป (พื้นหน้าเว็บ หรือสีพื้นบล็อกแรก) */}
        <SectionCurve tone={curveToneForNext} edge="bottom" />
      </div>

      {/*
        ── ชั้นที่ 2: ข้อความ ─────────────────────────────────────────────────────
        อยู่บนพื้นหน้าเว็บ → ใช้ token ของพื้น (fg · fg-muted · accent) ไม่ใช่สีบนภาพ
        สีหัวข้อ: คำหลัก = แดงแบรนด์ · คำรอง = แดงเข้ม (--accent ซึ่งสลับสีให้เองในโหมดมืด)
        รอบที่ 331: **ช่องไหนว่าง = ไม่เรนเดอร์ช่องนั้น** · ว่างครบทุกช่อง = ไม่มีชั้นนี้เลย
        (ไม่เหลือพื้นที่ py-12 ว่างใต้ภาพ) · `first:mt-0` กันระยะ mt ค้างเมื่อช่องก่อนหน้าถูกซ่อน
      */}
      {hasTextBlock ? (
        <div className="container-site py-12 lg:py-16">
          <div className="max-w-3xl">
            {texts.eyebrow === "" ? null : (
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-bg-subtle px-3.5 py-1.5 text-xs font-bold tracking-[0.16em] text-fg-muted uppercase">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-red" />
                {texts.eyebrow}
              </p>
            )}

            {/*
              คอนทราสต์ที่วัดจริง (ดู scripts/test-hero-contrast.ts):
                คำหลัก แดงแบรนด์  → พื้นสว่าง 4.80:1 · พื้นมืด 3.92:1 (ผ่านเกณฑ์ตัวอักษรใหญ่ 3:1)
                คำรอง  แดงเข้ม    → พื้นสว่าง 5.88:1 · พื้นมืด 6.79:1
              ⚠️ ห้ามใช้สีเหลืองแบรนด์กับข้อความบนพื้นสว่าง — ให้เพียง ~1.4:1 (อ่านไม่ออก)
              ⚠️ ท่อนเน้นสีต้องไม่ติดช่องว่างนำหน้าเมื่อ title ว่าง (ประกอบข้อความแบบมีเงื่อนไข)
            */}
            {hasHeading ? (
              <h1 className="mt-6 first:mt-0 font-display text-4xl leading-[1.08] font-extrabold tracking-tight text-brand-red sm:text-5xl lg:text-[3.75rem]">
                {texts.title}
                {texts.title !== "" && texts.titleAccent !== "" ? " " : null}
                {texts.titleAccent === "" ? null : <span className="text-accent">{texts.titleAccent}</span>}
              </h1>
            ) : null}

            {texts.body === "" ? null : (
              <p className="mt-6 first:mt-0 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
                {texts.body}
              </p>
            )}

            {texts.ctaLabel === "" ? null : (
              <div className="mt-8 first:mt-0 flex flex-wrap items-center gap-3">
                <Link
                  href={localePath(locale, texts.ctaHref)}
                  className="inline-flex items-center gap-2 rounded-full bg-brand-red px-6 py-3.5 text-sm font-bold text-on-brand shadow-sm transition-transform hover:-translate-y-0.5"
                >
                  {texts.ctaLabel}
                  <span aria-hidden="true">→</span>
                </Link>

                {/*
                  ⚠️ รอบที่ 112: **ถอดปุ่ม "ค้นหาร้านใกล้บ้าน" ออก** ตามคำสั่งเจ้าของ
                  เหตุผล (คำเจ้าของ): สินค้าขายตามร้านค้าทั่วไปอยู่แล้ว · ถ้าคงปุ่มนี้ไว้จะมีภาระต้องปักพิกัด
                  ทุกร้านและดูแลต่อเนื่อง — เกินขอบเขตของเว็บองค์กรนี้
                  ⇒ ปุ่มหลักของ hero เหลือ "ดูผลิตภัณฑ์ทั้งหมด" (ช่องทางซื้อออนไลน์ยังอยู่ในส่วน "ที่ซื้อสินค้า" ด้านล่าง)
                */}
              </div>
            )}

            {/*
              รอบที่ 273 (มติเจ้าของ: "เราเตรียมออนจริงแล้ว"): **ถอดบรรทัดหมายเหตุ "ภาพ/ข้อความตัวอย่าง" ออก**
              เดิมช่องนี้มาจากค่าหลังบ้าน (`note`) — ตอนนี้ไม่เรนเดอร์เลย ⇒ ไม่มีข้อความตัวอย่างขึ้นเว็บแม้ช่องจะมีค่า
            */}
          </div>
        </div>
      ) : null}
    </section>
  );
}
