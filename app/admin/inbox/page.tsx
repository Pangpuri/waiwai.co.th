import Link from "next/link";

import {
  deleteSubmissionAction,
  eraseSubjectAction,
  retrySubmissionNotificationAction,
  setSubmissionStatusAction,
} from "@/app/admin/inbox/actions";
import { requireAdminUser } from "@/lib/auth/dal";
import { isDatabaseConfigured } from "@/lib/content/repository";
import { formatBangkokStamp } from "@/lib/format";
import { formatBytes } from "@/lib/forms/attachment";
import { countSubmissionsByStatus, listAttachments, listSubmissions, type SubmissionRow, type SubmissionStatus } from "@/lib/forms/repository";
import { loadFormMailRouting } from "@/lib/forms/mail-routing-repository";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { fillTemplate } from "@/lib/i18n/template";
import { erasureIsEmpty, erasureTotal, isPlausibleEmail } from "@/lib/privacy/erasure";
import { erasurePreview } from "@/lib/privacy/repository";
import { jobTitleByTopic, jobTitle } from "@/lib/careers/model";
import { contactTopicLabelBilingual } from "@/lib/forms/email-message";
import { listJobPostingsForAdmin } from "@/lib/careers/repository";
import { searchParamText } from "@/lib/search/params";
import { CONTACT_TOPICS } from "@/features/contact/content";
import { FormMailRoutingForm } from "@/features/admin/ui/form-mail-routing-form";

/**
 * กล่องข้อความหลังบ้าน (X1.9) — ผู้ติดต่อ/ผู้สมัครจากฟอร์มหน้าเว็บ
 *
 * มติผู้ใช้ รอบที่ 64: **เก็บลงฐานข้อมูล** ⇒ หน้านี้คือ "ที่ที่ไม่มีข้อความหาย"
 * ⚠️ ข้อมูลส่วนบุคคล (PDPA) ⇒ ต้องล็อกอินก่อน (บรรทัดแรก) · ลบได้ทันทีเมื่อจัดการเสร็จ
 * ⚠️ ใช้ฟอร์ม + server action ล้วน (ไม่มี JS) ⇒ ทำงานได้ทุกเบราว์เซอร์
 */

const FILTERS: readonly { readonly key: SubmissionStatus | "all"; readonly labelKey: "inboxFilterAll" | "inboxFilterNew" | "inboxFilterHandled" | "inboxFilterSpam" }[] = [
  { key: "all", labelKey: "inboxFilterAll" },
  { key: "new", labelKey: "inboxFilterNew" },
  { key: "handled", labelKey: "inboxFilterHandled" },
  { key: "spam", labelKey: "inboxFilterSpam" },
];

const BUTTON_CLASS =
  "border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none";

function formLabel(strings: Awaited<ReturnType<typeof getMessagesFor>>["admin"], form: SubmissionRow["form"]): string {
  if (form === "newsletter") return strings.inboxFormNewsletter;
  if (form === "careers") return strings.inboxFormCareers;
  return strings.inboxFormContact;
}

