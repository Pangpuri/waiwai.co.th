"use server";

import { loadEntityRevision, recordEntityRevision } from "@/lib/revisions/repository";
import { recipeRestoreOf, recipeSnapshotOf } from "@/lib/revisions/model";
import { revalidatePath } from "next/cache";

import { INITIAL_RECIPE_UPLOAD_STATE, type RecipeSaveState, type RecipeUploadState } from "@/features/admin/recipe-state";
import type { PageCopyState } from "@/features/admin/page-copy-state";
import type { ReorderState } from "@/features/admin/ui/sortable-list";
import { parseOrderCsv, reorderRows } from "@/lib/admin/reorder";
import { recordAudit } from "@/lib/audit/log";
import { requireAdminUser } from "@/lib/auth/dal";
import { revalidateAdminPath, refreshPublicSite } from "@/lib/cache/refresh";
import { isDatabaseConfigured } from "@/db/pool";
import { storeImageFile } from "@/lib/media/upload";
import {
  createRecipeForAdmin,
  deleteRecipeForever,
  loadRecipeForAdmin,
  setRecipeTrashed,
  updateRecipeForAdmin,
  type AdminRecipeInput,
  type AdminRecipeStatus,
} from "@/lib/recipes/repository";
import { recipeIdOfSourceId, validateRecipeInput, youTubeIdFromInput, type RecipeInput } from "@/lib/recipes/model";
import { parsePageCopy } from "@/lib/page-copy/model";
import { saveAndPublishRecipesPageCopy } from "@/lib/recipes/page-copy";

/**
 * Server Action ของหลังบ้านเมนูอาหาร (รอบที่ 135 · แบบ WordPress "Posts")
 *
 * กติกาโปรเจกต์ที่ต้องถือ (เหมือนหลังบ้านข่าว/สินค้า)
 * - **ตรวจสิทธิ์ทุก action** (`requireAdminUser("content")`)
 * - **ห้ามเชื่อข้อมูลจากเบราว์เซอร์** — ผ่าน `validateRecipeInput()` (validator กลางของเมนู) เสมอ
 * - **ห้ามใช้ `id` ที่ส่งมาจากฟอร์มเป็นคีย์ตรง ๆ** — id ต้อง derive จาก `source_id` (บทเรียนรอบที่ 134)
 * - บันทึกแล้ว **ต้องบอกเว็บให้สร้างหน้าใหม่** (`refreshPublicSite("page")`)
 * - ทุกการแก้เนื้อหาเขียน **audit log**
 */

const LIST_PATH = "/admin/recipes";

