/**
 * "ระยะเวลาเก็บข้อมูลส่วนบุคคล" (X2b) — **ตรรกะล้วน ทดสอบได้ ไม่มี Next/DB/env**
 *
 * ทำไมต้องมี
 * - ฟอร์มหน้าเว็บเก็บชื่อ/อีเมล/เบอร์/ข้อความ (+ เรซูเม่) และตารางร่องรอยการใช้งานเก็บอีเมลผู้ดูแล
 *   ⇒ ทั้งหมดเป็น **ข้อมูลส่วนบุคคล** (PDPA) ต้องมีกำหนดระยะเวลาเก็บและต้องลบจริงเมื่อครบ
 * - ระยะเวลาที่ **ตัวลบ** ใช้ กับที่ **หน้า `/privacy` ประกาศ** ต้องเป็นค่าเดียวกัน
 *   ⇒ รวมไว้ที่ไฟล์นี้ที่เดียว (ถ้าแก้ตัวเลข เอกสารสาธารณะก็เปลี่ยนตาม — ไม่มีทางหลุดจากกัน)
 *
 * มติผู้ใช้ 2026-10-03 (รอบที่ 74)
 *   ติดต่อ/ข่าวสาร 1 ปี (365 วัน) · ใบสมัครงาน 6 เดือน (180 วัน)
 *   · พยายามล็อกอินหลังบ้าน 30 วัน · บันทึกการแก้ไขเนื้อหา 90 วัน (มติ Q16 เดิม)
 *
 * มติผู้ใช้ 2026-10-03 (รอบที่ 77 — ผู้ใช้เลือกเอง)
 *   **ประวัติเนื้อหา (บล็อก/ฟิลด์) เก็บ 1 ปี** — `content_revision` + `page_document_revision`
 *   ⚠️ ตอนลบ **เก็บรุ่นล่าสุดของแต่ละหน้าไว้เสมอ** (`REVISIONS_KEPT_PER_PAGE`)
 *      ⇒ ต่อให้ทั้งหน้าถูกแก้ครั้งสุดท้ายนานกว่า 1 ปี ก็ยังย้อนกลับได้อย่างน้อย 1 รุ่น
 *      และเลขรุ่น (`revision`) ยังเดินหน้าต่อ ไม่ถูกนำกลับมาใช้ซ้ำ
 *
 * ⚠️ ไฟล์นี้เป็น "นโยบาย" เท่านั้น — การอ่าน/ลบจริงอยู่ที่ `lib/retention/purge.ts`
 */

/** จำนวนวันที่เก็บของแต่ละชั้นข้อมูล (หน่วย: วัน) */
export const RETENTION_DAYS = {
  /** ข้อความจากฟอร์มติดต่อ */
  contact: 365,
  /** อีเมลจากฟอร์มรับข่าวสาร */
  newsletter: 365,
  /** ใบสมัครงาน + ไฟล์เรซูเม่ (ไฟล์ถูกลบตามแถวแม่ด้วย `on delete cascade`) */
  careers: 180,
  /** ร่องรอยการพยายามล็อกอินหลังบ้าน (ใช้คำนวณ rate limit) */
  loginAttempt: 30,
  /** บันทึกว่าผู้ดูแลทำอะไร (audit log) */
  auditLog: 90,
  /**
   * เซสชันหลังบ้าน (`admin_session`) — นับจาก **เวลาหมดอายุ/ถูกเพิกถอน** ไม่ใช่เวลาสร้าง (รอบที่ 95)
   * เก็บ 30 วัน: พอให้ตรวจย้อนหลังว่า "เครื่องไหนเข้าเมื่อไร" โดยไม่สะสมข้อมูลอุปกรณ์ไว้ยาว
   */
  adminSession: 30,
  /** ประวัติเอกสารบล็อก (`page_document_revision`) — เก็บ 1 ปี ตามมติรอบที่ 77 */
  blockRevision: 365,
  /** ประวัติเนื้อหาแบบฟิลด์ (`content_revision`) — เก็บ 1 ปี ตามมติรอบที่ 77 */
  contentRevision: 365,
  /**
   * ประวัติรุ่นของ สินค้า/เมนูอาหาร/ข่าว (`entity_revision`) — เก็บ 1 ปี (มติเจ้าของ รอบที่ 143)
   * ⚠️ ตอนลบ **เก็บรุ่นล่าสุดของแต่ละรายการไว้เสมอ** (หลักเดียวกับประวัติเนื้อหา)
   */
  entityRevision: 365,
} as const;

export type RetentionClass = keyof typeof RETENTION_DAYS;

