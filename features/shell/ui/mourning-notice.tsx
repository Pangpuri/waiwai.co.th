"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { createAttributeStore } from "@/lib/attribute-store";
import {
  MOURNING_ATTRIBUTE,
  MOURNING_STATE_MUTED,
  MOURNING_STATE_SHOWN,
  MOURNING_STORAGE_KEY,
  mourningDateStamp,
} from "@/lib/mourning-notice";
import { advanceIndex, hasSlideControls, isLastSlide } from "@/lib/slideshow";

import { MOURNING_MESSAGE } from "@/features/blocks/ui/preview-frame";
import type { Locale } from "@/lib/i18n/config";
import { parseMourningLiveConfig, type MourningLiveNotice } from "@/lib/mourning/live-config";
import { MOURNING_CLOSE_MS, type MourningNoticeImage } from "../mourning";

/**
 * หน้าต่างประกาศไว้อาลัย — เด้งทุกครั้งที่โหลดหน้า (ค่าเริ่มต้น)
 *
 * ทำงานร่วมกับ lib/mourning-notice.ts (สคริปต์ก่อน paint + attribute บน <html>):
 *  - **CSS เป็นคนตัดสินว่าแสดงหรือไม่** (ดู app/globals.css) → ไม่มีอาการวาบ และไม่ต้องรอ hydrate
 *  - สถานะ "กำลังแสดงอยู่ไหม" อ่านจาก attribute บน <html> ด้วย useSyncExternalStore
 *    (ไม่ใช้ useEffect + setState ซึ่งทำให้เกิด cascading render) และเฝ้าการเปลี่ยนแปลงด้วย
 *    MutationObserver → พอปิดเสร็จแล้วเปลี่ยน attribute ตัวเก็บกวาดของ effect จะทำงานเอง
 *  - กดปิด: จดตัวเลือก "ไม่แสดงอีกในวันนี้" ทันที แล้วติด `data-closing` ให้ CSS จางออกก่อน
 *    (MOURNING_CLOSE_MS) ค่อยเปลี่ยน attribute → ผู้ใช้เห็นภาพค่อย ๆ หาย ไม่ใช่หายวับ
 *  - ติ๊ก "ไม่แสดงอีกในวันนี้" = เก็บ "วันที่ที่ปิด" ไว้เทียบกับวันที่ของเครื่องผู้ใช้ (เวลาท้องถิ่น)
 *    พอขึ้นวันใหม่หน้าต่างจะกลับมาเองโดยไม่ต้องมีใครล้างค่า
 *
 * a11y: role=dialog + aria-modal · โฟกัสย้ายเข้าปุ่มปิด · Tab วนอยู่ในหน้าต่าง · Esc ปิดได้
 *      · ลูกศรซ้าย/ขวาเปลี่ยนภาพ · มี aria-live ให้โปรแกรมอ่านหน้าจอรู้ว่าเปลี่ยนภาพแล้ว
 *      · เช็คบ็อกมี <label> ครอบจริง (กดที่ข้อความก็ติ๊กได้)
 */

type MourningNoticeLabels = {
  readonly dialogLabel: string;
  readonly caption: string;
  readonly close: string;
  readonly muteToday: string;
  /** ข้อความบนปุ่มหลักตอนที่ยังไม่ถึงภาพสุดท้าย (ยังปิดไม่ได้) */
  readonly seeNext: string;
  readonly prev: string;
  readonly next: string;
  readonly gotoSlide: string;
};

type MourningNoticeProps = {
  /** ภาพที่ใช้จริง — มาจากค่าเริ่มต้นในโค้ด หรือจากหลังบ้าน (คลังภาพ) */
  readonly images: readonly MourningNoticeImage[];
  readonly labels: MourningNoticeLabels;
  /** ภาษาที่ใช้เลือกข้อความ "สด" จากพรีวิว (th/en) — หน้าเว็บจริงใช้ `labels` จากเซิร์ฟเวอร์อยู่แล้ว */
  readonly locale: Locale;
};

/* ── แหล่งความจริงเดียวของ "หน้าต่างเปิดอยู่ไหม" คือ attribute บน <html> ─────────── */

const store = createAttributeStore(MOURNING_ATTRIBUTE, MOURNING_STATE_SHOWN);

