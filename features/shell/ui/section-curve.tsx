/**
 * โทนสีของเนิน
 *
 * `ink` / `brand` / `transparent` เพิ่มสำหรับ "พื้น chrome" ที่ผู้ใช้เลือกจากหลังบ้าน
 * (navbar/footer) — เนินต้องเปลี่ยนตามพื้นจริง ไม่ใช่ครีมตายตัว (เคสจริง 2026-12-14)
 */
export type SectionCurveTone =
  | "bg"
  | "bg-cream"
  | "bg-subtle"
  | "surface"
  | "ink"
  | "brand"
  | "theme"
  | "site-cream"
  | "site-white"
  | "site-brand"
  | "site-ink"
  | "palette-1"
  | "palette-2"
  | "palette-3"
  | "palette-4"
  | "palette-5"
  | "palette-6"
  | "transparent";
type CurveEdge = "top" | "bottom";
type CurveSize = "sm" | "md";

type SectionCurveProps = {
  /** สีของเนิน — ต้องเป็นสีพื้นของ "แถบที่อยู่ฝั่งล่าง" ของขอบนั้น */
  readonly tone: SectionCurveTone;
  /**
   * bottom = เนินเกาะขอบล่างของแถบตัวเอง (ใช้เมื่อแถบถัดไปไม่มีพื้นหลังของตัวเอง)
   * top    = เนินยื่นขึ้นไปเหนือขอบบนของแถบตัวเอง (ใช้เมื่อแถบนี้เป็นแถบสีเต็มความกว้าง)
   */
  readonly edge: CurveEdge;
  readonly size?: CurveSize;
};

/**
 * ขอบโค้งนุ่มระหว่าง section
 *
 * วิธีคิด: ขอบทุกจุดเป็น "เนิน" ของสีแถวล่างที่โป่งขึ้นตรงกลาง ~24px
 * ทำด้วย CSS ล้วน (ไม่ใช้ SVG/ไลบรารี) — `border-top-radius: 50% 100%` บนกล่องเต็มความกว้าง
 * จะได้เนินที่หนาสุดตรงกลาง แล้วค่อย ๆ จางไปหาศูนย์ที่ขอบจอทั้งสองข้าง
 *
 * - กล่องต้องมี `relative` (เนินเป็น absolute) และห้าม `overflow-hidden` ถ้าใช้ `edge="top"`
 *   เพราะเนินต้องยื่นออกไปนอกกล่อง (ไปอยู่ในพื้นที่ว่างของ section ด้านบน)
 * - สีใช้ token ของธีม (bg-bg / bg-bg-cream / bg-bg-subtle / bg-surface / bg-ink / bg-brand-red)
 *   → โหมดมืดทำงานอัตโนมัติ และผ่านด่าน `npm run check:dark`
 * - `transparent` = ไม่มีเนิน (หัวเว็บโปร่งใส — ห้ามใส่สีพื้นของ section มาแทน)
 * - ปรับความสูงของเนินได้ที่ SIZE: md = 24px (ระหว่าง section) · sm = 8px (ใน header ที่พื้นที่จำกัด)
 */
const TONE: Record<SectionCurveTone, string> = {
  bg: "bg-bg",
  "bg-cream": "bg-bg-cream",
  "bg-subtle": "bg-bg-subtle",
  surface: "bg-surface",
  ink: "bg-ink",
  brand: "bg-brand-red",
  theme: "site-theme-surface",
  "site-cream": "site-color-cream",
  "site-white": "site-picked-white",
  "site-brand": "site-color-brand",
  "site-ink": "site-color-ink",
  "palette-1": "site-theme-palette-1",
  "palette-2": "site-theme-palette-2",
  "palette-3": "site-theme-palette-3",
  "palette-4": "site-theme-palette-4",
  "palette-5": "site-theme-palette-5",
  "palette-6": "site-theme-palette-6",
  transparent: "bg-transparent",
};

const SHAPE: Record<CurveEdge, Record<CurveSize, string>> = {
  bottom: {
    md: "bottom-0 h-6 rounded-t-[50%_100%]",
    sm: "bottom-0 h-2 rounded-t-[50%_100%]",
  },
  top: {
    md: "-top-6 h-6 rounded-t-[50%_100%]",
    sm: "-top-2 h-2 rounded-t-[50%_100%]",
  },
};

export function SectionCurve({ tone, edge, size = "md" }: SectionCurveProps) {
  return (
    <div
      aria-hidden="true"
      className={[
        // เนินเป็นของประดับ — ต้องไม่บังการคลิกของเนื้อหาที่ทับกันอยู่
        "pointer-events-none absolute inset-x-0",
        SHAPE[edge][size],
        TONE[tone],
      ].join(" ")}
    />
  );
}