/** ลำดับที่ใช้ทั้งในหน้าจอและรายงาน — เรียงจาก "ข้อมูลบุคคลทั่วไป" ไป "ร่องรอยของเจ้าหน้าที่" */
export const RETENTION_CLASSES: readonly RetentionClass[] = [
  "contact",
  "newsletter",
  "careers",
  "blockRevision",
  "contentRevision",
  "entityRevision",
  "loginAttempt",
  "auditLog",
  "adminSession",
];

/** ชั้นข้อมูลที่มาจากฟอร์มหน้าเว็บ (ตาราง `form_submission`) */
export const FORM_RETENTION_CLASSES: readonly RetentionClass[] = ["contact", "newsletter", "careers"];

/** ชั้นข้อมูลประวัติเนื้อหา — ⚠️ ลบแบบ "เก็บรุ่นล่าสุดต่อหน้าไว้เสมอ" (ดู `REVISIONS_KEPT_PER_PAGE`) */
export const REVISION_RETENTION_CLASSES: readonly RetentionClass[] = ["blockRevision", "contentRevision"];

/** ชั้นข้อมูลที่เป็นร่องรอยการใช้งาน (เฉพาะเจ้าหน้าที่) */
export const LOG_RETENTION_CLASSES: readonly RetentionClass[] = ["loginAttempt", "auditLog", "adminSession"];

/**
 * ระยะเก็บของ **"ถังขยะ"** (X2.4 · รอบที่ 78) = 30 วัน (ภาพ/พรีเซ็ต/สินค้า/เมนู/ข่าว/สไลด์)
 *
 * ⚠️ ต่างจากชั้นข้อมูลด้านบน: ของในถังคือ **ภาพ/พรีเซ็ตบล็อกที่ผู้ดูแลเป็นคนลบ** ไม่ใช่ข้อมูลส่วนบุคคล
 *    ⇒ ไม่ถูกนับใน `RETENTION_CLASSES` และ **ไม่แสดงบนหน้า `/privacy`** (แต่ตัวเลขยังอยู่ที่ไฟล์นี้ที่เดียว
 *    ตามกฎ "ห้ามพิมพ์ตัวเลขซ้ำที่อื่น" — มีเทสต์กันไว้)
 * ⚠️ ของในถัง **ยังไม่หาย** จนกว่าจะพ้นระยะนี้ (กู้คืนได้ตลอด) — แล้วจึงถูกลบถาวรอัตโนมัติ
 */
export const TRASH_RETENTION_DAYS = 30;

/**
 * ระยะเก็บของ **ประกาศรับสมัครงานในถังขยะ** = เก็บตลอดไป (มติเจ้าของ 2026-12-26)
 * - `null` = ไม่มีวันหมดอายุ ⇒ **ไม่ถูกลบอัตโนมัติ** (ยังกดลบถาวรเองได้)
 * - เฉพาะ `job_posting` (โพสต์หางาน) — ชนิดอื่นยังใช้ `TRASH_RETENTION_DAYS` (30 วัน)
 * - เหตุผล: ฝ่าย HR เก็บตำแหน่งที่เปิดซ้ำบ่อยไว้ใช้ซ้ำในเดือนถัด ๆ ไป
 */
export const JOB_TRASH_RETENTION_DAYS: number | null = null;

/**
 * จำนวนรุ่นล่าสุดของ **แต่ละหน้า** ที่เก็บไว้เสมอ แม้เก่ากว่าระยะเก็บ
 * ทำไมไม่ลบทิ้งหมด: ประวัติคือ "ตาข่ายกันพลาด" เวลามีคนแก้เนื้อหาผิด — เก็บรุ่นสุดท้ายไว้ 1 รุ่น
 * = ยังกู้คืนได้ และราคาที่จ่ายคือ 1 แถวต่อหน้า (ไม่ใช่ข้อมูลที่โตต่อเนื่อง)
 */
export const REVISIONS_KEPT_PER_PAGE = 1;

/** ชื่อ action ใน audit log ที่ใช้บันทึกว่า "รอบนี้ลบไปเท่าไร" (และใช้เช็คว่าถึงรอบลบถัดไปหรือยัง) */
export const PURGE_AUDIT_ACTION = "retention-purge";

/** ตรวจซ้ำไม่ถี่กว่านี้ เมื่อลบแบบ "ตามรอบ" (ผู้ดูแลยังกดลบเองได้เสมอ) */
export const LAZY_PURGE_INTERVAL_HOURS = 24;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type PurgeStep = {
  readonly cls: RetentionClass;
  readonly days: number;
  /** เวลาตัด (ISO) — แถวที่เก่ากว่านี้ถูกลบ */
  readonly cutoffIso: string;
};

