import { getPool, isDatabaseConfigured } from "@/db/pool";
import { readQuery } from "@/lib/db/read";
import { sortJobPostings, type JobPosting } from "@/lib/careers/model";
import type { PoolClient } from "pg";

/**
 * ชั้นข้อมูล "ประกาศรับสมัครงาน" (`job_posting`) — รอบที่ 265 · มติ D26
 *
 * แยกประตูตามบทบาท (รอบที่ 169 · least privilege)
 * - **หน้าเว็บสาธารณะ** → `readQuery()` (role อ่านอย่างเดียว) · อ่านเฉพาะที่เผยแพร่และไม่อยู่ในถัง
 * - **หลังบ้าน/ตัวนำเข้า** → `getPool()` (role หลังบ้าน) · อ่าน/เขียนได้ทุกสถานะ
 *
 * ประตูความปลอดภัย
 * - `PUBLIC_JOB_CONDITION` ต้องอยู่ใน **ทุก** คำสั่งอ่านฝั่งเว็บ (ถ้าลืมที่ใด ประกาศร่าง/ของในถังจะหลุดขึ้นเว็บ)
 * - ย้ายเข้า/กู้คืนใช้ **ประตูสองทางที่ SQL** (`trashed ? "deleted_at is null" : "deleted_at is not null"`)
 *   ⇒ กด "กู้คืน" ของที่ใช้งานอยู่ หรือ "ย้ายเข้าถัง" ซ้ำ จะไม่มีผล (ไม่ใช่แค่ซ่อนที่ UI)
 * - ลบถาวรบังคับ `deleted_at is not null` ⇒ ลบได้เฉพาะของในถัง (fail-closed)
 * - `deleted_at`/`deleted_by` เขียน/ล้างเป็นคู่กันเสมอ
 * - ไม่มี DB / อ่านพัง = คืนค่า `[]`/`null` (หน้าเว็บไม่พัง — ถอยไปใช้ข้อมูลตั้งต้นในโค้ดที่เลย์เอาต์)
 */

const JOB_COLUMNS = `id, title_th, title_en, department_th, department_en, openings, gender,
       age_th, age_en, qualifications_th, qualifications_en, experience_th, experience_en, posted_at, sort_order`;

/** เงื่อนไข "ประกาศที่เว็บสาธารณะเห็นได้" — ใช้ร่วมทุกคำสั่งอ่านฝั่งเว็บ */
const PUBLIC_JOB_CONDITION = "status = 'published' and deleted_at is null";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toIsoStamp(value: unknown): string {
  /* pg คืน `timestamptz` เป็น Date — แปลงที่ชั้นข้อมูลเสมอ (บทเรียนรอบที่ 197) */
  if (value instanceof Date) return value.toISOString();
  return text(value);
}

/** แปลงแถว → ประกาศ (คืน null เมื่อแถวใช้ไม่ได้ — ไม่ปล่อยให้ค่าขยะขึ้นหน้าจอ) */
function toJobPosting(row: Record<string, unknown>): JobPosting | null {
  const id = text(row.id).trim();
  const titleTh = text(row.title_th).trim();
  if (id === "" || titleTh === "") return null;

  const openings = Number(row.openings);
  const postedAt = row.posted_at === null || row.posted_at === undefined ? null : toIsoStamp(row.posted_at);
  const updatedAt = row.updated_at === null || row.updated_at === undefined ? null : toIsoStamp(row.updated_at);
  return {
    id,
    titleTh,
    titleEn: text(row.title_en),
    departmentTh: text(row.department_th),
    departmentEn: text(row.department_en),
    openings: Number.isFinite(openings) && openings > 0 ? Math.floor(openings) : 0,
    gender: text(row.gender),
    ageTh: text(row.age_th),
    ageEn: text(row.age_en),
    qualificationsTh: text(row.qualifications_th),
    qualificationsEn: text(row.qualifications_en),
    experienceTh: text(row.experience_th),
    experienceEn: text(row.experience_en),
    postedAt,
    updatedAt,
    sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
  };
}

