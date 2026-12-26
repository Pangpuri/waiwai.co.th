import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_FORM_MAIL_ROUTING,
  parseFormMailRouting,
  resolveMailRecipients,
} from "@/lib/forms/mail-routing";
import {
  EMAIL_LOGO_CID,
  attachmentCid,
  buildFormAutoReplyMessage,
  buildFormNotificationMessage,
  escapeHtml,
  formatEmailDate,
  normalizeSmtpFrom,
} from "@/lib/forms/email-message";
import type { FormNotificationDraft } from "@/lib/forms/email-message";
import { CONTACT_TOPICS } from "@/features/contact/content";

test("mail routing: defaults route every contact topic and careers to the requested recipients", () => {
  assert.deepEqual(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "productIssue"), {
    to: "kanoktip@waiwai.co.th",
    cc: "waiwaiqccenter@gmail.com",
  });
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "orderDomestic")?.to, "salecenter@waiwai.co.th");
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "orderInternational")?.to, "export@waiwai.co.th");
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "marketingSupport")?.to, "waiwaimkt@gmail.com");
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "quickTerrace")?.to, "yuttakornchaivanit@hotmail.com");
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "salesAndFleet")?.to, "salecenter@waiwai.co.th");
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "supplierOffer")?.to, "suchat@waiwai.co.th");
  assert.deepEqual(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "careers", ""), {
    to: "hrd@waiwai.co.th",
    cc: "",
  });
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "contact", "unknown"), null);
  assert.equal(resolveMailRecipients(DEFAULT_FORM_MAIL_ROUTING, "newsletter", ""), null);
  assert.deepEqual(Object.keys(DEFAULT_FORM_MAIL_ROUTING.contact).sort(), [...CONTACT_TOPICS].sort());
});

test("mail routing: accepts normalized recipient lists and rejects missing or invalid required addresses", () => {
  const parsed = parseFormMailRouting({
    ...DEFAULT_FORM_MAIL_ROUTING,
    contact: {
      ...DEFAULT_FORM_MAIL_ROUTING.contact,
      productIssue: { to: " first@example.com;\nsecond@example.com ", cc: "copy@example.com, " },
    },
  });
  assert.notEqual(parsed, null);
  assert.deepEqual(parsed?.contact.productIssue, {
    to: "first@example.com, second@example.com",
    cc: "copy@example.com",
  });

  assert.equal(
    parseFormMailRouting({
      ...DEFAULT_FORM_MAIL_ROUTING,
      careers: { to: "", cc: "" },
    }),
    null,
  );
  assert.equal(
    parseFormMailRouting({
      ...DEFAULT_FORM_MAIL_ROUTING,
      careers: { to: "not-an-email", cc: "" },
    }),
    null,
  );
});

test("form email: includes reply-to and a validated resume attachment; header values cannot add lines", () => {
  const draft: FormNotificationDraft = {
    form: "careers",
    locale: "th",
    email: "applicant@example.test",
    name: "Applicant",
    phone: "",
    topic: "Engineer\r\nBcc: attacker@example.test",
    subject: "",
    message: "Please review my application.",
    consent: true,
    payload: { experience: "3 years" },
  };
  const message = buildFormNotificationMessage(
    draft,
    DEFAULT_FORM_MAIL_ROUTING.careers,
    "website@waiwai.co.th",
    [{ filename: "resume.pdf", mime: "application/pdf", data: new Uint8Array([37, 80, 68, 70]) }],
  );

  assert.equal(message.to, "hrd@waiwai.co.th");
  assert.equal(message.replyTo, "applicant@example.test");
  assert.equal(message.subject.includes("\r"), false);
  assert.equal(message.subject.includes("\n"), false);
  assert.equal(message.attachments?.[0]?.filename, "resume.pdf");
  assert.equal(message.attachments?.[0]?.contentType, "application/pdf");
  assert.equal(message.text.includes("experience: 3 years"), false, "ไม่แสดงข้อมูลเพิ่มเติม/payload ในอีเมล");
  assert.equal(message.html.includes("ข้อมูลเพิ่มเติม"), false);
});

