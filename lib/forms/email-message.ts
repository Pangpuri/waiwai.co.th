import { contactPage as contactEn } from "@/lib/i18n/messages/areas/en/contact";
import { contactPage as contactTh } from "@/lib/i18n/messages/areas/th/contact";
import type { FormLocale, SubmissionDraft } from "@/lib/forms/model";
import type { MailRecipients } from "@/lib/forms/mail-routing";
import { isValidEmail } from "@/lib/validate";

export type FormNotificationAttachment = {
  readonly filename: string;
  readonly mime: string;
  readonly data: Uint8Array;
};

export type FormNotificationDraft = SubmissionDraft & { readonly form: "contact" | "careers" };

export type FormNotificationMessage = {
  readonly from: string;
  readonly to: string;
  readonly cc?: string;
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly attachments?: readonly {
    readonly filename: string;
    readonly content: Uint8Array;
    readonly contentType: string;
  }[];
};

export type FormAutoReplyMessage = {
  readonly from: string;
  readonly to: string;
  readonly replyTo?: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly headers: Readonly<Record<string, string>>;
};

/** CID ของโลโก้ในอีเมล HTML (email-delivery แนบไฟล์จริงด้วย cid นี้) */
export const EMAIL_LOGO_CID = "waiwai-mail-logo";

/** CID ของไฟล์แนบรูปภาพที่แสดงในเนื้ออีเมล; index = ตำแหน่งในรายการไฟล์แนบ */
export function attachmentCid(index: number): string {
  return `attachment-${index}`;
}

export function isInlineImageMime(mime: string): boolean {
  return mime === "image/jpeg" || mime === "image/png" || mime === "image/webp";
}

export function normalizeSmtpFrom(value: string, authenticatedUser: string): string | null {
  const normalized = value.trim();
  if (normalized === "" || /[\u0000-\u001f\u007f]/.test(normalized)) return null;

  const match = /^([^<>]*)<([^<>]+)>$/.exec(normalized);
  if (match === null && /[<>]/.test(normalized)) return null;
  const address = match?.[2]?.trim() ?? normalized;
  if (!isValidEmail(address) || address.toLowerCase() !== authenticatedUser.toLowerCase()) return null;
  return normalized;
}

function headerText(value: string): string {
  /* เผื่อความยาวให้ "ตำแหน่ง (ฝ่าย)" ของใบสมัครงานไม่ถูกตัดก่อนถึงชื่อฝ่าย */
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** วันเวลาที่แสดงในอีเมล — เวลาไทย dd/MM/yyyy HH:mm */
export function formatEmailDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const pick = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? "00";
  return `${pick("day")}/${pick("month")}/${pick("year")} ${pick("hour")}:${pick("minute")}`;
}

function contactTopicLabel(topic: string, locale: FormLocale): string {
  const dictionary = locale === "en" ? contactEn.topics : contactTh.topics;
  return (dictionary as Readonly<Record<string, string>>)[topic] ?? topic;
}

/**
 * หัวข้อ "เรื่องที่ติดต่อ" แบบสองภาษา — ไทย (อังกฤษ)
 *
 * ใช้กับกล่องข้อความหลังบ้าน/CSV: ฟอร์มเก็บรหัส (`productIssue` ฯลฯ) ⇒ เจ้าหน้าที่
 * ต้องอ่านรู้เรื่องว่าผู้ส่งเลือกหัวข้อไหน
 * - ไม่รู้จักรหัส/เป็นข้อความเดิม → คืนค่าเดิม (ห้ามแต่งขึ้นเอง)
 * - ไทยกับอังกฤษตรงกัน (เช่น Quick Terrace) → แสดงครั้งเดียว
 */
export function contactTopicLabelBilingual(topic: string): string {
  const value = topic.trim();
  if (value === "") return "";

  const thTopics = contactTh.topics as Readonly<Record<string, string>>;
  const enTopics = contactEn.topics as Readonly<Record<string, string>>;
  const key =
    Object.prototype.hasOwnProperty.call(thTopics, value)
      ? value
      : (Object.keys(thTopics).find((candidate) => thTopics[candidate] === value) ??
        Object.keys(enTopics).find((candidate) => enTopics[candidate] === value) ??
        "");

  if (key === "") return value;
  const th = thTopics[key] ?? value;
  const en = enTopics[key] ?? "";
  if (en === "" || en === th) return th;
  return `${th} (${en})`;
}

function isContactDraft(draft: FormNotificationDraft): boolean {
  return draft.form === "contact";
}

function draftTopicLabel(draft: FormNotificationDraft, locale: FormLocale): string {
  if (isContactDraft(draft)) return contactTopicLabel(draft.topic, locale);
  return locale === "en" ? "Job application" : "สมัครงาน";
}

type EmailLabels = {
  readonly date: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly topic: string;
  readonly subject: string;
  readonly details: string;
  readonly attachments: string;
  readonly footer: string;
  readonly website: string;
  readonly autoAttachmentContact: string;
  readonly autoAttachmentCareers: string;
};

