"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

/**
 * ตารางเลือกภาพจากคลัง (เห็นรูปจริง ไม่ใช่ชื่อไฟล์) — ตัวกลางที่ใช้ร่วมกัน (รอบที่ 299)
 *
 * แยกออกมาจาก `NewsImagePicker` เดิม (รอบที่ 125) เพราะทั้งจอข่าวและจอเมนูอาหารต้องใช้แบบเดียวกัน
 * ⇒ ไม่มีตัวเรนเดอร์ซ้ำสองชุดให้เพี้ยนจากกัน
 */

export type ImageGridItem = {
  readonly id: string;
  readonly filename: string;
  readonly path: string;
};

export function ImageGridPicker({
  library,
  onPick,
  noImages,
}: {
  readonly library: readonly ImageGridItem[];
  readonly onPick: (mediaId: string) => void;
  /** ข้อความเมื่อคลังว่าง (มาจากพจนานุกรมของแต่ละพื้นที่) */
  readonly noImages: string;
}) {
  const [preview, setPreview] = useState<ImageGridItem | null>(null);

  useEffect(() => {
    if (preview === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  if (library.length === 0) {
    return <p className="text-fg-muted text-sm">{noImages}</p>;
  }

  return (
    <>
      <ul className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
        {library.map((item) => (
          <li key={item.id} className="relative">
            <button
              type="button"
              onClick={() => onPick(item.id)}
              className="border-line hover:bg-bg-subtle focus-visible:ring-ring block w-full rounded-lg border p-1 text-left focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="bg-bg-subtle block h-20 w-full overflow-hidden rounded">
                <Image
                  src={item.path}
                  alt={item.filename}
                  width={200}
                  height={160}
                  className="h-full w-full object-cover"
                  unoptimized
                />
              </span>
              <span className="text-fg-muted mt-1 block truncate text-xs">{item.filename}</span>
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setPreview(item);
              }}
              aria-label={`ขยายดูภาพ ${item.filename}`}
              title="ขยายดูภาพ"
              className="border-line bg-surface/90 text-fg hover:bg-surface focus-visible:ring-ring absolute top-2 right-2 grid h-6 w-6 place-items-center rounded-md border text-xs shadow-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              ⤢
            </button>
          </li>
        ))}
      </ul>

      {preview === null ? null : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`ตัวอย่างภาพ ${preview.filename}`}
          onClick={() => setPreview(null)}
          className="bg-overlay fixed inset-0 z-[70] flex items-center justify-center p-4"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="border-line bg-surface relative flex max-h-[90vh] w-full max-w-3xl flex-col gap-3 rounded-2xl border p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-fg truncate text-sm font-semibold">{preview.filename}</p>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="ปิดตัวอย่างภาพ"
                className="border-line text-fg hover:bg-bg-subtle focus-visible:ring-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-sm font-bold focus-visible:ring-2 focus-visible:outline-none"
              >
                ✕
              </button>
            </div>

            <div className="bg-bg-subtle flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-xl p-2">
              <Image
                src={preview.path}
                alt={preview.filename}
                width={1200}
                height={900}
                className="h-auto max-h-[68vh] w-auto max-w-full rounded object-contain"
                unoptimized
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="border-line text-fg hover:bg-bg-subtle focus-visible:ring-ring rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                ปิด
              </button>
              <button
                type="button"
                onClick={() => {
                  onPick(preview.id);
                  setPreview(null);
                }}
                className="bg-brand-red text-on-brand focus-visible:ring-ring rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                เลือกภาพนี้
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
