"use server";

import { recordAudit } from "@/lib/audit/log";
import type { PublicFormState } from "@/features/forms/state";
import { isDatabaseConfigured } from "@/lib/content/repository";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_FILES,
  isAttachmentAllowed,
  isContactAttachmentAllowed,
  readAttachmentInfo,
  safeAttachmentName,
} from "@/lib/forms/attachment";
import { compressContactAttachment } from "@/lib/forms/attachment-compress";
import {
  evaluateFormSubmissionRate,
  evaluateSubmissionRate,
  looksLikeSpamContent,
  normalizeSubmissionFields,
  validateSubmission,
} from "@/lib/forms/model";
import {
  hasRecentDuplicateSubmission,
  insertAttachment,
  insertSubmission,
  recentFormSubmissionTimes,
  recentSubmissionTimes,
  setFormNotificationStatus,
} from "@/lib/forms/repository";
import { formTokenSecretOf, verifyFormToken } from "@/lib/forms/token";
import { sendFormAutoReply, sendFormNotification } from "@/lib/forms/email-delivery";

/**
 * Server Action ของ "ฟอร์มหน้าเว็บ" (X1.9) — ติดต่อ · รับข่าวสาร · สมัครงาน
 *
 * ⚠️ หน้านี้เป็น **สาธารณะ** (ไม่ต้องล็อกอิน) ⇒ ต้องป้องกันตัวเองให้ครบ
 *   1. ตรวจค่าฝั่งเซิร์ฟเวอร์เสมอ (ไม่เชื่อ HTML attribute)
 *   2. กับดักบอต (honeypot) — ตอบ "สำเร็จ" แต่บันทึกเป็นสแปม (ไม่บอกบอต)
 *   3. time-trap token (HMAC) — ต้องขอ token สดจาก `/api/forms/token` แล้วใช้เวลาเติม ≥ 1.5 วินาที
 *      ⇒ บอทที่ยิง POST ตรงไม่ผ่าน (หน้าเว็บเป็น ISR จึงออก token ตอน render ไม่ได้)
 *   4. จำกัดความถี่ต่ออีเมล (5 ครั้ง / 10 นาที) + เพดานรวมต่อฟอร์ม (20 ครั้ง / 10 นาที · ไม่นับ spam)
 *   5. ตรวจเนื้อหาเบื้องต้น (ลิงก์เกิน 3 จุด / ข้อความเดิมใน 24 ชม.) ⇒ บันทึกเป็นสแปมเงียบ ๆ
 *   6. ตรวจความถี่/เพดาน **ก่อน** ประมวลผลไฟล์แนบ (กัน CPU ถูกยิงรัว)
 *   7. ไม่คืนรายละเอียดภายในให้ผู้ใช้ (แค่รหัสสถานะ)
 *   8. ไฟล์แนบสูงสุด 3 ไฟล์ ต่อไฟล์ ≤ 5MB — ตรวจจากไบต์จริง (magic bytes)
 *   9. ไม่เก็บ IP/คุกกี้/ข้อมูลส่วนบุคคลเพิ่มเติม และไม่เรียกบริการภายนอก
 */

/* ⚠️ ห้าม export ค่าคงที่จากไฟล์ "use server" — ได้เฉพาะฟังก์ชัน async (ดู features/forms/state.ts) */

type PreparedAttachment = {
  readonly filename: string;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly data: Uint8Array;
};