const LABELS_TH: EmailLabels = {
  date: "วันที่",
  name: "จากคุณ",
  email: "อีเมล",
  phone: "เบอร์โทรติดต่อ",
  topic: "เรื่องที่ติดต่อ",
  subject: "หัวข้อ",
  details: "รายละเอียด",
  attachments: "ภาพประกอบ",
  footer: "อีเมล์นี้เป็นอีเมล์ตอบกลับอัตโนมัติ กรุณารอผู้เกี่ยวข้องติดต่อกลับ",
  website: "www.waiwai.co.th",
  autoAttachmentContact: "ได้รับไฟล์แนบเรียบร้อยแล้ว",
  autoAttachmentCareers: "ได้รับเอกสารแนบเรียบร้อยแล้ว",
};

const LABELS_EN: EmailLabels = {
  date: "Date",
  name: "From",
  email: "Email",
  phone: "Contact number",
  topic: "Topic",
  subject: "Subject",
  details: "Details",
  attachments: "Attachments",
  footer: "This is an automated reply. Please wait for the relevant department to contact you back.",
  website: "www.waiwai.co.th",
  autoAttachmentContact: "Your attachment has been received.",
  autoAttachmentCareers: "Your application documents have been received.",
};

function labelsFor(locale: FormLocale): EmailLabels {
  return locale === "en" ? LABELS_EN : LABELS_TH;
}

function rowHtml(label: string, value: string): string {
  return `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:rgb(34,34,34);"><span style="color:rgb(85,85,85);">${escapeHtml(label)} :</span> ${escapeHtml(value)}</p>`;
}

