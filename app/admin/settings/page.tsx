import { SettingsForm } from "@/features/admin/ui/settings-form";
import { requireAdminUser } from "@/lib/auth/dal";
import { formatBangkokStamp } from "@/lib/format";
import { getMessagesFor } from "@/lib/i18n/dictionaries";
import { listMedia } from "@/lib/media/repository";
import { loadPageSeo } from "@/lib/pages/repository";
import { resolveSeo } from "@/lib/seo/page-seo";
import { loadSiteSettingsForEditing } from "@/lib/site-settings/loader";

import { uploadSettingsImageAction } from "./actions";

/**
 * ข้อมูลองค์กร & SEO (X1.3 + X1.4) — ชื่อเว็บ · ไอคอน · รูปแชร์ · ข้อมูลนิติบุคคล · โซเชียล
 *
 * ⚠️ ต้องล็อกอินก่อนเสมอ (ข้อมูลระดับองค์กร + ค่าที่มีผลทั้งเว็บ)
 * ⚠️ ค่าที่ใช้จริงบนหน้าเว็บคือ **ฉบับเผยแพร่** (loader อ่านเฉพาะ published) — ไม่ตั้งค่า = ของเดิม
 * ⚠️ รอบ 326: ถอดช่อง "เวลาทำการ" / "ลิงก์แผนที่" ที่ไม่มีโค้ดฝั่งเว็บอ่านค่าออกแล้ว
 */
export default async function AdminSettingsPage() {
  await requireAdminUser("settings");
  const messages = await getMessagesFor("th");
  const strings = messages.admin;

  /* ใช้ฉบับร่างถ้ามี (ผู้แก้เห็นงานค้างของตัวเอง) — ไม่มีก็ฉบับเผยแพร่/ค่าเริ่มต้น */
  const [{ settings, draftUpdatedAt, publishedAt }, homeSeo, media] = await Promise.all([
    loadSiteSettingsForEditing(),
    /* ค่าจริงของหน้าแรก: SEO ที่ตั้งจาก /admin/builder/home (ถ้ามี) → ไม่มีใช้ค่าเริ่มต้นจากพจนานุกรม */
    loadPageSeo("home"),
    /* คลังภาพสำหรับเลือกไอคอนเว็บ/รูปแชร์ — หน้าตั้งค่าเป็นสิทธิ์ admin ซึ่งมี media อยู่แล้ว */
    listMedia(60),
  ]);
  const resolvedHomeSeo = homeSeo === null ? null : resolveSeo(homeSeo, "th");
  const library = media.map((item) => ({ id: item.id, filename: item.filename, path: `/media/${item.id}` }));

  return (
    <main className="admin-page flex flex-col gap-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-fg text-2xl font-bold">{strings.settingsTitle}</h1>
        <p className="text-fg-muted text-sm">{strings.settingsHint}</p>
      </header>

      <SettingsForm
        initial={settings}
        messages={messages}
        exampleTitle={resolvedHomeSeo?.title ?? messages.meta.homeTitle}
        exampleDescription={resolvedHomeSeo?.description ?? messages.meta.homeDescription}
        exampleOgImage={resolvedHomeSeo?.ogImagePath ?? settings.defaultOgImage}
        library={library}
        uploadAction={uploadSettingsImageAction}
      />

      <p className="text-fg-muted text-xs">
        {publishedAt === null ? "" : `${strings.publishedBadge} ${formatBangkokStamp(publishedAt)}`}
        {draftUpdatedAt === null ? "" : ` · ${strings.draftPrefix} ${formatBangkokStamp(draftUpdatedAt)}`}
      </p>
    </main>
  );
}