/* ── ฝั่งเว็บสาธารณะ ───────────────────────────────────────────────────────── */

/** ประกาศที่ขึ้นเว็บแล้ว (เรียงตามลำดับ) — ไม่มี DB/พัง = `[]` */
export async function listJobPostings(): Promise<readonly JobPosting[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await readQuery<Record<string, unknown>>(
      `select ${JOB_COLUMNS}, updated_at from job_posting
        where ${PUBLIC_JOB_CONDITION}
        order by sort_order, id`,
    );
    return sortJobPostings(result.rows.map(toJobPosting).filter((row): row is JobPosting => row !== null));
  } catch {
    return [];
  }
}

/* ── ฝั่งหลังบ้าน ─────────────────────────────────────────────────────────── */

export type AdminJobPosting = JobPosting & {
  readonly status: string;
  readonly deletedAt: string | null;
  readonly deletedBy: string | null;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
};

function toAdminJobPosting(row: Record<string, unknown>): AdminJobPosting | null {
  const base = toJobPosting(row);
  if (base === null) return null;
  const deletedAt = toIsoStamp(row.deleted_at);
  return {
    ...base,
    status: text(row.status) === "published" ? "published" : "draft",
    deletedAt: deletedAt === "" ? null : deletedAt,
    deletedBy: text(row.deleted_by) === "" ? null : text(row.deleted_by),
    createdAt: toIsoStamp(row.created_at),
    createdBy: text(row.created_by),
    updatedAt: toIsoStamp(row.updated_at),
    updatedBy: text(row.updated_by),
  };
}

/** ทุกประกาศ (รวมร่าง/ในถัง) — ใช้ที่หน้าจอหลังบ้าน */
export async function listJobPostingsForAdmin(): Promise<readonly AdminJobPosting[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const result = await getPool().query<Record<string, unknown>>(
      `select ${JOB_COLUMNS}, status, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by
         from job_posting order by sort_order, id`,
    );
    return sortJobPostings(result.rows.map(toAdminJobPosting).filter((row): row is AdminJobPosting => row !== null));
  } catch {
    return [];
  }
}

export type AdminJobCounts = {
  /** ใช้งานอยู่ (ยังไม่ถูกลบ) */
  readonly active: number;
  readonly draft: number;
  readonly published: number;
  readonly trash: number;
};

export async function adminJobCounts(): Promise<AdminJobCounts> {
  const empty: AdminJobCounts = { active: 0, draft: 0, published: 0, trash: 0 };
  if (!isDatabaseConfigured()) return empty;
  try {
    const { rows } = await getPool().query<{ active: number; draft: number; published: number; trash: number }>(
      `select
         count(*) filter (where deleted_at is null)::int as active,
         count(*) filter (where deleted_at is null and status = 'draft')::int as draft,
         count(*) filter (where deleted_at is null and status = 'published')::int as published,
         count(*) filter (where deleted_at is not null)::int as trash
       from job_posting`,
    );
    return rows[0] ?? empty;
  } catch {
    return empty;
  }
}

export async function loadJobPostingForAdmin(id: string): Promise<AdminJobPosting | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const { rows } = await getPool().query<Record<string, unknown>>(
      `select ${JOB_COLUMNS}, status, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by
         from job_posting where id = $1`,
      [id],
    );
    const row = rows[0];
    return row === undefined ? null : toAdminJobPosting(row);
  } catch {
    return null;
  }
}

/** รหัสทั้งหมด (ใช้คำนวณลำดับของประกาศใหม่ + ตรวจรหัสซ้ำ) */
export async function listJobPostingIds(): Promise<readonly string[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const { rows } = await getPool().query<{ id: string }>("select id from job_posting order by id");
    return rows.map((row) => row.id);
  } catch {
    return [];
  }
}