test("form email: subject ภายใน [เรื่องที่ติดต่อ] หัวข้อ + HTML มีโลโก้/ฟิลด์/footer และซ่อนภาพประกอบเมื่อไม่มีไฟล์", () => {
  const draft: FormNotificationDraft = {
    form: "contact",
    locale: "th",
    email: "customer@example.test",
    name: "ลูกค้า <script>alert(1)</script>",
    phone: "0812345678",
    topic: "orderInternational",
    subject: "ต้องการสั่งซื้อสินค้าราคาพิเศษ",
    message: "อยากได้สินค้าราคาส่ง\nจำนวนมาก",
    consent: true,
    payload: {},
  };
  const message = buildFormNotificationMessage(
    draft,
    DEFAULT_FORM_MAIL_ROUTING.contact.orderInternational,
    "website@waiwai.co.th",
    [],
    { sentAt: new Date("2026-12-16T04:30:00Z") },
  );

  assert.equal(message.subject, "[สั่งซื้อสินค้า (ต่างประเทศ)] ต้องการสั่งซื้อสินค้าราคาพิเศษ");
  assert.match(message.html, new RegExp(`cid:${EMAIL_LOGO_CID}`));
  assert.match(message.html, /width:160px/);
  assert.ok(message.html.includes('width="100%"'), "อีเมลต้องเต็มความกว้างช่องเมล");
  assert.equal(message.html.includes("max-width:640px"), false, "ต้องไม่มีกรอบจำกัดความกว้างเดิม");
  assert.equal(
    message.html.includes("อีเมล์นี้เป็นอีเมล์ตอบกลับอัตโนมัติ"),
    false,
    "เมลภายในต้องไม่มีข้อความ auto-reply ที่ท้ายเมล",
  );
  assert.ok(message.html.includes("www.waiwai.co.th"), "เมลภายในเหลือแค่เว็บไซต์ท้ายเมล");
  assert.equal(message.text.includes("อีเมล์นี้เป็นอีเมล์ตอบกลับอัตโนมัติ"), false);
  assert.ok(message.text.includes("www.waiwai.co.th"));
  assert.match(message.html, /16\/12\/2026 11:30/);
  assert.equal(message.html.includes("ภาพประกอบ"), false, "ไม่มีไฟล์แนบต้องไม่โชว์หัวข้อภาพประกอบ");
  assert.equal(message.html.includes("<script>"), false, "ต้อง escape ข้อความผู้ใช้");
  assert.ok(message.html.includes("&lt;script&gt;"));
});

test("form email: มีไฟล์แนบ → แสดงหัวข้อภาพประกอบ + cid รูป และรายชื่อ PDF", () => {
  const draft: FormNotificationDraft = {
    form: "contact",
    locale: "th",
    email: "customer@example.test",
    name: "ลูกค้า",
    phone: "",
    topic: "productIssue",
    subject: "แจ้งปัญหา",
    message: "สินค้ามีปัญหา",
    consent: true,
    payload: {},
  };
  const message = buildFormNotificationMessage(
    draft,
    DEFAULT_FORM_MAIL_ROUTING.contact.productIssue,
    "website@waiwai.co.th",
    [
      { filename: "photo.jpg", mime: "image/jpeg", data: new Uint8Array([0xff, 0xd8, 0xff]) },
      { filename: "invoice.pdf", mime: "application/pdf", data: new Uint8Array([0x25, 0x50, 0x44, 0x46]) },
    ],
  );

  assert.equal(message.attachments?.length, 2);
  assert.ok(message.html.includes("ภาพประกอบ"));
  assert.ok(message.html.includes(`cid:${attachmentCid(0)}`));
  assert.ok(message.html.includes("photo.jpg"));
  assert.ok(message.html.includes("invoice.pdf"));
});