export async function submitPublicFormAction(_previous: PublicFormState, formData: FormData): Promise<PublicFormState> {
  const fields: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    /* ข้ามฟิลด์ภายในของ React Server Action ($ACTION_REF_1, $ACTION_ID_*, $ACTION_KEY ฯลฯ) */
    if (key.startsWith("$")) continue;
    if (typeof value === "string") fields[key] = value;
  }

  const consent = fields["consent"] === "1" || fields["consent"] === "on" || fields["consent"] === "true";

  /*
    รับชื่อช่องจากหน้าเว็บรุ่นเก่าด้วย (รอบที่ 296) — ฟอร์มติดต่อเคยส่งช่องข้อความชื่อ `details`
    แต่ validator อ่าน `message` ⇒ กรอกครบแล้วไม่ถูกบันทึก (บั๊กจริง: ไม่มีข้อความเข้าหลังบ้าน)
  */
  const normalized = normalizeSubmissionFields(fields);
  const result = validateSubmission(formData.get("form"), normalized);

  if (!result.ok) {
    return {
      status: "invalid",
      fields: result.issues.map((issue) => issue.field),
      consent,
    };
  }

  const form = result.value.form;
  const fileField = form === "careers" ? "resume" : "attachments";
  const fileErrorField = form === "careers" ? "resume" : "attachments";
  const hasUploadForm = form === "contact" || form === "careers";

  /*
    Time-trap: token ต้องออกโดยเซิร์ฟเวอร์ (HMAC) และมีอายุพอให้มนุษย์กรอก
    - ไม่มี/ปลอม/หมดอายุ/เร็วเกิน ⇒ ตอบ invalid (ไม่บันทึก ไม่ส่งเมล)
    - honeypot spam ข้ามด่านนี้ได้ (จะถูกบันทึกเป็น spam อยู่แล้ว)
  */
  if (!result.spam) {
    const verdict = verifyFormToken(fields["formToken"] ?? "", form, Date.now(), formTokenSecretOf(process.env));
    if (verdict !== "ok") {
      return { status: "invalid", fields: [], consent };
    }
  }

  /* สัญญาณสแปมจากเนื้อหา (ลิงก์เกินเกณฑ์) — ยังเก็บแถวไว้ให้เห็นในแท็บสแปม แต่ไม่ส่งอีเมล */
  let spam = result.spam || looksLikeSpamContent(result.value);

  if (!isDatabaseConfigured()) {
    return { status: "unavailable", fields: [], consent };
  }

  /* จำกัดความถี่ (ต่ออีเมล) — ตรวจก่อนประมวลผลไฟล์แนบ */
  try {
    const recent = await recentSubmissionTimes(result.value.email);
    if (evaluateSubmissionRate(recent, Date.now()).blocked) {
      return { status: "rate-limited", fields: [], consent };
    }
  } catch {
    /* อ่านไม่ได้ = ปล่อยผ่าน (ไม่ให้ผู้ใช้จริงส่งไม่ได้เพราะ DB สะดุด) */
  }

  /* เพดานรวมต่อฟอร์ม (กันบอทสุ่มอีเมลยิงรัว) — นับเฉพาะแถวที่ไม่ใช่ spam */
  if (!spam) {
    try {
      const recentForm = await recentFormSubmissionTimes(form);
      if (evaluateFormSubmissionRate(recentForm, Date.now()).blocked) {
        return { status: "rate-limited", fields: [], consent };
      }
    } catch {
      /* อ่านไม่ได้ = ปล่อยผ่าน */
    }
  }

  /* ข้อความเดิมจากอีเมลเดียวกันภายใน 24 ชม. ⇒ สแปมซ้ำ (เงียบ) */
  if (!spam && form !== "newsletter" && result.value.message.trim() !== "") {
    try {
      if (await hasRecentDuplicateSubmission(result.value.email, result.value.message)) {
        spam = true;
      }
    } catch {
      /* อ่านไม่ได้ = ไม่ติดธง */
    }
  }

  /*
    ไฟล์แนบ — ตรวจจาก "ไบต์จริง" ไม่ใช่นามสกุล (ประมวลผลหลังผ่านด่านทั้งหมดและข้ามเมื่อเป็นสแปม)
    - ฟอร์มติดต่อ: JPG/PNG/PDF สูงสุด 3 ไฟล์ ต่อไฟล์ ≤5MB แล้วบีบเป็น JPEG ≤500KB / PDF best-effort
    - ฟอร์มสมัครงาน: PDF/DOC/DOCX/TXT/JPG/PNG สูงสุด 3 ไฟล์ ต่อไฟล์ ≤5MB (ไม่บีบอัด)
    - ผิดชนิด/ใหญ่เกิน/เกินจำนวน ⇒ ไม่รับทั้งฟอร์ม (ผู้ใช้แก้แล้วส่งใหม่)
  */
  const attachments: PreparedAttachment[] = [];
  if (!spam && hasUploadForm) {
    const rawFiles = formData.getAll(fileField);
    const files = rawFiles.filter((item): item is File => item instanceof File && item.size > 0);

    if (files.length > MAX_ATTACHMENT_FILES) {
      return { status: "invalid", fields: [fileErrorField], consent };
    }

    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        return { status: "invalid", fields: [fileErrorField], consent };
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = readAttachmentInfo(bytes);
      if (info === null) {
        return { status: "invalid", fields: [fileErrorField], consent };
      }

      const allowed = form === "contact" ? isContactAttachmentAllowed(info.mime) : isAttachmentAllowed(info.mime);
      if (!allowed) {
        return { status: "invalid", fields: [fileErrorField], consent };
      }

      const sanitizedFilename = safeAttachmentName(file.name, info.extension);
      if (form === "contact") {
        const compressed = await compressContactAttachment({
          filename: sanitizedFilename,
          mime: info.mime,
          data: bytes,
        });
        attachments.push(compressed);
      } else {
        attachments.push({
          filename: sanitizedFilename,
          mime: info.mime,
          sizeBytes: bytes.length,
          data: bytes,
        });
      }
    }
  }

  try {
    const id = await insertSubmission(result.value, spam);
    if (!spam) {
      for (const attachment of attachments) {
        await insertAttachment(id, attachment);
      }
    }
    if (spam) {
      await recordAudit({ action: "publish", actorEmail: null, target: `form-spam:${id}`, detail: form });
    }

    if (!spam && form !== "newsletter") {
      let notificationFailed = false;

      try {
        await sendFormNotification(
          result.value,
          attachments.map((attachment) => ({
            filename: attachment.filename,
            mime: attachment.mime,
            data: attachment.data,
          })),
        );
        if (!(await setFormNotificationStatus(id, "sent"))) throw new Error("Could not record email notification status");
      } catch (error) {
        console.error("[forms] email notification failed", error instanceof Error ? error.name : "unknown");
        notificationFailed = true;
        try {
          await setFormNotificationStatus(id, "failed");
        } catch (statusError) {
          console.error("[forms] could not record failed email notification", statusError instanceof Error ? statusError.name : "unknown");
        }
      }

      /* อีเมลตอบกลับอัตโนมัติ — best-effort; ล้มเหลวต้องไม่ทำให้ฟอร์ม/สถานะแจ้งเตือนภายในพัง */
      try {
        await sendFormAutoReply(result.value, attachments.length);
      } catch (error) {
        console.error("[forms] auto-reply failed", error instanceof Error ? error.name : "unknown");
      }

      if (notificationFailed) {
        return { status: "notification-failed", fields: [], consent: true };
      }
    }

    return { status: "ok", fields: [], consent: true };
  } catch {
    return { status: "unavailable", fields: [], consent };
  }
}
