"use client";

import { useActionState, useState } from "react";

import { saveNewsAction, uploadNewsImageAction } from "@/app/admin/news/actions";
import type { Messages } from "@/lib/i18n/messages/th";
import { AdminToast } from "@/features/admin/ui/admin-toast";
import { CoverImagePicker } from "@/features/admin/ui/cover-image-picker";
import { NewsBodyBlocks } from "@/features/admin/ui/news-body-blocks";
import { NewsPreview, type NewsPreviewSize } from "@/features/admin/ui/news-preview";
import { newsBlocksToEditor, parseNewsEditorBlocks, type NewsEditorBlock } from "@/lib/news/editor-blocks";
import type { NewsBlock } from "@/lib/news/body";
import type { PageSeo } from "@/lib/pages/model";
import { INITIAL_NEWS_SAVE_STATE, INITIAL_NEWS_UPLOAD_STATE } from "@/features/admin/news-state";

/**
 * ฟอร์มแก้ข่าว/กิจกรรม (รอบที่ 123) — **client component** เพราะต้อง
 * 1. ใช้ `useActionState` ⇒ แสดงผลบันทึก/ข้อผิดพลาดโดยไม่ต้องรีเฟรชและ **ไม่เสียสิ่งที่พิมพ์ไว้**
 * 2. ปุ่ม "แทรกภาพนี้" ต้องเติมโทเคน `[[img:…]]` ลงในช่องเนื้อหาตำแหน่งเคอร์เซอร์
 *
 * กติกา: **ข้อความทั้งหมดมาจากพจนานุกรม** (ห้ามพิมพ์ไทยใน .tsx) · สีใช้ token เท่านั้น
 * เนื้อหายังถูกส่งเป็นข้อความธรรมดา ⇒ ฝั่งเซิร์ฟเวอร์แปลงเป็นบล็อกด้วย `newsTextToBlocks()` (ห้ามเชื่อฝั่งนี้)
 */

export type NewsEditorLibraryItem = {
  readonly id: string;
  readonly filename: string;
  readonly path: string;
};

type NewsEditorFormProps = {
  readonly strings: Messages["admin"];
  /** id ของข่าว ("" = สร้างใหม่) */
  readonly id: string;
  readonly titleTh: string;
  readonly titleEn: string;
  readonly excerptTh: string;
  readonly excerptEn: string;
  readonly coverPath: string;
  readonly publishedLocal: string;
  readonly status: "draft" | "published";
  readonly initialBody: readonly NewsBlock[];
  readonly library: readonly NewsEditorLibraryItem[];
  /** ขนาดรูปสำหรับพรีวิว (ส่งเป็นรายการธรรมดา — Map ข้าม RSC boundary ไม่ได้) */
  readonly previewSizes: readonly NewsPreviewSize[];
  readonly trashed: boolean;
  /** SEO รายข่าว — ว่างทั้งหมด = ใช้ข้อมูลข่าวเดิม */
  readonly seo: PageSeo;
};

const INPUT_CLASS =
  "border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-xl border px-3.5 py-2.5 text-base focus-visible:ring-2 focus-visible:outline-none";
const LABEL_CLASS = "text-fg-muted mb-1.5 block text-sm font-semibold";
const BUTTON_CLASS =
  "bg-accent text-accent-fg hover:bg-accent-strong focus-visible:ring-ring inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2";