export default async function AdminInboxPage({
  searchParams,
}: {
  readonly searchParams: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>;
}) {
  await requireAdminUser("inbox");
  const messages = await getMessagesFor("th");
  const strings = messages.admin;

  const query = await searchParams;
  /* ⚠️ ผ่าน `searchParamText` เท่านั้น — `?status=a&status=b` / `?erase=a&erase=b` เคยทำให้ 500 (รอบที่ 291) */
  const statusParam = searchParamText(query.status);
  const status: SubmissionStatus | "all" = statusParam === "handled" || statusParam === "spam" || statusParam === "new" ? statusParam : "all";
  const formParam = searchParamText(query.form);
  const formFilter = formParam === "newsletter" || formParam === "careers" || formParam === "contact" ? formParam : "all";

  /*
    คำขอใช้สิทธิ์ (ลบข้อมูลของอีเมลนี้) — อ่านจาก query string
    ⚠️ ขั้นนี้ **อ่านล้วน** (นับว่าจะลบอะไร) · การลบจริงเกิดใน server action หลังผ่านการตรวจ 3 ด่าน
  */
  const eraseEmail = searchParamText(query.erase, 200);
  const eraseCheckOk = eraseEmail !== "" && isPlausibleEmail(eraseEmail);
  const eraseDbMissing = !isDatabaseConfigured();
  const preview = eraseCheckOk && !eraseDbMissing ? await erasurePreview(eraseEmail) : null;

  const rows = await listSubmissions({ status, form: formFilter, limit: 100 });
  const mailRouting = await loadFormMailRouting();
  const contactTopics = CONTACT_TOPICS.map((id) => ({ id, label: messages.contactPage.topics[id] }));
  /*
    รอบที่ 276 (ปิดหนี้ D-265-2): ใบสมัคร **เก่า** เก็บค่า `topic` เป็นรหัสตำแหน่ง (`j<เวลา>`/คีย์พจนานุกรม)
    ⇒ โหลดรายชื่อประกาศทั้งหมด (รวมในถัง) มาทำพจนานุกรม id → ชื่อ เพื่อแสดงชื่อที่อ่านรู้เรื่องให้เจ้าหน้าที่
  */
  const jobTitlesById: ReadonlyMap<string, string> = new Map(
    (await listJobPostingsForAdmin()).map((posting) => {
      const th = jobTitle(posting, "th").trim();
      return [posting.id, th === "" ? jobTitle(posting, "en") : th] as const;
    }),
  );
  const counts = await countSubmissionsByStatus();

  /* ไฟล์แนบ (ภาพประกอบ/เรซูเม่) แยกอ่านต่อแถว — มีได้ทั้งฟอร์มติดต่อและสมัครงาน */
  const attachments = new Map<number, Awaited<ReturnType<typeof listAttachments>>>();
  for (const row of rows) {
    if (row.form !== "careers" && row.form !== "contact") continue;
    attachments.set(row.id, await listAttachments(row.id));
  }

  return (
    <main className="admin-page flex flex-col gap-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-fg text-2xl font-bold">{strings.inboxTitle}</h1>
        <p className="text-fg-muted text-sm">{strings.inboxHint}</p>
        <p className="text-fg-muted text-xs">
          {fillTemplate(strings.inboxCounts, { n: counts.new, h: counts.handled, s: counts.spam })}
        </p>
      </header>

      <FormMailRoutingForm
        initial={mailRouting}
        topics={contactTopics}
        strings={{
          title: strings.formRoutingTitle,
          hint: strings.formRoutingHint,
          toLabel: strings.formRoutingToLabel,
          ccLabel: strings.formRoutingCcLabel,
          addressHint: strings.formRoutingAddressHint,
          careers: strings.formRoutingCareers,
          save: strings.formRoutingSave,
          saved: strings.formRoutingSaved,
          invalid: strings.formRoutingInvalid,
          failed: strings.formRoutingFailed,
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => {
          const active = filter.key === status;
          return (
            <Link
              key={filter.key}
              href={filter.key === "all" ? "/admin/inbox" : `/admin/inbox?status=${filter.key}`}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "bg-brand-red text-on-brand rounded-lg px-3 py-1.5 text-xs font-semibold"
                  : `${BUTTON_CLASS} text-xs`
              }
            >
              {strings[filter.labelKey]}
            </Link>
          );
        })}

        {/* เปิดแท็บใหม่ = ให้เบราว์เซอร์ดาวน์โหลดจริง (ไม่ใช่การนำทางฝั่ง client) */}
        <Link href="/admin/inbox/export" prefetch={false} target="_blank" rel="noreferrer" className={`${BUTTON_CLASS} ml-auto`}>
          {strings.inboxExport}
        </Link>
      </div>

      <p className="text-fg-muted text-xs">{strings.inboxRetentionNote}</p>

      {rows.length === 0 ? (
        <p className="border-line bg-surface text-fg-muted rounded-2xl border p-5 text-sm">{strings.inboxEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="border-line bg-surface flex flex-col gap-2 rounded-2xl border p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="bg-surface-raised text-fg rounded-lg px-2 py-0.5 font-semibold">{formLabel(strings, row.form)}</span>
                <span className={row.status === "new" ? "text-brand-red font-semibold" : "text-fg-muted"}>
                  {row.status === "new" ? strings.inboxFilterNew : row.status === "handled" ? strings.inboxFilterHandled : strings.inboxFilterSpam}
                </span>
                {row.notificationStatus === "not_applicable" ? null : (
                  <span className="text-fg-muted">
                    {row.notificationStatus === "sent"
                      ? strings.notificationSent
                      : row.notificationStatus === "failed"
                        ? strings.notificationFailed
                        : strings.notificationPending}
                  </span>
                )}
                <span className="text-fg-muted font-mono">#{row.id}</span>
                <span className="text-fg-muted ml-auto">{formatBangkokStamp(row.createdAt)}</span>
              </div>

              <div className="text-fg flex flex-col gap-0.5 text-sm">
                <span className="font-semibold">{row.name === "" ? row.email : row.name}</span>
                <span className="text-fg-muted text-xs">
                  {strings.inboxContactInfo}: {row.email}
                  {row.phone === "" ? "" : ` · ${row.phone}`}
                </span>
                {row.topic === "" ? null : row.form === "contact" ? (
                  /* คำขอเจ้าของ 2026-12-21: แสดงหัวข้อที่ผู้ส่งเลือกจาก dropdown ทั้งไทยและอังกฤษ */
                  <span className="text-fg-muted text-xs">
                    {strings.inboxContactTopic}: {contactTopicLabelBilingual(row.topic)}
                  </span>
                ) : (
                  /* รอบที่ 276: ใบสมัครเก่าเก็บรหัส — แสดงชื่อตำแหน่งที่อ่านรู้เรื่องให้เจ้าหน้าที่ */
                  <span className="text-fg-muted text-xs">{jobTitleByTopic(row.topic, jobTitlesById)}</span>
                )}
              </div>

              {row.subject === "" ? null : <p className="text-fg text-sm font-semibold">{row.subject}</p>}
              {row.message === "" ? null : <p className="text-fg-muted text-sm whitespace-pre-line">{row.message}</p>}

              {(attachments.get(row.id) ?? []).length === 0 ? null : (
                <div className="flex flex-col gap-1">
                  <p className="text-fg-muted text-xs font-semibold">{strings.inboxAttachment}</p>
                  <ul className="flex flex-wrap gap-2">
                    {(attachments.get(row.id) ?? []).map((file) => (
                      <li key={file.id}>
                        <Link
                          href={`/admin/inbox/${file.id}/attachment`}
                          prefetch={false}
                          target="_blank"
                          rel="noreferrer"
                          className={BUTTON_CLASS}
                        >
                          {strings.inboxDownload} {file.filename} ({formatBytes(file.sizeBytes)})
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {row.consent ? null : <p className="text-brand-red text-xs font-semibold">{strings.inboxNoConsent}</p>}
              {row.handledBy === null ? null : (
                <p className="text-fg-muted text-xs">
                  {strings.inboxHandledBy}: {row.handledBy}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {row.notificationStatus === "pending" || row.notificationStatus === "failed" ? (
                  <form action={retrySubmissionNotificationAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <button type="submit" className={BUTTON_CLASS}>
                      {strings.notificationRetry}
                    </button>
                  </form>
                ) : null}

                {row.status === "handled" ? (
                  <form action={setSubmissionStatusAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="new" />
                    <button type="submit" className={BUTTON_CLASS}>
                      {strings.inboxMarkNew}
                    </button>
                  </form>
                ) : (
                  <form action={setSubmissionStatusAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="handled" />
                    <button type="submit" className={BUTTON_CLASS}>
                      {strings.inboxMarkHandled}
                    </button>
                  </form>
                )}

                {row.status === "spam" ? null : (
                  <form action={setSubmissionStatusAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="status" value="spam" />
                    <button type="submit" className={BUTTON_CLASS}>
                      {strings.inboxMarkSpam}
                    </button>
                  </form>
                )}

                <form action={deleteSubmissionAction}>
                  <input type="hidden" name="id" value={row.id} />
                  <button type="submit" title={strings.inboxDeleteConfirm} className={`${BUTTON_CLASS} text-brand-red`}>
                    {strings.inboxDelete}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/*
        คำขอใช้สิทธิ์: ลบข้อมูลของอีเมลนี้ (PDPA · รอบที่ 77)
        สองจังหวะโดยตั้งใจ: (1) กรอกอีเมล → เห็นว่าจะลบอะไร (อ่านล้วน ไม่แก้อะไร)
                          (2) พิมพ์อีเมลซ้ำ + ติ๊กยืนยันตัวตน → จึงลบจริง
        ใช้ <form method="get"> ของเบราว์เซอร์ล้วน ๆ (ไม่มี JS) ⇒ ทำงานได้ทุกเครื่อง
      */}
      <section className="border-line bg-surface mt-4 flex flex-col gap-3 rounded-2xl border p-5 sm:p-6">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-brand-red text-sm font-semibold">{strings.eraseTitle}</h2>
          <p className="text-fg-muted text-xs">{strings.eraseHint}</p>
        </div>

        <div className="border-line bg-bg-subtle flex flex-col gap-1 rounded-xl border p-3">
          <p className="text-fg text-xs font-semibold">{strings.eraseProcedureTitle}</p>
          <p className="text-fg-muted text-xs">{strings.eraseProcedure1}</p>
          <p className="text-fg-muted text-xs">{strings.eraseProcedure2}</p>
          <p className="text-fg-muted text-xs">{strings.eraseProcedure3}</p>
        </div>

        {eraseDbMissing ? (
          <p className="text-fg-muted text-xs italic">{strings.eraseDbMissing}</p>
        ) : (
          <>
            <form method="get" action="/admin/inbox" className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-fg-muted text-xs font-medium">{strings.eraseEmailLabel}</span>
                <input
                  type="email"
                  name="erase"
                  required
                  defaultValue={eraseEmail}
                  placeholder={strings.eraseEmailPlaceholder}
                  className="border-line bg-bg text-fg focus-visible:ring-ring w-72 rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                />
              </label>
              <button type="submit" className={BUTTON_CLASS}>
                {strings.eraseCheck}
              </button>
            </form>

            {eraseEmail !== "" ? (
              eraseCheckOk && preview !== null ? (
                <div className="border-line flex flex-col gap-3 rounded-xl border p-4">
                  <p className="text-fg text-sm font-semibold">{strings.erasePreviewTitle}</p>

                  {erasureIsEmpty(preview.counts) ? (
                    <p className="text-fg-muted text-sm">{strings.eraseNothingFound}</p>
                  ) : (
                    <>
                      <p className="text-fg text-sm">
                        {fillTemplate(strings.eraseWillDelete, {
                          total: erasureTotal(preview.counts),
                          contact: preview.counts.contact,
                          newsletter: preview.counts.newsletter,
                          careers: preview.counts.careers,
                          attachments: preview.counts.attachments,
                        })}
                      </p>
                      <p className="text-fg-muted text-xs">
                        {fillTemplate(strings.eraseWillKeep, { attempts: preview.keptLoginAttempts })}
                      </p>

                      <form action={eraseSubjectAction} className="flex flex-col gap-3">
                        <input type="hidden" name="email" value={eraseEmail} />

                        <label className="flex flex-col gap-1">
                          <span className="text-fg-muted text-xs font-medium">{strings.eraseConfirmLabel}</span>
                          <input
                            type="email"
                            name="confirmEmail"
                            required
                            placeholder={strings.eraseConfirmPlaceholder}
                            className="border-line bg-bg text-fg focus-visible:ring-ring w-72 rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                          />
                        </label>

                        <label className="flex items-center gap-2">
                          <input type="checkbox" name="verified" required className="h-4 w-4" />
                          <span className="text-fg text-xs">{strings.eraseVerifiedLabel}</span>
                        </label>

                        <button type="submit" className={`${BUTTON_CLASS} text-brand-red self-start`}>
                          {strings.eraseSubmit}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-brand-red text-xs font-semibold">
                  {eraseCheckOk ? strings.eraseNothingFound : strings.eraseInvalidEmail}
                </p>
              )
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
