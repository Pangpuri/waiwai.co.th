import { isSafeMapEmbedSrc } from "@/lib/blocks/map-embed";

/**
 * แผนที่ Google Maps ขนาดมินิ — ใช้ในการ์ดโรงงาน 1/2 ในหน้า /contact
 *
 * - ตรวจ URL ซ้ำอีกชั้นก่อนเรนเดอร์ (fail closed) — แม้ validator จะตรวจแล้ว
 * - มีหัวข้อของแผนที่ + กรอบชัดเจน เพื่อแยกโรงงาน 1 กับโรงงาน 2 ไม่ให้สับสน
 * - `loading="lazy"` ⇒ ไม่ดึงแผนที่ทั้งสองใบพร้อมกันตอนเปิดหน้าเว็บ
 */
export function MapEmbed({
  src,
  title,
  className = "",
}: {
  readonly src: string;
  readonly title: string;
  readonly className?: string;
}) {
  if (!isSafeMapEmbedSrc(src) || title.trim() === "") return null;

  return (
    /* `category-section-palette` = รีเซ็ตสีตัวอักษรของหัวแผนที่กลับเป็นสีธีมปกติ
       (ไม่ให้ inherits สีขาวจากสีพื้นการ์ดที่ผู้ใช้เลือก เช่น แดง) */
    <div
      className={`border-line-strong bg-surface category-section-palette overflow-hidden rounded-xl border-2 ${className}`}
      data-map-embed=""
    >
      <div className="border-line bg-surface-raised text-fg border-b px-3 py-2 text-[11px] font-semibold">
        {title}
      </div>
      <iframe
        src={src.trim()}
        title={title}
        loading="lazy"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="block aspect-[4/3] h-auto w-full border-0"
      />
    </div>
  );
}
