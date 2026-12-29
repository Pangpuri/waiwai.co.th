"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { FOOTER_MESSAGE, MOURNING_LIVE_EVENT, MOURNING_MESSAGE, NAVBAR_MESSAGE, THEME_MESSAGE } from "@/features/blocks/ui/preview-frame";
import { installPreviewNavigationGuard } from "@/features/admin/ui/preview-navigation";
import {
  DEFAULT_CHROME_MODE,
  DEFAULT_CHROME_PART,
  chromeTabHref,
  type ChromeMode,
  type ChromePart,
} from "@/lib/chrome/workspace-url";

/**
 * "ส่วนกลางของเว็บ" — พื้นที่ทำงานแบบแท็บ (ผู้ใช้สั่ง รอบที่ 55)
 *
 * *"เราจะทำที่ไม่ใช่ส่วนคอนเท้นก่อน คือ Navbar ป้ายประกาศ footer เพราะพวกนี้แทบจะโชว์ทุกหน้า
 *   แท็บแรกที่จะทำคือ ส่วนกลาง · หน้าพรีวิวแบ่ง 2 โหมด (หน้าเว็บปัจจุบัน / ที่กำลังแก้)
 *   เพิ่มอีก 1 โหมดคือดูภาพรวม … จะเซฟพรีเซ็ต หรือใช้ทำหน้าเว็บเลย · เป็นแท็บเช่นกัน
 *   น่าจะง่าย เข้าใจง่ายต่อคนเขียนเว็บไม่เป็นแต่อยากลากวาง/อัปโหลดภาพ"*
 *
 * โครงหน้าจอ
 * - **ซ้าย = แท็บ "ส่วนของเว็บ"**: แถบเมนู · ป้ายประกาศ · ท้ายเว็บ (ไม่ซ่อนในรายการอีก)
 * - **ขวา = แท็บ "มุมมอง"**: หน้าเว็บปัจจุบัน · ที่กำลังแก้ · ภาพรวม (สรุป + ปุ่มตัดสินใจ)
 *
 * รอบที่ 178 (ฟีดแบ็กเจ้าของ: *"ทำแทรปไหน รีเฟรชควรยังเป็นแทรปนั้นต่อ"*)
 * - แท็บที่เลือก **ติดอยู่ใน URL** (`?part=notice&mode=draft`) ⇒ รีเฟรช/F5 ไม่เด้งกลับแถบเมนู
 * - เซิร์ฟเวอร์อ่าน `searchParams` ส่งมาเป็น `initialPart`/`initialMode` (ดู `lib/chrome/workspace-url.ts`)
 * - สลับแท็บ = `history.replaceState` (ไม่ยิงคำขอใหม่ ⇒ เร็ว และไม่เสียค่าที่พิมพ์ค้างในฟอร์ม)
 *
 * ⚠️ ตัวแก้แต่ละส่วนถูกส่งเข้ามาเป็น slot จาก Server Component (หน้าจอไม่ต้องรู้รายละเอียด)
 *    และค่าที่กำลังแก้ของแถบเมนูถูกส่งต่อเข้า iframe ให้เห็นทันที (hot reload)
 * ⚠️ ห้ามรีเซ็ต `part`/`mode` ด้วย `useEffect` ตอน mount — จะทำให้ค่าจาก URL ถูกทับทันที
 */

/** @deprecated ใช้ชนิดจาก `@/lib/chrome/workspace-url` (เก็บ re-export ไว้ให้ของเดิมไม่พัง) */
export type { ChromeMode, ChromePart };

type Strings = {
  readonly partsLabel: string;
  readonly partNavbar: string;
  readonly partNotice: string;
  readonly partTheme: string;
  readonly partFooter: string;
  readonly viewLabel: string;
  readonly modeCurrent: string;
  readonly modeDraft: string;
  readonly modeOverview: string;
  readonly modeHintCurrent: string;
  readonly modeHintDraft: string;
  readonly modeHintOverview: string;
  readonly reloadPreview: string;
  readonly openInNewTab: string;
  readonly previewTitle: string;
  readonly footerPending: string;
  /* ปุ่มควบคุมพรีวิว (รอบที่ 319) — จอเล็กใช้ซ่อน/ขยายได้ */
  readonly showPreview: string;
  readonly hidePreview: string;
  readonly fullscreen: string;
  readonly exitFullscreen: string;
};

