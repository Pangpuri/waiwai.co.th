import { isTrackableMarketplaceId } from "@/lib/analytics/model";
import type { ItemContent, PageContent } from "@/lib/content/types";
import type { Messages } from "@/lib/i18n/messages/th";

/**
 * ตัวช่วยอ่านเนื้อหา "หน้าแรกแบบมีโครง" (EAV) ให้หน้าเว็บใช้จริง — เริ่มรอบที่ 209
 *
 * ที่มา (คำเจ้าของ): *"ศึกษาโครงสร้างหน้าแรก ที่ไม่เกี่ยวกับสไลด์และแคมเปญ ว่ามีอะไรบ้าง
 *   แก้ไขส่วนไหนได้บ้าง โดยเก็บส่วน hardcode เป็นค่าเริ่มต้น ไว้ในฐานข้อมูลก่อน"*
 * → เลือกแนวทาง: **ต่อสายทีละส่วน เริ่มจาก "ที่ซื้อสินค้า"**
 *
 * ปัญหาที่แก้: จอ `/admin/content/home` เคยมีช่องของทุกส่วน แต่ **หน้าเว็บอ่านจากที่เก็บนั้นแค่บางส่วน**
 *   ⇒ ช่องอื่นแก้แล้วไม่มีผล ("จอโกหก") · ★ รอบ 330 ถอดจอนั้นออกแล้ว — ค่า EAV ยังอยู่และถูกอ่านในเลย์เอาต์โค้ด
 *
 * กติกา (เหมือน `lib/content/home-card.ts` ที่ทำรอบ 200)
 * - **ค่าที่ตั้งในหลังบ้านทับค่าเริ่มต้น** · ช่องว่าง = ถอยไปใช้ค่าเดิม (ห้ามขึ้นช่องว่าง)
 * - EN ใช้เมื่อขอ EN และมีจริง — ไม่งั้นถอยไทย
 * - ตรรกะล้วน (ไม่แตะ DB/React) ⇒ ทดสอบได้ด้วย `node --test`
 */
export type Language = "th" | "en";

/** เลือกค่าตามภาษา: EN ใช้เมื่อขอ EN และมีจริง — ไม่งั้นถอยไทย · ว่างเปล่า = ค่าเดิม */
export function localizedOf(
  value: { readonly th: string; readonly en: string } | undefined,
  fallback: string,
  language: Language,
): string {
  if (value === undefined) return fallback;
  const chosen = language === "en" && value.en.trim() !== "" ? value.en : value.th;
  return chosen.trim() === "" ? fallback : chosen.trim();
}

/** ข้อความระดับ section: ค่าจากที่เก็บ (ถ้ามี) ทับค่าเริ่มต้นจากพจนานุกรม */
export function sectionFieldOf(
  content: PageContent | null,
  sectionKey: string,
  fieldKey: string,
  fallback: string,
  language: Language,
): string {
  return localizedOf(content?.sections[sectionKey]?.fields[fieldKey], fallback, language);
}

/** รายการของ section (เรียงตาม `order` ที่บันทึกไว้ — ลำดับคงที่เสมอ) */
export function sectionItemsOf(content: PageContent | null, sectionKey: string, groupKey: string): readonly ItemContent[] {
  const items = content?.sections[sectionKey]?.items[groupKey] ?? [];
  return [...items].sort((a, b) => a.order - b.order);
}

/** ข้อความของรายการหนึ่ง */
export function itemFieldOf(item: ItemContent, fieldKey: string, fallback: string, language: Language): string {
  return localizedOf(item.fields[fieldKey], fallback, language);
}

/** พาธภาพของรายการ (พาธกลาง ไม่ใช่ URL เต็ม — มติ D9) */
export function itemMediaPathOf(item: ItemContent, fieldKey: string): string {
  return item.media[fieldKey]?.path.trim() ?? "";
}

/* ── ส่วน "ที่ซื้อสินค้า" (รอบที่ 209 · ส่วนแรกที่ต่อสาย) ─────────────────────── */

export type WhereToBuyMarketplaceView = {
  readonly id: string;
  /**
   * id กลางสำหรับสถิติ (`store_click`) — ต้องเป็น id ช่องทางที่ระบบรู้จัก ไม่ใช่ชื่อที่แสดง
   * (ค่าเดิมใช้ชื่อ "Waiwai"/"Serda" เป็น id ⇒ analytics ปฏิเสธ event ทั้งหมด)
   */
  readonly analyticsId: string | null;
  readonly label: string;
  /** ลิงก์ร้าน (เว้นว่างได้ = ปุ่มจะไม่ถูกเรนเดอร์) */
  readonly href: string;
  /** พาธโลโก้ (ไม่บังคับ) */
  readonly logo: string;
};

