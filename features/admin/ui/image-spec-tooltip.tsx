"use client";

import { useState } from "react";

import { formatImageSpecSummary, IMAGE_SLOT_SPECS, type ImageSlotKey } from "@/lib/media/slot-specs";

/**
 * ไอคอน `i` แสดงสเปครูปภาพ (px, สัดส่วน, ชนิดไฟล์, พื้นหลังโปร่งใส) ข้างช่องอัปโหลดในหลังบ้าน
 *
 * - Hover / Focus / Click เพื่อดูรายละเอียดครบถ้วน
 * - ใช้ color token จาก globals.css เท่านั้น (ผ่าน check:dark)
 */
export function ImageSpecTooltip({ slot }: { readonly slot: ImageSlotKey }) {
  const [open, setOpen] = useState(false);
  const spec = IMAGE_SLOT_SPECS[slot];
  const summary = formatImageSpecSummary(spec);

  return (
    <span className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={summary}
        title={summary}
        className="border-line text-fg-muted hover:text-fg hover:border-line-strong focus-visible:ring-ring inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold leading-none focus-visible:ring-2 focus-visible:outline-none"
      >
        i
      </button>

      {open ? (
        <span
          role="tooltip"
          className="border-line bg-surface text-fg pointer-events-none absolute top-full left-0 z-50 mt-1.5 block w-64 rounded-xl border p-2.5 text-left text-[11px] font-normal leading-snug shadow-lg"
        >
          <span className="block font-semibold text-fg">สเปครูปภาพแนะนำ</span>
          <span className="mt-1 block text-fg-muted">
            ขนาด: <span className="font-semibold text-fg">{spec.dimensions}</span>
          </span>
          <span className="block text-fg-muted">
            สัดส่วน: <span className="font-semibold text-fg">{spec.ratio}</span>
          </span>
          <span className="block text-fg-muted">
            ไฟล์: <span className="font-semibold text-fg">{spec.extensions}</span> (สูงสุด {spec.maxSize})
          </span>
          <span className="block text-fg-muted">การแสดงผล: {spec.fitLabel}</span>
          {spec.transparencyRequired ? (
            <span className="mt-1 block font-semibold text-accent">
              จำเป็นต้องใช้พื้นหลังโปร่งใส (Transparent)
            </span>
          ) : null}
          {spec.note ? <span className="mt-1 block text-fg-muted">{spec.note}</span> : null}
        </span>
      ) : null}
    </span>
  );
}