/** ข้อมูลที่ฟอร์มหลังบ้าน/ตัวนำเข้าส่งลงตาราง */
export type JobWriteInput = {
  readonly id: string;
  readonly titleTh: string;
  readonly titleEn: string;
  readonly departmentTh: string;
  readonly departmentEn: string;
  readonly openings: number;
  readonly gender: string;
  readonly ageTh: string;
  readonly ageEn: string;
  readonly qualificationsTh: string;
  readonly qualificationsEn: string;
  readonly experienceTh: string;
  readonly experienceEn: string;
  readonly postedAt: string | null;
  readonly sortOrder: number;
  readonly status: string;
};

const JOB_COLUMN_LIST = `id, title_th, title_en, department_th, department_en, openings, gender,
       age_th, age_en, qualifications_th, qualifications_en, experience_th, experience_en, posted_at, sort_order, status`;

function jobValues(input: JobWriteInput, actor: string): unknown[] {
  return [
    input.id.trim(),
    input.titleTh.trim(),
    input.titleEn.trim(),
    input.departmentTh.trim(),
    input.departmentEn.trim(),
    input.openings,
    input.gender,
    input.ageTh.trim(),
    input.ageEn.trim(),
    input.qualificationsTh.trim(),
    input.qualificationsEn.trim(),
    input.experienceTh.trim(),
    input.experienceEn.trim(),
    input.postedAt,
    input.sortOrder,
    input.status,
    actor,
  ];
}

/** ชื่อคอลัมน์ที่โหมดป้องกันต้องคงค่าเดิมไว้เมื่อ "คนอื่นแก้ล่าสุด" */
const PROTECTED_COLUMNS = [
  "title_th",
  "title_en",
  "department_th",
  "department_en",
  "openings",
  "gender",
  "age_th",
  "age_en",
  "qualifications_th",
  "qualifications_en",
  "experience_th",
  "experience_en",
  "posted_at",
  "sort_order",
  "status",
] as const;

/**
 * โหมดเขียนทับเมื่อมีแถวเดิม (แม่แบบเดียวกับสินค้า/เมนู/ข่าว — รอบที่ 140/142)
 * - `replace` — หลังบ้านใช้: ผู้ดูแลกดบันทึก = ค่าที่กรอกต้องชนะ
 * - `protect-edited` — ตัวนำเข้าใช้: แถวที่ **คนอื่นแก้ล่าสุด** ไม่ถูกทับ (รันนำเข้าซ้ำปลอดภัย)
 * ⚠️ โหมดป้องกันต้องคง `updated_at`/`updated_by` เดิมด้วย ไม่งั้นการนำเข้าครั้งที่ 2 จะทับงานคน
 * ⚠️ แถวที่อยู่ใน **ถังขยะ** (`deleted_at is not null`) ถือเป็น "รายการซ้ำที่ยังอยู่ในถัง" — โหมดนำเข้าจะไม่กู้คืน
 *    และไม่เขียนทับ แต่จะคืน `trashedDuplicate = true` ให้หน้าจอแจ้งผู้ใช้ (เคสจริง 2026-12-24)
 */
export type JobWriteMode = "replace" | "protect-edited";

const PROTECTED_EDIT_CONDITION =
  "job_posting.deleted_at is not null or job_posting.updated_by is distinct from excluded.updated_by";

function guarded(mode: JobWriteMode, column: string): string {
  if (mode !== "protect-edited") return `excluded.${column}`;
  return `case when ${PROTECTED_EDIT_CONDITION} then job_posting.${column} else excluded.${column} end`;
}

export type JobUpsertResult = {
  readonly created: boolean;
  /** มีรายการรหัสเดียวกันอยู่ในถังขยะ — ตัวนำเข้าไม่กู้คืน/ไม่ทับ แต่ข้ามและรายงานให้ผู้ใช้ทราบ */
  readonly trashedDuplicate: boolean;
  readonly protectedEdit: boolean;
};

