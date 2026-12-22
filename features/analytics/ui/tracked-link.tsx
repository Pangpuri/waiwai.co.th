"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trackClick } from "@/lib/analytics/tracking";
import type { ClickEvent } from "@/lib/analytics/model";

export function TrackedLink({
  href,
  event,
  className,
  target,
  rel,
  ariaLabel,
  children,
}: {
  readonly href: string;
  /** `null` = ไม่เก็บสถิติ (เช่น ช่องทางที่อยู่นอก allowlist) แต่ยังเป็นลิงก์ปกติ */
  readonly event: ClickEvent | null;
  readonly className?: string;
  readonly target?: string;
  readonly rel?: string;
  readonly ariaLabel?: string;
  readonly children: ReactNode;
}) {
  const onClick = event === null ? undefined : () => trackClick(event);
  const external = /^https?:\/\//i.test(href.trim());

  /* ลิงก์ภายนอกใช้ <a> ตรง ๆ (ไม่ผ่าน next/link) — เปิดแท็บใหม่/ส่ง beacon ได้ตามปกติ */
  if (external) {
    return (
      <a
        href={href}
        target={target}
        rel={rel}
        aria-label={ariaLabel}
        className={className}
        onClick={onClick}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className} target={target} rel={rel} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </Link>
  );
}
