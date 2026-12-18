import Link from "next/link";

import { JsonLd } from "./json-ld";

/**
 * แถบนำทาง (breadcrumb) ที่ใช้ร่วมกันหลายหน้า
 *
 * เดิมเป็น markup ที่เขียนซ้ำในหน้า /about — แยกออกมาเพราะหน้า /about/certifications
 * ต้องใช้แบบ 3 ระดับ ถ้าปล่อยให้คัดลอกจะแก้ไม่ตรงกันในอนาคต
 *
 * a11y: รายการสุดท้ายคือหน้าปัจจุบัน → ติด `aria-current="page"` ให้
 * และ `nav` มี `aria-label` ที่รับเข้ามาจากพจนานุกรม (ไม่ hardcode ข้อความ)
 */

export type BreadcrumbItem = {
  readonly label: string;
  /** ไม่ใส่ = รายการสุดท้าย (หน้าปัจจุบัน) */
  readonly href?: string;
};

type BreadcrumbProps = {
  readonly items: readonly BreadcrumbItem[];
  readonly ariaLabel: string;
};

export function Breadcrumb({ items, ariaLabel }: BreadcrumbProps) {
  /*
    Structured data (BreadcrumbList) ออกให้อัตโนมัติจากรายการเดียวกับที่ผู้ใช้เห็น
    - รายการที่มี `href` → ใส่ URL เต็ม (โดเมน canonical อยู่ที่ `lib/seo/structured-data.ts`)
    - รายการสุดท้าย (หน้าปัจจุบัน) ไม่มี `href` → ไม่ต้องมี `item` ตามแนวทาง Google
  */
  const schemaItems = items.map((item) => ({ name: item.label, path: item.href ?? "" }));

  return (
    <>
      <nav aria-label={ariaLabel}>
        <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-fg-muted">
          {items.map((item, index) => {
            const isLast = index === items.length - 1;
            const showLink = !isLast && item.href !== undefined;

            return (
              <li key={`${index}-${item.label}`} className="flex items-center gap-2">
                {index > 0 ? (
                  <span aria-hidden="true" className="text-line-strong">
                    /
                  </span>
                ) : null}

                {showLink ? (
                  <Link
                    href={item.href}
                    className="transition-colors hover:text-accent hover:underline"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-semibold text-fg">
                    {item.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd kind="breadcrumb" items={schemaItems} />
    </>
  );
}

/**
 * แถบ breadcrumb สำหรับหน้า live-block ที่ไม่มี section หัวหน้าเป็นของตัวเอง
 * — จัดระยะให้ตรงกับหน้า fallback (`container-site` + เว้นบนเล็กน้อย)
 * — มาพร้อม `BreadcrumbList` JSON-LD อัตโนมัติจาก `Breadcrumb`
 *
 * รอบ 413: รับ `surfaceClassName` เพิ่ม — พื้นของแถบต้องเป็นสีเดียวกับ "บล็อกแรก"
 * ที่อยู่ติดลงไป (เช่น บล็อกพื้นเหลือง/ดำ) ไม่ใช่พื้นหน้าเว็บสีขาวคั่นกลาง
 * · ผู้เรียกคำนวณจาก `firstBlockSurfaceClass(liveDocument.blocks)` ⇒ ย้ายบล็อกแล้วสีตามเอง
 * · แถบต้องเต็มความกว้างจอ (พื้นทอดไปถึงขอบ) ส่วนข้อความยังอยู่ใน `container-site`
 */
type BreadcrumbBarProps = BreadcrumbProps & {
  readonly surfaceClassName?: string;
};

export function BreadcrumbBar({ items, ariaLabel, surfaceClassName = "" }: BreadcrumbBarProps) {
  return (
    <div className={surfaceClassName === "" ? undefined : surfaceClassName}>
      <div className="container-site pt-6">
        <Breadcrumb items={items} ariaLabel={ariaLabel} />
      </div>
    </div>
  );
}