export function NewsEditorForm(props: NewsEditorFormProps) {
  const [state, formAction, pending] = useActionState(saveNewsAction, INITIAL_NEWS_SAVE_STATE);
  const [cover, setCover] = useState(props.coverPath);
  /* ทุกช่องเป็น "ควบคุม" เพื่อให้พรีวิวสะท้อนสิ่งที่กำลังพิมพ์แบบทันที (รอบที่ 128) */
  const [titleTh, setTitleTh] = useState(props.titleTh);
  const [titleEn, setTitleEn] = useState(props.titleEn);
  const [excerptTh, setExcerptTh] = useState(props.excerptTh);
  const [excerptEn, setExcerptEn] = useState(props.excerptEn);
  const [publishedLocal, setPublishedLocal] = useState(props.publishedLocal);
  const [blocks, setBlocks] = useState<readonly NewsEditorBlock[]>(() => newsBlocksToEditor(props.initialBody));
  const [seoTitleTh, setSeoTitleTh] = useState(props.seo.titleTh);
  const [seoTitleEn, setSeoTitleEn] = useState(props.seo.titleEn);
  const [seoDescriptionTh, setSeoDescriptionTh] = useState(props.seo.descriptionTh);
  const [seoDescriptionEn, setSeoDescriptionEn] = useState(props.seo.descriptionEn);
  const [seoOgImage, setSeoOgImage] = useState(props.seo.ogImagePath);
  const [seoNoindex, setSeoNoindex] = useState(props.seo.noindex);
  const m = props.strings;

  /*
    ⚠️ id ที่ส่งจริง: ถ้าเพิ่ง "สร้างใหม่" สำเร็จ (state.createdId) ให้ใช้ id ที่เซิร์ฟเวอร์คืนมา
    ⇒ กดบันทึกซ้ำเป็นการ **แก้** ข่าวเดิม ไม่ใช่สร้างข่าวซ้ำอีกแถว (เคสจริง: กดบันทึกซ้ำได้ข่าวซ้ำ)
    ทำแบบ derive ตอน render — ไม่ใช้ useEffect + setState (lint `set-state-in-effect` ไม่ให้ผ่าน)
  */
  const effectiveId = props.id !== "" ? props.id : (state.createdId ?? "");

  /* ข้อความผลลัพธ์ — มาจากพจนานุกรมเท่านั้น (Server Action ส่งกลับแค่รหัสเหตุผล) */
  const statusMessage =
    state.status === "saved"
      ? m.newsAdminSaved
      : state.status === "draft"
        ? m.newsAdminSavedDraft
        : state.status === "error"
          ? state.reason === "title"
            ? m.newsAdminErrorTitle
            : state.reason === "body"
              ? m.newsAdminErrorBody
              : state.reason === "seo"
                ? m.newsAdminErrorSeo
                : state.reason === "database"
                  ? m.newsAdminErrorDatabase
                  : m.newsAdminErrorNotFound
          : "";

  return (
    <form action={formAction} className="flex flex-col gap-8 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
      <input type="hidden" name="id" value={effectiveId} />

      {statusMessage === "" ? null : (
        <AdminToast message={statusMessage} tone={state.status === "error" ? "error" : "success"} trigger={state} />
      )}

      {props.trashed ? (
        <p className="border-line bg-bg-subtle text-fg-muted rounded-xl border px-4 py-3 text-sm">
          {m.newsAdminTrashedNote}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldTitleTh}</span>
          <input
            type="text"
            name="titleTh"
            value={titleTh}
            onChange={(event) => setTitleTh(event.target.value)}
            className={INPUT_CLASS}
            required
          />
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldTitleEn}</span>
          <input
            type="text"
            name="titleEn"
            value={titleEn}
            onChange={(event) => setTitleEn(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldExcerptTh}</span>
          <textarea
            name="excerptTh"
            value={excerptTh}
            onChange={(event) => setExcerptTh(event.target.value)}
            rows={4}
            className={INPUT_CLASS}
            placeholder={m.newsAdminSearchPlaceholder}
          />
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldExcerptEn}</span>
          <textarea
            name="excerptEn"
            value={excerptEn}
            onChange={(event) => setExcerptEn(event.target.value)}
            rows={4}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <CoverImagePicker
        labels={{
          field: m.newsAdminFieldCover,
          empty: m.newsAdminCoverNone,
          previewAlt: m.newsAdminCoverAlt,
          upload: m.newsAdminUpload,
          uploadHint: m.newsAdminUploadHint,
          uploading: m.newsAdminUploading,
          uploadFailed: m.newsAdminUploadFailed,
          pickFromLibrary: m.newsAdminPickImage,
          cancel: m.newsAdminCancel,
          remove: m.newsAdminCoverRemove,
          storedInLibrary: m.newsAdminCoverStoredInLibrary,
          noImages: m.newsAdminNoImages,
        }}
        value={cover}
        onChange={setCover}
        library={props.library}
        uploadAction={uploadNewsImageAction}
        initialUploadState={INITIAL_NEWS_UPLOAD_STATE}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldPublished}</span>
          <input
            type="datetime-local"
            name="publishedLocal"
            value={publishedLocal}
            onChange={(event) => setPublishedLocal(event.target.value)}
            className={INPUT_CLASS}
          />
          <span className="text-fg-muted mt-1 block text-xs">{m.newsAdminPublishedHint}</span>
        </label>
        <label className="block">
          <span className={LABEL_CLASS}>{m.newsAdminFieldStatus}</span>
          <select name="status" defaultValue={props.status} className={INPUT_CLASS}>
            <option value="published">{m.newsAdminStatusPublished}</option>
            <option value="draft">{m.newsAdminStatusDraft}</option>
          </select>
        </label>
      </div>

      <div>
        <span className={LABEL_CLASS}>{m.newsAdminFieldBody}</span>
        <NewsBodyBlocks strings={m} initial={blocks} library={props.library} onChange={setBlocks} />
      </div>

      {/* SEO รายข่าว — ใช้กับ metadata/OG ของ `/news/<source_id>` โดยตรง */}
      <details className="border-line rounded-xl border p-3">
        <summary className="text-fg cursor-pointer text-sm font-semibold">{m.newsAdminSeoTitle}</summary>
        <p className="text-fg-muted mt-1 text-xs">{m.newsAdminSeoHint}</p>

        <div className="border-line mt-3 rounded-xl border p-3">
          <p className="text-fg-muted text-[11px]">{m.newsAdminSeoPreview}</p>
          <p className="text-link text-base leading-snug">{seoTitleTh.trim() || titleTh}</p>
          <p className="text-fg-muted text-xs leading-relaxed">{seoDescriptionTh.trim() || excerptTh}</p>
          <p className="text-fg-muted mt-1 text-[11px]">{m.newsAdminSeoPreviewHint}</p>
        </div>

        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <label className="block">
            <span className={LABEL_CLASS}>{m.newsAdminSeoTitleTh}</span>
            <input
              type="text"
              name="seoTitleTh"
              value={seoTitleTh}
              onChange={(event) => setSeoTitleTh(event.target.value)}
              maxLength={70}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className={LABEL_CLASS}>{m.newsAdminSeoTitleEn}</span>
            <input
              type="text"
              name="seoTitleEn"
              value={seoTitleEn}
              onChange={(event) => setSeoTitleEn(event.target.value)}
              maxLength={70}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className={LABEL_CLASS}>{m.newsAdminSeoDescriptionTh}</span>
            <textarea
              name="seoDescriptionTh"
              value={seoDescriptionTh}
              onChange={(event) => setSeoDescriptionTh(event.target.value)}
              maxLength={170}
              rows={4}
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className={LABEL_CLASS}>{m.newsAdminSeoDescriptionEn}</span>
            <textarea
              name="seoDescriptionEn"
              value={seoDescriptionEn}
              onChange={(event) => setSeoDescriptionEn(event.target.value)}
              maxLength={170}
              rows={4}
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <div className="mt-3">
          <CoverImagePicker
            labels={{
              field: m.newsAdminSeoOgImage,
              empty: m.newsAdminCoverNone,
              previewAlt: m.newsAdminCoverAlt,
              upload: m.newsAdminUpload,
              uploadHint: m.newsAdminUploadHint,
              uploading: m.newsAdminUploading,
              uploadFailed: m.newsAdminUploadFailed,
              pickFromLibrary: m.newsAdminPickImage,
              cancel: m.newsAdminCancel,
              remove: m.newsAdminCoverRemove,
              storedInLibrary: m.newsAdminCoverStoredInLibrary,
              noImages: m.newsAdminNoImages,
            }}
            value={seoOgImage}
            onChange={setSeoOgImage}
            library={props.library}
            uploadAction={uploadNewsImageAction}
            initialUploadState={INITIAL_NEWS_UPLOAD_STATE}
            fieldName="seoOgImagePath"
          />
        </div>

        <label className="text-fg-muted mt-3 flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            name="seoNoindex"
            value="1"
            checked={seoNoindex}
            onChange={(event) => setSeoNoindex(event.target.checked)}
            className="border-line accent-brand-red size-4 rounded border"
          />
          {m.newsAdminSeoNoindex}
        </label>
      </details>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={BUTTON_CLASS}>
          {m.newsAdminSave}
        </button>
      </div>
      </div>

      <aside className="lg:w-[360px] lg:shrink-0 xl:w-[460px] 2xl:w-[560px]">
        <div className="admin-preview-rail">
          <NewsPreview
            strings={m}
            titleTh={titleTh}
            titleEn={titleEn}
            excerptTh={excerptTh}
            excerptEn={excerptEn}
            publishedLocal={publishedLocal}
            blocks={parseNewsEditorBlocks(blocks.map((item) => (item.kind === "image" ? { kind: "image", mediaId: item.mediaId, alt: item.alt } : { kind: item.kind, text: item.text })))}
            sizes={props.previewSizes}
            defaultLanguage="th"
          />
        </div>
      </aside>
    </form>
  );
}