/** เพิ่ม/เขียนทับประกาศ (ตัวนำเข้าใช้โหมด `protect-edited` · หลังบ้านใช้ `replace`) */
export async function upsertJobPosting(
  input: JobWriteInput,
  actor: string,
  mode: JobWriteMode = "replace",
): Promise<JobUpsertResult> {
  const client = await getPool().connect();
  try {
    return await upsertJobPostingOnClient(client, input, actor, mode);
  } finally {
    client.release();
  }
}

/** นำเข้าหลายประกาศใน transaction เดียว — ป้องกันการเขียนได้เพียงบางส่วน */
export async function upsertJobPostings(
  inputs: readonly JobWriteInput[],
  actor: string,
  mode: JobWriteMode = "replace",
): Promise<readonly JobUpsertResult[]> {
  if (inputs.length === 0) return [];
  const client = await getPool().connect();
  let transactionOpen = false;
  try {
    await client.query("begin");
    transactionOpen = true;
    const results: JobUpsertResult[] = [];
    for (const input of inputs) {
      results.push(await upsertJobPostingOnClient(client, input, actor, mode));
    }
    await client.query("commit");
    transactionOpen = false;
    return results;
  } catch (error) {
    if (transactionOpen) await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function upsertJobPostingOnClient(
  client: PoolClient,
  input: JobWriteInput,
  actor: string,
  mode: JobWriteMode,
): Promise<JobUpsertResult> {
  const assignments = PROTECTED_COLUMNS.map((column) => `${column} = ${guarded(mode, column)}`).join(", ");
  const updatedAt = mode === "protect-edited" ? `case when ${PROTECTED_EDIT_CONDITION} then job_posting.updated_at else now() end` : "now()";
  const updatedBy = mode === "protect-edited" ? `case when ${PROTECTED_EDIT_CONDITION} then job_posting.updated_by else excluded.updated_by end` : "excluded.updated_by";

  const result = await client.query<{
    previous_total: number;
    previous_actor: string | null;
    previous_trashed: boolean;
  }>(
    `with previous as (
       select count(*)::int as total,
              max(updated_by) as actor,
              coalesce(bool_or(deleted_at is not null), false) as trashed
         from job_posting where id = $1
     ),
     upserted as (
       insert into job_posting (${JOB_COLUMN_LIST}, created_by, updated_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17)
       on conflict (id) do update set ${assignments}, updated_at = ${updatedAt}, updated_by = ${updatedBy}
       returning id
     )
     select previous.total as previous_total,
            previous.actor as previous_actor,
            previous.trashed as previous_trashed
       from previous left join upserted on true`,
    jobValues(input, actor),
  );

  const total = result.rows[0]?.previous_total ?? 0;
  const previousActor = result.rows[0]?.previous_actor ?? null;
  const previousTrashed = result.rows[0]?.previous_trashed ?? false;
  const created = total === 0;
  return {
    created,
    trashedDuplicate: !created && previousTrashed,
    protectedEdit: !created && mode === "protect-edited" && !previousTrashed && previousActor !== actor,
  };
}

/** เพิ่มประกาศใหม่จากหลังบ้าน — รหัสซ้ำ = ไม่ทับของเดิม (คืน false) */
export async function createJobPosting(input: JobWriteInput, actor: string): Promise<boolean> {
  const result = await getPool().query(
    `insert into job_posting (${JOB_COLUMN_LIST}, created_by, updated_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17)
     on conflict (id) do nothing`,
    jobValues(input, actor),
  );
  return (result.rowCount ?? 0) > 0;
}

/** บันทึกการแก้ไขประกาศ — คืน false เมื่อไม่พบรหัสนั้น (หรืออยู่ในถัง: ต้องกู้คืนก่อน) */
export async function updateJobPosting(input: JobWriteInput, actor: string): Promise<boolean> {
  const result = await getPool().query(
    `update job_posting set
        title_th = $2, title_en = $3, department_th = $4, department_en = $5, openings = $6, gender = $7,
        age_th = $8, age_en = $9, qualifications_th = $10, qualifications_en = $11,
        experience_th = $12, experience_en = $13, posted_at = $14, sort_order = $15, status = $16,
        updated_at = now(), updated_by = $17
      where id = $1 and deleted_at is null`,
    jobValues(input, actor),
  );
  return (result.rowCount ?? 0) > 0;
}

/** เผยแพร่ฉบับร่างทั้งหมดที่ยังไม่อยู่ในถังขยะ ด้วยคำสั่งเดียว */
export async function publishActiveJobDrafts(actor: string, client?: PoolClient): Promise<readonly string[]> {
  return publishJobDrafts(actor, null, client);
}

/** เผยแพร่เฉพาะฉบับร่างที่เลือกและยังไม่อยู่ในถังขยะ */
export async function publishSelectedJobDrafts(
  actor: string,
  ids: readonly string[],
  client?: PoolClient,
): Promise<readonly string[]> {
  const selectedIds = [...new Set(ids.map((id) => id.trim()).filter((id) => id !== ""))];
  if (selectedIds.length === 0) return [];
  return publishJobDrafts(actor, selectedIds, client);
}

async function publishJobDrafts(
  actor: string,
  ids: readonly string[] | null,
  client?: PoolClient,
): Promise<readonly string[]> {
  const database = client ?? getPool();
  const selection = ids === null ? "" : " and id = any($2::text[])";
  const values: unknown[] = ids === null ? [actor] : [actor, ids];
  const result = await database.query<{ id: string }>(
    `update job_posting
        set status = 'published', posted_at = coalesce(posted_at, now()),
            updated_at = now(), updated_by = $1
      where status = 'draft' and deleted_at is null${selection}
      returning id`,
    values,
  );
  return result.rows.map((row) => row.id).sort();
}

/**
 * ย้ายเข้าถังขยะ / กู้คืน — **ประตูสองทางอยู่ที่ SQL**
 * · `deleted_at`/`deleted_by` เขียนคู่กันเสมอ (กู้คืน = ล้างทั้งคู่)
 * · ของที่ใช้งานอยู่กด "กู้คืน" = false · ของในถังกด "ย้ายเข้าถัง" ซ้ำ = false (เวลา/ชื่อคนลบเดิมไม่ถูกทับ)
 * · **รอบ 439 (คำขอฝ่าย HR):** กู้คืน = เริ่มรอบประกาศใหม่ ⇒ ที่เผยแพร่อยู่ได้วันที่เผยแพร่ = เวลาที่กู้คืน
 *   (ป้าย "ใหม่" อ่านจากวันที่เผยแพร่) · ฉบับร่างล้างวันที่เผยแพร่เดิมเพื่อให้ครั้งถัดไปที่เผยแพร่ได้เวลาใหม่
 */
export async function setJobPostingTrashed(id: string, trashed: boolean, actor: string): Promise<boolean> {
  const guard = trashed ? "deleted_at is null" : "deleted_at is not null";
  const restoredPostedAt = trashed ? "" : ",\n            posted_at = case when status = 'published' then now() else null end";
  const result = await getPool().query(
    `update job_posting
        set deleted_at = ${trashed ? "now()" : "null"},
            deleted_by = ${trashed ? "$2" : "null"}${restoredPostedAt},
            updated_at = now(), updated_by = $2
      where id = $1 and ${guard}`,
    [id.trim(), actor],
  );
  return (result.rowCount ?? 0) > 0;
}

/** ลบถาวร — ประตูอยู่ที่ SQL: ต้องอยู่ในถังเท่านั้น */
export async function deleteJobForever(id: string): Promise<boolean> {
  const result = await getPool().query("delete from job_posting where id = $1 and deleted_at is not null", [id.trim()]);
  return (result.rowCount ?? 0) > 0;
}