/** ข้อความหัวหน้า /recipes — บันทึก + เผยแพร่ทันที (รอบ 342) */
export async function saveRecipesPageCopyAction(
  _previous: PageCopyState,
  formData: FormData,
): Promise<PageCopyState> {
  const user = await requireAdminUser("content");
  if (!isDatabaseConfigured()) return { status: "error", reason: "database" };

  const copy = parsePageCopy({
    eyebrow: { th: field(formData, "eyebrowTh"), en: field(formData, "eyebrowEn") },
    title: { th: field(formData, "titleTh"), en: field(formData, "titleEn") },
    intro: { th: field(formData, "introTh"), en: field(formData, "introEn") },
    background: field(formData, "background"),
    textColor: field(formData, "textColor"),
    textSize: field(formData, "textSize"),
  });
  if (copy === null) return { status: "error", reason: "invalid" };

  try {
    await saveAndPublishRecipesPageCopy(copy, user.email);
  } catch {
    return { status: "error", reason: "database" };
  }

  await recordAudit({
    action: "recipes-page-copy-save",
    actorEmail: user.email,
    target: "recipes-page-copy",
    detail: "published",
  });
  revalidateAdminPath(LIST_PATH);
  await refreshPublicSite("page");
  return { status: "saved", reason: "" };
}

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/** `YYYY-MM-DD` หรือ null ถ้าเว้นว่าง/รูปแบบผิด */
function parseDate(value: string): string | null {
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function statusOf(value: string): AdminRecipeStatus {
  return value === "draft" ? "draft" : "published";
}

export async function saveRecipeAction(_previous: RecipeSaveState, formData: FormData): Promise<RecipeSaveState> {
  const user = await requireAdminUser("content");
  if (!isDatabaseConfigured()) return { status: "error", reason: "database", createdId: null };

  const id = field(formData, "id").trim();
  const existing = id === "" ? null : await loadRecipeForAdmin(id);
  if (id !== "" && existing === null) return { status: "error", reason: "not-found", createdId: null };

  /*
    ⚠️ id ถูกล็อก: derive จาก source_id ของแถวเดิม (หรือเวลาปัจจุบันเมื่อสร้างใหม่)
    ⇒ ฟอร์มที่ถูกแก้ให้ส่ง id อื่นมา สร้างเมนูใหม่/เปลี่ยน URL เดิมไม่ได้
  */
  const sourceId = existing?.sourceId ?? String(Date.now());
  const publishedOn = parseDate(field(formData, "publishedOn"));
  /*
    รอบที่ 136: ผู้ใช้วาง **ลิงก์ YouTube เต็ม** ได้ — ดึงรหัสให้เองที่นี่ (ที่เดียว ใช้ตัวดึงกลาง)
    ⚠️ ถ้าดึงไม่ได้ ปล่อยค่าเดิมไปให้ validator กลางปฏิเสธ (ข้อความ error มาจากที่เดียว ไม่ต้องเดา)
    ⚠️ เก็บเฉพาะ **รหัส** ลงฐานข้อมูล (มติ D20) ไม่เก็บ URL เต็ม
  */
  const videoIdInput = field(formData, "videoId").trim();
  const input: AdminRecipeInput = {
    titleTh: field(formData, "titleTh").trim(),
    titleEn: field(formData, "titleEn").trim(),
    videoId: youTubeIdFromInput(videoIdInput) ?? videoIdInput,
    detailsTh: formData.has("detailsTh") ? field(formData, "detailsTh").trim() : (existing?.detailsTh ?? ""),
    detailsEn: formData.has("detailsEn") ? field(formData, "detailsEn").trim() : (existing?.detailsEn ?? ""),
    publishedOn,
    sortOrder: readInt(field(formData, "sortOrder")),
    /* ⚠️ รอบที่ 263: ฟิลด์ไม่ถูกส่ง = ไม่ได้แตะช่องภาพปก ⇒ คงภาพเดิม (ดูเหตุผลใน app/admin/news/actions.ts) */
    coverPath: formData.has("coverPath")
      ? field(formData, "coverPath").trim() === ""
        ? null
        : field(formData, "coverPath").trim()
      : (existing?.coverPath ?? null),
    /* ภาพสูตร (migration 0048) — กติกาเดียวกับภาพปก */
    recipeImagePath: formData.has("recipeImagePath")
      ? field(formData, "recipeImagePath").trim() === ""
        ? null
        : field(formData, "recipeImagePath").trim()
      : (existing?.recipeImagePath ?? null),
    status: statusOf(field(formData, "status")),
  };

  /* ตรวจด้วย validator กลาง — ประกอบเป็น `RecipeInput` ให้ตรงกติกา (id = r<source_id>, source_id เป็นตัวเลข) */
  const candidate: RecipeInput = {
    id: recipeIdOfSourceId(sourceId),
    sourceId,
    sourceUrl: "",
    titleTh: input.titleTh,
    titleEn: input.titleEn,
    videoId: input.videoId,
    publishedOn,
    sortOrder: input.sortOrder,
  };
  const issues = validateRecipeInput(candidate);
  if (issues.length > 0) {
    const code = issues[0]?.code ?? "";
    if (code === "bad-video-id") return { status: "error", reason: "video", createdId: null };
    if (code === "bad-date") return { status: "error", reason: "date", createdId: null };
    return { status: "error", reason: "title", createdId: null };
  }

  if (existing === null) {
    const createdId = await createRecipeForAdmin(input, user.email);
    await recordAudit({
      action: "recipe-save",
      actorEmail: user.email,
      target: `recipe:${createdId}`,
      detail: `created · ${input.status}`,
    });
    revalidateAdminPath(LIST_PATH);
    await refreshPublicSite("page");
  /* B1 (รอบที่ 145): เก็บรุ่นหลังบันทึกสำเร็จ — อ่านค่าจริงจากฐานข้อมูล จึงตรงกับของจริงเสมอ */
  await recordRecipeRevision(createdId, user.email);
    return { status: input.status === "draft" ? "draft" : "saved", reason: null, createdId };
  }

  await updateRecipeForAdmin(existing.id, input, user.email);
  await recordAudit({
    action: "recipe-save",
    actorEmail: user.email,
    target: `recipe:${existing.id}`,
    detail: `updated · ${input.status}`,
  });
  revalidateAdminPath(LIST_PATH);
  revalidateAdminPath(`${LIST_PATH}/${existing.id}`);
  revalidatePath(`${LIST_PATH}/${existing.id}`);
  await refreshPublicSite("page");
  return { status: input.status === "draft" ? "draft" : "saved", reason: null, createdId: existing.id };
}

/** ย้ายเข้าถังขยะ / กู้คืน — ใช้ฟอร์มสั้น ๆ จากหน้ารายการ (ไม่ต้องมี JS) */
export async function trashRecipeAction(formData: FormData): Promise<void> {
  const user = await requireAdminUser("content");
  const id = field(formData, "id").trim();
  const trashed = field(formData, "trashed") === "1";
  if (id === "" || !isDatabaseConfigured()) return;

  await setRecipeTrashed(id, trashed, user.email);
  await recordAudit({
    action: trashed ? "recipe-trash" : "recipe-restore",
    actorEmail: user.email,
    target: `recipe:${id}`,
    detail: trashed ? "moved-to-trash" : "restored",
  });
  revalidateAdminPath(LIST_PATH);
  await refreshPublicSite("page");
}

/**
 * ลบเมนู **ถาวร** (รอบที่ 139) — ใช้ได้เฉพาะของที่อยู่ในถังขยะแล้ว
 *
 * ⚠️ ประตูไม่ได้อยู่ที่ UI: `deleteRecipeForever()` บังคับ `deleted_at is not null` ที่ SQL
 *    ⇒ แม้มีคนยิง action นี้กับเมนูที่ยังใช้งานอยู่ ก็จะไม่ลบ (fail-closed)
 * ⚠️ ลบแล้วกู้คืนไม่ได้ (ต่างจาก "ย้ายเข้าถังขยะ") — ปุ่มอยู่ในแท็บถังขยะเท่านั้น
 */
export async function deleteRecipeForeverAction(formData: FormData): Promise<void> {
  const user = await requireAdminUser("content");
  const id = field(formData, "id").trim();
  if (id === "" || !isDatabaseConfigured()) return;

  const deleted = await deleteRecipeForever(id);
  if (!deleted) {
    /* ไม่ได้ลบ (ยังไม่อยู่ในถังขยะ/ไม่มีแถว) ⇒ **ไม่บันทึก audit ว่าลบ** เพื่อไม่ให้ log โกหก */
    return;
  }

  await recordAudit({
    action: "recipe-delete",
    actorEmail: user.email,
    target: `recipe:${id}`,
    detail: "deleted-forever",
  });
  revalidateAdminPath(LIST_PATH);
  await refreshPublicSite("page");
}

/** อัปโหลดภาพปกจากเครื่อง — ใช้ท่อกลาง `storeImageFile` (ย่อภาพ/ตรวจหัวไฟล์/เพดาน 5MB) */
export async function uploadRecipeImageAction(
  _previous: RecipeUploadState,
  formData: FormData,
): Promise<RecipeUploadState> {
  await requireAdminUser("content");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ...INITIAL_RECIPE_UPLOAD_STATE, status: "invalid", reason: "missing" };
  }

  const stored = await storeImageFile(file, "recipe-editor");
  if (!stored.ok) return { ...INITIAL_RECIPE_UPLOAD_STATE, status: "invalid", reason: stored.reason };

  revalidateAdminPath(LIST_PATH);
  return { status: "ok", path: stored.path, reason: "" };
}

