"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  clearRevisionHistoryAction,
  compareRevisionAction,
  migrateBlocksAction,
  publishAction,
  restoreRevisionAction,
  saveDraftAction,
  schedulePublishAction,
} from "@/app/admin/builder/actions";
import { deletePresetAction, savePresetAction } from "@/app/admin/builder/preset-actions";
import { uploadImageAction } from "@/app/admin/media/actions";
import { INITIAL_BUILDER_STATE, type BuilderConflict, type BuilderState } from "@/features/admin/builder-state";
import { INITIAL_SCHEDULE_STATE, type ScheduleProblem } from "@/features/admin/schedule-state";
import { INITIAL_UPLOAD_STATE } from "@/features/admin/upload-state";
import { AdminToast } from "@/features/admin/ui/admin-toast";
import { ColorSwatchSelect } from "@/features/admin/ui/color-swatch-select";
import { useAdminSiteTheme } from "@/features/admin/ui/site-theme-provider";
import { DocumentDiffView, diffSummaryLine } from "@/features/admin/ui/document-diff-view";
import { ImageDrop } from "@/features/admin/ui/image-drop";
import { FeaturedProductPicker } from "@/features/admin/ui/featured-product-picker";
import { BlockLayerList } from "@/features/admin/ui/block-layer-list";
import { installPreviewNavigationGuard } from "@/features/admin/ui/preview-navigation";
import {
  DROP_IMAGE_MESSAGE,
  NAVBAR_MESSAGE,
  NAVBAR_SELECT_ID,
  NOTICE_SELECT_ID,
  PREVIEW_MESSAGE,
  PREVIEW_SCROLL_MESSAGE,
  SELECT_MESSAGE,
  THEME_MESSAGE,
} from "@/features/blocks/ui/preview-frame";
import { scrollTargetFor, scrollableAncestorOf } from "@/features/admin/ui/preview-scroll";
import { AUTOSAVE_DELAY_MS, decideAutosave, needsLeaveWarning, shortTimeOf } from "@/lib/blocks/autosave";
import { documentDiff } from "@/lib/blocks/diff";
import { formatBangkokDate, formatBangkokStamp } from "@/lib/format";
import { HISTORY_PANEL_LIMIT, MAX_PAGE_REVISIONS, PRUNE_HISTORY_CONFIRM_VALUE } from "@/lib/blocks/revision-plan";
import { MAX_HERO_SLIDES } from "@/lib/blocks/types";
import { CONTENT_PREVIEW_PART } from "@/lib/chrome/workspace-url";
import {
  HERO_FOCUS_PRESETS,
  HERO_ZOOM_PRESETS,
  heroFocusPresetId,
} from "@/lib/blocks/hero-slides";
import {
  addCard,
  addColumn,
  addGalleryItem,
  addHeroSlide,
  addMarketplaceLink,
  addRecipeItem,
  addRosterMember,
  addTableColumn,
  addTableRow,
  canAddCard,
  canAddGalleryItem,
  canAddMarketplaceLink,
  moveHeroSlide,
  removeHeroSlide,
  setHeroSlideFocus,
  setHeroSlideImage,
  setHeroSlideZoom,
  canAddRecipeItem,
  canAddRosterMember,
  canAddTableColumn,
  canAddTableRow,
  canRemoveColumn,
  canRemoveTableColumn,
  duplicateBlock,
  insertBlockAt,
  insertPresetBlock,
  moveBlock,
  moveBlockToLocation,
  moveCardTo,
  moveRecipeItem,
  removeBlock,
  removeBlockWithUndo,
  restoreRemovedBlock,
  type RemovedBlock,
  removeCard,
  removeColumn,
  removeGalleryItem,
  removeMarketplaceLink,
  removeRecipeItem,
  removeRosterMember,
  removeTableColumn,
  removeTableRow,
  replaceBlockWithPreset,
  seedMarketplaceItems,
  setBlockChoice,
  setBlockImage,
  setBlockString,
  setBlockStyle,
  setBlockVisibility,
  setBlockText,
  setCardBackground,
  setCardImage,
  setCardMapSrc,
  setCardString,
  setCardText,
  setColumnWidth,
  setGalleryItemCaption,
  setGalleryItemImage,
  setMarketplaceCardTone,
  setMarketplaceLinkBrand,
  setMarketplaceLinkHref,
  setMarketplaceLinkLabel,
  setMarketplaceLinkLogo,
  setProductShowcaseOptions,
  setRecipeShowcaseOptions,
  setNewsShowcaseOptions,
  setPageLayout,
  setRecipeColumns,
  setRecipeItemImage,
  setRecipeItemText,
  setRosterColumns,
  setRosterMemberImage,
  setRosterMemberText,
  setTableCellText,
  setTableColumnText,
  setTableFirstColumnHeader,
} from "@/lib/blocks/edit";
import { isBlockCardBackground } from "@/lib/blocks/card-style";
import { isUnresolvedConflict, latestVersionOf } from "@/lib/blocks/version";
import {
  marketplaceCardTextSurface,
  marketplaceCardToneChoices,
  type MarketplaceCardTone,
} from "@/lib/blocks/marketplace-links";
import { blockBackgroundChoices, LAYOUT_CHOICES, STYLE_CHOICES, textSurfaceForBlockBackground } from "@/lib/blocks/style";
import {
  isThemeTextColor,
  isThemeTextSize,
  paletteValueForSelection,
  safeThemeTextColor,
  themePaletteOptions,
  themeTextColorOptions,
  THEME_TEXT_SIZES,
} from "@/lib/chrome/theme";
import type { BlockPreset } from "@/lib/blocks/presets";
import type { StoredVersionSummary } from "@/lib/blocks/migrate";
import {
  BLOCK_CATALOG,
  BLOCK_SCHEMA_VERSION,
  MAX_BLOCKS_PER_COLUMN,
  MAX_CARDS,
  MAX_COLUMNS,
  MAX_GALLERY_ITEMS,
  MAX_MARKETPLACE_LINKS,
  MAX_RECIPE_ITEMS,
  MAX_ROSTER_MEMBERS,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  countBlocks,
  isRowBlock,
  layoutOf,
  walkBlocks,
  type Block,
  type BlockBackground,
  type BlockColumnWidth,
  type BlockDocument,
  type BlockLocation,
  type BlockType,
  type PageLayout,
} from "@/lib/blocks/types";
import {
  isProductShowcaseCardBackground,
  type ProductShowcaseCategoryChoice,
  type ProductShowcaseProductChoice,
} from "@/lib/blocks/product-showcase";
import { documentErrorsOf, documentWarningsOf, missingEnglishCount, validateDocument } from "@/lib/blocks/validate";
import { fillTemplate } from "@/lib/i18n/template";
import { TemplateCoverageNote, type TemplateCoverage } from "@/features/admin/ui/template-coverage-note";
import type { Messages } from "@/lib/i18n/messages/th";

/**
 * หน้าจอสร้างหน้าเว็บ (บล็อกอิสระ) — Client Component
 *
 * 3 คอลัมน์: เลเยอร์ (ซ้าย) · พรีวิว 1:1 (กลาง) · ตั้งค่าบล็อก (ขวา)
 * - พรีวิวใช้ `BlockDocumentView` ตัวเดียวกับหน้าเว็บจริง ⇒ สิ่งที่เห็น = สิ่งที่จะได้ (ไม่ใช่ภาพจำลอง)
 * - ตรวจเนื้อหาแบบสด ๆ ด้วย validator ตัวเดียวกับที่ใช้ตอนบันทึก (error หยุด · warning เตือน)
 * - ทุกปุ่มที่ไม่ใช่ "บันทึก/เผยแพร่" ต้อง `type="button"` ไม่งั้นจะกลายเป็นปุ่มส่งฟอร์ม
 */

type Revision = {
  readonly revision: number;
  readonly note: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
  readonly blockCount: number;
};

/** สัญลักษณ์ของปุ่มเลือกจุดโฟกัส 9 จุด (คีย์ตรงกับ HERO_FOCUS_PRESETS) — เป็นสัญลักษณ์ ไม่ใช่ข้อความ จึงไม่ต้องแปล */
const HERO_FOCUS_GLYPHS: Readonly<Record<string, string>> = {
  "top-left": "↖",
  top: "↑",
  "top-right": "↗",
  left: "←",
  center: "•",
  right: "→",
  "bottom-left": "↙",
  bottom: "↓",
  "bottom-right": "↘",
};

type PreviewMode = "draft" | "published" | "live";

type Props = {
  readonly page: string;
  /**
   * ที่อยู่ของหน้าเว็บจริงของหน้านี้ (ใช้ในโหมดพรีวิว "หน้าเว็บจริง")
   * S2 (รอบที่ 82): เดิมตรึงเป็น `/th` ⇒ พรีวิวโหมดนี้แสดง "หน้าแรก" เสมอ แม้แก้หน้าอื่นอยู่
   *
   * ⚠️ **ไม่บังคับ** (บทเรียนเดิม: prop บังคับเคยทำให้ build พังเมื่อมีหน้าจอลืมส่ง)
   *    ถ้าไม่ส่ง = ใช้ `/th` (หน้าแรก) เป็นค่าถอย ⇒ หน้าจอใหม่ยังเปิดได้ ไม่ล้มทั้ง build
   *    · หน้าจอที่อยากได้พรีวิวถูกหน้า **ควรส่งค่ามา** (`previewLiveSrc={localePath("th", pathForPage(page))}`)
   */
  readonly previewLiveSrc?: string;
  /**
   * หน้านี้ "กดเผยแพร่ = ขึ้นเว็บทันที" หรือไม่ (มติเจ้าของ 2026-10-09 · รอบที่ 240)
   * - **ไม่บังคับ**: ไม่ส่ง = ถือว่าเป็นหน้าแบบ "บันทึกไว้ก่อน" (ไม่ขึ้นเว็บ)
   * - ใช้แสดงคำใบ้ใต้ปุ่มเผยแพร่ให้ตรงกับสิ่งที่จะเกิดขึ้นจริง (ไม่ให้จอโกหก)
   */
  readonly publishLive?: boolean;
  /**
   * กำหนดเวลาเผยแพร่ที่ตั้งไว้ (X2.7 ส่วนที่ 1)
   * - **ไม่บังคับ**: `undefined` = หน้าจอไม่ได้ส่งค่า ⇒ ไม่แสดงแผงตั้งเวลาเลย
   * - `null` = ส่งค่าแล้วแต่ยังไม่ได้ตั้ง (แสดงแผง + ช่องให้ตั้ง)
   */
  readonly schedule?: { readonly at: string; readonly by: string | null } | null;
  /**
   * คำเตือน "ส่วนที่เทมเพลตไม่ครอบคลุม" (S2 รอบที่ 83) — ข้อความแปลแล้วจากฝั่งเซิร์ฟเวอร์
   * ⚠️ **ไม่บังคับ** (prop บังคับเคยทำให้ build พัง) — ไม่ส่ง = ไม่แสดงคำเตือน
   */
  readonly coverage?: TemplateCoverage;
  /** เนื้อหาเพิ่มเติมในแผงขวา (ใช้เสียบ "ป้ายประกาศเข้าเว็บ" ให้แก้ได้จากหน้านี้เลย) */
  /** ตัวแก้ "แถบเมนู (navbar)" — ส่วนกลางของเว็บ (ผู้ใช้สั่ง รอบที่ 53) */
  /** พรีเซ็ตที่บันทึกไว้ (โหลดจากฐานข้อมูลที่หน้าจอ server) */
  readonly presets?: readonly BlockPreset[];
  readonly initialDraft: BlockDocument;
  readonly draftUpdatedAt: string | null;
  /** optimistic concurrency token ของฉบับร่างที่โหลดมา (รอบที่ 323) */
  readonly draftVersion: string | null;
  readonly publishedAt: string | null;
  readonly revisions: readonly Revision[];
  /** ผลของการกด "ล้างประวัติ" ที่ Server Action ส่งกลับมา (?history=…) — รอบที่ 249 */
  readonly historyNotice?: string | null;
  /**
   * รุ่นรูปทรงของ "ข้อมูลที่เก็บไว้" ในฐานข้อมูล (X1.1)
   * ใช้เตือน + เปิดปุ่ม "ย้ายเป็นรุ่นปัจจุบัน" · ไม่บังคับ เพื่อกันหน้าจออื่นที่ยังไม่ส่งค่า
   */
  readonly storedVersions?: {
    readonly draft: StoredVersionSummary | null;
    readonly published: StoredVersionSummary | null;
  };
  /**
   * ตัวเลือกสินค้าจริงสำหรับ "สินค้าแนะนำ" (2026-11-12)
   * — Server Component โหลดจาก DB แล้วส่งมา (รวมเพดานต่อหมวดจากค่ากลาง)
   * ⚠️ ต้องส่งเสมอ: ค่าพวกนี้เป็นข้อมูลจริง ไม่มีค่าเริ่มต้นที่ถูกต้องให้เดา
   */
  readonly productShowcaseChoices: {
    readonly categories: readonly ProductShowcaseCategoryChoice[];
    readonly products: readonly ProductShowcaseProductChoice[];
    /** เพดานจำนวนสินค้าที่เลือกได้ต่อหมวด (`MAX_FEATURED_PER_CATEGORY`) */
    readonly maxPerCategory: number;
  };
  readonly strings: Messages["admin"];
};

/**
 * ขนาดจริงของพรีวิว (พิกเซล) + ย่อด้วย CSS transform ให้พอดีช่อง
 *
 * ⚠️ บทเรียน 2026-10-02: เดิมตั้งความกว้าง iframe เป็น `w-full` ตามช่องในหลังบ้าน (~650px)
 * ⇒ **เว็บจริงเข้าเลย์เอาต์แท็บเล็ต** เพราะ viewport ของ iframe แคบจริง (ไม่ใช่แค่ "ดูเล็ก")
 * ⇒ ต้องเรนเดอร์ iframe ที่ความกว้างจริงของจอ แล้วย่อทั้งภาพด้วย `scale()` (เหมือนซูมออกในเบราว์เซอร์)
 *    ภาพที่ได้จึงเป็น "เลย์เอาต์จอใหญ่จริง" แค่ย่อส่วน · และมีปุ่มเต็มหน้าจอให้ดูขนาด 100%
 */
/**
 * ลากการ์ดในบล็อกการ์ด — ชนิดข้อมูลที่ส่งผ่าน `dataTransfer`
 * ⚠️ บทเรียน: **ต้องเรียก `dataTransfer.setData()` ใน `dragstart`** ไม่งั้น Firefox จะไม่เริ่มลากเลย
 *    และอ่านค่าตอน `drop` จาก `dataTransfer` เอง ⇒ ไม่ต้องใช้ ref (กันลำดับ `dragend` มาก่อน `drop` ด้วย)
 * (ลาก "บล็อก" ย้ายไปอยู่ใน `block-layer-list.tsx` แล้ว เพราะการวางต้องเลือกภาชนะได้ด้วย)
 */
const DRAG_CARD_MIME = "application/x-waiwai-card";
/** ลากการ์ดเมนู (บล็อก `recipeCards`) สลับลำดับ — คนละชนิดกับการ์ดปกติ จึงไม่หลุดไปหากัน */
const DRAG_RECIPE_MIME = "application/x-waiwai-recipe";
/** ระยะเวลาที่ปุ่ม "เลิกทำ" การลบบล็อกยังอยู่ (รอบที่ 323) */
const DELETE_UNDO_MS = 8000;

const PREVIEW_SIZES = [
  { key: "wide", width: 1920, height: 1080, labelKey: "widthWide" },
  { key: "desktop", width: 1440, height: 900, labelKey: "widthDesktop" },
  { key: "tablet", width: 834, height: 1112, labelKey: "widthTablet" },
  { key: "mobile", width: 390, height: 844, labelKey: "widthMobile" },
] as const;

type PreviewSizeKey = (typeof PREVIEW_SIZES)[number]["key"];

function issueLabel(strings: Messages["admin"], code: string): string {
  const labels = strings.issueLabels as Readonly<Record<string, string>>;
  return labels[code] ?? code;
}

/** เวลาของกำหนดเผยแพร่บนหน้าจอ — เวลาไทย (Asia/Bangkok) รูปแบบเดียวกับเวลาอื่นของหลังบ้าน */
function scheduleStamp(iso: string): string {
  return formatBangkokStamp(iso);
}

/**
 * แปลงรหัสเหตุผลที่ตั้งกำหนดเวลาไม่ได้ → ข้อความจากพจนานุกรม
 * ⚠️ `switch` แบบ exhaustive ⇒ เพิ่มรหัสใน `features/admin/schedule-state.ts` แล้วลืมแปล = compile error
 */
function scheduleProblemLabel(strings: Messages["admin"], problem: ScheduleProblem | null): string {
  switch (problem) {
    case "missing":
      return strings.scheduleProblemMissingTime;
    case "invalid":
      return strings.scheduleProblemInvalid;
    case "past":
      return strings.scheduleProblemPast;
    case "too-far":
      return strings.scheduleProblemTooFar;
    case "missing-page":
      return strings.scheduleProblemPage;
    case "content":
      return strings.scheduleProblemContent;
    case "empty":
      return strings.scheduleProblemEmpty;
    case "conflict":
      return strings.scheduleProblemConflict;
    case "server":
    case null:
      return strings.scheduleProblemServer;
  }
}