export type WhereToBuyView = {
  readonly eyebrow: string;
  readonly title: string;
  readonly body: string;
  readonly retailNote: string;
  readonly marketplaces: readonly WhereToBuyMarketplaceView[];
};

/** ช่องทางเริ่มต้น (จากโค้ด `SITE.marketplaces`) — ใช้เมื่อฐานข้อมูลว่าง/ยังไม่ seed */
export type MarketplaceFallback = { readonly id: string; readonly href: string; readonly logo?: string };

/**
 * รวมเนื้อหา "ที่ซื้อสินค้า": **ค่าที่ตั้งในหลังบ้านทับค่าเริ่มต้น**
 * - ข้อความ (eyebrow/title/body/retailNote) = ที่เก็บ → พจนานุกรม
 * - ช่องทาง = รายการในที่เก็บ (ชื่อ + ลิงก์) · ว่าง = ใช้รายการเริ่มต้นจากโค้ด
 * - ช่องทางที่ไม่มีชื่อ/ลิงก์ = **ข้าม** (ไม่เรนเดอร์ปุ่มที่พาไปที่ว่าง)
 */
export function whereToBuyViewOf(
  content: PageContent | null,
  messages: Messages,
  language: Language,
  fallback: readonly MarketplaceFallback[],
): WhereToBuyView {
  const m = messages.whereToBuy;
  const labelById = (id: string): string => {
    const labels = m.marketplaces as Readonly<Record<string, string>>;
    return labels[id] ?? id;
  };

  const storedRows = sectionItemsOf(content, "whereToBuy", "marketplaces")
    .map((item) => {
      const name = itemFieldOf(item, "name", "", language);
      const href = item.fields["href"]?.th.trim() ?? "";
      return { name, href, logo: itemMediaPathOf(item, "logo") };
    })
    .filter((row) => row.href.trim() !== "");

  /*
    จับคู่รายการที่เก็บใน DB กับ id ช่องทางกลาง (allowlist ของสถิติ):
    1) เทียบ href กับรายการเริ่มต้นก่อน (ทนต่อการสลับลำดับ/แก้ชื่อ)
    2) ถ้าไม่มี href ตรงและจำนวนรายการเท่ากับรายการเริ่มต้น ⇒ ใช้ลำดับ (seed เดิมเรียงตรงกัน)
    คืน null ถ้าระบุไม่ได้ ⇒ ไม่ส่งสถิติ (กันนับผิดช่องทาง)
  */
  const normalizedHref = (value: string): string => value.trim().replace(/\/+$/, "");
  const analyticsIdOf = (href: string, index: number, total: number): string | null => {
    const target = normalizedHref(href);
    const byHref = fallback.find((row) => normalizedHref(row.href) === target);
    const candidate = byHref?.id ?? (total === fallback.length ? fallback[index]?.id : undefined);
    return candidate !== undefined && isTrackableMarketplaceId(candidate) ? candidate : null;
  };

  const marketplaces: readonly WhereToBuyMarketplaceView[] =
    storedRows.length > 0
      ? storedRows.map((row, index) => {
          const analyticsId = analyticsIdOf(row.href, index, storedRows.length);
          const id = analyticsId ?? `marketplace-${index + 1}`;
          const label = row.name !== "" ? row.name : analyticsId !== null ? labelById(analyticsId) : row.href;
          return { id, analyticsId, label, href: row.href, logo: row.logo };
        })
      : fallback.map((row) => ({
          id: row.id,
          analyticsId: isTrackableMarketplaceId(row.id) ? row.id : null,
          label: labelById(row.id),
          href: row.href,
          logo: row.logo ?? "",
        }));

  return {
    eyebrow: sectionFieldOf(content, "whereToBuy", "eyebrow", m.eyebrow, language),
    title: sectionFieldOf(content, "whereToBuy", "title", m.title, language),
    body: sectionFieldOf(content, "whereToBuy", "body", m.body, language),
    retailNote: sectionFieldOf(content, "whereToBuy", "retailNote", m.retailNote, language),
    marketplaces,
  };
}
