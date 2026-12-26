import assert from "node:assert/strict";
import { jobTitleByTopic } from "@/lib/careers/model";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { codeOf } from "./source-scan.ts";
import { CONTENT_TRASH_KINDS, CONTENT_TRASH_SCREENS } from "@/lib/trash/plan.ts";
import { JOB_TRASH_RETENTION_DAYS } from "@/lib/retention/plan.ts";
import {
  JOB_GENDERS,
  formatJobPostedAt,
  jobPostedAtInstantOf,
  jobPostedAtLocalOf,
  MAX_JOB_OPENINGS,
  MAX_JOB_TEXT_LENGTH,
  MAX_JOB_TITLE_LENGTH,
  jobAge,
  jobDepartments,
  jobExperience,
  jobQualifications,
  jobStats,
  jobTitle,
  isJobGenderValue,
  isJobStatus,
  newJobId,
  nextJobSortOrder,
  resolveJobStatus,
  sortJobPostings,
  validateJobInput,
  type JobInput,
  type JobPosting,
} from "@/lib/careers/model";

/**
 * เทสต์ "ประกาศรับสมัครงาน" (รอบที่ 265 · มติเจ้าของ D26) — **ตรรกะล้วน ไม่ต้องมี DB**
 *
 * ล็อกสิ่งเหล่านี้กันถอยหลัง
 * 1. ตรวจข้อมูล: ชื่อไทยบังคับ · เพศ/อายุ/EN ว่างได้ (มติ D26 ข้อ 4) · เพดานจำนวน/ความยาว
 * 2. การเรียง/ตัวเลข/ฝ่าย (ตัวกรอง + ตัวเลข 3 ช่องบนหน้า /careers)
 * 3. ตัวเลือกภาษา (EN ว่าง = ถอยไทย) + ตัวเลข/ฝ่ายที่หน้าเว็บใช้
 * 4. ประตูความปลอดภัยที่ต้องอยู่ในโค้ด (อ่านสาธารณะผ่าน role อ่าน · ประตู SQL · action ตรวจสิทธิ์)
 * 5. ของในถังขยะถูกนับรวมในระบบถังกลาง (ตัวลบอัตโนมัติ 30 วัน = คำสัญญาบนจอต้องจริง)
 */

const ROOT = path.resolve(import.meta.dirname, "..");

