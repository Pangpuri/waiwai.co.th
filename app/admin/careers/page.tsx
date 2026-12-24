import Link from "next/link";
import { redirect } from "next/navigation";

import {
  deleteJobForeverAction,
  reorderJobsAction,
  saveCareersPageCopyAction,
  trashJobAction,
} from "@/app/admin/careers/actions";
import { AdminPageSeoSection } from "@/features/admin/page-seo-section";
import { PageCopyForm } from "@/features/admin/ui/page-copy-form";
import { ADMIN_DENIED_PATH, requireAdminUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/roles";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { fillTemplate } from "@/lib/i18n/template";
import { jobDepartment, jobStats, type JobPosting } from "@/lib/careers/model";
import { listJobPostingsForAdmin, type AdminJobPosting } from "@/lib/careers/repository";
import { SortableList } from "@/features/admin/ui/sortable-list";
import { searchParamText } from "@/lib/search/params";
import { loadCareersPageCopyForEditing } from "@/lib/careers/page-copy";
import { CareersBulkPublish } from "@/features/admin/ui/careers-bulk-publish";
import { CareersDraftPublish } from "@/features/admin/ui/careers-draft-publish";
import { JobBoard } from "@/features/careers/ui/job-board";
import { buildPostingBoard } from "@/features/careers/board";
import { describeDays, describeRetention } from "@/lib/retention/format";
import { JOB_TRASH_RETENTION_DAYS } from "@/lib/retention/plan";

/**
 * หลังบ้าน — "ประกาศรับสมัครงาน" ของหน้า /careers (รอบที่ 265 · มติเจ้าของ D26)
 *
 * ที่มา: เจ้าของสั่ง *"ส่วนแก้ไขเนื้อหาร่วมงานกับไวไว หลังบ้าน นำที่มีอยู่ตอนนี้หน้าบ้านเข้า db
 * จากนั้นสามารถเพิ่ม ลบ ประกาศได้เพราะเป็นประกาศรับสมัครงาน"*
 *
 * รูปแบบเดียวกับจอข่าว/สินค้า/เมนู
 * - แท็บ (ทั้งหมด/ฉบับร่าง/เผยแพร่/ถังขยะ) → ค้นหา → ตาราง → ปุ่มย้าย/กู้คืน/ลบถาวร (**ฟอร์มธรรมดา ไม่ต้องมี JS**)
 * - จัดลำดับด้วย `SortableList` ตัวเดิม (เครื่องมือกลาง `reorderRows("job", …)`)
 * - ประกาศและถังขยะของประกาศงานใช้สิทธิ์ `careers`; ข้อความหน้า/SEO/ประวัติรุ่น/จัดลำดับใช้ `content`
 * ⚠️ ข้อมูลชุดนี้เล็ก (หลักสิบรายการ) ⇒ กรอง/ค้นหาในหน่วยความจำได้ · ไม่มีแบ่งหน้า (ถ้าโตกว่านี้ค่อยย้ายไป SQL)
 */

const TAB_IDS = ["all", "draft", "published", "trash"] as const;
type TabId = (typeof TAB_IDS)[number];

function tabOf(value: string | undefined): TabId {
  return TAB_IDS.find((tab) => tab === value) ?? "all";
}

function matches(posting: AdminJobPosting, search: string): boolean {
  if (search === "") return true;
  const needle = search.toLowerCase();
  const haystack = [posting.titleTh, posting.titleEn, posting.departmentTh, posting.departmentEn, posting.id]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

function inTab(posting: AdminJobPosting, tab: TabId): boolean {
  if (tab === "trash") return posting.deletedAt !== null;
  if (posting.deletedAt !== null) return false;
  if (tab === "draft") return posting.status === "draft";
  if (tab === "published") return posting.status === "published";
  return true;
}

export default async function AdminCareersPage({
  searchParams,
}: {
  readonly searchParams: Promise<Readonly<Record<string, string | readonly string[] | undefined>>>;
}) {
  const user = await requireAdminUser("careers");
  const canManageCareers = can(user.role, "careers");
  const canManageContent = can(user.role, "content");
  const messages = await getMessagesFor("th");
  const m = messages.adminCareers;
  const jobTrashRetentionLabel = `${describeRetention(JOB_TRASH_RETENTION_DAYS, "th")} (${describeDays(JOB_TRASH_RETENTION_DAYS, "th")})`;

  const query = await searchParams;
  /* ⚠️ ผ่าน `searchParamText` เท่านั้น (ค่าซ้ำ = array · อักขระควบคุม/NUL ต้องถูกตัด) — รอบที่ 291 */
  const tab = tabOf(searchParamText(query.tab));
  const search = searchParamText(query.q, 80);
  const previewId = searchParamText(query.preview, 120);
  if (tab === "trash" && !canManageCareers) redirect(ADMIN_DENIED_PATH);

  const [all, careersPageCopy] = await Promise.all([
    listJobPostingsForAdmin(),
    canManageContent ? loadCareersPageCopyForEditing() : Promise.resolve(null),
  ]);
  const visible = all.filter((posting) => inTab(posting, tab) && matches(posting, search));
  const previewPosting = all.find(
    (posting) => posting.id === previewId && posting.status === "draft" && posting.deletedAt === null,
  );
  const active = all.filter((posting) => posting.deletedAt === null);
  const stats = jobStats(active);

  const tabLabel: Readonly<Record<TabId, string>> = {
    all: m.tabAll,
    draft: m.tabDraft,
    published: m.tabPublished,
    trash: m.tabTrash,
  };
  const tabCount: Readonly<Record<TabId, number>> = {
    all: active.length,
    draft: active.filter((posting) => posting.status === "draft").length,
    published: active.filter((posting) => posting.status === "published").length,
    trash: all.filter((posting) => posting.deletedAt !== null).length,
  };
  const visibleTabs = canManageCareers ? TAB_IDS : TAB_IDS.filter((item) => item !== "trash");

  function tabHref(target: TabId): string {
    const params = new URLSearchParams();
    if (target !== "all") params.set("tab", target);
    if (search !== "") params.set("q", search);
    const qs = params.toString();
    return qs === "" ? "/admin/careers" : `/admin/careers?${qs}`;
  }

  function previewHref(id: string): string {
    const params = new URLSearchParams();
    params.set("tab", "draft");
    if (search !== "") params.set("q", search);
    params.set("preview", id);
    return `/admin/careers?${params.toString()}`;
  }

  /* รายการจัดลำดับ = ประกาศที่ใช้งานอยู่ทั้งหมด (ของในถังไม่ต้องจัด) */
  const reorderItems = active.map((posting) => ({
    id: posting.id,
    title: posting.titleTh,
    subtitle: posting.departmentTh,
  }));
  const reorderKey = active.map((posting) => `${posting.id}:${String(posting.sortOrder)}`).join("|");

  function summaryOf(posting: JobPosting): string {
    return [jobDepartment(posting, "th"), posting.openings > 0 ? `${String(posting.openings)} ${m.openingsUnit}` : ""]
      .filter((part) => part !== "")
      .join(" · ");
  }

  return (
    <main className="container-site py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{m.title}</h1>
          <p className="text-fg-muted mt-1 text-sm">{m.subtitle}</p>
          <p className="text-fg-muted mt-2 text-xs">
            {fillTemplate(m.summary, {
              positions: String(stats.positions),
              openings: String(stats.openings),
              departments: String(stats.departments),
            })}
          </p>
        </div>
        <Link
          href="/admin/careers/new"
          className="bg-accent text-accent-fg hover:bg-accent-strong focus-visible:ring-ring inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          {m.newPosting}
        </Link>
      </div>

      {canManageContent && careersPageCopy !== null ? (
        <PageCopyForm
          initial={careersPageCopy}
          action={saveCareersPageCopyAction}
          strings={{
            title: m.careersPageCopyTitle,
            hint: m.careersPageCopyHint,
            eyebrowTh: messages.admin.pageCopyFieldEyebrowTh,
            eyebrowEn: messages.admin.pageCopyFieldEyebrowEn,
            titleTh: messages.admin.pageCopyFieldTitleTh,
            titleEn: messages.admin.pageCopyFieldTitleEn,
            introTh: messages.admin.pageCopyFieldIntroTh,
            introEn: messages.admin.pageCopyFieldIntroEn,
            background: messages.admin.pageCopyFieldBackground,
            textColor: messages.admin.pageCopyFieldTextColor,
            textColorAuto: messages.admin.pageCopyFieldTextColorAuto,
            textSize: messages.admin.pageCopyFieldTextSize,
            textSizeSm: messages.admin.pageCopyFieldTextSizeSm,
            textSizeMd: messages.admin.pageCopyFieldTextSizeMd,
            textSizeLg: messages.admin.pageCopyFieldTextSizeLg,
            save: messages.admin.pageCopySave,
            saving: messages.admin.pageCopySaving,
            saved: messages.admin.pageCopySaved,
            invalid: messages.admin.pageCopyInvalid,
            failed: messages.admin.pageCopyFailed,
          }}
        />
      ) : null}

      {/* SEO ของหน้า /careers — ตัว builder ถูกถอด (รอบ 266) แต่หน้านี้มี URL จริง */}
      <AdminPageSeoSection pageId="careers" messages={messages} role={user.role} className="mt-6" />

      <nav aria-label={m.title} className="mt-6 flex flex-wrap items-center gap-2">
        {visibleTabs.map((item) => (
          <Link
            key={item}
            href={tabHref(item)}
            aria-current={item === tab ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
              item === tab ? "border-line bg-bg-subtle text-fg" : "border-line text-fg-muted hover:bg-bg-subtle"
            }`}
          >
            {tabLabel[item]} ({tabCount[item]})
          </Link>
        ))}
      </nav>

      <form method="get" action="/admin/careers" className="mt-4 flex flex-wrap items-end gap-2">
        {tab === "all" ? null : <input type="hidden" name="tab" value={tab} />}
        <label className="block min-w-64 flex-1">
          <span className="text-fg-muted mb-1 block text-xs font-semibold">{m.search}</span>
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder={m.searchPlaceholder}
            className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
          />
        </label>
        <button
          type="submit"
          className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
        >
          {m.search}
        </button>
        {search === "" ? null : (
          <Link href={tabHref(tab)} className="text-fg-muted px-2 py-2 text-sm underline underline-offset-4">
            {m.clearSearch}
          </Link>
        )}
      </form>

      {tab === "draft" && tabCount.draft > 0 ? (
        <CareersBulkPublish count={tabCount.draft} strings={m} />
      ) : null}

      {previewPosting === undefined ? null : (
        <section className="border-line bg-bg-subtle mt-6 rounded-2xl border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-fg text-base font-semibold">{m.previewDraftTitle}</h2>
              <p className="text-fg-muted mt-1 text-sm">{m.previewDraftHint}</p>
            </div>
            <Link href={tabHref("draft")} className="text-link text-sm underline underline-offset-4">
              {m.closePreview}
            </Link>
          </div>
          <div className="mt-4">
            <JobBoard board={buildPostingBoard([previewPosting], messages, "th")} />
          </div>
        </section>
      )}

      {visible.length === 0 ? (
        <p className="border-line bg-bg-subtle text-fg-muted mt-8 rounded-xl border px-4 py-6 text-sm">
          {tab === "trash" ? m.emptyTrash : m.empty}
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-line text-fg-muted border-b text-left text-xs uppercase">
                {tab === "draft" ? (
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {m.colSelect}
                  </th>
                ) : null}
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {m.colTitle}
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {m.colStatus}
                </th>
                {canManageContent ? (
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {m.colOrder}
                  </th>
                ) : null}
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {m.colUpdated}
                </th>
                <th scope="col" className="py-2 font-semibold">
                  {m.colActions}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((posting) => {
                /* `trashed` = อยู่ในถัง — ปุ่มลบถาวรผูกกับค่านี้เท่านั้น (เทสต์บังคับไว้) */
                const trashed = posting.deletedAt !== null;
                const canOpenEditor = !trashed || canManageContent;
                return (
                <tr key={posting.id} className="border-line border-b align-top">
                  {tab === "draft" ? (
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        form="bulk-publish-form"
                        name="ids"
                        value={posting.id}
                        aria-label={fillTemplate(m.selectForPublish, { title: posting.titleTh })}
                        className="accent-accent size-4"
                      />
                    </td>
                  ) : null}
                  <td className="py-3 pr-3">
                    {canOpenEditor ? (
                      <Link
                        href={`/admin/careers/${posting.id}`}
                        className="text-link font-semibold underline underline-offset-4"
                      >
                        {posting.titleTh}
                      </Link>
                    ) : (
                      <span className="font-semibold">{posting.titleTh}</span>
                    )}
                    <span className="text-fg-muted mt-1 block text-xs">{summaryOf(posting)}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="border-line rounded-full border px-2 py-0.5 text-xs">
                      {posting.status === "draft" ? m.statusDraft : m.statusPublished}
                    </span>
                    {trashed ? <span className="text-danger mt-1 block text-xs">{m.tabTrash}</span> : null}
                  </td>
                  {canManageContent ? (
                    <td className="text-fg-muted py-3 pr-3 text-xs">{posting.sortOrder}</td>
                  ) : null}
                  <td className="text-fg-muted py-3 pr-3 text-xs">
                    {posting.updatedBy === "" ? posting.updatedAt.slice(0, 10) : `${posting.updatedAt.slice(0, 10)} · ${posting.updatedBy}`}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {canOpenEditor ? (
                        <Link
                          href={`/admin/careers/${posting.id}`}
                          className="border-line text-fg hover:bg-surface-raised rounded-lg border px-2.5 py-1 text-xs font-semibold no-underline"
                        >
                          {m.edit}
                        </Link>
                      ) : null}
                      {!trashed && posting.status === "draft" ? (
                        <Link
                          href={previewHref(posting.id)}
                          className="border-line text-fg hover:bg-surface-raised rounded-lg border px-2.5 py-1 text-xs font-semibold no-underline"
                        >
                          {m.previewPosting}
                        </Link>
                      ) : null}
                      {!trashed && posting.status === "draft" ? (
                        <CareersDraftPublish id={posting.id} strings={m} />
                      ) : null}
                      {canManageCareers ? (
                        <form action={trashJobAction}>
                          <input type="hidden" name="id" value={posting.id} />
                          <input type="hidden" name="trashed" value={trashed ? "0" : "1"} />
                          <button
                            type="submit"
                            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none"
                          >
                            {trashed ? m.restore : m.moveToTrash}
                          </button>
                        </form>
                      ) : null}

                      {canManageCareers && trashed ? (
                        <form action={deleteJobForeverAction} className="flex flex-col gap-0.5">
                          <input type="hidden" name="id" value={posting.id} />
                          <button
                            type="submit"
                            className="border-brand-red text-brand-red hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2.5 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-outline-none"
                          >
                            {m.deleteForever}
                          </button>
                          <span className="text-fg-muted text-[11px]">{m.deleteForeverWarning}</span>
                        </form>
                      ) : null}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!canManageContent || reorderItems.length < 2 ? null : (
        <section className="border-line bg-surface mt-8 rounded-2xl border p-4">
          <h2 className="text-fg text-base font-semibold">{m.reorderTitle}</h2>
          <p className="text-fg-muted mt-1 text-sm">{m.reorderHint}</p>
          <div className="mt-3">
            <SortableList
              key={reorderKey}
              kind="job"
              items={reorderItems}
              action={reorderJobsAction}
              strings={{
                up: m.reorderUp,
                down: m.reorderDown,
                save: m.reorderSave,
                saveHint: m.reorderSaveHint,
                handle: m.reorderHandle,
                saved: m.reorderSaved,
                failed: m.reorderFailed,
              }}
            />
          </div>
        </section>
      )}

      <p className="text-fg-muted mt-8 text-xs">{fillTemplate(m.trashHint, { days: jobTrashRetentionLabel })}</p>
    </main>
  );
}