test("auto-reply: หัวเรื่อง/ภาษา/Reply-To ตามที่เจ้าของยืนยัน และไม่แนบไฟล์กลับ", () => {
  const contactDraft: FormNotificationDraft = {
    form: "contact",
    locale: "th",
    email: "customer@example.test",
    name: "ลูกค้า",
    phone: "0812345678",
    topic: "orderInternational",
    subject: "ต้องการสั่งซื้อ",
    message: "สนใจสินค้า",
    consent: true,
    payload: {},
  };
  const thai = buildFormAutoReplyMessage(
    contactDraft,
    "export@waiwai.co.th",
    "website@waiwai.co.th",
    2,
    { sentAt: new Date("2026-12-16T04:30:00Z") },
  );

  assert.equal(thai.to, "customer@example.test");
  assert.equal(thai.replyTo, "export@waiwai.co.th");
  assert.match(
    thai.html,
    /อีเมล์นี้เป็นอีเมล์ตอบกลับอัตโนมัติ กรุณารอผู้เกี่ยวข้องติดต่อกลับ/,
    "auto-reply ต้องมี footer แจ้งตอบกลับอัตโนมัติ",
  );
  assert.ok(thai.html.includes("www.waiwai.co.th"));
  assert.match(thai.html, /ได้รับข้อความแล้วค่ะ ทีมงานจะติดต่อกลับโดยเร็ว/, "auto-reply ต้องมีข้อความต้อนรับ");
  assert.match(thai.text, /ได้รับข้อความแล้วค่ะ ทีมงานจะติดต่อกลับโดยเร็ว/);
  assert.equal(thai.subject, "ได้รับการติดต่อแล้ว: [สั่งซื้อสินค้า (ต่างประเทศ)] ต้องการสั่งซื้อ");
  assert.match(thai.html, /ได้รับไฟล์แนบเรียบร้อยแล้ว/);
  assert.match(thai.html, /font-weight:700/);
  assert.equal(thai.html.includes("ภาพประกอบ"), false);
  assert.ok(thai.html.includes('width="100%"'), "auto-reply ต้องเต็มความกว้างช่องเมล");
  assert.equal("attachments" in thai, false, "auto-reply ต้องไม่แนบไฟล์กลับ");
  assert.equal(thai.headers["Auto-Submitted"], "auto-replied");

  const english = buildFormAutoReplyMessage(
    { ...contactDraft, locale: "en", topic: "orderInternational", subject: "Bulk order" },
    "export@waiwai.co.th",
    "website@waiwai.co.th",
    0,
  );
  assert.equal(english.subject, "We have received your message: [Order products (international)] Bulk order");
  assert.match(english.html, /We have received your message\. Our team will get back to you shortly\./);
  assert.match(english.html, /This is an automated reply/);
  assert.equal(english.html.includes("Your attachment has been received."), false);

  const careers: FormNotificationDraft = {
    form: "careers",
    locale: "th",
    email: "applicant@example.test",
    name: "ผู้สมัคร",
    phone: "",
    topic: "วิศวกรไฟฟ้า",
    subject: "",
    message: "",
    consent: true,
    payload: {},
  };
  const careerReply = buildFormAutoReplyMessage(
    careers,
    "hrd@waiwai.co.th",
    "website@waiwai.co.th",
    3,
  );
  assert.equal(careerReply.subject, "เราได้รับเอกสารสมัครงาน วิศวกรไฟฟ้า ของท่านแล้ว");
  assert.match(careerReply.html, /ได้รับเอกสารสมัครงานเรียบร้อยแล้วค่ะ ฝ่ายบุคคลจะติดต่อกลับโดยเร็ว/);
  assert.match(careerReply.html, /ได้รับเอกสารแนบเรียบร้อยแล้ว/);

  const careerEn = buildFormAutoReplyMessage(
    { ...careers, locale: "en", topic: "Electrical Engineer" },
    "hrd@waiwai.co.th",
    "website@waiwai.co.th",
    1,
  );
  assert.equal(careerEn.subject, "We have received your application for Electrical Engineer");
  assert.match(careerEn.html, /We have received your application\. Our HR team will get back to you shortly\./);
  assert.match(careerEn.html, /Your application documents have been received\./);
});