/* ── ประวัติรุ่น (B1 ส่วนที่ 2 · รอบที่ 145) ─────────────────────────────── */

async function recordRecipeRevision(id: string, actor: string, note = ""): Promise<void> {
  const saved = await loadRecipeForAdmin(id);
  if (saved === null) return;
  await recordEntityRevision({ kind: "recipe", entityId: id, snapshot: recipeSnapshotOf(saved), actor, note });
}

/**
 * กู้คืนจากรุ่นในประวัติ
 * - ตรวจสิทธิ์ `content` · ตรวจว่ารุ่นนั้นเป็นของรายการนี้จริง
 * - **บันทึกสถานะปัจจุบันเป็นรุ่นใหม่ก่อนเขียนทับ** ⇒ กู้คืนผิดก็ย้อนกลับได้เสมอ
 */
export async function restoreRecipeRevisionAction(formData: FormData): Promise<void> {
  const user = await requireAdminUser("content");
  const id = field(formData, "id");
  const revisionId = field(formData, "revisionId");
  if (id === "" || revisionId === "") return;

  const snapshot = await loadEntityRevision({ kind: "recipe", entityId: id, revisionId });
  const current = await loadRecipeForAdmin(id);
  if (snapshot === null || current === null) return;

  await recordRecipeRevision(id, user.email, "ก่อนกู้คืน");

  const restore = recipeRestoreOf(snapshot);
  await updateRecipeForAdmin(id, { ...restore.values, coverPath: restore.coverPath, recipeImagePath: restore.recipeImagePath }, user.email);
  await recordRecipeRevision(id, user.email, `กู้คืนรุ่น #${revisionId}`);
  await recordAudit({
    action: "recipe-revision-restore",
    actorEmail: user.email,
    target: `recipe:${id}`,
    detail: `revision=${revisionId}`,
  });

  revalidateAdminPath(LIST_PATH);
  revalidateAdminPath(`${LIST_PATH}/${id}`);
  await refreshPublicSite("page");
}