/** จำนวนวันของชั้นข้อมูล — โยน error ถ้าค่าคงที่ถูกแก้เป็นค่าที่ไม่มีความหมาย (กันลบผิดพลาด) */
export function retentionDaysFor(cls: RetentionClass): number {
  const days = RETENTION_DAYS[cls];
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(`retention days of "${cls}" must be a positive integer (got ${String(days)})`);
  }
  return days;
}

/** เวลาตัดของชั้นข้อมูล (แถวที่ `created_at` เก่ากว่านี้ = หมดอายุ) */
export function cutoffFor(cls: RetentionClass, now: Date): Date {
  return new Date(now.getTime() - retentionDaysFor(cls) * MS_PER_DAY);
}

export function cutoffIsoFor(cls: RetentionClass, now: Date): string {
  return cutoffFor(cls, now).toISOString();
}

/** เวลาตัดของถังขยะ — รายการที่ถูกลบก่อนเวลานี้ = ถูกลบถาวร (X2.4) · ชนิดที่เก็บตลอด (`null`) ไม่เรียกฟังก์ชันนี้ */
export function trashCutoffFor(now: Date, days: number = TRASH_RETENTION_DAYS): Date {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(`trash retention days must be a positive integer (got ${String(days)})`);
  }
  return new Date(now.getTime() - days * MS_PER_DAY);
}

export function trashCutoffIsoFor(now: Date, days: number = TRASH_RETENTION_DAYS): string {
  return trashCutoffFor(now, days).toISOString();
}

export function isExpired(createdAt: Date | string, cls: RetentionClass, now: Date): boolean {
  const created = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  return created.getTime() < cutoffFor(cls, now).getTime();
}

/**
 * แผนลบของรอบนี้ — ทุกชั้นข้อมูลพร้อมเวลาตัด
 * คืนเป็นข้อมูลล้วน ⇒ เอาไปแสดงบนหน้าจอ/เขียนเทสต์ได้โดยไม่ต้องมี DB
 */
export function planPurge(now: Date): readonly PurgeStep[] {
  return RETENTION_CLASSES.map((cls) => ({
    cls,
    days: retentionDaysFor(cls),
    cutoffIso: cutoffIsoFor(cls, now),
  }));
}

/**
 * ถึงรอบลบหรือยัง — ใช้กับการลบอัตโนมัติ (ไม่ได้ตั้ง cron ไว้ ก็ยังมีตาข่ายกันลืม)
 *
 * - ไม่เคยลบ / ค่าที่อ่านมาเพี้ยน → **ลบ** (ปลอดภัยกว่า: ปล่อยข้อมูลค้างคือความเสี่ยง PDPA)
 * - เคยลบไม่ถึง `LAZY_PURGE_INTERVAL_HOURS` ชั่วโมงก่อน → ยังไม่ต้องลบซ้ำ (ไม่ยิงทุกล็อกอิน)
 */
export function shouldRunPurge(lastRunAtIso: string | null, now: Date): boolean {
  if (lastRunAtIso === null || lastRunAtIso.trim() === "") return true;

  const last = new Date(lastRunAtIso);
  if (Number.isNaN(last.getTime())) return true;

  const elapsed = now.getTime() - last.getTime();
  /* เวลาในอนาคต (นาฬิกาเพี้ยน/ข้อมูลเพี้ยน) → ถือว่ายังไม่ต้องลบ เพื่อไม่ให้ยิงซ้ำรัว ๆ */
  if (elapsed < 0) return false;

  return elapsed >= LAZY_PURGE_INTERVAL_HOURS * 60 * 60 * 1000;
}

/** เวลาที่จะถึงรอบลบถัดไป (ใช้บอกผู้ดูแลบนหน้าจอ) — คืน null ถ้าควรลบเดี๋ยวนี้แล้ว */
export function nextPurgeDueAt(lastRunAtIso: string | null): Date | null {
  if (lastRunAtIso === null || lastRunAtIso.trim() === "") return null;
  const last = new Date(lastRunAtIso);
  if (Number.isNaN(last.getTime())) return null;
  return new Date(last.getTime() + LAZY_PURGE_INTERVAL_HOURS * 60 * 60 * 1000);
}

/** สรุปผลการลบเป็นข้อความสั้น ๆ สำหรับ `detail` ของ audit log */
export function summarizePurge(counts: Readonly<Record<RetentionClass, number>>): string {
  return RETENTION_CLASSES.map((cls) => `${cls}=${counts[cls]}`).join(" ");
}