/*
  ⚠️ รอบที่ 168: ตัวแปลงค่าสด (ภาพ + ข้อความ + สถานะเปิด-ปิด) ย้ายไปเป็น pure module
  `lib/mourning/live-config.ts` ⇒ เทสต์ด้วย `node --test` ได้ตรง ๆ (ไม่มี DOM/React)
  และกันไม่ให้ตรรกะการแปลงหลุดไปอยู่หลายที่
*/

export function MourningNotice({ images, labels: serverLabels, locale }: MourningNoticeProps) {
  const isShown = useSyncExternalStore(store.subscribe, store.read, store.readOnServer);
  const [isClosing, setIsClosing] = useState(false);
  const [muteToday, setMuteToday] = useState(false);
  const [index, setIndex] = useState(0);
  /*
    LCP (รอบ 417): โหลดเฉพาะภาพที่เคยถูกแสดง — เริ่มที่ภาพแรกใบเดียว
    ภาพถัดไปจะถูก mount/โหลดตอนผู้ใช้กดไปภาพนั้น (เดิม lazy ทั้งชุดแต่อยู่ใน viewport จึงโหลดทุกใบ)
  */
  const [mounted, setMounted] = useState<readonly number[]>([0]);

  /*
    พรีวิวสด (รอบที่ 161 · ขยายรอบที่ 168): ในหน้าพรีวิว (data-preview-parts="notice")
    รับค่าล่าสุดจากแถบแก้ ทั้ง **ภาพ + ข้อความ (แคปชัน/ปุ่ม) + สถานะเปิด-ปิด**
    ⇒ เห็นทันทีโดยไม่ต้องบันทึก — นอกพรีวิวผู้ฟังไม่ทำงาน ค่ามาจากเซิร์ฟเวอร์เท่านั้น
  */
  const [liveNotice, setLiveNotice] = useState<MourningLiveNotice | null>(null);

  useEffect(() => {
    if (document.documentElement.getAttribute("data-preview-parts") !== "notice") return;
    const handler = (event: MessageEvent): void => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { readonly type?: unknown; readonly config?: unknown } | null;
      if (data === null || data.type !== MOURNING_MESSAGE) return;
      /* แปลง + กรองก่อน set state เสมอ (กัน "empty src"/"NaN" ในคอนโซล) */
      const parsed = parseMourningLiveConfig(data.config, locale);
      if (parsed !== null) setLiveNotice(parsed);
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [locale]);

  /* ใช้ค่าสดถ้ามี (พรีวิว) · ไม่มี = ค่าจากเซิร์ฟเวอร์ (หน้าเว็บจริง) */
  const shownImages = liveNotice?.images ?? images;
  const total = shownImages.length;
  const activeLabels: MourningNoticeLabels =
    liveNotice === null
      ? serverLabels
      : {
          dialogLabel: serverLabels.dialogLabel,
          caption: liveNotice.caption,
          close: liveNotice.closeLabel,
          muteToday: liveNotice.muteTodayLabel,
          seeNext: liveNotice.seeNextLabel,
          prev: serverLabels.prev,
          next: serverLabels.next,
          gotoSlide: serverLabels.gotoSlide,
        };
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  // ระหว่างจางออกยังต้องล็อกการเลื่อนไว้ ไม่งั้นพื้นหลังจะเลื่อนตามนิ้วระหว่างที่ภาพยังไม่หาย
  const isOpen = isShown && !isClosing;

  /*
    จดตัวเลือกของผู้ใช้ "ตอนกดปิด" ไม่ใช่ตอนจางเสร็จ — ถ้าผู้ใช้ปิดแท็บระหว่างที่ภาพยังจางอยู่
    ตัวเลือกจะได้ไม่หายไป (เขียน storage สำเร็จแล้วตั้งแต่ตอนคลิก)
  */
  const close = useCallback(() => {
    try {
      if (muteToday) {
        window.localStorage.setItem(MOURNING_STORAGE_KEY, mourningDateStamp(new Date()));
      } else {
        // ไม่ติ๊ก = ค่าเริ่มต้น "แสดงทุกครั้งที่โหลดหน้า" → ล้างค่าที่อาจค้างจากวันก่อน
        window.localStorage.removeItem(MOURNING_STORAGE_KEY);
      }
    } catch {
      // เบราว์เซอร์โหมดส่วนตัวเขียนไม่ได้ — ยังต้องปิดหน้าต่างให้ผู้ใช้ใช้งานเว็บต่อได้
    }

    setIsClosing(true);
  }, [muteToday]);

  /* เปลี่ยนภาพ + จดว่าภาพไหนถูกเปิดแล้ว (ภาพเก่าที่เคยเห็นยังคงอยู่เพื่อจางข้าม) */
  const showSlide = useCallback((next: number) => {
    setIndex(next);
    setMounted((current) => (current.includes(next) ? current : [...current, next]));
  }, []);

  // จางออกให้จบก่อน แล้วค่อยซ่อน (เปลี่ยน attribute)
  useEffect(() => {
    if (!isClosing) return;

    const timer = window.setTimeout(() => {
      // การเปลี่ยน attribute จะทำให้ useSyncExternalStore อัปเดต → CSS ซ่อนหน้าต่าง และ effect ถูกเก็บกวาด
      document.documentElement.setAttribute(MOURNING_ATTRIBUTE, MOURNING_STATE_MUTED);
      // หน้าต่างถูกซ่อนไปแล้ว — ไม่ควรทิ้งโฟกัสค้างไว้บนปุ่มที่มองไม่เห็น
      closeButtonRef.current?.blur();
      setIsClosing(false);
    }, MOURNING_CLOSE_MS);

    return () => window.clearTimeout(timer);
  }, [isClosing]);

  // ล็อกการเลื่อนพื้นหลังตลอดเวลาที่หน้าต่างยังอยู่บนจอ (รวมระหว่างจางออก)
  // ถ้าปลดล็อกตั้งแต่เริ่มจาง พื้นหลังจะกระตุกตอนแถบเลื่อนโผล่กลับมาระหว่างที่ภาพยังไม่หาย
  useEffect(() => {
    if (!isShown) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isShown]);

  // คีย์ลัดใช้เฉพาะตอน "เปิดอยู่จริง" — ระหว่างจางออกกด Esc/ลูกศรไปก็ไม่มีประโยชน์
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key === "ArrowLeft" && hasSlideControls(total)) {
        event.preventDefault();
        showSlide(advanceIndex(index, total, -1));
        return;
      }

      if (event.key === "ArrowRight" && hasSlideControls(total)) {
        event.preventDefault();
        showSlide(advanceIndex(index, total));
        return;
      }

      /*
        หน้าต่างนี้เป็น modal — โฟกัสต้องไม่หลุดไปที่เนื้อหาข้างหลัง
        วนกลับไปจุดแรก/จุดสุดท้ายของสิ่งที่โฟกัสได้ในหน้าต่าง
        (ปุ่มก่อนหน้า/ถัดไป · เช็คบ็อก · ปุ่มปิด)
      */
      if (event.key === "Tab") {
        const node = dialogRef.current;
        if (!node) return;

        const focusables = Array.from(
          node.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"),
        );
        const first = focusables.at(0) ?? null;
        const last = focusables.at(-1) ?? null;
        if (!first || !last) return;

        const active = document.activeElement;
        const inside = active instanceof Node && node.contains(active);

        if (event.shiftKey && (!inside || active === first)) {
          event.preventDefault();
          last.focus();
          return;
        }

        if (!event.shiftKey && (!inside || active === last)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, total, close, index, showSlide]);

  /*
    พรีวิวสด: ปิดสวิตช์ "เปิด/ปิดป้ายประกาศ" ในหลังบ้าน = ต้องหายจากพรีวิวทันที
    (หน้าเว็บจริง `liveNotice` เป็น null เสมอ ⇒ บรรทัดนี้ไม่มีผล)
  */
  if (liveNotice !== null && !liveNotice.enabled) return null;

  /* step 0 = normalize index เดิม (ค่าเริ่มต้นของ advanceIndex คือ +1 — ห้ามใช้เป็นตัวหาภาพปัจจุบัน) */
  const activeIndex = advanceIndex(index, total, 0);
  const active = total > 0 ? (shownImages[activeIndex] ?? null) : null;
  if (!active) return null;

  const atLastSlide = isLastSlide(index, total);

  /*
    ยังไม่ถึงภาพสุดท้าย = ปุ่มหลักพาไปภาพถัดไป (ผู้ใช้สั่งว่า "กดปิด 1 ครั้งโชว์ภาพที่สอง
    กดปิดอีก 1 ครั้งถึงจะยอมปิด") · ถึงภาพสุดท้ายแล้วจึงปิดจริง
  */
  const onPrimaryAction = atLastSlide ? close : () => showSlide(advanceIndex(index, total));

  return (
    <div
      ref={dialogRef}
      data-mourning-notice=""
      data-closing={isClosing ? "" : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={activeLabels.dialogLabel}
      /*
        ผู้ใช้รายงาน รอบที่ 39: "เป็นหน้าต่างด้านบน แต่ความสูงน้อยไป เอาให้เห็นภาพเต็ม"
        ⇒ เดิมใช้ grid + place-items-center ในกล่องที่เลื่อนไม่ได้ ⇒ พอเนื้อหาสูงกว่าจอ ส่วนบนจะถูกตัดและเลื่อนตามไม่ได้
        ⇒ เปลี่ยนเป็น "เลื่อนได้ + จัดกลางเมื่อพอดี" (flex + min-h-full items-center) และจำกัดความสูงรูปให้เหลือที่ให้ปุ่ม
      */
      className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-overlay"
    >
      <div className="flex min-h-full w-full items-center justify-center p-3 sm:p-5">
      <div data-mourning-panel="" className="flex w-full flex-col items-center">
        <figure className="flex w-full flex-col items-center" aria-live="polite">
          {/*
            รูปกว้างเต็มจอ (ผู้ใช้เลือก "เต็มจอแบบมีขอบ" รอบที่ 21) — เหลือขอบดำจาก p-4/p-6 ของฉากหลัง
            และจางข้ามภาพได้เนียนเมื่อมีหลายภาพ (ผู้ใช้สั่งในรอบที่ 21)

            วิธีวาง:
            - **ขนาดกรอบล็อกจาก CSS** (`div:has(> img[data-mourning-frame])` ใน globals.css = 3:1 + max-height)
              → ไม่ต้องมี `<img>` ตัวกำหนดขนาดที่โหลดไฟล์ต้นฉบับซ้ำอีก (เคยทำให้ทุกหน้าโหลดภาพ 320KB เพิ่ม)
            - ชั้นที่เห็นจริง = เฉพาะภาพที่เคยถูกเปิด (ซ้อน absolute เต็มกรอบ จางเข้าออกผ่าน `data-mourning-frame`)
              → ตอนเปิดหน้าต่างมีภาพแรกใบเดียว · ภาพถัดไปถูกโหลดตอนผู้ใช้กดไปภาพนั้น
            - กล่อง `relative` ห่อขนาดเท่ากรอบ → ปุ่มลูกศรอยู่ตรงขอบรูปพอดี ไม่ลอยไปขอบจอ
            - ใช้ `dvh` (ไม่ใช่ `vh`) เพราะบนมือถือแถบที่อยู่เลื่อนหายได้ ความสูงจริงเปลี่ยน
          */}
          <div className="relative">
            {shownImages.map((image, position) => {
              if (!mounted.includes(position) && position !== activeIndex) return null;
              const isActiveFrame = position === activeIndex;

              const hasResponsive =
                (typeof image.mobileSrc === "string" && image.mobileSrc !== "") ||
                (typeof image.tabletSrc === "string" && image.tabletSrc !== "");

              if (hasResponsive) {
                return (
                  <picture key={`${image.id ?? "frame"}-${String(position)}`}>
                    {image.mobileSrc ? (
                      <source media="(max-width: 639px)" srcSet={image.mobileSrc} />
                    ) : null}
                    {image.tabletSrc ? (
                      <source media="(max-width: 1023px)" srcSet={image.tabletSrc} />
                    ) : null}
                    <img
                      src={image.src}
                      alt={isActiveFrame ? image.alt : ""}
                      aria-hidden={!isActiveFrame}
                      data-mourning-frame=""
                      data-state={isActiveFrame ? "active" : "idle"}
                      width={image.width}
                      height={image.height}
                      loading={isActiveFrame ? "eager" : "lazy"}
                      className="absolute inset-0 h-full w-full rounded-2xl border border-line-strong bg-surface object-contain"
                    />
                  </picture>
                );
              }

              return (
                <Image
                  key={`${image.id ?? "frame"}-${String(position)}`}
                  src={image.src}
                  alt={isActiveFrame ? image.alt : ""}
                  aria-hidden={!isActiveFrame}
                  data-mourning-frame=""
                  data-state={isActiveFrame ? "active" : "idle"}
                  width={image.width}
                  height={image.height}
                  sizes="100vw"
                  unoptimized
                  loading="eager"
                  className="absolute inset-0 h-full w-full rounded-2xl border border-line-strong bg-surface object-contain"
                />
              );
            })}

            {hasSlideControls(total) ? (
              <>
                <button
                  type="button"
                  onClick={() => showSlide(advanceIndex(index, total, -1))}
                  aria-label={activeLabels.prev}
                  className="absolute top-1/2 left-3 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-overlay/70 text-lg font-bold text-on-brand transition-colors hover:bg-overlay"
                >
                  <span aria-hidden="true">‹</span>
                </button>
                <button
                  type="button"
                  onClick={() => showSlide(advanceIndex(index, total))}
                  aria-label={activeLabels.next}
                  className="absolute top-1/2 right-3 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-overlay/70 text-lg font-bold text-on-brand transition-colors hover:bg-overlay"
                >
                  <span aria-hidden="true">›</span>
                </button>
              </>
            ) : null}
          </div>

          {/* คำบรรยาย: แสดงเฉพาะเมื่อมีข้อความ — รอบที่ 36 ใช้ "รูป" เป็นตัวประกาศ จึงมักเว้นว่าง */}
          {activeLabels.caption.trim() === "" ? null : (
            <figcaption className="mt-4 max-w-3xl px-2 text-center text-sm leading-relaxed text-on-brand/85">
              {activeLabels.caption}
            </figcaption>
          )}
        </figure>

        {hasSlideControls(total) ? (
          <div
            role="group"
            aria-label={activeLabels.dialogLabel}
            className="mt-5 flex items-center gap-2"
          >
            {shownImages.map((image, position) => {
              const isActive = position === activeIndex;

              return (
                <button
                  key={`${image.id ?? "frame"}-${String(position)}`}
                  type="button"
                  onClick={() => showSlide(position)}
                  aria-label={`${activeLabels.gotoSlide} ${position + 1}`}
                  aria-current={isActive}
                  className={[
                    "h-2.5 rounded-full transition-all duration-300",
                    isActive ? "w-8 bg-brand-yellow" : "w-2.5 bg-on-brand/60 hover:bg-on-brand",
                  ].join(" ")}
                />
              );
            })}
          </div>
        ) : null}

        {/*
          ปุ่มหลัก: "ต้องดูให้ครบทุกภาพก่อนปิด" (ผู้ใช้สั่งในรอบที่ 21)
          - ยังไม่ถึงภาพสุดท้าย → ปุ่มทำหน้าที่ไปภาพถัดไป (พร้อมจางข้ามภาพ)
          - ภาพสุดท้าย → จึงเป็นปุ่มปิดจริง (จางออกแล้วซ่อน)
          ชื่อปุ่มเปลี่ยนตามการกระทำจริง เพื่อไม่ให้ผู้ใช้คีย์บอร์ด/โปรแกรมอ่านหน้าจอเข้าใจผิด
        */}
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onPrimaryAction}
          className="mt-6 rounded-full bg-brand-red px-7 py-3.5 text-sm font-bold text-on-brand shadow-lg transition-transform hover:-translate-y-0.5"
        >
          {atLastSlide ? activeLabels.close : activeLabels.seeNext}
        </button>

        {/*
          ตัวเลือก "ไม่แสดงอีกในวันนี้" — ไม่ติ๊กไว้เป็นค่าเริ่มต้น (ผู้ใช้เลือกกติกานี้)
          แสดงเฉพาะตอนที่ปุ่มหลักเป็น "ปิด" แล้วเท่านั้น (ตอนกดไปภาพถัดไป การติ๊กยังไม่มีความหมาย)
          ถ้าติ๊กตอนกดปิด → เก็บ "วันที่ที่ปิด" ไว้ แล้ววันถัดไปหน้าต่างกลับมาเอง
          <label> ครอบ input จริง → กดที่ข้อความก็ติ๊กได้ และโปรแกรมอ่านหน้าจออ่านชื่อให้
        */}
        {atLastSlide ? (
          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-on-brand/85">
            <input
              type="checkbox"
              checked={muteToday}
              onChange={(event) => setMuteToday(event.currentTarget.checked)}
              className="h-4 w-4 shrink-0 accent-brand-yellow"
            />
            {activeLabels.muteToday}
          </label>
        ) : null}
      </div>
      </div>
    </div>
  );
}