function sourceOf(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

function input(overrides: Partial<JobInput> = {}): JobInput {
  return {
    titleTh: "พนักงานทดสอบ",
    titleEn: "Test staff",
    departmentTh: "ฝ่ายทดสอบ",
    departmentEn: "Test dept",
    openings: 2,
    gender: "",
    ageTh: "",
    ageEn: "",
    qualificationsTh: "",
    qualificationsEn: "",
    experienceTh: "",
    experienceEn: "",
    postedAtLocal: "",
    sortOrder: 100,
    status: "draft",
    ...overrides,
  };
}

function posting(overrides: Partial<JobPosting> & { readonly id: string }): JobPosting {
  return {
    titleTh: "พนักงานทดสอบ",
    titleEn: "",
    departmentTh: "ฝ่ายทดสอบ",
    departmentEn: "",
    openings: 1,
    gender: "",
    ageTh: "",
    ageEn: "",
    qualificationsTh: "",
    qualificationsEn: "",
    experienceTh: "",
    experienceEn: "",
    postedAt: null,
    updatedAt: null,
    sortOrder: 100,
    ...overrides,
  };
}

/* ── 1) รหัส + ตรวจข้อมูล ─────────────────────────────────────────────────── */

test("ประกาศงาน: รหัสใหม่มาจากเวลา และไม่ซ้ำกับของเดิม", () => {
  assert.equal(newJobId(1791944519289), "j1791944519289");
  assert.notEqual(newJobId(1), newJobId(2));
});

test("ประกาศงาน: ผ่านเมื่อกรอกแค่ชื่อไทย (+ ช่องอื่นว่างได้ — มติ D26 ข้อ 4)", () => {
  assert.deepEqual([...validateJobInput(input())], [], "กรอกครบขั้นต่ำต้องผ่าน");
  assert.deepEqual(
    [...validateJobInput(input({ titleEn: "", departmentTh: "", openings: 0, gender: "", ageTh: "", status: "published" }))],
    [],
    "ช่อง EN/ฝ่าย/เพศ/อายุ ว่างได้ และเปิดเผยแพร่ได้",
  );
});

test("ประกาศงาน: วันที่และเวลาแปลงเป็น/จากเวลาไทยอย่างถูกต้อง และวันที่ไม่ถูกต้องถูกปฏิเสธ", () => {
  const instant = jobPostedAtInstantOf("2026-11-14T00:30");
  assert.equal(instant, "2026-11-13T17:30:00.000Z");
  assert.equal(jobPostedAtLocalOf(instant), "2026-11-14T00:30");
  assert.match(formatJobPostedAt(instant, "th"), /2569/);
  assert.equal(jobPostedAtInstantOf("2026-02-30T10:00"), null);
  assert.equal(jobPostedAtInstantOf(""), null);
});

test("ประกาศงาน: ปฏิเสธเมื่อชื่อไทยว่าง · เพศ/สถานะไม่รู้จัก · จำนวนติดลบ/เกินเพดาน · ลำดับติดลบ", () => {
  const codes = (overrides: Partial<JobInput>): readonly string[] =>
    validateJobInput(input(overrides)).map((issue) => issue.code);

  assert.ok(codes({ titleTh: "   " }).includes("empty-title-th"));
  assert.ok(codes({ titleTh: "ก".repeat(MAX_JOB_TITLE_LENGTH + 1) }).includes("title-too-long"));
  assert.ok(codes({ qualificationsTh: "ก".repeat(MAX_JOB_TEXT_LENGTH + 1) }).includes("text-too-long"));
  assert.ok(codes({ ageTh: "ก".repeat(200) }).includes("age-too-long"));
  assert.ok(codes({ openings: -1 }).includes("openings-invalid"));
  assert.ok(codes({ openings: MAX_JOB_OPENINGS + 1 }).includes("openings-invalid"));
  assert.ok(codes({ openings: 1.5 }).includes("openings-invalid"));
  assert.ok(codes({ sortOrder: -5 }).includes("sort-order-invalid"));
  assert.ok(codes({ status: "archived" }).includes("status-invalid"));
  assert.ok(codes({ gender: "other" }).includes("gender-invalid"));
});

test("ประกาศงาน: ตัวตรวจค่าจากฟอร์ม (เพศ/สถานะ) — ค่าที่ไม่รู้จักต้องไม่ผ่าน", () => {
  assert.deepEqual([...JOB_GENDERS], ["", "male", "female", "any"]);
  assert.equal(isJobGenderValue(""), true, "ไม่ระบุ = ค่าที่ถูกต้อง");
  assert.equal(isJobGenderValue("male"), true);
  assert.equal(isJobGenderValue("MALE"), false);
  assert.equal(isJobGenderValue("other"), false);
  assert.equal(isJobStatus("draft"), true);
  assert.equal(isJobStatus("published"), true);
  assert.equal(isJobStatus(""), false);
  assert.equal(isJobStatus("archived"), false);
});

/* ── 2) เรียง/ตัวเลข/ฝ่าย ─────────────────────────────────────────────────── */

test("ประกาศงาน: เรียงตามลำดับแล้วปิดท้ายด้วยรหัส — ผลนิ่งทุกครั้ง", () => {
  const rows = [
    posting({ id: "b", sortOrder: 20 }),
    posting({ id: "a", sortOrder: 20 }),
    posting({ id: "c", sortOrder: 10 }),
  ];
  assert.deepEqual(sortJobPostings(rows).map((row) => row.id), ["c", "a", "b"]);
  assert.deepEqual(sortJobPostings(sortJobPostings(rows)).map((row) => row.id), ["c", "a", "b"], "เรียกซ้ำได้ผลเดิม");
});

test("ประกาศงาน: วันที่เผยแพร่ใหม่อยู่ก่อนเสมอ · วันที่ว่างหรือผิดรูปแบบอยู่ท้าย", () => {
  const rows = [
    posting({ id: "no-date", sortOrder: 50 }),
    posting({ id: "older", postedAt: "2026-11-13T10:00:00.000Z", sortOrder: 1 }),
    posting({ id: "newer-b", postedAt: "2026-11-14T10:00:00.000Z", sortOrder: 20 }),
    posting({ id: "invalid-date", postedAt: "not-a-date", sortOrder: 10 }),
    posting({ id: "newer-a", postedAt: "2026-11-14T10:00:00.000Z", sortOrder: 10 }),
  ];
  const expected = ["newer-a", "newer-b", "older", "invalid-date", "no-date"];
  assert.deepEqual(sortJobPostings(rows).map((row) => row.id), expected);
  assert.deepEqual(sortJobPostings(sortJobPostings(rows)).map((row) => row.id), expected, "เรียกซ้ำได้ผลเดิม");
});

test("ประกาศงาน: ลำดับถัดไป = ต่อท้ายของเดิมเสมอ", () => {
  assert.equal(nextJobSortOrder([]), 1000);
  assert.equal(nextJobSortOrder([{ id: "a", sortOrder: 200 }]), 210);
});

test("ประกาศงาน: ตัวเลข 3 ช่องมาจากข้อมูลจริง (ไม่นับฝ่ายว่าง/ซ้ำ)", () => {
  const rows = [
    posting({ id: "a", departmentTh: "วิศวกรรม", openings: 3 }),
    posting({ id: "b", departmentTh: "วิศวกรรม", openings: 0 }),
    posting({ id: "c", departmentTh: "ขาย", openings: 6, sortOrder: 10 }),
    posting({ id: "d", departmentTh: "  ", openings: 1 }),
  ];
  assert.deepEqual({ ...jobStats(rows) }, { positions: 4, openings: 10, departments: 2 });
  assert.deepEqual([...jobDepartments(rows, "th")], ["ขาย", "วิศวกรรม"], "เรียงตามลำดับที่พบ (c=10 มาก่อน a=100)");
});

test("ประกาศงาน: ถอยภาษา EN → ไทย เมื่ออังกฤษว่าง (มติ D3)", () => {
  const row = posting({ id: "a", titleTh: "พนักงานขาย", titleEn: "", departmentTh: "ขาย", qualificationsTh: "ป.ตรี" });
  assert.equal(jobTitle(row, "en"), "พนักงานขาย");
  assert.equal(jobQualifications(row, "en"), "ป.ตรี");
  assert.equal(jobAge(row, "en"), "");

  const bilingual = posting({
    id: "b",
    titleTh: "พนักงานขาย",
    titleEn: "Sales",
    departmentTh: "ขาย",
    departmentEn: "Sales dept",
    experienceTh: "1 ปี",
    experienceEn: "1 year",
  });
  assert.equal(jobTitle(bilingual, "en"), "Sales");
  assert.equal(jobDepartments([bilingual], "en")[0], "Sales dept");
  assert.equal(jobExperience(bilingual, "en"), "1 year");
});

test("ประกาศงาน: ฟอร์มไม่ส่ง `status` = คงสถานะเดิม (ห้ามถอนประกาศที่เผยแพร่อยู่โดยไม่ตั้งใจ)", () => {
  /* เคสจริง (รอบที่ 266): ฟอร์มที่ยิงไม่ครบเคยทำให้ประกาศที่เผยแพร่อยู่กลายเป็นฉบับร่าง
     แล้ว **หลุดจากหน้าเว็บเงียบ ๆ** — บทเรียนเดียวกับรอบ 263 ("ไม่มีคีย์ = ไม่เปลี่ยนข้อมูล") */
  assert.equal(resolveJobStatus("", "published"), "published", "ไม่ส่ง/ส่งว่าง = คงสถานะเดิม");
  assert.equal(resolveJobStatus("   ", "draft"), "draft", "ช่องว่างล้วน = คงสถานะเดิมเช่นกัน");
  assert.equal(resolveJobStatus("published", "draft"), "published", "ส่งมา = ใช้ค่าที่ส่ง");
  assert.equal(resolveJobStatus("draft", "published"), "draft", "ถอยกลับเป็นร่างได้เมื่อสั่งชัดเจน");
  assert.equal(resolveJobStatus("", "ไม่รู้จัก"), "draft", "สถานะเดิมเสียหาย = ถอยไปฉบับร่าง (ปลอดภัยที่สุด)");
  assert.equal(resolveJobStatus("archived", "published"), "archived", "ค่าที่ไม่รู้จักปล่อยผ่านให้ validator ปฏิเสธ");

  const actions = codeOf("app/admin/careers/actions.ts");
  assert.ok(
    actions.includes('resolveJobStatus(field(formData, "status"), existing.status)'),
    "saveJobAction ต้องใช้ตัวช่วยนี้ (ไม่ตีค่าว่างเป็น draft เอง)",
  );
});

/* ── 3) ประตูความปลอดภัยในโค้ด ───────────────────────────────────────────── */

test("ประกาศงาน: คำสั่งอ่านฝั่งเว็บใช้ประตูอ่านอย่างเดียว + มีเงื่อนไข 'เผยแพร่และไม่อยู่ในถัง'", () => {
  const repo = codeOf("lib/careers/repository.ts");
  assert.ok(repo.includes("readQuery<"), "listJobPostings() ต้องอ่านผ่าน readQuery (role อ่านอย่างเดียว)");
  assert.ok(
    repo.includes("status = 'published' and deleted_at is null"),
    "ต้องมีเงื่อนไขกลางของประกาศที่ขึ้นเว็บได้",
  );
  assert.ok(repo.includes("getPool()"), "งานเขียน/หลังบ้านต้องใช้ getPool()");
  assert.ok(repo.includes("sortJobPostings(result.rows.map(toJobPosting)"), "หน้าเว็บต้องใช้ลำดับประกาศกลาง");
  assert.ok(repo.includes("sortJobPostings(result.rows.map(toAdminJobPosting)"), "หลังบ้านต้องใช้ลำดับประกาศเดียวกับหน้าเว็บ");
});

test("ประกาศงาน: ประตูถังขยะอยู่ที่ SQL ทั้งสองทาง + ลบถาวรต้องอยู่ในถังเท่านั้น", () => {
  const repo = codeOf("lib/careers/repository.ts");
  assert.ok(repo.includes('trashed ? "deleted_at is null" : "deleted_at is not null"'), "ย้าย/กู้คืนต้องมีประตูสองทาง");
  assert.ok(
    repo.includes("delete from job_posting where id = $1 and deleted_at is not null"),
    "ลบถาวรต้องบังคับ 'อยู่ในถัง' ที่ SQL",
  );
  assert.ok(repo.includes("deleted_by"), "ต้องบันทึกคนลบไว้ตรวจย้อนหลัง");
  assert.ok(
    repo.includes("posted_at = case when status = 'published' then now() else null end"),
    "กู้คืนประกาศ = เริ่มรอบประกาศใหม่ (วันที่เผยแพร่ = เวลาที่กู้คืน · รอบ 439)",
  );
});

test("ประกาศงาน: HR จัดการถังขยะของประกาศได้ แต่แก้หน้า/ลำดับไม่ได้ และประกาศใหม่เป็นฉบับร่าง", () => {
  const actions = codeOf("app/admin/careers/actions.ts");
  const permissions = new Map([
    ["saveCareersPageCopyAction", "content"],
    ["saveJobAction", "careers"],
    ["restoreJobRevisionAction", "content"],
    ["createJobAction", "careers"],
    ["trashJobAction", "careers"],
    ["deleteJobForeverAction", "careers"],
    ["reorderJobsAction", "content"],
  ]);
  for (const [actionName, permission] of permissions) {
    const start = actions.indexOf(`export async function ${actionName}`);
    assert.notEqual(start, -1, `${actionName} ต้องยังมีอยู่`);
    const next = actions.indexOf("\nexport async function ", start + 1);
    const action = actions.slice(start, next === -1 ? undefined : next);
    assert.ok(action.includes(`requireAdminUser("${permission}")`), `${actionName} ต้องใช้สิทธิ์ ${permission}`);
  }

  const listPage = codeOf("app/admin/careers/page.tsx");
  assert.ok(listPage.includes('requireAdminUser("careers")'), "HR ต้องเปิดหน้ารายการประกาศได้");
  assert.ok(listPage.includes('can(user.role, "careers")'), "แท็บถังขยะและการลบประกาศต้องใช้สิทธิ์ Careers");
  assert.ok(listPage.includes("canManageCareers ? TAB_IDS"), "HR ต้องเห็นแท็บถังขยะของประกาศงาน");
  assert.ok(listPage.includes("canManageCareers && trashed"), "HR ต้องลบถาวรได้เฉพาะประกาศที่อยู่ในถัง");
  assert.ok(
    codeOf("app/admin/trash/page.tsx").includes('requireAdminUser("trash")'),
    "สิทธิ์ถังขยะของ Careers ต้องไม่เปิดถังขยะส่วนกลางให้ HR",
  );
  assert.ok(listPage.includes('can(user.role, "content")'), "ส่วนแก้ข้อความหน้า/SEO/ประวัติรุ่น/จัดลำดับต้องตรวจสิทธิ์กว้าง");
  assert.ok(listPage.includes("const canOpenEditor = !trashed || canManageContent"), "HR ต้องกู้คืนก่อนเปิดแก้ไขประกาศในถัง");
  const newPage = codeOf("app/admin/careers/new/page.tsx");
  const editPage = codeOf("app/admin/careers/[id]/page.tsx");
  assert.ok(newPage.includes('requireAdminUser("careers")'), "HR ต้องเปิดฟอร์มสร้างประกาศได้");
  assert.ok(editPage.includes('requireAdminUser("careers")'), "HR ต้องเปิดฟอร์มแก้ประกาศได้");
  assert.ok(editPage.includes("!canManageContent"), "HR ต้องถูกกันจากประกาศในถังขยะ/ประวัติรุ่น");
  assert.ok(listPage.includes("canManageContent && careersPageCopy !== null"), "HR ต้องไม่เห็นฟอร์มแก้ข้อความหน้า");
  assert.ok(listPage.includes("!canManageContent || reorderItems.length < 2"), "HR ต้องไม่เห็นเครื่องมือจัดลำดับ");

  assert.ok(actions.includes('existing.deletedAt !== null && !can(user.role, "content")'), "Server Action ต้องกันแก้ประกาศในถัง");
  assert.ok(actions.includes('const sortOrder = can(user.role, "content") ? input.sortOrder : existing.sortOrder'), "HR เปลี่ยนลำดับประกาศเดิมไม่ได้");
  assert.ok(actions.includes("nextJobSortOrder("), "ลำดับประกาศใหม่ของ HR ต้องกำหนดจากเซิร์ฟเวอร์");
  assert.ok(actions.includes('status: "draft"'), "createJobAction ต้องตั้งเป็นฉบับร่างเสมอ (มติ D26 ข้อ 5)");
  assert.ok(actions.includes("newJobId(Date.now())"), "รหัสประกาศออกที่เซิร์ฟเวอร์ ไม่รับจากฟอร์ม");
});

test("ประกาศงาน: จอหลังบ้านมีฟอร์มเดียว (ไม่มี <form> ซ้อน) และพรีวิวใช้ JobBoard ตัวจริง", () => {
  const form = codeOf("features/admin/ui/job-form.tsx");
  const forms = form.match(/<form/g) ?? [];
  assert.equal(forms.length, 1, "ต้องมี <form> เดียวในไฟล์ฟอร์ม (บทเรียนรอบที่ 129)");
  assert.ok(form.includes("JobBoard"), "พรีวิวต้องใช้ตัวเรนเดอร์เดียวกับหน้าเว็บ");
  assert.ok(form.includes("previewBoard"), "พรีวิวต้องสร้างจากค่าที่กรอกค้าง (ไม่ใช่ภาพนิ่ง)");
});

test("ประกาศงาน: นำเข้าอยู่หน้าสร้าง · ไปหน้าร่างได้ · เผยแพร่ทีละรายการ/เลือก/ทั้งหมด", () => {
  const listPage = codeOf("app/admin/careers/page.tsx");
  const createPage = codeOf("app/admin/careers/new/page.tsx");
  const importUi = codeOf("features/admin/ui/careers-spreadsheet-import.tsx");
  const bulkUi = codeOf("features/admin/ui/careers-bulk-publish.tsx");
  const singleUi = codeOf("features/admin/ui/careers-draft-publish.tsx");
  const actions = codeOf("app/admin/careers/actions.ts");
  const repo = codeOf("lib/careers/repository.ts");

  assert.ok(!listPage.includes("CareersSpreadsheetImport"), "ตัวนำเข้าไม่ควรอยู่หน้ารายการ");
  assert.ok(createPage.includes("CareersSpreadsheetImport"), "ตัวนำเข้าต้องอยู่หน้าสร้างประกาศ");
  assert.ok(importUi.includes("xlsxImportClear"), "ต้องมีปุ่มล้างไฟล์/ตัวอย่างที่ยังไม่บันทึก");
  assert.ok(importUi.includes("fileInput.current.value = \"\""), "ล้างตัวอย่างต้องล้างไฟล์ที่เลือกด้วย");
  assert.ok(
    importUi.includes("Already imported postings are not removed") || importUi.includes("xlsxImportClearHint"),
    "ข้อความต้องแยกการล้างตัวอย่างออกจากการลบประกาศที่นำเข้าแล้ว",
  );
  assert.ok(listPage.includes("CareersBulkPublish"), "ต้องแสดงปุ่มเผยแพร่รวมบนหน้ารายการ");
  assert.ok(importUi.includes("/admin/careers?tab=draft"), "นำเข้าแล้วต้องมีทางไปดูฉบับร่างทั้งหมด");
  assert.ok(
    importUi.includes("row.sequence") && importUi.includes("row.sourceRow"),
    "พรีวิวต้องแสดงลำดับจากคอลัมน์ในไฟล์ และเลขแถว Excel แยกกัน (ห้ามเอาเลขแถวมาแทนลำดับ)",
  );
  assert.ok(
    repo.includes("previous_trashed") && repo.includes("trashedDuplicate"),
    "ตัวนำเข้าต้องตรวจแถวซ้ำที่อยู่ในถังขยะและรายงานให้หน้าจอ (ไม่กู้คืน/ไม่ทับเอง)",
  );
  assert.ok(actions.includes("result.trashedDuplicate"), "action ต้องนับจำนวนรายการซ้ำในถังขยะ");
  assert.ok(
    importUi.includes("result.trashedDuplicates") && importUi.includes("xlsxImportViewTrash"),
    "หน้าจอต้องแจ้งจำนวนรายการซ้ำในถังขยะพร้อมลิงก์ไปดูถังขยะ",
  );
  assert.ok(listPage.includes("buildPostingBoard([previewPosting]"), "พรีวิวต้องใช้ข้อมูลประกาศจริงกับตัวแปลงกระดาน");
  assert.ok(listPage.includes("m.previewPosting"), "ประกาศฉบับร่างต้องมีปุ่มพรีวิว");
  assert.ok(listPage.includes('form="bulk-publish-form"'), "checkbox ของแต่ละแถวต้องผูกกับฟอร์มเผยแพร่รวม");
  assert.ok(listPage.includes("CareersDraftPublish"), "แต่ละฉบับร่างต้องมีปุ่มเผยแพร่");
  assert.ok(bulkUi.includes("required"), "ต้องยืนยันก่อนเผยแพร่");
  assert.ok(bulkUi.includes('name="publishAll"'), "ต้องเลือกเผยแพร่ฉบับร่างทั้งหมดได้");
  assert.ok(bulkUi.includes("publishSelectedJobDraftsAction"), "ฟอร์มต้องใช้ action เผยแพร่รายการที่เลือก");

  for (const actionName of ["publishOneJobDraftAction", "publishSelectedJobDraftsAction"]) {
    const start = actions.indexOf(`export async function ${actionName}`);
    assert.notEqual(start, -1, `ต้องมี Server Action ${actionName}`);
    const next = actions.indexOf("\nexport async function ", start + 1);
    const publishAction = actions.slice(start, next === -1 ? undefined : next);
    assert.ok(publishAction.includes('requireAdminUser("careers")'), `${actionName} ต้องตรวจสิทธิ์ Careers`);
  }
  assert.ok(actions.includes('field(formData, "confirmPublish")'), "action รวมต้องตรวจคำยืนยันจากฟอร์ม");
  assert.ok(repo.includes("posted_at = coalesce(posted_at, now())"), "เผยแพร่ต้องใช้เวลาปัจจุบันเมื่อยังไม่มีวันที่");
  assert.ok(singleUi.includes("publishOneJobDraftAction"), "ปุ่มรายแถวต้องเรียก action เผยแพร่รายการเดียว");
});

test("ประกาศงาน: พจนานุกรมพื้นที่ใหม่ + มี EN ครบคู่ (ด่าน check:i18n เสริม)", () => {
  const th = codeOf("lib/i18n/messages/areas/th/adminCareers.ts");
  const en = codeOf("lib/i18n/messages/areas/en/adminCareers.ts");
  const countKeys = (source: string): number => (source.match(/^ {2}\w+:/gm) ?? []).length;
  assert.equal(countKeys(th), countKeys(en), "จำนวนคีย์ th/en ต้องเท่ากัน");
  assert.ok(!th.includes("as const"), "ไฟล์พื้นที่ห้ามใส่ `as const` (type Messages มาจาก th)");
  assert.ok(th.includes("trashContentJob") === false, "ป้ายถังขยะอยู่พื้นที่ adminTrash ไม่ใช่ที่นี่");
  assert.ok(th.includes("trashKindJob") === false, "ป้ายชนิดของถังขยะก็อยู่พื้นที่ adminTrash เช่นกัน");
});

/* ── 4) ถังขยะกลาง + ตัวลบอัตโนมัติ ──────────────────────────────────────── */

test("ประกาศงาน: อยู่ในทะเบียนถังขยะเนื้อหา (เก็บตลอด ไม่ลบอัตโนมัติ) + ชี้แท็บที่มีจริง", () => {
  assert.ok([...CONTENT_TRASH_KINDS].includes("job"), "ประกาศงานต้องอยู่ใน CONTENT_TRASH_KINDS");
  assert.equal(CONTENT_TRASH_SCREENS.job, "/admin/careers?tab=trash", "ต้องลิงก์ไปแท็บถังขยะของจอประกาศงาน");
  assert.equal(JOB_TRASH_RETENTION_DAYS, null, "มติเจ้าของ 2026-12-26: ประกาศงานในถังเก็บตลอด");

  const page = codeOf("app/admin/careers/page.tsx");
  assert.ok(page.includes('["all", "draft", "published", "trash"]'), "หน้าจอต้องมีแท็บ trash จริง");
  assert.ok(page.includes("{m.trashHint}"), "หน้าประกาศงานต้องแสดงข้อความเก็บตลอดโดยไม่ต้องเติมจำนวนวัน");
  assert.ok(!page.includes("JOB_TRASH_RETENTION_DAYS"), "ไม่ต้องอ้างระยะวันของประกาศงานอีก (เก็บตลอด)");
  const repo = codeOf("lib/careers/repository.ts");
  assert.ok(repo.includes("and deleted_at is not null"), "ตัวลบถาวรต้องมีประตู SQL");

  for (const locale of ["th", "en"]) {
    const dictionary = codeOf(`lib/i18n/messages/areas/${locale}/adminCareers.ts`);
    assert.ok(!dictionary.includes("30 วัน"), `${locale}: ห้าม hardcode 30 วันในข้อความถังขยะประกาศงาน`);
    assert.ok(!dictionary.includes("30 days"), `${locale}: ห้าม hardcode 30 days ในข้อความถังขยะประกาศงาน`);
    assert.ok(!dictionary.includes("{days}"), `${locale}: ประกาศงานเก็บตลอด จึงไม่ใช้ {days}`);
  }
});

test("ประกาศงาน: ตัวนำเข้ามีจริง + ลงทะเบียนใน package.json + ค่าเริ่มต้นไม่ทับงานคน", () => {
  const script = codeOf("scripts/import-careers.ts");
  assert.ok(script.includes("protect-edited"), "ค่าเริ่มต้นของตัวนำเข้าต้องเป็น protect-edited");
  assert.ok(script.includes("isJobGenderValue("), "ต้องตรวจคีย์เพศก่อนเขียนลงฐานข้อมูล");
  assert.ok(script.includes("JOBS"), "ต้องดึงข้อมูลตั้งต้นจาก JOBS + พจนานุกรม");

  const pkg = JSON.parse(sourceOf("package.json")) as { readonly scripts?: Readonly<Record<string, string>> };
  assert.ok(
    (pkg.scripts?.["careers:import"] ?? "").includes("scripts/import-careers.ts"),
    "package.json ต้องมีสคริปต์ careers:import",
  );
});

test("ประกาศงาน: หน้า /careers ถอยไปใช้ข้อมูลในโค้ดได้เมื่อไม่มีฐานข้อมูล (หน้าเว็บต้องไม่พัง)", () => {
  const page = codeOf("app/[lang]/careers/page.tsx");
  assert.ok(page.includes("listJobPostings("), "ต้องอ่านประกาศจากฐานข้อมูล");
  assert.ok(page.includes("buildBoard(messages)"), "ต้องมีทางถอยไปใช้ข้อมูลตั้งต้นในโค้ดเมื่อไม่มีฐานข้อมูล");
  assert.ok(page.includes("isDatabaseConfigured()"), "ต้องแยกกรณี 'ไม่มีฐานข้อมูล' ออกจาก 'ไม่มีประกาศที่เผยแพร่'");
  assert.ok(
    page.includes("databaseReady ? buildPostingBoard(") && !page.includes("postings.length > 0 ?"),
    "ฐานข้อมูลพร้อม = ใช้ฐานข้อมูลเสมอ (กระดานว่างได้) · ไม่พร้อม = ถอยไปใช้โค้ด (ห้ามฟื้นประกาศที่ลบไปแล้ว)",
  );
});

test("ประกาศงาน: ช่องเลือกตำแหน่งในใบสมัครใช้รายการเดียวกับกระดาน (จากฐานข้อมูล)", () => {
  const fields = codeOf("features/forms/ui/form-fields.tsx");
  assert.ok(fields.includes("strings.positions ?? JOBS.map("), "ไม่ส่ง positions = ต้องถอยไปใช้ JOBS เดิม (ทางของบล็อก)");

  const form = codeOf("features/careers/ui/application-form.tsx");
  assert.ok(form.includes("positions"), "ApplicationForm ต้องรับรายการตำแหน่งจากผู้เรียกได้");

  const page = codeOf("app/[lang]/careers/page.tsx");
  assert.ok(page.includes("positions={"), "หน้า /careers ต้องส่งรายการตำแหน่งที่แสดงจริงเข้าใบสมัคร");
  assert.ok(page.includes("jobTitle(posting, lang)"), "ชื่อตำแหน่งในตัวเลือกต้องมาจากประกาศในฐานข้อมูล");
  assert.ok(page.includes("jobDepartment(posting, lang)"), "ชื่อฝ่ายในตัวเลือกต้องมาจากประกาศในฐานข้อมูล (รอบ 439)");
});

test("ประกาศงาน: ของเดิมของหน้า /careers ยังอยู่ครบ (เทมเพลต/ตัวกรอง/ข้อมูลตั้งต้นในโค้ด)", () => {
  /* กันการเผลอลบของเดิมที่ยังใช้เป็นทางถอย (เลย์เอาต์เดิม + เทมเพลตบล็อก + ตัวกรองฝ่าย) */
  for (const file of [
    "features/careers/board.ts",
    "features/careers/jobs.ts",
    "features/careers/ui/job-board.tsx",
  ]) {
    assert.ok(sourceOf(file).length > 0, `${file} ต้องยังมีอยู่จริง`);
  }
  /* รอบที่ 266: ถอดตัวสร้างหน้า careers + เทมเพลต + บล็อก jobBoard ออกแล้ว — ต้องไม่กลับมา */
  assert.throws(() => sourceOf("lib/blocks/careers-template.ts"), "เทมเพลต careers ต้องถูกลบแล้ว");
  const registry = codeOf("lib/blocks/templates.ts");
  assert.ok(!registry.includes("careers"), "ทะเบียนเทมเพลตต้องไม่มี careers");
  assert.ok(!codeOf("lib/blocks/types.ts").includes("jobBoard"), "ชนิดบล็อก jobBoard ต้องถูกถอดออก");
});

/* ── รอบที่ 276 (ปิดหนี้ D-265-2): ใบสมัครเก็บ "ชื่อตำแหน่ง" ที่อ่านรู้เรื่อง ───────────── */

test("careers: ใบสมัครส่ง 'ชื่อตำแหน่ง (ฝ่าย)' เป็นค่า topic + แปลงค่าเก่า (รหัส) ได้", () => {
  const fields = readFileSync("features/forms/ui/form-fields.tsx", "utf8");
  assert.ok(
    fields.includes('const label = jobPositionLabel(position.title, position.department ?? "")'),
    "ตัวเลือกตำแหน่งต้องประกอบชื่อตำแหน่งกับฝ่าย (รอบ 439 — คำขอฝ่าย HR)",
  );
  assert.ok(
    fields.includes("value={label}"),
    "ตัวเลือกตำแหน่งต้องส่งชื่อตำแหน่ง (พร้อมฝ่าย) — กล่องข้อความ/อีเมล HR/CSV ต้องอ่านรู้เรื่อง",
  );
  assert.ok(!/value=\{position\.id\}/.test(fields), "ห้ามส่งรหัสเป็นค่า topic อีก");
  assert.ok(!/value=\{position\.title\}/.test(fields), "ห้ามส่งแต่ชื่อตำแหน่งโดยไม่มีฝ่าย (ชื่อซ้ำกันหลายฝ่าย)");

  /* ตัวแปลงค่าเก่า → ชื่อ (pure) */
  const titles = new Map([["j1700000000000", "พนักงานผลิต"], ["production", "ฝ่ายผลิต"]]);
  assert.equal(jobTitleByTopic("j1700000000000", titles), "พนักงานผลิต", "รหัสใหม่ต้องแปลงเป็นชื่อ");
  assert.equal(jobTitleByTopic("production", titles), "ฝ่ายผลิต", "คีย์พจนานุกรมเดิมต้องแปลงได้");
  assert.equal(jobTitleByTopic("พนักงานขาย", titles), "พนักงานขาย", "ค่าที่เป็นชื่ออยู่แล้วต้องคงเดิม");
  assert.equal(jobTitleByTopic("ไม่รู้จัก", titles), "ไม่รู้จัก", "หาไม่เจอ = คงค่าเดิม (ห้ามแต่งขึ้นเอง)");
  assert.equal(jobTitleByTopic("   ", titles), "", "ว่าง = ว่าง");

  /* หน้าจอหลังบ้านต้องใช้ตัวแปลงนี้ทั้งกล่องข้อความและ CSV */
  for (const file of ["app/admin/inbox/page.tsx", "app/admin/inbox/export/route.ts"]) {
    assert.ok(readFileSync(file, "utf8").includes("jobTitleByTopic"), `${file}: ต้องแปลงค่า topic ก่อนแสดง`);
  }
});