function wrapHtml(body: string, labels: EmailLabels, locale: FormLocale, footerNote: string | null): string {
  const footerNoteHtml = footerNote === null ? "" : `${escapeHtml(footerNote)}<br>`;
  return [
    "<!doctype html>",
    `<html lang="${locale}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>',
    '<body style="margin:0;padding:0;background:white;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:white;border-collapse:collapse;">',
    '<tr><td style="padding:24px 20px;font-family:Tahoma,Arial,sans-serif;color:rgb(34,34,34);">',
    `<div style="margin:0 0 24px;"><img src="cid:${EMAIL_LOGO_CID}" alt="WAI WAI" width="160" style="display:block;width:160px;max-width:160px;height:auto;border:0;"></div>`,
    body,
    `<div style="margin-top:32px;padding-top:16px;border-top:1px solid rgb(229,231,235);text-align:right;font-size:12px;line-height:1.6;color:rgb(119,119,119);">`,
    `${footerNoteHtml}<a href="https://www.waiwai.co.th" style="color:rgb(119,119,119);text-decoration:none;">${escapeHtml(labels.website)}</a>`,
    "</div></td></tr></table></body></html>",
  ].join("");
}

function messageText(
  draft: FormNotificationDraft,
  labels: EmailLabels,
  sentAt: Date,
  attachments: readonly FormNotificationAttachment[] = [],
): string {
  const lines = [
    `${labels.date}: ${formatEmailDate(sentAt)}`,
    `${labels.name}: ${draft.name}`,
    `${labels.email}: ${draft.email}`,
    `${labels.phone}: ${draft.phone || "—"}`,
    `${labels.topic}: ${draftTopicLabel(draft, "th")}`,
    `${labels.subject}: ${draft.form === "careers" ? draft.topic : draft.subject || "—"}`,
    `${labels.details}: ${draft.message || "—"}`,
  ];

  if (attachments.length > 0) {
    lines.push("", `${labels.attachments}:`);
    for (const attachment of attachments) lines.push(`- ${attachment.filename}`);
  }

  lines.push("", labels.website);
  return lines.join("\n");
}

function attachmentHtml(
  attachments: readonly FormNotificationAttachment[],
  labels: EmailLabels,
): string {
  if (attachments.length === 0) return "";

  const items = attachments.map((attachment, index) => {
    if (isInlineImageMime(attachment.mime)) {
      return [
        '<div style="margin:0 0 16px;">',
        `<img src="cid:${attachmentCid(index)}" alt="${escapeHtml(attachment.filename)}" style="display:block;max-width:100%;max-height:480px;width:auto;height:auto;border:1px solid rgb(221,221,221);border-radius:6px;">`,
        `<p style="margin:6px 0 0;font-size:12px;color:rgb(102,102,102);">${escapeHtml(attachment.filename)}</p>`,
        "</div>",
      ].join("");
    }
    return `<p style="margin:0 0 10px;font-size:13px;color:rgb(51,51,51);">${escapeHtml(attachment.filename)}</p>`;
  });

  return [
    `<p style="margin:20px 0 8px;font-size:14px;font-weight:700;color:rgb(34,34,34);">${escapeHtml(labels.attachments)} :</p>`,
    ...items,
  ].join("");
}

export function buildFormNotificationMessage(
  draft: FormNotificationDraft,
  recipients: MailRecipients,
  from: string,
  attachments: readonly FormNotificationAttachment[] = [],
  options: { readonly sentAt?: Date } = {},
): FormNotificationMessage {
  const labels = LABELS_TH;
  const sentAt = options.sentAt ?? new Date();
  const topic = draftTopicLabel(draft, "th");
  const subjectText = draft.form === "careers" ? draft.topic : draft.subject;
  const subject = headerText(
    draft.form === "careers"
      ? `[สมัครงาน] ${subjectText}`
      : subjectText === ""
        ? `[${topic}]`
        : `[${topic}] ${subjectText}`,
  );

  const dateLine = rowHtml(labels.date, formatEmailDate(sentAt));
  const details = draft.message || "—";

  const body = [
    dateLine,
    rowHtml(labels.name, draft.name),
    rowHtml(labels.email, draft.email),
    rowHtml(labels.phone, draft.phone || "—"),
    '<div style="height:12px;"></div>',
    rowHtml(labels.topic, topic),
    rowHtml(labels.subject, subjectText || "—"),
    rowHtml(labels.details, details),
    attachmentHtml(attachments, labels),
  ].join("");

  return {
    from,
    to: recipients.to,
    ...(recipients.cc === "" ? {} : { cc: recipients.cc }),
    replyTo: draft.email,
    subject,
    text: messageText(draft, labels, sentAt, attachments),
    html: wrapHtml(body, labels, "th", null),
    ...(attachments.length === 0
      ? {}
      : {
          attachments: attachments.map((attachment) => ({
            filename: attachment.filename,
            content: attachment.data,
            contentType: attachment.mime,
          })),
        }),
  };
}

export function buildFormAutoReplyMessage(
  draft: FormNotificationDraft,
  replyTo: string | undefined,
  from: string,
  attachmentCount: number,
  options: { readonly sentAt?: Date } = {},
): FormAutoReplyMessage {
  const locale: FormLocale = draft.locale === "en" ? "en" : "th";
  const labels = labelsFor(locale);
  const sentAt = options.sentAt ?? new Date();
  const topic = draftTopicLabel(draft, locale);
  const subjectText = draft.form === "careers" ? draft.topic : draft.subject;
  const baseSubject = draft.form === "careers"
    ? subjectText
    : subjectText === ""
      ? `[${topic}]`
      : `[${topic}] ${subjectText}`;

  const subject = headerText(
    draft.form === "careers"
      ? locale === "en"
        ? `We have received your application for ${draft.topic}`
        : `เราได้รับเอกสารสมัครงาน ${draft.topic} ของท่านแล้ว`
      : locale === "en"
        ? `We have received your message: ${baseSubject}`
        : `ได้รับการติดต่อแล้ว: ${baseSubject}`,
  );

  const hasAttachment = attachmentCount > 0;
  const attachmentConfirmation = hasAttachment
    ? draft.form === "careers"
      ? labels.autoAttachmentCareers
      : labels.autoAttachmentContact
    : "";
  const greeting = draft.form === "careers"
    ? locale === "en"
      ? "We have received your application. Our HR team will get back to you shortly."
      : "ได้รับเอกสารสมัครงานเรียบร้อยแล้วค่ะ ฝ่ายบุคคลจะติดต่อกลับโดยเร็ว"
    : locale === "en"
      ? "We have received your message. Our team will get back to you shortly."
      : "ได้รับข้อความแล้วค่ะ ทีมงานจะติดต่อกลับโดยเร็ว";

  const body = [
    `<p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:rgb(34,34,34);">${escapeHtml(greeting)}</p>`,
    rowHtml(labels.date, formatEmailDate(sentAt)),
    rowHtml(labels.name, draft.name),
    rowHtml(labels.email, draft.email),
    rowHtml(labels.phone, draft.phone || "—"),
    '<div style="height:12px;"></div>',
    rowHtml(labels.topic, topic),
    rowHtml(labels.subject, subjectText || "—"),
    rowHtml(labels.details, draft.message || "—"),
    hasAttachment
      ? `<p style="margin:20px 0 0;font-size:14px;line-height:1.6;font-weight:700;color:rgb(17,17,17);">${escapeHtml(attachmentConfirmation)}</p>`
      : "",
  ].join("");

  const lines = [
    greeting,
    "",
    `${labels.date}: ${formatEmailDate(sentAt)}`,
    `${labels.name}: ${draft.name}`,
    `${labels.email}: ${draft.email}`,
    `${labels.phone}: ${draft.phone || "—"}`,
    `${labels.topic}: ${topic}`,
    `${labels.subject}: ${subjectText || "—"}`,
    `${labels.details}: ${draft.message || "—"}`,
    ...(hasAttachment ? ["", attachmentConfirmation] : []),
    "",
    labels.footer,
    labels.website,
  ];

  return {
    from,
    to: draft.email,
    ...(replyTo === undefined || replyTo.trim() === "" ? {} : { replyTo: replyTo.trim() }),
    subject,
    text: lines.join("\n"),
    html: wrapHtml(body, labels, locale, labels.footer),
    headers: {
      "Auto-Submitted": "auto-replied",
      "X-Auto-Response-Suppress": "All",
    },
  };
}
