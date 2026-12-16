import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";

import { createTransport } from "nodemailer";

import {
  EMAIL_LOGO_CID,
  attachmentCid,
  buildFormAutoReplyMessage,
  buildFormNotificationMessage,
  isInlineImageMime,
  normalizeSmtpFrom,
  type FormNotificationAttachment,
} from "@/lib/forms/email-message";
import { loadFormMailRouting } from "@/lib/forms/mail-routing-repository";
import { resolveMailRecipients } from "@/lib/forms/mail-routing";
import type { SubmissionDraft } from "@/lib/forms/model";
import { isValidEmail } from "@/lib/validate";

type SmtpConfig = {
  readonly host: string;
  readonly port: 465 | 587;
  readonly user: string;
  readonly password: string;
  readonly from: string;
};

let logoCache: Buffer | null = null;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (value === undefined || value === "") throw new Error(`Missing ${name}`);
  return value;
}

function mailPort(): 465 | 587 {
  const raw = process.env["SMTP_PORT"]?.trim() || "587";
  if (raw !== "465" && raw !== "587") throw new Error("SMTP_PORT must be 465 or 587");
  return raw === "465" ? 465 : 587;
}

function smtpConfig(): SmtpConfig {
  const host = process.env["SMTP_HOST"]?.trim() || "mail.waiwai.co.th";
  const port = mailPort();
  const user = requiredEnv("SMTP_USER");
  const password = requiredEnv("SMTP_PASS");
  const from = normalizeSmtpFrom(process.env["SMTP_FROM"]?.trim() || `Wai Wai <${user}>`, user);
  if (!isValidEmail(user)) throw new Error("SMTP_USER must be a valid email address");
  if (from === null) throw new Error("SMTP_FROM must use the authenticated SMTP_USER address");
  return { host, port, user, password, from };
}

function createMailTransport(config: SmtpConfig) {
  return createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/** โลโก้หัวอีเมล (ฝัง inline CID) — อ่านไฟล์ที่ prepare ไว้ใน public/email */
function emailLogoAttachment() {
  if (logoCache === null) {
    logoCache = readFileSync(path.join(process.cwd(), "public", "email", "maillogo.png"));
  }
  return {
    filename: "maillogo.png",
    content: logoCache,
    contentType: "image/png",
    cid: EMAIL_LOGO_CID,
    contentDisposition: "inline" as const,
  };
}

export async function sendFormNotification(draft: SubmissionDraft, attachments: readonly FormNotificationAttachment[] = []): Promise<void> {
  if (draft.form !== "contact" && draft.form !== "careers") throw new Error("Newsletter notifications are not supported");

  const routing = await loadFormMailRouting();
  const recipients = resolveMailRecipients(routing, draft.form, draft.topic);
  if (recipients === null) throw new Error("No mail recipients configured for this form topic");

  const config = smtpConfig();
  const transport = createMailTransport(config);
  const message = buildFormNotificationMessage({ ...draft, form: draft.form }, recipients, config.from, attachments);
  const { attachments: messageAttachments, ...messageFields } = message;

  const attachmentOptions = (messageAttachments ?? []).map((attachment, index) => {
    const base = {
      filename: attachment.filename,
      content: Buffer.from(attachment.content),
      contentType: attachment.contentType,
    };
    return isInlineImageMime(attachment.contentType)
      ? { ...base, cid: attachmentCid(index), contentDisposition: "inline" as const }
      : { ...base, contentDisposition: "attachment" as const };
  });

  await transport.sendMail({
    ...messageFields,
    attachments: [emailLogoAttachment(), ...attachmentOptions],
  });
}

/**
 * ส่งอีเมลตอบกลับอัตโนมัติถึงผู้ส่ง (contact + careers)
 * - ภาษาไทย/อังกฤษตาม `draft.locale`
 * - ไม่แนบไฟล์กลับ — แค่ข้อความยืนยัน (ตัวหนา) เมื่อมีไฟล์แนบ
 * - reply-to = อีเมลฝ่ายที่รับแจ้งตาม mail routing
 */
export async function sendFormAutoReply(draft: SubmissionDraft, attachmentCount = 0): Promise<void> {
  if (draft.form !== "contact" && draft.form !== "careers") throw new Error("Auto-reply is not supported for this form");

  const routing = await loadFormMailRouting();
  const recipients = resolveMailRecipients(routing, draft.form, draft.topic);
  const config = smtpConfig();
  const transport = createMailTransport(config);
  const message = buildFormAutoReplyMessage(
    { ...draft, form: draft.form },
    recipients?.to,
    config.from,
    attachmentCount,
  );

  await transport.sendMail({
    ...message,
    attachments: [emailLogoAttachment()],
  });
}
