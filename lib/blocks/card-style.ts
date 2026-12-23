/**
 * สีพื้นของการ์ดในบล็อก "การ์ด" (รอบ 432)
 *
 * - `auto` = พื้นการ์ดตามธีม (`.block-theme-card`) — ค่าเริ่มต้น
 * - `palette-1` … `palette-6` = ใช้ช่องสีของธีมเว็บผ่าน `.site-theme-palette-N`
 *   (มี override ใน `.dark` ให้เป็นเฉดเข้มของธีมนั้นอยู่แล้ว ⇒ ตัวอักษรยังอ่านได้ในโหมดมืด)
 */

import { THEME_PALETTE_SLOTS, isThemePaletteSlot } from "@/lib/chrome/theme";
import type { BlockCardBackground } from "@/lib/blocks/types";

export const BLOCK_CARD_BACKGROUNDS = ["auto", ...THEME_PALETTE_SLOTS] as const satisfies readonly BlockCardBackground[];

export function isBlockCardBackground(value: unknown): value is BlockCardBackground {
  return value === "auto" || isThemePaletteSlot(value);
}

export function blockCardBackgroundClass(background: BlockCardBackground | null | undefined): string {
  if (background === undefined || background === null || background === "auto") return "block-theme-card";
  return `site-theme-${background}`;
}