export function ChromeWorkspace({
  strings,
  initialPart = DEFAULT_CHROME_PART,
  initialMode = DEFAULT_CHROME_MODE,
  previewSrcCurrent,
  previewSrcDraft,
  footerPreviewSrcCurrent,
  footerPreviewSrcDraft,
  noticePreviewSrcCurrent,
  noticePreviewSrcDraft,
  themePreviewSrcCurrent,
  themePreviewSrcDraft,
  navbarEditor,
  noticeEditor,
  themeEditor,
  footerEditor,
  overview,
}: {
  readonly strings: Strings;
  /** แท็บเริ่มต้น (มาจาก URL — รอบที่ 178) · ไม่ส่งมา = แถบเมนู/ฉบับร่าง */
  readonly initialPart?: ChromePart;
  readonly initialMode?: ChromeMode;
  readonly previewSrcCurrent: string;
  readonly previewSrcDraft: string;
  /* ป้ายประกาศมีพรีวิวของตัวเอง (รอบที่ 159 · ฟีดแบ็กเจ้าของ: คลิกแท็บป้ายประกาศแล้วยังเห็น navbar) */
  readonly noticePreviewSrcCurrent: string;
  readonly noticePreviewSrcDraft: string;
  /* สีธีมเว็บมีพรีวิวของตัวเอง (ทั้งหน้า ซ่อนเฉพาะป้ายประกาศ) */
  readonly themePreviewSrcCurrent: string;
  readonly themePreviewSrcDraft: string;
  readonly navbarEditor: ReactNode;
  readonly noticeEditor: ReactNode;
  readonly themeEditor: ReactNode;
  readonly footerEditor: ReactNode;
  readonly footerPreviewSrcCurrent: string;
  readonly footerPreviewSrcDraft: string;
  readonly overview: ReactNode;
}) {
  const [part, setPart] = useState<ChromePart>(initialPart);
  const [mode, setMode] = useState<ChromeMode>(initialMode);
  const [reloadKey, setReloadKey] = useState(0);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [liveNavbar, setLiveNavbar] = useState<{ readonly sent: boolean; readonly value: unknown }>({
    sent: false,
    value: null,
  });
  /** ค่าตั้งท้ายเว็บที่กำลังแก้ (W3) — ส่งต่อเข้า iframe ให้พรีวิวเปลี่ยนทันที */
  const [liveFooter, setLiveFooter] = useState<{ readonly sent: boolean; readonly value: unknown }>({ sent: false, value: null });
  /* ค่าล่าสุดของป้ายประกาศที่กำลังแก้ (ยังไม่บันทึก) — รอบที่ 161 */
  const [liveNotice, setLiveNotice] = useState<{ readonly sent: boolean; readonly value: unknown }>({ sent: false, value: null });
  /* ค่าธีมทั้งเว็บที่กำลังแก้ — ส่งเข้า iframe เพื่อให้คริสต์มาส/ความซีดเปลี่ยนทันที */
  const [liveTheme, setLiveTheme] = useState<{ readonly sent: boolean; readonly value: unknown }>({ sent: false, value: null });
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  /*
    การแสดงพรีวิว (รอบที่ 319)
    - fullscreen = ขยายพรีวิวเต็มจอ (ใช้ได้ทุกขนาดจอ โดยเฉพาะจอเล็ก)
    - hidden = ซ่อนพรีวิวเพื่อให้แผงตั้งค่าได้พื้นที่เต็ม (จอเล็กใช้มาก)
    ⚠️ สองสถานะนี้ไม่เปิดพร้อมกัน — ซ่อน = ออกจากเต็มจอเสมอ
  */
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [previewHidden, setPreviewHidden] = useState(false);

  /**
   * ส่งค่าที่กำลังแก้ (navbar/ท้ายเว็บ/ป้ายประกาศ) เข้า iframe พรีวิว
   *
   * ⚠️ บทเรียนรอบที่ 162 (ฟีดแบ็กเจ้าของ: "พรีวิวสดไม่ทำงาน"):
   *   iframe มี `key` ผูกกับ `mode`/`reloadKey` เท่านั้น ⇒ **สลับแท็บ (part) แล้วไม่ remount**
   *   มีแค่ `src` เปลี่ยน ⇒ ข้อความที่ส่งตอนนั้นไปถึงเอกสารเก่า (หรือก่อน listener ใหม่พร้อม) แล้วหาย
   *   ⇒ ต้องส่ง **ซ้ำตอน `onLoad`** และส่งซ้ำอีกครั้งหลัง hydration ของเอกสารใหม่
   */
    const postLiveValues = useCallback((): void => {
    const target = frameRef.current?.contentWindow;
    if (target === null || target === undefined) return;
    if (liveNavbar.sent) {
      target.postMessage({ type: NAVBAR_MESSAGE, config: liveNavbar.value }, window.location.origin);
    }
    if (liveFooter.sent) {
      target.postMessage({ type: FOOTER_MESSAGE, config: liveFooter.value }, window.location.origin);
    }
    if (liveNotice.sent) {
      target.postMessage({ type: MOURNING_MESSAGE, config: liveNotice.value }, window.location.origin);
    }
    if (liveTheme.sent) {
      target.postMessage({ type: THEME_MESSAGE, config: liveTheme.value }, window.location.origin);
    }
  }, [liveNavbar, liveFooter, liveNotice, liveTheme]);

  /* รับค่าที่กำลังแก้จากตัวแก้แถบเมนู → ส่งต่อเข้า iframe (พรีวิวเปลี่ยนทันที) */
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (typeof data !== "object" || data === null) return;
      const type = (data as { type?: unknown }).type;
      if (type === NAVBAR_MESSAGE) {
        setLiveNavbar({ sent: true, value: (data as { config?: unknown }).config ?? null });
        return;
      }
      if (type === FOOTER_MESSAGE) {
        setLiveFooter({ sent: true, value: (data as { config?: unknown }).config ?? null });
      }
      if (type === THEME_MESSAGE) {
        setLiveTheme({ sent: true, value: (data as { config?: unknown }).config ?? null });
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  /* รับค่าสดจากตัวแก้ป้ายประกาศ (CustomEvent) แล้วเก็บไว้ส่งเข้า iframe */
  useEffect(() => {
    const handler = (event: Event): void => {
      const detail = (event as CustomEvent<unknown>).detail;
      setLiveNotice({ sent: true, value: detail ?? null });
    };
    window.addEventListener(MOURNING_LIVE_EVENT, handler);
    return () => window.removeEventListener(MOURNING_LIVE_EVENT, handler);
  }, []);

  /*
    ส่งค่าล่าสุดเข้า iframe ทุกครั้งที่ "ค่าที่กำลังแก้" เปลี่ยน (พิมพ์แล้วพรีวิวขยับ)
    หรือเมื่อ iframe ถูกสร้างใหม่ (สลับแท็บ/โหมด/กดโหลดใหม่) — ใช้ `postLiveValues` ตัวเดียว
    ⚠️ ห้ามคัดลอกเนื้อในฟังก์ชันมาวางซ้ำที่นี่ (รอบที่ 170 แก้ lint + บั๊กวงเล็บที่ทำให้ป้ายไม่ถูกส่ง)
  */
  useEffect(() => {
    postLiveValues();
  }, [postLiveValues, mode, reloadKey, part]);

  /*
    ⚠️ `onLoad` อย่างเดียวไม่พอ: iframe อาจโหลดเสร็จก่อน React hydrate หน้าจอแม่
    ⇒ ติดตัวดักลิงก์/ฟอร์มอีกครั้งหลัง mount และเมื่อ iframe ถูกสร้างใหม่ (แท็บ/โหมด/กดโหลดใหม่/แสดงกลับ)
    ตัวติดตั้ง idempotent ด้วย WeakSet<Document> — เรียกซ้ำไม่เพิ่ม listener
  */
  useEffect(() => {
    installPreviewNavigationGuard(frameRef.current);
  }, [mode, reloadKey, part, previewHidden]);

  /* แต่ละส่วนมีโหมดพรีวิวของตัวเอง — แถบเมนูใช้ nav · ป้ายประกาศ/ธีม/ท้ายเว็บแยกกัน */
  const src =
    part === "footer"
      ? mode === "current"
        ? footerPreviewSrcCurrent
        : footerPreviewSrcDraft
      : part === "notice"
        ? mode === "current"
          ? noticePreviewSrcCurrent
          : noticePreviewSrcDraft
        : part === "theme"
          ? mode === "current"
            ? themePreviewSrcCurrent
            : themePreviewSrcDraft
          : mode === "current"
            ? previewSrcCurrent
            : previewSrcDraft;
  const modeHint = mode === "current" ? strings.modeHintCurrent : mode === "draft" ? strings.modeHintDraft : strings.modeHintOverview;

  const partTabs: readonly { readonly key: ChromePart; readonly label: string }[] = [
    { key: "navbar", label: strings.partNavbar },
    { key: "notice", label: strings.partNotice },
    { key: "theme", label: strings.partTheme },
    { key: "footer", label: strings.partFooter },
  ];

  const modeTabs: readonly { readonly key: ChromeMode; readonly label: string }[] = [
    { key: "current", label: strings.modeCurrent },
    { key: "draft", label: strings.modeDraft },
    { key: "overview", label: strings.modeOverview },
  ];

  const tabClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none ${
      active ? "bg-brand-red text-on-brand" : "border-line text-fg border hover:bg-surface-raised"
    }`;

  /*
    รอบที่ 178 — เก็บ "แท็บที่เลือก" ไว้ใน URL (ฟีดแบ็กเจ้าของ: ทำแท็บไหน รีเฟรชควรอยู่แท็บนั้นต่อ)
    ใช้ `history.replaceState` ไม่ใช่ `router.push` เพราะ
    - ไม่ยิงคำขอใหม่ ⇒ สลับแท็บเร็ว และ **ค่าที่พิมพ์ค้างในฟอร์มไม่หาย**
    - ไม่เพิ่มประวัติเบราว์เซอร์ (ปุ่มย้อนกลับยังพาออกจากหน้าอย่างที่ผู้ใช้คาดหวัง)
    ⚠️ ต้องเรียกจาก handler เท่านั้น — ห้ามย้ายไป `useEffect` (จะเขียน URL ทับตอน mount และค่าจาก URL หาย)
  */
  const syncTabUrl = useCallback((next: { readonly part: ChromePart; readonly mode: ChromeMode }): void => {
    if (typeof window === "undefined") return;
    window.history.replaceState(null, "", chromeTabHref(next));
  }, []);

  const selectPart = (next: ChromePart): void => {
    setPart(next);
    syncTabUrl({ part: next, mode });
  };

  const selectMode = (next: ChromeMode): void => {
    /*
      โหมดภาพรวมไม่มีปุ่มออกจากเต็มจอ (ปุ่มเต็มจออยู่ในแถบเครื่องมือของพรีวิว)
      ⇒ ถ้าอยู่เต็มจอแล้วสลับมาภาพรวม ให้ย่อกลับก่อน กันติดอยู่ใน overlay โดยไม่มีปุ่มปิด
    */
    if (next === "overview") setPreviewFullscreen(false);
    setMode(next);
    syncTabUrl({ part, mode: next });
  };

  /*
    โหมดเต็มจอ: ล็อกการเลื่อนของหน้าเว็บ + ปิดด้วย Escape
    ⚠️ ต้องคืนค่า overflow เดิมเสมอ (อาจไม่ใช่ "" ถ้ามีโค้ดอื่นตั้งไว้) — คืนใน cleanup
  */
  useEffect(() => {
    if (!previewFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setPreviewFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [previewFullscreen]);

  const togglePreviewFullscreen = (): void => {
    setPreviewHidden(false);
    setPreviewFullscreen((current) => !current);
  };

  const hidePreview = (): void => {
    setPreviewFullscreen(false);
    setPreviewHidden(true);
  };

  const showPreview = (): void => {
    setPreviewHidden(false);
  };

  /*
    Split view (รอบที่ 319)
    - กล่องซ้าย/ขวาสูงเท่ากันและพอดีวิวพอร์ตบนจอใหญ่ ⇒ ไม่ต้องเลื่อนหน้าเว็บเวลากรอกฟอร์ม
    - แผงตั้งค่าเลื่อนในตัวเอง (`overflow-y-auto`) ⇒ พรีวิวไม่หลุดจอ
    - ซ่อนพรีวิวแล้วให้แผงตั้งค่ากว้างเต็ม (หนึ่งคอลัมน์)
  */
  const shellClass = previewHidden
    ? "grid gap-4 lg:h-[calc(100dvh-8rem)] lg:min-h-[520px]"
    : "grid gap-4 md:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_420px] lg:h-[calc(100dvh-8rem)] lg:min-h-[520px]";

  const previewSectionClass = previewFullscreen
    ? "bg-surface fixed inset-0 z-50 flex h-dvh min-h-0 flex-col gap-2 overflow-hidden rounded-none p-3"
    : "admin-preview-rail border-line bg-surface flex min-w-0 flex-col gap-2 rounded-2xl border p-3 md:col-start-1 md:row-start-1 md:self-start lg:h-full";

  const settingsSectionClass = [
    "border-line bg-surface flex min-w-0 flex-col gap-2 self-start rounded-2xl border p-3",
    previewHidden ? "" : "md:col-start-2 md:row-start-1",
    "lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain",
  ]
    .filter((entry) => entry !== "")
    .join(" ");

  return (
    <div className={shellClass}>
      {/* ── ซ้าย: หน้าต่างใหญ่ (พรีวิว) — สลับมาไว้ซ้ายตามที่ผู้ใช้สั่ง รอบที่ 57 ── */}
      {/*
        รอบที่ 318–319: กล่องตั้งค่าของแถบเมนู/ป้ายประกาศ/ท้ายเว็บยาวกว่าพรีวิวมาก
        - 318 ใช้ sticky rail ให้พรีวิวตามการเลื่อน
        - 319 เปลี่ยนเป็น **split view**: กริดสูงพอดีวิวพอร์ต + แผงตั้งค่าเลื่อนในตัวเอง
          ⇒ ไม่ต้องเลื่อนหน้าเว็บเลยระหว่างกรอกฟอร์ม
        - จอเล็กซ่อนพรีวิวได้ (`previewHidden`) หรือขยายเต็มจอ (`previewFullscreen`)
      */}
      {previewHidden ? null : (
        <section
          className={previewSectionClass}
          role={previewFullscreen ? "dialog" : undefined}
          aria-modal={previewFullscreen ? true : undefined}
          aria-label={previewFullscreen ? strings.previewTitle : undefined}
        >
        <div className="flex flex-col gap-2">
          <p className="text-fg-muted text-xs font-semibold uppercase">{strings.viewLabel}</p>
          <div className="flex flex-wrap gap-1.5">
            {modeTabs.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => selectMode(entry.key)}
                aria-pressed={mode === entry.key}
                className={tabClass(mode === entry.key)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <p className="text-fg-muted text-[11px]">{modeHint}</p>
        </div>

        {mode === "overview" ? (
          overview
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setReloadKey((current) => current + 1)} className={tabClass(false)}>
                {strings.reloadPreview}
              </button>
              {/* เต็มจอ/ซ่อน — ใช้ได้ทุกขนาดจอ แต่มีประโยชน์ที่สุดบนจอเล็ก (รอบที่ 319) */}
              <button type="button" onClick={togglePreviewFullscreen} aria-pressed={previewFullscreen} className={tabClass(previewFullscreen)}>
                {previewFullscreen ? strings.exitFullscreen : strings.fullscreen}
              </button>
              <button type="button" onClick={hidePreview} className={tabClass(false)}>
                {strings.hidePreview}
              </button>
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                {strings.openInNewTab}
              </a>

              <span className="bg-line mx-1 hidden h-5 w-px sm:inline-block" aria-hidden="true" />

              {(
                [
                  { key: "desktop", label: "คอมพิวเตอร์" },
                  { key: "tablet", label: "แท็บเล็ต (768px)" },
                  { key: "mobile", label: "มือถือ (390px)" },
                ] as const
              ).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setViewport(entry.key)}
                  aria-pressed={viewport === entry.key}
                  className={tabClass(viewport === entry.key)}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            <div className={`bg-bg-subtle flex min-h-0 justify-center overflow-auto rounded-xl p-2 ${previewFullscreen ? "flex-1" : "lg:flex-1"}`}>
              <iframe
                key={`${mode}-${reloadKey}`}
                ref={frameRef}
                onLoad={() => {
                  /* รอบที่ 325: ลิงก์/ฟอร์มในพรีวิวห้ามพา iframe เปลี่ยนหน้า (เฉพาะในหน้าจอหลังบ้าน) */
                  installPreviewNavigationGuard(frameRef.current);
                  postLiveValues();
                  /* เอกสารใหม่เพิ่งโหลด — ส่งซ้ำอีกครั้งหลัง hydration จะได้ไม่พลาด */
                  window.setTimeout(postLiveValues, 300);
                }}
                src={src}
                title={strings.previewTitle}
                className={[
                  "bg-bg shrink-0 rounded-lg border-0 transition-all",
                  previewFullscreen ? "h-full" : "h-[74vh] lg:h-full",
                  viewport === "mobile"
                    ? "w-[390px] max-w-full shadow-md"
                    : viewport === "tablet"
                      ? "w-[768px] max-w-full shadow-md"
                      : "w-full",
                ].join(" ")}
              />
            </div>
          </>
        )}
        </section>
      )}

      {/* ── ขวา: เมนูปรับแต่ง (ลิสต์ส่วนของเว็บ แล้วตัวแก้ของส่วนที่เลือกอยู่ด้านล่าง) ── */}
      <section className={settingsSectionClass}>
        {/*
          หัวแผงตรึงขอบบน (รอบที่ 318–319) — เลื่อนแก้ฟอร์มยาว ๆ แล้วยังสลับ "แถบเมนู/ป้ายประกาศ/ท้ายเว็บ" ได้ทันที
          ⚠️ ใช้ `top-0` + พื้นหลังทึบ เพื่อไม่ให้เนื้อหาที่เลื่อนผ่านมามองทะลุ
          ⚠️ บนจอใหญ่แผงนี้เป็น scroll container ของตัวเอง (split view) ⇒ sticky เกาะขอบบนของแผง
        */}
        <div className="bg-surface border-line sticky top-0 z-10 -mx-3 -mt-3 flex flex-col gap-2 rounded-t-2xl border-b px-3 pt-3 pb-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-fg text-sm font-semibold">{strings.partsLabel}</h2>
            {previewHidden ? (
              <button
                type="button"
                onClick={showPreview}
                className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring shrink-0 rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                {strings.showPreview}
              </button>
            ) : null}
          </div>

          {/* ลิสต์ส่วนของเว็บ — กดเลือกแล้วตัวแก้ขึ้นด้านล่าง (แบบเดียวกับ "เลเยอร์" ของหน้าสร้างหน้าเว็บ) */}
          <div className="flex flex-col gap-1">
            {partTabs.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => selectPart(entry.key)}
                aria-current={part === entry.key ? "true" : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border p-2 text-left text-xs font-semibold focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none ${
                  part === entry.key ? "border-brand-red bg-surface-raised text-fg" : "border-line text-fg hover:bg-surface-raised"
                }`}
              >
                <span className="break-words">{entry.label}</span>
                <span aria-hidden="true" className="text-fg-muted text-[11px]">
                  {part === entry.key ? "▾" : "▸"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="border-line min-w-0 border-t pt-2">
          {part === "navbar" ? navbarEditor : null}
          {part === "notice" ? noticeEditor : null}
          {part === "theme" ? themeEditor : null}
          {part === "footer" ? footerEditor : null}
        </div>
      </section>

    </div>
  );
}