/**
 * จัดลำดับเมนูอาหาร (รอบที่ 300) — ย้ายมาจากจอ `/admin/sort` ที่ถูกถอดออก
 *
 * ที่มา: เจ้าของสั่ง *"เมนูอาหาร ก็ไปอยู่กับเมนูอาหาร … เพิ่มแท็บจัดการในส่วนนั้น ๆ แทน"*
 * - `kind` ถูกล็อกที่ `"recipe"` (ไม่รับจากเบราว์เซอร์)
 * - ค่าลำดับตรวจด้วย `parseOrderCsv` + เขียนด้วยพารามิเตอร์ใน `reorderRows`
 */
export async function reorderRecipesAction(_previous: ReorderState, formData: FormData): Promise<ReorderState> {
  const user = await requireAdminUser("content");
  if (!isDatabaseConfigured()) return { saved: 0, failed: true };

  const ids = parseOrderCsv(field(formData, "order"));
  if (ids.length === 0) return { saved: 0, failed: true };

  const changed = await reorderRows("recipe", ids, user.email);
  if (changed === 0) return { saved: 0, failed: true };

  await recordAudit({
    action: "content-reorder",
    actorEmail: user.email,
    target: "recipe",
    detail: `rows=${String(changed)}`,
  });

  revalidateAdminPath(LIST_PATH);
  await refreshPublicSite("page");
  return { saved: changed, failed: false };
}
