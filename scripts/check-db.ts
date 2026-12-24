/**
 * `npm run check:db` — ตรวจ "ชั้นฐานข้อมูล" ของเนื้อหาแบบครบวงจร
 *
 * ต้องมี: `DATABASE_URL` ใน `.env.local` + รัน `db/schema.sql` แล้ว
 * (ไม่ใช่ด่าน DoD เพราะเครื่องที่ไม่มี DB ต้องรันด่านทั้ง 7 ข้อได้ — สคริปต์นี้เป็น "ด่านเสริม" สำหรับเครื่องที่มี DB)
 *
 * สิ่งที่ตรวจ (และคืนสภาพข้อมูลเดิมทุกข้อ)
 *   1. เชื่อมต่อได้ + อ่านจำนวนแถว
 *   2. อ่านจาก DB → ประกอบเป็นโครงเนื้อหา → validator ผ่าน (error 0)
 *   3. บันทึกซ้ำด้วยเนื้อหาเดิม = idempotent (จำนวนแถวไม่เพิ่ม)
 *   4. แก้ข้อความ 1 ฟิลด์ → อ่านกลับได้ค่าใหม่
 *   5. เพิ่มรายการ 1 รายการ → จำนวนแถวเพิ่มเท่ากับจำนวนฟิลด์ของกลุ่มนั้น
 *   6. ลบรายการนั้น → จำนวนแถวกลับมาเท่าเดิม (ไม่มีแถวขยะค้าง — ตรรกะ `planOrphanKeys`)
 *   7. คืนเนื้อหาเดิมกลับลง DB
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { buildHomeTemplate } from "@/lib/blocks/home-template";
import { listBlockPresets, saveBlockPreset } from "@/lib/blocks/presets";
import { ENV_ADMIN_ID } from "@/lib/auth/user-store";
import { ensureEnvAdminUser } from "@/lib/auth/users-repository";
import { closePool, getFormPool, getPool, getReadPool, isDatabaseConfigured, isFormRoleConfigured, isReadOnlyConfigured } from "@/db/pool";
import { HOME_SEED } from "@/lib/content/home-seed";
import { HOME_PAGE_SPEC } from "@/lib/content/model";
import { countPageRows, importPageSeed, loadPageContent, savePageContent } from "@/lib/content/repository";
import { itemKeyOf } from "@/lib/content/sql";
import { errorsOf, validateContent } from "@/lib/content/validate";
import type { PageContent } from "@/lib/content/types";
import {
  findMediaIdBySha256,
  findMediaUsage,
  getMediaBinary,
  getTrashedMediaBinary,
  insertMedia,
  insertMediaIfAbsent,
  listMedia,
  mediaStats,
  newMediaId,
  replaceMediaData,
  searchMedia,
} from "@/lib/media/repository";
import type { ProductInput } from "@/lib/products/model";
import {
  countProductsByCategory,
  deleteProduct,
  deleteProductCategory,
  deleteProductForever,
  findCategoryHistoryBySlug,
  importCategoryLogo,
  listProductCategoriesForAdmin,
  listProductCategoryCards,
  listProductHighlights,
  listProductShowcaseCandidates,
  listProductsByCategory,
  listProductDetailPagePaths,
  listProductsForAdmin,
  listPublicCategorySlugs,
  loadProductCategory,
  loadProductForAdmin,
  replaceProductIngredients,
  setProductTrashed,
  upsertProduct,
  upsertProductCategory,
} from "@/lib/products/repository";
/* หมวดสินค้า: เพิ่ม/ซ่อน/คืนค่าเริ่มต้น/พรีเซ็ต (มติ D25 · รอบ 264) + ที่อยู่/ลบว่าง (มติ D30 · รอบ 280) */
import { builtInCategorySlugs, categoryPresetPayload } from "@/lib/products/categories";
/* หน้าของตัวสร้าง: ชื่อ/เมนูของหน้า detail ถูกล็อก (รอบ 286 · D-281-1/D-281-2) */
import { pageMenuLabels, updatePage } from "@/lib/pages/repository";
import {
  applyCategoryPreset,
  createProductCategoryAdmin,
  deleteCategoryPreset,
  deleteEmptyCategoryAdmin,
  listAdminCategories,
  listCategoryDefaults,
  listCategoryIds,
  listCategoryPresets,
  listCategorySlugs,
  loadAdminCategory,
  restoreCategoryFromDefault,
  saveCategoryPreset,
  setCategoryHidden,
  updateProductCategoryAdmin,
} from "@/lib/products/categories-repository";
/* ประกาศรับสมัครงาน (มติ D26 · รอบที่ 265) */
import {
  createJobPosting,
  deleteJobForever,
  listJobPostingIds,
  listJobPostings,
  listJobPostingsForAdmin,
  loadJobPostingForAdmin,
  publishActiveJobDrafts,
  publishSelectedJobDrafts,
  setJobPostingTrashed,
  updateJobPosting,
  upsertJobPosting,
  upsertJobPostings,
  type JobWriteInput,
} from "@/lib/careers/repository";
import { nextJobSortOrder } from "@/lib/careers/model";
import { newsIdOfSourceId, type NewsInput } from "@/lib/news/model";
import { parseNewsBody } from "@/lib/news/body";
import { newsBlocksToEditor, parseNewsEditorBlocks } from "@/lib/news/editor-blocks";
import { newsBlocksToText, newsTextToBlocks } from "@/lib/news/editor-text";
import {
  adminNewsCounts,
  countNews,
  createNewsForAdmin,
  deleteNews,
  deleteNewsForever,
  listNews,
  listNewsForAdmin,
  listNewsSourceIds,
  loadNewsBySourceId,
  loadNewsForAdmin,
  setNewsTrashed,
  updateNewsForAdmin,
  upsertNews,
} from "@/lib/news/repository";
import { recipeIdOfSourceId } from "@/lib/recipes/model";
import {
  adminRecipeCounts,
  createRecipeForAdmin,
  deleteRecipe,
  deleteRecipeForever,
  listRecipes,
  listRecipesForAdmin,
  loadRecipeForAdmin,
  setRecipeTrashed,
  updateRecipeForAdmin,
  upsertRecipe,
  type AdminRecipeInput,
} from "@/lib/recipes/repository";
import { revisionDiff, productSnapshotOf } from "@/lib/revisions/model";
import { loadEntityRevision, listEntityRevisions, recordEntityRevision } from "@/lib/revisions/repository";
import { RETENTION_CLASSES, summarizePurge } from "@/lib/retention/plan";
import { purgeExpired, retentionOverview } from "@/lib/retention/purge";
import { eraseSubject, erasurePreview } from "@/lib/privacy/repository";
import {
  applyChromePreset,
  countChromePresets,
  listChromePresets,
  readChromeDraftUndo,
  saveChromePresetFromRow,
  undoChromePreset,
} from "@/lib/chrome/preset-repository";
import { chromePresetPageKey, defaultChromePresetPayload } from "@/lib/chrome/presets";
import { countRawBlocks } from "@/lib/blocks/migrate";
import { parseBlockDocument } from "@/lib/blocks/parse";
import { productShowcaseView } from "@/lib/blocks/product-showcase";
import { productDetailPageId } from "@/lib/blocks/product-detail";
import { IMPORTED_CONTENT_PAGES, TEMPLATED_PAGE_IDS, buildBlockTemplate } from "@/lib/blocks/templates";
import {
  createAdminUser,
  createDbUserStore,
  changeOwnAdminEmail,
  changeOwnPassword,
  deleteAdminUser,
  resetAdminUserPassword,
  setAdminUserDisabled,
  setAdminUserRole,
} from "@/lib/auth/users-repository";
import { verifyPassword } from "@/lib/auth/password";
import {
  createAdminSession,
  findAdminSession,
  hashSessionId,
  listActiveAdminSessions,
  newSessionId,
  revokeAdminSessions,
  revokeSessionsForUser,
} from "@/lib/auth/sessions-repository";
import { SESSION_TTL_MS } from "@/lib/auth/session";
import { documentErrorsOf, validateDocument } from "@/lib/blocks/validate";
import { loadLiveBlockDocument } from "@/lib/blocks/page-loader";
import { th } from "@/lib/i18n/messages/th";
import {
  countActivePreviewLinks,
  createPreviewLink,
  deleteClosedPreviewLink,
  hashPreviewToken,
  listPreviewLinks,
  purgeExpiredPreviewLinks,
  resolvePreviewLink,
  revokePreviewLink,
} from "@/lib/preview-link/repository";
import {
  isPageLive,
  listDueSchedules,
  listRevisions,
  loadDocumentRow,
  publishDraft,
  publishDraftIfCurrent,
  publishDuePage,
  publishJsonDraftIfCurrent,
  readPublishSchedule,
  saveDraft,
  saveDraftIfCurrent,
  saveJsonDraft,
  saveJsonDraftIfCurrent,
  setPageLive,
  setPublishSchedule,
} from "@/lib/blocks/repository";
import { publishDueScheduled, scheduledPublishOverview } from "@/lib/blocks/publish-scheduler";
import {
  deleteTrashItemPermanently,
  listTrash,
  purgeExpiredTrash,
  restoreTrashItem,
  trashBlockPreset,
  trashChromePreset,
  trashMedia,
  trashStats,
} from "@/lib/trash/repository";
import { contentTrashStats, deleteContentTrashItemPermanently, listContentTrash, purgeExpiredContentTrash, restoreContentTrashItem } from "@/lib/trash/content";
/* รอบที่ 237 — ถังขยะสไลด์ในตารางรวม */
import { createHeroPageSlide, trashHeroPageSlide } from "@/lib/hero/repository";
import { deleteHeroTrashItemPermanently, heroTrashStats, listHeroTrash, restoreHeroTrashItem } from "@/lib/trash/hero";
import { listReorderItems, parseOrderCsv, reorderRows } from "@/lib/admin/reorder";
import { MOURNING_PAGE_KEY, defaultMourningConfig, parseMourningConfig } from "@/lib/mourning/config";

type MutableText = { th: string; en: string };
type MutableItem = { order: number; fields: Record<string, MutableText>; media: Record<string, never> };
type MutableContent = {
  page: string;
  sections: Record<string, { fields: Record<string, MutableText>; items: Record<string, MutableItem[]> }>;
};

function cloneSeed(): MutableContent {
  return structuredClone(HOME_SEED) as unknown as MutableContent;
}

function asContent(content: MutableContent): PageContent {
  return content as unknown as PageContent;
}

const CHECKS: string[] = [];

function done(label: string, detail = ""): void {
  CHECKS.push(`  ✓ ${label}${detail === "" ? "" : ` — ${detail}`}`);
}

/**
 * รายงานว่า **ข้าม** วงจรนั้น (ไม่ใช่ "ผ่าน") — ใช้เมื่อฐานข้อมูลนี้ไม่มีข้อมูลที่วงจรต้องใช้
 * ⚠️ ต้องต่างจาก `done()` ให้เห็นชัด: "ผ่าน" กับ "ข้าม" คนละเรื่อง (ไม่งั้นด่านหลอกตัวเอง)
 */
function skip(label: string, reason: string): void {
  CHECKS.push(`  ⚠️ ${label} — ข้าม: ${reason}`);
}

async function main(): Promise<void> {
  if (!isDatabaseConfigured()) {
    process.stderr.write("✗ ไม่พบ DATABASE_URL — ใส่ใน .env.local ก่อน (ดู AGENTS.md § ตั้งค่า env)\n");
    process.exit(1);
  }

  const started = Date.now();

  /* 1) จำนวนแถวเริ่มต้น */
  const initialRows = await countPageRows(HOME_PAGE_SPEC.page);
  done("เชื่อมต่อฐานข้อมูลได้", `หน้า ${HOME_PAGE_SPEC.page} มี ${initialRows} แถว`);

  if (initialRows === 0) {
    process.stderr.write("✗ ยังไม่มีข้อมูลในตาราง — รัน `npm run db:seed` ก่อน\n");
    process.exit(1);
  }

  /* 2) อ่าน → ประกอบ → ตรวจ */
  const loaded = await loadPageContent(HOME_PAGE_SPEC);
  const issues = errorsOf(validateContent(HOME_PAGE_SPEC, loaded.content));
  assert.equal(issues.length, 0, `เนื้อหาที่อ่านจาก DB ต้องผ่าน validator (พบ ${issues.length} error)`);
  assert.equal(loaded.unknownKeys.length, 0, `ต้องไม่มีแถวที่โครงไม่รู้จัก (พบ ${loaded.unknownKeys.length})`);
  done("อ่านจาก DB แล้วประกอบเป็นโครงได้ และ validator ผ่าน", "error 0");

  const working = cloneSeed();

  /* ทุกข้อที่เขียน DB อยู่ใน try/finally เดียว → **คืนสภาพเสมอ** แม้ข้อใดข้อหนึ่งพัง
     (บทเรียน 2026-10-02: การตรวจสอบที่อยู่นอก try ทำให้ข้อมูลใน DB ไม่ถูกคืนสภาพ) */
  try {
    /* 3) บันทึกซ้ำด้วยเนื้อหาเดิม = idempotent */
    const again = await savePageContent(HOME_PAGE_SPEC, loaded.content, "check-db");
    const rowsAfterRepeat = await countPageRows(HOME_PAGE_SPEC.page);
    assert.equal(rowsAfterRepeat, initialRows, "บันทึกซ้ำต้องไม่เพิ่ม/ลดจำนวนแถว");
    done("บันทึกซ้ำ (เนื้อหาเดิม) ไม่ทำให้จำนวนแถวเปลี่ยน", `เขียน ${again.written} · ลบ ${again.deleted}`);

    /* 4) แก้ข้อความ 1 ฟิลด์ */
    const marker = `ตรวจ DB ${new Date().toISOString()}`;
    const hero = working.sections.hero;
    assert.ok(hero, "ต้องมี section hero ในชุดข้อมูลตั้งต้น");
    const title = hero.fields.title;
    assert.ok(title, "ต้องมีฟิลด์ hero.title");
    title.th = marker;
    await savePageContent(HOME_PAGE_SPEC, asContent(working), "check-db");

    const reloaded = await loadPageContent(HOME_PAGE_SPEC);
    assert.equal(reloaded.content.sections.hero?.fields.title?.th, marker, "อ่านกลับต้องได้ค่าที่แก้");
    done("แก้ข้อความแล้วอ่านกลับได้ค่าใหม่");

    /* 5) เพิ่มรายการ 1 รายการในกลุ่ม recipes */
    const recipes = working.sections.recipes;
    assert.ok(recipes, "ต้องมี section recipes");
    const list = recipes.items.recipes;
    assert.ok(list, "ต้องมีกลุ่ม recipes.recipes");
    const groupSpec = HOME_PAGE_SPEC.sections.find((section) => section.key === "recipes")?.items.find((group) => group.key === "recipes");
    assert.ok(groupSpec, "ต้องมี spec ของกลุ่ม recipes");

    const before = list.length;
    list.push({
      order: before + 1,
      fields: Object.fromEntries(groupSpec.fields.filter((field) => field.kind !== "media").map((field) => [field.key, { th: "เมนูทดสอบ", en: "" }])),
      media: {},
    });
    await savePageContent(HOME_PAGE_SPEC, asContent(working), "check-db");

    const expectedExtra = groupSpec.fields.length;
    const rowsAfterAdd = await countPageRows(HOME_PAGE_SPEC.page);
    assert.equal(rowsAfterAdd, initialRows + expectedExtra, `เพิ่ม 1 รายการต้องเพิ่ม ${expectedExtra} แถว`);
    done("เพิ่มรายการในหน้าจอ → ลง DB ครบทุกฟิลด์", `${itemKeyOf("recipes", before + 1)} · +${expectedExtra} แถว`);

    /* 6) ลบรายการนั้น → ต้องไม่มีแถวขยะค้าง */
    list.pop();
    const removed = await savePageContent(HOME_PAGE_SPEC, asContent(working), "check-db");
    const rowsAfterRemove = await countPageRows(HOME_PAGE_SPEC.page);
    assert.equal(rowsAfterRemove, initialRows, "ลบรายการแล้วจำนวนแถวต้องกลับมาเท่าเดิม");
    assert.ok(removed.deleted >= expectedExtra, `ต้องลบแถวที่หายไปด้วย (ลบ ${removed.deleted})`);
    done("ลบรายการ → แถวถูกลบจริง (ไม่เหลือขยะ)", `ลบ ${removed.deleted} แถว`);
  } finally {
    /* 7) คืนสภาพเดิมเสมอ (แม้ข้อก่อนหน้าจะพัง) */
    const restored = await importPageSeed(HOME_PAGE_SPEC, HOME_SEED);
    const rowsRestored = await countPageRows(HOME_PAGE_SPEC.page);
    assert.equal(rowsRestored, initialRows, "คืนสภาพต้องได้จำนวนแถวเท่าเดิม");
    done("คืนเนื้อหาตั้งต้นกลับลง DB แล้ว", `เขียน ${restored.written} แถว`);
  }

  /* 8) ระยะเก็บข้อมูลส่วนบุคคล (X2b) — วงจรจริง: สร้างแถวเก่า/ใหม่ → นับ → ลบ → ตรวจทีละแถว */
  await checkRetention();

  /* 9) ข้อมูลที่การ์ดบนหน้าภาพรวมใช้ (อ่านล้วน — ต้องไม่พังและต้องตรงกับนโยบาย) */
  await checkRetentionOverview();

  /* 10) ระยะเก็บของ "ประวัติเนื้อหา" (มติรอบที่ 77) — ลบของเก่า แต่เก็บรุ่นล่าสุดของแต่ละหน้าไว้เสมอ */
  await checkRevisionPurge();

  /* 11) คำขอใช้สิทธิ์: ลบข้อมูลของอีเมลหนึ่ง ต้องไม่แตะของอีเมลอื่น (PDPA · รอบที่ 77) */
  await checkErasure();

  /* 12) ถังขยะ: ย้ายเข้า → ซ่อนจากหน้าเว็บ → กู้คืน → ลบถาวร → ลบตามกำหนด (X2.4 · รอบที่ 78) */
  await checkTrash();

  /* 12b) ลายนิ้วมือภาพ: เพิ่มไฟล์เดิมซ้ำต้องได้แถวเดิม · ภาพในถังต้องไม่ถูกนำกลับมา · แทนไฟล์ต้องอัปเดต sha256 */
  await checkMediaDedupe();

  /* 13) ลิงก์พรีวิวชั่วคราว: สร้าง → เปิดได้ → ปลอม/หมดอายุ/ยกเลิกใช้ไม่ได้ → เก็บกวาด (X2.6 · รอบที่ 79) */
  await checkPreviewLinks();

  /* 14) พรีเซ็ตของส่วนกลาง: เก็บชุด → ใช้ชุด (เฉพาะฉบับร่าง) → ลบเข้าถัง → กู้คืน (W3b · รอบที่ 80) */
  await checkChromePresets();

  /* 15) ตัวสร้างหลายหน้า (S2): เทมเพลต → บันทึกฉบับร่าง → เผยแพร่ → สวิตช์ "ใช้กับเว็บจริง" รายหน้า (รอบที่ 82) */
  await checkPageTemplates();

  /* 16) บัญชีผู้ดูแลในฐานข้อมูล + บทบาท (X1.10 · RBAC · รอบที่ 84) */
  await checkAdminUsers();

  /* 17) ตั้งเวลาเผยแพร่: ตั้งกำหนดในอดีต → ครบกำหนด → เผยแพร่ครั้งเดียว → ล้างกำหนด (X2.7 · รอบที่ 100) */
  await checkScheduledPublish();

  /* 18) สินค้าจากเว็บเดิม: หมวด → สินค้า + ส่วนผสม → อ่านกลับ → ภาพถูกใช้ที่ไหน → ลบ (S3 ส่วนที่ 3 · รอบที่ 103) */
  await checkProductCatalog();

  /* 19) เมนูอาหาร (วิดีโอ) จากเว็บเดิม: เขียน → อ่านกลับ → ภาพถูกใช้ที่ไหน → ลบ (S3 ส่วนที่ 4 · รอบที่ 104) */
  await checkRecipeVideos();

  /* 20) ข่าวสาร & กิจกรรม: เขียน (เนื้อหาเป็นบล็อก) → อ่านกลับ (เวลาไทย) → ภาพถูกใช้ที่ไหน → ลบ (หน้า /news · รอบที่ 105) */
  await checkNews();

  /* 21) หลังบ้านข่าว: ร่าง/เผยแพร่/ถังขยะ คุมการมองเห็นบนเว็บ (รอบที่ 123) */
  await checkNewsAdmin();

  /* 22) ข่าวจริงทุกชิ้น: ข้อความ ↔ บล็อก ไป-กลับไม่เพี้ยน (กันกดบันทึกแล้วเนื้อหาเดิมเสีย) */
  await checkNewsEditorRoundTrip();

  /* 23) บัญชีโหมด env ต้องล็อกอินได้ (FK admin_session → admin_user) */
  await checkEnvAdminSession();

  /* 24) หลังบ้านสินค้า: ตัวอ่านของจอ (การ์ด/แก้ไข/หมวด) + โหมดเขียนภาพ keep/set (รอบที่ 134) */
  await checkProductAdmin();

  /* 25) หลังบ้านเมนูอาหาร: ร่าง/เผยแพร่/ถังขยะ คุมการมองเห็นบนเว็บจริง (รอบที่ 135) */
  await checkRecipeAdmin();

  /* 26) ถังขยะ + ลบถาวร: ประตู "ต้องอยู่ในถังก่อน" อยู่ที่ SQL ทั้งสินค้าและเมนู (รอบที่ 139) */
  await checkTrashForever();

  /* 27) นำเข้าสินค้าซ้ำ: ต้องไม่ทับงานที่แก้จากหลังบ้าน (รอบที่ 140) */
  await checkProductImportGuard();

  /* 28) นำเข้าเมนู/ข่าวซ้ำ: ต้องไม่ทับงานที่แก้จากหลังบ้าน (รอบที่ 142) */
  await checkContentImportGuard();

  /* 29) ประวัติรุ่นสินค้า: บันทึก/อ่าน/เทียบความต่าง (รอบที่ 145) */
  await checkRevisionHistory();

  /* 30) ฉบับร่างป้ายประกาศ: บันทึกฉบับร่างได้ แต่ **ฝั่งเผยแพร่ต้องไม่ถูกแตะ** (รอบที่ 168) */
  await checkNoticeDraft();

  /* 31) จัดลำดับรายการ (reorderRows): ลากเรียงแล้วลำดับเปลี่ยนจริง · แถวที่ไม่ได้ส่งไม่ถูกแตะ (รอบที่ 168) */
  await checkReorder();

  /* 32) Least privilege: role อ่านอย่างเดียวเขียนไม่ได้ · role ฟอร์มแตะเฉพาะตารางฟอร์ม (รอบที่ 169) */
  await checkLeastPrivilege();

  /* 32a) สถิติคลิก: ฟังก์ชัน aggregate รับเฉพาะ event ที่อนุญาต และทดสอบได้โดย rollback */
  await checkAnalyticsMetrics();

  /* 33) ถังขยะเนื้อหา: ตัวลบอัตโนมัติลบเฉพาะของที่พ้นกำหนด (รอบที่ 170) */
  await checkContentTrashPurge();

  /* 34) ถังขยะเนื้อหา: ตัวนับบนการ์ด `/admin` ตรงกับของจริง (รอบที่ 175) */
  await checkContentTrashStats();

  /* 35) ตารางรวมที่ `/admin/trash`: อ่าน/กู้คืน/ลบถาวรของเนื้อหาจากที่เดียว (รอบที่ 176) */
  await checkContentTrashTable();

  /* 36) ประตูสองทาง + `deleted_by` ของเนื้อหา (รอบที่ 177 — ปิดหนี้รอบ 176) */
  await checkContentTrashGuard();

  /* 37) ถังขยะสไลด์ในตารางรวม `/admin/trash` (รอบที่ 237) */
  await checkHeroTrashTable();

  /* 38) หมวดสินค้า: เพิ่ม/ซ่อน/คืนค่าเริ่มต้น/พรีเซ็ต (มติ D25 · รอบที่ 264) */
  await checkProductCategories();

  /* 39) ประกาศรับสมัครงาน: ร่าง/เผยแพร่/ถังขยะ + นำเข้าไม่ทับงานคน (มติ D26 · รอบที่ 265) */
  await checkJobPostings();

  /* 40) ที่อยู่หมวดสินค้า (slug): เปลี่ยนที่อยู่ → ประวัติ → 301 · ลบหมวดว่าง (มติ D30 · รอบที่ 280) */
  await checkCategorySlugRouting();

  /* 41) หน้าตัวสร้างของหมวดใหม่: แถว `page` อัตโนมัติ + เทมเพลต + ลบหมวดเก็บกวาดหน้าหมด (รอบที่ 281) */
  await checkProductDetailBuilderPage();

  /* 42) ชื่อหน้า/เมนูของหน้า detail: ชื่อมาจากหมวด + ห้ามขึ้นเมนูหลัก (รอบที่ 286 · D-281-1/D-281-2) */
  await checkDetailPageNameAndMenu();

  /* 43) optimistic concurrency + ห้ามเผยแพร่เอกสารว่าง (รอบที่ 323) */
  await checkDraftConcurrency();

  /* 44) กำหนดเวลาของหน้าเปล่า: ต้องเห็นบน /admin และล้างกำหนดได้ (D-323-2 · รอบที่ 324) */
  await checkScheduledEmptyGuard();

  /* 45) guarded save/publish ของเอกสาร JSON (navbar/footer/ป้าย/settings) — D-323-1 */
  await checkJsonConcurrency();

  /*
    ── ด่านสุดท้าย: `check:db` ต้องไม่ทิ้งขยะของตัวเองไว้ในฐานข้อมูล (รอบที่ 286) ──────────────
    ตั้งแต่ประวัติที่อยู่ "อยู่ต่อแบบปลดระวาง" การลบด้วย `category_id` ไม่พออีกต่อไป ⇒ ต้องมีด่านนี้
    ไม่งั้นรอบถัดไปจะเจอขยะแล้วเข้าใจผิดว่าเป็นข้อมูลจริง (นับเฉพาะรอยของ `check:db` = `@example.invalid`)
  */
  assert.equal(
    await countWhere("product_category_slug_history where retired_by like $1", ["%@example.invalid"]),
    0,
    "check:db ต้องเก็บกวาดประวัติที่อยู่ทดสอบครบ (รวมแถวปลดระวาง)",
  );

  await closePool();

  process.stdout.write(`\n${CHECKS.join("\n")}\n\n✓ check:db ผ่านทั้งหมด (${Date.now() - started} ms)\n`);
}

const CONCURRENCY_TEST_PAGE = "check-db-concurrency";
const CONCURRENCY_TEST_ACTOR = "check-db-concurrency@example.invalid";

/**
 * รอบที่ 323 — optimistic concurrency + ห้ามเผยแพร่เอกสารว่าง
 *
 * พิสูจน์ของจริงบน DB:
 * 1. token เก่าเขียนไม่ได้ และไม่ทับเอกสารล่าสุด
 * 2. publish ด้วย token เก่า = conflict (ไม่เผยแพร่ผิดรุ่น)
 * 3. เอกสารว่าง publish ไม่ได้ทั้งเส้นทางปกติและเส้นทาง guarded
 * 4. token ปัจจุบัน publish ได้จริง + เก็บประวัติ/audit
 */
async function checkDraftConcurrency(): Promise<void> {
  const pool = getPool();

  const cleanup = async (): Promise<void> => {
    await pool.query("delete from page_document where page = $1", [CONCURRENCY_TEST_PAGE]);
    await pool.query("delete from page_document_revision where page = $1", [CONCURRENCY_TEST_PAGE]);
    await pool.query("delete from audit_log where target = $1", [CONCURRENCY_TEST_PAGE]);
  };

  await cleanup();

  const templatePage = TEMPLATED_PAGE_IDS[0];
  assert.ok(templatePage !== undefined, "ต้องมีหน้าตัวอย่างที่มีเทมเพลตอย่างน้อย 1 หน้า");
  const template = buildBlockTemplate(templatePage);
  assert.ok(template !== null, `${templatePage}: ต้องสร้างเทมเพลตได้`);

  const document = { ...template, page: CONCURRENCY_TEST_PAGE };
  const emptyDocument = { ...document, blocks: [] };
  assert.equal(countRawBlocks(emptyDocument), 0, "เอกสารทดสอบว่างต้องมี 0 บล็อก");

  try {
    const baseVersion = await saveDraft(CONCURRENCY_TEST_PAGE, document, CONCURRENCY_TEST_ACTOR);

    const saved = await saveDraftIfCurrent(
      CONCURRENCY_TEST_PAGE,
      emptyDocument,
      CONCURRENCY_TEST_ACTOR,
      baseVersion,
    );
    assert.ok(saved.ok, "บันทึกด้วย version ปัจจุบันต้องผ่าน");
    assert.notEqual(saved.version, baseVersion, "เขียนแล้ว version ต้องเปลี่ยน");

    const stale = await saveDraftIfCurrent(
      CONCURRENCY_TEST_PAGE,
      document,
      CONCURRENCY_TEST_ACTOR,
      baseVersion,
    );
    assert.equal(stale.ok, false, "version เก่าต้องเขียนไม่ได้");
    if (stale.ok) throw new Error("unreachable");
    assert.equal(stale.conflict.version, saved.version, "conflict ต้องคืน version ล่าสุด");

    const current = await loadDocumentRow(CONCURRENCY_TEST_PAGE, "draft");
    assert.ok(current !== null, "ต้องอ่านฉบับร่างกลับได้");
    assert.equal(countRawBlocks(current.raw), 0, "การเขียนด้วย token เก่าต้องไม่ทับเอกสารล่าสุด");

    const stalePublish = await publishDraftIfCurrent(
      CONCURRENCY_TEST_PAGE,
      CONCURRENCY_TEST_ACTOR,
      null,
      baseVersion,
    );
    assert.equal(stalePublish.ok, false, "publish ด้วย version เก่าต้องไม่ผ่าน");
    if (stalePublish.ok) throw new Error("unreachable");
    assert.equal(stalePublish.conflict.version, saved.version);

    let emptyPublishBlocked = false;
    try {
      await publishDraft(CONCURRENCY_TEST_PAGE, CONCURRENCY_TEST_ACTOR, null, { requireBlocks: true });
    } catch (error) {
      emptyPublishBlocked = error instanceof Error && error.message === "empty-document";
    }
    assert.equal(emptyPublishBlocked, true, "publishDraft ต้องปฏิเสธเอกสารว่าง");
    assert.equal(
      await countWhere("page_document where page = $1 and status = 'published'", [CONCURRENCY_TEST_PAGE]),
      0,
      "เผยแพร่เอกสารว่างต้องไม่เกิดแถว published",
    );

    let guardedPublishBlocked = false;
    try {
      await publishDraftIfCurrent(CONCURRENCY_TEST_PAGE, CONCURRENCY_TEST_ACTOR, null, saved.version);
    } catch (error) {
      guardedPublishBlocked = error instanceof Error && error.message === "empty-document";
    }
    assert.equal(guardedPublishBlocked, true, "publishDraftIfCurrent ต้องปฏิเสธเอกสารว่าง");

    const restored = await saveDraftIfCurrent(
      CONCURRENCY_TEST_PAGE,
      document,
      CONCURRENCY_TEST_ACTOR,
      saved.version,
    );
    assert.ok(restored.ok, "บันทึกเอกสารที่มีบล็อกด้วย version ล่าสุดต้องผ่าน");

    const published = await publishDraftIfCurrent(
      CONCURRENCY_TEST_PAGE,
      CONCURRENCY_TEST_ACTOR,
      "check:db",
      restored.version,
    );
    assert.ok(published.ok, "publish ด้วย version ล่าสุดต้องผ่าน");
    assert.ok(published.revision >= 1, "ต้องได้เลขรุ่น");
    assert.equal(
      await countWhere("page_document_revision where page = $1", [CONCURRENCY_TEST_PAGE]),
      1,
      "ต้องมีประวัติการเผยแพร่ 1 รุ่น",
    );
    assert.equal(
      await countWhere("audit_log where target = $1 and action = 'publish'", [CONCURRENCY_TEST_PAGE]),
      1,
      "ต้องมี audit publish 1 ครั้ง",
    );

    done("optimistic concurrency + กันเผยแพร่เอกสารว่าง (รอบที่ 323)", "stale token · conflict · empty publish");
  } finally {
    await cleanup();
    assert.equal(
      await countWhere("page_document where page = $1", [CONCURRENCY_TEST_PAGE]),
      0,
      "ต้องไม่เหลือแถวทดสอบ",
    );
  }
}

const SCHEDULE_EMPTY_PAGE = "check-db-schedule-empty";
const SCHEDULE_EMPTY_ACTOR = "check-db-schedule-empty@example.invalid";

/**
 * D-323-2 (รอบที่ 324) — หน้าเปล่าที่ตั้งกำหนดเวลาไว้
 * 1. หน้าภาพรวมต้องเห็นเป็น `blocked` ล่วงหน้า
 * 2. ถึงกำหนดแล้วต้องไม่เผยแพร่ และกำหนดต้องยังอยู่ (ให้คนแก้/ล้าง)
 * 3. ล้างกำหนดได้จริง
 */
async function checkScheduledEmptyGuard(): Promise<void> {
  const pool = getPool();

  const cleanup = async (): Promise<void> => {
    await pool.query("delete from page_document where page = $1", [SCHEDULE_EMPTY_PAGE]);
    await pool.query("delete from page_document_revision where page = $1", [SCHEDULE_EMPTY_PAGE]);
    await pool.query("delete from audit_log where target = $1", [SCHEDULE_EMPTY_PAGE]);
  };

  await cleanup();

  const templatePage = TEMPLATED_PAGE_IDS[0];
  assert.ok(templatePage !== undefined, "ต้องมีหน้าตัวอย่างที่มีเทมเพลตอย่างน้อย 1 หน้า");
  const template = buildBlockTemplate(templatePage);
  assert.ok(template !== null, `${templatePage}: ต้องสร้างเทมเพลตได้`);

  const emptyDocument = { ...template, page: SCHEDULE_EMPTY_PAGE, blocks: [] };
  assert.equal(countRawBlocks(emptyDocument), 0, "เอกสารทดสอบต้องว่างจริง");

  try {
    await saveDraft(SCHEDULE_EMPTY_PAGE, emptyDocument, SCHEDULE_EMPTY_ACTOR);

    const now = new Date();
    const due = new Date(now.getTime() - 60 * 1000).toISOString();
    await setPublishSchedule(SCHEDULE_EMPTY_PAGE, due, SCHEDULE_EMPTY_ACTOR);

    const overview = await scheduledPublishOverview({ now });
    assert.ok(overview !== null, "หน้าภาพรวมต้องอ่านกำหนดเวลาได้");
    assert.ok(
      overview.blocked.some((row) => row.page === SCHEDULE_EMPTY_PAGE && row.reason === "empty-document"),
      "หน้าเปล่าที่ตั้งกำหนดไว้ต้องถูกทำเครื่องหมาย blocked",
    );

    let blocked = false;
    try {
      await publishDuePage(SCHEDULE_EMPTY_PAGE, due, SCHEDULE_EMPTY_ACTOR, "check:db");
    } catch (error) {
      blocked = error instanceof Error && error.message === "empty-document";
    }
    assert.equal(blocked, true, "ถึงกำหนดแล้วต้องไม่เผยแพร่เอกสารว่าง");
    assert.equal(
      await countWhere("page_document where page = $1 and status = 'published'", [SCHEDULE_EMPTY_PAGE]),
      0,
      "ต้องไม่เกิดฉบับเผยแพร่",
    );
    assert.notEqual(await readPublishSchedule(SCHEDULE_EMPTY_PAGE), null, "เผยแพร่ไม่สำเร็จ = กำหนดต้องยังอยู่");

    await setPublishSchedule(SCHEDULE_EMPTY_PAGE, null, SCHEDULE_EMPTY_ACTOR);
    assert.equal(await readPublishSchedule(SCHEDULE_EMPTY_PAGE), null, "ล้างกำหนดจากหน้าภาพรวมได้");

    done("กำหนดเวลาของหน้าเปล่า: เตือนบน /admin + ล้างกำหนดได้ (D-323-2)", "empty-document · schedule remains");
  } finally {
    await cleanup();
    assert.equal(
      await countWhere("page_document where page = $1", [SCHEDULE_EMPTY_PAGE]),
      0,
      "ต้องไม่เหลือแถวทดสอบ",
    );
  }
}

const JSON_CONCURRENCY_PAGE = "check-db-json-concurrency";
const JSON_CONCURRENCY_ACTOR = "check-db-json-concurrency@example.invalid";

/**
 * D-323-1 (รอบที่ 324) — เอกสาร JSON (navbar/footer/ป้าย/settings) ที่ใช้ `page_document` เดียวกัน
 * ต้องมี guarded save/publish และ **ไม่ติดด่านเอกสารว่าง** เพราะ JSON ว่างไม่ใช่หน้าเปล่า
 */
async function checkJsonConcurrency(): Promise<void> {
  const pool = getPool();

  const cleanup = async (): Promise<void> => {
    await pool.query("delete from page_document where page = $1", [JSON_CONCURRENCY_PAGE]);
    await pool.query("delete from page_document_revision where page = $1", [JSON_CONCURRENCY_PAGE]);
    await pool.query("delete from audit_log where target = $1", [JSON_CONCURRENCY_PAGE]);
  };

  await cleanup();

  try {
    await saveJsonDraft(JSON_CONCURRENCY_PAGE, { value: 1 }, JSON_CONCURRENCY_ACTOR);
    const initial = await loadDocumentRow(JSON_CONCURRENCY_PAGE, "draft");
    assert.ok(initial !== null, "ต้องมีฉบับร่าง JSON เริ่มต้น");

    const staleSave = await saveJsonDraftIfCurrent(JSON_CONCURRENCY_PAGE, { value: 2 }, JSON_CONCURRENCY_ACTOR, null);
    assert.equal(staleSave.ok, false, "token ว่างต้องไม่เขียนทับแถวที่มีอยู่");

    const afterStale = await loadDocumentRow(JSON_CONCURRENCY_PAGE, "draft");
    assert.deepEqual(afterStale?.raw, { value: 1 }, "conflict ต้องไม่เปลี่ยนเนื้อหา");

    const saved = await saveJsonDraftIfCurrent(
      JSON_CONCURRENCY_PAGE,
      { value: 2 },
      JSON_CONCURRENCY_ACTOR,
      initial.version,
    );
    assert.equal(saved.ok, true, "token ตรงต้องบันทึกได้");

    const stalePublish = await publishJsonDraftIfCurrent(
      JSON_CONCURRENCY_PAGE,
      JSON_CONCURRENCY_ACTOR,
      null,
      initial.version,
    );
    assert.equal(stalePublish.ok, false, "publish ด้วย token เก่าต้องถูกปฏิเสธ");
    assert.equal(
      await countWhere("page_document where page = $1 and status = 'published'", [JSON_CONCURRENCY_PAGE]),
      0,
      "publish ที่ conflict ต้องไม่เกิดฉบับเผยแพร่",
    );

    const goodVersion = saved.ok ? saved.version : null;
    assert.ok(goodVersion !== null, "guarded save ต้องคืน version ใหม่");
    const published = await publishJsonDraftIfCurrent(
      JSON_CONCURRENCY_PAGE,
      JSON_CONCURRENCY_ACTOR,
      null,
      goodVersion,
    );
    assert.equal(published.ok, true, "JSON ต้องเผยแพร่ได้แม้ไม่มีบล็อก");
    assert.deepEqual(
      (await loadDocumentRow(JSON_CONCURRENCY_PAGE, "published"))?.raw,
      { value: 2 },
      "ฉบับเผยแพร่ต้องเป็นค่าล่าสุด",
    );

    done("guarded save/publish ของเอกสาร JSON (D-323-1)", "stale token · conflict · publish ได้โดยไม่ติดด่านบล็อก");
  } finally {
    await cleanup();
    assert.equal(
      await countWhere("page_document where page = $1", [JSON_CONCURRENCY_PAGE]),
      0,
      "ต้องไม่เหลือแถวทดสอบ",
    );
  }
}

/** อีเมล/ป้ายที่ใช้ตามหารอยทดสอบของข้อ 8 — ต้องไม่ชนกับข้อมูลจริงของผู้ใช้ */
const RETENTION_TEST_EMAIL = "check-db-retention@example.invalid";
const RETENTION_TEST_ACTION = "check-db-retention";

async function countWhere(sql: string, params: readonly unknown[]): Promise<number> {
  const { rows } = await getPool().query<{ n: number }>(`select count(*)::int as n from ${sql}`, [...params]);
  return rows[0]?.n ?? 0;
}

/**
 * เก็บกวาด "หมวดทดสอบ" ให้หมด **ทุกตารางที่เกี่ยวข้อง** (รอบที่ 281)
 *
 * ⚠️ ทำไมต้องมีตัวช่วยนี้: ตั้งแต่รอบที่ 281 `createProductCategoryAdmin()` สร้าง **แถว `page`**
 * ของหน้าตัวสร้างให้พร้อมหมวด (มติ D30 ข้อ 3) ⇒ SQL ที่ลบแค่ `product_category` จะเหลือ
 * **หน้าลอย** ค้างในตาราง `page` ทุกครั้งที่รัน `check:db`
 * (เจอจริง: `product-check-db-category` ค้าง แล้วถูก migration 0043 เก็บเข้าไปเป็นหน้าเต็มตัว)
 *
 * กติกาเดียวกับตัวลบในแอป (`deleteEmptyCategoryAdmin`) — ไม่มี FK ให้พึ่ง ⇒ ลบเองทีละตาราง
 *
 * ⚠️ รอบที่ 286: ประวัติที่อยู่ของหมวดที่ "ถูกลบ" ตอนนี้อยู่ต่อแบบ **ปลดระวาง** (`category_id = null`)
 * ⇒ ลบด้วย `category_id` ไม่ถึง ต้องส่ง `extraSlugs` (ที่อยู่ที่วงจรนี้สร้าง) มาเก็บกวาดด้วย
 */
async function removeTestCategory(id: string, extraSlugs: readonly string[] = []): Promise<void> {
  const pageId = productDetailPageId(id);
  await getPool().query("delete from page_document_revision where page = $1", [pageId]);
  await getPool().query("delete from page_document where page = $1", [pageId]);
  await getPool().query("delete from page where id = $1", [pageId]);
  await getPool().query("delete from product_category_slug_history where category_id = $1", [id]);
  if (extraSlugs.length > 0) {
    await getPool().query("delete from product_category_slug_history where slug = any($1::text[])", [[...extraSlugs]]);
  }
  await getPool().query("delete from product_category where id = $1", [id]);
}

/**
 * 8) ระยะเก็บข้อมูลส่วนบุคคล (X2b) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ว่า "ตัวลบ" ลบเฉพาะของที่หมดอายุ และลบไฟล์เรซูเม่ตามใบสมัครไปด้วย
 *   วิธี: สร้างแถวสังเคราะห์ที่รู้อายุแน่นอน (เก่า/ใหม่) → นับ (dry run) → ลบจริง → ตรวจทีละแถว
 *   แล้ว **ลบรอยทดสอบทั้งหมด** ให้จำนวนแถวกลับมาเท่าเดิม (กติกาเดียวกับข้อ 1–7)
 * ⚠️ เรียก `purgeExpired()` ตรง ๆ (ไม่ผ่าน `purgeNow`) ⇒ **การทดสอบไม่เขียน audit log เอง**
 */
async function checkRetention(): Promise<void> {
  const before = {
    submissions: await countWhere("form_submission where email = $1", [RETENTION_TEST_EMAIL]),
    attempts: await countWhere("login_attempt where email = $1", [RETENTION_TEST_EMAIL]),
    audit: await countWhere("audit_log where action = $1", [RETENTION_TEST_ACTION]),
  };
  assert.deepEqual(before, { submissions: 0, attempts: 0, audit: 0 }, "ต้องไม่มีรอยทดสอบค้างจากรอบก่อน");

  const pool = getPool();
  let oldCareersId = 0;

  try {
    /* แถว "เก่า" — เกินระยะเก็บทุกชั้น */
    await pool.query(
      `insert into form_submission (form, email, name, message, consent, created_at) values
         ('contact',    $1, 'เก่า-ติดต่อ',   'เกิน 1 ปี',    true, now() - interval '2 years'),
         ('newsletter', $1, '',              'เกิน 1 ปี',    true, now() - interval '2 years'),
         ('careers',    $1, 'เก่า-สมัครงาน', 'เกิน 6 เดือน', true, now() - interval '1 year')`,
      [RETENTION_TEST_EMAIL],
    );

    /* แถว "ใหม่" — ยังไม่ถึงกำหนด ⇒ ต้องรอด */
    await pool.query(
      `insert into form_submission (form, email, name, message, consent, created_at) values
         ('contact', $1, 'ใหม่-ติดต่อ',   'เพิ่งส่ง', true, now()),
         ('careers', $1, 'ใหม่-สมัครงาน', 'เพิ่งส่ง', true, now())`,
      [RETENTION_TEST_EMAIL],
    );

    /* ไฟล์แนบของใบสมัคร "เก่า" — ต้องถูกลบตามแถวแม่ (on delete cascade) */
    const careers = await pool.query<{ id: string }>(
      "select id from form_submission where email = $1 and form = 'careers' and created_at < now() - interval '30 days'",
      [RETENTION_TEST_EMAIL],
    );
    oldCareersId = Number(careers.rows[0]?.id ?? 0);
    assert.ok(oldCareersId > 0, "ต้องหาแถวใบสมัครงานเก่าเจอ");
    await pool.query(
      "insert into form_attachment (submission_id, filename, mime, size_bytes, data) values ($1, $2, $3, $4, $5)",
      [oldCareersId, "resume.pdf", "application/pdf", 4, Buffer.from("%PDF")],
    );

    await pool.query(
      `insert into login_attempt (email, succeeded, created_at) values
         ($1, false, now() - interval '60 days'),
         ($1, true,  now())`,
      [RETENTION_TEST_EMAIL],
    );
    await pool.query(
      `insert into audit_log (actor_email, action, target, detail, created_at) values
         ($1, $2, 'retention-test', 'เก่า', now() - interval '200 days'),
         ($1, $2, 'retention-test', 'ใหม่', now())`,
      [RETENTION_TEST_EMAIL, RETENTION_TEST_ACTION],
    );

    assert.equal(
      await countWhere("form_submission where email = $1", [RETENTION_TEST_EMAIL]),
      5,
      "ต้องสร้างแถวสังเคราะห์ครบ 5 แถว",
    );

    /* นับก่อนลบ (dry run) */
    const dry = await purgeExpired({ dryRun: true });
    assert.ok(dry !== null, "dry run ต้องได้ผลลัพธ์เมื่อมี DATABASE_URL");
    assert.ok(dry.counts.contact >= 1, "dry run ต้องนับข้อความติดต่อที่หมดอายุ");
    assert.ok(dry.counts.careers >= 1, "dry run ต้องนับใบสมัครงานที่หมดอายุ");
    assert.ok(dry.counts.loginAttempt >= 1, "dry run ต้องนับร่องรอยล็อกอินที่หมดอายุ");
    assert.ok(dry.counts.auditLog >= 1, "dry run ต้องนับ audit log ที่หมดอายุ");
    done("dry run นับแถวหมดอายุได้โดยไม่ลบ", `รวม ${dry.total} แถว`);

    /* ลบจริง */
    const purged = await purgeExpired();
    assert.ok(purged !== null, "ลบจริงต้องได้ผลลัพธ์");
    assert.equal(purged.dryRun, false, "ลบจริงต้องไม่ใช่ dry run");
    done("ลบจริงตามระยะเก็บ", summarizePurge(purged.counts));

    /* ของเก่าต้องหาย — ตรวจทีละชนิด (ไม่ดูยอดรวม เพราะอาจมีข้อมูลจริงปนอยู่) */
    const gone = {
      oldContact: await countWhere(
        "form_submission where email = $1 and form = 'contact' and created_at < now() - interval '1 year'",
        [RETENTION_TEST_EMAIL],
      ),
      oldNewsletter: await countWhere("form_submission where email = $1 and form = 'newsletter'", [RETENTION_TEST_EMAIL]),
      oldCareers: await countWhere("form_submission where id = $1", [oldCareersId]),
      oldAttachment: await countWhere("form_attachment where submission_id = $1", [oldCareersId]),
      oldAttempt: await countWhere(
        "login_attempt where email = $1 and created_at < now() - interval '30 days'",
        [RETENTION_TEST_EMAIL],
      ),
      oldAudit: await countWhere(
        "audit_log where action = $1 and created_at < now() - interval '90 days'",
        [RETENTION_TEST_ACTION],
      ),
    };
    assert.deepEqual(
      gone,
      { oldContact: 0, oldNewsletter: 0, oldCareers: 0, oldAttachment: 0, oldAttempt: 0, oldAudit: 0 },
      "แถวที่หมดอายุต้องถูกลบครบ (รวมไฟล์แนบของใบสมัคร)",
    );
    done("ของที่หมดอายุถูกลบครบ + ไฟล์เรซูเม่ถูกลบตามใบสมัคร", `ไฟล์แนบของใบสมัคร #${oldCareersId} หายไปแล้ว`);

    /* ของใหม่ต้องยังอยู่ */
    const kept = {
      freshContact: await countWhere("form_submission where email = $1 and form = 'contact'", [RETENTION_TEST_EMAIL]),
      freshCareers: await countWhere("form_submission where email = $1 and form = 'careers'", [RETENTION_TEST_EMAIL]),
      freshAttempt: await countWhere("login_attempt where email = $1", [RETENTION_TEST_EMAIL]),
      freshAudit: await countWhere("audit_log where action = $1", [RETENTION_TEST_ACTION]),
    };
    assert.deepEqual(
      kept,
      { freshContact: 1, freshCareers: 1, freshAttempt: 1, freshAudit: 1 },
      "แถวที่ยังไม่ถึงกำหนดต้องไม่ถูกลบ",
    );
    done("ของที่ยังไม่ถึงกำหนดยังอยู่ครบ", "ติดต่อ 1 · สมัครงาน 1 · ล็อกอิน 1 · audit 1");
  } finally {
    /* คืนสภาพ: ลบรอยทดสอบทั้งหมด (ไฟล์แนบหายตาม cascade) */
    await getPool().query("delete from form_submission where email = $1", [RETENTION_TEST_EMAIL]);
    await getPool().query("delete from login_attempt where email = $1", [RETENTION_TEST_EMAIL]);
    await getPool().query("delete from audit_log where action = $1", [RETENTION_TEST_ACTION]);

    const after = {
      submissions: await countWhere("form_submission where email = $1", [RETENTION_TEST_EMAIL]),
      attempts: await countWhere("login_attempt where email = $1", [RETENTION_TEST_EMAIL]),
      audit: await countWhere("audit_log where action = $1", [RETENTION_TEST_ACTION]),
    };
    assert.deepEqual(after, before, "ลบรอยทดสอบต้องไม่เหลืออะไรค้าง");
    done("คืนสภาพตารางข้อมูลส่วนบุคคลแล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 9) ข้อมูลที่ "การ์ดระยะเก็บ" บนหน้าภาพรวมใช้ — อ่านล้วน ไม่เขียนอะไร
 * (พิสูจน์ว่าหน้าจอหลังบ้านมีข้อมูลแสดงจริง และรอบถัดไปสอดคล้องกับประวัติการลบ)
 */
async function checkRetentionOverview(): Promise<void> {
  const overview = await retentionOverview();
  assert.ok(overview !== null, "ต้องอ่านสถานะระยะเก็บได้เมื่อมี DATABASE_URL");
  assert.equal(overview.steps.length, RETENTION_CLASSES.length, "ตารางระยะเก็บต้องครบทุกชั้นข้อมูล");
  assert.ok(overview.dueTotal >= 0, "จำนวนแถวค้างลบต้องไม่ติดลบ");
  assert.ok(overview.contentTrashDue >= 0, "จำนวนเนื้อหาในถังขยะที่จะลบต้องไม่ติดลบ (รอบที่ 174)");

  if (overview.lastPurgeAt === null) {
    assert.equal(overview.nextDueAt, null, "ไม่เคยลบ = ลบได้เดี๋ยวนี้ (ไม่มีรอบถัดไป)");
  } else {
    assert.ok(Number.isFinite(new Date(overview.lastPurgeAt).getTime()), "เวลาลบรอบล่าสุดต้องเป็นวันที่จริง");
    assert.ok(overview.nextDueAt !== null, "เคยลบแล้วต้องบอกเวลารอบถัดไปได้");
  }

  done("การ์ดระยะเก็บบนหน้าภาพรวมอ่านข้อมูลได้", `ชั้นข้อมูล ${overview.steps.length} · ค้างลบ ${overview.dueTotal} แถว`);
}

/**
 * 10) ระยะเก็บของ "ประวัติเนื้อหา" (มติรอบที่ 77 — ผู้ใช้เลือกเอง)
 *
 * พิสูจน์ 2 อย่างที่สำคัญที่สุด
 * 1. ประวัติที่เก่ากว่าระยะเก็บ **ถูกลบจริง** (ไม่งั้นนโยบายที่ประกาศบน `/privacy` เป็นเท็จ)
 * 2. **รุ่นล่าสุดของแต่ละหน้ารอดเสมอ** — หน้าที่ทั้งหน้าถูกแก้ครั้งสุดท้ายนานกว่า 1 ปี
 *    ต้องยังเหลือ 1 รุ่นให้ย้อนกลับ (กันเคส "ผู้ใช้กู้คืนประวัติแล้วเจอ pageless")
 *
 * ใช้ชื่อหน้า `check-db-*` ที่ไม่มีอยู่จริง (ทั้งสองตารางไม่มี FK) ⇒ ไม่แตะเนื้อหาจริงเลย
 * และลบรอยทดสอบใน `finally` เหมือนข้ออื่น
 */
async function checkRevisionPurge(): Promise<void> {
  const pool = getPool();

  /* หน้า A: เก่าทั้ง 3 รุ่น → ต้องเหลือรุ่น 3 · หน้า B: เก่า 1 + ใหม่ 1 → ต้องเหลือทั้งคู่ */
  const oldPage = "check-db-revision-old";
  const freshPage = "check-db-revision-fresh";
  const oldContentPage = "check-db-content-revision-old";

  const leftovers = {
    blockOld: await countWhere("page_document_revision where page like 'check-db-revision-%'", []),
    contentOld: await countWhere("content_revision where page like 'check-db-content-revision-%'", []),
  };
  assert.deepEqual(leftovers, { blockOld: 0, contentOld: 0 }, "ต้องไม่มีรอยทดสอบประวัติค้างจากรอบก่อน");

  try {
    /* แถวเก่า: 800 วัน (เกิน 365 วันแน่นอน) — ของใหม่: เดี๋ยวนี้ */
    await pool.query(
      `insert into page_document_revision (page, revision, document, created_at, created_by) values
        ($1, 1, '{"blocks":[]}'::jsonb, now() - interval '800 days', $3),
        ($1, 2, '{"blocks":[]}'::jsonb, now() - interval '700 days', $3),
        ($1, 3, '{"blocks":[]}'::jsonb, now() - interval '600 days', $3),
        ($2, 1, '{"blocks":[]}'::jsonb, now() - interval '700 days', $3),
        ($2, 2, '{"blocks":[]}'::jsonb, now(), $3)`,
      [oldPage, freshPage, "check-db"],
    );
    await pool.query(
      `insert into content_revision (page, revision, status, snapshot, created_at, created_by) values
        ($1, 1, 'archived', '{}'::jsonb, now() - interval '800 days', $2),
        ($1, 2, 'archived', '{}'::jsonb, now() - interval '700 days', $2)`,
      [oldContentPage, "check-db"],
    );
    done("สร้างประวัติสังเคราะห์", "บล็อกเก่า 3 รุ่น + ใหม่ 1 · ฟิลด์เก่า 2 รุ่น");

    /* นับก่อนลบ (dry run) — ต้องเห็น >= 4 (บล็อก 2 + ฟิลด์ 1 + ... ตามจริง 3) */
    const dry = await purgeExpired({ dryRun: true });
    assert.ok(dry !== null, "ต้องอ่านสถานะได้");
    assert.ok(
      dry.counts.blockRevision >= 2,
      `ต้องเห็นประวัติบล็อกหมดอายุอย่างน้อย 2 รุ่น (เห็น ${dry.counts.blockRevision})`,
    );
    assert.ok(dry.counts.contentRevision >= 1, `ต้องเห็นประวัติฟิลด์หมดอายุ (เห็น ${dry.counts.contentRevision})`);
    done(
      "นับประวัติที่หมดอายุก่อนลบ (dry run)",
      `บล็อก ${dry.counts.blockRevision} · ฟิลด์ ${dry.counts.contentRevision}`,
    );

    /* ลบจริงด้วยเส้นทางเดียวกับตัวลบอัตโนมัติ */
    const purged = await purgeExpired();
    assert.ok(purged !== null, "ลบจริงต้องได้รายงาน");

    /* หน้า A: ต้องเหลือรุ่น 3 (รุ่นล่าสุด) เท่านั้น — 1 กับ 2 ถูกลบ */
    const keepLatest = await countWhere("page_document_revision where page = $1 and revision = 3", [oldPage]);
    const olderGone = await countWhere("page_document_revision where page = $1 and revision < 3", [oldPage]);
    assert.equal(keepLatest, 1, "รุ่นล่าสุดของหน้าที่เก่าทั้งหน้า ต้องถูกเก็บไว้เสมอ");
    assert.equal(olderGone, 0, "รุ่นที่เก่ากว่าต้องถูกลบ");
    done("ประวัติเก่าถูกลบ แต่รุ่นล่าสุดของหน้ายังอยู่", `${oldPage} เหลือรุ่น 3`);

    /* หน้า B: ทั้งสองรุ่นยังอยู่ (รุ่น 2 ใหม่ · รุ่น 1 เก่าแต่เป็นรุ่นเดียว... ต้องถูกลบเพราะไม่ใช่รุ่นล่าสุด) */
    const fresh = {
      newest: await countWhere("page_document_revision where page = $1 and revision = 2", [freshPage]),
      older: await countWhere("page_document_revision where page = $1 and revision = 1", [freshPage]),
    };
    assert.equal(fresh.newest, 1, "รุ่นใหม่ต้องอยู่");
    assert.equal(fresh.older, 0, "รุ่นเก่าของหน้าเดียวกันต้องถูกลบ (ไม่ใช่รุ่นล่าสุด)");
    done("หน้าเดียวกัน: เก็บเฉพาะรุ่นล่าสุด", `${freshPage} เหลือรุ่น 2`);

    /* ประวัติแบบฟิลด์: เหลือรุ่น 2 เท่านั้น */
    const content = {
      kept: await countWhere("content_revision where page = $1 and revision = 2", [oldContentPage]),
      gone: await countWhere("content_revision where page = $1 and revision = 1", [oldContentPage]),
    };
    assert.deepEqual(content, { kept: 1, gone: 0 }, "ประวัติฟิลด์ต้องเหลือรุ่นล่าสุดและลบรุ่นเก่า");
    done("ประวัติฟิลด์ (content_revision) ทำงานตามกฎเดียวกัน");
  } finally {
    /* คืนสภาพ: ลบรอยทดสอบทั้งหมด แล้วยืนยันว่าไม่เหลือ */
    await pool.query("delete from page_document_revision where page like 'check-db-revision-%'");
    await pool.query("delete from content_revision where page like 'check-db-content-revision-%'");

    const after = {
      blockOld: await countWhere("page_document_revision where page like 'check-db-revision-%'", []),
      contentOld: await countWhere("content_revision where page like 'check-db-content-revision-%'", []),
    };
    assert.deepEqual(after, { blockOld: 0, contentOld: 0 }, "ลบรอยทดสอบประวัติต้องไม่เหลืออะไรค้าง");
    done("คืนสภาพตารางประวัติแล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 11) คำขอใช้สิทธิ์: "ลบข้อมูลทั้งหมดของอีเมลนี้" (PDPA · รอบที่ 77)
 *
 * พิสูจน์ 5 อย่าง
 * 1. ลบ **ครบทุกฟอร์ม** ของอีเมลนั้น (ติดต่อ + ข่าวสาร + ใบสมัครงาน) ในคำสั่งเดียว
 * 2. **ไฟล์เรซูเม่หายตามใบสมัคร** (`on delete cascade`)
 * 3. **ไม่แตะข้อมูลของอีเมลอื่น** (ข้อนี้สำคัญที่สุด — ลบเกิน = ข้อมูลคนอื่นหายถาวร)
 * 4. ตัวพิมพ์ใหญ่/ช่องว่างต้องไม่ทำให้ลบไม่ครบ
 * 5. บันทึก audit ใช้ **อีเมลแบบปิดบางส่วน** เท่านั้น
 */
async function checkErasure(): Promise<void> {
  const pool = getPool();
  const target = "check-db-erase-target@example.invalid";
  /* ตัวพิมพ์ต่าง = ต้องถูกลบด้วย (พิสูจน์ว่าเทียบแบบ normalize จริง) */
  const targetMixedCase = "Check-DB-Erase-Target@Example.INVALID";
  const bystander = "check-db-erase-bystander@example.invalid";
  const actor = "check-db@example.invalid";

  const before = {
    target: await countWhere("form_submission where lower(btrim(email)) = $1", [target]),
    bystander: await countWhere("form_submission where lower(btrim(email)) = $1", [bystander]),
    audit: await countWhere("audit_log where actor_email = $1", [actor]),
  };
  assert.deepEqual(before, { target: 0, bystander: 0, audit: 0 }, "ต้องไม่มีรอยทดสอบค้างจากรอบก่อน");

  let careersId = 0;

  try {
    await pool.query(
      `insert into form_submission (form, email, name, message, consent) values
        ('contact', $1, 'ผู้ขอ', 'ขอให้ลบข้อมูล', true),
        ('newsletter', $2, 'ผู้ขอ', 'สมัครข่าว', true)`,
      [target, targetMixedCase],
    );
    const { rows } = await pool.query<{ id: string }>(
      `insert into form_submission (form, email, name, message, consent) values
        ('careers', $1, 'ผู้ขอ', 'สมัครงาน', true) returning id`,
      [target],
    );
    careersId = Number(rows[0]?.id ?? 0);
    assert.ok(careersId > 0, "ต้องสร้างใบสมัครทดสอบได้");

    await pool.query(
      `insert into form_attachment (submission_id, filename, mime, size_bytes, data)
       values ($1, 'cv.pdf', 'application/pdf', 4, $2)`,
      [careersId, Buffer.from("test")],
    );
    await pool.query(
      `insert into form_submission (form, email, name, message, consent) values
        ('contact', $1, 'คนข้าง ๆ', 'ต้องไม่ถูกลบ', true)`,
      [bystander],
    );

    const preview = await erasurePreview(target);
    assert.ok(preview !== null, "ต้องอ่านตัวอย่างก่อนลบได้");
    assert.deepEqual(
      preview.counts,
      { contact: 1, newsletter: 1, careers: 1, attachments: 1 },
      "ต้องเห็นครบทุกฟอร์มของอีเมลนี้ (รวมแบบตัวพิมพ์ผสม)",
    );
    done(
      "นับข้อมูลของอีเมลเป้าหมายก่อนลบ",
      `ติดต่อ ${preview.counts.contact} · ข่าวสาร ${preview.counts.newsletter} · สมัครงาน ${preview.counts.careers} · ไฟล์แนบ ${preview.counts.attachments}`,
    );

    const report = await eraseSubject({ email: target, actorEmail: actor });
    assert.ok(report !== null, "ลบต้องได้รายงาน");
    assert.equal(report.total, 3, "ต้องลบครบ 3 รายการ");
    assert.equal(report.nothingFound, false);
    assert.ok(report.masked.includes("***") && !report.masked.includes(target), "รายงานต้องเป็นแบบปิดบางส่วน");

    const after = {
      targetRows: await countWhere("form_submission where lower(btrim(email)) = $1", [target]),
      targetAttachments: await countWhere("form_attachment where submission_id = $1", [careersId]),
      bystanderRows: await countWhere("form_submission where lower(btrim(email)) = $1", [bystander]),
      auditRows: await countWhere("audit_log where actor_email = $1 and action = 'erase-subject'", [actor]),
    };
    assert.deepEqual(
      after,
      { targetRows: 0, targetAttachments: 0, bystanderRows: 1, auditRows: 1 },
      "ลบครบ + ไฟล์แนบหายตาม + ห้ามแตะอีเมลอื่น + ต้องมีบันทึกการลบ 1 แถว",
    );
    done("ลบข้อมูลอีเมลเป้าหมายครบ + ไม่แตะอีเมลอื่น", "ไฟล์เรซูเม่หายตามใบสมัคร · audit 1 แถว");

    const { rows: detailRows } = await pool.query<{ detail: string | null }>(
      "select detail from audit_log where actor_email = $1 order by created_at desc limit 1",
      [actor],
    );
    const detail = detailRows[0]?.detail ?? "";
    assert.ok(!detail.includes(target), "บันทึกการลบห้ามมีอีเมลเต็ม");
    assert.ok(detail.includes("***"), "บันทึกต้องเป็นแบบปิดบางส่วน");
    done("บันทึกการลบไม่เก็บอีเมลเต็ม", `detail = ${detail}`);

    const second = await eraseSubject({ email: target, actorEmail: actor });
    assert.equal(second?.nothingFound, true, "ลบซ้ำต้องบอกว่าไม่พบข้อมูล ไม่ใช่พัง");
    done("ลบซ้ำอย่างปลอดภัย", "ไม่พบข้อมูล · ไม่เกิด error");
  } finally {
    /* คืนสภาพ: ลบรอยทดสอบทั้งหมด (ไฟล์แนบหายตาม cascade) */
    await pool.query("delete from form_submission where lower(btrim(email)) in ($1, $2)", [target, bystander]);
    await pool.query("delete from audit_log where actor_email = $1", [actor]);

    const after = {
      target: await countWhere("form_submission where lower(btrim(email)) = $1", [target]),
      bystander: await countWhere("form_submission where lower(btrim(email)) = $1", [bystander]),
      audit: await countWhere("audit_log where actor_email = $1", [actor]),
    };
    assert.deepEqual(after, { target: 0, bystander: 0, audit: 0 }, "ลบรอยทดสอบต้องไม่เหลืออะไรค้าง");
    done("คืนสภาพตารางคำขอใช้สิทธิ์แล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 12) ถังขยะ (X2.4 · รอบที่ 78) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ 7 อย่างที่ผู้ใช้รู้สึกได้จริง
 * 1. ย้ายภาพเข้าถัง → **หายจากทุกทางที่เว็บใช้** (ไบนารี/รายการ/ค้นหา/สถิติ) แต่ยังอยู่ในถัง
 * 2. **กู้คืนแล้วกลับมาใช้ได้** (พาธ `/media/<id>` เดิม ⇒ บล็อกที่อ้างถึงไม่พัง)
 * 3. กู้คืนซ้ำ = บอกว่าไม่พบ ไม่ใช่พัง
 * 4. **ลบถาวรของที่ยังใช้งานอยู่ไม่ได้** (ด่านอยู่ใน SQL ไม่ใช่แค่ UI)
 * 5. พรีเซ็ตบล็อกใช้กลไกเดียวกัน (ย้ายเข้า/กู้คืน)
 * 6. **ตัวลบตามกำหนด** ลบเฉพาะของที่พ้นระยะเก็บ — ของที่เพิ่งลบยังอยู่
 * 7. ลบถาวรแล้วแถวหายจริง
 *
 * ⚠️ ไม่เรียก `emptyTrash()` ในด่านนี้โดยเจตนา — คำสั่งนั้นล้างของจริงทุกชิ้นในถังของฐานข้อมูลที่รันอยู่
 *    (การพิสูจน์เส้นทางนั้นใช้การสแกนซอร์สใน `scripts/test-trash.ts` แทน)
 * ⚠️ รอยทดสอบใช้คำนำหน้า `check-db-trash` และถูกลบใน `finally` เสมอ
 */
const MEDIA_DEDUPE_TEST_PREFIX = "check-db-dedupe";

/**
 * ตรวจ dedupe ของคลังภาพด้วยลายนิ้วมือ (sha256) — รอบ 429
 * 1. เพิ่มไฟล์เดิมซ้ำ = ได้แถวเดิม (จำนวนแถวไม่เพิ่ม)
 * 2. ภาพในถังไม่ถูกนำ id กลับมาใช้ (และไม่ทำให้ findMediaIdBySha256 คืน id ที่เสิร์ฟ 404)
 * 3. "แทนไฟล์" ต้องอัปเดต sha256 ตามเนื้อหาใหม่
 */
async function checkMediaDedupe(): Promise<void> {
  const pool = getPool();
  const actor = "check-db-dedupe@example.invalid";
  const nonce = `${process.pid}-${Date.now()}`;
  const bytes = Buffer.from(`${MEDIA_DEDUPE_TEST_PREFIX}-${nonce}`);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const id1 = `${MEDIA_DEDUPE_TEST_PREFIX}-1`;
  const id2 = `${MEDIA_DEDUPE_TEST_PREFIX}-2`;
  const id3 = `${MEDIA_DEDUPE_TEST_PREFIX}-3`;

  const cleanup = async (): Promise<void> => {
    await pool.query("delete from media where id like $1 or sha256 = $2", [`${MEDIA_DEDUPE_TEST_PREFIX}%`, sha256]);
  };

  await cleanup();
  try {
    const base = {
      filename: "check-db-dedupe.bin",
      mime: "image/png" as const,
      sizeBytes: bytes.length,
      width: 1,
      height: 1,
      data: bytes,
      altTh: "ภาพทดสอบ dedupe",
      altEn: "",
      createdBy: actor,
      sha256,
    };

    const first = await insertMediaIfAbsent({ ...base, id: id1 });
    const second = await insertMediaIfAbsent({ ...base, id: id2 });
    assert.equal(first.created, true, "ครั้งแรกต้องสร้างแถวใหม่");
    assert.equal(second.created, false, "ไฟล์เดิมซ้ำต้องไม่สร้างแถวใหม่");
    assert.equal(second.media.id, id1, "ต้องคืน id ของภาพเดิม");
    assert.equal(await countWhere("media where sha256 = $1", [sha256]), 1, "ต้องมีแถวเดียวต่อหนึ่งลายนิ้วมือ");

    await pool.query("update media set deleted_at = now(), deleted_by = $2 where id = $1", [id1, actor]);
    assert.equal(await findMediaIdBySha256(sha256), null, "ภาพในถังต้องไม่ถูกค้นคืนมาใช้ต่อ");

    const third = await insertMediaIfAbsent({ ...base, id: id3 });
    assert.equal(third.created, true, "มีแต่ภาพในถัง ⇒ ต้องสร้างแถวใหม่ที่ใช้งานได้");
    assert.notEqual(third.media.id, id1, "ห้ามใช้ id ของภาพในถัง");

    const replacement = Buffer.from(`${MEDIA_DEDUPE_TEST_PREFIX}-replacement-${nonce}`);
    const replaced = await replaceMediaData(id3, {
      mime: "image/png",
      sizeBytes: replacement.length,
      width: null,
      height: null,
      data: replacement,
    });
    assert.equal(replaced, true, "แทนไฟล์ภาพที่ใช้งานอยู่ต้องสำเร็จ");
    const replacementSha = createHash("sha256").update(replacement).digest("hex");
    const row = await pool.query<{ sha256: string | null }>("select sha256 from media where id = $1", [id3]);
    assert.equal(row.rows[0]?.sha256, replacementSha, "แทนไฟล์แล้วต้องอัปเดต sha256 เป็นเนื้อหาใหม่");

    done("คลังภาพกันไฟล์ซ้ำด้วย sha256 + ภาพในถังไม่ถูกนำกลับ + แทนไฟล์อัปเดตลายนิ้วมือ", `id ${id1}`);
  } finally {
    await cleanup();
  }
}

const TRASH_TEST_PREFIX = "check-db-trash";

async function checkTrash(): Promise<void> {
  const pool = getPool();

  const mediaId = `${TRASH_TEST_PREFIX}-media`;
  const oldMediaId = `${TRASH_TEST_PREFIX}-media-old`;
  const presetName = `${TRASH_TEST_PREFIX}-preset`;
  const actor = "check-db@example.invalid";

  const leftovers = {
    media: await countWhere("media where id like $1", [`${TRASH_TEST_PREFIX}%`]),
    preset: await countWhere("block_preset where name like $1", [`${TRASH_TEST_PREFIX}%`]),
  };
  assert.deepEqual(leftovers, { media: 0, preset: 0 }, "ต้องไม่มีรอยทดสอบถังขยะค้างจากรอบก่อน");

  let presetId = "";

  try {
    /* ── เตรียมของทดสอบ: ภาพ 1 ใบ (ใช้อยู่) · ภาพเก่า 1 ใบ (อยู่ในถังมานาน) · พรีเซ็ต 1 ใบ ── */
    await insertMedia({
      id: mediaId,
      filename: "check-db-trash.png",
      mime: "image/png",
      sizeBytes: 11,
      width: 2,
      height: 2,
      data: Buffer.from("trash-bytes"),
      altTh: "ภาพทดสอบถังขยะ",
      altEn: "",
      createdBy: "check-db",
    });
    await insertMedia({
      id: oldMediaId,
      filename: "check-db-trash-old.png",
      mime: "image/png",
      sizeBytes: 11,
      width: 2,
      height: 2,
      data: Buffer.from("trash-old--"),
      altTh: "ภาพทดสอบที่พ้นกำหนด",
      altEn: "",
      createdBy: "check-db",
    });
    /* ของ "เก่า": เข้าถังมานานเกินระยะเก็บ (จำลองด้วย SQL ตรง ๆ เพราะของจริงต้องรอ 30 วัน) */
    await pool.query("update media set deleted_at = now() - interval '60 days', deleted_by = $2 where id = $1", [
      oldMediaId,
      actor,
    ]);

    const template = buildHomeTemplate();
    const block = template.blocks[0];
    assert.ok(block !== undefined, "ต้องมีบล็อกตั้งต้นของหน้าแรกให้บันทึกเป็นพรีเซ็ต");
    await saveBlockPreset(presetName, block, "check-db");
    const presetRow = await pool.query<{ id: string }>("select id from block_preset where lower(name) = lower($1)", [
      presetName,
    ]);
    presetId = presetRow.rows[0]?.id ?? "";
    assert.ok(presetId !== "", "ต้องสร้างพรีเซ็ตทดสอบได้");

    /* ── 1) ของที่ยังใช้งานปกติต้องมองเห็นครบทุกทาง ── */
    const before = {
      binary: await getMediaBinary(mediaId),
      inList: (await listMedia(200)).some((item) => item.id === mediaId),
      inSearch: (await searchMedia("check-db-trash")).some((item) => item.id === mediaId),
      stats: (await mediaStats()).count,
      presets: (await listBlockPresets()).some((preset) => preset.id === presetId),
    };
    assert.ok(before.binary !== null, "อ่านไบนารีของภาพที่ใช้งานได้");
    assert.equal(before.inList, true, "ภาพต้องอยู่ในรายการคลัง");
    assert.equal(before.inSearch, true, "ค้นหาชื่อไฟล์ต้องเจอ");
    assert.ok(before.stats >= 1, "สถิติคลังต้องนับภาพ");
    assert.equal(before.presets, true, "พรีเซ็ตต้องอยู่ในรายการ");
    done("ของที่ใช้งานปกติมองเห็นครบทุกทาง", `คลัง ${before.stats} ภาพ`);

    /* ── 2) ด่านกันพลาด: ลบถาวรของที่ยังใช้งานอยู่ = ต้องไม่เกิด (A ยังไม่ได้เข้าถัง) ── */
    assert.equal(await deleteTrashItemPermanently("media", mediaId, actor), false, "ลบถาวรของที่ยังใช้งานอยู่ต้องไม่สำเร็จ");
    assert.ok((await getMediaBinary(mediaId)) !== null, "ภาพที่ยังใช้งานต้องไม่หายไปจากการกดลบถาวร");
    assert.equal(await restoreTrashItem("media", mediaId, actor), false, "กู้คืนของที่ไม่ได้อยู่ในถังต้องไม่สำเร็จ");

    /* ── 3) ย้ายเข้าถัง: หายจากทางที่เว็บใช้ แต่ยังอยู่ในถัง ── */
    assert.equal(await trashMedia(mediaId, actor), true, "ย้ายภาพเข้าถังต้องสำเร็จ");
    const hidden = {
      binary: await getMediaBinary(mediaId),
      inList: (await listMedia(200)).some((item) => item.id === mediaId),
      inSearch: (await searchMedia("check-db-trash")).some((item) => item.id === mediaId),
      inTrash: (await listTrash()).some((entry) => entry.kind === "media" && entry.id === mediaId),
      trashStats: (await trashStats()).media,
    };
    assert.equal(hidden.binary, null, "ภาพในถังต้องไม่ถูกเสิร์ฟบนเว็บ");
    assert.equal(hidden.inList, false, "ภาพในถังต้องไม่โผล่ในคลัง");
    assert.equal(hidden.inSearch, false, "ภาพในถังต้องไม่โผล่ในผลค้นหา");
    assert.equal(hidden.inTrash, true, "ภาพต้องอยู่ในถังขยะ");
    assert.ok(hidden.trashStats >= 2, `ถังต้องมีอย่างน้อย 2 ภาพ (ของใหม่ + ของเก่า) — พบ ${hidden.trashStats}`);
    done("ย้ายเข้าถัง → หายจากหน้าเว็บ แต่ยังกู้คืนได้", `ในถัง ${hidden.trashStats} ภาพ`);

    /* ── 4) กู้คืน → กลับมาใช้ได้ที่พาธเดิม ── */
    assert.equal(await restoreTrashItem("media", mediaId, actor), true, "กู้คืนภาพต้องสำเร็จ");
    const restored = await getMediaBinary(mediaId);
    assert.ok(restored !== null, "หลังกู้คืนต้องอ่านไบนารีได้เหมือนเดิม");
    assert.equal((await listMedia(200)).some((item) => item.id === mediaId), true, "หลังกู้คืนต้องกลับเข้าคลัง");
    assert.equal(await restoreTrashItem("media", mediaId, actor), false, "กู้คืนซ้ำต้องบอกว่าไม่พบ ไม่ใช่พัง");
    done("กู้คืนแล้วกลับมาใช้งานได้ที่พาธเดิม", `/media/${mediaId}`);

    /* ── 5) พรีเซ็ตใช้กลไกเดียวกัน ── */
    assert.equal(await trashBlockPreset(presetId, actor), true, "ย้ายพรีเซ็ตเข้าถังต้องสำเร็จ");
    assert.equal(
      await countWhere("block_preset where id = $1 and deleted_at is not null", [presetId]),
      1,
      "พรีเซ็ตต้องถูกทำเครื่องหมายว่าอยู่ในถัง",
    );
    assert.equal(
      (await listBlockPresets()).some((preset) => preset.id === presetId),
      false,
      "พรีเซ็ตในถังต้องไม่โผล่ในคลังพรีเซ็ต",
    );
    assert.equal(await restoreTrashItem("preset", presetId, actor), true, "กู้คืนพรีเซ็ตต้องสำเร็จ");
    assert.equal(
      (await listBlockPresets()).some((preset) => preset.id === presetId),
      true,
      "หลังกู้คืนพรีเซ็ตต้องกลับเข้าคลัง",
    );
    done("พรีเซ็ตบล็อกใช้กลไกถังขยะเดียวกัน", "ย้ายเข้า → กู้คืน ครบวงจร");

    /* ── 6) ตัวลบตามกำหนด: ของเก่า (B) หาย · ของใหม่ (A) ยังอยู่ในถัง ── */
    assert.equal(await trashMedia(mediaId, actor), true, "ย้ายภาพ A เข้าถังอีกครั้งเพื่อทดสอบตัวลบตามกำหนด");
    const dryTrash = await purgeExpiredTrash({ dryRun: true });
    assert.ok(dryTrash !== null, "dry run ต้องได้ผลลัพธ์เมื่อมี DATABASE_URL");
    assert.ok(dryTrash.counts.media >= 1, `ต้องนับภาพที่พ้นกำหนด (พบ ${dryTrash.counts.media})`);

    const purgedTrash = await purgeExpiredTrash();
    assert.ok(purgedTrash !== null, "ลบจริงต้องได้รายงาน");
    assert.ok(purgedTrash.counts.media >= 1, "ต้องลบภาพที่พ้นกำหนดจริง");
    assert.equal(await countWhere("media where id = $1", [oldMediaId]), 0, "ภาพที่พ้นกำหนดต้องถูกลบถาวร");
    assert.equal(
      await countWhere("media where id = $1 and deleted_at is not null", [mediaId]),
      1,
      "ภาพที่เพิ่งลบต้องยังอยู่ในถัง (ไม่ถูกลบก่อนกำหนด)",
    );
    done("ตัวลบตามกำหนดลบเฉพาะของที่พ้นระยะเก็บ", `ลบ ${purgedTrash.counts.media} แถว`);

    /* ── 7) ลบถาวรแล้วแถวหายจริง ── */
    assert.equal(await deleteTrashItemPermanently("media", mediaId, actor), true, "ลบถาวรของในถังต้องสำเร็จ");
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "แถวต้องหายจากฐานข้อมูล");
    assert.equal(await getMediaBinary(mediaId), null, "ลบถาวรแล้วต้องอ่านไม่ได้");
    done("ลบถาวรจากถังแล้วแถวหายจริง", "ภาพทดสอบ");

    /* ── 8) ปิดหนี้ รอบที่ 81: ตัวอย่างภาพของในถัง (หลังบ้านเท่านั้น) ── */
    {
      const thumbId = `${TRASH_TEST_PREFIX}thumb`;
      await pool.query(
        `insert into media (id, filename, mime, size_bytes, width, height, alt_th, alt_en, data, deleted_at, deleted_by)
           values ($1, 'check-db-thumb.png', 'image/png', 4, 1, 1, 'ทดสอบ', 'test', $2::bytea, now(), $3)
         on conflict (id) do update set deleted_at = now(), deleted_by = $3, data = excluded.data`,
        [thumbId, Buffer.from([0x89, 0x50, 0x4e, 0x47]), actor],
      );

      /* ฝั่งสาธารณะ: ของในถังต้องไม่ถูกเสิร์ฟ */
      assert.equal(await getMediaBinary(thumbId), null, "ของในถังต้องไม่ถูกเสิร์ฟผ่านเส้นทางสาธารณะ");

      /* ฝั่งหลังบ้าน: ตัวอ่านเฉพาะของในถังได้ไฟล์จริง (เส้นทาง /admin/trash/thumbnail ตรวจสิทธิ์ก่อนใช้) */
      const trashed = await getTrashedMediaBinary(thumbId);
      assert.ok(trashed !== null, "ตัวอ่านของในถังต้องได้ไฟล์สำหรับตัวอย่างในหลังบ้าน");
      assert.equal(trashed.mime, "image/png", "ต้องคืนชนิดไฟล์ให้ตั้ง content-type ได้");
      done("ตัวอย่างภาพของในถัง (หลังบ้านเท่านั้น)", "สาธารณะยัง 404 · ของในถังอ่านได้เฉพาะเส้นทางที่ล็อกอิน");
    }
  } finally {
    /* คืนสภาพ: ลบรอยทดสอบทั้งหมด (ทั้งที่ยังอยู่ในถังและที่กู้คืนแล้ว) */
    await pool.query("delete from media where id like $1", [`${TRASH_TEST_PREFIX}%`]);
    await pool.query("delete from block_preset where lower(name) like $1", [`${TRASH_TEST_PREFIX}%`]);
    await pool.query("delete from audit_log where target like $1 or actor_email = $2", [
      `${TRASH_TEST_PREFIX}%`,
      actor,
    ]);

    const after = {
      media: await countWhere("media where id like $1", [`${TRASH_TEST_PREFIX}%`]),
      preset: await countWhere("block_preset where name like $1", [`${TRASH_TEST_PREFIX}%`]),
    };
    assert.deepEqual(after, { media: 0, preset: 0 }, "ลบรอยทดสอบถังขยะต้องไม่เหลืออะไรค้าง");
    done("คืนสภาพตารางถังขยะแล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 13) ลิงก์พรีวิวชั่วคราว (X2.6 · รอบที่ 79) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ 5 อย่างที่สำคัญที่สุดของ "ลิงก์ที่ไม่ต้องล็อกอิน"
 * 1. สร้างแล้ว **โทเคนมีรูปแบบถูกต้อง** และเปิดได้จริง (คืนหน้าเป้าหมาย + นับการใช้งาน)
 * 2. **โทเคนที่ถูกแก้/รูปแบบผิด = ใช้ไม่ได้** (ไม่ใช่แค่ซ่อนปุ่ม)
 * 3. **หมดอายุแล้วใช้ไม่ได้**
 * 4. **ยกเลิกแล้วใช้ไม่ได้ทันที** และยกเลิกซ้ำปลอดภัย
 * 5. **รายการที่ส่งให้หน้าจอไม่มีโทเคน/hash** + **ตัวลบกลางเก็บกวาดเฉพาะลิงก์ที่พ้นอายุเก็บ**
 *
 * ⚠️ ล้างรอยทดสอบด้วย `created_by` ของด่านนี้เท่านั้น — **ไม่แตะลิงก์จริงของผู้ใช้**
 */
const PREVIEW_LINK_TEST_ACTOR = "check-db-preview@example.invalid";

async function checkPreviewLinks(): Promise<void> {
  const pool = getPool();

  const before = await countWhere("preview_link where created_by = $1", [PREVIEW_LINK_TEST_ACTOR]);
  assert.equal(before, 0, "ต้องไม่มีรอยทดสอบลิงก์พรีวิวค้างจากรอบก่อน");

  try {
    /* ── 1) สร้าง + เปิดได้ ── */
    const created = await createPreviewLink({ page: "home", actorEmail: PREVIEW_LINK_TEST_ACTOR });
    assert.equal(created.ok, true, "สร้างลิงก์ต้องสำเร็จ");
    if (!created.ok) return;

    assert.match(created.token, /^[A-Za-z0-9_-]{43}$/, "โทเคนต้องเป็น base64url 43 ตัวอักษร");
    assert.ok(new Date(created.expiresAt).getTime() > Date.now(), "ลิงก์ใหม่ต้องยังไม่หมดอายุ");

    const opened = await resolvePreviewLink(created.token);
    assert.deepEqual(opened, { ok: true, page: "home" }, "เปิดลิงก์ที่ยังใช้ได้ต้องได้หน้าเป้าหมาย");

    const listed = await listPreviewLinks();
    const mine = listed.filter((link) => link.createdBy === PREVIEW_LINK_TEST_ACTOR);
    assert.equal(mine.length, 1, "ลิงก์ที่สร้างต้องอยู่ในรายการ");
    assert.ok(!Object.hasOwn(mine[0] ?? {}, "token"), "รายการต้องไม่มีฟิลด์โทเคน");
    assert.ok(!Object.hasOwn(mine[0] ?? {}, "tokenHash"), "รายการต้องไม่มี hash ของโทเคน");
    assert.ok((mine[0]?.useCount ?? 0) >= 1, "การเปิดลิงก์ต้องถูกนับ");

    const active = await countActivePreviewLinks("home");
    assert.ok(active >= 1, "ต้องนับลิงก์ที่ยังใช้ได้");
    done("สร้างลิงก์พรีวิวแล้วเปิดได้ + นับการใช้งาน", `เปิด ${mine[0]?.useCount ?? 0} ครั้ง`);

    /* ── 2) โทเคนปลอม/รูปแบบผิด = ใช้ไม่ได้ ── */
    const tampered = `${created.token.slice(0, -1)}${created.token.endsWith("A") ? "B" : "A"}`;
    assert.deepEqual(await resolvePreviewLink(tampered), { ok: false, page: null }, "โทเคนที่ถูกแก้ต้องใช้ไม่ได้");
    assert.deepEqual(await resolvePreviewLink("too-short"), { ok: false, page: null }, "รูปแบบผิดต้องใช้ไม่ได้");
    done("โทเคนปลอม/รูปแบบผิดใช้ไม่ได้", "ทั้งที่ถูกแก้และที่สั้นเกิน");

    /* ── 3) หมดอายุ = ใช้ไม่ได้ (แถวหมดอายุ + แถวเก่าที่ควรถูกเก็บกวาด) ── */
    const expiredToken = "e".repeat(43);
    await pool.query(
      `insert into preview_link (id, token_hash, page, expires_at, created_by) values
        ($1, $2, 'home', now() - interval '1 hour', $3),
        ($4, $5, 'home', now() - interval '60 days', $3)`,
      [
        "check-db-preview-expired",
        hashPreviewToken(expiredToken),
        PREVIEW_LINK_TEST_ACTOR,
        "check-db-preview-old",
        hashPreviewToken("o".repeat(43)),
      ],
    );
    assert.deepEqual(await resolvePreviewLink(expiredToken), { ok: false, page: null }, "ลิงก์หมดอายุต้องใช้ไม่ได้");
    done("ลิงก์ที่หมดอายุใช้ไม่ได้", "หมดอายุ 1 ชม. ที่แล้ว");

    /* ── 4) ยกเลิกแล้วใช้ไม่ได้ทันที + ยกเลิกซ้ำปลอดภัย ── */
    const id = mine[0]?.id ?? "";
    assert.ok(id !== "", "ต้องได้ id ของลิงก์ที่สร้าง");
    assert.equal(await revokePreviewLink(id, PREVIEW_LINK_TEST_ACTOR), true, "ยกเลิกต้องสำเร็จ");
    assert.deepEqual(await resolvePreviewLink(created.token), { ok: false, page: null }, "ลิงก์ที่ยกเลิกแล้วต้องใช้ไม่ได้");
    assert.equal(await revokePreviewLink(id, PREVIEW_LINK_TEST_ACTOR), false, "ยกเลิกซ้ำต้องบอกว่าไม่พบ ไม่ใช่พัง");
    done("ยกเลิกลิงก์แล้วใช้ไม่ได้ทันที", `ลิงก์ ${id}`);

    /* ── 5) ตัวลบกลางเก็บกวาด: ลิงก์เก่าหาย · ลิงก์ที่เพิ่งปิดยังอยู่ ── */
    const dryLinks = await purgeExpiredPreviewLinks({ dryRun: true });
    assert.ok(dryLinks !== null, "dry run ต้องได้ผลลัพธ์เมื่อมี DATABASE_URL");
    assert.ok(dryLinks.deleted >= 1, `ต้องนับลิงก์ที่พ้นอายุเก็บ (พบ ${dryLinks.deleted})`);

    const purgedLinks = await purgeExpiredPreviewLinks();
    assert.ok(purgedLinks !== null && purgedLinks.deleted >= 1, "ต้องลบลิงก์ที่พ้นอายุเก็บจริง");
    assert.equal(await countWhere("preview_link where id = $1", ["check-db-preview-old"]), 0, "ลิงก์เก่าต้องถูกลบ");
    assert.equal(
      await countWhere("preview_link where id = $1", ["check-db-preview-expired"]),
      1,
      "ลิงก์ที่เพิ่งหมดอายุต้องยังอยู่ (ยังไม่พ้นอายุเก็บ)",
    );
    assert.equal(await countWhere("preview_link where id = $1", [id]), 1, "ลิงก์ที่เพิ่งยกเลิกต้องยังอยู่");
    done("เก็บกวาดเฉพาะลิงก์ที่พ้นอายุเก็บ", `ลบ ${purgedLinks.deleted} แถว`);

    /* ── 6) ลบด้วยมือ: ลบได้เฉพาะลิงก์ที่ปิดแล้ว (ลิงก์ที่ยังใช้ได้ต้องไม่ถูกแตะ) ── */
    assert.equal(
      await deleteClosedPreviewLink(id, PREVIEW_LINK_TEST_ACTOR),
      true,
      "ลบลิงก์ที่ยกเลิกแล้วต้องสำเร็จ",
    );
    assert.equal(await countWhere("preview_link where id = $1", [id]), 0, "ลิงก์ที่ลบแล้วต้องหายไป");
    assert.equal(
      await deleteClosedPreviewLink(id, PREVIEW_LINK_TEST_ACTOR),
      false,
      "ลบซ้ำต้องบอกว่าไม่พบ ไม่ใช่พัง",
    );

    await pool.query(
      `insert into preview_link (id, token_hash, page, expires_at, created_by)
        values ($1, $2, 'home', now() + interval '1 hour', $3)`,
      ["check-db-preview-active", hashPreviewToken("a".repeat(43)), PREVIEW_LINK_TEST_ACTOR],
    );
    assert.equal(
      await deleteClosedPreviewLink("check-db-preview-active", PREVIEW_LINK_TEST_ACTOR),
      false,
      "ลิงก์ที่ยังใช้ได้ต้องลบด้วยมือไม่ได้",
    );
    assert.equal(
      await countWhere("preview_link where id = $1", ["check-db-preview-active"]),
      1,
      "ลิงก์ที่ยังใช้ได้ต้องยังอยู่",
    );
    done("ลบด้วยมือเฉพาะลิงก์ที่ปิดแล้ว", "ลบได้ · ลิงก์ที่ยังใช้ได้ไม่ถูกแตะ");
  } finally {
    /* คืนสภาพ: ลบเฉพาะลิงก์/ร่องรอยของด่านนี้ (ไม่แตะลิงก์จริงของผู้ใช้) */
    await pool.query("delete from preview_link where created_by = $1", [PREVIEW_LINK_TEST_ACTOR]);
    await pool.query("delete from audit_log where actor_email = $1", [PREVIEW_LINK_TEST_ACTOR]);

    const after = await countWhere("preview_link where created_by = $1", [PREVIEW_LINK_TEST_ACTOR]);
    assert.equal(after, 0, "ลบรอยทดสอบลิงก์พรีวิวต้องไม่เหลืออะไรค้าง");
    done("คืนสภาพตารางลิงก์พรีวิวแล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 14) พรีเซ็ตของส่วนกลาง (W3b · รอบที่ 80) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ "สามฉาก" ที่ผู้ใช้ขอไว้ (รอบที่ 58)
 * 1. **เก็บชุด** จากของใหม่ (ฉบับร่าง) และจากของเก่า (ฉบับเผยแพร่) ได้ · ชื่อซ้ำ = เขียนทับ (ไม่เกิดชุดซ้ำ)
 * 2. **ใช้ชุดนี้** เขียนทับ **เฉพาะฉบับร่าง** — ยืนยันด้วยการเทียบ JSON ของแถว draft
 * 3. **ของเก่าไม่ถูกแตะ** — แถว published ต้องเหมือนเดิมเป๊ะหลังใช้ชุด
 * 4. **ลบ = เข้าถังขยะกลาง** และ **กู้คืนได้** · บันทึกชื่อเดิมทับ = กู้คืนอัตโนมัติ
 * 5. **ชนิดต้องตรงกัน** — ใช้ชุดของส่วนหนึ่งกับอีกส่วนไม่ได้
 *
 * ⚠️ ล้างรอยทดสอบด้วยชื่อ/ผู้บันทึกของด่านนี้เท่านั้น — ไม่แตะพรีเซ็ตจริงของผู้ใช้
 * ⚠️ ถ้าส่วนนั้นยังไม่มีแถวใน `page_document` เลย ด่านนี้จะ **สร้างฉบับร่างชั่วคราว** แล้วลบทิ้งในตอนจบ
 */
const CHROME_PRESET_TEST_ACTOR = "check-db-chrome-preset@example.invalid";
const CHROME_PRESET_TEST_NAME = "check-db-navbar-set";

async function checkChromePresets(): Promise<void> {
  const pool = getPool();
  const navbarKey = chromePresetPageKey("navbar");
  const footerKey = chromePresetPageKey("footer");

  const before = await countWhere("chrome_preset where name like $1", [`${CHROME_PRESET_TEST_NAME}%`]);
  assert.equal(before, 0, "ต้องไม่มีรอยทดสอบพรีเซ็ตส่วนกลางค้างจากรอบก่อน");

  /* จำสภาพเดิมของแถว draft/published ของ navbar ไว้คืนตอนจบ */
  const navbarDraftBefore = await loadDocumentRow(navbarKey, "draft");
  const navbarPublishedBefore = await loadDocumentRow(navbarKey, "published");

  /*
    ⚠️ ส่วนอื่น (footer) **อาจมีของจริงของผู้ใช้อยู่แล้ว** — ห้ามสมมติว่าตารางว่าง
    (บทเรียนเดียวกับ cycle 16 รอบ 127) ⇒ จำสภาพไว้แล้วเทียบว่า "ไม่ถูกแตะ" แทนการเทียบกับ null
  */
  const footerDraftBefore = await loadDocumentRow(footerKey, "draft");
  const footerPublishedBefore = await loadDocumentRow(footerKey, "published");

  try {
    /* เตรียม "ของใหม่" ให้มีจริง: ถ้ายังไม่มีฉบับร่าง ใช้ค่าเริ่มต้นของส่วนนั้น (แล้วลบทิ้งตอนจบ) */
    if (navbarDraftBefore === null) {
      await saveJsonDraft(navbarKey, defaultChromePresetPayload("navbar", th).config, CHROME_PRESET_TEST_ACTOR);
      done("เตรียมฉบับร่างของแถบเมนูสำหรับทดสอบ", "จากค่าเริ่มต้น (จะลบทิ้งตอนจบ)");
    }

    /* ── 1) เก็บชุดจาก "ของใหม่" ── */
    const saved = await saveChromePresetFromRow({
      kind: "navbar",
      name: CHROME_PRESET_TEST_NAME,
      source: "draft",
      actor: CHROME_PRESET_TEST_ACTOR,
      messages: th,
    });
    assert.equal(saved.ok, true, "บันทึกชุดจากฉบับร่างต้องสำเร็จ");
    if (!saved.ok) return;

    /* จำฉบับร่าง ณ ตอนนี้ไว้เทียบตอนย้อนกลับ (คือ "ของใหม่" ที่จะถูกทับเมื่อใช้ชุด) */
    const draftRowBeforeApply = await loadDocumentRow(navbarKey, "draft");
    const draftBeforeApply = draftRowBeforeApply?.raw ?? null;
    const navbarVersionBeforeApply = draftRowBeforeApply?.version ?? null;

    const listed = await listChromePresets(th);
    const mine = listed.filter((preset) => preset.name === CHROME_PRESET_TEST_NAME);
    assert.equal(mine.length, 1, "ชุดที่บันทึกต้องอยู่ในคลัง");
    assert.equal(mine[0]?.kind, "navbar", "ชนิดต้องตรงกับที่บันทึก");
    assert.equal(await countChromePresets("navbar"), mine.length);
    done("เก็บชุดจากฉบับร่าง (ของใหม่)", `ชุด ${CHROME_PRESET_TEST_NAME}`);

    /* ── 2) ชื่อซ้ำ = เขียนทับ ไม่เกิดชุดซ้ำ ── */
    const again = await saveChromePresetFromRow({
      kind: "navbar",
      name: CHROME_PRESET_TEST_NAME.toUpperCase(),
      source: "draft",
      actor: CHROME_PRESET_TEST_ACTOR,
      messages: th,
    });
    assert.equal(again.ok, true, "บันทึกชื่อเดิม (ต่างตัวพิมพ์) ต้องสำเร็จ");
    assert.equal(again.ok && again.replaced, true, "ต้องบอกว่าเป็นการเขียนทับ");
    assert.equal(await countWhere("chrome_preset where lower(name) = lower($1)", [CHROME_PRESET_TEST_NAME]), 1, "ต้องมีชุดเดียว");
    done("ชื่อซ้ำ (ไม่สนตัวพิมพ์) = เขียนทับ", "ไม่เกิดชุดซ้ำในคลัง");

    /* ── 3) ใช้ชุดนี้ → เขียนเฉพาะฉบับร่าง · ของเก่าไม่ถูกแตะ ── */
    const applied = await applyChromePreset({
      kind: "navbar",
      id: saved.id,
      actor: CHROME_PRESET_TEST_ACTOR,
      messages: th,
      expectedVersion: navbarVersionBeforeApply,
    });
    assert.equal(applied.ok, true, "ใช้ชุดต้องสำเร็จ");

    const draftAfter = await loadDocumentRow(navbarKey, "draft");
    assert.ok(draftAfter !== null, "หลังใช้ชุด ฉบับร่างต้องมีอยู่");
    assert.deepEqual(
      draftAfter.raw,
      mine[0]?.payload.config,
      "ฉบับร่างต้องเท่ากับชุดที่บันทึกไว้เป๊ะ",
    );

    const publishedAfter = await loadDocumentRow(navbarKey, "published");
    assert.deepEqual(
      publishedAfter?.raw ?? null,
      navbarPublishedBefore?.raw ?? null,
      "ของเก่า (ฉบับเผยแพร่) ต้องไม่ถูกแตะ",
    );
    done("ใช้ชุดนี้เขียนทับเฉพาะฉบับร่าง", "ของเก่าไม่ถูกแตะ");

    /* ── 3.5) ปิดหนี้ รอบที่ 81: ภาพที่พรีเซ็ตอ้างถึงต้องถูกนับเป็น "ใช้งานอยู่" ── */
    {
      const mediaId = "check-db-preset-media";
      await pool.query(
        `insert into media (id, filename, mime, size_bytes, width, height, alt_th, alt_en, data)
           values ($1, 'check-db-preset.png', 'image/png', 4, 1, 1, 'ทดสอบ', 'test', $2::bytea)
         on conflict (id) do update set deleted_at = null, deleted_by = null`,
        [mediaId, Buffer.from([0x89, 0x50, 0x4e, 0x47])],
      );

      /* พรีเซ็ตของส่วนกลางที่อ้างภาพนี้ (โลโก้ในแถบเมนู) */
      const withLogo = {
        ...defaultChromePresetPayload("navbar", th).config,
        logo: { path: `/media/${mediaId}`, altTh: "ทดสอบ", altEn: "test" },
      };
      await saveJsonDraft(navbarKey, withLogo, CHROME_PRESET_TEST_ACTOR);
      const linked = await saveChromePresetFromRow({
        kind: "navbar",
        name: `${CHROME_PRESET_TEST_NAME}-logo`,
        source: "draft",
        actor: CHROME_PRESET_TEST_ACTOR,
        messages: th,
      });
      assert.equal(linked.ok, true, "บันทึกชุดที่มีภาพต้องสำเร็จ");

      const usage = await findMediaUsage(mediaId);
      const fromChrome = usage.filter((entry) => entry.kind === "chrome-preset");
      assert.ok(fromChrome.length >= 1, "findMediaUsage ต้องเห็นภาพที่พรีเซ็ตของส่วนกลางอ้างถึง");

      /* ภาพที่ถูกพรีเซ็ตอ้าง = ย้ายเข้าถังไม่ได้ (ด่านเดียวกับที่ library-actions ใช้) */
      const blocked = usage.length > 0;
      assert.equal(blocked, true, "ภาพที่พรีเซ็ตใช้อยู่ต้องถูกล็อกไม่ให้ลบ");
      done("ภาพที่พรีเซ็ตของส่วนกลางอ้าง ถูกนับว่าใช้งานอยู่", `${usage.length} ที่อ้างอิง`);
    }

    /* ── 4) ชนิดต้องตรง: ใช้ชุด navbar กับ footer ไม่ได้ ── */
    const footerVersionCurrent = (await loadDocumentRow(footerKey, "draft"))?.version ?? null;
    const wrongKind = await applyChromePreset({
      kind: "footer",
      id: saved.id,
      actor: CHROME_PRESET_TEST_ACTOR,
      messages: th,
      expectedVersion: footerVersionCurrent,
    });
    assert.equal(wrongKind.ok, false, "ชุดของส่วนอื่นต้องใช้ไม่ได้");
    assert.deepEqual(
      await loadDocumentRow(footerKey, "published"),
      footerPublishedBefore,
      "ห้ามสร้าง/ทับฉบับเผยแพร่ของส่วนอื่น",
    );
    assert.deepEqual(
      await loadDocumentRow(footerKey, "draft"),
      footerDraftBefore,
      "ห้ามสร้าง/ทับฉบับร่างของส่วนอื่น",
    );
    done("ใช้ชุดข้ามส่วนไม่ได้", "กันความผิดพลาดจากค่าที่ส่งมา");

    /* ── 5) ลบ = เข้าถังขยะกลาง แล้วกู้คืนได้ ── */
    assert.equal(await trashChromePreset(saved.id, CHROME_PRESET_TEST_ACTOR), true, "ลบต้องสำเร็จ");
    assert.equal(await countWhere("chrome_preset where id = $1 and deleted_at is not null", [saved.id]), 1, "ต้องอยู่ในถัง");
    assert.equal((await listChromePresets(th)).some((preset) => preset.id === saved.id), false, "ของในถังต้องไม่อยู่ในคลัง");

    const stats = await trashStats();
    assert.ok(stats.chromePreset >= 1, "ยอดในถังต้องนับพรีเซ็ตส่วนกลาง");
    const trashEntry = (await listTrash()).find((entry) => entry.id === saved.id);
    assert.equal(trashEntry?.kind, "chromePreset", "รายการในถังต้องบอกชนิดถูกต้อง");

    assert.equal(await restoreTrashItem("chromePreset", saved.id, CHROME_PRESET_TEST_ACTOR), true, "กู้คืนต้องสำเร็จ");
    assert.equal((await listChromePresets(th)).some((preset) => preset.id === saved.id), true, "กู้คืนแล้วต้องกลับมาอยู่ในคลัง");
    done("ลบเข้าถังขยะกลาง → กู้คืนได้", "ชนิด chromePreset ทำงานครบวงจร");

    /* ── 6) บันทึกชื่อเดิมทับขณะอยู่ในถัง = กู้คืนอัตโนมัติ ── */
    assert.equal(await trashChromePreset(saved.id, CHROME_PRESET_TEST_ACTOR), true, "ย้ายเข้าถังอีกครั้ง");
    const resaved = await saveChromePresetFromRow({
      kind: "navbar",
      name: CHROME_PRESET_TEST_NAME,
      source: "draft",
      actor: CHROME_PRESET_TEST_ACTOR,
      messages: th,
    });
    assert.equal(resaved.ok, true, "บันทึกชื่อเดิมทับต้องสำเร็จ");
    assert.equal(
      await countWhere("chrome_preset where id = $1 and deleted_at is null", [saved.id]),
      1,
      "บันทึกชื่อเดิมต้องกู้คืนกลับมาใช้อัตโนมัติ",
    );
    done("บันทึกชื่อเดิมทับ = กู้คืนจากถังอัตโนมัติ", "ไม่มีชุดค้างในถังแบบงง ๆ");
    /* ── 4.5) ปิดหนี้ รอบที่ 81: ย้อนกลับฉบับร่างก่อนใช้ชุดได้จริง ── */
    {
      const beforeUndo = await readChromeDraftUndo("navbar");
      assert.ok(beforeUndo !== null, "หลังใช้ชุดต้องมีข้อมูลให้ย้อนกลับ");

      const navbarVersionBeforeUndo = (await loadDocumentRow(navbarKey, "draft"))?.version ?? null;
      const undone = await undoChromePreset({
        kind: "navbar",
        actor: CHROME_PRESET_TEST_ACTOR,
        messages: th,
        expectedVersion: navbarVersionBeforeUndo,
      });
      assert.equal(undone.ok, true, "ย้อนกลับต้องสำเร็จ");

      const draftAfterUndo = await loadDocumentRow(navbarKey, "draft");
      /*
        "ก่อนใช้ชุด" ในที่นี้ = ฉบับร่างที่มีตอนก่อนกดใช้ชุด (ด่านนี้สร้างเองถ้ายังไม่มี)
        ⚠️ ฉบับร่างเก่าอาจถูกบันทึกไว้ก่อนมีคีย์ `topbar` (รอบที่ 375) — ตัวอ่าน/บันทึกปัจจุบันเติม topbar ให้
        ⇒ เทียบกับของเดิม + topbar ค่าเริ่มต้น (ไม่ใช่เพิ่ม/ลดฟิลด์อื่น)
      */
      const navbarDefaults = defaultChromePresetPayload("navbar", th);
      if (navbarDefaults.kind !== "navbar") throw new Error("ค่าเริ่มต้นของ navbar ต้องเป็น navbar");
      const expectedDraft =
        draftBeforeApply === null
          ? null
          : {
              ...(draftBeforeApply as Record<string, unknown>),
              topbar: navbarDefaults.config.topbar,
              textColor: navbarDefaults.config.textColor,
              textSize: navbarDefaults.config.textSize,
            };
      assert.deepEqual(draftAfterUndo?.raw ?? null, expectedDraft, "ฉบับร่างหลังย้อนกลับต้องเป็นชุดก่อนใช้ชุด");
      assert.equal(await readChromeDraftUndo("navbar"), null, "ย้อนกลับสำเร็จแล้วต้องลบข้อมูลย้อนกลับ (ใช้ได้ครั้งเดียว)");

      const again = await undoChromePreset({
        kind: "navbar",
        actor: CHROME_PRESET_TEST_ACTOR,
        messages: th,
        expectedVersion: draftAfterUndo?.version ?? null,
      });
      assert.equal(again.ok, false, "ย้อนกลับซ้ำต้องบอกว่าไม่มีให้ย้อน ไม่ใช่พัง");
      done("ย้อนกลับฉบับร่างก่อนใช้ชุดได้", "และย้อนซ้ำอย่างปลอดภัย");
    }
  } finally {
    /* คืนสภาพ: ลบเฉพาะของด่านนี้ + คืนแถว navbar ให้เหมือนก่อนทดสอบ */
    await pool.query("delete from chrome_preset where name like $1 or created_by = $2", [
      `${CHROME_PRESET_TEST_NAME}%`,
      CHROME_PRESET_TEST_ACTOR,
    ]);
    await pool.query("delete from chrome_draft_undo where page = $1", [navbarKey]);
    await pool.query("delete from media where id = $1", ["check-db-preset-media"]);
    await pool.query("delete from audit_log where actor_email = $1", [CHROME_PRESET_TEST_ACTOR]);

    /*
      ⚠️ บทเรียน 2026-10-26 (เคสจริง): ระหว่างวงจรนี้มีการ **เขียนทับฉบับร่าง** (ใช้ชุด / ใส่โลโก้ทดสอบ)
      ถ้าด่านล้มกลางทางแล้ว finally ไม่คืนเอกสาร ⇒ ฉบับร่างของผู้ใช้ถูกทิ้งเป็นค่าเริ่มต้นของด่าน
      (เจอจริง: en ของเมนูกลายเป็นไทย + โลโก้ชี้ /media ของทดสอบที่ถูกลบไปแล้ว)
      ⇒ **ต้องคืนทั้ง `document` + `updated_at` + `updated_by`** จากภาพที่จำไว้ตอนเริ่ม แล้วค่อยตรวจ
    */
    if (navbarDraftBefore === null) {
      await pool.query("delete from page_document where page = $1 and status = 'draft'", [navbarKey]);
    } else {
      await pool.query(
        `update page_document
            set document = $2::jsonb, updated_at = $3::timestamptz, updated_by = $4
          where page = $1 and status = 'draft'`,
        [navbarKey, JSON.stringify(navbarDraftBefore.raw), navbarDraftBefore.updatedAt, navbarDraftBefore.updatedBy],
      );
    }

    if (navbarPublishedBefore === null) {
      await pool.query("delete from page_document where page = $1 and status = 'published'", [navbarKey]);
    } else {
      await pool.query(
        `update page_document
            set document = $2::jsonb, updated_at = $3::timestamptz, updated_by = $4
          where page = $1 and status = 'published'`,
        [navbarKey, JSON.stringify(navbarPublishedBefore.raw), navbarPublishedBefore.updatedAt, navbarPublishedBefore.updatedBy],
      );
    }

    assert.equal(
      await countWhere("chrome_preset where name like $1", [`${CHROME_PRESET_TEST_NAME}%`]),
      0,
      "ต้องไม่เหลือรอยทดสอบ",
    );
    assert.deepEqual(
      (await loadDocumentRow(navbarKey, "draft"))?.raw ?? null,
      navbarDraftBefore?.raw ?? null,
      "ฉบับร่างของแถบเมนูต้องกลับมาเหมือนก่อนทดสอบ",
    );
    assert.deepEqual(
      (await loadDocumentRow(navbarKey, "published"))?.raw ?? null,
      navbarPublishedBefore?.raw ?? null,
      "ฉบับเผยแพร่ของแถบเมนูต้องไม่ถูกทดสอบแตะ",
    );
    done("คืนสภาพตารางพรีเซ็ตส่วนกลางแล้ว", "ไม่เหลือรอยทดสอบ");
  }
}

/**
 * 15) ตัวสร้างหลายหน้า (S2 · รอบที่ 82) — **วงจรจริงของหน้าที่เพิ่งแปลง**
 *
 * พิสูจน์ว่า "หน้าที่แปลงแล้วขึ้นจากฉบับเผยแพร่จริง" ไม่ใช่แค่มีเทมเพลตในโค้ด
 * 1. เทมเพลตของหน้านั้นผ่าน parser + validator (ก่อนเขียนลงฐานข้อมูล)
 * 2. บันทึกฉบับร่าง → เผยแพร่ → **สวิตช์ยังปิด = หน้าเว็บยังใช้ของเดิม** (`loadLiveBlockDocument` คืน null)
 * 3. เปิดสวิตช์ → อ่านได้เอกสารที่เผยแพร่ (จำนวนบล็อกตรงกับเทมเพลต)
 * 4. ปิดสวิตช์ → กลับเป็น null (ปิดแล้วกลับไปใช้เลย์เอาต์เดิมได้ทันที)
 *
 * ⚠️ ล้างทุกอย่างที่สร้างในตอนจบ (แถว draft/published + ประวัติ + audit ของหน้านี้)
 *    และ **ไม่แตะหน้าแรก** (มีข้อมูลจริงของผู้ใช้อยู่)
 *
 * ⚠️ รอบที่ 260: ใช้ `TEMPLATED_PAGE_IDS` (เฉพาะหน้าที่มีเทมเพลตตั้งต้นจริง) แล้ว **ตัด `about` ออก**
 *    เพราะหน้า about เนื้อหามาจาก **ตัวนำเข้า** (`npm run about:import`) ไม่ใช่เทมเพลตพจนานุกรม
 *    ⇒ ด่านนี้จะ "เขียนทับด้วยเทมเพลต" ซึ่งเป็นสิ่งที่เราถอดกับดักออกไปแล้ว (หนี้ D-255-1)
 */
const TEMPLATE_TEST_PAGES = TEMPLATED_PAGE_IDS.filter((page) => page !== "home" && page !== "about");
const TEMPLATE_TEST_ACTOR = "check-db-template@example.invalid";

/** แถวของเอกสารหน้าที่จะคืนกลับหลังทดสอบ (จำของเดิมไว้แบบครบทุกคอลัมน์) */
type DocumentSnapshot = {
  readonly page: string;
  readonly status: string;
  readonly document: unknown;
  readonly updated_by: string | null;
  readonly updated_at: string | null;
  readonly published_at: string | null;
  readonly is_live: boolean | null;
};

/**
 * 15) ตัวสร้างหลายหน้า (S2 · รอบที่ 82–83) — **วงจรจริงของทุกหน้าที่มีเทมเพลต**
 *
 * พิสูจน์ว่า "หน้าที่แปลงแล้วขึ้นจากฉบับเผยแพร่จริง" ไม่ใช่แค่มีเทมเพลตในโค้ด
 * 1. เทมเพลตของหน้านั้นผ่าน parser + validator (ก่อนเขียนลงฐานข้อมูล)
 * 2. บันทึกฉบับร่าง → เผยแพร่ → **สวิตช์ปิด = หน้าเว็บยังใช้ของเดิม** (`loadLiveBlockDocument` คืน null)
 * 3. เปิดสวิตช์ → อ่านได้เอกสารที่เผยแพร่ (จำนวนบล็อกตรงกับเทมเพลต)
 * 4. ปิดสวิตช์ → กลับเป็น null (ปิดแล้วกลับไปใช้เลย์เอาต์เดิมได้ทันที)
 *
 * ⚠️ **ไม่แตะข้อมูลจริง**: ก่อนทดสอบจะ **จำแถวเดิมของหน้านั้นไว้** (ถ้ามี) แล้วคืนกลับให้เหมือนเดิมทุกคอลัมน์
 *    ⇒ ด่านนี้รันซ้ำได้แม้วันหนึ่งเจ้าของจะเริ่มแก้หน้านั้นในหลังบ้าน (เดิมด่านบังคับว่า "ต้องว่าง" ซึ่งจะพังเมื่อมีข้อมูลจริง)
 * ⚠️ ไม่แตะหน้าแรก (ใช้จริงอยู่) — ตรวจหน้าแรกซ้ำผ่านเทสต์ `scripts/test-templates.ts`
 */
async function checkPageTemplates(): Promise<void> {
  const pool = getPool();

  for (const page of TEMPLATE_TEST_PAGES) {
    const template = buildBlockTemplate(page);
    assert.ok(template !== null, `${page}: ต้องมีเทมเพลต`);

    const parsed = parseBlockDocument(page, template);
    assert.ok(parsed.ok, `${page}: เทมเพลตต้องผ่าน parser`);
    if (!parsed.ok) continue;

    const errors = documentErrorsOf(validateDocument(parsed.document));
    assert.equal(errors.length, 0, `${page}: เทมเพลตต้องไม่มี error`);
    const expectedBlocks = countRawBlocks(parsed.document);

    /* ── จำสภาพเดิมของหน้านี้ (รวมของจริงถ้ามี) ── */
    const snapshot = await pool.query<DocumentSnapshot>(
      `select page, status, document, updated_by, updated_at, published_at, is_live
         from page_document where page = $1`,
      [page],
    );

    try {
      /* ── 1) บันทึกฉบับร่างจากเทมเพลต → เผยแพร่ ── */
      await saveDraft(page, parsed.document, TEMPLATE_TEST_ACTOR);
      const { revision } = await publishDraft(page, TEMPLATE_TEST_ACTOR, "check:db", { requireBlocks: true });
      assert.ok(revision >= 1, `${page}: เผยแพร่ต้องได้เลขรุ่น`);

      /* ── 2) สวิตช์: ค่าเริ่มต้นต้องเป็น "ปิด" และหน้าเว็บยังใช้เลย์เอาต์เดิม ── */
      /*
        ⚠️ **ห้าม assume ว่าหน้านี้ไม่เคยเปิดขึ้นเว็บ** (บทเรียนที่ 127: เทสต์ห้ามพึ่ง "สภาพแวดล้อมว่าง")
        `publishDraft` **คงค่า `is_live` เดิมไว้** (ตั้งใจ — เผยแพร่ซ้ำหน้าที่ขึ้นเว็บแล้วต้องไม่ปิดเว็บเอง)
        ⇒ หน้าที่เจ้าของกดเผยแพร่จริงแล้ว (เช่น `about` ตั้งแต่ 2026-10-10) จะมี `is_live = true` ค้างอยู่
        ⇒ ด่านนี้ต้อง **ปิดสวิตช์เองก่อนตรวจ** พฤติกรรม "ปิด = กลับไปใช้เลย์เอาต์เดิม"
      */
      await setPageLive(page, false, TEMPLATE_TEST_ACTOR);
      assert.equal(await isPageLive(page), false, `${page}: สั่งปิดสวิตช์แล้วต้องเป็น false`);
      assert.equal(await loadLiveBlockDocument(page), null, `${page}: ปิดสวิตช์แล้วต้องไม่ใช้เอกสารบล็อก`);

      /* ── 3) เปิดสวิตช์ ⇒ ได้เอกสารที่เผยแพร่จริง ── */
      await setPageLive(page, true, TEMPLATE_TEST_ACTOR);
      const live = await loadLiveBlockDocument(page);
      assert.ok(live !== null, `${page}: เปิดสวิตช์แล้วต้องได้เอกสาร`);
      assert.equal(live?.page, page, `${page}: เอกสารต้องเป็นของหน้านั้น`);
      assert.equal(live === null ? -1 : countRawBlocks(live), expectedBlocks, `${page}: จำนวนบล็อกต้องตรงกับเทมเพลต`);

      /* ── 4) ปิดสวิตช์ ⇒ กลับไปใช้เลย์เอาต์เดิม ── */
      await setPageLive(page, false, TEMPLATE_TEST_ACTOR);
      assert.equal(await loadPageLiveFlag(page), false, `${page}: ปิดสวิตช์แล้วต้องเป็น false`);
      assert.equal(await loadLiveBlockDocument(page), null, `${page}: ปิดสวิตช์แล้วต้องกลับไปใช้ของเดิม`);
      done(`หน้า ${page}: เทมเพลต → เผยแพร่ → สวิตช์รายหน้า`, `${expectedBlocks} บล็อก`);
    } finally {
      /* ── คืนสภาพเดิมเป๊ะ: ลบของที่ด่านสร้าง + ใส่แถวเดิมกลับ (ถ้ามี) ── */
      await pool.query("delete from page_document_revision where page = $1 and created_by = $2", [page, TEMPLATE_TEST_ACTOR]);
      await pool.query("delete from page_document where page = $1", [page]);
      for (const row of snapshot.rows) {
        await pool.query(
          `insert into page_document (page, status, document, updated_by, updated_at, published_at, is_live)
             values ($1, $2, $3::jsonb, $4, coalesce($5::timestamptz, now()), $6, $7)`,
          [row.page, row.status, JSON.stringify(row.document), row.updated_by, row.updated_at, row.published_at, row.is_live],
        );
      }
      await pool.query("delete from audit_log where actor_email = $1", [TEMPLATE_TEST_ACTOR]);

      /* ยืนยันว่าคืนครบจริง (ถ้ามีของเดิม ต้องได้เท่าเดิม) */
      const restored = await countWhere("page_document where page = $1", [page]);
      assert.equal(restored, snapshot.rows.length, `${page}: ต้องได้แถวเดิมกลับมาครบ (${snapshot.rows.length})`);
    }
  }

  /*
    ── หน้าที่เนื้อหามาจาก "ตัวนำเข้า" (about · รอบที่ 260) ─────────────────────────────
    ⚠️ **ห้ามเขียนทับด้วยเทมเพลต** (นั่นคือกับดักที่ถอดออกไปแล้ว — หนี้ D-255-1)
    ⇒ ตรวจแบบ **อ่านอย่างเดียว**: เอกสารที่เผยแพร่อยู่ต้องผ่าน parser + validator 0 error
    และถ้าหน้านั้นตั้งเป็น "ใช้กับเว็บจริง" ⇒ `loadLiveBlockDocument` ต้องคืนเอกสารจริง
  */
  for (const page of IMPORTED_CONTENT_PAGES) {
    const published = await pool.query<{ document: unknown; is_live: boolean | null }>(
      `select document, is_live from page_document where page = $1 and status = 'published'`,
      [page],
    );
    const row = published.rows[0];
    if (row === undefined) {
      skip(`หน้า ${page}: ตัวนำเข้า — เอกสารที่เผยแพร่ต้องถูกต้อง (อ่านอย่างเดียว)`, "ยังไม่มีฉบับเผยแพร่ในฐานข้อมูลนี้");
      continue;
    }

    const parsed = parseBlockDocument(page, row.document);
    assert.ok(parsed.ok, `${page}: เอกสารที่เผยแพร่ต้องผ่าน parser (${parsed.ok ? "" : parsed.problems.join(", ")})`);
    if (!parsed.ok) continue;
    assert.deepEqual(
      documentErrorsOf(validateDocument(parsed.document)),
      [],
      `${page}: เอกสารที่เผยแพร่ต้องไม่มี error`,
    );

    const live = await loadLiveBlockDocument(page);
    if (row.is_live === true) {
      assert.ok(live !== null, `${page}: ตั้ง "ใช้กับเว็บจริง" ไว้ ⇒ ต้องอ่านเอกสารที่เผยแพร่ได้`);
      assert.equal(live === null ? -1 : countRawBlocks(live), countRawBlocks(parsed.document), `${page}: จำนวนบล็อกต้องตรงกัน`);
    } else {
      assert.equal(live, null, `${page}: ยังไม่ตั้ง "ใช้กับเว็บจริง" ⇒ หน้าเว็บใช้เลย์เอาต์เดิม`);
    }
    done(`หน้า ${page}: ตัวนำเข้า → เอกสารที่เผยแพร่ถูกต้อง (อ่านอย่างเดียว)`, `${countRawBlocks(parsed.document)} บล็อก`);
  }
}

/**
 * 16) บัญชีผู้ดูแลในฐานข้อมูล (X1.10 · RBAC · รอบที่ 84)
 *
 * พิสูจน์กับ DB จริง (ไม่ใช่แค่อ่านซอร์ส)
 * 1. สร้างบัญชี → hash ถูกเก็บจริง · รหัสผ่านที่ถูกต้องผ่าน · รหัสผิดไม่ผ่าน
 * 2. อีเมลซ้ำ (ต่างตัวพิมพ์) ถูกปฏิเสธ
 * 3. ปิดบัญชี → `attemptLogin` ต้องไม่ผ่าน · เปิดกลับ → ผ่าน
 * 4. เปลี่ยนบทบาทแล้วค่ามีผลจริง (และผู้ใช้ที่ถูกเปลี่ยนต้องไม่ใช่แถวของ "ผู้ดูแลคนสุดท้าย")
 * 5. **กันล็อกตัวเองออก**: ปิด/ถอดบทบาทผู้ดูแลที่ยังใช้งานได้คนสุดท้ายต้องถูกปฏิเสธ
 * 6. เปลี่ยนรหัสผ่าน → รหัสเก่าใช้ไม่ได้ รหัสใหม่ใช้ได้
 *
 * ⚠️ ล้างบัญชีทดสอบทั้งหมดในตอนจบเสมอ (ทั้งกรณีผ่านและล้มเหลว)
 */
const RBAC_TEST_EMAIL = "check-db-rbac@example.invalid";
/** ผู้ทำรายการของด่านนี้ (แยกจากผู้ใช้อื่น เพื่อล้าง audit ได้ตรง) */
const CHECK_ACTOR = "check-db@example.invalid";

/**
 * รันฉากทดสอบโดยให้ `keepId` เป็นผู้ดูแลที่ยังใช้งานได้ **คนเดียว** ชั่วคราว แล้วคืนค่าทุกกรณี (รอบที่ 127)
 *
 * ⚠️ เคสจริง: ด่าน RBAC รอบก่อน "เดา" ว่าตาราง `admin_user` มีเฉพาะบัญชีทดสอบ
 * แต่ฐานข้อมูลจริงมี **บัญชีจาก env** (`env-admin` ที่ระบบสร้างตอนเจ้าของล็อกอิน) และอาจมีแถวค้างจากรันก่อน
 * ⇒ ด่าน "ผู้ดูแลคนสุดท้าย" แดงทั้งที่ระบบถูก · ด่านที่เชื่อถือไม่ได้จะถูกปิดตาในที่สุด
 * ⇒ ทางแก้ที่ถูกคือ **คุมสถานะเองในฉาก** แล้วคืนค่า (ไม่แก้ที่ข้อมูล)
 */
async function withSoloAdmin<T>(keepId: string, run: () => Promise<T>): Promise<T> {
  const pool = getPool();
  const { rows } = await pool.query<{ readonly id: string }>(
    "select id from admin_user where role = 'admin' and disabled = false and id <> $1",
    [keepId],
  );
  const disabled = rows.map((row) => row.id);
  if (disabled.length > 0) {
    await pool.query("update admin_user set disabled = true where id = any($1::text[])", [disabled]);
  }
  try {
    return await run();
  } finally {
    if (disabled.length > 0) {
      await pool.query("update admin_user set disabled = false where id = any($1::text[])", [disabled]);
    }
  }
}

/** ล้างบัญชีทดสอบ RBAC ที่อาจค้างจากรันก่อน + เปิดบัญชี env คืนถ้าเคยถูกปิดไว้ (ทำให้รันซ้ำได้เสมอ) */
async function prepareAdminScenario(): Promise<void> {
  const pool = getPool();
  await pool.query("delete from admin_session where user_id in (select id from admin_user where email like $1)", [
    "check-db-rbac%",
  ]);
  await pool.query("delete from admin_user where email like $1", ["check-db-rbac%"]);
  /* ⚠️ ความปลอดภัย: ถ้ารันก่อนหน้าล้มกลางฉาก บัญชีจาก env อาจถูกปิดค้าง ⇒ เปิดคืน */
  await pool.query("update admin_user set disabled = false where id = $1 and disabled = true", [ENV_ADMIN_ID]);
}

async function checkAdminUsers(): Promise<void> {
  const pool = getPool();
  const { equalizeTiming } = await import("@/lib/auth/user-store");
  const { attemptLogin } = await import("@/lib/auth/login");

  /* เตรียมฉาก: ล้างบัญชีทดสอบที่ค้าง + เปิดบัญชี env คืนถ้าเคยถูกปิดค้าง */
  await prepareAdminScenario();
  await pool.query("delete from admin_user where lower(email) = $1", [RBAC_TEST_EMAIL]);
  await pool.query("delete from audit_log where target like 'usr_%' and actor_email = $1", [CHECK_ACTOR]);

  const created = await createAdminUser({
    email: RBAC_TEST_EMAIL,
    displayName: "ทดสอบ RBAC",
    role: "editor",
    password: "check-db-Password-1",
    actor: CHECK_ACTOR,
  });
  assert.equal(created.ok, true, "สร้างบัญชีในฐานข้อมูลต้องสำเร็จ");
  if (!created.ok) return;

  const accountId = created.user.id;
  const store = createDbUserStore();
  assert.ok(store !== null, "ต้องได้ store ที่อ่านจากฐานข้อมูล");

  try {
    /* ── 1) เก็บเฉพาะ hash + ตรวจรหัสผ่านได้จริง ── */
    const { rows: raw } = await pool.query<{ readonly password_hash: string }>(
      "select password_hash from admin_user where id = $1",
      [accountId],
    );
    const hash = raw[0]?.password_hash ?? "";
    assert.ok(hash.startsWith("scrypt:"), "ต้องเก็บ hash แบบ scrypt (ไม่ใช่รหัสผ่านตรง ๆ)");
    assert.ok(!hash.includes("check-db-Password-1"), "ห้ามมีรหัสผ่านอยู่ในค่าที่เก็บ");

    const deps = { store, verify: verifyPassword, equalize: equalizeTiming };
    const good = await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-1" }, deps);
    assert.equal(good.kind, "ok", "รหัสผ่านที่ถูกต้องต้องล็อกอินผ่าน");
    const wrong = await attemptLogin({ email: RBAC_TEST_EMAIL, password: "wrong-password-1" }, deps);
    assert.equal(wrong.kind, "invalid", "รหัสผ่านผิดต้องไม่ผ่าน");

    /* ── 2) อีเมลซ้ำ (ต่างตัวพิมพ์) ต้องถูกปฏิเสธ ── */
    const duplicate = await createAdminUser({
      email: RBAC_TEST_EMAIL.toUpperCase(),
      displayName: "ซ้ำ",
      role: "editor",
      password: "another-Password-2",
      actor: CHECK_ACTOR,
    });
    assert.equal(duplicate.ok, false, "อีเมลซ้ำต้องสร้างไม่ได้ (ไม่สนตัวพิมพ์)");

    /* ── 3) ปิดบัญชี → เข้าไม่ได้ · เปิดกลับ → เข้าได้ ── */
    assert.equal(
      (await setAdminUserDisabled({ id: accountId, disabled: true, actor: CHECK_ACTOR })).ok,
      true,
      "ปิดบัญชีต้องสำเร็จ",
    );
    const afterDisable = await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-1" }, deps);
    assert.equal(afterDisable.kind, "invalid", "บัญชีที่ถูกปิดต้องล็อกอินไม่ได้");
    assert.equal(
      (await setAdminUserDisabled({ id: accountId, disabled: false, actor: CHECK_ACTOR })).ok,
      true,
      "เปิดบัญชีกลับต้องสำเร็จ",
    );

    /* ── 4) เปลี่ยนบทบาทมีผลจริง ── */
    assert.equal(
      (await setAdminUserRole({ id: accountId, role: "publisher", actor: CHECK_ACTOR })).ok,
      true,
      "เปลี่ยนบทบาทต้องสำเร็จ",
    );
    const reloaded = await store?.findById(accountId);
    assert.equal(reloaded?.role, "publisher", "บทบาทที่อ่านสดต้องเป็นค่าใหม่ ⇒ เปลี่ยนแล้วมีผลทันที");

    /* ── 5) กันล็อกตัวเองออก: ถอดบทบาทผู้ดูแลคนสุดท้ายต้องถูกปฏิเสธ ── */
    const owner = await createAdminUser({
      email: "check-db-rbac-owner@example.invalid",
      displayName: "ผู้ดูแลทดสอบ",
      role: "admin",
      password: "check-db-Owner-3",
      actor: CHECK_ACTOR,
    });
    assert.equal(owner.ok, true, "สร้างผู้ดูแลทดสอบต้องสำเร็จ");
    if (owner.ok) {
      /* ฉาก "ผู้ดูแลคนสุดท้าย" — ปิดบัญชีจริงชั่วคราวแล้วคืนค่าให้เสมอ (รอบที่ 127) */
      await withSoloAdmin(owner.user.id, async () => {
        /* มีผู้ดูแลที่ยังใช้งานได้ 1 คน (คนนี้) ⇒ ถอดบทบาท/ปิด ต้องถูกปฏิเสธ */
      const demote = await setAdminUserRole({ id: owner.user.id, role: "editor", actor: CHECK_ACTOR });
      assert.equal(demote.ok, false, "ถอดบทบาทผู้ดูแลคนสุดท้ายต้องถูกปฏิเสธ");
      const disable = await setAdminUserDisabled({ id: owner.user.id, disabled: true, actor: CHECK_ACTOR });
      assert.equal(disable.ok, false, "ปิดผู้ดูแลคนสุดท้ายต้องถูกปฏิเสธ");

      /* มีผู้ดูแลคนที่สองแล้ว ⇒ ครั้งนี้ทำได้ */
      const second = await createAdminUser({
        email: "check-db-rbac-owner2@example.invalid",
        displayName: "ผู้ดูแลทดสอบ 2",
        role: "admin",
        password: "check-db-Owner-4",
        actor: CHECK_ACTOR,
      });
      assert.equal(second.ok, true, "สร้างผู้ดูแลคนที่สองต้องสำเร็จ");
      if (second.ok) {
        const demoteNow = await setAdminUserRole({ id: owner.user.id, role: "editor", actor: CHECK_ACTOR });
        assert.equal(demoteNow.ok, true, "มีผู้ดูแลคนอื่นแล้ว ⇒ ถอดบทบาทได้");
      }
      });
      await pool.query("delete from admin_user where email like 'check-db-rbac-owner%'");
    }

    /*
      ── 5.4) เซสชันหลังบ้านที่เพิกถอนได้ (รอบที่ 95) ──
      พิสูจน์วงจรจริง: สร้าง → อ่านได้ (ใช้งานได้) → เพิกถอน → ใช้ไม่ได้ · ตัดทั้งบัญชี (ยกเว้นเซสชันปัจจุบัน)
      ⚠️ ตรวจว่า "เซสชันที่ยังใช้งานได้" ไม่ถูกลบโดยตัวลบกลาง และบันทึก audit ทุกครั้งที่เพิกถอน
    */
    /* ⚠️ try/finally: แม้ข้อใดพังกลางทาง ต้องล้างร่องรอยของตัวเอง (ไม่งั้นรอบถัดไปเจอ "รอยค้าง") */
    try {
      const ownerForSessions = await createAdminUser({
        email: "check-db-rbac-session@example.invalid",
        displayName: "ผู้ใช้ทดสอบเซสชัน",
        role: "editor",
        password: "check-db-Session-1",
        actor: CHECK_ACTOR,
      });
      assert.equal(ownerForSessions.ok, true, "สร้างบัญชีสำหรับทดสอบเซสชันต้องสำเร็จ");

      if (ownerForSessions.ok) {
        const userId = ownerForSessions.user.id;
        const sidA = newSessionId();
        const sidB = newSessionId();
        const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

        assert.equal(
          await createAdminSession({ userId, sid: sidA, expiresAt, userAgent: "check-db/1.0" }),
          true,
          "บันทึกเซสชันต้องสำเร็จ",
        );
        assert.equal(await createAdminSession({ userId, sid: sidB, expiresAt, userAgent: null }), true);

        /* อ่านกลับได้ + ใช้งานได้ */
        const found = await findAdminSession(sidA);
        assert.ok(found !== null, "ต้องอ่านเซสชันที่เพิ่งสร้างได้");
        assert.equal(found?.userId, userId, "เซสชันต้องผูกกับบัญชีที่สร้าง");
        assert.equal(found?.active, true, "เซสชันใหม่ต้องใช้งานได้");
        assert.equal(await findAdminSession("sid-ที่ไม่มีอยู่จริง"), null, "sid มั่วต้องไม่เจอ");

        /* เก็บเป็น hash: ค่าดิบต้องไม่ถูกเก็บลงตาราง */
        assert.equal(await countWhere("admin_session where token_hash = $1", [sidA]), 0, "ห้ามเก็บ sid ดิบ");
        assert.equal(await countWhere("admin_session where token_hash = $1", [hashSessionId(sidA)]), 1, "ต้องเก็บ hash");

        /* รายการเซสชันของบัญชีนี้ต้องมี 2 รายการ */
        const listA = await listActiveAdminSessions(userId);
        assert.equal(listA.length, 2, "ต้องเห็นเซสชันที่ใช้งานได้ทั้งสอง");

        /* เพิกถอนรายตัว */
        const revoked = await revokeAdminSessions({ hash: hashSessionId(sidA), actor: CHECK_ACTOR });
        assert.equal(revoked.ok, true);
        assert.equal(revoked.ok ? revoked.revoked : 0, 1, "ต้องเพิกถอนได้ 1 รายการ");
        assert.equal((await findAdminSession(sidA))?.active, false, "เซสชันที่ถูกเพิกถอนต้องใช้งานไม่ได้");
        assert.equal((await findAdminSession(sidB))?.active, true, "เซสชันอื่นต้องไม่ถูกกระทบ");
        assert.equal((await listActiveAdminSessions(userId)).length, 1, "เหลือเซสชันที่ใช้งานได้ 1 รายการ");

        /* เพิกถอนทั้งบัญชี แต่ยกเว้นเซสชันปัจจุบัน */
        const sidC = newSessionId();
        await createAdminSession({ userId, sid: sidC, expiresAt, userAgent: null });
        const revokedAll = await revokeSessionsForUser({ userId, actor: CHECK_ACTOR, exceptSid: sidC, detail: "check-db" });
        assert.equal(revokedAll, 1, "ต้องเพิกถอน 1 รายการ (ยกเว้นเซสชันปัจจุบัน)");
        assert.equal((await findAdminSession(sidC))?.active, true, "เซสชันที่ยกเว้นไว้ต้องยังใช้งานได้");

        /* audit: ต้องมีร่องรอยการเพิกถอน */
        assert.equal(
          await countWhere("audit_log where actor_email = $1 and action = 'admin-session-revoke'", [CHECK_ACTOR]) >= 2,
          true,
          "การเพิกถอนต้องลง audit ทุกครั้ง",
        );

        /*
          ตัวลบกลางต้องเก็บเฉพาะ "ที่หมดอายุหรือถูกเพิกถอนนานเกินระยะเก็บ"
          ⚠️ ตัวลบวัดจาก coalesce(revoked_at, expires_at) ⇒ ต้องทดสอบทั้งสองทาง:
             (ก) หมดอายุเองแล้วไม่มีใครเพิกถอน  (ข) ถูกเพิกถอนแล้วและเลยระยะเก็บมานาน
        */
        const sidExpired = newSessionId();
        await createAdminSession({ userId, sid: sidExpired, expiresAt, userAgent: null });
        await pool.query("update admin_session set expires_at = now() - interval '40 days' where token_hash = $1", [
          hashSessionId(sidExpired),
        ]);

        const sidRevokedLongAgo = newSessionId();
        await createAdminSession({ userId, sid: sidRevokedLongAgo, expiresAt, userAgent: null });
        await pool.query(
          "update admin_session set revoked_at = now() - interval '40 days', expires_at = now() - interval '41 days' where token_hash = $1",
          [hashSessionId(sidRevokedLongAgo)],
        );

        const purge = await purgeExpired({ now: new Date() });
        assert.ok(purge !== null);
        assert.equal(await countWhere("admin_session where token_hash = $1", [hashSessionId(sidExpired)]), 0, "เซสชันที่หมดอายุนานแล้วต้องถูกลบ");
        assert.equal(await countWhere("admin_session where token_hash = $1", [hashSessionId(sidRevokedLongAgo)]), 0, "เซสชันที่ถูกเพิกถอนนานแล้วต้องถูกลบ");
        assert.equal(await countWhere("admin_session where token_hash = $1", [hashSessionId(sidC)]), 1, "เซสชันที่ยังใช้งานได้ต้องไม่ถูกลบ");
        assert.equal(await countWhere("admin_session where token_hash = $1", [hashSessionId(sidA)]), 1, "เซสชันที่ถูกเพิกถอนเมื่อกี้ยังไม่พ้นระยะเก็บ");

        /* ลบบัญชี = เซสชันหายตาม (foreign key cascade) */
        await pool.query("delete from admin_user where id = $1", [userId]);
        assert.equal(await countWhere("admin_session where user_id = $1", [userId]), 0, "ลบบัญชีต้องลบเซสชันตาม");
      }
    } finally {
      await pool.query("delete from audit_log where actor_email = $1 and action = 'admin-session-revoke'", [CHECK_ACTOR]);
    }

    /*
      ── 5.5) ลบบัญชีถาวร (B3 · รอบที่ 90) — พิสูจน์ด่านครบทุกข้อบนฐานข้อมูลจริง ──
      ลำดับ: ปฏิเสธก่อน (ตัวเอง · อีเมลไม่ตรง · ผู้ดูแลคนสุดท้าย) แล้วจึงลบจริง
    */
    const doomed = await createAdminUser({
      email: "check-db-rbac-doomed@example.invalid",
      displayName: "บัญชีที่จะถูกลบ",
      role: "editor",
      password: "check-db-Doomed-5",
      actor: CHECK_ACTOR,
    });
    assert.equal(doomed.ok, true, "สร้างบัญชีสำหรับทดสอบลบต้องสำเร็จ");

    if (doomed.ok) {
      /* 1) ลบตัวเอง = ปฏิเสธ */
      assert.equal(
        (await deleteAdminUser({ id: doomed.user.id, actor: CHECK_ACTOR, actorId: doomed.user.id, confirmEmail: doomed.user.email })).ok,
        false,
        "ห้ามลบบัญชีตัวเอง",
      );

      /* 2) อีเมลยืนยันไม่ตรง = ปฏิเสธ (และบัญชีต้องยังอยู่) */
      assert.equal(
        (await deleteAdminUser({ id: doomed.user.id, actor: CHECK_ACTOR, actorId: "check-db-other", confirmEmail: "wrong@example.invalid" })).ok,
        false,
        "อีเมลยืนยันไม่ตรง ต้องไม่ลบ",
      );
      assert.equal(await countWhere("admin_user where id = $1", [doomed.user.id]), 1, "บัญชีต้องยังอยู่หลังการปฏิเสธ");

      /* 3) ผู้ดูแลที่ยังใช้งานได้คนสุดท้าย = ปฏิเสธ */
      const solo = await createAdminUser({
        email: "check-db-rbac-solo@example.invalid",
        displayName: "ผู้ดูแลเดี่ยว",
        role: "admin",
        password: "check-db-Solo-6",
        actor: CHECK_ACTOR,
      });
      assert.equal(solo.ok, true, "สร้างผู้ดูแลเดี่ยวต้องสำเร็จ");
      if (solo.ok) {
      /* ฉาก "ห้ามลบผู้ดูแลคนสุดท้าย" — ปิดบัญชีจริงชั่วคราวแล้วคืนค่าให้เสมอ (รอบที่ 127) */
      await withSoloAdmin(solo.user.id, async () => {
        assert.equal(
          (await deleteAdminUser({ id: solo.user.id, actor: CHECK_ACTOR, actorId: "check-db-other", confirmEmail: solo.user.email })).ok,
          false,
          "ห้ามลบผู้ดูแลคนสุดท้าย (หลังแยกฉาก)",
        );

        /* มีผู้ดูแลคนที่สองที่ยังใช้งานได้ ⇒ ลบได้ (ด่านไม่บล็อกเกินจำเป็น) */
        const spare = await createAdminUser({
          email: "check-db-rbac-spare@example.invalid",
          displayName: "ผู้ดูแลสำรอง",
          role: "admin",
          password: "check-db-Spare-7",
          actor: CHECK_ACTOR,
        });
        assert.equal(spare.ok, true, "สร้างผู้ดูแลสำรองต้องสำเร็จ");
        assert.equal(
          (await deleteAdminUser({ id: solo.user.id, actor: CHECK_ACTOR, actorId: "check-db-other", confirmEmail: solo.user.email })).ok,
          true,
          "มีผู้ดูแลคนอื่นแล้ว ⇒ ลบได้",
        );
      });
      }

      /* 4) ลบจริงสำเร็จ (อีเมลที่พิมพ์ต่างตัวพิมพ์ก็ต้องผ่าน — เทียบแบบ normalize) + บัญชีหายจากตาราง */
      assert.equal(
        (await deleteAdminUser({
          id: doomed.user.id,
          actor: CHECK_ACTOR,
          actorId: "check-db-other",
          confirmEmail: doomed.user.email.toUpperCase(),
        })).ok,
        true,
        "ลบบัญชีถาวรต้องสำเร็จ",
      );
      assert.equal(await countWhere("admin_user where id = $1", [doomed.user.id]), 0, "บัญชีต้องหายจากตารางจริง");

      /* 5) ร่องรอยการลบต้องอยู่ใน audit log */
      const { rows: deleted } = await pool.query<{ readonly n: string }>(
        "select count(*)::text as n from audit_log where actor_email = $1 and action = 'admin-user-delete'",
        [CHECK_ACTOR],
      );
      assert.ok(Number.parseInt(deleted[0]?.n ?? "0", 10) >= 1, "การลบบัญชีต้องลง audit");
    }

    /* ── 6) รีเซ็ตรหัสผ่าน: เก่าใช้ไม่ได้ ใหม่ใช้ได้ ── */
    assert.equal(
      (await resetAdminUserPassword({ id: accountId, password: "check-db-Password-9", actor: CHECK_ACTOR })).ok,
      true,
      "รีเซ็ตรหัสผ่านต้องสำเร็จ",
    );
    const oldPassword = await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-1" }, deps);
    assert.equal(oldPassword.kind, "invalid", "รหัสผ่านเก่าต้องใช้ไม่ได้หลังรีเซ็ต");
    const newPassword = await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-9" }, deps);
    assert.equal(newPassword.kind, "ok", "รหัสผ่านใหม่ต้องใช้ได้");

    /* ── 7) เปลี่ยนรหัสผ่านตัวเอง: รหัสเดิมต้องยืนยัน · คง session ปัจจุบัน · ตัด session อื่น ── */
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const currentSid = newSessionId();
    const otherSid = newSessionId();
    await createAdminSession({ userId: accountId, sid: currentSid, expiresAt });
    await createAdminSession({ userId: accountId, sid: otherSid, expiresAt });

    const rejectedPassword = await changeOwnPassword({
      id: accountId,
      currentPassword: "wrong-current-password",
      nextPassword: "check-db-Password-10",
      actor: CHECK_ACTOR,
      exceptSid: currentSid,
    });
    assert.equal(rejectedPassword.ok, false, "รหัสผ่านปัจจุบันผิดต้องเปลี่ยนไม่ได้");
    assert.equal(
      rejectedPassword.ok ? null : rejectedPassword.reason,
      "wrong-password",
      "ต้องแจ้งเหตุผลรหัสผ่านปัจจุบันไม่ถูกต้อง",
    );

    assert.equal(
      (await changeOwnPassword({
        id: accountId,
        currentPassword: "check-db-Password-9",
        nextPassword: "check-db-Password-10",
        actor: CHECK_ACTOR,
        exceptSid: currentSid,
      })).ok,
      true,
      "เปลี่ยนรหัสผ่านตัวเองต้องสำเร็จ",
    );
    assert.equal((await findAdminSession(currentSid))?.active, true, "session ปัจจุบันต้องใช้งานต่อได้");
    assert.equal((await findAdminSession(otherSid))?.active, false, "session อื่นต้องถูกเพิกถอน");
    assert.equal(
      (await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-9" }, deps)).kind,
      "invalid",
      "รหัสผ่านเดิมต้องล็อกอินไม่ได้",
    );
    assert.equal(
      (await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-10" }, deps)).kind,
      "ok",
      "รหัสผ่านใหม่ต้องล็อกอินได้",
    );

    /* ── 8) เปลี่ยนอีเมลตัวเอง: ยืนยันรหัสปัจจุบัน · ป้องกันซ้ำ · อ่าน/ล็อกอินด้วยค่าใหม่ได้ ── */
    const duplicateEmail = await createAdminUser({
      email: "check-db-rbac-duplicate@example.invalid",
      displayName: "บัญชีอีเมลซ้ำ",
      role: "editor",
      password: "check-db-Duplicate-6",
      actor: CHECK_ACTOR,
    });
    assert.equal(duplicateEmail.ok, true, "สร้างบัญชีสำหรับทดสอบอีเมลซ้ำต้องสำเร็จ");

    const wrongEmailPassword = await changeOwnAdminEmail({
      id: accountId,
      currentPassword: "wrong-current-password",
      nextEmail: "check-db-rbac-renamed@example.invalid",
      actor: CHECK_ACTOR,
    });
    assert.equal(wrongEmailPassword.ok, false, "รหัสผ่านปัจจุบันผิดต้องเปลี่ยนอีเมลไม่ได้");

    const duplicateEmailResult = await changeOwnAdminEmail({
      id: accountId,
      currentPassword: "check-db-Password-10",
      nextEmail: "check-db-rbac-duplicate@example.invalid",
      actor: CHECK_ACTOR,
    });
    assert.equal(duplicateEmailResult.ok, false, "อีเมลที่ใช้แล้วต้องเปลี่ยนไม่ได้");
    assert.equal(
      duplicateEmailResult.ok ? null : duplicateEmailResult.reason,
      "duplicate-email",
      "ต้องระบุกรณีอีเมลซ้ำ",
    );

    assert.equal(
      (await changeOwnAdminEmail({
        id: accountId,
        currentPassword: "check-db-Password-10",
        nextEmail: "check-db-rbac-renamed@example.invalid",
        actor: CHECK_ACTOR,
      })).ok,
      true,
      "เปลี่ยนอีเมลตัวเองต้องสำเร็จ",
    );
    assert.equal((await store?.findById(accountId))?.email, "check-db-rbac-renamed@example.invalid");
    assert.equal(
      (await attemptLogin({ email: RBAC_TEST_EMAIL, password: "check-db-Password-10" }, deps)).kind,
      "invalid",
      "อีเมลเดิมต้องล็อกอินไม่ได้",
    );
    assert.equal(
      (await attemptLogin({ email: "check-db-rbac-renamed@example.invalid", password: "check-db-Password-10" }, deps)).kind,
      "ok",
      "อีเมลใหม่ต้องล็อกอินได้",
    );

    /* ── audit: ต้องมีร่องรอยการเปลี่ยนบัญชี ── */
    const { rows: audit } = await pool.query<{ readonly n: string }>(
      "select count(*)::text as n from audit_log where actor_email = $1 and action like 'admin-user-%'",
      [CHECK_ACTOR],
    );
    assert.ok(Number.parseInt(audit[0]?.n ?? "0", 10) >= 4, "การเปลี่ยนบัญชีต้องลง audit ทุกครั้ง");
    done(
      "บัญชีผู้ดูแลในฐานข้อมูล + บทบาท",
      "hash · ปิด/เปิด · กันล็อกตัวเองออก · reset/self-service email/password · session · audit",
    );
  } finally {
    /* ⚠️ ล้างทุกบัญชีทดสอบของรอบนี้ (owner · doomed · solo · spare) — ต้องไม่เหลือร่องรอยในฐานข้อมูล dev */
    await pool.query("delete from admin_user where lower(email) = $1 or email like 'check-db-rbac-%'", [RBAC_TEST_EMAIL]);
    await pool.query(
      "delete from audit_log where actor_email = $1 and (action like 'admin-user-%' or action = 'admin-session-revoke')",
      [CHECK_ACTOR],
    );
    assert.equal(await countWhere("admin_user where lower(email) = $1", [RBAC_TEST_EMAIL]), 0, "ต้องไม่เหลือบัญชีทดสอบ");
    assert.equal(await countWhere("admin_user where email like 'check-db-rbac-%'", []), 0, "ต้องไม่เหลือบัญชีทดสอบ (รวมบัญชีที่สร้างรอบที่ 90)");
  }
}


/**
 * 17) ตั้งเวลาเผยแพร่ (X2.7 ส่วนที่ 1 · รอบที่ 100) — วงจรจริงกับฐานข้อมูล
 *
 * พิสูจน์
 * 1. ตั้งกำหนดเวลาแล้วอ่านกลับได้ (เวลาที่ตั้ง + ใครตั้ง)
 * 2. งานที่ครบกำหนดปรากฏในรายการที่การ์ดหน้าภาพรวมใช้
 * 3. ตัวเผยแพร่ตามกำหนดเผยแพร่จริง → ล้างกำหนด → เขียนประวัติ → ลง audit
 * 4. รันซ้ำไม่เผยแพร่ซ้ำ · claim แย่งกันได้หน้าละครั้งเดียว (idempotent)
 * 5. กำหนดในอนาคตยังไม่ถูกแตะ
 * 6. "กดเผยแพร่เอง" ก็ล้างกำหนดเวลาเดิม
 *
 * ⚠️ ใช้ page key สำหรับทดสอบโดยเฉพาะ และล้างทุกอย่างใน `finally` (ทั้งกรณีผ่านและล้มเหลว)
 */
const SCHEDULE_TEST_PAGE = "check-scheduled-publish";
const SCHEDULE_TEST_ACTOR = "check-db-schedule@example.invalid";

async function checkScheduledPublish(): Promise<void> {
  const pool = getPool();

  const cleanup = async (): Promise<void> => {
    /* ⚠️ ต้องลบ "ประวัติ" ด้วย — ถ้าลบแค่ page_document รอบถัดไปจะนับประวัติของรอบก่อนปนเข้ามา */
    await pool.query("delete from page_document where page = $1", [SCHEDULE_TEST_PAGE]);
    await pool.query("delete from page_document_revision where page = $1", [SCHEDULE_TEST_PAGE]);
    await pool.query("delete from audit_log where target = $1", [SCHEDULE_TEST_PAGE]);
  };

  await cleanup(); /* กันร่องรอยจากรอบก่อน */

  const now = new Date();
  const past = new Date(now.getTime() - 60 * 1000);
  const future = new Date(now.getTime() + 60 * 60 * 1000);
  /*
    รอบที่ 323 — ห้ามเผยแพร่เอกสารที่ไม่มีบล็อก
    เดิมด่านนี้ใช้ `blocks: []` แล้ว publish ผ่าน ⇒ จะล้มทันทีหลังเพิ่มด่าน "empty-document"
    ⇒ ใช้เทมเพลตจริงของหน้าที่มีอยู่ แล้วเปลี่ยนชื่อหน้าเป็นหน้าทดสอบ
  */
  const templatePage = TEMPLATED_PAGE_IDS[0];
  assert.ok(templatePage !== undefined, "ต้องมีหน้าตัวอย่างที่มีเทมเพลตอย่างน้อย 1 หน้า");
  const template = buildBlockTemplate(templatePage);
  assert.ok(template !== null, `${templatePage}: ต้องสร้างเทมเพลตได้`);
  const document = { ...template, page: SCHEDULE_TEST_PAGE };

  try {
    await saveDraft(SCHEDULE_TEST_PAGE, document, SCHEDULE_TEST_ACTOR);
    assert.equal(await readPublishSchedule(SCHEDULE_TEST_PAGE), null, "ยังไม่ตั้งกำหนด = ต้องเป็น null");

    /* ── ตั้งกำหนดในอดีต (จำลองว่าเวลาผ่านมาแล้ว) ── */
    await setPublishSchedule(SCHEDULE_TEST_PAGE, past.toISOString(), SCHEDULE_TEST_ACTOR);
    const stored = await readPublishSchedule(SCHEDULE_TEST_PAGE);
    assert.ok(stored !== null, "ตั้งกำหนดแล้วต้องอ่านกลับได้");
    assert.equal(stored?.at, past.toISOString(), "เวลาที่อ่านกลับต้องตรง (UTC)");
    assert.equal(stored?.by, SCHEDULE_TEST_ACTOR, "ต้องรู้ว่าใครตั้งกำหนด");

    const due = await listDueSchedules(now.toISOString());
    assert.equal(due.filter((row) => row.page === SCHEDULE_TEST_PAGE).length, 1, "ต้องเห็นงานที่ครบกำหนด");

    const overview = await scheduledPublishOverview({ now });
    assert.ok(overview !== null, "การ์ดหน้าภาพรวมต้องอ่านได้");
    assert.ok((overview?.dueCount ?? 0) >= 1, "การ์ดต้องนับงานที่ครบกำหนด");
    assert.ok((overview?.upcoming ?? []).some((row) => row.page === SCHEDULE_TEST_PAGE), "ต้องมีหน้านี้ในรายการที่ตั้งไว้");

    /* ── เผยแพร่ตามกำหนด: ต้องเกิดจริงครั้งเดียว ── */
    const report = await publishDueScheduled({ now, actorEmail: SCHEDULE_TEST_ACTOR });
    assert.ok(report !== null, "ตัวเผยแพร่ต้องทำงานได้");
    const publishedItem = report?.published.find((item) => item.page === SCHEDULE_TEST_PAGE);
    assert.ok(publishedItem !== undefined, "ต้องเผยแพร่หน้านี้");
    assert.ok((publishedItem?.revision ?? 0) >= 1, "ต้องได้เลขรุ่น");

    assert.equal(await readPublishSchedule(SCHEDULE_TEST_PAGE), null, "เผยแพร่แล้วต้องล้างกำหนดเวลา");
    const draftRow = await loadDocumentRow(SCHEDULE_TEST_PAGE, "draft");
    const liveRow = await loadDocumentRow(SCHEDULE_TEST_PAGE, "published");
    assert.ok(draftRow !== null && liveRow !== null, "ต้องมีทั้งฉบับร่างและฉบับเผยแพร่");
    assert.equal(JSON.stringify(liveRow?.raw), JSON.stringify(draftRow?.raw), "ฉบับเผยแพร่ต้องเป็นสำเนาของฉบับร่าง");
    assert.equal(
      await countWhere("page_document_revision where page = $1", [SCHEDULE_TEST_PAGE]),
      1,
      "ต้องมีประวัติการเผยแพร่ 1 รุ่น",
    );
    assert.equal(
      await countWhere("audit_log where target = $1 and action = 'publish-scheduled'", [SCHEDULE_TEST_PAGE]),
      1,
      "ต้องมีร่องรอย publish-scheduled ใน audit log",
    );

    /*
      ⚠️ บทเรียนจากการยิงจริง: Postgres `returning` คืนค่า "หลัง" update
      ⇒ ถ้าลืมอ่านค่าเดิมของ `scheduled_by` ก่อนล้าง ประวัติ/audit จะไม่รู้ว่าใครตั้งกำหนด (กลายเป็น fallback)
    */
    assert.equal(liveRow?.updatedBy, SCHEDULE_TEST_ACTOR, "ผู้ทำรายการในประวัติต้องเป็นคนที่ตั้งกำหนด (ไม่ใช่ fallback)");
    const { rows: scheduleAudit } = await pool.query<{ readonly detail: string | null }>(
      "select detail from audit_log where target = $1 and action = 'publish-scheduled'",
      [SCHEDULE_TEST_PAGE],
    );
    assert.ok((scheduleAudit[0]?.detail ?? "").includes(SCHEDULE_TEST_ACTOR), "audit ต้องบอกว่าใครเป็นคนตั้งกำหนด");

    /* ── รันซ้ำ = ไม่ทำอะไร (idempotent) ── */
    const second = await publishDueScheduled({ now, actorEmail: SCHEDULE_TEST_ACTOR });
    assert.equal(second?.published.length ?? -1, 0, "รันซ้ำต้องไม่เผยแพร่ซ้ำ");
    assert.equal(
      await countWhere("page_document_revision where page = $1", [SCHEDULE_TEST_PAGE]),
      1,
      "รันซ้ำต้องไม่เพิ่มประวัติ",
    );

    /* ── กำหนดในอนาคต = ยังไม่ถูกแตะ ── */
    await setPublishSchedule(SCHEDULE_TEST_PAGE, future.toISOString(), SCHEDULE_TEST_ACTOR);
    const early = await publishDueScheduled({ now, actorEmail: SCHEDULE_TEST_ACTOR });
    assert.equal(early?.published.length ?? -1, 0, "ยังไม่ถึงกำหนด = ต้องไม่เผยแพร่");
    assert.ok((await readPublishSchedule(SCHEDULE_TEST_PAGE)) !== null, "กำหนดในอนาคตต้องยังอยู่");

    /* ── claim แย่งกัน: ครั้งแรกได้ ครั้งที่สองไม่ได้ ── */
    assert.ok(
      (await publishDuePage(SCHEDULE_TEST_PAGE, future.toISOString(), "system", "check:db")) !== null,
      "ครบกำหนดแล้ว claim ต้องได้",
    );
    assert.equal(
      await publishDuePage(SCHEDULE_TEST_PAGE, future.toISOString(), "system", "check:db"),
      null,
      "claim ซ้ำต้องไม่ได้ (กันเผยแพร่ซ้ำ)",
    );

    /* ── กดเผยแพร่เอง = ล้างกำหนดเวลาเดิมด้วย ── */
    await setPublishSchedule(SCHEDULE_TEST_PAGE, future.toISOString(), SCHEDULE_TEST_ACTOR);
    await publishDraft(SCHEDULE_TEST_PAGE, SCHEDULE_TEST_ACTOR, "check:db", { requireBlocks: true });
    assert.equal(await readPublishSchedule(SCHEDULE_TEST_PAGE), null, "กดเผยแพร่เองต้องล้างกำหนดเวลาเดิม");

    done("ตั้งเวลาเผยแพร่: ครบกำหนด → เผยแพร่ครั้งเดียว → ล้างกำหนด", "idempotent · claim แย่งกัน · audit");
  } finally {
    await cleanup();
    assert.equal(await countWhere("page_document where page = $1", [SCHEDULE_TEST_PAGE]), 0, "ต้องไม่เหลือแถวทดสอบ");
    assert.equal(
      await countWhere("page_document_revision where page = $1", [SCHEDULE_TEST_PAGE]),
      0,
      "ต้องไม่เหลือประวัติทดสอบ (ไม่งั้นรอบถัดไปนับปน)",
    );
    assert.equal(await countWhere("audit_log where target = $1", [SCHEDULE_TEST_PAGE]), 0, "ต้องไม่เหลือร่องรอยทดสอบ");
  }
}

/**
 * 18) สินค้าที่นำเข้าจากเว็บเดิม (S3 ส่วนที่ 3 · รอบที่ 103) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ว่าชั้นข้อมูลสินค้าครบวงจร: เขียนหมวด → เขียนสินค้า + ส่วนผสม → อ่านกลับ (ลำดับ/พาธภาพถูก)
 * → นับต่อหมวด → **ภาพของสินค้าถูก `findMediaUsage` เห็น** (กันผู้ดูแลกดลบภาพที่สินค้ายังใช้)
 * → เขียนซ้ำ/แทนที่ส่วนผสม = ผลเท่าเดิม (idempotent) → ลบแล้วต้องไม่เหลืออะไร
 */
const PRODUCT_CHECK_CATEGORY = "check-db-products";
const PRODUCT_CHECK_ID = "p999999";
/* สินค้าตัวที่ 2 ในหมวดเดียวกัน — พิสูจน์ว่า "สินค้าแนะนำหลายตัวต่อหมวด" ทำงานจริง (บั๊ก 2026-11-12) */
const PRODUCT_CHECK_SECOND_ID = "p999990";
const PRODUCT_CHECK_ACTOR = "check-db-products@example.invalid";

/* 24) หลังบ้านสินค้า (รอบที่ 134) — ประกาศไว้ตรงนี้เพราะ `main()` ถูกเรียกก่อนนิยามฟังก์ชันส่วนท้าย */
const PRODUCT_ADMIN_CHECK_CATEGORY = "check-db-products-admin";
const PRODUCT_ADMIN_CHECK_ID = "p999998";
const PRODUCT_ADMIN_CHECK_ACTOR = "check-db-products-admin@example.invalid";

async function checkProductCatalog(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  const productInput: ProductInput = {
    id: PRODUCT_CHECK_ID,
    categoryId: PRODUCT_CHECK_CATEGORY,
    sourceId: "999999",
    sourceUrl: "/th/pages/999999-check",
    nameTh: "สินค้าทดสอบ (ด่านตรวจ)",
    nameEn: "Check-db product",
    groupTh: "กลุ่มทดสอบ",
    groupEn: "Check group",
    taglineTh: "คำโปรยจากด่านตรวจ",
    taglineEn: "",
    detailsTh: "รายละเอียดจากด่านตรวจ",
    allergensTh: "ไม่มี",
    netWeightTh: "60 กรัม",
    fdaNumber: "73-1-30323-2-0000",
    packagingTh: "กล่อง 30 ซอง",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder: 3,
  };

  try {
    await insertMedia({
      id: mediaId,
      filename: "check-db-product.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "สินค้าทดสอบ",
      altEn: "Check product",
      createdBy: PRODUCT_CHECK_ACTOR,
    });

    await upsertProductCategory(
      { id: PRODUCT_CHECK_CATEGORY, sourceId: "999999", nameTh: "", nameEn: "", descriptionTh: "คำอธิบายหมวดทดสอบ", descriptionEn: "" },
      PRODUCT_CHECK_ACTOR,
      null,
    );
    await upsertProduct(productInput, PRODUCT_CHECK_ACTOR, mediaId);
    await replaceProductIngredients(PRODUCT_CHECK_ID, [
      { nameTh: "แป้งสาลี", nameEn: "Wheat Flour", percentText: "53.00%" },
      { nameTh: "น้ำมันปาล์ม", nameEn: "Palm Oil", percentText: "16.00%" },
    ]);

    const items = await listProductsByCategory(PRODUCT_CHECK_CATEGORY);
    assert.equal(items.length, 1, "ต้องอ่านสินค้าในหมวดได้");
    const first = items[0];
    assert.ok(first !== undefined, "ต้องมีสินค้า 1 รายการ");
    assert.equal(first.id, PRODUCT_CHECK_ID);
    assert.equal(first.imagePath, `/media/${mediaId}`, "ภาพต้องถูกส่งเป็นพาธ /media/<id> (มติ D9)");
    assert.equal(first.imageWidth, 1, "ต้องอ่านขนาดภาพจากตาราง media ได้");
    assert.equal(first.netWeightTh, "60 กรัม");
    assert.deepEqual(
      first.ingredients.map((entry) => entry.nameTh),
      ["แป้งสาลี", "น้ำมันปาล์ม"],
      "ส่วนผสมต้องเรียงตามที่บันทึก",
    );

    const counts = await countProductsByCategory();
    assert.equal(counts[PRODUCT_CHECK_CATEGORY], 1, "นับสินค้าต่อหมวดได้");

    /*
      ตัวอ่านที่ "หน้าแรก" ใช้ (รอบที่ 108) — ต้องได้หมวด + จำนวน + ภาพ และสินค้าเด่น 1 ตัวต่อหมวด
      ⚠️ จุดสำคัญ: DB คืน `product_category.id` = slug ⇒ หน้าแรกต้องจับคู่กับ CATALOG_ITEMS ด้วย slug
         (ถ้าจับคู่ผิดคีย์ จำนวน/คำอธิบาย/ภาพจะไม่ขึ้นสักหมวด — เคยพลาดจริงและเทสต์จับได้)
    */
    const categoryCards = await listProductCategoryCards();
    const tempCard = categoryCards.find((card) => card.id === PRODUCT_CHECK_CATEGORY);
    assert.ok(tempCard !== undefined, "ต้องเห็นหมวดทดสอบในการ์ดหมวดของหน้าแรก");
    assert.equal(tempCard.productCount, 1, "การ์ดหมวดต้องบอกจำนวนสินค้าจริง");
    assert.equal(tempCard.descriptionTh, "คำอธิบายหมวดทดสอบ", "การ์ดหมวดต้องได้คำอธิบายจริง");

    const highlights = await listProductHighlights();
    const tempHighlight = highlights.find((row) => row.categoryId === PRODUCT_CHECK_CATEGORY);
    assert.ok(tempHighlight !== undefined, "สินค้าเด่นของหมวดทดสอบต้องถูกเลือก (1 ตัวต่อหมวด)");
    assert.equal(tempHighlight.id, PRODUCT_CHECK_ID);
    assert.equal(tempHighlight.imagePath, `/media/${mediaId}`, "สินค้าเด่นต้องมีภาพ (พาธ /media/<id>)");
    assert.equal(
      highlights.filter((row) => row.categoryId === PRODUCT_CHECK_CATEGORY).length,
      1,
      "ต้องได้หมวดละ 1 ตัวเท่านั้น",
    );

    /*
      ★ 2026-11-12 — บั๊กจริง: ตั้ง "สินค้าแนะนำ 2–3 ตัวต่อหมวด" แล้วหน้าเว็บยังขึ้น 1
      ต้นเหตุคือตัวอ่านของบล็อกเคยใช้ `distinct on (category_id)` ⇒ พิสูจน์กับ DB จริงว่าตัวอ่านใหม่
      คืน **หลายตัวต่อหมวด** และวิวตัดตามจำนวนที่ตั้งได้จริง
    */
    await upsertProduct(
      {
        ...productInput,
        id: PRODUCT_CHECK_SECOND_ID,
        sourceId: "999990",
        sourceUrl: "/th/pages/999990-check",
        nameTh: "สินค้าทดสอบตัวที่ 2 (ด่านตรวจ)",
        nameEn: "Check-db product 2",
        sortOrder: 4,
      },
      PRODUCT_CHECK_ACTOR,
      mediaId,
    );
    const candidates = await listProductShowcaseCandidates();
    const tempCandidates = candidates.filter((row) => row.categoryId === PRODUCT_CHECK_CATEGORY);
    assert.deepEqual(
      tempCandidates.map((row) => row.id),
      [PRODUCT_CHECK_ID, PRODUCT_CHECK_SECOND_ID],
      "ตัวเลือกสินค้าแนะนำต้องคืนหลายตัวต่อหมวด เรียงตาม sort_order",
    );
    const twoPerCategory = productShowcaseView(
      categoryCards,
      candidates,
      { categoryIds: [PRODUCT_CHECK_CATEGORY], featuredPerCategory: 2 },
      "th",
    );
    assert.deepEqual(
      twoPerCategory.featured.map((row) => row.id),
      [PRODUCT_CHECK_ID, PRODUCT_CHECK_SECOND_ID],
      "ตั้ง 2 ตัวต่อหมวดต้องได้ 2 ตัวจริง (ไม่ถูกตัดเหลือ 1)",
    );
    await deleteProduct(PRODUCT_CHECK_SECOND_ID);

    const usage = await findMediaUsage(mediaId);
    assert.ok(
      usage.some((entry) => entry.kind === "product" && entry.target === `product:${PRODUCT_CHECK_ID}`),
      "findMediaUsage ต้องเห็นภาพที่สินค้าใช้ (ไม่งั้นผู้ดูแลลบภาพที่ยังใช้ได้)",
    );

    /* เขียนซ้ำ = แถวเดิม (idempotent) · แทนที่ส่วนผสม = เหลือชุดใหม่เท่านั้น */
    await upsertProduct(productInput, PRODUCT_CHECK_ACTOR, mediaId);
    assert.equal(await countWhere("product where id = $1", [PRODUCT_CHECK_ID]), 1, "นำเข้าซ้ำต้องไม่สร้างแถวใหม่");
    await replaceProductIngredients(PRODUCT_CHECK_ID, [{ nameTh: "เกลือ", nameEn: "Salt", percentText: "" }]);
    const replaced = await listProductsByCategory(PRODUCT_CHECK_CATEGORY);
    assert.deepEqual(
      replaced[0]?.ingredients.map((entry) => entry.nameTh),
      ["เกลือ"],
      "แทนที่ส่วนผสมแล้วต้องเหลือชุดใหม่เท่านั้น",
    );

    done("สินค้าจากเว็บเดิม: หมวด → สินค้า + ส่วนผสม → อ่านกลับ → ภาพถูกใช้ที่ไหน → ลบ", "พาธภาพ · ลำดับส่วนผสม · idempotent");
  } finally {
    await deleteProduct(PRODUCT_CHECK_ID);
    await deleteProduct(PRODUCT_CHECK_SECOND_ID);
    assert.equal(
      await countWhere("product_ingredient where product_id = $1", [PRODUCT_CHECK_ID]),
      0,
      "ส่วนผสมต้องถูกลบตามสินค้า (cascade)",
    );
    await deleteProductCategory(PRODUCT_CHECK_CATEGORY);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(await countWhere("product where category_id = $1", [PRODUCT_CHECK_CATEGORY]), 0, "ต้องไม่เหลือสินค้าทดสอบ");
    assert.equal(await countWhere("product_category where id = $1", [PRODUCT_CHECK_CATEGORY]), 0, "ต้องไม่เหลือหมวดทดสอบ");
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "ต้องไม่เหลือภาพทดสอบ");
  }
}

/**
 * 19) เมนูอาหาร (วิดีโอ) ที่นำเข้าจากเว็บเดิม (S3 ส่วนที่ 4 · รอบที่ 104) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ว่าชั้นข้อมูลเมนูครบวงจร: เขียนเมนู (พร้อมภาพปก) → อ่านกลับ (พาธภาพ/วันที่/วีดีโอถูก)
 * → **ภาพปกถูก `findMediaUsage` เห็น** (กันผู้ดูแลกดลบภาพที่เมนูยังใช้) → เขียนซ้ำ = แถวเดิม → ลบแล้วไม่เหลือ
 */
const RECIPE_CHECK_ID = "r999999";
const RECIPE_CHECK_SOURCE_ID = "999999";
/* 25) หลังบ้านเมนูอาหาร (รอบที่ 135) — ประกาศก่อน `await main()` (ไม่งั้น TDZ) */
const RECIPE_ADMIN_CHECK_ACTOR = "check-db-recipes-admin@example.invalid";
const RECIPE_CHECK_ACTOR = "check-db-recipes@example.invalid";

/* 26) ถังขยะ + ลบถาวร (รอบที่ 139) — ประกาศก่อน `await main()` (ไม่งั้น TDZ) */
const TRASH_CHECK_ACTOR = "check-db-trash-forever@example.invalid";
const TRASH_CHECK_PRODUCT_ID = "p999997";

/* 27) นำเข้าสินค้าซ้ำต้องไม่ทับงานคน (รอบที่ 140) — ประกาศก่อน `await main()` (ไม่งั้น TDZ) */
const IMPORT_GUARD_CHECK_ID = "p999996";

/* 28) นำเข้าเมนู/ข่าวซ้ำต้องไม่ทับงานคน (รอบที่ 142) — ประกาศก่อน `await main()` (ไม่งั้น TDZ) */
const IMPORT_GUARD_RECIPE_ID = "r999995";
const REVISION_CHECK_ID = "p999993";
const REVISION_CHECK_ACTOR = "check-db-revision@example.invalid";
const IMPORT_GUARD_NEWS_ID = "n999994";
const IMPORT_GUARD_IMPORT_ACTOR = "import:waiwai.co.th";
const IMPORT_GUARD_HUMAN_ACTOR = "check-db-human-editor@example.invalid";

async function checkRecipeVideos(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  const recipeInput = {
    id: recipeIdOfSourceId(RECIPE_CHECK_SOURCE_ID),
    sourceId: RECIPE_CHECK_SOURCE_ID,
    sourceUrl: `/th/articles/${RECIPE_CHECK_SOURCE_ID}-check`,
    titleTh: "เมนูทดสอบ (ด่านตรวจ)",
    titleEn: "",
    videoId: "6XkLdl6C_Xo",
    publishedOn: "2018-10-09",
    sortOrder: 99,
  };

  try {
    assert.equal(recipeInput.id, RECIPE_CHECK_ID, "id ของเมนูต้องมาจาก source id (r<source>)");

    await insertMedia({
      id: mediaId,
      filename: "check-db-recipe.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "เมนูทดสอบ",
      altEn: "Check recipe",
      createdBy: RECIPE_CHECK_ACTOR,
    });

    await upsertRecipe(recipeInput, RECIPE_CHECK_ACTOR, mediaId);

    const items = await listRecipes();
    const found = items.find((entry) => entry.id === RECIPE_CHECK_ID);
    assert.ok(found !== undefined, "ต้องอ่านเมนูที่เพิ่งเขียนได้");
    assert.equal(found.coverPath, `/media/${mediaId}`, "ภาพปกต้องถูกส่งเป็นพาธ /media/<id> (มติ D9)");
    assert.equal(found.coverWidth, 1, "ต้องอ่านขนาดภาพปกจากตาราง media ได้");
    assert.equal(found.videoId, "6XkLdl6C_Xo");
    assert.equal(found.publishedOn, "2018-10-09", "วันที่ต้องเป็นสตริง ISO ไม่ถูกเลื่อนเขตเวลา");
    assert.equal(found.sortOrder, 99);

    const usage = await findMediaUsage(mediaId);
    assert.ok(
      usage.some((entry) => entry.kind === "recipe" && entry.target === `recipe:${RECIPE_CHECK_ID}`),
      "findMediaUsage ต้องเห็นภาพปกที่เมนูใช้ (ไม่งั้นผู้ดูแลลบภาพที่ยังใช้ได้)",
    );

    await upsertRecipe(recipeInput, RECIPE_CHECK_ACTOR, mediaId);
    assert.equal(await countWhere("recipe where id = $1", [RECIPE_CHECK_ID]), 1, "นำเข้าซ้ำต้องไม่สร้างแถวใหม่");

    /* อัปเดตได้: เปลี่ยนชื่อ + วันที่ ต้องทับของเดิม (ไม่เพิ่มแถว) */
    await upsertRecipe({ ...recipeInput, titleTh: "เมนูทดสอบ (แก้แล้ว)", publishedOn: "2024-08-24" }, RECIPE_CHECK_ACTOR, mediaId);
    const updated = (await listRecipes()).find((entry) => entry.id === RECIPE_CHECK_ID);
    assert.equal(updated?.titleTh, "เมนูทดสอบ (แก้แล้ว)");
    assert.equal(updated?.publishedOn, "2024-08-24");

    done("เมนูอาหาร (วิดีโอ) จากเว็บเดิม: เขียน → อ่านกลับ → ภาพถูกใช้ที่ไหน → ลบ", "พาธภาพ · วันที่ ISO · idempotent");
  } finally {
    await deleteRecipe(RECIPE_CHECK_ID);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(await countWhere("recipe where id = $1", [RECIPE_CHECK_ID]), 0, "ต้องไม่เหลือเมนูทดสอบ");
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "ต้องไม่เหลือภาพทดสอบ");
  }
}

/**
 * 20) ข่าวสาร & กิจกรรม (หน้า /news · รอบที่ 105) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ว่าชั้นข้อมูลข่าวครบวงจร: เขียนข่าว (เนื้อหาเป็นบล็อก + ภาพปก + รูปในเนื้อหา) → อ่านกลับ
 * (**เวลาที่อ่านได้ต้องเป็น "เวลาไทย" ค่าเดิมเป๊ะ** — กันบั๊กเขตเวลาตอนย้ายเซิร์ฟเวอร์)
 * → นับจำนวน/ดึงหน้าที่ 1 ได้ → **ทั้งภาพปกและรูปในเนื้อหาถูก `findMediaUsage` เห็น** → เขียนซ้ำ = แถวเดิม → ลบไม่เหลือ
 */
const NEWS_CHECK_SOURCE_ID = "999999";
const NEWS_CHECK_ID = newsIdOfSourceId(NEWS_CHECK_SOURCE_ID);
const NEWS_CHECK_ACTOR = "check-db-news@example.invalid";

async function checkNews(): Promise<void> {
  const coverId = newMediaId();
  const bodyImageId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  const input: NewsInput = {
    id: NEWS_CHECK_ID,
    sourceId: NEWS_CHECK_SOURCE_ID,
    sourceUrl: `/th/news/${NEWS_CHECK_SOURCE_ID}-check`,
    titleTh: "ข่าวทดสอบ (ด่านตรวจ)",
    titleEn: "",
    excerptTh: "คำโปรยทดสอบ",
    excerptEn: "",
    publishedLocal: "2026-12-31T09:45",
    publishedLabel: "31 ธันวาคม 2026 09:45",
  };

  const body = [
    { type: "paragraph", text: "ย่อหน้าแรกของข่าวทดสอบ" },
    { type: "heading", text: "หัวข้อย่อย" },
    { type: "image", mediaId: bodyImageId, alt: "ข่าวทดสอบ — ภาพที่ 1" },
    { type: "paragraph", text: "ย่อหน้าปิดท้าย" },
  ] as const;

  try {
    for (const [id, filename] of [
      [coverId, "check-db-news-cover.png"],
      [bodyImageId, "check-db-news-body.png"],
    ] as const) {
      await insertMedia({
        id,
        filename,
        mime: "image/png",
        sizeBytes: png.length,
        width: 1,
        height: 1,
        data: png,
        altTh: "ข่าวทดสอบ",
        altEn: "Check news",
        createdBy: NEWS_CHECK_ACTOR,
      });
    }

    await upsertNews(input, NEWS_CHECK_ACTOR, coverId, body);

    const loaded = await loadNewsBySourceId(NEWS_CHECK_SOURCE_ID);
    assert.ok(loaded !== null, "ต้องอ่านข่าวจาก source id ได้");
    assert.equal(loaded.titleTh, "ข่าวทดสอบ (ด่านตรวจ)");
    assert.equal(loaded.coverPath, `/media/${coverId}`, "ภาพปกต้องเป็นพาธ /media/<id> (มติ D9)");
    assert.equal(loaded.coverWidth, 1, "ต้องอ่านขนาดภาพปกจากตาราง media ได้");
    assert.equal(
      loaded.publishedLocal,
      "2026-12-31T09:45",
      "วันที่ต้องกลับมาเป็นเวลาไทยค่าเดิม (ห้ามเลื่อนเขตเวลา)",
    );
    assert.deepEqual(
      loaded.body.map((block) => block.type),
      ["paragraph", "heading", "image", "paragraph"],
      "บล็อกต้องเรียงตามที่บันทึก",
    );

    assert.ok((await countNews()) >= 1, "นับจำนวนข่าวได้");

    /* ลำดับบนหน้าข่าว (รอบที่ 155): `sort_order` ที่จัดจากหลังบ้านมาก่อน แล้วค่อยถอยไปใช้วันที่
       ⇒ ข่าวทดสอบต้องถูกจัดให้อยู่หัวแถวอย่างชัดเจน (ตั้ง sort_order = ค่าต่ำสุด - 1)
          เพื่อไม่ให้ผลขึ้นกับว่ามีคนจัดลำดับข่าวไว้ก่อนหรือไม่ */
    const minOrder = await getPool().query<{ min: number | null }>("select min(sort_order) as min from news");
    const headOrder = (minOrder.rows[0]?.min ?? 0) - 1;
    await getPool().query("update news set sort_order = $2 where id = $1", [NEWS_CHECK_ID, headOrder]);

    const firstPage = await listNews(3, 0);
    assert.equal(firstPage[0]?.id, NEWS_CHECK_ID, "ข่าวที่ถูกจัดลำดับไว้หัวแถวต้องมาก่อน");

    const coverUsage = await findMediaUsage(coverId);
    assert.ok(
      coverUsage.some((entry) => entry.kind === "news" && entry.target === `news:${NEWS_CHECK_ID}`),
      "findMediaUsage ต้องเห็นภาพปกของข่าว",
    );
    const bodyUsage = await findMediaUsage(bodyImageId);
    assert.ok(
      bodyUsage.some((entry) => entry.kind === "news" && entry.target === `news:${NEWS_CHECK_ID}`),
      "findMediaUsage ต้องเห็นรูปในเนื้อหาข่าว (ค้นด้วย JSONB @>)",
    );

    /* เขียนซ้ำ = แถวเดิม · แก้หัวข้อ = ทับของเดิม */
    await upsertNews(input, NEWS_CHECK_ACTOR, coverId, body);
    assert.equal(await countWhere("news where id = $1", [NEWS_CHECK_ID]), 1, "นำเข้าซ้ำต้องไม่สร้างแถวใหม่");
    await upsertNews({ ...input, titleTh: "ข่าวทดสอบ (แก้แล้ว)" }, NEWS_CHECK_ACTOR, null, body);
    const updated = await loadNewsBySourceId(NEWS_CHECK_SOURCE_ID);
    assert.equal(updated?.titleTh, "ข่าวทดสอบ (แก้แล้ว)");
    assert.equal(updated?.coverPath, `/media/${coverId}`, "ส่ง cover = null ต้องไม่ลบภาพเดิม (coalesce)");

    done("ข่าวสาร & กิจกรรม: เขียน → อ่านกลับ → ภาพถูกใช้ที่ไหน → ลบ", "บล็อกเนื้อหา · เวลาไทย · JSONB usage");
  } finally {
    await deleteNews(NEWS_CHECK_ID);
    await getPool().query("delete from media where id = any($1::text[])", [[coverId, bodyImageId]]);

    assert.equal(await countWhere("news where id = $1", [NEWS_CHECK_ID]), 0, "ต้องไม่เหลือข่าวทดสอบ");
    assert.equal(await countWhere("media where id = any($1::text[])", [[coverId, bodyImageId]]), 0, "ต้องไม่เหลือภาพทดสอบ");
  }
}

/** อ่านสวิตช์ตรงจากตาราง (ใช้ยืนยันว่าปิดจริงหลังทดสอบ) */
async function loadPageLiveFlag(page: string): Promise<boolean> {
  const { rows } = await getPool().query<{ readonly is_live: boolean | null }>(
    "select is_live from page_document where page = $1 and status = 'published'",
    [page],
  );
  return rows[0]?.is_live === true;
}

/* ⚠️ ค่าคงที่ของวงจร 30–31 ต้องประกาศ **ก่อน** `await main()` (ไม่งั้น TDZ) — บทเรียนเดียวกับวงจร 24–28 */
const NOTICE_CHECK_ACTOR = "check-db-notice@example.invalid";
const REORDER_CHECK_CATEGORY = "check-db-reorder";
const REORDER_CHECK_ACTOR = "check-db-reorder@example.invalid";
const REORDER_CHECK_IDS = ["p999990", "p999991", "p999992", "p999993"] as const;
/** แถวสุดท้ายที่ "จงใจไม่ส่ง" ให้ reorderRows ⇒ ต้องไม่ถูกแตะ */
const REORDER_CHECK_UNTOUCHED_ID = "p999993";
/* ⚠️ ค่าคงที่ของวงจร 38 (หมวดสินค้า) ก็ต้องอยู่ก่อน `await main()` เหมือนกัน (บทเรียน TDZ รอบ 78) */
const CATEGORY_CHECK_ID = "check-db-category";
const CATEGORY_CHECK_ACTOR = "check-db-category@example.invalid";
const CATEGORY_PRESET_CHECK_NAME = "check-db-category-preset";
/* ⚠️ ค่าคงที่ของวงจร 39 (ประกาศรับสมัครงาน) — ต้องอยู่ก่อน `await main()` เช่นกัน (บทเรียน TDZ) */
const JOB_CHECK_ID = "check-db-job";
const JOB_CHECK_ID_2 = "check-db-job-2";
const JOB_CHECK_BATCH_IDS = ["check-db-job-batch-1", "check-db-job-batch-2"] as const;
const JOB_CHECK_BULK_IDS = ["check-db-job-bulk-draft", "check-db-job-bulk-published", "check-db-job-bulk-trash"] as const;
const JOB_CHECK_ACTOR = "check-db-job@example.invalid";
const JOB_CHECK_IMPORTER = "check-db-job-import";
const JOB_CHECK_BULK_ACTOR = "check-db-job-bulk@example.invalid";
/* ⚠️ ค่าคงที่ของวงจร 40 (ที่อยู่หมวด + ลบหมวดว่าง · มติ D30 · รอบ 280) — ก่อน `await main()` เช่นกัน */
const SLUG_CHECK_ID = "check-db-slug";
const SLUG_CHECK_OLD = "check-db-slug-old";
const SLUG_CHECK_NEW = "check-db-slug-new";
const SLUG_CHECK_PRODUCT = "p999997";
const SLUG_CHECK_ACTOR = "check-db-slug@example.invalid";
/* ⚠️ ค่าคงที่ของวงจร 41 (หน้าตัวสร้างของหมวดใหม่ · รอบ 281) — ก่อน `await main()` เช่นกัน (TDZ) */
const BUILDER_CHECK_ID = "check-db-builder-page";
const BUILDER_CHECK_ACTOR = "check-db-builder-page@example.invalid";
/* ⚠️ ค่าคงที่ของวงจร 42 (ชื่อหน้า = ชื่อหมวด + กันขึ้นเมนู · รอบ 286) */
const PAGE_SYNC_CHECK_ID = "check-db-page-sync";
const PAGE_SYNC_CHECK_ACTOR = "check-db-page-sync@example.invalid";

await main();

/**
 * 21) หลังบ้านข่าว (รอบที่ 123): สร้าง (ฉบับร่าง) → ยืนยันว่า **ยังไม่ขึ้นเว็บ** → เผยแพร่ → ขึ้นเว็บจริง →
 *     ย้ายเข้าถังขยะ → หายจากเว็บแต่ยังกู้คืนได้ → ค้นหาในหลังบ้านเจอ → ลบถาวร
 *
 * ทำไมต้องมีรอบนี้: ตรรกะ "ร่าง/ถังขยะ" อยู่ที่ SQL ใน `lib/news/repository.ts`
 * ⇒ ถ้าลืมกรองที่ใดที่หนึ่งใน 4 คำสั่งอ่านฝั่งเว็บ ข่าวที่ยังไม่พร้อมจะหลุดขึ้นเว็บทันที (ผิดทั้ง SEO และความน่าเชื่อถือ)
 */
async function checkNewsAdmin(): Promise<void> {
  const created: string[] = [];

  try {
    const id = await createNewsForAdmin(
      {
        titleTh: "ข่าวทดสอบหลังบ้าน (ด่านตรวจ)",
        titleEn: "Admin news check",
        excerptTh: "คำโปรยทดสอบหลังบ้าน",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-01T10:30",
        status: "draft",
        body: [
          { type: "paragraph", text: "ย่อหน้าแรกจากหลังบ้าน" },
          { type: "heading", text: "หัวข้อย่อย" },
        ],
      },
      NEWS_CHECK_ACTOR,
    );
    created.push(id);

    const sourceId = id.startsWith("n") ? id.slice(1) : id;
    assert.ok(/^\d{3,}$/.test(sourceId), "id ที่สร้างจากหลังบ้านต้องมี source_id เป็นตัวเลข (ใช้เป็นพาธ /news/<source_id>)");

    const draft = await loadNewsForAdmin(id);
    assert.ok(draft !== null, "หลังบ้านต้องอ่านข่าวที่สร้างเองได้");
    assert.equal(draft.status, "draft", "ค่าเริ่มต้นของงานที่ยังไม่พร้อมต้องเป็นฉบับร่าง");
    assert.equal(draft.trashed, false);
    assert.equal(draft.body.length, 2, "เนื้อหาต้องถูกเก็บเป็นบล็อกตามที่ส่งไป");

    /* ⚠️ ฉบับร่างต้อง **ไม่** ขึ้นเว็บ (ทั้งหน้ารวม หน้าข่าวรายชิ้น และรายการ static params) */
    assert.equal(await loadNewsBySourceId(sourceId), null, "ฉบับร่างต้องไม่ขึ้นเว็บ");
    assert.equal((await listNewsSourceIds()).includes(sourceId), false, "ฉบับร่างต้องไม่อยู่ในรายการ static params");

    /* เผยแพร่ ⇒ ต้อง দেখাได้จากเว็บทันที */
    await updateNewsForAdmin(
      id,
      {
        titleTh: "ข่าวทดสอบหลังบ้าน (ด่านตรวจ)",
        titleEn: "Admin news check",
        excerptTh: "คำโปรยทดสอบหลังบ้าน",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-01T10:30",
        status: "published",
        body: [
          { type: "paragraph", text: "เนื้อหาหลังเผยแพร่" },
          { type: "image", mediaId: "check-db-news-image", alt: "ภาพทดสอบหลังบ้าน" },
        ],
        seo: {
          titleTh: "SEO ข่าวทดสอบ",
          titleEn: "Admin news SEO check",
          descriptionTh: "คำอธิบาย SEO ข่าวทดสอบ",
          descriptionEn: "Admin news SEO description",
          ogImagePath: "/media/check-db-news-image",
          noindex: true,
        },
      },
      NEWS_CHECK_ACTOR,
    );
    const published = await loadNewsBySourceId(sourceId);
    assert.ok(published !== null, "เผยแพร่แล้วต้องอ่านจากเว็บได้");
    assert.equal(published.publishedLocal, "2026-06-01T10:30", "เวลาไทยต้องกลับมาค่าเดิม");
    /* SEO รายข่าว (รอบ 338): ต้องเก็บ/อ่านกลับครบทุกช่อง */
    assert.deepEqual(published.seo, {
      titleTh: "SEO ข่าวทดสอบ",
      titleEn: "Admin news SEO check",
      descriptionTh: "คำอธิบาย SEO ข่าวทดสอบ",
      descriptionEn: "Admin news SEO description",
      ogImagePath: "/media/check-db-news-image",
      noindex: true,
    });

    /* ค้นหาในหลังบ้านเจอ */
    const found = await listNewsForAdmin({ tab: "published", search: "ทดสอบหลังบ้าน", page: 1 });
    const listed = found.items.find((item) => item.id === id);
    assert.ok(listed !== undefined, "ค้นหาในหลังบ้านต้องเจอข่าวที่เพิ่งเผยแพร่");
    /*
      เคสจริง 2026-11-09: หน้า /admin/news ขึ้น “0 รูป” ทุกข่าว
      เพราะ `count(*)` ของ Postgres เป็น bigint ⇒ `pg` คืนสตริง ⇒ `countOf()` คืน 0
      ด่านนี้ต้องเทียบกับ body จริง ไม่ใช่แค่ typeof
    */
    assert.equal(listed.blockCount, 2, "blockCount ต้องตรงกับจำนวนบล็อกใน body");
    assert.equal(listed.imageCount, 1, "imageCount ต้องนับบล็อกภาพจริง (bigint cast เป็น int)");

    /* ย้ายเข้าถังขยะ ⇒ หายจากเว็บ แต่หลังบ้านยังเห็น + กู้คืนได้ */
    await setNewsTrashed(id, true, NEWS_CHECK_ACTOR);
    assert.equal(await loadNewsBySourceId(sourceId), null, "ของในถังขยะต้องไม่ขึ้นเว็บ");
    const trashed = await loadNewsForAdmin(id);
    assert.ok(trashed !== null && trashed.trashed, "หลังบ้านต้องยังเห็นของในถังขยะ");

    await setNewsTrashed(id, false, NEWS_CHECK_ACTOR);
    assert.ok((await loadNewsBySourceId(sourceId)) !== null, "กู้คืนแล้วต้องกลับขึ้นเว็บ");

    /* ⭐ ประตูลบถาวร (รอบที่ 174): ลบได้เฉพาะของในถัง — ของที่เผยแพร่อยู่ต้องลบไม่ได้ */
    assert.equal(await deleteNewsForever(id), false, "ลบถาวรข่าวที่ยังเผยแพร่อยู่ต้องไม่สำเร็จ");
    assert.ok((await loadNewsBySourceId(sourceId)) !== null, "ข่าวต้องยังขึ้นเว็บหลังลบถาวรไม่สำเร็จ");
    await setNewsTrashed(id, true, NEWS_CHECK_ACTOR);
    assert.equal(await deleteNewsForever(id), true, "ลบถาวรข่าวในถังต้องสำเร็จ");
    assert.equal(await loadNewsForAdmin(id), null, "ลบถาวรแล้วต้องไม่เหลือแถว");
    assert.equal(
      (await listNewsForAdmin({ tab: "trash", search: "", page: 1 })).items.some((item) => item.id === id),
      false,
      "ลบถาวรแล้วต้องไม่อยู่ในแท็บถังขยะ",
    );

    /* นับตามแท็บต้องสอดคล้อง */
    const counts = await adminNewsCounts();
    assert.ok(counts.all >= 0 && counts.published >= 0, "ตัวเลขบนแท็บต้องอ่านได้หลังลบถาวร");

    CHECKS.push("  ✓ หลังบ้านข่าว: ร่าง/เผยแพร่/ถังขยะ คุมการมองเห็นบนเว็บได้จริง — ลบถาวรมีประตู 'ต้องอยู่ในถัง'");
  } finally {
    for (const id of created) await deleteNews(id);
    assert.equal(
      (await listNewsForAdmin({ tab: "all", search: "ทดสอบหลังบ้าน", page: 1 })).items.length,
      0,
      "ลบข่าวทดสอบแล้วต้องไม่เหลือ",
    );
  }
}

/**
 * 22) ข่าวจริงที่นำเข้ามาทั้งหมด: ข้อความ ↔ บล็อก ต้อง **ไป-กลับไม่เพี้ยน**
 *
 * ทำไมต้องมี: หลังบ้านใช้ "ฟอร์มง่าย" (ข้อความช่องเดียว) แต่ข้อมูลเก็บเป็นบล็อก
 * ⇒ ถ้าตัวแปลงกลืน/เสียรูปอะไรกับ **ข้อมูลจริง** การตลาดกดบันทึกครั้งแรก = ข่าวเดิมเสียทันที
 * เทสต์นี้จึงไล่ข่าวทุกชิ้นในฐานข้อมูล (ปัจจุบัน 151 ชิ้น) แล้วเทียบกลับแบบเป๊ะ
 */
async function checkNewsEditorRoundTrip(): Promise<void> {
  const { rows } = await getPool().query<{ id: string; body: unknown }>(
    "select id, body from news where deleted_at is null order by id",
  );

  /*
    ⚠️ **ห้าม assert ว่าต้องมีข่าว** (แก้ 2026-10-10 · รอบที่ 260)
    เคสจริง: ด่านนี้เคยแดง **ตลอด** บน CI เพราะงาน `database` ของ CI ทำได้แค่
    migrate → seed → check:migrations → db:roles → check:db
    ส่วนข่าว/สินค้า/เมนูต้องรัน `news:import` (ต่ออินเทอร์เน็ตไปเว็บเดิม) ซึ่ง CI ไม่ได้ทำ
    ⇒ ด่านที่บังคับว่าต้องมี "ข้อมูลที่ CI ไม่มี" = แดงทุกครั้ง แล้วคนจะเลิกสนใจสีแดง (ด่านหลอก)
    ⇒ ฐานข้อมูลที่ยังไม่มีข่าว = **ข้ามอย่างเปิดเผย** (ไม่เงียบ) · เครื่องที่มีข้อมูลจริงยังตรวจครบเหมือนเดิม
  */
  if (rows.length === 0) {
    skip("ข่าวจริงทั้งชุด: ข้อความ↔บล็อก ไป-กลับไม่เพี้ยน", "ฐานข้อมูลนี้ยังไม่มีข่าว (ต้องรัน `npm run news:import`)");
    return;
  }

  const broken: string[] = [];
  for (const row of rows) {
    const original = parseNewsBody(row.body);
    const text = newsBlocksToText(original);
    const back = newsTextToBlocks(text);
    /* รอบที่ 125: ตัวแก้แบบบล็อกส่ง JSON มา ⇒ ตรวจเส้นทางนั้นด้วย (การ์ด ข้อความ/ภาพ เรียงตามเดิม) */
    const editor = newsBlocksToEditor(original);
    const editorJson = editor.map((item) =>
      item.kind === "image" ? { kind: "image", mediaId: item.mediaId, alt: item.alt } : { kind: item.kind, text: item.text },
    );
    const backFromEditor = parseNewsEditorBlocks(JSON.parse(JSON.stringify(editorJson)) as unknown);
    if (JSON.stringify(back) !== JSON.stringify(original) || JSON.stringify(backFromEditor) !== JSON.stringify(original)) {
      broken.push(row.id);
    }
  }

  assert.deepEqual(broken, [], `ข่าวที่แปลงไป-กลับแล้วไม่เหมือนเดิม (${String(broken.length)} ชิ้น): ${broken.slice(0, 5).join(", ")}`);
  CHECKS.push(`  ✓ ข่าวจริงทั้ง ${String(rows.length)} ชิ้น: ข้อความ↔บล็อก ไป-กลับไม่เพี้ยน (ปลอดภัยต่อการกดบันทึก)`);
}

/**
 * 23) บัญชีโหมด env ต้องล็อกอินได้: สร้างแถว `admin_user` ให้ (`env-admin`) → สร้างเซสชันได้จริง
 *
 * ⚠️ บั๊กจริงบนคลาวด์ (2026-10-05): `admin_session.user_id` มี FK → `admin_user(id)`
 * แต่ฐานข้อมูลที่เพิ่งย้ายขึ้นคลาวด์มี `admin_user` ว่าง ⇒ ล็อกอินไม่ผ่านทั้งที่รหัสถูก
 * (หน้า login ขึ้น "เกิดข้อผิดพลาดในระบบ") — เครื่อง dev ไม่เจอเพราะเคยมีแถวจากงาน RBAC มาก่อน
 */
async function checkEnvAdminSession(): Promise<void> {
  const email = "check-db-env@example.invalid";
  const sid = `check-db-env-${String(Date.now())}`;

  try {
    const ensured = await ensureEnvAdminUser({
      id: ENV_ADMIN_ID,
      email,
      displayName: "Check DB",
      role: "admin",
    });
    assert.ok(ensured, "ต้องสร้างแถว admin_user ให้บัญชีโหมด env ได้");

    /* ⚠️ FK: ถ้าไม่มีแถวใน admin_user การสร้างเซสชันจะล้ม (นี่คือบั๊กจริงบนคลาวด์) */
    const created = await createAdminSession({
      userId: ENV_ADMIN_ID,
      sid,
      expiresAt: new Date(Date.now() + 60_000),
      userAgent: "check-db",
    });
    assert.ok(created, "บัญชีโหมด env ต้องสร้างเซสชันได้ (ถ้าล้ม = ล็อกอินไม่ได้ทั้งระบบ)");

    const found = await findAdminSession(sid);
    assert.ok(found !== null, "ต้องอ่านเซสชันที่เพิ่งสร้างกลับได้");
    CHECKS.push("  ✓ บัญชีจาก env: สร้างแถว admin_user + เซสชันได้จริง (FK admin_session ครบ)");
  } finally {
    await getPool().query("delete from admin_session where user_agent = 'check-db'");
    /* ⚠️ ลบแถวที่สร้างเฉพาะกรณีที่เพิ่งสร้างใหม่ (ถ้ามีอยู่ก่อนแล้ว = ของเจ้าของ ห้ามแตะ) */
    await getPool().query("delete from admin_user where id = $1 and email = $2", [ENV_ADMIN_ID, email]);
  }
}

/**
 * 24) หลังบ้านสินค้า (รอบที่ 134) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ตัวอ่านของจอหลังบ้าน (การ์ด/แก้ไข/หมวด) + "โหมดเขียนภาพ" ที่ต้องแยกให้ชัด
 *   · `listProductsForAdmin` — กรองหมวด + ค้นหา ใช้คู่กันได้ และไม่คืนของที่ไม่ตรง
 *   · `loadProductForAdmin` — ทุกฟิลด์ + ส่วนผสมเรียงลำดับ + พาธภาพ `/media/<id>`
 *   · `listProductCategoriesForAdmin` — sourceId/คำอธิบาย/ภาพ/จำนวนสินค้า ครบ (ฟอร์มใช้ 4 อย่างนี้)
 *   · `imageMode "keep"` = ภาพ null ไม่ลบของเดิม (สคริปต์นำเข้า) · `"set"` = ล้างได้จริง (หลังบ้าน)
 *   · ค่า `sourceId` ว่างจากฟอร์มต้อง **ไม่** ลบ source id เดิม
 */
async function checkProductAdmin(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  const input: ProductInput = {
    id: PRODUCT_ADMIN_CHECK_ID,
    categoryId: PRODUCT_ADMIN_CHECK_CATEGORY,
    sourceId: "999998",
    sourceUrl: "",
    nameTh: "สินค้าหลังบ้าน (ด่านตรวจ)",
    nameEn: "Admin check product",
    groupTh: "กลุ่มหลังบ้าน",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "รายละเอียดหลังบ้าน",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    /* รอบที่ 141: ช่อง EN (การตลาดกรอกเอง) — ตั้งค่าไว้เพื่อพิสูจน์ว่าไป-กลับได้จริง */
    detailsEn: "Admin details EN",
    allergensEn: "Contains wheat",
    netWeightEn: "55 g",
    packagingEn: "Box of 5",
    sortOrder: 5,
  };

  const categoryInput = { id: PRODUCT_ADMIN_CHECK_CATEGORY, sourceId: "444444", nameTh: "", nameEn: "", descriptionTh: "หมวดหลังบ้าน", descriptionEn: "" };

  try {
    await insertMedia({
      id: mediaId,
      filename: "check-db-product-admin.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "สินค้าหลังบ้าน",
      altEn: "Admin product",
      createdBy: PRODUCT_ADMIN_CHECK_ACTOR,
    });

    await upsertProductCategory(categoryInput, PRODUCT_ADMIN_CHECK_ACTOR, mediaId, { imageMode: "set" });
    await upsertProduct(input, PRODUCT_ADMIN_CHECK_ACTOR, mediaId, { imageMode: "set" });
    await replaceProductIngredients(PRODUCT_ADMIN_CHECK_ID, [
      { nameTh: "ส่วนผสมหนึ่ง", nameEn: "One", percentText: "10.00%" },
      { nameTh: "ส่วนผสมสอง", nameEn: "Two", percentText: "" },
    ]);

    /* การ์ดหลังบ้าน: กรองหมวด / ค้นหา / กรอง+ค้นหาพร้อมกัน */
    const byCategory = await listProductsForAdmin({ categoryId: PRODUCT_ADMIN_CHECK_CATEGORY });
    assert.ok(
      byCategory.items.some((item) => item.id === PRODUCT_ADMIN_CHECK_ID),
      "กรองตามหมวดต้องเจอสินค้าทดสอบ",
    );
    assert.equal(byCategory.total, byCategory.items.length, "จำนวนรวมต้องตรงกับรายการที่คืน");
    assert.equal(byCategory.items[0]?.ingredientCount, 2, "การ์ดต้องบอกจำนวนส่วนผสมจริง");

    const bySearch = await listProductsForAdmin({ search: "สินค้าหลังบ้าน" });
    assert.ok(
      bySearch.items.some((item) => item.id === PRODUCT_ADMIN_CHECK_ID),
      "ค้นหาด้วยชื่อไทยต้องเจอ",
    );

    const noneFound = await listProductsForAdmin({ categoryId: PRODUCT_ADMIN_CHECK_CATEGORY, search: "ไม่ตรงแน่นอน-zzz" });
    assert.equal(noneFound.items.length, 0, "กรอง+ค้นหาพร้อมกันต้องไม่คืนของที่ไม่ตรง");

    /* จอแก้ไข: ทุกฟิลด์ + ส่วนผสมเรียงลำดับ */
    const detail = await loadProductForAdmin(PRODUCT_ADMIN_CHECK_ID);
    assert.ok(detail !== null, "ต้องโหลดสินค้าสำหรับจอแก้ได้");
    assert.equal(detail.id, PRODUCT_ADMIN_CHECK_ID);
    assert.equal(detail.sourceId, "999998", "ต้องคืน source id ให้ฟอร์มส่งกลับ (id ถูก derive จากค่านี้)");
    assert.equal(detail.imagePath, `/media/${mediaId}`, "พาธภาพต้องเป็น /media/<id> (มติ D9)");
    assert.equal(detail.detailsTh, "รายละเอียดหลังบ้าน");
    /* รอบที่ 141: ช่อง EN ต้องไป-กลับได้ (การตลาดกรอกเอง · ทีมเว็บไม่แปล) */
    assert.equal(detail.detailsEn, "Admin details EN", "รายละเอียด EN ต้องอ่านกลับได้");
    assert.equal(detail.allergensEn, "Contains wheat", "สารก่อภูมิแพ้ EN ต้องอ่านกลับได้");
    assert.equal(detail.netWeightEn, "55 g", "น้ำหนัก EN ต้องอ่านกลับได้");
    assert.equal(detail.packagingEn, "Box of 5", "บรรจุภัณฑ์ EN ต้องอ่านกลับได้");
    /* ตัวอ่านฝั่งเว็บต้องคืนค่า EN ด้วย (หน้า EN ใช้ค่านี้) */
    const publicRow = (await listProductsByCategory(PRODUCT_ADMIN_CHECK_CATEGORY)).find(
      (item) => item.id === PRODUCT_ADMIN_CHECK_ID,
    );
    assert.equal(publicRow?.detailsEn, "Admin details EN", "ตัวอ่านฝั่งเว็บต้องคืนฟิลด์ EN");
    assert.equal(publicRow?.packagingEn, "Box of 5", "ตัวอ่านฝั่งเว็บต้องคืนฟิลด์ EN ครบ");
    /* เคสจริงรอบที่ 134: หน้าจอแก้เคยส่ง sortOrder = 0 คงที่ ⇒ แก้สินค้าแล้วลำดับในหมวดหาย */
    assert.equal(detail.sortOrder, 5, "ต้องอ่านลำดับการแสดงกลับมาได้ (แก้สินค้าแล้วลำดับต้องไม่หาย)");
    assert.deepEqual(
      detail.ingredients.map((item) => item.nameTh),
      ["ส่วนผสมหนึ่ง", "ส่วนผสมสอง"],
      "ส่วนผสมต้องเรียงตามลำดับที่บันทึก",
    );

    /* ฟอร์มหมวด: ต้องได้ sourceId + คำอธิบาย + ภาพ + จำนวนสินค้า */
    const categories = await listProductCategoriesForAdmin();
    const row = categories.find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.ok(row !== undefined, "ต้องเห็นหมวดทดสอบในตัวอ่านหลังบ้าน");
    assert.equal(row.sourceId, "444444", "ต้องคืน sourceId ให้ช่องซ่อนของฟอร์ม");
    assert.equal(row.descriptionTh, "หมวดหลังบ้าน");
    assert.equal(row.imagePath, `/media/${mediaId}`);
    assert.equal(row.productCount, 1, "ต้องนับจำนวนสินค้าในหมวด");

    /* โหมด keep (ค่าตั้งต้น = สคริปต์นำเข้าต้องไม่ลบภาพที่ผู้ดูแลเลือก) */
    await upsertProductCategory({ ...categoryInput, descriptionTh: "หมวดหลังบ้าน (แก้คำอธิบาย)" }, PRODUCT_ADMIN_CHECK_ACTOR, null);
    const keptRow = (await listProductCategoriesForAdmin()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(keptRow?.imagePath, `/media/${mediaId}`, "โหมด keep: ภาพ null ต้องคงภาพเดิมไว้");
    assert.equal(keptRow?.descriptionTh, "หมวดหลังบ้าน (แก้คำอธิบาย)", "คำอธิบายต้องถูกเขียนทับได้");

    /* โหมด set (หลังบ้าน): ล้างภาพได้จริง + sourceId ว่างต้องไม่ลบ source id เดิม */
    await upsertProductCategory(
      { ...categoryInput, sourceId: "", descriptionTh: "หมวดหลังบ้าน (ล้างภาพ)" },
      PRODUCT_ADMIN_CHECK_ACTOR,
      null,
      { imageMode: "set" },
    );
    const clearedRow = (await listProductCategoriesForAdmin()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(clearedRow?.imagePath, null, "โหมด set: เลือกไม่ใช้ภาพแล้วต้องล้างได้จริง");
    assert.equal(clearedRow?.sourceId, "444444", "ส่ง sourceId ว่างมาต้องไม่ลบ source id เดิม");

    /* ── รอบที่ 254: ชื่อหมวด + โลโก้การ์ด (มติ D24) ────────────────────────────────
       หลังบ้าน (nameMode replace + logoMode set) = ค่าที่กรอกต้องชนะ */
    await upsertProductCategory(
      { ...categoryInput, nameTh: "ชื่อหมวดใหม่", nameEn: "New category name" },
      PRODUCT_ADMIN_CHECK_ACTOR,
      null,
      { nameMode: "replace", logoMediaId: mediaId, logoMode: "set" },
    );
    const namedRow = (await listProductCategoriesForAdmin()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(namedRow?.nameTh, "ชื่อหมวดใหม่", "ต้องบันทึกชื่อหมวดไทยได้");
    assert.equal(namedRow?.nameEn, "New category name", "ต้องบันทึกชื่อหมวดอังกฤษได้");
    assert.equal(namedRow?.logoPath, `/media/${mediaId}`, "ต้องผูกโลโก้การ์ดได้");
    assert.equal(namedRow?.logoWidth, 1, "ต้องอ่านขนาดโลโก้จากคลังภาพกลับมา");

    /* ตัวอ่านฝั่งเว็บต้องเห็นชื่อ/โลโก้ด้วย (หน้า /products + /products/<slug> ใช้ 2 ตัวนี้) */
    const publicCard = (await listProductCategoryCards()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(publicCard?.nameTh, "ชื่อหมวดใหม่", "การ์ดหมวดฝั่งเว็บต้องคืนชื่อจากฐานข้อมูล");
    assert.equal(publicCard?.logoPath, `/media/${mediaId}`, "การ์ดหมวดฝั่งเว็บต้องคืนโลโก้จากคลังภาพ");
    const publicDetail = await loadProductCategory(PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(publicDetail?.nameTh, "ชื่อหมวดใหม่");
    assert.equal(publicDetail?.logoPath, `/media/${mediaId}`);
    assert.equal(publicDetail?.logoHeight, 1);

    /* นำเข้าซ้ำ (ค่าเริ่มต้น keep) ต้องไม่ทับงานคน — ทั้งชื่อและโลโก้ */
    await upsertProductCategory(
      { ...categoryInput, nameTh: "ชื่อจากตัวนำเข้า", nameEn: "Importer name" },
      PRODUCT_ADMIN_CHECK_ACTOR,
      null,
    );
    const keptNames = (await listProductCategoriesForAdmin()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(keptNames?.nameTh, "ชื่อหมวดใหม่", "โหมด keep (ค่าตั้งต้น): ชื่อเดิมต้องอยู่");
    assert.equal(keptNames?.nameEn, "New category name");
    assert.equal(keptNames?.logoPath, `/media/${mediaId}`, "ไม่ส่งโลโก้มา = ต้องไม่แตะของเดิม");
    assert.equal(
      await importCategoryLogo(PRODUCT_ADMIN_CHECK_CATEGORY, mediaId, PRODUCT_ADMIN_CHECK_ACTOR),
      false,
      "importCategoryLogo ต้องเป็น fill-only ⇒ มีโลโก้อยู่แล้วไม่เขียนทับ",
    );

    /* โหมด set: ล้างโลโก้ได้จริง ⇒ หน้าเว็บถอยไปใช้ไฟล์ใน public */
    await upsertProductCategory(
      { ...categoryInput, nameTh: "ชื่อหมวดใหม่", nameEn: "New category name" },
      PRODUCT_ADMIN_CHECK_ACTOR,
      null,
      { nameMode: "replace", logoMediaId: null, logoMode: "set" },
    );
    const clearedLogo = (await listProductCategoriesForAdmin()).find((entry) => entry.id === PRODUCT_ADMIN_CHECK_CATEGORY);
    assert.equal(clearedLogo?.logoPath, null, "โหมด set: เลือกไม่ใช้โลโก้แล้วต้องล้างได้จริง");

    /* สินค้า: ล้างภาพได้ และไม่กระทบส่วนผสม */
    await upsertProduct(input, PRODUCT_ADMIN_CHECK_ACTOR, null, { imageMode: "set" });
    const clearedProduct = await loadProductForAdmin(PRODUCT_ADMIN_CHECK_ID);
    assert.equal(clearedProduct?.imagePath, null, "ล้างภาพสินค้าได้จริง");
    assert.equal(clearedProduct?.ingredients.length, 2, "ล้างภาพต้องไม่กระทบส่วนผสม");

    done("หลังบ้านสินค้า: การ์ด/แก้ไข/หมวด ครบ + โหมดภาพ keep/set ทำงานจริง", "กรอง · ค้นหา · จำนวนส่วนผสม · ล้างภาพ");
  } finally {
    await deleteProduct(PRODUCT_ADMIN_CHECK_ID);
    await deleteProductCategory(PRODUCT_ADMIN_CHECK_CATEGORY);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(await countWhere("product where id = $1", [PRODUCT_ADMIN_CHECK_ID]), 0, "ต้องไม่เหลือสินค้าทดสอบ");
    assert.equal(
      await countWhere("product_category where id = $1", [PRODUCT_ADMIN_CHECK_CATEGORY]),
      0,
      "ต้องไม่เหลือหมวดทดสอบ",
    );
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "ต้องไม่เหลือภาพทดสอบ");
  }
}

/**
 * 25) หลังบ้านเมนูอาหาร (รอบที่ 135) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ว่า "ร่าง/เผยแพร่/ถังขยะ" คุมการมองเห็นบนเว็บจริง (ตรรกะอยู่ที่ SQL ⇒ ถ้าลืมกรองที่ใด ร่างหลุดขึ้นเว็บทันที)
 *   · สร้างเป็น "เผยแพร่" → หน้าเว็บ (listRecipes) เห็น
 *   · เปลี่ยนเป็น "ร่าง" → หน้าเว็บไม่เห็น · ตัวนับแท็บขยับถูก
 *   · ย้ายเข้าถังขยะ → ไม่เห็น · แท็บถังขยะเห็น · กู้คืนได้
 *   · ค้นหาด้วยชื่อ/รหัสวิดีโอ · `loadRecipeForAdmin` คืนฟิลด์ครบ (พาธภาพ/วันเผยแพร่)
 *   · ตัวเลขในตัวนับใช้ค่าสัมพัทธ์ (ไม่ assume ว่าฐานข้อมูลว่าง — บทเรียนรอบที่ 124/127)
 */
async function checkRecipeAdmin(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );
  const marker = `เมนูหลังบ้าน ${String(Date.now())}`;

  const baseInput: AdminRecipeInput = {
    titleTh: marker,
    titleEn: "Admin check recipe",
    videoId: "dQw4w9WgXcQ",
    publishedOn: "2018-10-09",
    sortOrder: 7,
    coverPath: `/media/${mediaId}`,
    status: "published",
  };

  let createdId = "";
  const before = await adminRecipeCounts();

  try {
    await insertMedia({
      id: mediaId,
      filename: "check-db-recipe-admin.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "เมนูหลังบ้าน",
      altEn: "Admin recipe",
      createdBy: RECIPE_ADMIN_CHECK_ACTOR,
    });

    /* 1) สร้างเป็น "เผยแพร่" → หน้าเว็บต้องเห็น */
    createdId = await createRecipeForAdmin(baseInput, RECIPE_ADMIN_CHECK_ACTOR);
    assert.ok(createdId.startsWith("r"), `id ต้องขึ้นต้นด้วย r (ได้ "${createdId}")`);

    const publicAfterCreate = await listRecipes();
    const visible = publicAfterCreate.find((entry) => entry.id === createdId);
    assert.ok(visible !== undefined, "เมนูที่เผยแพร่ต้องขึ้นหน้าเว็บ");
    assert.equal(visible.coverPath, `/media/${mediaId}`, "ภาพปกต้องเป็นพาธ /media/<id> (มติ D9)");
    assert.equal(visible.publishedOn, "2018-10-09", "วันเผยแพร่ต้องอ่านกลับเป็น ISO");

    const afterCreate = await adminRecipeCounts();
    assert.equal(afterCreate.published, before.published + 1, "ตัวนับ 'เผยแพร่' ต้อง +1");
    assert.equal(afterCreate.draft, before.draft, "ตัวนับ 'ฉบับร่าง' ต้องไม่ขยับ");
    assert.equal(afterCreate.trashed, before.trashed, "ตัวนับ 'ถังขยะ' ต้องไม่ขยับ");

    /* 2) จอแก้ต้องอ่านได้ครบ */
    const detail = await loadRecipeForAdmin(createdId);
    assert.ok(detail !== null, "ต้องโหลดเมนูสำหรับจอแก้ได้");
    assert.equal(detail.titleTh, marker);
    assert.equal(detail.videoId, "dQw4w9WgXcQ");
    assert.equal(detail.sortOrder, 7);
    assert.equal(detail.status, "published");
    assert.equal(detail.trashed, false);

    /* 3) เปลี่ยนเป็น "ร่าง" → หน้าเว็บต้องไม่เห็น */
    await updateRecipeForAdmin(createdId, { ...baseInput, titleTh: `${marker} (ร่าง)`, status: "draft" }, RECIPE_ADMIN_CHECK_ACTOR);
    assert.equal(
      (await listRecipes()).some((entry) => entry.id === createdId),
      false,
      "ฉบับร่างต้องไม่ขึ้นหน้าเว็บ",
    );
    const afterDraft = await adminRecipeCounts();
    assert.equal(afterDraft.draft, before.draft + 1, "ตัวนับ 'ฉบับร่าง' ต้อง +1");
    assert.equal(afterDraft.published, before.published, "ตัวนับ 'เผยแพร่' ต้องกลับมาเท่าเดิม");

    /* 4) กลับไปเผยแพร่ แล้วย้ายเข้าถังขยะ → หน้าเว็บไม่เห็น แต่ยังกู้คืนได้ */
    await updateRecipeForAdmin(createdId, baseInput, RECIPE_ADMIN_CHECK_ACTOR);
    await setRecipeTrashed(createdId, true, RECIPE_ADMIN_CHECK_ACTOR);
    assert.equal(
      (await listRecipes()).some((entry) => entry.id === createdId),
      false,
      "ของในถังขยะต้องไม่ขึ้นหน้าเว็บ",
    );
    const trashList = await listRecipesForAdmin({ tab: "trash", search: marker });
    assert.ok(
      trashList.items.some((entry) => entry.id === createdId),
      "แท็บถังขยะต้องเห็นเมนูที่เพิ่งย้ายเข้า",
    );
    const afterTrash = await adminRecipeCounts();
    assert.equal(afterTrash.trashed, before.trashed + 1, "ตัวนับ 'ถังขยะ' ต้อง +1");
    assert.equal(afterTrash.all, before.all, "'ทั้งหมด' นับเฉพาะของที่ไม่อยู่ในถังขยะ");

    await setRecipeTrashed(createdId, false, RECIPE_ADMIN_CHECK_ACTOR);
    assert.ok(
      (await listRecipes()).some((entry) => entry.id === createdId),
      "กู้คืนแล้วต้องกลับขึ้นหน้าเว็บ",
    );

    /* 5) ค้นหาได้ทั้งชื่อและรหัสวิดีโอ */
    const byTitle = await listRecipesForAdmin({ tab: "published", search: marker });
    assert.ok(byTitle.items.some((entry) => entry.id === createdId), "ค้นหาด้วยชื่อไทยต้องเจอ");
    const byVideo = await listRecipesForAdmin({ tab: "all", search: "dQw4w9WgXcQ" });
    assert.ok(byVideo.items.some((entry) => entry.id === createdId), "ค้นหาด้วยรหัสวิดีโอต้องเจอ");

    done("หลังบ้านเมนูอาหาร: ร่าง/เผยแพร่/ถังขยะ คุมการมองเห็นบนเว็บได้จริง", "ตัวนับแท็บ · ค้นหา · พาธภาพ · กู้คืน");
  } finally {
    if (createdId !== "") await deleteRecipe(createdId);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(createdId === "" ? 0 : await countWhere("recipe where id = $1", [createdId]), 0, "ต้องไม่เหลือเมนูทดสอบ");
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "ต้องไม่เหลือภาพทดสอบ");
    assert.deepEqual(await adminRecipeCounts(), before, "ตัวนับต้องกลับมาเท่าเดิมหลังลบรอยทดสอบ");
  }
}

/**
 * หมวดสินค้าที่มีอยู่จริง (ฐานข้อมูลที่ยังไม่ได้รัน `products:import` จะไม่มีหมวดเลย)
 *
 * ⚠️ **ห้ามใช้ `assert` กับค่านี้** (แก้ 2026-10-10 · รอบที่ 260)
 * งาน `database` ของ CI ทำได้แค่ migrate → seed → check:migrations → db:roles → check:db
 * แต่หมวดสินค้า/ข่าว/เมนูมาจาก **ตัวนำเข้า** (ต่ออินเทอร์เน็ตเว็บเดิม) ⇒ CI ไม่มีข้อมูลพวกนี้
 * ⇒ ด่านที่ assert ว่าต้องมี = **แดงตลอด** แล้วคนจะเลิกสนใจสีแดง (ด่านหลอก)
 * ⇒ ว่าง = **ข้ามอย่างเปิดเผย** (`skipNoCategory`) · เครื่องที่มีข้อมูลจริงยังตรวจครบเหมือนเดิม
 */
async function firstCategoryIdOrSkip(label: string): Promise<string> {
  const categories = await listProductCategoriesForAdmin();
  const categoryId = categories[0]?.id ?? "";
  if (categoryId === "") {
    skip(label, "ฐานข้อมูลนี้ยังไม่มีหมวดสินค้า (ต้องรัน `npm run products:import`)");
  }
  return categoryId;
}

/**
 * 26) ถังขยะ + ลบถาวร (รอบที่ 139) — **วงจรจริงกับฐานข้อมูล**
 *
 * เจ้าของสั่ง "ลุยที่ยังเหลือ" = ปิดหนี้ "ลบให้ครบวงจร" ⇒ วงจรนี้พิสูจน์ 4 อย่าง
 *   1. **ของในถังหายจากเว็บจริงทุกเส้นทาง** (การ์ดหมวด · สินค้าในหมวด · สินค้าเด่น · ตัวนับ)
 *   2. **ประตูลบถาวรอยู่ที่ SQL** — ของที่ยังใช้งานอยู่ `deleteProductForever()` ต้องคืน `false` และไม่ลบจริง
 *   3. **ภาพของในถังยังนับเป็น "ถูกใช้"** (`findMediaUsage`) ⇒ ผู้ดูแลลบภาพไม่ได้ระหว่างที่ยังกู้คืนได้
 *   4. เมนูอาหารมีประตูเดียวกัน (`deleteRecipeForever`)
 *
 * ⚠️ ตัวเลขทุกตัวใช้ **ค่าสัมพัทธ์** (เทียบก่อน/หลัง) ไม่ assume ว่าฐานข้อมูลว่าง — บทเรียนรอบที่ 124/127
 */
async function checkTrashForever(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  const categoryId = await firstCategoryIdOrSkip("ถังขยะ (กู้คืน/ลบถาวร) — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const beforeCounts = await countProductsByCategory();
  const beforeCount = beforeCounts[categoryId] ?? 0;
  const beforeRecipeCounts = await adminRecipeCounts();
  let recipeId = "";

  /* sort_order ติดลบมาก = การ์ด "สินค้าเด่น" ของหมวดนี้ต้องเป็นของทดสอบ (พิสูจน์เส้นทาง highlights ได้จริง) */
  const productInput: ProductInput = {
    id: TRASH_CHECK_PRODUCT_ID,
    categoryId,
    sourceId: "999997",
    sourceUrl: "",
    nameTh: "สินค้าด่านถังขยะ",
    nameEn: "Trash check product",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder: -99999,
  };

  const inCategoryList = async (): Promise<boolean> =>
    (await listProductsByCategory(categoryId)).some((item) => item.id === TRASH_CHECK_PRODUCT_ID);
  const inHighlights = async (): Promise<boolean> =>
    (await listProductHighlights()).some((item) => item.id === TRASH_CHECK_PRODUCT_ID);
  const cardCount = async (): Promise<number> =>
    (await listProductCategoryCards()).find((card) => card.id === categoryId)?.productCount ?? -1;
  const countOfCategory = async (): Promise<number> => (await countProductsByCategory())[categoryId] ?? 0;
  const inAdminTab = async (tab: "all" | "trash"): Promise<boolean> =>
    (await listProductsForAdmin({ tab })).items.some((item) => item.id === TRASH_CHECK_PRODUCT_ID);
  const mediaUsageTargets = async (): Promise<readonly string[]> =>
    (await findMediaUsage(mediaId)).map((usage) => usage.target);

  try {
    await insertMedia({
      id: mediaId,
      filename: "check-db-trash-forever.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "สินค้าด่านถังขยะ",
      altEn: "Trash check product",
      createdBy: TRASH_CHECK_ACTOR,
    });
    await upsertProduct(productInput, TRASH_CHECK_ACTOR, mediaId, { imageMode: "set" });

    /* 1) ตอนใช้งาน: ต้องเห็นครบทุกเส้นทางของเว็บ */
    assert.equal(await inCategoryList(), true, "สินค้าที่ใช้งานต้องอยู่ในรายการหมวด");
    assert.equal(await inHighlights(), true, "สินค้าที่ใช้งานต้องเป็นสินค้าเด่นของหมวด (sort_order ต่ำสุด)");
    assert.equal(await countOfCategory(), beforeCount + 1, "ตัวนับต่อหมวดต้อง +1");
    assert.equal(await cardCount(), beforeCount + 1, "จำนวนบนการ์ดหมวดต้อง +1");
    assert.equal(await inAdminTab("all"), true, "แท็บ 'ใช้งาน' ต้องเห็นสินค้านี้");
    assert.equal(await inAdminTab("trash"), false, "แท็บ 'ถังขยะ' ต้องไม่เห็นสินค้าที่ใช้งานอยู่");
    assert.ok(
      (await mediaUsageTargets()).includes(`product:${TRASH_CHECK_PRODUCT_ID}`),
      "ภาพของสินค้าต้องถูกนับเป็น 'ใช้งาน' (กันผู้ดูแลกดลบภาพที่สินค้ายังใช้)",
    );

    /* 2) ⭐ ประตูจริง: ลบถาวรของที่ยังใช้งานอยู่ ต้องไม่สำเร็จ */
    assert.equal(
      await deleteProductForever(TRASH_CHECK_PRODUCT_ID),
      false,
      "deleteProductForever ต้องปฏิเสธสินค้าที่ไม่ได้อยู่ในถังขยะ",
    );
    assert.ok((await loadProductForAdmin(TRASH_CHECK_PRODUCT_ID)) !== null, "สินค้าต้องยังอยู่หลังลบถาวรไม่สำเร็จ");
    assert.equal(await inCategoryList(), true, "สินค้าต้องยังขึ้นเว็บอยู่");

    /* 3) ย้ายเข้าถังขยะ → หายจากเว็บทุกเส้นทาง + แท็บถังขยะเห็น */
    assert.equal(
      await setProductTrashed(TRASH_CHECK_PRODUCT_ID, true, TRASH_CHECK_ACTOR),
      true,
      "ย้ายเข้าถังขยะต้องสำเร็จ",
    );
    assert.equal(await inCategoryList(), false, "ของในถังต้องหายจากรายการหมวด");
    assert.equal(await inHighlights(), false, "ของในถังต้องหายจากสินค้าเด่น");
    assert.equal(await countOfCategory(), beforeCount, "ตัวนับต่อหมวดต้องกลับมาเท่าเดิม");
    assert.equal(await cardCount(), beforeCount, "จำนวนบนการ์ดหมวดต้องกลับมาเท่าเดิม");
    assert.equal(await inAdminTab("all"), false, "ของในถังต้องไม่อยู่ในแท็บ 'ใช้งาน'");
    assert.equal(await inAdminTab("trash"), true, "ของในถังต้องอยู่ในแท็บ 'ถังขยะ'");
    const trashedDetail = await loadProductForAdmin(TRASH_CHECK_PRODUCT_ID);
    assert.equal(trashedDetail?.trashed, true, "จอแก้ต้องรู้ว่าของอยู่ในถัง");
    assert.ok(
      (await mediaUsageTargets()).includes(`product:${TRASH_CHECK_PRODUCT_ID}`),
      "⚠️ ของในถังต้องยังนับว่าภาพ 'ถูกใช้' (กู้คืนได้ ⇒ ลบภาพไม่ได้)",
    );

    /* 4) กู้คืน → กลับขึ้นเว็บ */
    assert.equal(
      await setProductTrashed(TRASH_CHECK_PRODUCT_ID, false, TRASH_CHECK_ACTOR),
      true,
      "กู้คืนต้องสำเร็จ",
    );
    assert.equal(await inCategoryList(), true, "กู้คืนแล้วต้องกลับขึ้นเว็บ");
    assert.equal(await countOfCategory(), beforeCount + 1, "ตัวนับต้องกลับมา +1");

    /* 5) ย้ายเข้าถังอีกรอบ → ลบถาวรสำเร็จ + ไม่เหลือรอย + ตัวนับกลับมาเท่าเดิม */
    await setProductTrashed(TRASH_CHECK_PRODUCT_ID, true, TRASH_CHECK_ACTOR);
    assert.equal(await deleteProductForever(TRASH_CHECK_PRODUCT_ID), true, "ลบถาวรของในถังต้องสำเร็จ");
    assert.equal(await loadProductForAdmin(TRASH_CHECK_PRODUCT_ID), null, "ลบถาวรแล้วต้องไม่เหลือแถว");
    assert.equal(await countOfCategory(), beforeCount, "ตัวนับต้องกลับมาเท่าเดิมหลังลบถาวร");
    assert.equal(
      await deleteProductForever(TRASH_CHECK_PRODUCT_ID),
      false,
      "ลบถาวรซ้ำต้องไม่สำเร็จ (idempotent · ไม่มีแถวให้ลบ)",
    );
    assert.ok(
      !(await mediaUsageTargets()).includes(`product:${TRASH_CHECK_PRODUCT_ID}`),
      "ลบถาวรแล้วภาพต้องไม่ถูกนับว่าใช้งานอีก",
    );

    /* 6) เมนูอาหาร: ประตูเดียวกัน */
    recipeId = await createRecipeForAdmin(
      {
        titleTh: `เมนูด่านลบถาวร ${String(Date.now())}`,
        titleEn: "Trash check recipe",
        videoId: "dQw4w9WgXcQ",
        publishedOn: "2018-10-09",
        sortOrder: 7,
        coverPath: null,
        status: "published",
      },
      TRASH_CHECK_ACTOR,
    );
    assert.equal(await deleteRecipeForever(recipeId), false, "ลบถาวรเมนูที่ยังเผยแพร่อยู่ต้องไม่สำเร็จ");
    assert.ok((await loadRecipeForAdmin(recipeId)) !== null, "เมนูต้องยังอยู่หลังลบถาวรไม่สำเร็จ");
    await setRecipeTrashed(recipeId, true, TRASH_CHECK_ACTOR);
    assert.equal(await deleteRecipeForever(recipeId), true, "ลบถาวรเมนูในถังต้องสำเร็จ");
    assert.equal(await loadRecipeForAdmin(recipeId), null, "ลบถาวรแล้วเมนูต้องไม่เหลือแถว");
    recipeId = "";

    done(
      "ถังขยะ + ลบถาวร: ของในถังหายจากเว็บทุกเส้นทาง · ประตู 'ต้องอยู่ในถัง' อยู่ที่ SQL",
      "การ์ดหมวด · สินค้าเด่น · ตัวนับ · ภาพของในถัง · เมนูอาหาร",
    );
  } finally {
    await deleteProduct(TRASH_CHECK_PRODUCT_ID);
    if (recipeId !== "") await deleteRecipe(recipeId);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(await countWhere("product where id = $1", [TRASH_CHECK_PRODUCT_ID]), 0, "ต้องไม่เหลือสินค้าทดสอบ");
    assert.equal(await countWhere("media where id = $1", [mediaId]), 0, "ต้องไม่เหลือภาพทดสอบ");
    assert.equal(await countOfCategory(), beforeCount, "ตัวนับต่อหมวดต้องกลับมาเท่าเดิม");
    assert.deepEqual(await adminRecipeCounts(), beforeRecipeCounts, "ตัวนับเมนูต้องกลับมาเท่าเดิม");
  }
}

/**
 * 33) ถังขยะเนื้อหา: ตัวลบอัตโนมัติ (รอบที่ 170)
 *
 * ที่มา: สินค้า/เมนูอาหาร/ข่าว ย้ายเข้าถังขยะได้ตั้งแต่รอบ 123/135/139 แต่ **ไม่มีตัวลบ**
 * ⇒ ของที่ผู้ดูแลลบแล้วค้างในตารางตลอดไป ⇒ รอบ 170 เพิ่ม `purgeExpiredContentTrash()`
 *
 * วงจรนี้พิสูจน์ 5 ข้อ
 * 1. ลบเฉพาะของที่ `deleted_at` เก่ากว่าจุดตัด (ของที่เพิ่งลบต้องยังอยู่ในถัง)
 * 2. ครอบทั้งสามตาราง (สินค้า · เมนูอาหาร · ข่าว) ไม่ใช่แค่ตารางเดียว
 * 3. **ประตูอยู่ที่ SQL**: ของที่ยังใช้งานอยู่ (deleted_at null) ไม่ถูกลบแม้เลยกำหนด
 * 4. ลบสินค้าแล้ว **ส่วนผสมหายตาม** (`on delete cascade`)
 * 5. คืนสภาพตารางได้ครบ (finally) — ไม่ทิ้งรอยทดสอบ
 */
async function checkContentTrashPurge(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("ตัวลบถังขยะเนื้อหาตามกำหนด — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const actor = "check-db-content-trash@example.invalid";
  const oldProductId = "p999993";
  const freshProductId = "p999994";
  const activeProductId = "p999995";

  const buildProduct = (id: string, nameTh: string, sortOrder: number): ProductInput => ({
    id,
    categoryId,
    sourceId: "",
    sourceUrl: "",
    nameTh,
    nameEn: "",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder,
  });

  let newsId = "";
  let recipeId = "";

  try {
    await upsertProduct(buildProduct(oldProductId, "ทดสอบถังเนื้อหา (เก่า)", -99991), actor, null, { imageMode: "keep" });
    await upsertProduct(buildProduct(freshProductId, "ทดสอบถังเนื้อหา (ใหม่)", -99992), actor, null, { imageMode: "keep" });
    await upsertProduct(buildProduct(activeProductId, "ทดสอบถังเนื้อหา (ใช้งานอยู่)", -99993), actor, null, { imageMode: "keep" });

    /* ส่วนผสมของสินค้าเก่า — ต้องหายตามสินค้าเมื่อถูกลบถาวร (on delete cascade) */
    await getPool().query(
      `insert into product_ingredient (product_id, sort_order, name_th, name_en, percent_text)
         values ($1, 0, 'ส่วนผสมทดสอบ', '', '') on conflict (product_id, sort_order) do nothing`,
      [oldProductId],
    );

    newsId = await createNewsForAdmin(
      {
        titleTh: "ข่าวทดสอบถังเนื้อหา",
        titleEn: "",
        excerptTh: "",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-01T10:30",
        status: "published",
        body: [{ type: "paragraph", text: "ทดสอบตัวลบถังขยะเนื้อหา" }],
      },
      actor,
    );
    recipeId = await createRecipeForAdmin(
      {
        titleTh: "เมนูทดสอบถังเนื้อหา",
        titleEn: "",
        videoId: "dQw4w9WgXcQ",
        publishedOn: "2018-10-09",
        sortOrder: 999,
        coverPath: null,
        status: "published",
      },
      actor,
    );

    /* ย้ายเข้าถังทั้งหมด + ทำให้ของ "เก่า" พ้นกำหนด (40 วัน > 30) */
    await setProductTrashed(oldProductId, true, actor);
    await setProductTrashed(freshProductId, true, actor);
    await setNewsTrashed(newsId, true, actor);
    await setRecipeTrashed(recipeId, true, actor);

    const aged = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await getPool().query("update product set deleted_at = $2 where id = $1", [oldProductId, aged]);
    await getPool().query("update news set deleted_at = $2 where id = $1", [newsId, aged]);
    await getPool().query("update recipe set deleted_at = $2 where id = $1", [recipeId, aged]);

    /* 1) dry run ต้องนับได้ทั้งสามตาราง (ไม่ลบจริง) */
    const dry = await purgeExpiredContentTrash({ dryRun: true });
    assert.ok(dry !== null, "dry run ต้องได้ผลลัพธ์เมื่อมี DATABASE_URL");
    assert.ok(dry.counts.product >= 1, `ต้องนับสินค้าที่พ้นกำหนด (พบ ${dry.counts.product})`);
    assert.ok(dry.counts.news >= 1, `ต้องนับข่าวที่พ้นกำหนด (พบ ${dry.counts.news})`);
    assert.ok(dry.counts.recipe >= 1, `ต้องนับเมนูที่พ้นกำหนด (พบ ${dry.counts.recipe})`);
    assert.equal(await countWhere("product where id = $1", [oldProductId]), 1, "dry run ต้องไม่ลบจริง");

    /* 2) ลบจริง */
    const purged = await purgeExpiredContentTrash();
    assert.ok(purged !== null, "ลบจริงต้องได้รายงาน");
    assert.ok(purged.counts.product >= 1 && purged.counts.news >= 1 && purged.counts.recipe >= 1, "ต้องลบครบทั้งสามตาราง");

    assert.equal(await countWhere("product where id = $1", [oldProductId]), 0, "สินค้าที่พ้นกำหนดต้องถูกลบถาวร");
    assert.equal(await countWhere("product_ingredient where product_id = $1", [oldProductId]), 0, "ส่วนผสมต้องถูกลบตาม (cascade)");
    assert.equal(await countWhere("news where id = $1", [newsId]), 0, "ข่าวที่พ้นกำหนดต้องถูกลบถาวร");
    assert.equal(await countWhere("recipe where id = $1", [recipeId]), 0, "เมนูที่พ้นกำหนดต้องถูกลบถาวร");
    newsId = "";
    recipeId = "";

    /* 3) ของที่เพิ่งลบ + ของที่ยังใช้งานอยู่ ต้องไม่ถูกแตะ */
    assert.equal(
      await countWhere("product where id = $1 and deleted_at is not null", [freshProductId]),
      1,
      "ของที่เพิ่งลบต้องยังอยู่ในถัง (ไม่ถูกลบก่อนกำหนด)",
    );
    assert.equal(
      await countWhere("product where id = $1 and deleted_at is null", [activeProductId]),
      1,
      "ของที่ยังใช้งานอยู่ต้องไม่ถูกลบเด็ดขาด",
    );

    done(
      "ถังขยะเนื้อหา: ตัวลบอัตโนมัติลบเฉพาะของที่พ้นกำหนด",
      "สินค้า (ส่วนผสม cascade) · เมนูอาหาร · ข่าว · ของเพิ่งลบ/ใช้งานอยู่ไม่ถูกแตะ",
    );
  } finally {
    await getPool().query("delete from product where id = any($1::text[])", [[oldProductId, freshProductId, activeProductId]]);
    if (newsId !== "") await deleteNews(newsId);
    if (recipeId !== "") await deleteRecipe(recipeId);

    assert.equal(await countWhere("product where id like 'p99999%'", []), 0, "ต้องไม่เหลือสินค้าทดสอบ");
  }
}

/**
 * 35) ตารางรวมที่ `/admin/trash` (รอบที่ 176) — **วงจรจริงกับฐานข้อมูล**
 *
 * ที่มา: เจ้าของสั่ง "เห็นและจัดการจากที่เดียว" ⇒ หน้าถังขยะเรนเดอร์เนื้อหารวมกับภาพ/พรีเซ็ต
 * ⇒ ต้องพิสูจน์ว่าฟังก์ชันที่หน้าจอเรียกนั้น (ก) อ่านได้จริง (ข) กู้คืน/ลบถาวรได้จริง
 *    (ค) **แตะของที่ยังใช้งานอยู่ไม่ได้** (ประตู `deleted_at is not null` อยู่ที่ SQL)
 *    (ง) เรียกซ้ำครั้งที่สอง = ไม่สำเร็จ (ไม่ใช่ลบซ้ำ/กู้ซ้ำแบบเงียบ ๆ)
 *
 * ⚠️ ใช้ id เฉพาะของวงจรนี้แล้วลบใน `finally` เสมอ · ของที่ยังใช้งานอยู่ต้องรอดครบ
 */
async function checkContentTrashTable(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("ตารางรวมถังขยะเนื้อหา — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const actor = "check-db-trash-table@example.invalid";
  const trashedProductId = "p999990";
  const activeProductId = "p999991";
  let newsId = "";
  let recipeId = "";

  const productOf = (id: string, nameTh: string, sortOrder: number): ProductInput => ({
    id,
    categoryId,
    sourceId: "",
    sourceUrl: "",
    nameTh,
    nameEn: "",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder,
  });

  try {
    await upsertProduct(productOf(trashedProductId, "ทดสอบตารางรวม (จะย้ายเข้า)", -99990), actor, null, { imageMode: "keep" });
    await upsertProduct(productOf(activeProductId, "ทดสอบตารางรวม (ใช้งานอยู่)", -99991), actor, null, { imageMode: "keep" });

    newsId = await createNewsForAdmin(
      {
        titleTh: "ข่าวทดสอบตารางรวมถังขยะ",
        titleEn: "",
        excerptTh: "",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-03T10:30",
        status: "published",
        body: [{ type: "paragraph", text: "ทดสอบตารางรวมถังขยะ" }],
      },
      actor,
    );
    recipeId = await createRecipeForAdmin(
      {
        titleTh: "เมนูทดสอบตารางรวมถังขยะ",
        titleEn: "",
        videoId: "dQw4w9WgXcQ",
        publishedOn: "2018-10-09",
        sortOrder: 997,
        coverPath: null,
        status: "published",
      },
      actor,
    );

    /* 1) ยังไม่ย้ายเข้า ⇒ รายการต้องไม่โผล่ (อ่านอย่างเดียว ต้องไม่เห็นของที่ใช้งานอยู่) */
    const before = await listContentTrash();
    for (const id of [trashedProductId, newsId, recipeId]) {
      assert.equal(before.some((row) => row.id === id), false, `ของที่ยังใช้งานอยู่ต้องไม่อยู่ในถัง (${id})`);
    }

    /* 2) ย้ายเข้าถัง ⇒ โผล่ครบทั้งสามชนิด พร้อมชื่อ/วันที่ที่อ่านได้ */
    await setProductTrashed(trashedProductId, true, actor);
    await setNewsTrashed(newsId, true, actor);
    await setRecipeTrashed(recipeId, true, actor);

    const rows = await listContentTrash();
    const find = (id: string) => rows.find((row) => row.id === id);
    const productRow = find(trashedProductId);
    const newsRow = find(newsId);
    const recipeRow = find(recipeId);

    assert.ok(productRow !== undefined && productRow.kind === "product", "สินค้าต้องโผล่ที่ตารางรวมในฐานะชนิด product");
    assert.ok(newsRow !== undefined && newsRow.kind === "news", "ข่าวต้องโผล่ที่ตารางรวมในฐานะชนิด news");
    assert.ok(recipeRow !== undefined && recipeRow.kind === "recipe", "เมนูต้องโผล่ที่ตารางรวมในฐานะชนิด recipe");
    assert.equal(productRow.label, "ทดสอบตารางรวม (จะย้ายเข้า)", "ต้องใช้ชื่อที่คนอ่านรู้เรื่อง (ไม่ใช่ id)");
    assert.equal(Number.isNaN(new Date(productRow.deletedAt).getTime()), false, "วันที่ย้ายเข้าต้องแปลงได้");

    /* 3) กู้คืนข่าวจากตารางรวม ⇒ หลุดจากถังจริง (และเรียกซ้ำ = false) */
    assert.equal(await restoreContentTrashItem("news", newsId, actor), true, "กู้คืนข่าวจากตารางรวมต้องสำเร็จ");
    assert.equal(await countWhere("news where id = $1 and deleted_at is null", [newsId]), 1, "กู้คืนแล้วต้องใช้งานได้ตามเดิม");
    assert.equal(await restoreContentTrashItem("news", newsId, actor), false, "เรียกกู้คืนซ้ำต้องไม่สำเร็จ (ไม่อยู่ในถังแล้ว)");
    assert.equal((await listContentTrash()).some((row) => row.id === newsId), false, "กู้คืนแล้วต้องหลุดจากรายการถัง");

    /* 4) ประตู fail-closed: กู้คืน/ลบ ของที่ **ยังใช้งานอยู่** ต้องไม่ทำอะไรเลย */
    assert.equal(await restoreContentTrashItem("product", activeProductId, actor), false, "กู้คืนของที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await deleteContentTrashItemPermanently("product", activeProductId, actor), false, "ลบถาวรของที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await countWhere("product where id = $1 and deleted_at is null", [activeProductId]), 1, "ของที่ใช้งานอยู่ต้องอยู่ครบ");

    /* 5) ลบถาวรของในถัง ⇒ หายจริง (และเรียกซ้ำ = false) */
    assert.equal(await deleteContentTrashItemPermanently("product", trashedProductId, actor), true, "ลบถาวรสินค้าในถังต้องสำเร็จ");
    assert.equal(await countWhere("product where id = $1", [trashedProductId]), 0, "ลบถาวรแล้วแถวต้องหายจริง");
    assert.equal(await deleteContentTrashItemPermanently("product", trashedProductId, actor), false, "ลบซ้ำต้องไม่สำเร็จ");

    done(
      "ตารางรวมถังขยะ: อ่าน/กู้คืน/ลบถาวรของเนื้อหาจากที่เดียว",
      "ของใช้งานอยู่ไม่โผล่ · กู้คืนแล้วหลุดจากถัง · ลบถาวรหายจริง · ประตู 'อยู่ในถัง' กันของใช้งานอยู่",
    );
  } finally {
    await getPool().query("delete from product where id = any($1::text[])", [[trashedProductId, activeProductId]]);
    if (newsId !== "") await deleteNews(newsId);
    if (recipeId !== "") await deleteRecipe(recipeId);

    assert.equal(await countWhere("product where id like 'p99999%'", []), 0, "ต้องไม่เหลือสินค้าทดสอบ");
  }
}

/**
 * 34) ถังขยะเนื้อหา: **ตัวนับบนการ์ด `/admin` ตรงกับของจริง** (รอบที่ 175)
 *
 * ที่มา: การ์ดหน้าภาพรวมคือสิ่งที่บอกผู้ดูแลว่า "ถังมีอะไรบ้าง กี่รายการ" ⇒ ตัวนับเพี้ยน = เข้าใจผิดทั้งระบบ
 *   (ยอดต่ำกว่าจริง = คิดว่าไม่มีของค้าง · ยอดสูงกว่าจริง = หาของไม่เจอ)
 * วงจรนี้พิสูจน์ 4 ข้อ: ของ 3 ชนิดถูกนับ · **ของที่ยังใช้งานอยู่ไม่ถูกนับ** · กู้คืนแล้วยอดลดกลับ · ยอดรวม = ผลบวกของทุกชนิด
 *
 * ⚠️ ใช้ **ผลต่าง (delta)** เทียบก่อน/หลัง ไม่ใช่ยอดสัมบูรณ์ — ฐานข้อมูลจริงมีของในถังของคนอื่นได้เสมอ
 *    (บทเรียนรอบที่ 127: เทสต์ห้ามพึ่ง "สภาพแวดล้อมว่าง")
 */
async function checkContentTrashStats(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("ตัวนับถังขยะเนื้อหา — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const actor = "check-db-content-trash-stats@example.invalid";
  const trashedProductId = "p999996";
  const activeProductId = "p999997";
  let newsId = "";
  let recipeId = "";

  const productOf = (id: string, nameTh: string, sortOrder: number): ProductInput => ({
    id,
    categoryId,
    sourceId: "",
    sourceUrl: "",
    nameTh,
    nameEn: "",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder,
  });

  const before = await contentTrashStats();

  try {
    await upsertProduct(productOf(trashedProductId, "ทดสอบตัวนับถัง (จะย้ายเข้า)", -99996), actor, null, { imageMode: "keep" });
    await upsertProduct(productOf(activeProductId, "ทดสอบตัวนับถัง (ใช้งานอยู่)", -99997), actor, null, { imageMode: "keep" });

    newsId = await createNewsForAdmin(
      {
        titleTh: "ข่าวทดสอบตัวนับถังเนื้อหา",
        titleEn: "",
        excerptTh: "",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-02T10:30",
        status: "published",
        body: [{ type: "paragraph", text: "ทดสอบตัวนับถังขยะเนื้อหา" }],
      },
      actor,
    );
    recipeId = await createRecipeForAdmin(
      {
        titleTh: "เมนูทดสอบตัวนับถังเนื้อหา",
        titleEn: "",
        videoId: "dQw4w9WgXcQ",
        publishedOn: "2018-10-09",
        sortOrder: 998,
        coverPath: null,
        status: "published",
      },
      actor,
    );

    /* 1) ยังไม่มีใครย้ายเข้า ⇒ ยอดต้องเท่าเดิม (ของที่ยังใช้งานอยู่ต้องไม่ถูกนับ) */
    const active = await contentTrashStats();
    assert.deepEqual(
      { product: active.product, recipe: active.recipe, news: active.news },
      { product: before.product, recipe: before.recipe, news: before.news },
      "ของที่ยังใช้งานอยู่ต้องไม่ถูกนับเป็นของในถัง",
    );
    assert.equal(active.total, active.product + active.recipe + active.news, "ยอดรวมต้องเท่าผลบวกของทุกชนิด");

    /* 2) ย้ายเข้าถัง 3 ชนิด ⇒ ชนิดละ +1 เป๊ะ */
    await setProductTrashed(trashedProductId, true, actor);
    await setNewsTrashed(newsId, true, actor);
    await setRecipeTrashed(recipeId, true, actor);

    const trashed = await contentTrashStats();
    assert.equal(trashed.product - before.product, 1, "ต้องนับสินค้าในถังเพิ่ม 1");
    assert.equal(trashed.news - before.news, 1, "ต้องนับข่าวในถังเพิ่ม 1");
    assert.equal(trashed.recipe - before.recipe, 1, "ต้องนับเมนูในถังเพิ่ม 1");
    assert.equal(trashed.total - before.total, 3, "ยอดรวมต้องเพิ่ม 3");

    /* 3) กู้คืนข่าว ⇒ ยอดชนิดนั้นกลับเท่าเดิม อีกสองชนิดไม่กระทบ */
    await setNewsTrashed(newsId, false, actor);
    const restored = await contentTrashStats();
    assert.equal(restored.news, before.news, "กู้คืนแล้วต้องไม่ถูกนับเป็นของในถัง");
    assert.equal(restored.product - before.product, 1, "กู้คืนข่าวต้องไม่กระทบยอดสินค้า");
    assert.equal(restored.recipe - before.recipe, 1, "กู้คืนข่าวต้องไม่กระทบยอดเมนู");
    assert.equal(restored.total, trashed.total - 1, "ยอดรวมต้องลดลง 1 หลังกู้คืน");

    done(
      "ถังขยะเนื้อหา: ตัวนับบนการ์ดตรงกับของจริง",
      "นับ 3 ชนิด · ของที่ใช้งานอยู่ไม่ถูกนับ · กู้คืนแล้วยอดลด · ยอดรวม = ผลบวกของทุกชนิด",
    );
  } finally {
    await getPool().query("delete from product where id = any($1::text[])", [[trashedProductId, activeProductId]]);
    if (newsId !== "") await deleteNews(newsId);
    if (recipeId !== "") await deleteRecipe(recipeId);

    assert.equal(await countWhere("product where id like 'p99999%'", []), 0, "ต้องไม่เหลือสินค้าทดสอบ");
  }
}

/**
 * 27) นำเข้าสินค้าซ้ำต้อง **ไม่ทับงานที่แก้จากหลังบ้าน** (รอบที่ 140)
 *
 * ที่มา: เจ้าของถามว่า "ส่วนสินค้าปิดเซสชันหรือยัง" ⇒ ตรวจแล้วเจอกับดักจริง
 *   `products:import` (idempotent) เขียนทับ **ทุกช่อง** บน `on conflict` ⇒ ใครรันนำเข้าซ้ำ
 *   งานที่แก้จากหลังบ้าน (ชื่อ/คำโปรย/รายละเอียด/ส่วนผสม/ลำดับ) หายเงียบ ๆ
 * ⇒ รอบที่ 140 เพิ่มโหมด `protect-edited` (สคริปต์นำเข้าใช้เป็นค่าเริ่มต้น):
 *   ถ้าแถวเดิมถูกแก้โดย **ผู้ใช้อื่น** (`updated_by` ไม่ใช่ตัวนำเข้า) ให้คงค่าเดิมไว้
 *
 * วงจรนี้พิสูจน์ 6 ข้อ (ข้อ 4 คือกับดักที่เกือบพลาด — ถ้าเขียน `updated_by` ทับในโหมดป้องกัน
 * การนำเข้า "ครั้งที่สอง" จะเห็นว่าตนเองเป็นคนแก้ล่าสุด แล้วทับงานคนทันที)
 */
async function checkProductImportGuard(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("นำเข้าสินค้าซ้ำไม่ทับงานคน — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const fromSource: ProductInput = {
    id: IMPORT_GUARD_CHECK_ID,
    categoryId,
    sourceId: "999996",
    sourceUrl: "",
    nameTh: "ชื่อจากเว็บเดิม",
    nameEn: "From source",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "รายละเอียดจากเว็บเดิม",
    allergensTh: "",
    netWeightTh: "",
    fdaNumber: "",
    packagingTh: "",
    detailsEn: "",
    allergensEn: "",
    netWeightEn: "",
    packagingEn: "",
    sortOrder: 3,
  };
  const humanEdit: ProductInput = {
    ...fromSource,
    nameTh: "ชื่อที่คนแก้จากหลังบ้าน",
    detailsTh: "รายละเอียดที่คนแก้",
    sortOrder: 77,
  };
  const actorOf = async (): Promise<string | null> => {
    const row = await getPool().query<{ updated_by: string | null }>(
      "select updated_by from product where id = $1",
      [IMPORT_GUARD_CHECK_ID],
    );
    return row.rows[0]?.updated_by ?? null;
  };

  try {
    /* 1) นำเข้าครั้งแรก = สร้างใหม่ (ยังไม่มีอะไรให้ป้องกัน) */
    const created = await upsertProduct(fromSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(created.created, true, "ครั้งแรกต้องเป็นการสร้างแถวใหม่");
    assert.equal(created.protectedEdit, false, "ครั้งแรกยังไม่มีของเดิมให้ป้องกัน");

    /* 2) คนแก้จากหลังบ้าน (โหมดปกติ = ค่าที่กรอกชนะ) */
    const edited = await upsertProduct(humanEdit, IMPORT_GUARD_HUMAN_ACTOR, null, { writeMode: "replace" });
    assert.equal(edited.created, false, "ครั้งที่สองต้องไม่ใช่การสร้างใหม่");
    assert.equal(edited.protectedEdit, false, "โหมด replace ต้องไม่รายงานว่าป้องกัน");
    assert.equal((await loadProductForAdmin(IMPORT_GUARD_CHECK_ID))?.nameTh, "ชื่อที่คนแก้จากหลังบ้าน");

    /* 3) รันนำเข้าซ้ำ (โหมดป้องกัน) → ต้องคงค่าที่คนแก้ + รายงานว่าป้องกันไว้ */
    const reimported = await upsertProduct(fromSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(reimported.protectedEdit, true, "ต้องรายงานว่าป้องกันงานที่คนแก้ไว้");
    const kept = await loadProductForAdmin(IMPORT_GUARD_CHECK_ID);
    assert.equal(kept?.nameTh, "ชื่อที่คนแก้จากหลังบ้าน", "นำเข้าซ้ำต้องไม่ทับชื่อที่คนแก้");
    assert.equal(kept?.detailsTh, "รายละเอียดที่คนแก้", "นำเข้าซ้ำต้องไม่ทับรายละเอียดที่คนแก้");
    assert.equal(kept?.sortOrder, 77, "ลำดับที่คนตั้งไว้ต้องไม่ถูกทับ");
    assert.equal(await actorOf(), IMPORT_GUARD_HUMAN_ACTOR, "ต้องคง updated_by ของคนไว้");

    /* 4) ⭐ นำเข้าซ้ำ "ครั้งที่สอง" ติดกัน → ต้องยังคงค่าคน (กับดักที่จับได้ตอนเขียนเทสต์) */
    const reimportedAgain = await upsertProduct(fromSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(reimportedAgain.protectedEdit, true, "ครั้งที่สองต้องยังป้องกันอยู่ (ไม่ใช่ป้องกันได้ครั้งเดียว)");
    assert.equal(
      (await loadProductForAdmin(IMPORT_GUARD_CHECK_ID))?.nameTh,
      "ชื่อที่คนแก้จากหลังบ้าน",
      "⚠️ งานคนต้องรอดแม้รันนำเข้าซ้ำหลายรอบ",
    );

    /* 5) --force = เขียนทับจริงตามที่ผู้ใช้สั่ง */
    const forced = await upsertProduct(fromSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "replace" });
    assert.equal(forced.protectedEdit, false, "โหมด replace ต้องไม่รายงานว่าป้องกัน");
    assert.equal(
      (await loadProductForAdmin(IMPORT_GUARD_CHECK_ID))?.nameTh,
      "ชื่อจากเว็บเดิม",
      "--force ต้องเขียนทับจริง",
    );

    /* 6) หลัง force ค่าล่าสุดเป็นของตัวนำเข้า ⇒ รันซ้ำโหมดป้องกันได้ตามปกติ (idempotent) */
    const afterForce = await upsertProduct(fromSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(afterForce.protectedEdit, false, "ไม่มีงานคนค้างอยู่ ⇒ ไม่ต้องรายงานว่าป้องกันไว้");

    done(
      "นำเข้าสินค้าซ้ำ: ไม่ทับงานที่แก้จากหลังบ้าน · --force ทับจริง · งานคนรอดแม้รันซ้ำหลายรอบ",
      "เทียบ updated_by · ลำดับ · 2 รอบติดกัน · โหมด replace",
    );
  } finally {
    await deleteProduct(IMPORT_GUARD_CHECK_ID);
    assert.equal(await countWhere("product where id = $1", [IMPORT_GUARD_CHECK_ID]), 0, "ต้องไม่เหลือสินค้าทดสอบ");
  }
}
/**
 * 28) นำเข้าเมนู/ข่าวซ้ำต้องไม่ทับงานที่แก้จากหลังบ้าน (รอบที่ 142 · หนี้ A1)
 *
 * ที่มา: รอบที่ 140 แก้เฉพาะสินค้า ⇒ หนี้ที่เหลือคือ `recipes:import`/`news:import`
 *   ยังเขียนทับงานคน (รวม "เนื้อหาข่าว" ทั้งก้อน) ⇒ รอบที่ 142 ใช้โหมด `protect-edited` แบบเดียวกัน
 *
 * วงจรนี้พิสูจน์กับ DB จริงทั้งเมนูและข่าว (ข้อ 3 คือกับดักเดิม: คง `updated_at/by` ไม่งั้นรอบ 2 ทับ)
 */
async function checkContentImportGuard(): Promise<void> {
  const recipeSource = {
    id: IMPORT_GUARD_RECIPE_ID,
    sourceId: "999995",
    sourceUrl: "",
    titleTh: "เมนูจากเว็บเดิม",
    titleEn: "",
    videoId: "abcdefghijk",
    publishedOn: "2025-01-02",
    sortOrder: 7,
  };
  const newsSource = {
    id: IMPORT_GUARD_NEWS_ID,
    sourceId: "999994",
    sourceUrl: "",
    titleTh: "ข่าวจากเว็บเดิม",
    titleEn: "",
    excerptTh: "คำโปรยเดิม",
    excerptEn: "",
    publishedLocal: "2025-03-04T10:00",
    publishedLabel: "4 มีนาคม 2568",
  };
  const bodySource = [{ type: "paragraph" as const, text: "เนื้อหาจากเว็บเดิม" }];

  try {
    /* ── เมนูอาหาร ─────────────────────────────────────────────────────────── */
    const created = await upsertRecipe(recipeSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(created.created, true, "เมนู: ครั้งแรกต้องเป็นการสร้างใหม่");

    await upsertRecipe(
      { ...recipeSource, titleTh: "เมนูที่คนแก้จากหลังบ้าน", sortOrder: 99 },
      IMPORT_GUARD_HUMAN_ACTOR,
      null,
      { writeMode: "replace" },
    );

    const reimported = await upsertRecipe(recipeSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(reimported.protectedEdit, true, "เมนู: ต้องรายงานว่าป้องกันไว้");
    const recipeKept = await loadRecipeForAdmin(IMPORT_GUARD_RECIPE_ID);
    assert.equal(recipeKept?.titleTh, "เมนูที่คนแก้จากหลังบ้าน", "เมนู: นำเข้าซ้ำต้องไม่ทับชื่อที่คนแก้");
    assert.equal(recipeKept?.sortOrder, 99, "เมนู: ลำดับที่คนตั้งต้องไม่ถูกทับ");

    /* ⭐ รอบที่ 2 ติดกัน (กับดัก: ถ้าเขียน updated_by ทับ จะทับงานคนในรอบนี้) */
    const reimportedAgain = await upsertRecipe(recipeSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "protect-edited" });
    assert.equal(reimportedAgain.protectedEdit, true, "เมนู: ต้องยังป้องกันอยู่ในการนำเข้าครั้งที่ 2");
    assert.equal(
      (await loadRecipeForAdmin(IMPORT_GUARD_RECIPE_ID))?.titleTh,
      "เมนูที่คนแก้จากหลังบ้าน",
      "⚠️ เมนู: งานคนต้องรอดแม้รันซ้ำหลายรอบ",
    );

    const forced = await upsertRecipe(recipeSource, IMPORT_GUARD_IMPORT_ACTOR, null, { writeMode: "replace" });
    assert.equal(forced.protectedEdit, false, "เมนู: โหมด replace ต้องไม่รายงานว่าป้องกัน");
    assert.equal(
      (await loadRecipeForAdmin(IMPORT_GUARD_RECIPE_ID))?.titleTh,
      "เมนูจากเว็บเดิม",
      "เมนู: --force ต้องทับจริง",
    );

    /* ── ข่าว (สำคัญที่สุด: "เนื้อหา" อยู่ในคอลัมน์ body) ─────────────────────── */
    const newsCreated = await upsertNews(newsSource, IMPORT_GUARD_IMPORT_ACTOR, null, bodySource, {
      writeMode: "protect-edited",
    });
    assert.equal(newsCreated.created, true, "ข่าว: ครั้งแรกต้องเป็นการสร้างใหม่");

    const humanBody = [
      { type: "paragraph" as const, text: "เนื้อหาที่คนแก้จากหลังบ้าน" },
      { type: "heading" as const, text: "หัวข้อที่คนเพิ่ม" },
    ];
    await upsertNews(
      { ...newsSource, titleTh: "ข่าวที่คนแก้จากหลังบ้าน", excerptTh: "คำโปรยที่คนแก้" },
      IMPORT_GUARD_HUMAN_ACTOR,
      null,
      humanBody,
      { writeMode: "replace" },
    );

    const newsReimported = await upsertNews(newsSource, IMPORT_GUARD_IMPORT_ACTOR, null, bodySource, {
      writeMode: "protect-edited",
    });
    assert.equal(newsReimported.protectedEdit, true, "ข่าว: ต้องรายงานว่าป้องกันไว้");
    const newsKept = await loadNewsForAdmin(IMPORT_GUARD_NEWS_ID);
    assert.equal(newsKept?.titleTh, "ข่าวที่คนแก้จากหลังบ้าน", "ข่าว: นำเข้าซ้ำต้องไม่ทับหัวข้อที่คนแก้");
    assert.equal(newsKept?.excerptTh, "คำโปรยที่คนแก้", "ข่าว: นำเข้าซ้ำต้องไม่ทับคำโปรยที่คนแก้");
    assert.equal(newsKept?.body.length, 2, "⚠️ ข่าว: เนื้อหาที่คนแก้ (body) ต้องไม่ถูกทับด้วยของจากเว็บเดิม");
    assert.equal(newsKept?.body[0]?.type === "paragraph" ? newsKept.body[0].text : "", "เนื้อหาที่คนแก้จากหลังบ้าน");

    const newsForced = await upsertNews(newsSource, IMPORT_GUARD_IMPORT_ACTOR, null, bodySource, { writeMode: "replace" });
    assert.equal(newsForced.protectedEdit, false, "ข่าว: โหมด replace ต้องไม่รายงานว่าป้องกัน");
    const newsAfterForce = await loadNewsForAdmin(IMPORT_GUARD_NEWS_ID);
    assert.equal(newsAfterForce?.titleTh, "ข่าวจากเว็บเดิม", "ข่าว: --force ต้องทับจริง");
    assert.equal(newsAfterForce?.body.length, 1, "ข่าว: --force ต้องทับเนื้อหาจริง");

    done(
      "นำเข้าเมนู/ข่าวซ้ำ: ไม่ทับงานที่แก้จากหลังบ้าน (รวมเนื้อหาข่าว) · --force ทับจริง · งานคนรอดแม้รันซ้ำ",
      "เทียบ updated_by · รอบติดกัน · body JSONB · ลำดับ",
    );
  } finally {
    await deleteRecipe(IMPORT_GUARD_RECIPE_ID);
    await deleteNews(IMPORT_GUARD_NEWS_ID);
    assert.equal(await countWhere("recipe where id = $1", [IMPORT_GUARD_RECIPE_ID]), 0, "ต้องไม่เหลือเมนูทดสอบ");
    assert.equal(await countWhere("news where id = $1", [IMPORT_GUARD_NEWS_ID]), 0, "ต้องไม่เหลือข่าวทดสอบ");
  }
}
/**
 * 29) ประวัติรุ่นของสินค้า (B1 ส่วนที่ 2 · รอบที่ 145) — พิสูจน์กับ DB จริง
 * บันทึก 2 รุ่น → อ่านรายการ → เปิดรุ่นเก่า → เทียบความต่างกับค่าปัจจุบัน (ก่อนกู้คืน)
 * ⚠️ ใช้หมวดที่มีอยู่จริง (ไม่สร้าง/ไม่ลบหมวด) — กันพังแบบวงจรก่อน ๆ
 */
async function checkRevisionHistory(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("ประวัติรุ่นสินค้า/เมนู/ข่าว — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const base = {
    id: REVISION_CHECK_ID,
    categoryId,
    sourceId: "999993",
    sourceUrl: "",
    nameTh: "สินค้าทดสอบประวัติ",
    nameEn: "",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    detailsEn: "",
    allergensTh: "",
    allergensEn: "",
    netWeightTh: "",
    netWeightEn: "",
    fdaNumber: "",
    packagingTh: "",
    packagingEn: "",
    sortOrder: 0,
  };

  try {
    await upsertProduct(base, REVISION_CHECK_ACTOR, null, { writeMode: "replace" });
    const first = await loadProductForAdmin(REVISION_CHECK_ID);
    assert.ok(first !== null, "ต้องโหลดสินค้าทดสอบได้");
    const revision1 = await recordEntityRevision({
      kind: "product",
      entityId: REVISION_CHECK_ID,
      snapshot: productSnapshotOf(first),
      actor: REVISION_CHECK_ACTOR,
    });
    assert.equal(revision1, 1, "รุ่นแรกต้องเป็นเลข 1");

    await upsertProduct(
      { ...base, nameTh: "สินค้าทดสอบประวัติ (แก้แล้ว)", sortOrder: 5 },
      REVISION_CHECK_ACTOR,
      null,
      { writeMode: "replace" },
    );
    const second = await loadProductForAdmin(REVISION_CHECK_ID);
    assert.ok(second !== null);
    await recordEntityRevision({
      kind: "product",
      entityId: REVISION_CHECK_ID,
      snapshot: productSnapshotOf(second),
      actor: REVISION_CHECK_ACTOR,
    });

    const current = productSnapshotOf(second);
    const list = await listEntityRevisions({ kind: "product", entityId: REVISION_CHECK_ID, current });
    assert.equal(list.length, 2, "ต้องมี 2 รุ่น");
    assert.equal(list[0]?.revision, 2, "รายการต้องเรียงใหม่ → เก่า");
    assert.equal(list[0]?.changeCount, 0, "รุ่นล่าสุด = ตรงกับค่าปัจจุบัน");
    assert.equal(list[1]?.changeCount, 2, "รุ่นก่อนหน้า: ชื่อ + ลำดับ เปลี่ยน 2 ช่อง");

    const older = await loadEntityRevision({
      kind: "product",
      entityId: REVISION_CHECK_ID,
      revisionId: list[1]?.id ?? "",
    });
    assert.equal(older?.nameTh, "สินค้าทดสอบประวัติ", "เปิดรุ่นเก่าได้ค่าตอนนั้น");
    const changes = older === null ? [] : revisionDiff(older, current);
    assert.deepEqual(
      changes.map((item) => item.field),
      ["nameTh", "sortOrder"],
      "เทียบความต่างต้องบอกช่องที่เปลี่ยน (ใช้ตอนยืนยันก่อนกู้คืน)",
    );

    done(
      "ประวัติรุ่นสินค้า: บันทึก 2 รุ่น · อ่านรายการ · เปิดรุ่นเก่า · เทียบความต่างก่อนกู้คืน",
      "entity_revision · changeCount · revisionDiff",
    );
  } finally {
    await deleteProduct(REVISION_CHECK_ID);
    await getPool().query("delete from entity_revision where entity_id = $1", [REVISION_CHECK_ID]);
    assert.equal(await countWhere("product where id = $1", [REVISION_CHECK_ID]), 0, "ต้องไม่เหลือสินค้าทดสอบ");
    assert.equal(
      await countWhere("entity_revision where entity_id = $1", [REVISION_CHECK_ID]),
      0,
      "ต้องไม่เหลือประวัติทดสอบ",
    );
  }
}

/**
 * 30) ฉบับร่างป้ายประกาศ (รอบที่ 168) — **วงจรจริงกับฐานข้อมูล**
 *
 * ทำไมต้องมี: ป้ายประกาศเป็นแถว `page_document` ที่ draft/published อยู่ตารางเดียวกัน (ต่างกันที่ status)
 *   จุดที่พลาดง่ายที่สุดคือ "บันทึกฉบับร่างแล้วเผลอเขียนทับฝั่งเผยแพร่" ⇒ เว็บจริงเปลี่ยนทันทีโดยไม่ตั้งใจ
 * วงจรนี้พิสูจน์: บันทึกฉบับร่าง → อ่านกลับได้ → **ฝั่ง published (เนื้อหา + updated_at) ต้องไม่ขยับ**
 *   แล้วคืนฉบับร่างเดิมให้ครบใน finally (มีอยู่ = เขียนทับด้วยของเดิม · ไม่มี = ลบแถวที่สร้างใหม่)
 * ⚠️ `NOTICE_CHECK_ACTOR` ประกาศไว้ก่อน `await main()` (TDZ)
 */

async function checkNoticeDraft(): Promise<void> {
  const publishedBefore = await loadDocumentRow(MOURNING_PAGE_KEY, "published");
  const draftBefore = await loadDocumentRow(MOURNING_PAGE_KEY, "draft");

  const marker = `ตรวจป้ายประกาศ ${new Date().toISOString()}`;
  const draftConfig = {
    ...defaultMourningConfig(th),
    enabled: true,
    caption: { th: marker, en: "" },
    images: [{ path: "/media/check-db-notice", altTh: "ภาพทดสอบจากด่านตรวจ", altEn: "", width: 3000, height: 1000 }],
  };

  try {
    await saveJsonDraft(MOURNING_PAGE_KEY, draftConfig, NOTICE_CHECK_ACTOR);

    const after = await loadDocumentRow(MOURNING_PAGE_KEY, "draft");
    assert.ok(after !== null, "บันทึกฉบับร่างแล้วต้องอ่านกลับได้");
    const parsed = parseMourningConfig(after.raw, th);
    assert.ok(parsed.ok, "ฉบับร่างที่บันทึกต้องผ่าน parser");
    assert.equal(parsed.config.caption.th, marker, "ข้อความที่บันทึกต้องอ่านกลับได้");
    assert.equal(parsed.config.images.length, 1, "จำนวนภาพในฉบับร่างต้องตรง");
    assert.equal(parsed.config.images[0]?.path, "/media/check-db-notice");

    /* ⭐ หัวใจของวงจร: ฝั่งเผยแพร่ต้องไม่ถูกแตะเลย */
    const publishedAfter = await loadDocumentRow(MOURNING_PAGE_KEY, "published");
    assert.equal(
      publishedBefore?.updatedAt ?? null,
      publishedAfter?.updatedAt ?? null,
      "บันทึกฉบับร่างต้องไม่แตะ updated_at ของฝั่งเผยแพร่",
    );
    assert.deepEqual(publishedBefore?.raw ?? null, publishedAfter?.raw ?? null, "บันทึกฉบับร่างต้องไม่แตะเนื้อหาฝั่งเผยแพร่");

    done("ป้ายประกาศ: บันทึกฉบับร่างได้ โดยฝั่งเผยแพร่ไม่ถูกแตะ", "page_document(draft/published)");
  } finally {
    if (draftBefore === null) {
      await getPool().query("delete from page_document where page = $1 and status = 'draft'", [MOURNING_PAGE_KEY]);
    } else {
      await saveJsonDraft(MOURNING_PAGE_KEY, draftBefore.raw, NOTICE_CHECK_ACTOR);
    }

    const publishedFinal = await loadDocumentRow(MOURNING_PAGE_KEY, "published");
    assert.equal(
      publishedBefore?.updatedAt ?? null,
      publishedFinal?.updatedAt ?? null,
      "คืนสภาพแล้วฝั่งเผยแพร่ต้องยังไม่ถูกแตะ",
    );
  }
}

/**
 * 31) จัดลำดับรายการ (รอบที่ 168 · หนี้ "reorderRows ยังไม่มีวงจร") — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์ 3 ข้อ
 * 1. อ่านรายการตาม `sort_order` จริง (ไม่ใช่ตาม id)
 * 2. `parseOrderCsv` + `reorderRows` เขียนลำดับใหม่แล้วมีผลจริง
 * 3. **แถวที่ไม่ได้ส่งไปต้องไม่ถูกแตะ** (ข้อนี้สำคัญ: หน้าจอกรองหมวด/คำค้น ⇒ ถ้าอัปเดตทั้งตารางจะพังเงียบ)
 * ⚠️ สร้างหมวด+สินค้าทดสอบของตัวเอง แล้วลบทิ้งใน finally (ไม่แตะสินค้าจริง)
 * ⚠️ ค่าคงที่ของวงจรนี้ประกาศไว้ก่อน `await main()` (TDZ)
 */

function reorderCheckProduct(id: string, sortOrder: number): ProductInput {
  return {
    id,
    categoryId: REORDER_CHECK_CATEGORY,
    sourceId: id.replace(/^p/, ""),
    sourceUrl: `/th/pages/${id}`,
    nameTh: `สินค้าจัดลำดับ ${id}`,
    nameEn: "",
    groupTh: "",
    groupEn: "",
    taglineTh: "",
    taglineEn: "",
    detailsTh: "",
    detailsEn: "",
    allergensTh: "",
    allergensEn: "",
    netWeightTh: "",
    netWeightEn: "",
    fdaNumber: "",
    packagingTh: "",
    packagingEn: "",
    sortOrder,
  };
}

async function sortOrderOf(id: string): Promise<number> {
  const { rows } = await getPool().query<{ sort_order: number }>("select sort_order from product where id = $1", [id]);
  return rows[0]?.sort_order ?? -1;
}

async function checkReorder(): Promise<void> {
  try {
    await upsertProductCategory(
      { id: REORDER_CHECK_CATEGORY, sourceId: "999990", nameTh: "", nameEn: "", descriptionTh: "", descriptionEn: "" },
      REORDER_CHECK_ACTOR,
      null,
    );
    /* ตั้ง sort_order สวนทางกับ id ⇒ พิสูจน์ได้ว่าอ่านตาม sort_order จริง */
    for (const [index, id] of REORDER_CHECK_IDS.entries()) {
      await upsertProduct(reorderCheckProduct(id, (REORDER_CHECK_IDS.length - index) * 10), REORDER_CHECK_ACTOR, null);
    }

    const before = await listReorderItems("product", { categoryId: REORDER_CHECK_CATEGORY });
    assert.deepEqual(
      before.map((entry) => entry.id),
      [...REORDER_CHECK_IDS].reverse(),
      "ค่าเริ่มต้นต้องเรียงตาม sort_order (ไม่ใช่ตาม id)",
    );

    /* จัดใหม่เฉพาะ 3 แถวแรก ⇒ แถวสุดท้ายต้องคง sort_order เดิมไว้ */
    const targetIds = parseOrderCsv([...REORDER_CHECK_IDS].reverse().join(","));
    const untouchedId = REORDER_CHECK_UNTOUCHED_ID;
    const orderedIds = targetIds.filter((id) => id !== untouchedId);
    const untouchedBefore = await sortOrderOf(untouchedId);

    const changed = await reorderRows("product", orderedIds, REORDER_CHECK_ACTOR);
    assert.equal(changed, orderedIds.length, "ต้องบันทึกลำดับครบทุกรายการที่ส่งมา");

    const after = await listReorderItems("product", { categoryId: REORDER_CHECK_CATEGORY });
    assert.deepEqual(after.map((entry) => entry.id), [...orderedIds, untouchedId], "ลำดับใหม่ต้องมีผลจริงกับหน้าเว็บ");
    assert.equal(await sortOrderOf(untouchedId), untouchedBefore, "แถวที่ไม่ได้ส่งไปต้องไม่ถูกแตะ");

    assert.equal(await sortOrderOf(orderedIds[0] ?? ""), 1, "แถวแรกที่ส่งไปต้องได้ลำดับ 1");
    assert.equal(await sortOrderOf(orderedIds[1] ?? ""), 2);

    done("จัดลำดับรายการ: อ่านตาม sort_order → ลากเรียง → บันทึกจริง · แถวที่ไม่ส่งไม่ถูกแตะ", "reorderRows · parseOrderCsv");
  } finally {
    for (const id of REORDER_CHECK_IDS) await deleteProduct(id);
    await deleteProductCategory(REORDER_CHECK_CATEGORY);

    assert.equal(
      await countWhere("product where category_id = $1", [REORDER_CHECK_CATEGORY]),
      0,
      "ต้องไม่เหลือสินค้าจัดลำดับทดสอบ",
    );
    assert.equal(
      await countWhere("product_category where id = $1", [REORDER_CHECK_CATEGORY]),
      0,
      "ต้องไม่เหลือหมวดทดสอบ",
    );
  }
}

/**
 * 32) Least privilege ของ connection (รอบที่ 169) — **วงจรจริงกับฐานข้อมูล**
 *
 * พิสูจน์เฉพาะเมื่อตั้ง env ของ role (ไม่ตั้ง = รายงานว่าข้าม — ไม่เงียบ)
 * 1. `PUBLIC_DATABASE_URL` อ่านตารางสาธารณะได้
 * 2. เขียนผ่าน role อ่าน = **ต้องได้ `insufficient_privilege` (42501)** — เขียนได้ = isolation ไม่จริง (แดง)
 * 3. role อ่านต้องอ่านตารางอ่อนไหว (`form_submission`/`admin_session`) ไม่ได้
 * 4. role ฟอร์ม: INSERT ได้ · แก้ได้เฉพาะสถานะอีเมลแจ้งเตือน · อ่าน `admin_user` ไม่ได้
 * ⚠️ ใช้ `update … where false` เป็นตัวยิง (ไม่มี side effect) ⇒ DB ไม่สกปรกแม้สิทธิ์หลุด
 */
function isInsufficientPrivilege(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { readonly code?: unknown }).code === "42501";
}

async function checkLeastPrivilege(): Promise<void> {
  if (!isReadOnlyConfigured()) {
    skip("least privilege: role อ่านอย่างเดียวอ่านได้/เขียนไม่ได้", "ไม่ได้ตั้ง PUBLIC_DATABASE_URL (ดู `npm run db:roles`)");
  } else {
    const readPool = getReadPool();
    const readable = await readPool.query<{ total: string }>("select count(*)::text as total from news");
    assert.ok(Number.parseInt(readable.rows[0]?.total ?? "0", 10) >= 0, "role อ่านอย่างเดียวต้องอ่านตารางสาธารณะได้");

    let writeDenied = false;
    try {
      await readPool.query("update page_document set updated_at = updated_at where false");
    } catch (error) {
      writeDenied = isInsufficientPrivilege(error);
    }
    assert.equal(writeDenied, true, "role อ่านอย่างเดียวต้องเขียนไม่ได้ (คาด insufficient_privilege 42501)");

    for (const table of ["form_submission", "admin_session"]) {
      let denied = false;
      try {
        await readPool.query(`select count(*) from ${table}`);
      } catch (error) {
        denied = isInsufficientPrivilege(error);
      }
      assert.equal(denied, true, `role อ่านต้องเข้าถึงตารางอ่อนไหวไม่ได้: ${table}`);
    }

    done("least privilege: role อ่านอย่างเดียวอ่านได้/เขียนไม่ได้ · ไม่เห็นตารางอ่อนไหว", "42501 · page_document/form_submission/admin_session");
  }

  if (!isFormRoleConfigured()) {
    skip("least privilege: role ฟอร์ม INSERT ได้", "ไม่ได้ตั้ง FORM_DATABASE_URL");
    return;
  }

  const formPool = getFormPool();
  const probeEmail = "check-db-form-role@example.invalid";
  let probeId: number | null = null;
  try {
    const inserted = await formPool.query<{ id: string }>(
      `insert into form_submission (form, email, name, phone, topic, subject, message, payload, consent, status)
       values ('contact', $1, 'probe', '', '', '', '', '{}'::jsonb, true, 'spam')
       returning id`,
      [probeEmail],
    );
    const id = Number.parseInt(inserted.rows[0]?.id ?? "0", 10);
    assert.ok(Number.isFinite(id) && id > 0, "role ฟอร์มต้อง INSERT ได้ (ทางเขียนเดียวของคนนอก)");
    probeId = id;

    await formPool.query("update form_submission set notification_status = notification_status where false");
    let sensitiveUpdateDenied = false;
    try {
      await formPool.query("update form_submission set handled_by = handled_by where false");
    } catch (error) {
      sensitiveUpdateDenied = isInsufficientPrivilege(error);
    }
    assert.equal(sensitiveUpdateDenied, true, "role ฟอร์มต้องแก้ข้อมูลผู้ติดต่อไม่ได้");

    let adminDenied = false;
    try {
      await formPool.query("select count(*) from admin_user");
    } catch (error) {
      adminDenied = isInsufficientPrivilege(error);
    }
    assert.equal(adminDenied, true, "role ฟอร์มต้องอ่านตารางผู้ดูแลไม่ได้");

    done("least privilege: role ฟอร์ม INSERT ได้ · แก้ได้เฉพาะสถานะอีเมล · อ่านตารางอ่อนไหวไม่ได้", "form_submission");
  } finally {
    if (probeId !== null) await getPool().query("delete from form_submission where id = $1", [probeId]);
    assert.equal(await countWhere("form_submission where email = $1", [probeEmail]), 0, "ต้องไม่เหลือแถวทดสอบของ role ฟอร์ม");
  }
}

async function checkAnalyticsMetrics(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query("begin");

    const before = await client.query<{ readonly clicks: string }>(
      `select coalesce(clicks, 0)::text as clicks
         from click_metric_daily
        where day = (statement_timestamp() at time zone 'Asia/Bangkok')::date
          and event_type = 'store_click' and source = 'home' and target_id = 'shopee'`,
    );
    const beforeClicks = Number(before.rows[0]?.clicks ?? "0");

    const accepted = await client.query<{ readonly recorded: boolean }>(
      "select public.record_click_metric($1, $2, $3) as recorded",
      ["store_click", "shopee", "home"],
    );
    assert.equal(accepted.rows[0]?.recorded, true, "store click ที่อนุญาตต้องบันทึกได้");

    const after = await client.query<{ readonly clicks: string }>(
      `select coalesce(clicks, 0)::text as clicks
         from click_metric_daily
        where day = (statement_timestamp() at time zone 'Asia/Bangkok')::date
          and event_type = 'store_click' and source = 'home' and target_id = 'shopee'`,
    );
    assert.ok(Number(after.rows[0]?.clicks ?? "0") >= beforeClicks + 1, "ต้องเพิ่มเฉพาะยอดรวมรายวัน");

    const siteViewBefore = await client.query<{ readonly clicks: string }>(
      `select clicks::text as clicks
         from click_metric_daily
        where day = (statement_timestamp() at time zone 'Asia/Bangkok')::date
          and event_type = 'site_view' and source = 'site' and target_id = 'site'`,
    );
    const beforeSiteViews = Number(siteViewBefore.rows[0]?.clicks ?? "0");
    const siteView = await client.query<{ readonly recorded: boolean }>(
      "select public.record_click_metric($1, $2, $3) as recorded",
      ["site_view", "site", "site"],
    );
    assert.equal(siteView.rows[0]?.recorded, true, "การเปิดหน้าสาธารณะที่ถูกต้องต้องนับเป็น page view");
    const siteViewAfter = await client.query<{ readonly clicks: string }>(
      `select clicks::text as clicks
         from click_metric_daily
        where day = (statement_timestamp() at time zone 'Asia/Bangkok')::date
          and event_type = 'site_view' and source = 'site' and target_id = 'site'`,
    );
    assert.ok(Number(siteViewAfter.rows[0]?.clicks ?? "0") >= beforeSiteViews + 1, "ต้องเพิ่มเฉพาะยอด page view รายวัน");

    for (const invalid of [
      [null, "shopee", "home"],
      ["store_click", "shopee", null],
      ["store_click", "unknown-store", "home"],
      ["site_view", "/en/news/1", "site"],
      ["site_view", "site", "news"],
    ] as const) {
      const rejected = await client.query<{ readonly recorded: boolean }>(
        "select public.record_click_metric($1, $2, $3) as recorded",
        [...invalid],
      );
      assert.equal(rejected.rows[0]?.recorded, false, "event ที่ไม่ถูกต้องต้องถูกปฏิเสธโดยไม่เขียนข้อมูล");
    }

    done("สถิติคลิก/เข้าชม: อนุญาตเฉพาะ event ที่กำหนด · ยอดรวมเพิ่ม · ทดสอบแล้ว rollback");
  } finally {
    try {
      await client.query("rollback");
    } finally {
      client.release();
    }
  }
}

/**
 * 36) ประตูสองทาง + `deleted_by` ของเนื้อหา (รอบที่ 177 — ปิดหนี้รอบ 176)
 *
 * ที่มา: `setProductTrashed()` / `setRecipeTrashed()` / `setNewsTrashed()` เดิมเป็น
 * `update ... where id = $1` **ไม่มีเงื่อนไขสถานะ** ⇒ "กู้คืน" ของที่ยังใช้งานอยู่ก็เข้าเงื่อนไข
 * (ไม่มีอะไรเสียหายเพราะค่าเท่าเดิม แต่หลักการโปรเจกต์คือ **ประตูต้องอยู่ที่ SQL** ไม่ใช่ที่ UI)
 * และตารางเนื้อหาไม่มี `deleted_by` ⇒ หน้าถังขยะโชว์ "ทำโดย" จาก `updated_by` (เปลี่ยนได้ถ้ามีคนแก้ของในถัง)
 *
 * วงจรนี้พิสูจน์ 5 ข้อกับ DB จริง
 *   1. กู้คืนของที่ **ยังใช้งานอยู่** = `false` และไม่ถูกแตะ
 *   2. ย้ายเข้าถัง = `true` + `deleted_by` = ผู้ทำ
 *   3. ย้ายเข้าซ้ำ = `false` + **เวลาที่ลบเดิมและชื่อคนที่ลบไม่ถูกทับ**
 *   4. กู้คืน = `true` + **ล้างทั้ง `deleted_at` และ `deleted_by`** (เป็นคู่กันเสมอ)
 *   5. หน้าถังขยะอ่าน `deleted_by` ของแถวนั้นได้ (ไม่ใช่ `updated_by` ของคนที่มาแก้ทีหลัง)
 */
async function checkContentTrashGuard(): Promise<void> {
  const categoryId = await firstCategoryIdOrSkip("ประตูสองทางของถังขยะเนื้อหา — ใช้หมวดสินค้าจริง");
  if (categoryId === "") return;

  const actor = "check-db-trash-guard@example.invalid";
  const secondActor = "check-db-trash-guard-2@example.invalid";
  const productId = "p999992";
  let newsId = "";
  let recipeId = "";

  const trashedByOf = async (table: "product" | "recipe" | "news", id: string): Promise<{ at: Date | null; by: string | null }> => {
    const { rows } = await getPool().query<{ deleted_at: Date | null; deleted_by: string | null }>(
      `select deleted_at, deleted_by from ${table} where id = $1`,
      [id],
    );
    const row = rows[0];
    return { at: row?.deleted_at ?? null, by: row?.deleted_by ?? null };
  };

  try {
    await upsertProduct(
      {
        id: productId,
        categoryId,
        sourceId: "",
        sourceUrl: "",
        nameTh: "ทดสอบประตูสองทางถังขยะ",
        nameEn: "",
        groupTh: "",
        groupEn: "",
        taglineTh: "",
        taglineEn: "",
        detailsTh: "",
        allergensTh: "",
        netWeightTh: "",
        fdaNumber: "",
        packagingTh: "",
        detailsEn: "",
        allergensEn: "",
        netWeightEn: "",
        packagingEn: "",
        sortOrder: -99992,
      },
      actor,
      null,
      { imageMode: "keep" },
    );
    newsId = await createNewsForAdmin(
      {
        titleTh: "ข่าวทดสอบประตูสองทาง",
        titleEn: "",
        excerptTh: "",
        excerptEn: "",
        coverPath: null,
        publishedLocal: "2026-06-04T10:30",
        status: "published",
        body: [{ type: "paragraph", text: "ทดสอบประตูสองทางถังขยะ" }],
      },
      actor,
    );
    recipeId = await createRecipeForAdmin(
      {
        titleTh: "เมนูทดสอบประตูสองทาง",
        titleEn: "",
        videoId: "dQw4w9WgXcQ",
        publishedOn: "2018-10-09",
        sortOrder: 996,
        coverPath: null,
        status: "published",
      },
      actor,
    );

    /* 1) กู้คืนของที่ยังใช้งานอยู่ = false และต้องไม่ถูกแตะ (เดิมจะ update ทับเงียบ ๆ) */
    assert.equal(await setProductTrashed(productId, false, actor), false, "กู้คืนสินค้าที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await setRecipeTrashed(recipeId, false, actor), false, "กู้คืนเมนูที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await setNewsTrashed(newsId, false, actor), false, "กู้คืนข่าวที่ใช้งานอยู่ต้องไม่สำเร็จ");
    for (const [table, id] of [["product", productId], ["recipe", recipeId], ["news", newsId]] as const) {
      const state = await trashedByOf(table, id);
      assert.equal(state.at, null, `${table}: ยังต้องใช้งานอยู่ (ไม่ถูกแตะ)`);
      assert.equal(state.by, null, `${table}: deleted_by ต้องยังเป็น null`);
    }

    /* 2) ย้ายเข้าถัง = true + บันทึกชื่อผู้ทำ */
    assert.equal(await setProductTrashed(productId, true, actor), true, "ย้ายสินค้าเข้าถังต้องสำเร็จ");
    assert.equal(await setRecipeTrashed(recipeId, true, actor), true, "ย้ายเมนูเข้าถังต้องสำเร็จ");
    assert.equal(await setNewsTrashed(newsId, true, actor), true, "ย้ายข่าวเข้าถังต้องสำเร็จ");
    for (const [table, id] of [["product", productId], ["recipe", recipeId], ["news", newsId]] as const) {
      const state = await trashedByOf(table, id);
      assert.ok(state.at !== null, `${table}: ต้องมี deleted_at`);
      assert.equal(state.by, actor, `${table}: ต้องบันทึก deleted_by = ผู้ทำ`);
    }

    /* 3) ย้ายเข้าซ้ำ = false + ไม่ทับเวลาที่ลบเดิม/ชื่อคนเดิม */
    const beforeRetrash = await trashedByOf("product", productId);
    assert.equal(await setProductTrashed(productId, true, secondActor), false, "ย้ายเข้าถังซ้ำต้องไม่สำเร็จ");
    const afterRetrash = await trashedByOf("product", productId);
    assert.equal(afterRetrash.by, actor, "ชื่อคนลบเดิมต้องไม่ถูกทับ");
    assert.equal(afterRetrash.at?.getTime(), beforeRetrash.at?.getTime(), "เวลาที่ลบเดิมต้องไม่ถูกทับ");

    /* 4) กู้คืน = true + ล้างทั้งคู่ (deleted_at/deleted_by เป็นคู่กันเสมอ) */
    assert.equal(await setProductTrashed(productId, false, secondActor), true, "กู้คืนสินค้าในถังต้องสำเร็จ");
    assert.equal(await setRecipeTrashed(recipeId, false, secondActor), true, "กู้คืนเมนูในถังต้องสำเร็จ");
    assert.equal(await setNewsTrashed(newsId, false, secondActor), true, "กู้คืนข่าวในถังต้องสำเร็จ");
    for (const [table, id] of [["product", productId], ["recipe", recipeId], ["news", newsId]] as const) {
      const state = await trashedByOf(table, id);
      assert.equal(state.at, null, `${table}: กู้คืนแล้วต้องไม่มี deleted_at`);
      assert.equal(state.by, null, `${table}: กู้คืนแล้วต้องล้าง deleted_by ด้วย (เป็นคู่กัน)`);
    }

    /* 5) หน้าถังขยะอ่าน deleted_by ของแถวได้ — และ "ไม่ใช่" updated_by ของคนที่มาแก้ทีหลัง */
    await setNewsTrashed(newsId, true, actor);
    /* จำลอง "มีคนแก้ของที่อยู่ในถัง" (สิ่งที่ทำให้ updated_by เพี้ยนจากคนลบ) */
    await getPool().query("update news set updated_by = $2 where id = $1", [newsId, secondActor]);

    const rows = await listContentTrash();
    const row = rows.find((item) => item.id === newsId);
    assert.ok(row !== undefined, "ข่าวในถังต้องโผล่ในรายการของตารางรวม");
    assert.equal(row.deletedBy, actor, "ตารางรวมต้องโชว์ 'คนลบ' (deleted_by) ไม่ใช่ 'คนแก้ทีหลัง' (updated_by)");

    done(
      "ประตูสองทาง + deleted_by ของเนื้อหา",
      "กู้คืนของที่ใช้งานอยู่ = false · ย้ายเข้าซ้ำไม่ทับค่าเดิม · กู้คืนล้าง deleted_at+deleted_by · ตารางรวมโชว์คนลบจริง",
    );
  } finally {
    await getPool().query("delete from product where id = $1", [productId]);
    if (newsId !== "") await deleteNews(newsId);
    if (recipeId !== "") await deleteRecipe(recipeId);

    assert.equal(await countWhere("product where id like 'p99999%'", []), 0, "ต้องไม่เหลือสินค้าทดสอบ");
  }
}

/**
 * 37) ถังขยะสไลด์ใน **ตารางรวม** `/admin/trash` (รอบที่ 237)
 *
 * ที่มา: สไลด์มีถังขยะของตัวเองตั้งแต่รอบที่ 186 (กู้คืน/ลบถาวรในหน้า `/admin/hero`)
 * แต่ **มติเจ้าของรอบที่ 176 "เห็นและจัดการจากที่เดียว" ถูกเขียนก่อนสไลด์มีถัง** ⇒
 * `/admin/trash` ไม่เคยมีแถวสไลด์ และตัวนับบนการ์ด `/admin` ก็นับไม่รวม ⇒ ยอดรวมไม่ตรงกับของจริง
 *
 * วงจรนี้พิสูจน์ 5 ข้อกับ DB จริง
 *   1. ของที่ยังใช้งานอยู่ **ไม่โผล่** ในรายการถัง
 *   2. ย้ายเข้าถัง ⇒ โผล่ในตารางรวมด้วยชนิด `slide` + ป้ายที่อ่านได้ + วันที่แปลงได้ + ชื่อคนลบ
 *   3. **ตัวนับเพิ่มตรง 1** (ใช้ผลต่าง — ฐานข้อมูลจริงอาจมีของของคนอื่นอยู่ในถัง)
 *   4. ประตู fail-closed: กู้คืน/ลบถาวรของที่ **ยังใช้งานอยู่** = `false` และไม่ถูกแตะ
 *   5. กู้คืน ⇒ กลับมาใช้งาน + หลุดจากถัง · ลบถาวร ⇒ แถวหายจริง (เรียกซ้ำ = `false`)
 */
async function checkHeroTrashTable(): Promise<void> {
  const actor = "check-db-hero-trash-table@example.invalid";
  const createdIds: string[] = [];

  try {
    const trashedId = await createHeroPageSlide(actor);
    assert.ok(trashedId !== null, "ต้องสร้างสไลด์ทดสอบใบที่ 1 ได้");
    const activeId = await createHeroPageSlide(actor);
    assert.ok(activeId !== null, "ต้องสร้างสไลด์ทดสอบใบที่ 2 ได้");
    createdIds.push(trashedId, activeId);

    const beforeStats = await heroTrashStats();

    /* 1) ยังไม่ย้ายเข้า ⇒ ต้องไม่โผล่ในรายการถัง */
    assert.equal(
      (await listHeroTrash()).some((entry) => entry.id === trashedId),
      false,
      "สไลด์ที่ยังใช้งานอยู่ต้องไม่อยู่ในรายการถัง",
    );

    /* 2) ย้ายเข้าถัง ⇒ โผล่ในตารางรวมพร้อมข้อมูลที่อ่านได้ */
    assert.equal(await trashHeroPageSlide(trashedId, actor), true, "ย้ายสไลด์เข้าถังต้องสำเร็จ");
    const row = (await listHeroTrash()).find((entry) => entry.id === trashedId);
    assert.ok(row !== undefined, "สไลด์ในถังต้องโผล่ในรายการของตารางรวม");
    assert.equal(row.kind, "slide", "ชนิดต้องเป็น slide (ไม่ใช่ product/news)");
    assert.ok(row.label.trim() !== "", "ต้องมีป้ายชื่อให้คนอ่าน (ไม่ว่าง)");
    assert.equal(Number.isNaN(new Date(row.deletedAt).getTime()), false, "วันที่ต้องแปลงได้ (pg คืน Date ⇒ ชั้นข้อมูลต้องทำเป็น ISO)");
    assert.equal(row.deletedBy, actor, "ต้องบันทึกคนลบไว้ตรวจย้อนหลัง");

    /* 3) ตัวนับเพิ่มตรง 1 (ใช้ผลต่าง ไม่พึ่งสภาพแวดล้อมว่าง — บทเรียนรอบ 127) */
    const afterStats = await heroTrashStats();
    assert.equal(afterStats.slide - beforeStats.slide, 1, "ตัวนับสไลด์ในถังต้องเพิ่ม 1");
    assert.equal(afterStats.total - beforeStats.total, 1, "ยอดรวมของถังสไลด์ต้องเพิ่ม 1");

    /* 4) fail-closed: ของที่ยังใช้งานอยู่ต้องไม่ถูกแตะ */
    assert.equal(await restoreHeroTrashItem(activeId, actor), false, "กู้คืนสไลด์ที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await deleteHeroTrashItemPermanently(activeId, actor), false, "ลบถาวรสไลด์ที่ใช้งานอยู่ต้องไม่สำเร็จ");
    assert.equal(await countWhere("hero_slide where id = $1 and deleted_at is null", [activeId]), 1, "สไลด์ที่ใช้งานอยู่ต้องอยู่ครบ");

    /* 5ก) กู้คืนจากตารางรวม ⇒ กลับมาใช้งาน + หลุดจากถัง */
    assert.equal(await restoreHeroTrashItem(trashedId, actor), true, "กู้คืนสไลด์จากตารางรวมต้องสำเร็จ");
    assert.equal(
      await countWhere("hero_slide where id = $1 and deleted_at is null", [trashedId]),
      1,
      "กู้คืนแล้วต้องใช้งานได้ตามเดิม",
    );
    assert.equal(await restoreHeroTrashItem(trashedId, actor), false, "เรียกกู้คืนซ้ำต้องไม่สำเร็จ (ไม่อยู่ในถังแล้ว)");
    assert.equal(
      (await listHeroTrash()).some((entry) => entry.id === trashedId),
      false,
      "กู้คืนแล้วต้องหลุดจากรายการถัง",
    );

    /* 5ข) ลบถาวรจากตารางรวม ⇒ แถวหายจริง */
    assert.equal(await trashHeroPageSlide(trashedId, actor), true, "ย้ายเข้าถังอีกครั้งต้องสำเร็จ");
    assert.equal(await deleteHeroTrashItemPermanently(trashedId, actor), true, "ลบถาวรสไลด์ในถังต้องสำเร็จ");
    assert.equal(await countWhere("hero_slide where id = $1", [trashedId]), 0, "ลบถาวรแล้วแถวต้องหายจริง");
    assert.equal(await deleteHeroTrashItemPermanently(trashedId, actor), false, "ลบซ้ำต้องไม่สำเร็จ");

    done(
      "ตารางรวมถังขยะสไลด์: อ่าน/กู้คืน/ลบถาวรจากที่เดียว",
      "ของใช้งานอยู่ไม่โผล่ · ตัวนับตรง · ประตู 'อยู่ในถัง' กันของใช้งานอยู่ · กู้คืนแล้วหลุดจากถัง · ลบถาวรหายจริง",
    );
  } finally {
    await getPool().query("delete from hero_slide where id = any($1::text[])", [createdIds]);
    assert.equal(
      await countWhere("hero_slide where id = any($1::text[])", [createdIds]),
      0,
      "ต้องไม่เหลือสไลด์ทดสอบ",
    );
  }
}

/**
 * 38) **หมวดสินค้า** (มติเจ้าของ D25 · รอบที่ 264): เพิ่ม → ขึ้นเว็บ → ซ่อน/แสดง → แก้ → จัดลำดับ →
 *     คืนค่าเริ่มต้นถาวร → พรีเซ็ต — และ **คืนสภาพข้อมูลจริงทุกอย่าง**
 *
 * ทำไมต้องมีรอบนี้: ตรรกะ "หมวดใหม่ขึ้นเว็บได้ / ซ่อนแล้วหาย / คืนค่าเริ่มต้น" อยู่ที่ **SQL + ชั้นข้อมูล**
 * (`lib/products/repository.ts` · `lib/products/categories-repository.ts`) — ถ้าลืมกรอง `is_hidden`
 * ที่คำสั่งอ่านใด หมวดที่ซ่อนจะหลุดขึ้นเว็บเงียบ ๆ (หรือหมวดใหม่ไม่โผล่ทั้งที่มีข้อมูล)
 * ⚠️ **ห้ามลบหมวดจากแอป** (มติ D25 ข้อ 3) ⇒ การทดสอบลบแถวทดสอบด้วย SQL ตรง ๆ แล้วพิสูจน์ว่ากลับมาเท่าเดิม
 * ⚠️ ต้องมีข้อมูลจริง (หมวด/สินค้า) — CI ที่ไม่มีข้อมูลต้อง **ข้ามอย่างเปิดเผย** (บทเรียนรอบที่ 261)
 * ⚠️ ค่าคงที่ของวงจรนี้ประกาศไว้ **ก่อน `await main()`** (กัน TDZ — บทเรียนรอบที่ 78)
 */

async function checkProductCategories(): Promise<void> {
  const before = await listAdminCategories();
  if (before.length === 0) {
    skip("หมวดสินค้า", "ฐานข้อมูลนี้ยังไม่มีหมวด (ต้องรัน `products:import` ก่อน)");
    return;
  }

  const baseline = before.length;
  const publicBefore = (await listProductCategoryCards()).map((card) => card.id);
  const sample = before[0];
  assert.ok(sample !== undefined);
  const sampleLogoMediaId = sample.logoPath === null ? null : sample.logoPath.replace(/^\/media\//, "");
  let presetId = "";

  try {
    /* 1) เพิ่มหมวดใหม่ — id ซ้ำต้องไม่ทับของเดิม (unique key ที่ฐานข้อมูล) */
    const input = {
      id: CATEGORY_CHECK_ID,
      nameTh: "หมวดทดสอบ",
      nameEn: "Check category",
      descriptionTh: "คำอธิบายทดสอบ",
      descriptionEn: "",
      sortOrder: 900,
      imageMediaId: sampleLogoMediaId,
      logoMediaId: sampleLogoMediaId,
    };
    assert.equal(await createProductCategoryAdmin(input, CATEGORY_CHECK_ACTOR), true, "เพิ่มหมวดใหม่ต้องสำเร็จ");
    assert.equal(await createProductCategoryAdmin(input, CATEGORY_CHECK_ACTOR), false, "เพิ่ม id ซ้ำต้องไม่ทับของเดิม");
    assert.equal((await listAdminCategories()).length, baseline + 1, "จำนวนหมวดต้องเพิ่มขึ้น 1");
    assert.ok((await listCategoryIds()).includes(CATEGORY_CHECK_ID), "ตัวอ่าน id ต้องเห็นหมวดใหม่");

    /* 2) หมวดใหม่ (มีภาพ) ต้องขึ้นหน้าเว็บ และ **หมวดเดิมต้องไม่หาย** */
    const publicAfterCreate = (await listProductCategoryCards()).map((card) => card.id);
    assert.ok(publicAfterCreate.includes(CATEGORY_CHECK_ID), "หมวดใหม่ที่มีภาพต้องขึ้นหน้าเว็บ");
    assert.deepEqual(
      [...publicAfterCreate].filter((id) => id !== CATEGORY_CHECK_ID),
      [...publicBefore],
      "หมวดเดิมต้องอยู่ครบและลำดับเดิม",
    );

    /* 3) ซ่อนจากเว็บ ⇒ หลุดจากหน้าเว็บ + ตัวอ่านสาธารณะบอกว่าซ่อน (มติ D25 ข้อ 3) */
    assert.equal(await setCategoryHidden(CATEGORY_CHECK_ID, true, CATEGORY_CHECK_ACTOR), true, "ซ่อนต้องสำเร็จ");
    assert.equal(
      (await listProductCategoryCards()).some((card) => card.id === CATEGORY_CHECK_ID),
      false,
      "หมวดที่ซ่อนต้องไม่ขึ้นหน้าเว็บ",
    );
    assert.equal((await loadProductCategory(CATEGORY_CHECK_ID))?.isHidden, true, "ตัวอ่านสาธารณะต้องบอกว่าถูกซ่อน");

    /* 4) แสดงกลับ + แก้ชื่อ/คำอธิบาย/ลำดับ */
    assert.equal(await setCategoryHidden(CATEGORY_CHECK_ID, false, CATEGORY_CHECK_ACTOR), true, "แสดงกลับต้องสำเร็จ");
    assert.equal(
      (await listProductCategoryCards()).some((card) => card.id === CATEGORY_CHECK_ID),
      true,
      "แสดงกลับแล้วต้องขึ้นเว็บเหมือนเดิม",
    );
    assert.equal(
      await updateProductCategoryAdmin(
        {
          id: CATEGORY_CHECK_ID,
          nameTh: "หมวดทดสอบ (แก้)",
          nameEn: "Check category",
          descriptionTh: "แก้แล้ว",
          descriptionEn: "",
          sortOrder: 901,
          isHidden: false,
        },
        CATEGORY_CHECK_ACTOR,
      ),
      true,
      "บันทึกค่าหมวดต้องสำเร็จ",
    );
    const edited = await loadAdminCategory(CATEGORY_CHECK_ID);
    assert.equal(edited?.nameTh, "หมวดทดสอบ (แก้)", "อ่านกลับต้องได้ชื่อที่แก้");
    assert.equal(edited?.sortOrder, 901, "อ่านกลับต้องได้ลำดับที่แก้");

    /* 5) จัดลำดับด้วยเครื่องมือกลาง — ส่งเฉพาะหมวดทดสอบ ⇒ หมวดจริงไม่ถูกแตะ */
    assert.equal(await reorderRows("category", [CATEGORY_CHECK_ID], CATEGORY_CHECK_ACTOR), 1, "จัดลำดับต้องเขียน 1 แถว");
    assert.equal((await loadAdminCategory(CATEGORY_CHECK_ID))?.sortOrder, 1, "ลำดับใหม่ต้องเป็น 1");

    /* 6) ค่าเริ่มต้นถาวร: คืนค่าแล้วได้ค่าตรงกับชุดที่เก็บไว้จริง ๆ แล้ว **เขียนค่าจริงกลับ** */
    const defaults = await listCategoryDefaults();
    const target = defaults.find((row) => row.id === sample.id);
    if (target === undefined) {
      skip("ค่าเริ่มต้นถาวรของหมวด", "ยังไม่ได้รัน `products:category-defaults`");
    } else {
      const original = {
        nameTh: sample.nameTh,
        nameEn: sample.nameEn,
        descriptionTh: sample.descriptionTh,
        descriptionEn: sample.descriptionEn,
        sortOrder: sample.sortOrder,
        isHidden: sample.isHidden,
      };
      try {
        assert.equal(await restoreCategoryFromDefault(sample.id, CATEGORY_CHECK_ACTOR), true, "คืนค่าเริ่มต้นต้องสำเร็จ");
        const restored = await loadAdminCategory(sample.id);
        assert.equal(restored?.nameTh, target.nameTh, "ชื่อต้องกลับไปเท่าค่าเริ่มต้น");
        assert.equal(restored?.sortOrder, target.sortOrder, "ลำดับต้องกลับไปเท่าค่าเริ่มต้น");
        assert.equal(restored?.isHidden, false, "คืนค่าเริ่มต้น = กลับมาแสดงบนเว็บ");
      } finally {
        assert.equal(
          await updateProductCategoryAdmin({ id: sample.id, ...original }, CATEGORY_CHECK_ACTOR),
          true,
          "ต้องคืนค่าจริงของหมวดนั้นได้",
        );
      }
    }

    /* 7) พรีเซ็ต: ชื่อซ้ำ = เขียนทับชุดเดิม → ใช้ชุด → ลบชุด */
    const payload = categoryPresetPayload([
      {
        id: CATEGORY_CHECK_ID,
        nameTh: "จากชุด",
        nameEn: "From preset",
        descriptionTh: "ชุด",
        descriptionEn: "",
        imageMediaId: sampleLogoMediaId,
        logoMediaId: sampleLogoMediaId,
        sortOrder: 902,
        isHidden: false,
        heroBackground: "",
        introBackground: "",
        productsBackground: "",
      },
    ]);
    presetId = await saveCategoryPreset(CATEGORY_PRESET_CHECK_NAME, payload, CATEGORY_CHECK_ACTOR);
    const savedAgain = await saveCategoryPreset(CATEGORY_PRESET_CHECK_NAME, payload, CATEGORY_CHECK_ACTOR);
    assert.equal(savedAgain, presetId, "ชื่อชุดซ้ำต้องเขียนทับชุดเดิม (id เดิม)");
    assert.ok(
      (await listCategoryPresets()).some((preset) => preset.id === presetId),
      "ชุดที่บันทึกต้องอ่านกลับได้",
    );

    const applied = await applyCategoryPreset(payload, CATEGORY_CHECK_ACTOR);
    assert.equal(applied.applied, 1, "ใช้ชุดต้องเขียน 1 หมวด");
    assert.deepEqual([...applied.skipped], [], "ไม่มีหมวดที่ถูกข้าม (หมวดทดสอบมีอยู่จริง)");
    assert.equal((await loadAdminCategory(CATEGORY_CHECK_ID))?.nameTh, "จากชุด", "ใช้ชุดแล้วค่าต้องเปลี่ยนตามชุด");

    done(
      "หมวดสินค้า: เพิ่ม → ขึ้นเว็บ → ซ่อน/แสดง → แก้ → จัดลำดับ → คืนค่าเริ่มต้น → พรีเซ็ต",
      "หมวดใหม่ขึ้นเว็บได้ · ซ่อนแล้วหาย · คืนค่าเริ่มต้นตรงชุดถาวร · หมวดจริงไม่ถูกแตะ",
    );
  } finally {
    /* ⚠️ รอบที่ 281: ต้องเก็บกวาด **หน้าตัวสร้าง** ด้วย (การสร้างหมวดทำให้เกิดแถว `page` ให้เอง) */
    await removeTestCategory(CATEGORY_CHECK_ID);
    if (presetId !== "") await deleteCategoryPreset(presetId);

    assert.equal(await countWhere("product_category where id = $1", [CATEGORY_CHECK_ID]), 0, "ต้องไม่เหลือหมวดทดสอบ");
    assert.equal(
      await countWhere("page where id = $1", [productDetailPageId(CATEGORY_CHECK_ID)]),
      0,
      "ต้องไม่เหลือหน้าตัวสร้างของหมวดทดสอบ (บทเรียนรอบที่ 281)",
    );
    assert.equal(
      await countWhere("product_category_preset where name = $1", [CATEGORY_PRESET_CHECK_NAME]),
      0,
      "ต้องไม่เหลือชุดทดสอบ",
    );
    assert.equal((await listAdminCategories()).length, baseline, "จำนวนหมวดต้องกลับมาเท่าเดิม");
  }
}


/**
 * 39) **ประกาศรับสมัครงาน** (มติเจ้าของ D26 · รอบที่ 265): สร้าง → ขึ้นเว็บตามสถานะ → แก้ → จัดลำดับ →
 *     ถังขยะ/กู้คืน → ลบถาวร (ประตู SQL) → ตัวนำเข้าไม่ทับงานคน
 *
 * ทำไมต้องมีรอบนี้: ตรรกะ "ร่าง/ถังขยะ" และ "นำเข้าไม่ทับงานคน" อยู่ที่ **SQL**
 * (`lib/careers/repository.ts`) — ถ้าลืมกรองที่คำสั่งอ่านใด ประกาศร่างจะหลุดขึ้นหน้า /careers
 * และถ้าโหมดนำเข้าลืมคง `updated_at/by` การนำเข้าครั้งที่ 2 จะทับงานที่ฝ่ายบุคคลแก้ไว้
 * ⚠️ ใช้ **ประตูอ่านสาธารณะจริง** (`listJobPostings()` → role อ่านอย่างเดียว) ในการพิสูจน์ว่าเห็น/ไม่เห็น
 */
async function checkJobPostings(): Promise<void> {
  const base: JobWriteInput = {
    id: JOB_CHECK_ID,
    titleTh: "ประกาศทดสอบ",
    titleEn: "Check posting",
    departmentTh: "ฝ่ายทดสอบ",
    departmentEn: "Check dept",
    openings: 2,
    gender: "any",
    ageTh: "",
    ageEn: "",
    qualificationsTh: "ป.ตรี",
    qualificationsEn: "",
    experienceTh: "",
    experienceEn: "",
    postedAt: null,
    sortOrder: 900,
    status: "draft",
  };

  try {
    /* 1) สร้างเป็น "ฉบับร่าง" ⇒ หน้าเว็บต้องไม่เห็น */
    assert.equal(await createJobPosting(base, JOB_CHECK_ACTOR), true, "สร้างประกาศต้องสำเร็จ");
    assert.equal(await createJobPosting(base, JOB_CHECK_ACTOR), false, "สร้างรหัสซ้ำต้องไม่ทับของเดิม");
    assert.equal(
      (await listJobPostings()).some((row) => row.id === JOB_CHECK_ID),
      false,
      "ฉบับร่างต้องไม่ขึ้นเว็บ (อ่านผ่านประตูสาธารณะ)",
    );

    /* 2) เผยแพร่ ⇒ ขึ้นเว็บ + อ่านกลับได้ครบ */
    assert.equal(await updateJobPosting({ ...base, status: "published" }, JOB_CHECK_ACTOR), true, "บันทึกสถานะต้องสำเร็จ");
    assert.equal(
      (await listJobPostings()).some((row) => row.id === JOB_CHECK_ID),
      true,
      "เผยแพร่แล้วต้องขึ้นเว็บ",
    );
    const loaded = await loadJobPostingForAdmin(JOB_CHECK_ID);
    assert.equal(loaded?.status, "published");
    assert.equal(loaded?.openings, 2);
    assert.equal(loaded?.gender, "any");
    assert.ok((loaded?.updatedAt ?? "").length > 0, "ต้องมีเวลาแก้ไขล่าสุด (แปลง Date → ISO ที่ชั้นข้อมูล)");

    /* 3) จัดลำดับด้วยเครื่องมือกลาง (เฉพาะแถวทดสอบ ⇒ ของจริงไม่ถูกแตะ) */
    await createJobPosting({ ...base, id: JOB_CHECK_ID_2, sortOrder: 950, titleTh: "ประกาศทดสอบ 2" }, JOB_CHECK_ACTOR);
    const first = nextJobSortOrder([{ id: JOB_CHECK_ID, sortOrder: 900 }]);
    assert.equal(first, 910, "ลำดับถัดไปต้องต่อท้ายของเดิม");
    assert.equal(await reorderRows("job", [JOB_CHECK_ID_2, JOB_CHECK_ID], JOB_CHECK_ACTOR), 2, "จัดลำดับต้องเขียน 2 แถว");
    assert.equal((await loadJobPostingForAdmin(JOB_CHECK_ID_2))?.sortOrder, 1, "แถวแรกของรายการต้องได้ลำดับ 1");
    assert.ok((await listJobPostingIds()).includes(JOB_CHECK_ID), "ตัวอ่านรหัสต้องเห็นประกาศทดสอบ");

    /* 4) ถังขยะ: ประตูสองทาง + บันทึกคนลบ */
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, false, JOB_CHECK_ACTOR), false, "กู้คืนของที่ใช้งานอยู่ = ต้องไม่สำเร็จ");
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, true, JOB_CHECK_ACTOR), true, "ย้ายเข้าถังต้องสำเร็จ");
    assert.equal(
      (await listJobPostings()).some((row) => row.id === JOB_CHECK_ID),
      false,
      "ของในถังต้องหายจากหน้าเว็บ",
    );
    const trashed = await loadJobPostingForAdmin(JOB_CHECK_ID);
    assert.equal(trashed?.deletedBy, JOB_CHECK_ACTOR, "ต้องบันทึกคนลบ");
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, true, JOB_CHECK_ACTOR), false, "ย้ายซ้ำต้องไม่ทับเวลา/ชื่อคนลบเดิม");
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, false, JOB_CHECK_ACTOR), true, "กู้คืนต้องสำเร็จ");
    assert.equal((await loadJobPostingForAdmin(JOB_CHECK_ID))?.deletedBy, null, "กู้คืนแล้วต้องล้างคนลบ");
    assert.equal(
      (await listJobPostings()).some((row) => row.id === JOB_CHECK_ID),
      true,
      "กู้คืนแล้วต้องกลับขึ้นเว็บ",
    );

    /* 5) ลบถาวร: ของที่ใช้งานอยู่ลบไม่ได้ (ประตูอยู่ที่ SQL) */
    assert.equal(await deleteJobForever(JOB_CHECK_ID), false, "ลบถาวรของที่ยังใช้งานอยู่ = ต้องไม่สำเร็จ");

    /* 6) ตัวนำเข้า: คงงานที่คนแก้ไว้ (เทียบ updated_by) — และ `replace` ทับจริง */
    await updateJobPosting({ ...base, titleTh: "แก้โดยคน", status: "published" }, JOB_CHECK_ACTOR);
    const protectedResult = await upsertJobPosting({ ...base, titleTh: "จากตัวนำเข้า" }, JOB_CHECK_IMPORTER, "protect-edited");
    assert.equal(protectedResult.protectedEdit, true, "ต้องรู้ว่าได้กันงานคนไว้");
    assert.equal((await loadJobPostingForAdmin(JOB_CHECK_ID))?.titleTh, "แก้โดยคน", "โหมดนำเข้าต้องไม่ทับงานคน");
    const forced = await upsertJobPosting({ ...base, titleTh: "จากตัวนำเข้า" }, JOB_CHECK_IMPORTER, "replace");
    assert.equal(forced.protectedEdit, false, "โหมด replace ต้องไม่รายงานว่ากันไว้");
    assert.equal((await loadJobPostingForAdmin(JOB_CHECK_ID))?.titleTh, "จากตัวนำเข้า", "โหมด replace ต้องทับจริง");

    /*
      6b) แถวเดิมอยู่ในถังขยะ + นำเข้าด้วย id คงที่ = ต้องข้ามและรายงาน "ซ้ำในถังขยะ" (ไม่กู้คืนเอง)
      เคสจริง 2026-12-24: ย้ายของเก่าเข้าถังแล้วนำเข้าไฟล์ใหม่ ⇒ รายการที่ซ้ำถูกข้ามและต้องแจ้งผู้ใช้ให้ชัด
    */
    await updateJobPosting({ ...base, titleTh: "ของเก่าในถัง" }, JOB_CHECK_ACTOR);
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, true, JOB_CHECK_ACTOR), true, "ย้ายเข้าถังก่อนทดสอบนำเข้า");
    const trashedResult = await upsertJobPosting(
      { ...base, titleTh: "จากตัวนำเข้าหลังถัง" },
      JOB_CHECK_IMPORTER,
      "protect-edited",
    );
    assert.equal(trashedResult.trashedDuplicate, true, "ต้องรายงานว่ามีรายการซ้ำอยู่ในถังขยะ");
    assert.equal(trashedResult.protectedEdit, false, "แถวในถังไม่ใช่ 'งานคนที่ต้องป้องกัน'");
    const trashedRow = await loadJobPostingForAdmin(JOB_CHECK_ID);
    assert.notEqual(trashedRow?.deletedAt, null, "ต้องคงอยู่ในถัง (ไม่กู้คืนเอง)");
    assert.equal(trashedRow?.deletedBy, JOB_CHECK_ACTOR, "ต้องคงคนลบเดิม");
    assert.equal(trashedRow?.titleTh, "ของเก่าในถัง", "ต้องไม่เขียนทับข้อมูลในถัง");

    /* 7) นำเข้าหลายแถวใน transaction เดียว + วันที่ถูกอ่านกลับ + ป้องกันแก้มือ */
    const batch = [
      { ...base, id: JOB_CHECK_BATCH_IDS[0], titleTh: "Batch 1", postedAt: "2026-11-14T01:23:00.000Z" },
      { ...base, id: JOB_CHECK_BATCH_IDS[1], titleTh: "Batch 2" },
    ] as const;
    const batchResult = await upsertJobPostings(batch, JOB_CHECK_IMPORTER, "protect-edited");
    assert.equal(batchResult.length, 2);
    assert.ok(batchResult.every((result) => result.created), "นำเข้าชุดใหม่ต้องสร้างครบทุกแถว");
    assert.equal(
      (await loadJobPostingForAdmin(JOB_CHECK_BATCH_IDS[0]))?.postedAt,
      "2026-11-14T01:23:00.000Z",
      "วันที่ประกาศต้องอ่านกลับเป็น ISO",
    );
    assert.equal(
      await updateJobPosting({ ...batch[0], titleTh: "แก้โดยคน" }, JOB_CHECK_ACTOR),
      true,
      "แก้ประกาศนำเข้าด้วยมือได้",
    );
    const repeatedBatch = await upsertJobPostings(batch, JOB_CHECK_IMPORTER, "protect-edited");
    assert.equal(repeatedBatch[0]?.protectedEdit, true, "นำเข้าซ้ำต้องป้องกันแถวที่แก้ด้วยมือ");
    assert.equal(
      (await loadJobPostingForAdmin(JOB_CHECK_BATCH_IDS[0]))?.titleTh,
      "แก้โดยคน",
      "ข้อมูลที่แก้ด้วยมือต้องไม่ถูกทับ",
    );
    assert.equal((await loadJobPostingForAdmin(JOB_CHECK_BATCH_IDS[1]))?.titleTh, "Batch 2");

    /* 8) เผยแพร่ที่เลือกและทั้งหมด; transaction rollback เพื่อไม่แตะร่างจริงในฐานข้อมูล */
    assert.equal(
      await createJobPosting(
        { ...base, id: JOB_CHECK_BULK_IDS[0], titleTh: "Bulk draft" },
        JOB_CHECK_ACTOR,
      ),
      true,
    );
    assert.equal(
      await createJobPosting(
        { ...base, id: JOB_CHECK_BULK_IDS[1], titleTh: "Bulk published", status: "published" },
        JOB_CHECK_ACTOR,
      ),
      true,
    );
    assert.equal(
      await createJobPosting(
        { ...base, id: JOB_CHECK_BULK_IDS[2], titleTh: "Bulk trash" },
        JOB_CHECK_ACTOR,
      ),
      true,
    );
    assert.equal(await setJobPostingTrashed(JOB_CHECK_BULK_IDS[2], true, JOB_CHECK_ACTOR), true);

    const bulkClient = await getPool().connect();
    let bulkTransactionOpen = false;
    try {
      await bulkClient.query("begin");
      bulkTransactionOpen = true;
      const selectedPublishedIds = await publishSelectedJobDrafts(
        JOB_CHECK_BULK_ACTOR,
        [JOB_CHECK_BULK_IDS[0]],
        bulkClient,
      );
      assert.deepEqual(selectedPublishedIds, [JOB_CHECK_BULK_IDS[0]], "ต้องเผยแพร่เฉพาะฉบับร่างที่เลือก");

      const selectedState = await bulkClient.query<{ readonly id: string; readonly status: string }>(
        `select id, status from job_posting where id = any($1::text[])`,
        [[...JOB_CHECK_BULK_IDS]],
      );
      const selectedStates = new Map(selectedState.rows.map((row) => [row.id, row]));
      assert.equal(selectedStates.get(JOB_CHECK_BULK_IDS[0])?.status, "published");
      assert.equal(selectedStates.get(JOB_CHECK_BULK_IDS[1])?.status, "published");
      assert.equal(selectedStates.get(JOB_CHECK_BULK_IDS[2])?.status, "draft");

      const allPublishedIds = await publishActiveJobDrafts(JOB_CHECK_BULK_ACTOR, bulkClient);
      assert.ok(allPublishedIds.includes(JOB_CHECK_ID_2), "เผยแพร่ทั้งหมดต้องรวมฉบับร่างอื่นที่ยังใช้งานอยู่");
      assert.ok(allPublishedIds.includes(JOB_CHECK_BULK_IDS[0]) === false, "รายการที่เผยแพร่ไปแล้วต้องไม่ถูกรายงานซ้ำ");
      assert.ok(!allPublishedIds.includes(JOB_CHECK_BULK_IDS[1]), "รายการที่เผยแพร่ตั้งต้นแล้วต้องไม่ถูกรายงานซ้ำ");
      assert.ok(!allPublishedIds.includes(JOB_CHECK_BULK_IDS[2]), "ประกาศในถังต้องไม่ถูกเผยแพร่");

      const { rows: bulkRows } = await bulkClient.query<{
        readonly id: string;
        readonly status: string;
        readonly deleted_at: Date | null;
        readonly posted_at: Date | null;
        readonly updated_by: string;
      }>(
        `select id, status, deleted_at, posted_at, updated_by from job_posting
          where id = any($1::text[])`,
        [[JOB_CHECK_ID_2, ...JOB_CHECK_BATCH_IDS, ...JOB_CHECK_BULK_IDS]],
      );
      const bulkStates = new Map(bulkRows.map((row) => [row.id, row]));
      assert.equal(bulkStates.get(JOB_CHECK_BULK_IDS[0])?.status, "published");
      assert.equal(bulkStates.get(JOB_CHECK_BULK_IDS[0])?.updated_by, JOB_CHECK_BULK_ACTOR);
      assert.equal(bulkStates.get(JOB_CHECK_BULK_IDS[1])?.updated_by, JOB_CHECK_ACTOR);
      assert.equal(bulkStates.get(JOB_CHECK_BULK_IDS[2])?.status, "draft");
      assert.notEqual(bulkStates.get(JOB_CHECK_BULK_IDS[2])?.deleted_at, null);
      assert.ok(bulkStates.get(JOB_CHECK_BULK_IDS[0])?.posted_at instanceof Date, "วันที่เผยแพร่ที่เลือกต้องเติมเวลาปัจจุบัน");
      assert.ok(bulkStates.get(JOB_CHECK_ID_2)?.posted_at instanceof Date, "เผยแพร่ทั้งหมดต้องเติมเวลาปัจจุบัน");
      assert.equal(
        bulkStates.get(JOB_CHECK_BATCH_IDS[0])?.posted_at?.toISOString(),
        "2026-11-14T01:23:00.000Z",
        "วันที่ที่มีอยู่แล้วต้องคงเดิมเมื่อเผยแพร่",
      );
    } finally {
      if (bulkTransactionOpen) await bulkClient.query("rollback");
      bulkClient.release();
    }

    /* 9) ลบถาวรของในถัง = สำเร็จ */
    assert.equal(await setJobPostingTrashed(JOB_CHECK_ID, true, JOB_CHECK_ACTOR), true, "ย้ายเข้าถังก่อนลบถาวร");
    assert.equal(await deleteJobForever(JOB_CHECK_ID), true, "ลบถาวรของในถังต้องสำเร็จ");
    assert.equal(await deleteJobForever(JOB_CHECK_ID), false, "ลบซ้ำต้องไม่สำเร็จ");
    assert.equal(
      (await listJobPostingsForAdmin()).some((row) => row.id === JOB_CHECK_ID),
      false,
      "ลบถาวรแล้วต้องหายจากรายการหลังบ้าน",
    );

    done(
      "ประกาศรับสมัครงาน: ร่าง/เผยแพร่/ถังขยะ/ลบถาวร + นำเข้าไม่ทับงานคน",
      "ประตูอ่านสาธารณะ · ประตูสองทางที่ SQL · เลือก/เผยแพร่ทั้งหมดพร้อมเติมวันที่ · คง updated_at/by ของงานคน",
    );
  } finally {
    await getPool().query("delete from job_posting where id = any($1::text[])", [
    [JOB_CHECK_ID, JOB_CHECK_ID_2, ...JOB_CHECK_BATCH_IDS, ...JOB_CHECK_BULK_IDS],
    ]);
    assert.equal(
    await countWhere("job_posting where id = any($1::text[])", [
      [JOB_CHECK_ID, JOB_CHECK_ID_2, ...JOB_CHECK_BATCH_IDS, ...JOB_CHECK_BULK_IDS],
    ]),
      0,
      "ต้องไม่เหลือประกาศทดสอบ",
    );
  }
}

/**
 * 40) **ที่อยู่หมวดสินค้า (slug) + ลบหมวดว่าง** (มติเจ้าของ D30 · รอบที่ 280)
 *
 * พิสูจน์ว่า "เปลี่ยนที่อยู่แล้วลิงก์เก่าไม่เสีย" เป็นจริงที่ **ชั้นข้อมูล + SQL** ไม่ใช่แค่ที่หน้าจอ:
 *   1. สร้างหมวดทดสอบ (ที่อยู่ = id) → ขึ้นหน้าเว็บที่ที่อยู่เดิม
 *   2. เปลี่ยนที่อยู่ ⇒ ที่อยู่ใหม่ใช้ได้ · ที่อยู่เก่า **ไม่ใช่หมวดแล้ว** แต่ **หาได้จากประวัติ** (รากของ 301)
 *   3. เปลี่ยนกลับ ⇒ ประวัติที่ชี้ที่อยู่ปัจจุบันถูกล้าง (ไม่มี 301 วนกลับตัวเอง)
 *   4. ประตูลบถาวร: หมวดในโค้ดลบไม่ได้ · หมวดที่มีสินค้าลบไม่ได้ · หมวดว่างลบได้ → ประวัติถูกล้างตาม (cascade)
 * ⚠️ ค่าคงที่ของวงจรนี้ประกาศไว้ **ก่อน `await main()`** (กัน TDZ — บทเรียนรอบที่ 78)
 */

async function checkCategorySlugRouting(): Promise<void> {
  const mediaId = newMediaId();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  );

  try {
    /*
      ── 1) สร้างหมวดทดสอบ ────────────────────────────────────────────────────────
      ที่อยู่ตั้งต้น = `SLUG_CHECK_OLD` ซึ่ง **ไม่เท่ากับ id** ⇒ ทำให้เห็นชัดว่า "ที่อยู่เก่า" ต้องค้นเจอ
      ผ่าน **ประวัติ** เท่านั้น (ไม่ใช่เพราะบังเอิญ id ตรงกัน)
    */
    assert.equal(
      await createProductCategoryAdmin(
        {
          id: SLUG_CHECK_ID,
          slug: SLUG_CHECK_OLD,
          nameTh: "หมวดทดสอบที่อยู่",
          nameEn: "Slug check",
          descriptionTh: "",
          descriptionEn: "",
          sortOrder: 930,
          imageMediaId: null,
          logoMediaId: null,
        },
        SLUG_CHECK_ACTOR,
      ),
      true,
      "สร้างหมวดทดสอบต้องสำเร็จ",
    );
    const created = await loadAdminCategory(SLUG_CHECK_ID);
    assert.equal(created?.slug, SLUG_CHECK_OLD, "ที่อยู่ที่ตั้งไว้ต้องถูกบันทึกจริง");
    assert.equal((await loadProductCategory(SLUG_CHECK_OLD))?.id, SLUG_CHECK_ID, "ที่อยู่ตั้งต้นต้องเปิดหมวดได้");
    assert.ok((await listCategorySlugs()).includes(SLUG_CHECK_OLD), "ตัวอ่านที่อยู่ต้องเห็นหมวดทดสอบ");
    assert.equal(await findCategoryHistoryBySlug(SLUG_CHECK_OLD), null, "ยังไม่เปลี่ยนที่อยู่ = ไม่มีประวัติ");

    /* ── 2) เปลี่ยนที่อยู่ ⇒ ประวัติเก็บที่อยู่เก่าไว้ (รากของ 301) ─────────────── */
    const rename = (slug: string): Promise<boolean> =>
      updateProductCategoryAdmin(
        {
          id: SLUG_CHECK_ID,
          slug,
          nameTh: "หมวดทดสอบที่อยู่",
          nameEn: "Slug check",
          descriptionTh: "",
          descriptionEn: "",
          sortOrder: 930,
          isHidden: false,
        },
        SLUG_CHECK_ACTOR,
      );

    assert.equal(await rename(SLUG_CHECK_NEW), true, "เปลี่ยนที่อยู่ต้องสำเร็จ");
    assert.equal((await loadAdminCategory(SLUG_CHECK_ID))?.slug, SLUG_CHECK_NEW, "อ่านกลับต้องได้ที่อยู่ใหม่");
    assert.equal(await findCategoryHistoryBySlug(SLUG_CHECK_NEW), null, "ที่อยู่ใหม่ต้องไม่ค้างในประวัติ");

    const slugsAfterRename = await listPublicCategorySlugs();
    assert.ok(slugsAfterRename.includes(SLUG_CHECK_NEW), "ที่อยู่ใหม่ต้องอยู่ในรายการสาธารณะ (sitemap/prerender)");
    assert.equal(slugsAfterRename.includes(SLUG_CHECK_OLD), false, "ที่อยู่เก่าต้องหลุดจากรายการสาธารณะ");

    /* ที่อยู่ใหม่เปิดได้ · ที่อยู่เก่าไม่ใช่หมวดแล้ว แต่ **หาเจอจากประวัติ** ⇒ หน้าที่จะสั่ง 308 */
    assert.equal((await loadProductCategory(SLUG_CHECK_NEW))?.id, SLUG_CHECK_ID, "ที่อยู่ใหม่ต้องเปิดหมวดได้");
    assert.equal(await loadProductCategory(SLUG_CHECK_OLD), null, "ที่อยู่เก่าต้องไม่เปิดหมวดตรง ๆ แล้ว");
    assert.deepEqual(
      await findCategoryHistoryBySlug(SLUG_CHECK_OLD),
      { categoryId: SLUG_CHECK_ID, retired: false },
      "ที่อยู่เก่าต้องหาเจอในประวัติ และเป็นของหมวดที่ยังอยู่ → 308",
    );

    /* ── 3) เปลี่ยนที่อยู่ซ้ำ ⇒ ประวัติที่ชี้ที่อยู่ปัจจุบันถูกล้าง ───────────────── */
    assert.equal(await rename(SLUG_CHECK_OLD), true, "เปลี่ยนที่อยู่ครั้งที่สองต้องสำเร็จ");
    assert.equal(
      await findCategoryHistoryBySlug(SLUG_CHECK_OLD),
      null,
      "ที่อยู่ที่กลายเป็นที่อยู่ปัจจุบันต้องถูกล้างจากประวัติ (กัน 301 วนกลับตัวเอง)",
    );
    assert.deepEqual(
      await findCategoryHistoryBySlug(SLUG_CHECK_NEW),
      { categoryId: SLUG_CHECK_ID, retired: false },
      "ที่อยู่ก่อนหน้าต้องเข้าประวัติแทน",
    );

    /* ── 4) ประตูลบถาวร (fail-closed ที่ SQL) ───────────────────────────────────── */
    const builtIn = builtInCategorySlugs();
    const builtInId = builtIn[0];
    assert.ok(builtInId !== undefined);

    /*
      ⚠️ CI (migrate + seed เท่านั้น) ไม่มีหมวดในโค้ด เพราะมาจาก `products:import` (ต้องต่ออินเทอร์เน็ต)
      ⇒ ห้าม assert ว่ามี ไม่งั้นงาน `database` แดงตลอดแล้วคนจะเลิกสนใจสีแดง (บทเรียนรอบที่ 260)
      ⇒ ข้าม **เฉพาะบล็อกประตูลบของหมวด built-in** อย่างเปิดเผย · วงจรที่เหลือยังตรวจครบ
    */
    if ((await loadAdminCategory(builtInId)) === null) {
      skip(
        "ประตูลบหมวดในโค้ด (ต้องมีข้อมูลจาก products:import)",
        "ฐานข้อมูลนี้ยังไม่มีหมวดในโค้ด — ข้ามการพิสูจน์ประตูลบของหมวด built-in",
      );
    } else {
      assert.equal(
        await deleteEmptyCategoryAdmin(builtInId, builtIn, SLUG_CHECK_ACTOR),
        false,
        "หมวดในโค้ดลบไม่ได้ แม้จะว่าง (ประตู SQL)",
      );
      assert.equal(await loadAdminCategory(builtInId) !== null, true, "หมวดในโค้ดต้องยังอยู่");
      /*
        🔴 กันบั๊กจริงของรอบที่ 286: ร่างแรก "ปลดระวางก่อนตรวจประตู" ⇒ ลบไม่สำเร็จแต่ `return false` = commit
        ⇒ ประวัติของหมวดที่ยังใช้งานอยู่ถูกปลดระวางทิ้ง (เจอที่นี่เป็นครั้งแรก) ⇒ ต้องไม่มีอะไรถูกแตะเลย
      */
      assert.equal(
        await findCategoryHistoryBySlug(builtInId),
        null,
        "ลบไม่สำเร็จ (หมวดในโค้ด) ⇒ ประวัติที่อยู่ของหมวดนั้นต้องไม่ถูกแตะแม้แต่แถวเดียว",
      );
    }

    /* หมวดที่มีสินค้า ⇒ ลบไม่ได้ (แม้ไม่ใช่หมวดในโค้ด) */
    await insertMedia({
      id: mediaId,
      filename: "check-db-slug.png",
      mime: "image/png",
      sizeBytes: png.length,
      width: 1,
      height: 1,
      data: png,
      altTh: "สินค้าทดสอบที่อยู่",
      altEn: "Slug check product",
      createdBy: SLUG_CHECK_ACTOR,
    });
    await upsertProduct(
      {
        id: SLUG_CHECK_PRODUCT,
        categoryId: SLUG_CHECK_ID,
        sourceId: "999997",
        sourceUrl: "/th/pages/999997-slug",
        nameTh: "สินค้าทดสอบที่อยู่",
        nameEn: "Slug check product",
        groupTh: "",
        groupEn: "",
        taglineTh: "",
        taglineEn: "",
        detailsTh: "",
        detailsEn: "",
        allergensTh: "",
        allergensEn: "",
        netWeightTh: "",
        netWeightEn: "",
        fdaNumber: "",
        packagingTh: "",
        packagingEn: "",
        sortOrder: 1,
      },
      SLUG_CHECK_ACTOR,
      mediaId,
    );
    /* อ่านด้วย **ที่อยู่บนเว็บ** (ไม่ใช่ id) ต้องเจอสินค้า — พิสูจน์ว่า join ของคำสั่งอ่านใช้ slug ได้จริง */
    assert.equal(
      (await listProductsByCategory(SLUG_CHECK_OLD)).length,
      1,
      "คำสั่งอ่านสินค้าต้องรับที่อยู่บนเว็บของหมวดได้ (ไม่ใช่แค่ id)",
    );
    assert.equal(
      await deleteEmptyCategoryAdmin(SLUG_CHECK_ID, builtIn, SLUG_CHECK_ACTOR),
      false,
      "หมวดที่มีสินค้าลบไม่ได้ (ประตู SQL)",
    );
    /* กันบั๊กเดิมซ้ำอีกทาง: ลบไม่สำเร็จเพราะ "มีสินค้า" ก็ต้องไม่แตะประวัติของหมวดที่ยังอยู่ */
    assert.deepEqual(
      await findCategoryHistoryBySlug(SLUG_CHECK_NEW),
      { categoryId: SLUG_CHECK_ID, retired: false },
      "ลบไม่สำเร็จ (มีสินค้า) ⇒ ประวัติต้องยังชี้หมวดที่ยังใช้งานอยู่ ไม่ถูกปลดระวาง",
    );

    /*
      ลบสินค้าออก ⇒ หมวดว่างลบได้จริง และประวัติที่อยู่ **อยู่ต่อแบบปลดระวาง** (รอบที่ 286 · ปิด D-280-3)
      ⇒ คนที่เปิดลิงก์เก่าได้ 308 ไป /products (ไม่ใช่ 404 เงียบ ๆ)
    */
    await deleteProduct(SLUG_CHECK_PRODUCT);
    assert.equal(await deleteEmptyCategoryAdmin(SLUG_CHECK_ID, builtIn, SLUG_CHECK_ACTOR), true, "หมวดว่างต้องลบได้");
    assert.equal(
      await deleteEmptyCategoryAdmin(SLUG_CHECK_ID, builtIn, SLUG_CHECK_ACTOR),
      false,
      "ลบซ้ำต้องไม่สำเร็จ",
    );
    assert.equal(await loadAdminCategory(SLUG_CHECK_ID), null, "ลบแล้วต้องหายจากรายการหลังบ้าน");
    assert.deepEqual(
      await findCategoryHistoryBySlug(SLUG_CHECK_OLD),
      { categoryId: null, retired: true },
      "ที่อยู่ของหมวดที่ถูกลบต้องอยู่ต่อในประวัติแบบปลดระวาง ⇒ หน้าเว็บเด้งไป /products",
    );
    assert.deepEqual(
      await findCategoryHistoryBySlug(SLUG_CHECK_NEW),
      { categoryId: null, retired: true },
      "ที่อยู่ก่อนหน้าของหมวดที่ถูกลบก็ต้องถูกปลดระวางด้วย (ไม่ใช่แค่ที่อยู่ปัจจุบัน)",
    );

    done(
      "ที่อยู่หมวด (slug): เปลี่ยนที่อยู่ → ประวัติ → 308 · ลบหมวดว่าง → ที่อยู่เดิมไม่ตายทาง",
      "ที่อยู่เก่าเข้าประวัติ · ที่อยู่ปัจจุบันถูกล้างจากประวัติ · ลบแล้วประวัติอยู่ต่อแบบ retired · ประตูลบ (หมวดในโค้ด/มีสินค้า) อยู่ที่ SQL",
    );
  } finally {
    await deleteProduct(SLUG_CHECK_PRODUCT);
    await removeTestCategory(SLUG_CHECK_ID);
    /*
      ⚠️ รอบที่ 286: แถวที่ **ปลดระวาง** มี `category_id = null` ⇒ `removeTestCategory()` (ลบด้วย category_id)
      เก็บไม่ถึง ต้องลบด้วย slug ของวงจรนี้โดยตรง ไม่งั้น `check:db` รอบถัดไปจะเจอขยะค้าง
    */
    await getPool().query("delete from product_category_slug_history where slug = any($1::text[])", [
      [SLUG_CHECK_OLD, SLUG_CHECK_NEW],
    ]);
    await getPool().query("delete from media where id = $1", [mediaId]);

    assert.equal(await countWhere("product_category where id = $1", [SLUG_CHECK_ID]), 0, "ต้องไม่เหลือหมวดทดสอบ");
    assert.equal(
      await countWhere("product_category_slug_history where slug = any($1::text[])", [[SLUG_CHECK_OLD, SLUG_CHECK_NEW]]),
      0,
      "ต้องไม่เหลือประวัติที่อยู่ทดสอบ (รวมแถวปลดระวาง)",
    );
  }
}

/**
 * 41) **หน้าตัวสร้างของหมวดที่สร้างใหม่** (รอบที่ 281 · ปิดหนี้ D-280-1)
 *
 * พิสูจน์ว่า "หมวดใหม่ได้จอตัวสร้างหน้าเว็บอัตโนมัติ" เป็นจริงที่ **ชั้นข้อมูล**:
 *   1. สร้างหมวด ⇒ มีแถว `page` (`product-<รหัสภายในหมวด>`) เกิดให้อัตโนมัติ (`in_menu = false` · `editor = blocks`)
 *   2. `listProductDetailPagePaths()` เห็นพาธจริงของหน้า (`/products/<slug>` ไม่ใช่ id) — ใช้ทั้ง sitemap และปุ่มเปิดหน้าเว็บ
 *   3. เทมเพลตตั้งต้นสร้างได้จริงและ **ผ่าน parser** (ชื่อหน้าในเอกสารตรงกับ id ของหน้า)
 *   4. ลบหมวดว่าง ⇒ แถว `page`/เอกสาร/ประวัติของหน้า ถูกล้างตาม (ไม่เหลือหน้าลอย)
 * ⚠️ ค่าคงที่ของวงจรนี้ประกาศไว้ **ก่อน `await main()`** (กัน TDZ — บทเรียนรอบที่ 78)
 */
async function checkProductDetailBuilderPage(): Promise<void> {
  const pageId = productDetailPageId(BUILDER_CHECK_ID);
  const tempSlug = "check-db-builder-moved";

  try {
    /* ── 1) สร้างหมวด ⇒ ต้องได้แถว `page` ให้อัตโนมัติ ───────────────────────── */
    assert.equal(
      await createProductCategoryAdmin(
        {
          id: BUILDER_CHECK_ID,
          slug: "check-db-builder",
          nameTh: "หมวดทดสอบหน้าตัวสร้าง",
          nameEn: "Builder check",
          descriptionTh: "",
          descriptionEn: "",
          sortOrder: 940,
          imageMediaId: null,
          logoMediaId: null,
        },
        BUILDER_CHECK_ACTOR,
      ),
      true,
      "สร้างหมวดทดสอบต้องสำเร็จ",
    );

    const pageRow = await getPool().query<{
      id: string;
      nameTh: string;
      inMenu: boolean;
      editor: string;
    }>(
      `select id, name_th as "nameTh", in_menu as "inMenu", editor from page where id = $1`,
      [pageId],
    );
    assert.equal(pageRow.rows.length, 1, "หมวดใหม่ต้องมีแถวหน้าตัวสร้างอัตโนมัติ");
    assert.equal(pageRow.rows[0]?.nameTh, "หมวดทดสอบหน้าตัวสร้าง", "ชื่อหน้าต้องมาจากชื่อหมวด");
    assert.equal(pageRow.rows[0]?.inMenu, false, "หน้า detail ต้องไม่โผล่ในเมนู");
    assert.equal(pageRow.rows[0]?.editor, "blocks", "หน้าตัวสร้างต้องใช้ editor = blocks");

    /* ── 2) พาธจริงของหน้า = ที่อยู่บนเว็บ (ไม่ใช่รหัสภายใน) ───────────────────── */
    const paths = await listProductDetailPagePaths();
    assert.equal(paths.get(pageId), "/products/check-db-builder", "พาธจริงต้องมาจาก slug ของหมวด");

    /* เปลี่ยนที่อยู่ ⇒ พาธของหน้าเปลี่ยนตาม แต่ **id ของหน้าไม่เปลี่ยน** */
    assert.equal(
      await updateProductCategoryAdmin(
        {
          id: BUILDER_CHECK_ID,
          slug: tempSlug,
          nameTh: "หมวดทดสอบหน้าตัวสร้าง",
          nameEn: "Builder check",
          descriptionTh: "",
          descriptionEn: "",
          sortOrder: 940,
          isHidden: false,
        },
        BUILDER_CHECK_ACTOR,
      ),
      true,
      "เปลี่ยนที่อยู่ต้องสำเร็จ",
    );
    assert.equal(
      (await listProductDetailPagePaths()).get(pageId),
      `/products/${tempSlug}`,
      "พาธจริงต้องตามที่อยู่ใหม่ (เอกสารยังอยู่ที่ id ของหน้าเดิม)",
    );

    /* ── 3) เทมเพลตตั้งต้นของหน้าตัวสร้าง (generic ทุกหมวด) ─────────────────── */
    const document = buildBlockTemplate(pageId, { categoryValues: () => null });
    assert.ok(document !== null, "หมวดใหม่ต้องสร้างเทมเพลตตั้งต้นได้ (ไม่ใช่ปุ่มที่กดแล้วเงียบ)");
    assert.equal(document.page, pageId);
    const parsed = parseBlockDocument(pageId, document);
    assert.equal(parsed.ok, true, "เทมเพลตต้องผ่าน parser");

    /* ── 4) ลบหมวด ⇒ หน้าตัวสร้าง + เอกสาร + ประวัติ ถูกล้างตาม ─────────────── */
    await saveDraft(pageId, document, BUILDER_CHECK_ACTOR);
    assert.equal(await countWhere("page_document where page = $1", [pageId]), 1, "บันทึกฉบับร่างได้จริง");
    /* เผยแพร่ = เก็บ "ประวัติการเผยแพร่" (ตัวเดียวกับที่ตัว builder ใช้กู้คืน) */
    await publishDraft(pageId, BUILDER_CHECK_ACTOR, null, { requireBlocks: true });
    assert.ok((await listRevisions(pageId)).length >= 1, "เผยแพร่ต้องเก็บประวัติของหน้า");

    assert.equal(
      await deleteEmptyCategoryAdmin(BUILDER_CHECK_ID, builtInCategorySlugs(), BUILDER_CHECK_ACTOR),
      true,
      "ลบหมวดว่างต้องสำเร็จ",
    );
    assert.equal(
      await countWhere("page where id = $1", [pageId]),
      0,
      "ลบหมวดแล้วต้องไม่เหลือแถวหน้าตัวสร้าง (กันหน้าลอย)",
    );
    assert.equal(
      await countWhere("page_document where page = $1", [pageId]),
      0,
      "ลบหมวดแล้วต้องไม่เหลือเอกสารบล็อก",
    );
    assert.equal(
      await countWhere("page_document_revision where page = $1", [pageId]),
      0,
      "ลบหมวดแล้วต้องไม่เหลือประวัติเอกสาร",
    );
    assert.equal((await listProductDetailPagePaths()).has(pageId), false, "พาธของหมวดที่ลบต้องหายจากทะเบียน");

    done(
      "หน้าตัวสร้างของหมวดใหม่: แถว page อัตโนมัติ + พาธจริงตาม slug + เทมเพลต + ลบแล้วเก็บกวาด",
      "transaction เดียว · ผ่าน parser · ไม่เหลือหน้าลอย/เอกสาร/ประวัติ",
    );
  } finally {
    /* ⚠️ รอบที่ 286: ลบหมวด ⇒ ที่อยู่กลายเป็นแถว "ปลดระวาง" (`category_id = null`) ⇒ ต้องส่ง slug มาเก็บกวาด */
    await removeTestCategory(BUILDER_CHECK_ID, ["check-db-builder", tempSlug]);

    assert.equal(await countWhere("product_category where id = $1", [BUILDER_CHECK_ID]), 0, "ต้องไม่เหลือหมวดทดสอบ");
    assert.equal(await countWhere("page where id = $1", [pageId]), 0, "ต้องไม่เหลือหน้าทดสอบ");
  }
}

/**
 * 42) **ชื่อหน้า = ชื่อหมวด · หน้า detail ขึ้นเมนูหลักไม่ได้** (รอบที่ 286 · ปิดหนี้ D-281-1/D-281-2)
 *
 * ที่มา: มติเจ้าของ 2026-10-15 — เลือก *"ซ่อนช่องชื่อในตัวสร้าง + sync อัตโนมัติ"*
 * พิสูจน์ที่ชั้นข้อมูล (ไม่ใช่แค่บนจอ):
 *   1. บันทึกชื่อหมวด ⇒ **ชื่อหน้า** (`page.name_th`) ซิงก์ตามใน transaction เดียว
 *   2. บันทึกโดย **ไม่ส่งชื่อ** (แบบที่จอตัวสร้างส่ง) ⇒ ชื่อเดิมไม่ถูกแตะ
 *   3. `updatePage(…, inMenu: true)` บนหน้า `product-<หมวด>` ⇒ **ยังเป็น false** (ประตูอยู่ที่ SQL)
 *      และ `pageMenuLabels()` (ใช้สร้างเมนู navbar) ไม่มี id ของหน้านั้น
 * ⚠️ ชื่อไทยว่าง = ไม่ทับของเดิม (ค่าว่างจะทำให้ `toPage()` ทิ้งแถว ⇒ จอตัวสร้าง 404)
 */
async function checkDetailPageNameAndMenu(): Promise<void> {
  const pageId = productDetailPageId(PAGE_SYNC_CHECK_ID);
  type PageSnapshot = { readonly th: string; readonly en: string; readonly inMenu: boolean; readonly order: number };
  const snapshotOfPage = async (): Promise<PageSnapshot | null> => {
    const { rows } = await getPool().query<PageSnapshot>(
      `select name_th as "th", name_en as "en", in_menu as "inMenu", menu_order as "order" from page where id = $1`,
      [pageId],
    );
    return rows[0] ?? null;
  };
  const saveCategory = (nameTh: string, nameEn: string): Promise<boolean> =>
    updateProductCategoryAdmin(
      {
        id: PAGE_SYNC_CHECK_ID,
        nameTh,
        nameEn,
        descriptionTh: "",
        descriptionEn: "",
        sortOrder: 950,
        isHidden: false,
      },
      PAGE_SYNC_CHECK_ACTOR,
    );

  try {
    /* ── 1) สร้างหมวด ⇒ ชื่อหน้าตามชื่อหมวด ─────────────────────────────────────── */
    assert.equal(
      await createProductCategoryAdmin(
        {
          id: PAGE_SYNC_CHECK_ID,
          slug: "check-db-page-sync",
          nameTh: "ชื่อทดสอบซิงก์",
          nameEn: "Sync check",
          descriptionTh: "",
          descriptionEn: "",
          sortOrder: 950,
          imageMediaId: null,
          logoMediaId: null,
        },
        PAGE_SYNC_CHECK_ACTOR,
      ),
      true,
      "สร้างหมวดทดสอบต้องสำเร็จ",
    );
    assert.equal((await snapshotOfPage())?.th, "ชื่อทดสอบซิงก์", "ชื่อหน้าตั้งต้นต้องมาจากชื่อหมวด");
    assert.equal((await snapshotOfPage())?.inMenu, false, "หน้า detail ต้องไม่ขึ้นเมนูตั้งแต่แรก");

    /* ── 2) เปลี่ยนชื่อหมวด ⇒ ชื่อหน้าตาม (transaction เดียว) ─────────────────────── */
    assert.equal(await saveCategory("ชื่อทดสอบซิงก์ 2", "Sync check 2"), true, "บันทึกชื่อหมวดต้องสำเร็จ");
    assert.equal((await snapshotOfPage())?.th, "ชื่อทดสอบซิงก์ 2", "ชื่อหน้าต้องซิงก์ตามชื่อหมวด (ไทย)");
    assert.equal((await snapshotOfPage())?.en, "Sync check 2", "ชื่อหน้าต้องซิงก์ตามชื่อหมวด (อังกฤษ)");

    /* ── 3) ชื่อว่าง = ไม่ทับของเดิม (กันหน้าหายเพราะ `page.name_th` ว่าง) ───────── */
    assert.equal(await saveCategory("", ""), true, "บันทึกชื่อว่างต้องไม่พัง");
    assert.equal((await snapshotOfPage())?.th, "ชื่อทดสอบซิงก์ 2", "ชื่อไทยว่างต้องไม่ทับชื่อหน้าเดิม");
    assert.equal((await snapshotOfPage())?.en, "Sync check 2", "ชื่ออังกฤษว่างต้องไม่ทับชื่อหน้าเดิม");

    /* ── 4) จอตัวสร้างบันทึกโดยไม่ส่งชื่อ ⇒ ชื่อไม่ถูกแตะ ─────────────────────────── */
    assert.equal(
      await updatePage(pageId, { inMenu: false, menuOrder: 7 }, PAGE_SYNC_CHECK_ACTOR),
      true,
      "บันทึกหน้าต้องสำเร็จ",
    );
    assert.equal((await snapshotOfPage())?.th, "ชื่อทดสอบซิงก์ 2", "ไม่ส่งชื่อ = ต้องไม่แตะชื่อเดิม");
    assert.equal((await snapshotOfPage())?.order, 7, "ลำดับต้องถูกบันทึกจริง");

    /* ── 5) ประตู "ห้ามขึ้นเมนูหลัก" อยู่ที่คำสั่ง SQL ─────────────────────────────── */
    assert.equal(
      await updatePage(pageId, { inMenu: true, menuOrder: 8 }, PAGE_SYNC_CHECK_ACTOR),
      true,
      "คำสั่งต้องสำเร็จ แต่ค่า in_menu ต้องถูกบังคับ",
    );
    assert.equal((await snapshotOfPage())?.inMenu, false, "หน้า detail ต้องไม่ขึ้นเมนูหลัก แม้ส่ง inMenu = true");
    const labels = await pageMenuLabels([]);
    assert.equal(
      Object.prototype.hasOwnProperty.call(labels, pageId),
      false,
      "เมนู navbar ต้องไม่มี id ของหน้า detail (ด่านที่สอง)",
    );

    done(
      "ชื่อหน้า/เมนูของหน้า detail: ชื่อมาจากหมวด + ขึ้นเมนูหลักไม่ได้",
      "ซิงก์ใน transaction เดียว · ชื่อว่างไม่ทับของเดิม · ไม่ส่งชื่อ = ไม่แตะ · ประตู in_menu อยู่ที่ SQL",
    );
  } finally {
    await removeTestCategory(PAGE_SYNC_CHECK_ID);

    assert.equal(await countWhere("product_category where id = $1", [PAGE_SYNC_CHECK_ID]), 0, "ต้องไม่เหลือหมวดทดสอบ");
    assert.equal(await countWhere("page where id = $1", [pageId]), 0, "ต้องไม่เหลือหน้าทดสอบ");
  }
}