function SubmitButton({
  label,
  pendingLabel,
  tone,
  disabled = false,
}: {
  readonly label: string;
  readonly pendingLabel: string;
  readonly tone: "brand" | "outline";
  readonly disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const className =
    tone === "brand"
      ? "bg-brand-red text-on-brand focus-visible:ring-ring rounded-xl px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
      : "border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-xl border px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60";

  return (
    <button type="submit" disabled={pending || disabled} className={className}>
      {pending ? pendingLabel : label}
    </button>
  );
}

function TinyButton({
  label,
  onClick,
  disabled = false,
  active = false,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  /** true = ตัวเลือกที่กำลังใช้อยู่ (ตีกรอบแดง) */
  readonly active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "border-brand-red bg-surface-raised text-fg" : "border-line text-fg hover:bg-surface-raised"
      }`}
    >
      {label}
    </button>
  );
}

function TextPair({
  label,
  value,
  onChange,
  multiline = false,
  idBase,
  highlight = false,
}: {
  readonly label: string;
  readonly value: { th: string; en: string };
  readonly onChange: (language: "th" | "en", next: string) => void;
  readonly multiline?: boolean;
  readonly idBase: string;
  /** true = เพิ่งถูกคลิกจากพรีวิว → ตีกรอบให้เห็นว่ากำลังแก้ช่องนี้ */
  readonly highlight?: boolean;
}) {
  const fieldClass = `border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none ${
    highlight ? "ring-brand-red ring-2" : ""
  }`;

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-fg text-sm font-medium">{label}</p>
      <div className="grid gap-1.5">
        <label htmlFor={`${idBase}-th`} className="text-fg-muted text-xs">
          TH
        </label>
        {multiline ? (
          <textarea id={`${idBase}-th`} rows={3} value={value.th} onChange={(event) => onChange("th", event.target.value)} className={fieldClass} />
        ) : (
          <input id={`${idBase}-th`} type="text" value={value.th} onChange={(event) => onChange("th", event.target.value)} className={fieldClass} />
        )}
        <label htmlFor={`${idBase}-en`} className="text-fg-muted text-xs">
          EN
        </label>
        {multiline ? (
          <textarea id={`${idBase}-en`} rows={3} value={value.en} onChange={(event) => onChange("en", event.target.value)} className={fieldClass} />
        ) : (
          <input id={`${idBase}-en`} type="text" value={value.en} onChange={(event) => onChange("en", event.target.value)} className={fieldClass} />
        )}
      </div>
    </div>
  );
}

function SingleField({
  label,
  value,
  onChange,
  idBase,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly idBase: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={idBase} className="text-fg-muted text-xs">
        {label}
      </label>
      <input
        id={idBase}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
  idBase,
}: {
  readonly label: string;
  readonly value: string | number;
  readonly options: readonly { readonly value: string | number; readonly label: string }[];
  readonly onChange: (next: string) => void;
  readonly idBase: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={idBase} className="text-fg-muted text-xs">
        {label}
      </label>
      <select
        id={idBase}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
        className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
      >
        {options.map((option) => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatusPanel({ state, strings }: { readonly state: BuilderState; readonly strings: Messages["admin"] }) {
  if (state.status === "idle") return null;

  const failed = state.status === "invalid" || state.status === "failed" || state.status === "conflict";
  const migratedDraft = state.migrated?.draft ?? 0;
  const migratedPublished = state.migrated?.published ?? 0;
  const message =
    state.status === "draft-saved"
      ? strings.savedDraft
      : state.status === "published"
        ? fillTemplate(strings.publishedOk, { revision: state.revision ?? 1 })
        : state.status === "restored"
          ? strings.restoredOk
          : state.status === "migrated"
            ? migratedDraft + migratedPublished === 0
              ? strings.migratedNone
              : fillTemplate(strings.migratedOk, { draft: migratedDraft, published: migratedPublished })
            : state.status === "invalid"
              ? strings.errorTitle
              : state.status === "conflict"
                ? strings.draftConflictTitle
                : strings.dbMissingShort;

  /* ผลการทำให้หน้าเว็บสดใหม่หลังเผยแพร่ (S1 เดิม + X1.7) — บอกตรง ๆ ว่าเกิดอะไรขึ้นหลังกดเผยแพร่ */
  const rebuildMessage =
    state.rebuild === undefined
      ? null
      : state.rebuild === "isr"
        ? strings.rebuildIsr
        : state.rebuild === "hook-triggered"
          ? strings.rebuildHook
          : state.rebuild === "command-ok"
            ? strings.rebuildCommand
            : state.rebuild === "manual"
              ? strings.rebuildManual
              : `${strings.rebuildFailed}${state.rebuildDetail === null || state.rebuildDetail === undefined ? "" : ` · ${state.rebuildDetail}`}`;

  return (
    <section
      role="status"
      className={`flex flex-col gap-1 rounded-xl border p-3 text-sm ${failed ? "border-brand-red bg-surface" : "border-line bg-surface-raised"}`}
    >
      <AdminToast message={message} tone={failed ? "error" : "success"} trigger={state} />
      <p className="text-fg font-semibold">{message}</p>
      {/*
        รอบที่ 239/240: บอกให้ตรงว่าหน้าเว็บเปลี่ยนหรือยัง (ห้ามเงียบ — เคสจริง "กดเผยแพร่แล้วไม่ติด")
        · ขึ้นเว็บแล้ว (หน้าแรก) → บรรทัดปกติ
        · ยังไม่ขึ้นเว็บ (หน้าอื่นที่ยังไม่เปิด) → บรรทัดสีแดง เพราะผู้ใช้อาจคาดว่าเว็บเปลี่ยน
      */}
      {state.status === "published" && state.live === false ? (
        <p className="text-brand-red text-xs font-semibold" data-published-live="off">
          {strings.publishedSavedOnly}
        </p>
      ) : null}
      {state.status === "published" && state.live === true ? (
        <p className="text-fg-muted text-xs" data-published-live="on">
          {strings.publishedLive}
        </p>
      ) : null}
      {/* กู้คืนแล้วหน้าจอถูกแทนด้วยรุ่นที่กู้คืน (X1.5) — บอกให้ชัดเพื่อไม่ให้สับสนว่า "กดแล้วทำไมไม่เปลี่ยน" */}
      {state.status === "restored" ? <p className="text-fg-muted text-xs">{strings.draftRestoredApplied}</p> : null}
      {rebuildMessage === null ? null : (
        <p className={`text-xs ${state.rebuild === "failed" ? "text-fg font-semibold" : "text-fg-muted"}`}>{rebuildMessage}</p>
      )}
      {state.problems.length > 0 ? (
        <ul className="text-fg-muted list-disc pl-5 text-xs">
          {state.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      {state.errors.length > 0 ? (
        <ul className="text-fg-muted list-disc pl-5 text-xs">
          {state.errors.slice(0, 20).map((issue) => (
            <li key={`${issue.code}-${issue.path}`}>
              {issueLabel(strings, issue.code)} · <span className="font-mono">{issue.path}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function BlockBuilder({
  page,
  previewLiveSrc,
  publishLive = false,
  coverage,
  schedule,
  presets = [],
  initialDraft,
  draftUpdatedAt,
  draftVersion,
  publishedAt,
  revisions,
  historyNotice = null,
  storedVersions,
  productShowcaseChoices,
  strings,
}: Props) {
  const { themeConfig } = useAdminSiteTheme();
  const siteTheme = themeConfig.siteTheme;
  const backgroundChoices = useMemo(() => blockBackgroundChoices(siteTheme), [siteTheme]);
  const marketplaceToneChoices = useMemo(() => marketplaceCardToneChoices(siteTheme), [siteTheme]);
  const showcaseCardBackgroundChoices = useMemo(
    () => [
      {
        value: "auto",
        label: strings.blockShowcaseCardBackgroundAuto,
        swatchClass: "block-theme-card",
      },
      ...themePaletteOptions(siteTheme),
    ],
    [siteTheme, strings.blockShowcaseCardBackgroundAuto],
  );
  const showcaseImageBackgroundChoices = useMemo(
    () => [
      {
        value: "auto",
        label: strings.blockShowcaseCardBackgroundAuto,
        swatchClass: "block-theme-raised",
      },
      ...themePaletteOptions(siteTheme),
    ],
    [siteTheme, strings.blockShowcaseCardBackgroundAuto],
  );
  const [document, setDocument] = useState<BlockDocument>(initialDraft);
  /*
    รอบที่ 233 (บั๊กที่เจ้าของเจอ): เดิม "เลือกบล็อกแรกอัตโนมัติ" ตอนเปิดหน้า
    ⇒ พรีวิวสั่งเลื่อนไปหาบล็อกนั้นตั้งแต่ยังเรนเดอร์ไม่ครบ ⇒ วัดตำแหน่งไม่ได้ ⇒ เด้งไปล่างสุด และดูเหมือนคลิกบล็อกอื่นไม่ทำงาน
    ⇒ เริ่มด้วย "ไม่เลือกอะไร" (ผู้ใช้กดเลือกเองเมื่อต้องการ) — เลื่อนจะเกิดเฉพาะตอนคลิกเท่านั้น
  */
  const [selectedId, setSelectedId] = useState<string>("");
  /*
    รอบที่ 230: ตัวนับการเลือก — คลิกบล็อกเดิมซ้ำต้องส่งข้อความใหม่เข้าพรีวิว เพื่อให้เลื่อนไปหาอีกครั้ง
    (เดิม deps = [document, selectedId] ⇒ ค่าไม่เปลี่ยน = ไม่ส่งอะไร ⇒ ผู้ใช้รู้สึกว่า "คลิกไม่ติด")
  */
  const [selectTick, setSelectTick] = useState(0);
  /**
   * เลเยอร์พับเก็บได้ (รอบที่ 334) — ลดความยาวของแผงขวาเมื่อมีหลายบล็อก
   * ค่าเริ่มต้น = พับ (ผู้ใช้กดเปิดเมื่อต้องการเลือก/ย้าย/เพิ่มบล็อก)
   */
  const [layersOpen, setLayersOpen] = useState(false);
  /** การ์ดที่กำลังแก้ (ลำดับในบล็อก) — null = ดูภาพรวมของบล็อก */
  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  /** บล็อกที่เพิ่งลบ + เวลาหมดอายุของปุ่ม "เลิกทำ" (รอบที่ 323) */
  const [undoRemoval, setUndoRemoval] = useState<{ readonly removal: RemovedBlock; readonly expiresAt: number } | null>(null);
  const [undoProblem, setUndoProblem] = useState(false);
  /** ช่องที่เพิ่งถูกคลิกจากพรีวิว → โฟกัสให้ทันที (ผู้ใช้ไม่ต้องหาเอง) */
  const [focusTarget, setFocusTarget] = useState<{ readonly id: string; readonly key: number } | null>(null);
  const [previewWidth, setPreviewWidth] = useState<PreviewSizeKey>("desktop");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("draft");
  /** เต็มหน้าจอ = ดูพรีวิวขนาดจริง 100% (ไม่ถูกบีบจากช่องในหลังบ้าน) */
  const [fullscreen, setFullscreen] = useState(false);
  /** ขนาดช่องพรีวิวจริง (วัดจาก DOM) → ใช้คำนวณสเกลย่อ */
  const [paneSize, setPaneSize] = useState<{ readonly width: number; readonly height: number }>({ width: 960, height: 720 });
  const [frameKey, setFrameKey] = useState(0);
  const [newBlockType, setNewBlockType] = useState<BlockType>("richText");
  /** ที่วางของบล็อกใหม่ (X1.1): "root" = ต่อท้ายหน้า · "<rowId>:<columnId>" = ต่อท้ายคอลัมน์นั้น */
  const [addTarget, setAddTarget] = useState<string>("root");
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);
  const noticePanelRef = useRef<HTMLDivElement | null>(null);
  /* ลาก-วางสลับตำแหน่ง "การ์ด" ในบล็อกการ์ด (L1) — การลาก "บล็อก" อยู่ใน block-layer-list.tsx */
  const [dragCardIndex, setDragCardIndex] = useState<number | null>(null);
  /**
   * ค่าตั้งแถบเมนูที่กำลังแก้ในแผงขวา (ยังไม่บันทึก) — ส่งต่อเข้า iframe ให้พรีวิวเปลี่ยนทันที
   * `sent = false` = ยังไม่เคยได้ค่าจากหน้าจอแก้ ⇒ ไม่ส่ง (ไม่งั้นจะไปทับหัวเว็บด้วยค่าว่าง)
   */
  const [liveNavbar, setLiveNavbar] = useState<{ readonly sent: boolean; readonly value: unknown }>({ sent: false, value: null });

  const dropTargetRef = useRef<{ readonly blockId: string; readonly cardIndex: number | null } | null>(null);

  /*
    ── บันทึกอัตโนมัติ + งานที่ยังไม่บันทึก (X1.5) ─────────────────────────────
    `savedDocument` = สิ่งที่อยู่ในฐานข้อมูลล่าสุด · เอกสารบนหน้าจอ (`document`) คือสิ่งที่ผู้ใช้เห็น
    ⇒ "ยังไม่บันทึก" = diff ระหว่างสองตัวนี้ (ไม่ใช่ธงที่ตั้งมือ ซึ่งเพี้ยนได้ง่าย)
  */
  const [savedDocument, setSavedDocument] = useState<BlockDocument>(initialDraft);
  const [savedVersion, setSavedVersion] = useState<string | null>(draftVersion);
  const [conflict, setConflict] = useState<BuilderConflict | null>(null);
  const [autosaveEnabled, setAutosaveEnabled] = useState(true);
  const [autosave, setAutosave] = useState<{
    readonly status: "idle" | "saving" | "saved" | "failed" | "conflict";
    readonly at: string | null;
  }>({
    status: "idle",
    at: null,
  });
  /**
   * ผลการเทียบที่ผู้ใช้ "ปิด" แล้ว — เก็บเป็นค่า ไม่ใช่ธงเปิด/ปิด
   * ⇒ เปิด/ปิดคำนวณจากการเรนเดอร์ (ไม่ต้อง setState ใน effect ซึ่ง lint ห้ามและทำให้เรนเดอร์ซ้อน)
   */
  const [closedCompare, setClosedCompare] = useState<BuilderState | null>(null);
  /** เอกสารที่ "ส่งไปบันทึก" ตอนกดปุ่มเอง — ใช้เป็นค่าที่บันทึกจริงเมื่อ action ตอบกลับ */
  const pendingSaveRef = useRef<BlockDocument | null>(null);
  const savingRef = useRef(false);

  /*
    รอบที่ 240: ถอด `useActionState(saveDraftAction)` ของปุ่ม "บันทึกฉบับร่าง" ออก
    (บันทึกอัตโนมัติเรียก `saveDraftAction` ตรง ๆ อยู่แล้ว ⇒ ไม่มีทางพิเศษที่สอง)
  */
  const [publishState, publishActionState] = useActionState(publishAction, INITIAL_BUILDER_STATE);
  const [restoreState, restoreAction] = useActionState(restoreRevisionAction, INITIAL_BUILDER_STATE);
  const [migrateState, migrateAction] = useActionState(migrateBlocksAction, INITIAL_BUILDER_STATE);
  const [compareState, compareAction] = useActionState(compareRevisionAction, INITIAL_BUILDER_STATE);
  const [uploadState, uploadAction] = useActionState(uploadImageAction, INITIAL_UPLOAD_STATE);
  /* ตั้งเวลาเผยแพร่ (X2.7) — ฟอร์มเดียวรองรับ "ตั้ง" กับ "ยกเลิก" ผ่านฟิลด์ intent */
  const [scheduleState, scheduleAction] = useActionState(schedulePublishAction, INITIAL_SCHEDULE_STATE);
  /** ค่าในช่อง `datetime-local` (เวลาท้องถิ่นของผู้ใช้) — ว่าง = ยังไม่เลือก */
  const [scheduleInput, setScheduleInput] = useState("");

  /*
    version ล่าสุดที่เซิร์ฟเวอร์ยืนยันแล้ว (รอบที่ 323) — เลือกค่ามากสุดจากทุก action
    ⇒ autosave หลังตั้งกำหนดเวลา/กู้คืน/เผยแพร่ ไม่ใช้ token เก่าจนเกิด conflict ปลอม
  */
  const effectiveVersion = latestVersionOf([
    savedVersion,
    scheduleState.draftVersion,
    publishState.draftVersion,
    restoreState.draftVersion,
    migrateState.draftVersion,
  ]);
  /*
    conflict ที่แสดง = conflict จาก autosave ก่อน · ถ้าไม่มีจึงดูผลของ publish
    ⚠️ หลังกด "บันทึกทับ" สำเร็จ `useActionState` ยังจำสถานะ conflict เดิม
    ⇒ ต้องเทียบ version: ถ้าในเครื่องใหม่กว่าฝั่งที่ชนแล้ว = ถือว่าจบ ไม่ต้องค้างแบนเนอร์
  */
  const publishConflict =
    publishState.status === "conflict"
      ? (publishState.conflict ?? { version: null, updatedAt: null, updatedBy: null })
      : null;
  const activeConflict = conflict ?? (isUnresolvedConflict(publishConflict, effectiveVersion) ? publishConflict : null);
  /*
    conflict ของ publish มีแบนเนอร์เฉพาะด้านบนแล้ว
    ⇒ ไม่ต้องให้ StatusPanel พูดซ้ำ (และต้องหายหลังกดบันทึกทับ แม้ action state เดิมยังเป็น conflict)
  */
  const publishStateForDisplay: BuilderState =
    publishState.status === "conflict" ? { ...publishState, status: "idle" as const } : publishState;
  const emptyDocument = document.blocks.length === 0;

  /*
    กำหนดเวลาที่จะแสดง = ผลของ action ล่าสุด (ถ้ามี) · ไม่งั้นใช้ค่าที่อ่านจากฐานข้อมูล
    คำนวณตอนเรนเดอร์ (ไม่ใช้ effect) ⇒ ไม่มี setState ซ้อน และไม่ต้องเถียงว่า action ไหนใหม่กว่า
  */
  const currentSchedule =
    scheduleState.status === "scheduled" && scheduleState.at !== null
      ? { at: scheduleState.at, by: scheduleState.by }
      : scheduleState.status === "cleared"
        ? null
        : (schedule ?? null);

  /*
    พรีวิวโหลดจาก "เส้นทางฝั่งเว็บจริง" จึงได้ฟอนต์/ธีม/ความกว้างเหมือนหน้าจริง
    รอบที่ 182 (ฟีดแบ็กเจ้าของ): *"จัดการหน้าแรกไม่ต้องโชว์ที่มาจากส่วนกลาง … แถบเมนู footer ไม่ต้องโชว์"*
    ⇒ โหมดฉบับร่าง/เผยแพร่ ใช้ `parts=content` = เห็นเฉพาะ **เนื้อหาของหน้านี้** (ตัดแถบเมนู/ท้ายเว็บ/ป้ายประกาศ)
      เพื่อให้จัดลำดับเลเยอร์ได้ง่าย · ส่วนกลางไปแก้ที่แท็บ "ส่วนกลางของเว็บ" (`/admin/builder/chrome`)
    ⚠️ โหมด "หน้าเว็บจริง" (`previewLiveSrc` = หน้าเว็บสาธารณะ) **ยังเห็นส่วนกลางครบ** — นั่นคือความหมายของโหมดนี้
       (ใช้เทียบว่าของจริงหน้าตาเป็นอย่างไรเมื่อมีเมนู/ท้ายเว็บล้อมอยู่)
    ⚠️ หน้านี้ยังเรนเดอร์ **เอกสารฉบับร่าง** ⇒ สิ่งที่เห็น = สิ่งที่จะบันทึก (ไม่ดึงข้อมูลหน้าเว็บจริง)
  */
  const previewSrc =
    previewMode === "live"
      ? (previewLiveSrc ?? "/th")
      : `/th/preview/${page}?mode=${previewMode}&parts=${CONTENT_PREVIEW_PART}`;

  /** ส่งฉบับร่างที่กำลังแก้เข้าพรีวิวทันที (ยังไม่ต้องบันทึก) */
  const postToFrame = useCallback(() => {
    const target = frameRef.current?.contentWindow;
    if (target === null || target === undefined) return;
    target.postMessage(
      { type: PREVIEW_MESSAGE, document, selectedId, selectTick },
      window.location.origin,
    );
  }, [document, selectedId, selectTick]);

  /**
   * หลัง iframe โหลดเสร็จ: ติดตัวดักลิงก์/ฟอร์ม **(เฉพาะในพรีวิว)** แล้วส่งฉบับร่างเข้าไป
   *
   * ⚠️ รอบที่ 325 (ฟีดแบ็กเจ้าของ): ลิงก์ในพรีวิวเคยพา iframe เปลี่ยนหน้าเมื่อกดพลาด
   *    ⇒ ติดตัวดักจากหน้าต่างแม่ทุกครั้งที่ `load` (เอกสารใหม่ = listener เก่าหายไปพร้อมเอกสาร)
   *    หน้าเว็บสาธารณะไม่ถูกแตะ — ตัวดักมีอยู่เฉพาะใน iframe ของหน้าจอหลังบ้าน
   */
  const applyThemeToFrame = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage(
      { type: THEME_MESSAGE, config: themeConfig },
      window.location.origin,
    );
  }, [themeConfig]);

  const onFrameLoad = useCallback(() => {
    installPreviewNavigationGuard(frameRef.current);
    postToFrame();
    applyThemeToFrame();
  }, [applyThemeToFrame, postToFrame]);

  useEffect(() => {
    applyThemeToFrame();
  }, [applyThemeToFrame, frameKey, previewMode]);

  /*
    ⚠️ `onLoad` อย่างเดียวไม่พอ: iframe อาจโหลดเสร็จ **ก่อน** React hydrate หน้าจอแม่
    ⇒ เรียกติดตั้งอีกครั้งหลัง mount (และเมื่อสลับโหมด/ขนาด/เต็มจอที่ทำให้ iframe ถูกสร้างใหม่)
    ตัวติดตั้งเป็น idempotent ด้วย WeakSet<Document> — เรียกซ้ำไม่เพิ่ม listener
  */
  useEffect(() => {
    installPreviewNavigationGuard(frameRef.current);
  }, [previewMode, frameKey, fullscreen]);

  /* หน่วง 250ms กันการส่งถี่เกินไปตอนพิมพ์รัว ๆ */
  useEffect(() => {
    if (previewMode !== "draft") return undefined;
    const timer = window.setTimeout(postToFrame, 250);
    return () => window.clearTimeout(timer);
  }, [postToFrame, previewMode, frameKey]);

  /* คลิกในพรีวิว → เลือก "ส่วน/บล็อก/การ์ด" ที่คลิก และโฟกัสช่องแก้ที่ตรงกันทันที */
  useEffect(() => {
    /*
      รอบที่ 231: เลื่อนหน้าจอ "หลังบ้าน" ไปหาบล็อกที่พรีวิวส่งพิกัดมา
      พรีวิวเต็มความสูง + ย่อด้วย scale ⇒ เลื่อนใน iframe ไม่ช่วย · ใช้ "สัดส่วน" ⇒ ไม่ต้องรู้ค่า scale
      ⚠️ ประกาศใน effect (ไม่ใช่ useCallback) ⇒ deps คงที่เป็น [] เสมอ
         (เคยพลาด: ใส่ useCallback ใน deps ⇒ React ฟ้อง "deps เปลี่ยนขนาดระหว่างเรนเดอร์")
    */
    function scrollToBlock(fraction: number) {
      if (!Number.isFinite(fraction)) return;
      const frame = frameRef.current;
      if (frame === null) return;
      const rect = frame.getBoundingClientRect();
      /* รอบที่ 232: หาคอนเทนเนอร์ที่เลื่อนได้จริงก่อน (พรีวิวอาจอยู่ในกล่อง overflow-auto ไม่ใช่ window) */
      const container = scrollableAncestorOf(frame, (node) => window.getComputedStyle(node));
      if (container === null) {
        window.scrollTo({
          top: scrollTargetFor({ frameHeight: rect.height, frameTop: rect.top + window.scrollY, fraction, scrollTop: window.scrollY }),
          behavior: "smooth",
        });
        return;
      }
      container.scrollTo({
        top: scrollTargetFor({
          frameHeight: rect.height,
          frameTop: rect.top - container.getBoundingClientRect().top,
          fraction,
          scrollTop: container.scrollTop,
        }),
        behavior: "smooth",
      });
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (typeof data !== "object" || data === null) return;
      const candidate = data as { type?: unknown; blockId?: unknown; field?: unknown; cardIndex?: unknown };
      /* พรีวิวบอกให้เลื่อนหน้าจอไปหาบล็อกที่เลือก (รอบที่ 231) */
      if (candidate.type === PREVIEW_SCROLL_MESSAGE) {
        scrollToBlock(typeof (data as { fraction?: unknown }).fraction === "number" ? (data as { fraction: number }).fraction : Number.NaN);
        return;
      }
      /* ค่าตั้ง navbar สด ๆ จากแผงขวา (ยังไม่บันทึก) → เก็บไว้ส่งต่อเข้า iframe */
      if (candidate.type === NAVBAR_MESSAGE) {
        setLiveNavbar({ sent: true, value: (data as { config?: unknown }).config ?? null });
        return;
      }

      if (candidate.type !== SELECT_MESSAGE) return;
      if (typeof candidate.blockId !== "string" || candidate.blockId === "") return;

      /* คลิกถูกป้ายประกาศ → โฟกัสเมนูป้ายในแผงขวา (ไม่ใช่การเลือกบล็อก) */
      /* คลิกที่หัวเว็บ/ป้ายประกาศในพรีวิว = ไม่มีอะไรต้องเลือกในหน้านี้ (ย้ายไปหน้าจอ "ส่วนกลางของเว็บ") */
      if (candidate.blockId === NAVBAR_SELECT_ID || candidate.blockId === NOTICE_SELECT_ID) return;

      setSelectedId(candidate.blockId);
      const cardIndex = typeof candidate.cardIndex === "number" ? candidate.cardIndex : null;
      setSelectedCard(cardIndex);

      /* คลิกที่ภาพ → เลื่อนไปที่ช่องภาพ (ไม่มีช่องข้อความให้โฟกัส) */
      if (typeof candidate.field !== "string" || candidate.field === "image") return;

      const id =
        cardIndex === null
          ? `insp-${candidate.blockId}-${candidate.field}-th`
          : `insp-${candidate.blockId}-card-${cardIndex}-${candidate.field}-th`;
      setFocusTarget({ id, key: Date.now() });
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  /* โฟกัส + เลื่อนไปยังช่องที่เพิ่งคลิกในพรีวิว (ให้พิมพ์ต่อได้เลย ไม่ต้องหาเอง) */
  useEffect(() => {
    if (focusTarget === null) return undefined;
    const element = window.document.getElementById(focusTarget.id);
    if (element === null) return undefined;
    element.scrollIntoView({ block: "center", behavior: "smooth" });
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) element.focus();
    const timer = window.setTimeout(() => setFocusTarget(null), 2500);
    return () => window.clearTimeout(timer);
  }, [focusTarget]);

  /* ลากภาพไปวางบนภาพในพรีวิว → อัปโหลด แล้วเปลี่ยนภาพของส่วนนั้นให้เลย */
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data: unknown = event.data;
      if (typeof data !== "object" || data === null) return;
      const candidate = data as { type?: unknown; blockId?: unknown; cardIndex?: unknown; file?: unknown };
      if (candidate.type !== DROP_IMAGE_MESSAGE) return;
      if (typeof candidate.blockId !== "string" || candidate.blockId === "") return;
      if (!(candidate.file instanceof File)) return;

      const target = {
        blockId: candidate.blockId,
        cardIndex: typeof candidate.cardIndex === "number" ? candidate.cardIndex : null,
      };
      dropTargetRef.current = target;
      setSelectedId(target.blockId);
      setSelectedCard(target.cardIndex);

      const body = new FormData();
      body.append("file", candidate.file);
      uploadAction(body);
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [uploadAction]);

  /* อัปโหลดจากการลากวางบนพรีวิวสำเร็จ → ตั้งภาพให้ส่วนที่เป็นเป้า */
  useEffect(() => {
    const target = dropTargetRef.current;
    if (target === null) return;
    if (uploadState.status !== "ok" || uploadState.path === null) return;

    dropTargetRef.current = null;
    const path = uploadState.path;
    const altTh = (uploadState.filename ?? "").replace(/\.[a-z0-9]+$/i, "");

    setDocument((current) => {
      if (target.cardIndex === null) return setBlockImage(current, target.blockId, { path, altTh, altEn: "" });

      /* การ์ดเมนู (recipeCards) มีช่องภาพของตัวเอง — ต้องเลือกฟังก์ชันให้ตรงชนิด ไม่งั้นภาพไปไม่ถึง */
      const cardBlock = walkBlocks(current.blocks).find((node) => node.block.id === target.blockId)?.block ?? null;
      if (cardBlock !== null && cardBlock.type === "recipeCards") {
        return setRecipeItemImage(current, target.blockId, target.cardIndex, { path, altTh, altEn: "" });
      }
      return setCardImage(current, target.blockId, target.cardIndex, { path, altTh, altEn: "" });
    });
  }, [uploadState.status, uploadState.path, uploadState.filename]);

  const payload = JSON.stringify(document);
  const issues = validateDocument(document);
  const errors = documentErrorsOf(issues);
  const warnings = documentWarningsOf(issues);
  const selected = walkBlocks(document.blocks).find((node) => node.block.id === selectedId)?.block ?? null;
  /* สรุป "รุ่นข้อมูลที่เก็บไว้" (X1.1) — นับรวมฉบับร่าง + ฉบับเผยแพร่ */
  const legacyStoredBlocks = (storedVersions?.draft?.legacy ?? 0) + (storedVersions?.published?.legacy ?? 0);
  const storedVersionKeys = new Set([
    ...Object.keys(storedVersions?.draft?.versionCounts ?? {}),
    ...Object.keys(storedVersions?.published?.versionCounts ?? {}),
  ]);
  const legacyVersions = [...storedVersionKeys]
    .map((key) => Number.parseInt(key, 10))
    .filter((version) => Number.isInteger(version) && version < BLOCK_SCHEMA_VERSION);
  const legacyStoredVersion = legacyVersions.length === 0 ? BLOCK_SCHEMA_VERSION : Math.min(...legacyVersions);

  /* ── งานที่ยังไม่บันทึก + นโยบายบันทึกอัตโนมัติ (X1.5) — นับจาก diff จริง ไม่ใช่ธงที่ตั้งมือ ── */
  const unsavedDiff = useMemo(() => documentDiff(savedDocument, document), [savedDocument, document]);
  const unsavedCount = unsavedDiff.summary.total;
  const dirty = unsavedCount > 0;

  const autosaveDecision = decideAutosave({
    enabled: autosaveEnabled,
    dirty,
    errorCount: errors.length,
    saving: autosave.status === "saving",
    conflicted: activeConflict !== null,
  });

  /**
   * บันทึกฉบับร่าง — เรียก **Server Action ตัวเดียวกับปุ่มบันทึก** (ไม่มีทางพิเศษที่สอง)
   * ⇒ สิ่งที่บันทึกอัตโนมัติผ่านการตรวจสิทธิ์/parse/validate ชุดเดียวกันทุกประการ
   *
   * ส่ง version token ไปด้วยทุกครั้ง (รอบที่ 323) · `force = true` ใช้เฉพาะเมื่อผู้ใช้
   * เห็น conflict แล้วกด "บันทึกทับ" เองเท่านั้น
   */
  const persistDocument = useCallback(
    async (force: boolean) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setAutosave({ status: "saving", at: null });

      const snapshot = document;
      const body = new FormData();
      body.append("page", page);
      body.append("payload", JSON.stringify(snapshot));
      body.append("version", effectiveVersion ?? "");
      if (force) body.append("force", "1");

      try {
        const result = await saveDraftAction(INITIAL_BUILDER_STATE, body);
        if (result.status === "draft-saved") {
          setSavedDocument(snapshot);
          setSavedVersion(result.draftVersion ?? effectiveVersion ?? null);
          setConflict(null);
          setAutosave({ status: "saved", at: new Date().toISOString() });
        } else if (result.status === "conflict") {
          setConflict(result.conflict ?? { version: null, updatedAt: null, updatedBy: null });
          setAutosave({ status: "conflict", at: null });
        } else {
          setAutosave({ status: "failed", at: null });
        }
      } catch {
        setAutosave({ status: "failed", at: null });
      } finally {
        savingRef.current = false;
      }
    },
    [document, page, effectiveVersion],
  );

  const runAutosave = useCallback(async () => {
    await persistDocument(false);
  }, [persistDocument]);

  const forceSave = useCallback(async () => {
    await persistDocument(true);
  }, [persistDocument]);

  useEffect(() => {
    if (autosaveDecision !== "schedule") return undefined;
    const timer = window.setTimeout(() => {
      void runAutosave();
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autosaveDecision, runAutosave]);

  /** ปุ่ม "เลิกทำ" หมดอายุเอง — ไม่ค้างตลอดหน้าจอ */
  useEffect(() => {
    if (undoRemoval === null) return undefined;
    const timer = window.setTimeout(() => setUndoRemoval(null), Math.max(0, undoRemoval.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [undoRemoval]);

  /**
   * ซิงก์ "ฉบับที่บันทึกแล้ว" กับสิ่งที่เซิร์ฟเวอร์ทำจริง
   * - **เผยแพร่สำเร็จ** ⇒ ใช้เอกสารที่ส่งไปตอนนั้น (ผู้ใช้อาจพิมพ์ต่อระหว่างรอ)
   *   (บันทึกอัตโนมัติตั้ง `savedDocument` เองอยู่แล้วใน `runAutosave`)
   * - กู้คืนสำเร็จ ⇒ เปลี่ยนเอกสารบนหน้าจอเป็นรุ่นที่กู้คืนทันที
   *   ⚠️ ถ้าไม่ทำ บันทึกอัตโนมัติจะเขียนของเก่าทับรุ่นที่เพิ่งกู้คืน (งานหายเงียบ ๆ)
   */
  useEffect(() => {
    if (publishState.status === "published") {
      const submitted = pendingSaveRef.current;
      if (submitted !== null) {
        setSavedDocument(submitted);
        pendingSaveRef.current = null;
      }
      if (publishState.draftVersion !== undefined && publishState.draftVersion !== null) {
        setSavedVersion(publishState.draftVersion);
      }
      setConflict(null);
      return;
    }

    if (restoreState.status !== "restored") return;
    const restored = restoreState.restoredDocument ?? null;
    if (restored === null) return;

    setDocument(restored);
    setSavedDocument(restored);
    if (restoreState.draftVersion !== undefined && restoreState.draftVersion !== null) {
      setSavedVersion(restoreState.draftVersion);
    }
    setConflict(null);
    setSelectedId(restored.blocks[0]?.id ?? "");
    setSelectedCard(null);
  }, [
    publishState.status,
    publishState.draftVersion,
    restoreState.status,
    restoreState.restoredDocument,
    restoreState.draftVersion,
  ]);

  /** เตือนก่อนออกจากหน้าเมื่อมีงานที่ยังไม่บันทึก (ปิดแท็บ + คลิกลิงก์ในเว็บ) */
  useEffect(() => {
    if (!needsLeaveWarning(dirty)) return undefined;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest("a");
      if (anchor === null || anchor === undefined) return;
      const href = anchor.getAttribute("href") ?? "";
      if (href === "" || href.startsWith("#") || anchor.getAttribute("target") === "_blank") return;

      if (!window.confirm(fillTemplate(strings.draftWarnLeave, { count: unsavedCount }))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    window.document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.document.removeEventListener("click", onClick, true);
    };
  }, [dirty, unsavedCount, strings.draftWarnLeave]);
  /* ── คำนวณขนาด/สเกลของพรีวิว (ห้ามให้ iframe แคบกว่าขนาดจริง ไม่งั้นเว็บเข้าสู่เลย์เอาต์มือถือ/แท็บเล็ต) ── */
  const previewSize = PREVIEW_SIZES.find((entry) => entry.key === previewWidth) ?? PREVIEW_SIZES[1];
  /* ช่องพรีวิวมี padding `p-2` (8px × 2) — ต้องหักออกก่อนคิดสเกล ไม่งั้น iframe กว้างเกินช่อง 16px */
  const PANE_PADDING = 16;
  const paneInnerWidth = Math.max(0, paneSize.width - PANE_PADDING);
  const paneInnerHeight = Math.max(0, paneSize.height - PANE_PADDING);
  const scale = Math.min(1, paneInnerWidth > 0 ? paneInnerWidth / previewSize.width : 1);
  /*
    หน้าเว็บ (iframe) ต้องสูงพอที่จะ **เต็มความสูงช่องพรีวิวหลังย่อ** — ไม่ใช่สูงคงที่ตามขนาดอุปกรณ์
    ⇒ คอลัมน์ตั้งค่ายาวเท่าไร ช่องพรีวิวก็สูงเท่านั้น (เห็นหน้าเว็บมากขึ้น ไม่มีที่ว่างด้านล่าง)
    · อย่างน้อย = ความสูงของอุปกรณ์ที่เลือก (จอเตี้ย/มือถือ ยังเห็นเต็มขนาดเดิม)
    ⚠️ ห้ามให้ความสูง "ช่อง" ขึ้นกับ iframe (ลูปวัดขนาด) — ช่องสูงจาก layout (flex/grid) เท่านั้น
       ตัวเลขนี้ใช้ตั้งความสูง **iframe ภายใน** เท่านั้น และช่องมี `scrollbar-gutter: stable`
       (`.admin-preview-pane`) กันแถบเลื่อนทำให้ความกว้างสลับ
  */
  const renderedHeight = Math.max(previewSize.height, Math.floor(paneInnerHeight / scale));
  const scaledWidth = Math.round(previewSize.width * scale);
  const scaledHeight = Math.round(renderedHeight * scale);
  const scalePercent = Math.round(scale * 100);

  /**
   * วัดขนาดช่องพรีวิวจริง (ใช้คำนวณ "สเกลย่อ" เท่านั้น)
   *
   * ⚠️ บทเรียน รอบที่ 39: ห้ามวัดขนาดแล้วเอาค่าไปตั้งความสูงของ iframe ที่อยู่ในช่องเดียวกัน
   *    (วัด → ตั้ง → วัด วนกันไม่จบ = overflow ลากยาวไม่สิ้นสุด ตามที่ผู้ใช้รายงาน)
   *    ⇒ โหมดเต็มหน้าจอใช้ CSS `100%` และ **ไม่วัดเลย** · โหมดปกติวัดเฉพาะความกว้าง + ข้ามการอัปเดตถ้าค่าไม่เปลี่ยน
   */
  useEffect(() => {
    if (fullscreen) return undefined;

    const pane = paneRef.current;
    if (pane === null) return undefined;

    const update = () =>
      setPaneSize((previous) => {
        const width = pane.clientWidth;
        const height = pane.clientHeight;
        if (previous.width === width && previous.height === height) return previous;
        return { width, height };
      });

    update();

    const observer = new ResizeObserver(update);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [fullscreen]);

  /* ส่งค่าตั้ง navbar ที่กำลังแก้เข้า iframe → พรีวิวเปลี่ยนทันที (hot reload) */
  useEffect(() => {
    if (!liveNavbar.sent) return;
    const target = frameRef.current?.contentWindow;
    if (target === null || target === undefined) return;
    target.postMessage({ type: NAVBAR_MESSAGE, config: liveNavbar.value }, window.location.origin);
  }, [liveNavbar, frameKey, previewMode]);

  /*
    ⚠️ รอบที่ 235 — **ลบ effect ที่เลื่อนไปแผงป้ายประกาศทิ้ง** (บั๊กจริงที่เจ้าของเจอ: "รีเฟรชแล้วเด้งลงล่างสุดทันที")
    เดิมเขียนไว้แบบนี้:
      useEffect(() => { noticePanelRef.current?.scrollIntoView(...); }, []);
    ⇒ deps ว่าง ⇒ ทำงาน **ตอนโหลดหน้า** ⇒ เด้งไปที่แผงป้ายประกาศ (อยู่ท้ายหน้า) ทันที
    ⇒ และมันไม่เคยทำงานตามเจตนา (ตอนคลิกป้ายในพรีวิว โค้ดเลือกป้ายจะ `return` ออกก่อนถึงบรรทัดนั้น)
    ถ้าต้องการ "คลิกป้ายในพรีวิว → เลื่อนแผงขวาไปหา" จริง ๆ ต้องมีตัวนับ/สถานะจากข้อความของพรีวิว (งานถัดไป)
  */

  /* กด Esc ออกจากโหมดเต็มหน้าจอ */
  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  function update(next: BlockDocument) {
    setDocument(next);
  }

  /** คืนบล็อกที่เพิ่งลบ — ถ้าตำแหน่งเดิมหายไป ให้บอกผู้ใช้ ไม่เงียบ */
  function undoDelete(): void {
    if (undoRemoval === null) return;
    const restored = restoreRemovedBlock(document, undoRemoval.removal);
    if (restored === null) {
      setUndoProblem(true);
      return;
    }
    setDocument(restored);
    setUndoRemoval(null);
    setUndoProblem(false);
    setSelectedId(undoRemoval.removal.block.id);
    setSelectedCard(null);
  }

  function renderInspector(block: Block) {
    const base = `insp-${block.id}`;

    /*
      แสดง/ซ่อนตามขนาดจอ (X1.6) — 3 ปุ่มสวิตช์
      ⚠️ ไม่ให้ปิดครบทั้ง 3 (จะทำให้บล็อกหายทั้งหมด) — สวิตช์สุดท้ายที่เหลือจะกดไม่ได้
    */
    const visibility = block.visibility ?? { desktop: true, tablet: true, mobile: true };
    const visibleCount = [visibility.desktop, visibility.tablet, visibility.mobile].filter(Boolean).length;
    const textColorSurface =
      block.type === "marketplaceLinks"
        ? marketplaceCardTextSurface(block.cardTone)
        : textSurfaceForBlockBackground(block.style.background);
    const visibilitySection = (
      <fieldset className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
        <legend className="text-fg-muted px-1 text-xs font-semibold">{strings.showOnTitle}</legend>
        <div className="flex flex-wrap gap-1.5">
          {([
            { key: "desktop" as const, label: strings.showOnDesktop },
            { key: "tablet" as const, label: strings.showOnTablet },
            { key: "mobile" as const, label: strings.showOnMobile },
          ]).map((entry) => {
            const on = visibility[entry.key];
            return (
              <button
                key={entry.key}
                type="button"
                aria-pressed={on}
                disabled={on && visibleCount === 1}
                onClick={() => update(setBlockVisibility(document, block.id, { [entry.key]: !on }))}
                className={
                  on
                    ? "bg-brand-red text-on-brand rounded-lg px-2 py-1 text-xs font-semibold disabled:opacity-60"
                    : "border-line text-fg hover:bg-surface-raised rounded-lg border px-2 py-1 text-xs font-semibold"
                }
              >
                {entry.label}
              </button>
            );
          })}
        </div>
        <p className="text-fg-muted text-[11px]">{strings.showOnHint}</p>
      </fieldset>
    );

    const styleSection = (
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          idBase={`${base}-align`}
          label={strings.styleLabels.align}
          value={block.style.align}
          options={STYLE_CHOICES.align}
          onChange={(next) => update(setBlockStyle(document, block.id, { align: next as "left" | "center" }))}
        />
        <SelectField
          idBase={`${base}-width`}
          label={strings.styleLabels.width}
          value={block.style.width}
          options={STYLE_CHOICES.width}
          onChange={(next) => update(setBlockStyle(document, block.id, { width: next as "narrow" | "normal" | "wide" | "full" }))}
        />
        <SelectField
          idBase={`${base}-spacing`}
          label={strings.styleLabels.spacing}
          value={block.style.spacing}
          options={STYLE_CHOICES.spacing}
          onChange={(next) => update(setBlockStyle(document, block.id, { spacing: next as "none" | "sm" | "md" | "lg" }))}
        />
        <ColorSwatchSelect
          id={`${base}-background`}
          label={strings.styleLabels.background}
          value={paletteValueForSelection(block.style.background, {
            red: "palette-1",
            brand: "palette-2",
            yellow: "palette-3",
            cream: "palette-4",
            subtle: "palette-5",
            white: "palette-6",
          })}
          options={backgroundChoices}
          onChange={(next) =>
            update(setBlockStyle(document, block.id, { background: next as BlockBackground }))
          }
        />
        <SelectField
          idBase={`${base}-size`}
          label={strings.styleLabels.size}
          value={block.style.size}
          options={STYLE_CHOICES.size}
          onChange={(next) => update(setBlockStyle(document, block.id, { size: next as "sm" | "md" | "lg" }))}
        />
        <ColorSwatchSelect
          id={`${base}-text-color`}
          label={strings.styleLabels.textColor}
          value={safeThemeTextColor(siteTheme, textColorSurface, block.style.textColor)}
          options={themeTextColorOptions(siteTheme, textColorSurface, strings.styleLabels.textColorAuto)}
          onChange={(next) => {
            if (isThemeTextColor(next)) update(setBlockStyle(document, block.id, { textColor: next }));
          }}
        />
        <SelectField
          idBase={`${base}-text-size`}
          label={strings.styleLabels.textSize}
          value={block.style.textSize ?? "md"}
          options={THEME_TEXT_SIZES.map((value) => ({
            value,
            label:
              value === "sm"
                ? strings.styleLabels.textSizeSm
                : value === "lg"
                  ? strings.styleLabels.textSizeLg
                  : strings.styleLabels.textSizeMd,
          }))}
          onChange={(next) => {
            if (isThemeTextSize(next)) update(setBlockStyle(document, block.id, { textSize: next }));
          }}
        />
      </div>
    );

    const content = (() => {
      switch (block.type) {
        case "hero":
          return (
            <>
              <TextPair idBase={`${base}-title`} label="title" value={block.title} onChange={(language, next) => update(setBlockText(document, block.id, "title", language, next))} />
              <TextPair idBase={`${base}-subtitle`} label="subtitle" value={block.subtitle} onChange={(language, next) => update(setBlockText(document, block.id, "subtitle", language, next))} multiline />
              <TextPair idBase={`${base}-note`} label={`note (${strings.optionalHint})`} value={block.note} onChange={(language, next) => update(setBlockText(document, block.id, "note", language, next))} />
              <TextPair idBase={`${base}-cta`} label="cta" value={block.ctaLabel} onChange={(language, next) => update(setBlockText(document, block.id, "ctaLabel", language, next))} />
              <SingleField idBase={`${base}-cta-href`} label="cta href" value={block.ctaHref} onChange={(next) => update(setBlockString(document, block.id, "ctaHref", next))} />
              <div id={`${base}-image`}>
                <ImageDrop strings={strings} label={strings.blockImageLabel} value={block.image} onChange={(patch) => update(setBlockImage(document, block.id, patch))} />
              </div>

              {/*
                ── สไลด์หลายภาพ (รอบที่ 183 · เฟส (ค)) ─────────────────────────────
                เพิ่ม/ลบ/สลับลำดับภาพ · เลือกจุดโฟกัส 9 จุด (3×3) · เลือกซูม ⇒ เก็บในเอกสารเดียวกับหน้าเว็บ
                ⇒ พิมพ์แล้วพรีวิวเปลี่ยนทันทีผ่านกลไกเดิม (ส่งเอกสารที่กำลังแก้เข้าพรีวิว)
                ⚠️ ปุ่มโฟกัสใช้สัญลักษณ์ลูกศร + `aria-label` จากพจนานุกรม (ไม่พิมพ์ข้อความไทยใน .tsx)
                ⚠️ ไม่มีสไลด์ = หน้าเว็บใช้ "ภาพของบล็อกนี้" ด้านบนเหมือนเดิม (เอกสารเก่าไม่เปลี่ยน)
              */}
              <div className="border-line flex flex-col gap-2 rounded-lg border p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <p className="text-fg text-xs font-semibold">{strings.blockSlidesTitle}</p>
                    <p className="text-fg-muted text-[11px]">
                      {fillTemplate(strings.blockSlidesCount, { n: (block.slides ?? []).length, max: MAX_HERO_SLIDES })}
                    </p>
                  </div>
                  <TinyButton
                    label={strings.blockSlidesAdd}
                    disabled={(block.slides ?? []).length >= MAX_HERO_SLIDES}
                    onClick={() => update(addHeroSlide(document, block.id))}
                  />
                </div>
                <p className="text-fg-muted text-[11px]">{strings.blockSlidesHint}</p>

                {(block.slides ?? []).map((slide, index) => (
                  <div key={slide.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">{fillTemplate(strings.blockItemNumber, { n: index + 1 })}</p>
                      <div className="flex items-center gap-1">
                        <TinyButton label="↑" disabled={index === 0} onClick={() => update(moveHeroSlide(document, block.id, slide.id, -1))} />
                        <TinyButton
                          label="↓"
                          disabled={index === (block.slides ?? []).length - 1}
                          onClick={() => update(moveHeroSlide(document, block.id, slide.id, 1))}
                        />
                        <TinyButton label={strings.blockRemoveImage} onClick={() => update(removeHeroSlide(document, block.id, slide.id))} />
                      </div>
                    </div>

                    <div id={`${base}-slide-${index}`}>
                      <ImageDrop
                        strings={strings}
                        compact
                        label={strings.blockImageLabel}
                        value={slide.image}
                        onChange={(next) => update(setHeroSlideImage(document, block.id, slide.id, next))}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <p className="text-fg-muted text-xs font-semibold">{strings.blockSlidesFocus}</p>
                      <div role="group" aria-label={strings.blockSlidesFocus} className="flex flex-wrap gap-1">
                        {HERO_FOCUS_PRESETS.map((preset) => {
                          const active = heroFocusPresetId(slide.focusX, slide.focusY) === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-label={preset.id}
                              aria-pressed={active}
                              onClick={() => update(setHeroSlideFocus(document, block.id, slide.id, preset.x, preset.y))}
                              className={`rounded-md border px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                                active ? "border-brand-red text-fg" : "border-line text-fg-muted hover:bg-surface-raised"
                              }`}
                            >
                              {HERO_FOCUS_GLYPHS[preset.id] ?? "•"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <SelectField
                      idBase={`${base}-zoom-${index}`}
                      label={strings.blockSlidesZoom}
                      value={String(slide.zoom)}
                      options={HERO_ZOOM_PRESETS.map((zoom) => ({ value: String(zoom), label: `${zoom}×` }))}
                      onChange={(next) => update(setHeroSlideZoom(document, block.id, slide.id, Number(next)))}
                    />
                  </div>
                ))}
              </div>
            </>
          );
        case "heading":
          return (
            <>
              <TextPair idBase={`${base}-text`} label="text" value={block.text} onChange={(language, next) => update(setBlockText(document, block.id, "text", language, next))} />
              <SelectField
                idBase={`${base}-level`}
                label="level"
                value={block.level}
                options={[
                  { value: 2, label: "H2" },
                  { value: 3, label: "H3" },
                ]}
                onChange={(next) => update(setBlockChoice(document, block.id, "level", Number(next)))}
              />
            </>
          );
        case "richText":
          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label="body" value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} multiline />
              <TextPair idBase={`${base}-cta`} label={`cta (${strings.optionalHint})`} value={block.ctaLabel} onChange={(language, next) => update(setBlockText(document, block.id, "ctaLabel", language, next))} />
              <SingleField idBase={`${base}-cta-href`} label="cta href" value={block.ctaHref} onChange={(next) => update(setBlockString(document, block.id, "ctaHref", next))} />
            </>
          );
        /*
          ภาพใหญ่ (รอบที่ 259) — มีแค่ช่องภาพ (+ alt) ⇒ ไม่มีหัวข้อ/คำบรรยายโดยเจตนา
          (มติเจ้าของ 2026-10-10: "แค่โชว์ภาพ ภาพเดียว" — ภาพผังคณะผู้บริหาร)
        */
        case "image":
          return (
            <>
              <div id={`${base}-image`}>
                <ImageDrop strings={strings} label={strings.blockImageLabel} value={block.image} onChange={(patch) => update(setBlockImage(document, block.id, patch))} />
              </div>
              <p className="text-fg-muted text-xs">{strings.blockImageBigHint}</p>
            </>
          );
        case "imageText":
          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label="body" value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} multiline />
              <SelectField
                idBase={`${base}-side`}
                label="side"
                value={block.side}
                options={[
                  { value: "left", label: "left" },
                  { value: "right", label: "right" },
                ]}
                onChange={(next) => update(setBlockChoice(document, block.id, "side", next))}
              />
              <div id={`${base}-image`}>
                <ImageDrop strings={strings} label={strings.blockImageLabel} value={block.image} onChange={(patch) => update(setBlockImage(document, block.id, patch))} />
              </div>
            </>
          );
        case "cards":
          /* เลือกอยู่ที่การ์ดใบไหน → แก้เฉพาะใบนั้น (ตามที่ผู้ใช้ขอ: "จัดการเฉพาะการ์ดนั้น") */
          if (selectedCard !== null) {
            const card = block.items[selectedCard];
            if (card !== undefined) {
              const cardBase = `${base}-card-${selectedCard}`;
              return (
                <div className="border-brand-red flex flex-col gap-3 rounded-xl border-2 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-fg text-sm font-semibold">{fillTemplate(strings.cardNumber, { n: selectedCard + 1 })}</p>
                    <div className="flex flex-wrap gap-1">
                      <TinyButton label="◀" disabled={selectedCard === 0} onClick={() => setSelectedCard(selectedCard - 1)} />
                      <TinyButton
                        label="▶"
                        disabled={selectedCard >= block.items.length - 1}
                        onClick={() => setSelectedCard(selectedCard + 1)}
                      />
                      <TinyButton
                        label={strings.removeCard}
                        onClick={() => {
                          update(removeCard(document, block.id, selectedCard));
                          setSelectedCard(null);
                        }}
                      />
                      <TinyButton label={strings.backToBlock} onClick={() => setSelectedCard(null)} />
                    </div>
                  </div>

                  <TextPair
                    idBase={`${cardBase}-title`}
                    label="title"
                    value={card.title}
                    highlight={focusTarget?.id === `${cardBase}-title-th`}
                    onChange={(language, next) => update(setCardText(document, block.id, selectedCard, "title", language, next))}
                  />
                  <TextPair
                    idBase={`${cardBase}-body`}
                    label="body"
                    value={card.body}
                    highlight={focusTarget?.id === `${cardBase}-body-th`}
                    onChange={(language, next) => update(setCardText(document, block.id, selectedCard, "body", language, next))}
                  />
                  <SingleField
                    idBase={`${cardBase}-href`}
                    label="href"
                    value={card.href}
                    onChange={(next) => update(setCardString(document, block.id, selectedCard, "href", next))}
                  />
                  {/* สีพื้นการ์ดตามธีมเว็บ (auto = พื้นเดิม) — ใน dark mode ใช้เฉดเข้มของธีมนั้น ๆ */}
                  <ColorSwatchSelect
                    id={`${cardBase}-background`}
                    label={strings.blockCardBackground}
                    options={showcaseCardBackgroundChoices}
                    value={card.background ?? "auto"}
                    onChange={(next) => {
                      if (isBlockCardBackground(next)) {
                        update(setCardBackground(document, block.id, selectedCard, next));
                      }
                    }}
                  />
                  {/* ลิงก์ Google Maps embed ของการ์ดใบนี้ (เว้นว่าง = ไม่มีแผนที่) */}
                  <div className="flex flex-col gap-1">
                    <SingleField
                      idBase={`${cardBase}-map-src`}
                      label={strings.blockCardMapLink}
                      value={card.map?.src ?? ""}
                      onChange={(next) => update(setCardMapSrc(document, block.id, selectedCard, next))}
                    />
                    <p className="text-fg-muted text-[11px]">{strings.blockCardMapHint}</p>
                  </div>
                  <div id={`${cardBase}-image`}>
                    <ImageDrop
                      strings={strings}
                      compact
                      label={strings.cardImageLabel}
                      value={card.image}
                      onChange={(patch) => update(setCardImage(document, block.id, selectedCard, patch))}
                    />
                  </div>
                </div>
              );
            }
          }

          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label={`body (${strings.optionalHint})`} value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} />
              <SelectField
                idBase={`${base}-columns`}
                label="columns"
                value={block.columns}
                options={[1, 2, 3, 4].map((value) => ({ value, label: String(value) }))}
                onChange={(next) => update(setBlockChoice(document, block.id, "columns", Number(next)))}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-fg-muted text-xs font-semibold">
                    {strings.cardsLabel} ({block.items.length}/{MAX_CARDS})
                  </p>
                  <TinyButton label={strings.addCard} disabled={!canAddCard(document, block.id)} onClick={() => update(addCard(document, block.id))} />
                </div>

                <ul className="flex flex-wrap gap-1">
                  {block.items.map((_card, index) => (
                    <li
                      key={`${block.id}-pick-${index}`}
                      /* ลาก-วางสลับลำดับการ์ด (L1 — รอบที่ 50) */
                      onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes(DRAG_CARD_MIME)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }}
                      onDrop={(event) => {
                        const payload = event.dataTransfer.getData(DRAG_CARD_MIME);
                        const [owner, fromText] = payload.split(":");
                        /* ลากข้ามบล็อกไม่ได้ (การ์ดอยู่กับบล็อกของมัน) */
                        if (owner !== block.id || fromText === undefined) return;
                        event.preventDefault();
                        update(moveCardTo(document, block.id, Number.parseInt(fromText, 10), index));
                        setSelectedCard(index);
                        setDragCardIndex(null);
                      }}
                      className={`flex items-center gap-0.5 rounded-lg ${dragCardIndex === index ? "opacity-40" : ""}`}
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(event) => {
                          setDragCardIndex(index);
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData(DRAG_CARD_MIME, `${block.id}:${index}`);
                        }}
                        onDragEnd={() => setDragCardIndex(null)}
                        aria-label={strings.dragToMove}
                        title={strings.dragToMove}
                        className="text-fg-muted hover:text-fg focus-visible:ring-ring cursor-grab text-xs focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing"
                      >
                        ⠿
                      </button>
                      <TinyButton label={fillTemplate(strings.cardNumber, { n: index + 1 })} onClick={() => setSelectedCard(index)} />
                    </li>
                  ))}
                </ul>
                <p className="text-fg-muted text-xs">{strings.pickCardHint}</p>
              </div>
            </>
          );
        case "marketplaceLinks":
          /*
            บล็อก "ที่ซื้อสินค้า" (รอบ 229 · 329 · 333) — ข้อความ โลโก้ และ **ปุ่มลิงก์ร้าน** แก้ได้ในบล็อกนี้
            · `items` ว่าง = ใช้ 7 ปุ่มเริ่มต้นจาก SITE (Shopee/Lazada แยก Waiwai · Serda + TikTok Shop · Makro Pro · ThaiMart)
            · เพิ่ม/ลบ/แก้ชื่อใต้ปุ่ม/โลโก้/ลิงก์ได้ที่นี่ (เป็นแหล่งเดียวของส่วนนี้)
          */
          return (
            <>
              <TextPair
                idBase={`${base}-eyebrow`}
                label={`${strings.blockMarketplaceEyebrow} (${strings.optionalHint})`}
                value={block.eyebrow}
                onChange={(language, next) => update(setBlockText(document, block.id, "eyebrow", language, next))}
              />
              <TextPair
                idBase={`${base}-heading`}
                label="heading"
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-body`}
                label={`body (${strings.optionalHint})`}
                value={block.body}
                onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))}
              />
              <ColorSwatchSelect
                id={`${base}-market-card-tone`}
                label={strings.blockMarketplaceCardTone}
                value={paletteValueForSelection(block.cardTone, {
                  brand: "palette-1",
                  yellow: "palette-3",
                  cream: "palette-4",
                  subtle: "palette-5",
                  white: "palette-6",
                })}
                options={marketplaceToneChoices}
                onChange={(next) => {
                  const tone = next as MarketplaceCardTone;
                  update(setMarketplaceCardTone(document, block.id, tone));
                }}
              />
              <div className="border-line rounded-lg border p-2">{styleSection}</div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockMarketplaceLinks, { n: block.items.length, max: MAX_MARKETPLACE_LINKS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddMarketplaceLink}
                    disabled={!canAddMarketplaceLink(document, block.id)}
                    onClick={() => update(addMarketplaceLink(document, block.id))}
                  />
                </div>

                {block.items.length === 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-fg-muted text-xs">{strings.blockMarketplaceFallbackHint}</p>
                    <TinyButton
                      label={strings.blockUseDefaultMarketplaceLinks}
                      onClick={() => update(seedMarketplaceItems(document, block.id))}
                    />
                  </div>
                ) : null}

                {block.items.map((item, index) => (
                  <div key={item.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">
                        {fillTemplate(strings.blockMarketplaceLinkNumber, { n: index + 1 })}
                      </p>
                      <TinyButton
                        label={strings.blockRemoveMarketplaceLink}
                        onClick={() => update(removeMarketplaceLink(document, block.id, index))}
                      />
                    </div>
                    <TextPair
                      idBase={`${base}-market-${index}-label`}
                      label={strings.blockMarketplaceLinkLabel}
                      value={item.label}
                      onChange={(language, next) =>
                        update(setMarketplaceLinkLabel(document, block.id, index, language, next))
                      }
                    />
                    <div id={`${base}-market-${index}-logo`}>
                      <ImageDrop
                        strings={strings}
                        compact
                        label={strings.blockMarketplaceLogoLabel}
                        value={item.logo}
                        onChange={(patch) => update(setMarketplaceLinkLogo(document, block.id, index, patch))}
                        frameAspect={1}
                        previewFit="contain"
                        showWatermark={false}
                      />
                    </div>
                    <SelectField
                      idBase={`${base}-market-${index}-brand`}
                      label={strings.blockMarketplaceBrandLabel}
                      value={item.brand ?? "none"}
                      options={[
                        { value: "none", label: strings.blockMarketplaceBrandNone },
                        { value: "waiwai", label: strings.blockMarketplaceBrandWaiwai },
                        { value: "serda", label: strings.blockMarketplaceBrandSerda },
                      ]}
                      onChange={(next) =>
                        update(
                          setMarketplaceLinkBrand(
                            document,
                            block.id,
                            index,
                            next === "waiwai" || next === "serda" ? next : null,
                          ),
                        )
                      }
                    />
                    <SingleField
                      idBase={`${base}-market-${index}-href`}
                      label={strings.blockMarketplaceLinkHref}
                      value={item.href}
                      onChange={(next) => update(setMarketplaceLinkHref(document, block.id, index, next))}
                    />
                  </div>
                ))}
              </div>

              <TextPair
                idBase={`${base}-retail-note`}
                label={`${strings.blockMarketplaceRetailNote} (${strings.optionalHint})`}
                value={block.retailNote}
                onChange={(language, next) => update(setBlockText(document, block.id, "retailNote", language, next))}
              />
              <p className="text-fg-muted text-xs">{strings.blockMarketplaceHint}</p>
            </>
          );
        case "newsShowcase":
          /* บล็อกไดนามิก (รอบที่ 223) — ไม่มีเนื้อหาในเอกสาร ⇒ แก้เฉพาะหัวข้อ/คำโปรย/ตัวเลือก/ปุ่ม */
          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label={`body (${strings.optionalHint})`} value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} />
              <SelectField idBase={`${base}-columns`} label={strings.blockShowcaseColumns} value={block.columns} options={[{ value: 1, label: "1" }, { value: 2, label: "2" }, { value: 3, label: "3" }]} onChange={(next) => update(setNewsShowcaseOptions(document, block.id, { columns: Number(next) === 1 ? 1 : Number(next) === 2 ? 2 : 3 }))} />
              <SelectField idBase={`${base}-limit`} label={strings.blockNewsLimit} value={block.limit} options={[{ value: 3, label: "3" }, { value: 6, label: "6" }, { value: 9, label: "9" }, { value: 12, label: "12" }]} onChange={(next) => update(setNewsShowcaseOptions(document, block.id, { limit: Number(next) }))} />
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input type="checkbox" checked={block.showDates} onChange={(event) => update(setNewsShowcaseOptions(document, block.id, { showDates: event.target.checked }))} className="border-line accent-brand-red size-4 rounded border" />
                {strings.blockNewsDates}
              </label>
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input type="checkbox" checked={block.showExcerpts} onChange={(event) => update(setNewsShowcaseOptions(document, block.id, { showExcerpts: event.target.checked }))} className="border-line accent-brand-red size-4 rounded border" />
                {strings.blockNewsExcerpts}
              </label>
              <label className="text-fg-muted flex flex-col gap-1 text-xs">
                {strings.blockShowcaseCtaHref}
                <input type="text" value={block.ctaHref} onChange={(event) => update(setBlockString(document, block.id, "ctaHref", event.target.value))} className="border-line bg-surface text-fg rounded-lg border px-2 py-1 text-sm" />
              </label>
              <p className="text-fg-muted text-xs">{strings.blockNewsHint}</p>
            </>
          );
        case "recipeShowcase":
          /* บล็อกไดนามิก (รอบที่ 222) — ไม่มีเนื้อหาในเอกสาร ⇒ แก้เฉพาะหัวข้อ/คำโปรย/ตัวเลือก/ปุ่ม */
          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label={`body (${strings.optionalHint})`} value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} />
              <SelectField
                idBase={`${base}-columns`}
                label={strings.blockShowcaseColumns}
                value={block.columns}
                options={[
                  { value: 1, label: "1" },
                  { value: 2, label: "2" },
                  { value: 3, label: "3" },
                ]}
                onChange={(next) => update(setRecipeShowcaseOptions(document, block.id, { columns: Number(next) === 1 ? 1 : Number(next) === 2 ? 2 : 3 }))}
              />
              <SelectField
                idBase={`${base}-limit`}
                label={strings.blockRecipeLimit}
                value={block.limit}
                options={[
                  { value: 3, label: "3" },
                  { value: 6, label: "6" },
                  { value: 9, label: "9" },
                  { value: 12, label: "12" },
                ]}
                onChange={(next) => update(setRecipeShowcaseOptions(document, block.id, { limit: Number(next) }))}
              />
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={block.showDates}
                  onChange={(event) => update(setRecipeShowcaseOptions(document, block.id, { showDates: event.target.checked }))}
                  className="border-line accent-brand-red size-4 rounded border"
                />
                {strings.blockRecipeDates}
              </label>
              <label className="text-fg-muted flex flex-col gap-1 text-xs">
                {strings.blockShowcaseCtaHref}
                <input
                  type="text"
                  value={block.ctaHref}
                  onChange={(event) => update(setBlockString(document, block.id, "ctaHref", event.target.value))}
                  className="border-line bg-surface text-fg rounded-lg border px-2 py-1 text-sm"
                />
              </label>
              <p className="text-fg-muted text-xs">{strings.blockRecipeHint}</p>
            </>
          );
        case "productShowcase": {
          /*
            บล็อกไดนามิก (รอบที่ 215) — บล็อกนี้ **ไม่มีเนื้อหาในเอกสาร** (ข้อมูลจริงมาจากฐานข้อมูล)
            ⇒ แผงนี้แก้เฉพาะ "ตัวเลือก": คอลัมน์ · แสดงจำนวน · แสดงสินค้าแนะนำ + จำนวนต่อหมวด
            ⚠️ 2026-11-12: เพิ่ม "หมวดที่แสดง" + "สินค้าที่จะขึ้นแนะนำ" (ลิสจริงพร้อมภาพ)
            ⇒ ตัวเลือกสินค้าเก็บเป็น id ในเอกสาร — พรีวิวเห็นผลทันทีโดยไม่ต้องบันทึก
          */
          const allCategoryIds = productShowcaseChoices.categories.map((row) => row.id);
          const toggleShowcaseCategory = (categoryId: string, checked: boolean): void => {
            const nextCategoryIds = checked
              ? [...block.categoryIds, categoryId]
              : block.categoryIds.filter((id) => id !== categoryId);
            /* หมวดที่ไม่แสดงแล้ว = เอาสินค้าที่เลือกไว้ของหมวดนั้นออกด้วย (ไม่ให้ค้างแบบมองไม่เห็น) */
            const allowed =
              nextCategoryIds.length === 0 ? new Set(allCategoryIds) : new Set(nextCategoryIds);
            const nextProductIds = block.featuredProductIds.filter((id) => {
              const product = productShowcaseChoices.products.find((row) => row.id === id);
              return product !== undefined && allowed.has(product.categoryId);
            });
            update(
              setProductShowcaseOptions(document, block.id, {
                categoryIds: nextCategoryIds,
                featuredProductIds: nextProductIds,
              }),
            );
          };

          return (
            <>
              <TextPair
                idBase={`${base}-heading`}
                label="heading"
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-body`}
                label={`body (${strings.optionalHint})`}
                value={block.body}
                onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))}
              />
              <fieldset className="border-line flex flex-col gap-2 rounded-lg border p-2">
                <legend className="text-fg-muted px-1 text-xs font-semibold">{strings.blockShowcaseCategories}</legend>
                {productShowcaseChoices.categories.length === 0 ? (
                  <p className="text-fg-muted text-xs">{strings.blockShowcaseProductsEmpty}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {productShowcaseChoices.categories.map((category) => {
                      const checked = block.categoryIds.includes(category.id);
                      return (
                        <label
                          key={category.id}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold ${
                            checked ? "border-brand-red bg-bg-subtle text-fg" : "border-line text-fg-muted hover:bg-bg-subtle"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => toggleShowcaseCategory(category.id, event.target.checked)}
                            className="border-line accent-brand-red size-4 rounded border"
                          />
                          {category.name}
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="text-fg-muted text-[11px]">{strings.blockShowcaseCategoriesHint}</p>
              </fieldset>
              <ColorSwatchSelect
                id={`${base}-showcase-card-background`}
                label={strings.blockShowcaseCardBackground}
                value={block.cardBackground}
                options={showcaseCardBackgroundChoices}
                onChange={(next) => {
                  if (isProductShowcaseCardBackground(next)) {
                    update(setProductShowcaseOptions(document, block.id, { cardBackground: next }));
                  }
                }}
              />
              <ColorSwatchSelect
                id={`${base}-showcase-image-background`}
                label={strings.blockShowcaseImageBackground}
                value={block.imageBackground}
                options={showcaseImageBackgroundChoices}
                onChange={(next) => {
                  if (isProductShowcaseCardBackground(next)) {
                    update(setProductShowcaseOptions(document, block.id, { imageBackground: next }));
                  }
                }}
              />
              <SelectField
                idBase={`${base}-columns`}
                label={strings.blockShowcaseColumns}
                value={block.columns}
                options={[
                  { value: 1, label: "1" },
                  { value: 2, label: "2" },
                  { value: 3, label: "3" },
                ]}
                onChange={(next) =>
                  update(setProductShowcaseOptions(document, block.id, { columns: Number(next) === 1 ? 1 : Number(next) === 2 ? 2 : 3 }))
                }
              />
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={block.showCount}
                  onChange={(event) => update(setProductShowcaseOptions(document, block.id, { showCount: event.target.checked }))}
                  className="border-line accent-brand-red size-4 rounded border"
                />
                {strings.blockShowcaseCount}
              </label>
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={block.showFeatured}
                  onChange={(event) => update(setProductShowcaseOptions(document, block.id, { showFeatured: event.target.checked }))}
                  className="border-line accent-brand-red size-4 rounded border"
                />
                {strings.blockShowcaseFeatured}
              </label>
              <SelectField
                idBase={`${base}-featured`}
                label={strings.blockShowcaseFeaturedCount}
                value={block.featuredPerCategory}
                options={[
                  { value: 1, label: "1" },
                  { value: 2, label: "2" },
                  { value: 3, label: "3" },
                ]}
                onChange={(next) => update(setProductShowcaseOptions(document, block.id, { featuredPerCategory: Number(next) }))}
              />
              <FeaturedProductPicker
                categories={productShowcaseChoices.categories}
                products={productShowcaseChoices.products}
                categoryIds={block.categoryIds}
                selectedIds={block.featuredProductIds}
                perCategory={block.featuredPerCategory}
                maxPerCategory={productShowcaseChoices.maxPerCategory}
                strings={strings}
                onChange={(next) => update(setProductShowcaseOptions(document, block.id, { featuredProductIds: next }))}
              />
              <label className="text-fg-muted flex flex-col gap-1 text-xs">
                {strings.blockShowcaseCtaHref}
                <input
                  type="text"
                  value={block.ctaHref}
                  onChange={(event) => update(setBlockString(document, block.id, "ctaHref", event.target.value))}
                  className="border-line bg-surface text-fg rounded-lg border px-2 py-1 text-sm"
                />
              </label>
              <p className="text-fg-muted text-xs">{strings.blockShowcaseHint}</p>
            </>
          );
        }
        case "recipeCards":
          /*
            เลือกเมนูใบไหน → แก้เฉพาะใบนั้น
            ใช้ `selectedCard` ชุดเดียวกับบล็อกการ์ด ⇒ คลิกการ์ดเมนูในพรีวิวแล้วเปิดช่องแก้ให้ทันที
            (พรีวิวส่ง `data-card-index` ของการ์ดเมนูมาเหมือนกัน — ดู block-renderer.tsx)
          */
          if (selectedCard !== null) {
            const item = block.items[selectedCard];
            if (item !== undefined) {
              const itemBase = `${base}-card-${selectedCard}`;
              return (
                <div className="border-brand-red flex flex-col gap-3 rounded-xl border-2 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-fg text-sm font-semibold">{fillTemplate(strings.blockRecipeNumber, { n: selectedCard + 1 })}</p>
                    <div className="flex flex-wrap gap-1">
                      <TinyButton label="◀" disabled={selectedCard === 0} onClick={() => setSelectedCard(selectedCard - 1)} />
                      <TinyButton
                        label="▶"
                        disabled={selectedCard >= block.items.length - 1}
                        onClick={() => setSelectedCard(selectedCard + 1)}
                      />
                      <TinyButton
                        label={strings.blockRemoveRecipe}
                        onClick={() => {
                          update(removeRecipeItem(document, block.id, selectedCard));
                          setSelectedCard(null);
                        }}
                      />
                      <TinyButton label={strings.backToBlock} onClick={() => setSelectedCard(null)} />
                    </div>
                  </div>

                  <TextPair
                    idBase={`${itemBase}-title`}
                    label={strings.blockRecipeTitle}
                    value={item.title}
                    highlight={focusTarget?.id === `${itemBase}-title-th`}
                    onChange={(language, next) => update(setRecipeItemText(document, block.id, selectedCard, "title", language, next))}
                  />
                  <TextPair
                    idBase={`${itemBase}-body`}
                    label={strings.blockRecipeBody}
                    value={item.body}
                    highlight={focusTarget?.id === `${itemBase}-body-th`}
                    onChange={(language, next) => update(setRecipeItemText(document, block.id, selectedCard, "body", language, next))}
                  />
                  <TextPair
                    idBase={`${itemBase}-ingredients`}
                    label={strings.blockRecipeIngredients}
                    value={item.ingredients}
                    multiline
                    highlight={focusTarget?.id === `${itemBase}-ingredients-th`}
                    onChange={(language, next) => update(setRecipeItemText(document, block.id, selectedCard, "ingredients", language, next))}
                  />
                  <TextPair
                    idBase={`${itemBase}-steps`}
                    label={strings.blockRecipeSteps}
                    value={item.steps}
                    multiline
                    highlight={focusTarget?.id === `${itemBase}-steps-th`}
                    onChange={(language, next) => update(setRecipeItemText(document, block.id, selectedCard, "steps", language, next))}
                  />
                  <div id={`${itemBase}-image`}>
                    <ImageDrop
                      strings={strings}
                      compact
                      label={strings.blockRecipeImageLabel}
                      value={item.image}
                      onChange={(patch) => update(setRecipeItemImage(document, block.id, selectedCard, patch))}
                    />
                  </div>
                </div>
              );
            }
          }

          return (
            <>
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-body`}
                label={`body (${strings.optionalHint})`}
                value={block.body}
                onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))}
              />
              <SelectField
                idBase={`${base}-columns`}
                label={strings.blockRecipeColumns}
                value={block.columns}
                options={[1, 2, 3].map((value) => ({ value, label: String(value) }))}
                onChange={(next) => update(setRecipeColumns(document, block.id, Number(next)))}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockRecipeItems, { n: block.items.length, max: MAX_RECIPE_ITEMS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddRecipe}
                    disabled={!canAddRecipeItem(document, block.id)}
                    onClick={() => update(addRecipeItem(document, block.id))}
                  />
                </div>

                <ul className="flex flex-wrap gap-1">
                  {block.items.map((item, index) => (
                    <li
                      key={item.id}
                      /* ลาก-วางสลับลำดับเมนู (ต้องเรียก setData ใน dragstart — บทเรียน Firefox) */
                      onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes(DRAG_RECIPE_MIME)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }}
                      onDrop={(event) => {
                        const payload = event.dataTransfer.getData(DRAG_RECIPE_MIME);
                        const [owner, fromText] = payload.split(":");
                        /* ลากข้ามบล็อกไม่ได้ (เมนูอยู่กับบล็อกของมัน) */
                        if (owner !== block.id || fromText === undefined) return;
                        event.preventDefault();
                        update(moveRecipeItem(document, block.id, Number.parseInt(fromText, 10), index));
                        setSelectedCard(index);
                        setDragCardIndex(null);
                      }}
                      className={`flex items-center gap-0.5 rounded-lg ${dragCardIndex === index ? "opacity-40" : ""}`}
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(event) => {
                          setDragCardIndex(index);
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData(DRAG_RECIPE_MIME, `${block.id}:${index}`);
                        }}
                        onDragEnd={() => setDragCardIndex(null)}
                        aria-label={strings.dragToMove}
                        title={strings.dragToMove}
                        className="text-fg-muted hover:text-fg focus-visible:ring-ring cursor-grab text-xs focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing"
                      >
                        ⠿
                      </button>
                      <TinyButton label={fillTemplate(strings.blockRecipeNumber, { n: index + 1 })} onClick={() => setSelectedCard(index)} />
                    </li>
                  ))}
                </ul>
                <p className="text-fg-muted text-xs">{strings.blockRecipePickHint}</p>
              </div>
            </>
          );
        case "cta":
          return (
            <>
              <TextPair idBase={`${base}-heading`} label="heading" value={block.heading} onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))} />
              <TextPair idBase={`${base}-body`} label="body" value={block.body} onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))} multiline />
              <TextPair idBase={`${base}-label`} label="button" value={block.label} onChange={(language, next) => update(setBlockText(document, block.id, "label", language, next))} />
              <SingleField idBase={`${base}-href`} label="href" value={block.href} onChange={(next) => update(setBlockString(document, block.id, "href", next))} />
              <SelectField
                idBase={`${base}-tone`}
                label="tone"
                value={block.tone}
                options={[
                  { value: "brand", label: "brand" },
                  { value: "neutral", label: "neutral" },
                  { value: "theme", label: "site theme" },
                ]}
                onChange={(next) => update(setBlockChoice(document, block.id, "tone", next))}
              />
            </>
          );
        case "quote":
          return (
            <>
              <TextPair idBase={`${base}-text`} label="text" value={block.text} onChange={(language, next) => update(setBlockText(document, block.id, "text", language, next))} multiline />
              <TextPair idBase={`${base}-attribution`} label={`attribution (${strings.optionalHint})`} value={block.attribution} onChange={(language, next) => update(setBlockText(document, block.id, "attribution", language, next))} />
            </>
          );
        case "divider":
          return <p className="text-fg-muted text-xs">{strings.optionalHint}</p>;

        /* ── ตาราง (รอบที่ 86): หัวคอลัมน์ + แถวข้อมูล — แก้ช่องได้ในแผงนี้เลย ── */
        case "table":
          return (
            <div className="flex flex-col gap-3">
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-caption`}
                label={`caption (${strings.optionalHint})`}
                value={block.caption}
                onChange={(language, next) => update(setBlockText(document, block.id, "caption", language, next))}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockTableColumns, { n: block.columns.length, max: MAX_TABLE_COLUMNS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddColumn}
                    disabled={!canAddTableColumn(document, block.id)}
                    onClick={() => update(addTableColumn(document, block.id))}
                  />
                </div>

                {block.columns.map((column, index) => (
                  <div key={`col-${index}`} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">{`C${index + 1}`}</p>
                      <TinyButton
                        label={strings.blockRemoveColumn}
                        disabled={!canRemoveTableColumn(document, block.id)}
                        onClick={() => update(removeTableColumn(document, block.id, index))}
                      />
                    </div>
                    <TextPair
                      idBase={`${base}-col-${index}`}
                      label="header"
                      value={column}
                      onChange={(language, next) => update(setTableColumnText(document, block.id, index, language, next))}
                    />
                  </div>
                ))}
              </div>

              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={block.firstColumnHeader}
                  onChange={(event) => update(setTableFirstColumnHeader(document, block.id, event.target.checked))}
                  className="border-line accent-brand-red size-4 rounded border"
                />
                {strings.blockFirstColumnHeader}
              </label>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockTableRows, { n: block.rows.length, max: MAX_TABLE_ROWS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddRow}
                    disabled={!canAddTableRow(document, block.id)}
                    onClick={() => update(addTableRow(document, block.id))}
                  />
                </div>

                {block.rows.map((row, rowIndex) => (
                  <div key={row.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">{`R${rowIndex + 1}`}</p>
                      <TinyButton label={strings.blockRemoveRow} onClick={() => update(removeTableRow(document, block.id, rowIndex))} />
                    </div>
                    {row.cells.map((cell, cellIndex) => (
                      <TextPair
                        key={`cell-${cellIndex}`}
                        idBase={`${base}-r${rowIndex}c${cellIndex}`}
                        label={`C${cellIndex + 1}`}
                        value={cell}
                        onChange={(language, next) => update(setTableCellText(document, block.id, rowIndex, cellIndex, language, next))}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          );

        /* ── แผนที่ (รอบที่ 86): ภาพ + คำบรรยาย + ลิงก์เปิดแผนที่ ── */
        case "map":
          return (
            <>
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-caption`}
                label={`caption (${strings.optionalHint})`}
                value={block.caption}
                onChange={(language, next) => update(setBlockText(document, block.id, "caption", language, next))}
              />
              <SingleField
                idBase={`${base}-link-href`}
                label={strings.blockMapLink}
                value={block.linkHref}
                onChange={(next) => update(setBlockString(document, block.id, "linkHref", next))}
              />
              <TextPair
                idBase={`${base}-link-label`}
                label={strings.blockMapLinkText}
                value={block.linkLabel}
                onChange={(language, next) => update(setBlockText(document, block.id, "linkLabel", language, next))}
              />
              <div id={`${base}-image`}>
                <ImageDrop
                  strings={strings}
                  label={strings.blockImageLabel}
                  value={block.image}
                  onChange={(patch) => update(setBlockImage(document, block.id, patch))}
                />
              </div>
            </>
          );

        /* ── ฟอร์ม (รอบที่ 86): เลือกฟอร์มจริงของเว็บที่จะฝัง ── */
        case "form":
          return (
            <>
              <SelectField
                idBase={`${base}-kind`}
                label={strings.blockFormKind}
                value={block.kind}
                options={[
                  { value: "contact", label: strings.blockFormContact },
                  { value: "newsletter", label: strings.blockFormNewsletter },
                  ]}
                onChange={(next) => update(setBlockChoice(document, block.id, "kind", next))}
              />
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-body`}
                label={`body (${strings.optionalHint})`}
                value={block.body}
                onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))}
              />
              <p className="text-fg-muted text-xs">{strings.blockFormHint}</p>
            </>
          );

        /* ── แกลเลอรี (รอบที่ 86): ชุดภาพ + lightbox ── */
        case "gallery":
          return (
            <div className="flex flex-col gap-3">
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <SelectField
                idBase={`${base}-columns`}
                label={strings.blockGalleryColumns}
                value={block.columns}
                options={[2, 3, 4].map((value) => ({ value, label: String(value) }))}
                onChange={(next) => update(setBlockChoice(document, block.id, "columns", Number(next)))}
              />
              {/* รอบที่ 262 — สัดส่วนช่องภาพ: แนวนอน (ภาพถ่าย · ครอปได้) / แนวตั้ง A4 (เอกสาร · ไม่ครอป) */}
              <SelectField
                idBase={`${base}-shape`}
                label={strings.blockGalleryShape}
                value={block.imageShape}
                options={[
                  { value: "landscape", label: strings.blockGalleryShapeLandscape },
                  { value: "portrait", label: strings.blockGalleryShapePortrait },
                ]}
                onChange={(next) => update(setBlockChoice(document, block.id, "imageShape", next))}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockGalleryItems, { n: block.items.length, max: MAX_GALLERY_ITEMS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddImage}
                    disabled={!canAddGalleryItem(document, block.id)}
                    onClick={() => update(addGalleryItem(document, block.id))}
                  />
                </div>

                {block.items.map((item, index) => (
                  <div key={item.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">{fillTemplate(strings.blockItemNumber, { n: index + 1 })}</p>
                      <TinyButton label={strings.blockRemoveImage} onClick={() => update(removeGalleryItem(document, block.id, index))} />
                    </div>
                    <div id={`${base}-img-${index}`}>
                      <ImageDrop
                        strings={strings}
                        compact
                        label={strings.blockImageLabel}
                        value={item.image}
                        onChange={(patch) => update(setGalleryItemImage(document, block.id, index, patch))}
                      />
                    </div>
                    <TextPair
                      idBase={`${base}-cap-${index}`}
                      label={`caption (${strings.optionalHint})`}
                      value={item.caption}
                      onChange={(language, next) => update(setGalleryItemCaption(document, block.id, index, language, next))}
                    />
                  </div>
                ))}
              </div>
            </div>
          );

        case "rosterText":
          return (
            <div className="flex flex-col gap-3">
              <TextPair
                idBase={`${base}-heading`}
                label={`heading (${strings.optionalHint})`}
                value={block.heading}
                onChange={(language, next) => update(setBlockText(document, block.id, "heading", language, next))}
              />
              <TextPair
                idBase={`${base}-body`}
                label={`body (${strings.optionalHint})`}
                value={block.body}
                onChange={(language, next) => update(setBlockText(document, block.id, "body", language, next))}
              />
              <SelectField
                idBase={`${base}-columns`}
                label={strings.blockRosterColumns}
                value={block.columns}
                options={[2, 3, 4].map((value) => ({ value, label: String(value) }))}
                onChange={(next) => update(setRosterColumns(document, block.id, Number(next)))}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-fg-muted text-xs font-semibold">
                    {fillTemplate(strings.blockRosterMembers, { n: block.members.length, max: MAX_ROSTER_MEMBERS })}
                  </p>
                  <TinyButton
                    label={strings.blockAddMember}
                    disabled={!canAddRosterMember(document, block.id)}
                    onClick={() => update(addRosterMember(document, block.id))}
                  />
                </div>

                {block.members.map((member, index) => (
                  <div key={member.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-fg-muted text-xs font-semibold">{fillTemplate(strings.blockMemberNumber, { n: index + 1 })}</p>
                      <TinyButton label={strings.blockRemoveMember} onClick={() => update(removeRosterMember(document, block.id, index))} />
                    </div>
                    <TextPair
                      idBase={`${base}-person-${index}-name`}
                      label={strings.blockMemberName}
                      value={member.name}
                      onChange={(language, next) => update(setRosterMemberText(document, block.id, index, "name", language, next))}
                    />
                    <TextPair
                      idBase={`${base}-person-${index}-role`}
                      label={strings.blockMemberRole}
                      value={member.role}
                      onChange={(language, next) => update(setRosterMemberText(document, block.id, index, "role", language, next))}
                    />
                    <div id={`${base}-person-${index}-image`}>
                      <ImageDrop
                        strings={strings}
                        compact
                        label={strings.blockMemberPhotoHint}
                        value={member.image}
                        onChange={(patch) => update(setRosterMemberImage(document, block.id, index, patch))}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );

        /*
          แถว (คอลัมน์) — X1.1
          ผู้ใช้สั่ง: "กดส่วนไหนให้ส่วนนั้นออกมาปรับแต่ง" ⇒ แผงนี้จัดการเฉพาะ "โครงของแถว"
          (จำนวนคอลัมน์ · ความกว้าง · ลบ) ส่วนข้อความของบล็อกลูกให้เลือกบล็อกนั้นในเลเยอร์แล้วแก้ตามปกติ
        */
        case "row":
          return (
            <div className="flex flex-col gap-2">
              <p className="text-fg text-xs font-semibold">{fillTemplate(strings.rowColumnsCount, { n: block.columns.length })}</p>

              {block.columns.map((column, index) => {
                const removable = canRemoveColumn(document, block.id, column.id);
                return (
                  <div key={column.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-2">
                    <p className="text-fg-muted text-xs font-semibold">{fillTemplate(strings.columnLabel, { n: index + 1 })}</p>
                    <SelectField
                      idBase={`${base}-col-${index}-width`}
                      label={strings.columnWidthLabel}
                      value={column.width}
                      options={STYLE_CHOICES.columnWidth}
                      onChange={(next) => update(setColumnWidth(document, block.id, column.id, next as BlockColumnWidth))}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-fg-muted text-[11px]">
                        {column.blocks.length === 0
                          ? strings.columnEmpty
                          : `${fillTemplate(strings.blocksCount, { n: column.blocks.length })} · ${strings.columnHasBlocks}`}
                      </span>
                      <TinyButton label={strings.removeColumn} disabled={!removable} onClick={() => update(removeColumn(document, block.id, column.id))} />
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-2">
                <TinyButton
                  label={strings.addColumn}
                  disabled={block.columns.length >= MAX_COLUMNS}
                  onClick={() => update(addColumn(document, block.id))}
                />
                <p className="text-fg-muted text-[11px]">{strings.rowHint}</p>
              </div>
            </div>
          );

      }
    })();

    return (
      <div className="flex flex-col gap-3">
        {content}
        <hr className="border-line" />
        {visibilitySection}
        {block.type === "marketplaceLinks" ? null : styleSection}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* แถบสถานะ + ปุ่มหลัก */}
      <div className="border-line bg-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3">
        <div className="flex flex-col">
          <p className="text-fg-muted text-xs">{strings.builderIntro}</p>
          <p className="text-fg text-xs">
            {publishedAt === null ? strings.notPublishedYet : fillTemplate(strings.publishedStatus, { time: formatBangkokStamp(publishedAt) })}
            {draftUpdatedAt === null ? "" : ` · ${fillTemplate(strings.draftStatus, { time: formatBangkokStamp(draftUpdatedAt) })}`}
          </p>
          <p className="text-fg text-xs">
            {/* นับรวมบล็อกที่ซ้อนในคอลัมน์ (X1.1) — ตัวเลขเดียวกับที่หน้าจอ/ด่านตรวจใช้ */}
            {fillTemplate(strings.blocksCount, { n: countBlocks(document.blocks) })} ·{" "}
            {errors.length > 0 ? `${strings.errorTitle}: ${errors.length}` : `${strings.warningCount.replace("{count}", String(warnings.length))}`}
            {missingEnglishCount(issues) > 0 ? ` · EN ${missingEnglishCount(issues)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin" className="text-link focus-visible:ring-ring text-sm font-semibold underline underline-offset-4">
            {strings.builderBack}
          </Link>
        </div>
      </div>

      <StatusPanel state={publishStateForDisplay} strings={strings} />

      {/* คำเตือน "ส่วนที่เทมเพลตยังไม่ครอบคลุม" (S2 รอบที่ 83) — ต้องเห็นก่อนกดเผยแพร่ */}
      {coverage === undefined ? null : <TemplateCoverageNote {...coverage} />}

      {/*
        ตั้งเวลาเผยแพร่ (X2.7 ส่วนที่ 1) — แสดงเฉพาะเมื่อหน้าจอส่งค่า `schedule` มา (แบบเดียวกับสวิตช์เว็บจริง)
        · ช่องเวลาเป็น `datetime-local` ⇒ ผู้ใช้เห็น "เวลาท้องถิ่นของตัวเอง"
          แล้วหน้าจอแปลงเป็น epoch ms ก่อนส่ง (ฝั่งเซิร์ฟเวอร์จึงไม่ต้องเดาเขตเวลา)
        · กด "ตั้งกำหนด" = บันทึกฉบับร่างบนหน้าจอก่อน แล้วจึงตั้งกำหนด ⇒ สิ่งที่เห็น = สิ่งที่จะขึ้นเว็บ
      */}
      {schedule === undefined ? null : (
        <section className="border-line bg-surface flex flex-col gap-3 rounded-2xl border p-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-fg text-sm font-semibold">{strings.scheduleTitle}</h2>
            <p className={`text-xs font-semibold ${currentSchedule === null ? "text-fg-muted" : "text-fg"}`}>
              {currentSchedule === null
                ? strings.scheduleNone
                : fillTemplate(strings.scheduleAt, { time: scheduleStamp(currentSchedule.at) })}
            </p>
            {currentSchedule === null || currentSchedule.by === null ? null : (
              <p className="text-fg-muted text-xs">{fillTemplate(strings.scheduleBy, { email: currentSchedule.by })}</p>
            )}
            <p className="text-fg-muted text-xs">{strings.scheduleHint}</p>
          </div>

          {scheduleState.status === "failed" ? (
            <p className="text-brand-red text-xs">{scheduleProblemLabel(strings, scheduleState.problem)}</p>
          ) : null}
          {scheduleState.status === "scheduled" ? <p className="text-fg text-xs">{strings.scheduleSaved}</p> : null}
          {scheduleState.status === "cleared" ? <p className="text-fg-muted text-xs">{strings.scheduleCleared}</p> : null}

          <div className="flex flex-wrap items-end gap-3">
            <form action={scheduleAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="intent" value="set" />
              <input type="hidden" name="page" value={page} />
              <input type="hidden" name="payload" value={payload} />
              <input type="hidden" name="version" value={effectiveVersion ?? ""} />
              {/*
                epoch ms ของเวลาที่ผู้ใช้เลือก — คำนวณฝั่งเบราว์เซอร์เท่านั้น
                (ค่าเริ่มต้นเป็นสตริงว่าง ⇒ เรนเดอร์ฝั่งเซิร์ฟเวอร์กับไฮเดรตได้ผลตรงกัน ไม่มี mismatch)
              */}
              <input
                type="hidden"
                name="at"
                value={scheduleInput === "" ? "" : String(new Date(scheduleInput).getTime())}
              />
              <div className="flex flex-col gap-1">
                <label htmlFor="builder-schedule-at" className="text-fg-muted text-xs">
                  {strings.scheduleInputLabel}
                </label>
                <input
                  id="builder-schedule-at"
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(event) => setScheduleInput(event.target.value)}
                  className="border-line bg-surface text-fg focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs focus-visible:ring-2 focus-visible:outline-none"
                />
              </div>
              <SubmitButton
                label={strings.scheduleSet}
                pendingLabel={strings.scheduling}
                tone="outline"
                disabled={emptyDocument || activeConflict !== null}
              />
            </form>
            {emptyDocument ? (
              <p className="text-brand-red text-xs font-semibold" role="alert" data-schedule-blocked="empty">
                {strings.publishBlockedEmpty}
              </p>
            ) : null}

            {currentSchedule === null ? null : (
              <form action={scheduleAction}>
                <input type="hidden" name="intent" value="clear" />
                <input type="hidden" name="page" value={page} />
                <button
                  type="submit"
                  className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                >
                  {strings.scheduleClear}
                </button>
              </form>
            )}
          </div>
        </section>
      )}

      <StatusPanel state={restoreState} strings={strings} />
      <StatusPanel state={migrateState} strings={strings} />

      {/*
        การ์ด "รุ่นข้อมูลที่เก็บไว้" (X1.1)
        - ตัวอ่านย้ายรุ่นให้อัตโนมัติทุกครั้ง ⇒ หน้าจอนี้ไม่พังเพราะข้อมูลเก่า
        - แต่ข้อมูลในฐานข้อมูลยังเป็นรุ่นเก่าค้างอยู่ → ให้ผู้ใช้กดย้ายให้สะอาด (มี audit + ไม่แตะประวัติ)
      */}
      {storedVersions === undefined ? null : (
        <section className="border-line bg-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-fg text-sm font-semibold">{strings.versionTitle}</p>
            <p className="text-fg-muted text-xs">
              {fillTemplate(strings.versionLine, {
                draft: storedVersions.draft === null ? 0 : storedVersions.draft.total,
                published: storedVersions.published === null ? 0 : storedVersions.published.total,
              })}
            </p>
            <p className="text-fg-muted text-xs">
              {legacyStoredBlocks > 0
                ? `${fillTemplate(strings.versionLegacy, {
                    n: legacyStoredBlocks,
                    version: legacyStoredVersion,
                    current: BLOCK_SCHEMA_VERSION,
                  })} · ${strings.versionMigrateHint}`
                : fillTemplate(strings.versionCurrent, { current: BLOCK_SCHEMA_VERSION })}
            </p>
          </div>
          <form action={migrateAction} className="flex items-center gap-2">
            <input type="hidden" name="page" value={page} />
            <input type="hidden" name="version" value={effectiveVersion ?? ""} />
            <button
              type="submit"
              disabled={legacyStoredBlocks === 0}
              className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              {strings.versionMigrate}
            </button>
          </form>
        </section>
      )}

      {/*
        โครงหน้า (ผู้ใช้สั่ง รอบที่ 44): "เมนูที่ใช้ปรับแต่ง … เอามาไว้ข้าง ๆ · กดส่วนไหนให้ส่วนนั้นออกมาปรับแต่ง"
        ⇒ พรีวิวอยู่ซ้าย (กว้างที่สุด) · **แผงปรับแต่งอยู่ขวา** เลื่อนตามได้
        ⇒ และ "หน้า home ปรับแต่งล้น ต้องสกอลข้าง" ⇒ ทุกช่องใส่ `min-w-0` + ให้ข้อความตัดบรรทัด
           (สาเหตุเดิม: ชื่อบล็อกยาวในคอลัมน์แคบ ดันให้เกิดแถบเลื่อนแนวนอนทั้งหน้า)

        รอบที่ 334 (คำเจ้าของ): ลดการเลื่อนหน้าเว็บระหว่างแก้บล็อก
        - จอใหญ่ = **split view**: กริดสูงพอดีวิวพอร์ต · พรีวิวอยู่ครึ่งซ้ายเต็มความสูง
        - แผงขวาแบ่งเป็น "เลเยอร์" (พับได้ · สูงจำกัด) + "ตั้งค่าบล็อกที่เลือก" (เลื่อนในตัวเอง)
        ⇒ พรีวิวไม่หลุดจอ และไม่ต้องเลื่อนหน้าเว็บขึ้นลงเพื่อดูตัวอย่าง
      */}
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_320px] md:items-start xl:grid-cols-[minmax(0,1fr)_360px] lg:h-[calc(100dvh-8rem)] lg:min-h-[560px] lg:grid-rows-[auto_minmax(0,1fr)] lg:items-stretch">
        {/* เลเยอร์ */}
        <section
          className="border-line bg-surface flex min-w-0 flex-col gap-2 rounded-2xl border p-3 md:col-start-2 md:row-start-1"
          data-layers-panel={layersOpen ? "open" : "closed"}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="text-fg text-sm font-semibold">{strings.layers}</h2>
              <p className="text-fg-muted text-[11px]">{fillTemplate(strings.blocksCount, { n: document.blocks.length })}</p>
            </div>
            <button
              type="button"
              aria-expanded={layersOpen}
              aria-controls="builder-layers-body"
              onClick={() => setLayersOpen((current) => !current)}
              className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              <span aria-hidden="true">{layersOpen ? "▾ " : "▸ "}</span>
              {layersOpen ? strings.layersHide : strings.layersShow}
            </button>
          </div>

          {layersOpen ? (
            <div
              id="builder-layers-body"
              className="flex min-h-0 flex-col gap-2 lg:max-h-[35dvh] lg:overflow-y-auto lg:overscroll-contain"
            >
          {/* เลเยอร์แบบซ้อนได้ (X1.1) — คอมโพเนนต์แยก เพื่อไม่ให้ไฟล์นี้ยาวเกินจำเป็น */}
          <BlockLayerList
            document={document}
            selectedId={selectedId}
            strings={strings}
            onSelect={(blockId) => {
              setSelectedId(blockId);
              setSelectedCard(null);
              /*
                รอบที่ 230/232: เลือกซ้ำบล็อกเดิมก็ต้องเลื่อนไปหาใหม่ + ส่ง **ทันที** ไม่รอ debounce 250ms
                (ตัวจับเวลาถูกยกเลิกได้ถ้ามีการอัปเดตอื่นแทรก ⇒ เจ้าของเจออาการ "คลิกในรายการแล้วไม่วิ่งตาม")
              */
              const nextTick = selectTick + 1;
              setSelectTick(nextTick);
              const previewWindow = frameRef.current?.contentWindow;
              if (previewWindow !== null && previewWindow !== undefined) {
                previewWindow.postMessage(
                  { type: PREVIEW_MESSAGE, document, selectedId: blockId, selectTick: nextTick },
                  window.location.origin,
                );
              }
            }}
            onMove={(blockId, delta) => update(moveBlock(document, blockId, delta))}
            onDuplicate={(blockId) => update(duplicateBlock(document, blockId))}
            onRemove={(blockId) => {
              /*
                ⚠️ ต้องใช้ functional update (รอบที่ 322)
                เดิม `update(removeBlock(document, blockId))` ใช้ `document` จาก closure
                ⇒ ถ้ากดลบบล็อกสองอันใน tick เดียว (สคริปต์/อีเวนต์เร็ว) ตัวที่สองเห็นเอกสารชุดเก่า
                  แล้วเขียนทับ ⇒ การลบครั้งแรกหายเงียบ ๆ
                รอบที่ 323: เก็บสำเนา + ตำแหน่งเดิมไว้ทำ "เลิกทำ" ก่อนลบจริง
              */
              const removal = removeBlockWithUndo(document, blockId);
              setDocument((current) => removeBlock(current, blockId));
              if (removal !== null) {
                setUndoRemoval({ removal: removal.removed, expiresAt: Date.now() + DELETE_UNDO_MS });
                setUndoProblem(false);
              }
              if (blockId === selectedId) setSelectedId("");
            }}
            onMoveTo={(blockId, target: BlockLocation) => update(moveBlockToLocation(document, blockId, target))}
          />
          {/* เลย์เอาต์ของหน้า (X1.8) — ตั้งระดับหน้า ไม่ใช่ระดับบล็อก ⇒ อยู่ใต้รายการบล็อก (ให้เลือกบล็อกได้ก่อน) */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="builder-layout" className="text-fg-muted text-xs">
              {strings.layoutLabel}
            </label>
            <select
              id="builder-layout"
              value={layoutOf(document, "th")}
              onChange={(event) => update(setPageLayout(document, event.target.value as PageLayout, "th"))}
              className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              {LAYOUT_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>

            {/* เลย์เอาต์ของหน้าอังกฤษแยกได้ (รอบที่ 92) — ค่าเริ่มต้น = ใช้ค่าเดียวกับไทย */}
            <label htmlFor="builder-layout-en" className="text-fg-muted text-xs">
              {strings.layoutLabelEn}
            </label>
            <select
              id="builder-layout-en"
              value={layoutOf(document, "en")}
              onChange={(event) => update(setPageLayout(document, event.target.value as PageLayout, "en"))}
              className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              {LAYOUT_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
            <p className="text-fg-muted text-xs">{strings.layoutHint}</p>
          </div>

          {/*
            ⚠️ รอบที่ 56: "แถบเมนู" และ "ป้ายประกาศ" ย้ายไปหน้าจอ "ส่วนกลางของเว็บ" (/admin/builder/chrome)
            หน้าจอนี้เหลือเฉพาะ "เนื้อหาของหน้า" (บล็อก) ตามที่ผู้ใช้สั่ง —
            *"เราควรเห็นแค่ navbar เมื่อเราจัดการ navbar … ไม่ตรงวัตถุประสงค์"*
          */}

          {/* เพิ่มบล็อกใหม่ */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="builder-add-type" className="text-fg-muted text-xs">
              {strings.chooseBlockType}
            </label>
            <div className="flex gap-2">
              <select
                id="builder-add-type"
                value={newBlockType}
                onChange={(event) => setNewBlockType(event.target.value as BlockType)}
                /* `scroll-mt-28` = สมอยเป้าหมายของป้าย "ส่วนที่เทมเพลตยังไม่ครอบคลุม" (D-252-2)
                   ให้พาไปที่แผงนี้โดยไม่ถูกหัวเว็บแบบติดหนึบของหลังบ้านบัง */
                className="border-line bg-surface text-fg focus-visible:ring-ring w-full scroll-mt-28 rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                {BLOCK_CATALOG.map((entry) => (
                  <option key={entry.type} value={entry.type}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <TinyButton
                label={strings.addBlockSubmit}
                onClick={() => {
                  /* เพิ่มที่ "ตำแหน่งที่เลือกไว้" ได้ (X1.1) — ต่อท้ายหน้า หรือต่อท้ายคอลัมน์ของแถว */
                  const target =
                    addTarget === "root"
                      ? null
                      : (() => {
                          const [rowId, columnId] = addTarget.split(":");
                          const row = document.blocks.find((block) => block.id === rowId);
                          const column = row !== undefined && isRowBlock(row) ? row.columns.find((entry) => entry.id === columnId) : undefined;
                          return {
                            rowId: rowId ?? null,
                            columnId: columnId ?? null,
                            index: column?.blocks.length ?? MAX_BLOCKS_PER_COLUMN,
                          };
                        })();

                  /* ยิงที่เป้าหมายก่อน · ถ้าเป้าหมายหายไป (คอลัมน์ถูกลบ) ให้ถอยไปวางระดับหน้า — ปุ่มต้องไม่เงียบ */
                  const attempt = insertBlockAt(document, newBlockType, target);
                  const result = target !== null && attempt.blockId === null ? insertBlockAt(document, newBlockType, null) : attempt;
                  update(result.document);
                  if (result.blockId !== null) {
                    setSelectedId(result.blockId);
                    setSelectedCard(null);
                  }
                }}
              />
            </div>
            {/* เลือกที่วาง — จำเป็นเมื่อหน้ามี "แถว" (ไม่งั้นจะเพิ่มได้แค่ระดับหน้า) */}
            <label htmlFor="builder-add-target" className="text-fg-muted text-xs">
              {strings.addTargetLabel}
            </label>
            <select
              id="builder-add-target"
              value={addTarget}
              onChange={(event) => setAddTarget(event.target.value)}
              className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              <option value="root">{strings.addTargetRoot}</option>
              {document.blocks.map((block, rowIndex) =>
                isRowBlock(block)
                  ? block.columns.map((column, columnIndex) => (
                      <option key={`${block.id}:${column.id}`} value={`${block.id}:${column.id}`}>
                        {fillTemplate(strings.addTargetColumn, { row: rowIndex + 1, column: columnIndex + 1 })}
                      </option>
                    ))
                  : null,
              )}
            </select>
            <p className="text-fg-muted text-xs">{BLOCK_CATALOG.find((entry) => entry.type === newBlockType)?.hint ?? ""}</p>
          </div>

          {/*
            ── แถว "แถบเปิดหน้าแรก (hero)" — บอกความจริงว่าส่วนบนสุดไม่ใช่บล็อก (รอบที่ 250) ─────────
            เคสจริงจากเจ้าของ: *"ผมว่าเราขาดบล็อคนึงรึเปล่า บล็อคที่ต่อจากสไลด์ …"*
            ⇒ hero ไม่ใช่บล็อกโดยมติรอบ 217 (เจ้าของเดียว = `/admin/hero`) แต่ในตัวสร้างเดิม **มองไม่เห็นเลย**
              ⇒ ผู้ใช้ที่แก้หน้าแรกจากที่นี่ไม่รู้ว่ามีส่วนนี้/แก้ที่ไหน · แถวนี้ไม่ลาก/ไม่เลือกได้ (เป็นข้อมูลอย่างเดียว)
            ⚠️ ถ้าวันหนึ่ง hero กลายเป็นบล็อกจริง ต้องลบแถวนี้ทิ้งพร้อมกัน (เทสต์บังคับว่ามีลิงก์ครบสองทาง)
          */}
          <div className="border-line bg-bg-subtle flex flex-col gap-1 rounded-xl border border-dashed p-3" data-hero-row="">
            <p className="text-fg text-xs font-semibold">
              <span aria-hidden="true">① </span>
              {strings.builderHeroRowTitle}
            </p>
            <p className="text-fg-muted text-xs">{strings.builderHeroRowHint}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <Link
                href="/admin/hero"
                className="border-line-strong text-fg hover:bg-bg-subtle focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                data-hero-link="slides"
              >
                {strings.builderHeroEditSlides}
              </Link>
              <Link
                href="/admin/hero#hero-texts"
                className="border-line-strong text-fg hover:bg-bg-subtle focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                data-hero-link="texts"
              >
                {strings.builderHeroEditTexts}
              </Link>
            </div>
          </div>

          {/* ลบแล้วยัง "เลิกทำ" ได้ใน 8 วินาที — ก่อน autosave รอบถัดไปกลายเป็นของถาวร (รอบที่ 323) */}
          {undoRemoval === null ? null : (
            <div
              className="border-line bg-surface-raised flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed p-2"
              role="status"
            >
              <p className={`text-xs font-semibold ${undoProblem ? "text-brand-red" : "text-fg"}`}>
                {undoProblem ? strings.draftUndoExpired : strings.draftUndoDelete}
              </p>
              <TinyButton
                label={undoProblem ? strings.draftUndoDismiss : strings.draftUndoAction}
                onClick={() => {
                  if (undoProblem) {
                    setUndoRemoval(null);
                    setUndoProblem(false);
                    return;
                  }
                  undoDelete();
                }}
                active={!undoProblem}
              />
            </div>
          )}

            </div>
          ) : (
            <p className="text-fg-muted text-xs">{strings.layersCollapsed}</p>
          )}
        </section>

        {/* พรีวิวเหมือนหน้าเว็บจริง (โหลดในเปลือกเว็บจริงผ่าน iframe) */}
        {/*
          โหมดเต็มหน้าจอ: ต้องเป็น overlay ที่ **ยึดขนาดตามวิวพอร์ต** (`fixed inset-0 h-dvh overflow-hidden`)
          ⇒ ช่องพรีวิวมีความสูงจำกัดแน่นอน · iframe ใช้ `h-full` ได้โดยไม่เกิดลูปวัดขนาด
          (รอบที่ 39: เติม `h-dvh overflow-hidden` กัน "overflow ลากยาวไม่สิ้นสุด")
        */}
        <section
          className={
            fullscreen
              ? "bg-bg fixed inset-0 z-50 flex h-dvh flex-col gap-2 overflow-hidden p-2 sm:p-3"
              /*
                `md:row-span-2` = อยู่ข้างเลเยอร์ + ตั้งค่า (สองแถวของคอลัมน์ขวา)
                `lg:h-full` = ใน split view พรีวิวสูงเต็มกริด (พอดีวิวพอร์ต) ⇒ ไม่หลุดจอขณะแก้
                ⚠️ โครงนี้มีเทสต์ล็อกที่ `scripts/test-preview-rail.ts` — แก้แล้วต้องอัปเดตเทสต์ด้วย
              */
              : "border-line bg-surface flex min-w-0 flex-col gap-2 rounded-2xl border p-3 md:col-start-1 md:row-span-2 md:row-start-1 md:self-start lg:h-full lg:min-h-0 lg:self-stretch"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-fg text-sm font-semibold">{strings.previewTitle}</h2>
            <div className="flex flex-wrap gap-1">
              <TinyButton
                label={strings.previewModeDraft}
                onClick={() => setPreviewMode("draft")}
                disabled={previewMode === "draft"}
              />
              <TinyButton
                label={strings.previewModePublished}
                onClick={() => setPreviewMode("published")}
                disabled={previewMode === "published"}
              />
              <TinyButton
                label={strings.previewModeLive}
                onClick={() => setPreviewMode("live")}
                disabled={previewMode === "live"}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {PREVIEW_SIZES.map((entry) => (
                <TinyButton
                  key={entry.key}
                  label={`${strings[entry.labelKey]} ${entry.width}`}
                  active={previewWidth === entry.key}
                  onClick={() => setPreviewWidth(entry.key)}
                  disabled={previewWidth === entry.key}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TinyButton
                label={fullscreen ? strings.exitFullscreen : strings.fullscreen}
                onClick={() => setFullscreen((current) => !current)}
                active={fullscreen}
              />
              <TinyButton label={strings.reloadPreview} onClick={() => setFrameKey((current) => current + 1)} />
              <a
                href={previewSrc}
                target="_blank"
                rel="noreferrer"
                className="text-link focus-visible:ring-ring text-xs font-semibold underline underline-offset-4"
              >
                {strings.openInNewTab}
              </a>
            </div>
          </div>

          <p className="text-fg-muted text-xs">
            {previewMode === "live" ? strings.previewLiveNote : strings.previewNote}{" "}
            <span className="font-mono">
              {fullscreen
                ? strings.fullscreenHint
                : fillTemplate(strings.previewSizeHint, {
                    width: previewSize.width,
                    height: renderedHeight,
                    percent: scalePercent,
                  })}
            </span>
          </p>

          {/*
            ช่องพรีวิว
            - ปกติ: iframe เรนเดอร์ที่ "ความกว้างจริงของจอ" แล้วย่อด้วย transform ⇒ เลย์เอาต์จอใหญ่จริง ไม่ใช่แท็บเล็ต
            - เต็มหน้าจอ: ใช้ **CSS 100%** ล้วน ๆ ไม่วัดขนาดด้วย JS
              ⚠️ บทเรียน รอบที่ 39 (ผู้ใช้รายงาน "overflow ลากยาวลงมาแบบ infinity"):
                 เดิมตั้งความสูง iframe = ความสูงช่องที่วัดได้ ⇒ วัด → ตั้ง → วัด วนกันไม่จบ (feedback loop กับ ResizeObserver)
                 แก้โดยไม่คำนวณขนาดในโหมดเต็มหน้าจอเลย ⇒ ลูปเกิดขึ้นไม่ได้เชิงโครงสร้าง
          */}
          {/* ช่องพรีวิว: เดสก์ท็อปให้กินความสูงที่เหลือของคอลัมน์ (flex-1) ⇒ ยืดลงเท่ากล่องตั้งค่า · เลื่อนในช่องได้ */}
          <div
            ref={paneRef}
            className={`admin-preview-pane bg-bg-subtle rounded-xl p-2 ${fullscreen ? "min-h-0 flex-1" : "md:min-h-0 md:flex-1"}`}
          >
            {fullscreen ? (
              <iframe
                key={`${previewMode}-${frameKey}`}
                ref={frameRef}
                src={previewSrc}
                onLoad={onFrameLoad}
                title={strings.previewTitle}
                className="bg-bg h-full w-full rounded-lg border-0"
              />
            ) : (
              <div className="mx-auto" style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}>
                <iframe
                  key={`${previewMode}-${frameKey}`}
                  ref={frameRef}
                  src={previewSrc}
                  onLoad={onFrameLoad}
                  title={strings.previewTitle}
                  style={{
                    width: `${previewSize.width}px`,
                    height: `${renderedHeight}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                  }}
                  className="bg-bg rounded-lg border-0"
                />
              </div>
            )}
          </div>
        </section>

        {/*
          แผงตั้งค่า (ผู้ใช้สั่ง รอบที่ 49): **กดในเลเยอร์ → ตั้งค่าขึ้นที่นี่**
          - เลือก "ป้ายประกาศเข้าเว็บ" ในเลเยอร์ (หรือคลิกป้ายในพรีวิว) ⇒ แผงนี้สลับมาเป็นเมนูป้าย
          - เลือกบล็อก ⇒ แผงนี้เป็นตั้งค่าของบล็อกนั้น
          ⇒ มี "ที่ตั้งค่า" ที่เดียว อ่านง่าย ไม่ต้องไปหาหน้าต่างอื่น
        */}
        <section
          ref={noticePanelRef}
          className="border-line bg-surface flex min-w-0 flex-col gap-3 rounded-2xl border p-3 md:col-start-2 md:row-start-2 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-gutter:stable]"
          data-inspector-scroll=""
        >
          <h2 className="text-fg text-sm font-semibold">{strings.inspector}</h2>
          {selected === null ? (
            <p className="text-fg-muted text-xs">{strings.inspectorHint}</p>
          ) : (
            <>
              <p className="text-fg-muted text-xs">
                {BLOCK_CATALOG.find((entry) => entry.type === selected.type)?.label ?? selected.type}
              </p>
              {renderInspector(selected)}
            </>
          )}
        </section>
      </div>

      {/* conflict จากอีกแท็บ/อีกคน — หยุด autosave และให้ผู้ใช้เลือกโหลดใหม่/บันทึกทับ (รอบที่ 323) */}
      {activeConflict === null ? null : (
        <div className="border-brand-red bg-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3" role="alert">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-brand-red text-sm font-semibold">{strings.draftConflictTitle}</p>
            <p className="text-fg-muted text-xs">{strings.draftConflictHint}</p>
            {activeConflict.updatedBy === null ? null : (
              <p className="text-fg-muted text-[11px]">
                {activeConflict.updatedBy}
                {activeConflict.updatedAt === null ? "" : ` · ${shortTimeOf(activeConflict.updatedAt) ?? ""}`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              {strings.draftConflictReload}
            </button>
            <TinyButton label={strings.draftConflictOverwrite} onClick={() => void forceSave()} active />
          </div>
        </div>
      )}

      {/*
        ── ปุ่มเดียว: "เผยแพร่" (มติเจ้าของ 2026-10-09 · รอบที่ 240) ─────────────────────────
        ถอด "บันทึกฉบับร่าง" ออก — งานที่ยังไม่กดเผยแพร่ถูกเก็บให้เองด้วย **บันทึกอัตโนมัติ** (3 วิ)
        ⇒ ผู้ใช้เหลือการตัดสินใจเดียว: "ขึ้นเว็บได้หรือยัง" (ปุ่มซ้ำซ้อนคือสิ่งที่ทำให้คนบรีฟงง)
        ⚠️ ยังเรียก Server Action ตัวเดิม (saveDraft ใช้ภายใน autosave · publish = บันทึก + ขึ้นเว็บ)
      */}
      <div className="border-line bg-surface flex flex-wrap items-center gap-3 rounded-2xl border p-3">
        <form
          action={publishActionState}
          onSubmit={() => {
            /* จำเอกสารที่ส่งไปจริง — ใช้ตั้ง "ฉบับที่บันทึกแล้ว" เมื่อ action ตอบกลับ (X1.5) */
            pendingSaveRef.current = document;
          }}
        >
          <input type="hidden" name="page" value={page} />
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="version" value={effectiveVersion ?? ""} />
          <SubmitButton
            label={strings.publish}
            pendingLabel={strings.publishing}
            tone="brand"
            disabled={emptyDocument || activeConflict !== null}
          />
        </form>

        {/* บอกล่วงหน้าว่ากดแล้วจะเกิดอะไร (หน้าแรก = ขึ้นเว็บ · หน้าอื่น = เก็บไว้) — จอต้องไม่โกหก */}
        <p className="text-fg-muted text-xs" data-publish-hint={publishLive ? "live" : "saved-only"}>
          {publishLive ? strings.publishHintLive : strings.publishHintSavedOnly}
        </p>
        {emptyDocument ? (
          <p className="text-brand-red text-xs font-semibold" role="alert" data-publish-blocked="empty">
            {strings.publishBlockedEmpty}
          </p>
        ) : null}

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <p className={`text-xs font-semibold ${dirty ? "text-fg" : "text-fg-muted"}`}>
            {dirty ? fillTemplate(strings.draftUnsavedCount, { count: unsavedCount }) : strings.draftAllSaved}
          </p>
          {dirty ? <p className="text-fg-muted text-[11px]">{diffSummaryLine(unsavedDiff, strings)}</p> : null}

          <div className="text-fg-muted flex flex-wrap items-center gap-2 text-[11px]">
            <button
              type="button"
              aria-pressed={autosaveEnabled}
              onClick={() => setAutosaveEnabled((current) => !current)}
              className={
                autosaveEnabled
                  ? "bg-brand-red text-on-brand focus-visible:ring-ring rounded-lg px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                  : "border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              }
            >
              {autosaveEnabled ? strings.draftAutosaveOn : strings.draftAutosaveOff}
            </button>

            <span aria-live="polite">
              {autosave.status === "saving" ? strings.draftAutosaveSaving : null}
              {autosave.status === "saved" ? fillTemplate(strings.draftAutosaveSaved, { time: shortTimeOf(autosave.at) ?? "" }) : null}
              {autosave.status === "failed" ? strings.draftAutosaveFailed : null}
              {autosave.status === "idle" && autosaveDecision === "blocked-errors" ? strings.draftAutosaveBlocked : null}
              {autosave.status === "idle" && autosaveDecision !== "blocked-errors" && autosaveDecision !== "blocked-conflict"
                ? fillTemplate(strings.draftAutosaveHint, { seconds: Math.round(AUTOSAVE_DELAY_MS / 1000) })
                : null}
            </span>

            <span>{fillTemplate(strings.draftLastSaved, { time: shortTimeOf(draftUpdatedAt) ?? "—" })}</span>
          </div>
        </div>

        {warnings.length > 0 ? (
          <p className="text-fg-muted text-xs">{fillTemplate(strings.warningCount, { count: warnings.length })}</p>
        ) : null}
      </div>

      {/*
        ประวัติการเผยแพร่ + "เทียบก่อนกู้คืน" (X1.5)
        ผู้ใช้สั่ง: ควรเห็นก่อนว่ากู้คืนแล้วอะไรจะเปลี่ยน — ไม่ใช่กดแล้วรู้ทีหลัง
        ⇒ ต่อรุ่นมี 2 ทาง: "เทียบกับฉบับร่าง" (อ่านล้วน) แล้วค่อยกด "กู้คืน" ในแผงเทียบ
      */}
      <section className="border-line bg-surface flex flex-col gap-2 rounded-2xl border p-3">
        <h2 className="text-fg text-sm font-semibold">{strings.revisions}</h2>

        {/*
          ── นโยบายเพดานประวัติ + ทางล้างด้วยมือ (รอบที่ 249) ─────────────────────────────
          เคสจริงจากเจ้าของ: *"ประวัติการเผยแพร่ นี่เก็บ log จริง แต่ก็ค่อย ๆ ยืดมาเต็มเลยครับ
          ควรมีลอจิกลบหรือล้างออกบ้าง"*
          ⇒ (1) ระบบตัดรุ่นเก่าอัตโนมัติเมื่อกดเผยแพร่ (เพดานมาจาก `MAX_PAGE_REVISIONS` ค่าคงที่ตัวเดียว)
             (2) ปุ่มล้างด้วยมือ (ต้องติ๊กยืนยัน · เก็บรุ่นล่าสุดไว้เสมอ)
             (3) รายการสูงสุด `HISTORY_PANEL_LIMIT` และเลื่อนในกรอบ ⇒ แผงไม่ยืดจนดันหน้าจอ
        */}
        {revisions.length === 0 ? (
          <p className="text-fg-muted text-xs">{strings.noRevisions}</p>
        ) : (
          <p className="text-fg-muted text-xs" data-history-note="">
            {fillTemplate(strings.historyShown, { shown: HISTORY_PANEL_LIMIT, max: MAX_PAGE_REVISIONS })}
          </p>
        )}

        {historyNotice === "needs-confirm" ? (
          <p className="text-brand-red text-xs" data-history-notice="needs-confirm">
            {strings.historyPruneNeedsConfirm}
          </p>
        ) : null}
        {historyNotice === "nothing" ? (
          <p className="text-fg-muted text-xs" data-history-notice="nothing">
            {strings.historyPruneNothing}
          </p>
        ) : null}
        {historyNotice === "pruned" ? (
          <p className="text-fg-muted text-xs" data-history-notice="pruned">
            {strings.historyPruned}
          </p>
        ) : null}

        {revisions.length === 0 ? null : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {revisions.map((entry) => (
              <li key={entry.revision} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-fg-muted text-xs">
                  {fillTemplate(strings.revisionLabel, {
                    revision: entry.revision,
                    blocks: entry.blockCount,
                    time: formatBangkokStamp(entry.createdAt),
                  })}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <form action={compareAction}>
                    <input type="hidden" name="page" value={page} />
                    <input type="hidden" name="revision" value={entry.revision} />
                    <input type="hidden" name="payload" value={payload} />
                    <button
                      type="submit"
                      className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {strings.draftCompareOpen}
                    </button>
                  </form>
                  <form action={restoreAction}>
                    <input type="hidden" name="page" value={page} />
                    <input type="hidden" name="revision" value={entry.revision} />
                    <input type="hidden" name="version" value={effectiveVersion ?? ""} />
                    <button
                      type="submit"
                      className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {strings.restoreRevision}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* ล้างประวัติด้วยมือ (รอบที่ 249) — ต้องติ๊กยืนยัน · เก็บรุ่นล่าสุดไว้เสมอ */}
        {revisions.length <= 1 ? null : (
          <details className="border-line rounded-xl border p-3" data-history-prune="">
            <summary className="text-fg cursor-pointer text-xs font-semibold">{strings.historyPruneTitle}</summary>
            <form action={clearRevisionHistoryAction} className="mt-2 flex flex-col gap-2" data-history-prune-form="">
              <input type="hidden" name="page" value={page} />
              <p className="text-fg-muted text-xs">{strings.historyPruneHint}</p>
              <label className="text-fg-muted flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  name="confirm"
                  value={PRUNE_HISTORY_CONFIRM_VALUE}
                  required
                  className="border-line accent-brand-red size-4 rounded border"
                />
                {strings.historyPruneConfirm}
              </label>
              <button
                type="submit"
                className="border-line-strong text-fg hover:bg-bg-subtle focus-visible:ring-ring w-fit rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                {strings.historyPruneButton}
              </button>
            </form>
          </details>
        )}

        {compareState.status === "compared" && compareState.compare != null ? (
          <div className="border-line bg-surface-raised flex min-w-0 flex-col gap-2 rounded-xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-fg text-xs font-semibold">
                {fillTemplate(strings.draftCompareTitle, { revision: compareState.compare.revision })}
              </p>
              <button
                type="button"
                onClick={() => setClosedCompare(compareState)}
                className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                {strings.draftCompareClose}
              </button>
            </div>

            {compareState.compare != null && closedCompare !== compareState ? (
              <>
                {compareState.compare.diff === null ? (
                  <p className="text-fg text-xs font-semibold">
                    {compareState.compare.problem === "draft-unreadable" ? strings.draftCompareProblemDraft : strings.draftCompareProblemRead}
                  </p>
                ) : (
                  <>
                    <DocumentDiffView diff={compareState.compare.diff} strings={strings} />
                    <form action={restoreAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="page" value={page} />
                      <input type="hidden" name="revision" value={compareState.compare.revision} />
                      <input type="hidden" name="version" value={effectiveVersion ?? ""} />
                      <button
                        type="submit"
                        className="bg-brand-red text-on-brand focus-visible:ring-ring rounded-lg px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                      >
                        {strings.draftCompareRestore}
                      </button>
                    </form>
                  </>
                )}
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* พรีเซ็ต (แบบสำเร็จ) — ผู้ใช้สั่ง รอบที่ 52 */}
      <section className="border-line bg-surface flex min-w-0 flex-col gap-3 rounded-2xl border p-3 md:col-start-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-fg text-sm font-semibold">{strings.presetsTitle}</h2>
          <p className="text-fg-muted text-xs">{strings.presetsHint}</p>
        </div>

        {/* บันทึกบล็อกที่เลือกเป็นพรีเซ็ต */}
        <form action={savePresetAction} className="flex flex-col gap-2">
          <input type="hidden" name="page" value={page} />
          <input type="hidden" name="blockId" value={selected?.id ?? ""} />
          <input type="hidden" name="payload" value={payload} />
          <label htmlFor="preset-name" className="text-fg-muted text-xs">
            {strings.presetNameLabel}
          </label>
          <input
            id="preset-name"
            name="name"
            type="text"
            placeholder={strings.presetNamePlaceholder}
            className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={selected === null}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {selected === null ? strings.presetSaveNoSelection : strings.presetSave}
          </button>
        </form>

        {presets.length === 0 ? (
          <p className="text-fg-muted text-xs">{strings.presetEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {presets.map((preset) => (
              <li key={preset.id} className="border-line flex min-w-0 flex-col gap-1 rounded-lg border p-2">
                <span className="text-fg text-xs font-semibold break-words">{preset.name}</span>
                <span className="text-fg-muted text-[11px]">
                  {BLOCK_CATALOG.find((entry) => entry.type === preset.blockType)?.label ?? preset.blockType} ·{" "}
                  {fillTemplate(strings.presetSavedAt, { time: formatBangkokDate(preset.createdAt) })}
                </span>
                <div className="flex flex-wrap gap-1">
                  <TinyButton
                    label={strings.presetInsert}
                    onClick={() => {
                      const next = insertPresetBlock(document, preset.block);
                      update(next);
                      setSelectedId(next.blocks[next.blocks.length - 1]?.id ?? selectedId);
                    }}
                  />
                  <TinyButton
                    label={strings.presetReplace}
                    disabled={selected === null}
                    onClick={() => {
                      if (selected === null) return;
                      const next = replaceBlockWithPreset(document, selected.id, preset.block);
                      update(next);
                      setSelectedId(next.blocks.find((block) => block.type === preset.block.type)?.id ?? selectedId);
                    }}
                  />
                  <form action={deletePresetAction}>
                    <input type="hidden" name="id" value={preset.id} />
                    <input type="hidden" name="page" value={page} />
                    <button
                      type="submit"
                      className="border-line text-fg-muted hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {strings.presetDelete}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {warnings.length > 0 ? (
        <section className="border-line bg-surface-raised flex min-w-0 flex-col gap-1 rounded-2xl border p-3 md:col-start-2">
          <p className="text-fg text-sm font-semibold">{strings.warningTitle}</p>
          <ul className="text-fg-muted list-disc pl-5 text-xs">
            {warnings.slice(0, 20).map((issue) => (
              <li key={`${issue.code}-${issue.path}`}>
                {issueLabel(strings, issue.code)} · <span className="font-mono">{issue.path}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