test("form email: ใบสมัครงานภายในหัวเรื่อง [สมัครงาน] ตำแหน่ง และแสดงไฟล์แนบครบ", () => {
  const draft: FormNotificationDraft = {
    form: "careers",
    locale: "th",
    email: "applicant@example.test",
    name: "ผู้สมัคร ทดสอบ",
    phone: "0812345678",
    topic: "วิศวกรไฟฟ้า",
    subject: "",
    message: "แนบวุฒิและใบอนุญาตมาแล้วครับ",
    consent: true,
    payload: { $ACTION_KEY: "should-not-render" },
  };
  const message = buildFormNotificationMessage(
    draft,
    DEFAULT_FORM_MAIL_ROUTING.careers,
    "website@waiwai.co.th",
    [
      { filename: "degree.jpg", mime: "image/jpeg", data: new Uint8Array([0xff, 0xd8, 0xff]) },
      { filename: "license.pdf", mime: "application/pdf", data: new Uint8Array([0x25, 0x50, 0x44, 0x46]) },
      { filename: "portfolio.png", mime: "image/png", data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
    ],
  );

  assert.equal(message.to, "hrd@waiwai.co.th");
  assert.equal(message.replyTo, "applicant@example.test");
  assert.equal(message.subject, "[สมัครงาน] วิศวกรไฟฟ้า");
  assert.ok(message.html.includes("สมัครงาน"), "เรื่องที่ติดต่อต้องเป็นสมัครงาน");
  assert.ok(message.html.includes("วิศวกรไฟฟ้า"), "หัวข้อต้องเป็นตำแหน่งที่สมัคร");
  assert.ok(message.html.includes("degree.jpg"));
  assert.ok(message.html.includes("license.pdf"));
  assert.ok(message.html.includes("portfolio.png"));
  assert.equal(message.attachments?.length, 3);
  assert.equal(message.html.includes("should-not-render"), false);
});

test("form email: ใบสมัครงานมีทั้งตำแหน่งและฝ่ายในหัวเรื่องที่ส่งหา HR (รอบ 439)", () => {
  const draft: FormNotificationDraft = {
    form: "careers",
    locale: "th",
    email: "applicant@example.test",
    name: "ผู้สมัคร ทดสอบ",
    phone: "",
    topic: "เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต)",
    subject: "",
    message: "",
    consent: true,
    payload: {},
  };
  const message = buildFormNotificationMessage(draft, DEFAULT_FORM_MAIL_ROUTING.careers, "website@waiwai.co.th");
  assert.equal(message.subject, "[สมัครงาน] เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต)");
  assert.ok(message.text.includes("เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต)"), "เนื้อหาเมลต้องมีตำแหน่งและฝ่าย");
  assert.ok(message.html.includes("เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต)"), "HTML ต้องมีตำแหน่งและฝ่าย");

  const reply = buildFormAutoReplyMessage(draft, "hrd@waiwai.co.th", "website@waiwai.co.th", 0);
  assert.equal(reply.subject, "เราได้รับเอกสารสมัครงาน เจ้าหน้าที่ทั่วไป (ฝ่ายผลิต) ของท่านแล้ว");
});

test("email helpers: escapeHtml และ formatEmailDate (เวลาไทย)", () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(formatEmailDate(new Date("2026-12-16T04:30:00Z")), "16/12/2026 11:30");
});

test("SMTP From: accepts a display name only when its address matches SMTP_USER", () => {
  assert.equal(
    normalizeSmtpFrom("Wai Wai <contact@waiwai.co.th>", "contact@waiwai.co.th"),
    "Wai Wai <contact@waiwai.co.th>",
  );
  assert.equal(normalizeSmtpFrom("contact@waiwai.co.th", "CONTACT@WAIWAI.CO.TH"), "contact@waiwai.co.th");
  assert.equal(normalizeSmtpFrom("Wai Wai <other@waiwai.co.th>", "contact@waiwai.co.th"), null);
  assert.equal(normalizeSmtpFrom("Wai Wai <contact@waiwai.co.th>\r\nBcc: other@example.com", "contact@waiwai.co.th"), null);
  assert.equal(normalizeSmtpFrom("not-an-email", "contact@waiwai.co.th"), null);
});
