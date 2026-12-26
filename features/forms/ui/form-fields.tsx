import { JOBS, type DepartmentId, type JobId } from "@/features/careers/jobs";
import { CONTACT_TOPICS, type ContactTopicId } from "@/features/contact/content";
import { jobPositionLabel } from "@/lib/careers/model";

/**
 * ช่องกรอกของฟอร์ม "ติดต่อ" และ "สมัครงาน" — **คอมโพเนนต์กลาง (รอบที่ 86)**
 *
 * ทำไมต้องแยกออกมา
 * - เดิมช่องกรอกถูกเขียนอยู่ในหน้าจริงเท่านั้น ⇒ บล็อก "ฟอร์ม" ในตัวสร้างหน้าเว็บฝังฟอร์มจริงไม่ได้
 * - ตอนนี้ **หน้าเว็บจริงกับบล็อกใช้โค้ดชุดเดียวกัน** ⇒ แก้ช่องกรอกที่เดียว ได้ทั้งสองที่ (ไม่มี markup ซ้ำ)
 * - เป็นคอมโพเนนต์บริสุทธิ์: ข้อความทุกตัวรับเข้ามาเป็น plain object ⇒ ใช้ได้ทั้ง Server และ Client
 *   (ตัวเรนเดอร์บล็อกถูกใช้ทั้งหน้าเว็บจริงและพรีวิวหลังบ้าน)
 *
 * ⚠️ ฟอร์ม "ข่าวสาร" ใช้ `NewsletterForm` เดิม (มี layout ของตัวเอง) — ไม่ได้อยู่ในไฟล์นี้
 */

const FIELD_CLASS =
  "w-full rounded-xl border-2 border-line-strong bg-surface px-4 py-3 text-sm text-fg outline-none placeholder:text-fg-muted/70 focus:border-brand-red";
const LABEL_CLASS = "block text-sm font-semibold text-fg";

function RequiredMark() {
  return (
    <>
      {" "}
      <span aria-hidden="true" className="text-brand-red">
        *
      </span>
    </>
  );
}

/* ── ฟอร์มติดต่อ ─────────────────────────────────────────────────────────── */

export type ContactFieldStrings = {
  readonly topicLabel: string;
  readonly topicPlaceholder: string;
  readonly topics: Readonly<Record<ContactTopicId, string>>;
  readonly nameLabel: string;
  readonly namePlaceholder: string;
  readonly emailLabel: string;
  readonly emailPlaceholder: string;
  readonly phoneLabel: string;
  readonly phonePlaceholder: string;
  readonly subjectLabel: string;
  readonly subjectPlaceholder: string;
  readonly detailsLabel: string;
  readonly detailsPlaceholder: string;
  readonly fileLabel: string;
  readonly fileHint: string;
  readonly requiredNote: string;
};

export function ContactFormFields({ strings }: { readonly strings: ContactFieldStrings }) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={LABEL_CLASS} htmlFor="contact-topic">
            {strings.topicLabel}
            <RequiredMark />
          </label>
          <select id="contact-topic" name="topic" required defaultValue="" className={`mt-2 ${FIELD_CLASS}`}>
            <option value="" disabled>
              {strings.topicPlaceholder}
            </option>
            {CONTACT_TOPICS.map((topic) => (
              <option key={topic} value={topic}>
                {strings.topics[topic]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="contact-name">
            {strings.nameLabel}
            <RequiredMark />
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            required
            autoComplete="name"
            placeholder={strings.namePlaceholder}
            className={`mt-2 ${FIELD_CLASS}`}
          />
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="contact-email">
            {strings.emailLabel}
            <RequiredMark />
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder={strings.emailPlaceholder}
            className={`mt-2 ${FIELD_CLASS}`}
          />
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="contact-phone">
            {strings.phoneLabel}
            <RequiredMark />
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            placeholder={strings.phonePlaceholder}
            className={`mt-2 ${FIELD_CLASS}`}
          />
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="contact-subject">
            {strings.subjectLabel}
            <RequiredMark />
          </label>
          <input
            id="contact-subject"
            name="subject"
            type="text"
            required
            placeholder={strings.subjectPlaceholder}
            className={`mt-2 ${FIELD_CLASS}`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={LABEL_CLASS} htmlFor="contact-details">
            {strings.detailsLabel}
            <RequiredMark />
          </label>
          <textarea
            id="contact-details"
            name="message"
            required
            rows={6}
            placeholder={strings.detailsPlaceholder}
            className={`mt-2 ${FIELD_CLASS}`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={LABEL_CLASS} htmlFor="contact-attachments">
            {strings.fileLabel}
          </label>
          <input
            id="contact-attachments"
            name="attachments"
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            aria-describedby="contact-attachments-hint"
            className={`mt-2 ${FIELD_CLASS}`}
          />
          <p id="contact-attachments-hint" className="text-fg-muted mt-1 text-xs">
            {strings.fileHint}
          </p>
        </div>
      </div>

      <p className="text-fg-muted mt-4 text-xs">{strings.requiredNote}</p>
    </>
  );
}

/* ── ฟอร์มสมัครงาน ───────────────────────────────────────────────────────── */

export type CareerFieldPosition = {
  readonly id: string;
  readonly title: string;
  /**
   * ชื่อฝ่ายของตำแหน่งนั้น (รอบ 439) — แสดงต่อท้ายเป็น "ตำแหน่ง (ฝ่าย)"
   * เพื่อแยกรายการที่ชื่อตำแหน่งซ้ำกันแต่คนละฝ่าย · ไม่ส่ง/ว่าง = แสดงชื่อตำแหน่งอย่างเดียว
   */
  readonly department?: string;
};

export type CareerFieldStrings = {
  readonly positionLabel: string;
  readonly positionPlaceholder: string;
  /** ชื่อตำแหน่งตาม id ของงาน (ดึงจากพจนานุกรมของหน้าสมัครงาน) */
  readonly jobTitle: (id: JobId) => string;
  /** ชื่อฝ่ายตาม id ของฝ่าย (ใช้กับรายการตั้งต้น JOBS เมื่อผู้เรียกไม่ส่ง positions) */
  readonly jobDepartment: (id: DepartmentId) => string;
  /**
   * รายการตำแหน่งที่จะให้เลือก (รอบที่ 265) — **ไม่ส่ง = ใช้ `JOBS` ในโค้ดเหมือนเดิม**
   * หน้า /careers ส่งรายการจากฐานข้อมูล (ประกาศที่เผยแพร่จริง) ⇒ สมัครได้เฉพาะตำแหน่งที่ประกาศอยู่
   * ⚠️ ทางของบล็อก `form` (พรีวิว/เทมเพลต) ไม่ส่ง ⇒ พฤติกรรมเดิมเป๊ะ
   */
  readonly positions?: readonly CareerFieldPosition[];
  readonly nameLabel: string;
  readonly phoneLabel: string;
  readonly emailLabel: string;
  readonly resumeLabel: string;
  readonly resumeHint: string;
  readonly messageLabel: string;
};

export function CareerFormFields({ strings }: { readonly strings: CareerFieldStrings }) {
  const positions: readonly CareerFieldPosition[] =
    strings.positions ?? JOBS.map((job) => ({
      id: job.id,
      title: strings.jobTitle(job.id),
      department: strings.jobDepartment(job.department),
    }));

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className={LABEL_CLASS} htmlFor="apply-position">
          {strings.positionLabel}
          <RequiredMark />
        </label>
        <select id="apply-position" name="topic" required defaultValue="" className={`mt-2 ${FIELD_CLASS}`}>
          <option value="" disabled>
            {strings.positionPlaceholder}
          </option>
          {/*
            ⚠️ รอบที่ 276 (มติเจ้าของ · ปิดหนี้ D-265-2): ส่ง **ชื่อตำแหน่ง** เป็นค่า (`topic`) ไม่ใช่รหัส
            เดิมเก็บ `j<เวลา>`/คีย์พจนานุกรม ⇒ กล่องข้อความ/CSV อ่านไม่รู้เรื่อง
            (ฝั่งเซิร์ฟเวอร์ตรวจแค่ "ต้องมีค่า + ความยาว" ⇒ เปลี่ยนได้โดยไม่กระทบข้อมูลเดิม)
          */}
          {positions.map((position) => {
            /*
              รอบ 439 (คำขอฝ่าย HR): ตัวเลือกต้องบอกทั้งตำแหน่งและฝ่าย
              ค่าที่ส่ง (`topic`) จึงเป็น "ตำแหน่ง (ฝ่าย)" — อ่านรู้เรื่องทั้งในกล่องข้อความหลังบ้าน
              และหัวอีเมลแจ้ง HR (`[สมัครงาน] ตำแหน่ง (ฝ่าย)`) · ไม่ใช่รหัสภายใน
            */
            const label = jobPositionLabel(position.title, position.department ?? "");
            return (
              <option key={position.id} value={label}>
                {label}
              </option>
            );
          })}
        </select>
      </div>

      <div>
        <label className={LABEL_CLASS} htmlFor="apply-name">
          {strings.nameLabel}
          <RequiredMark />
        </label>
        <input id="apply-name" name="name" type="text" required autoComplete="name" className={`mt-2 ${FIELD_CLASS}`} />
      </div>

      <div>
        <label className={LABEL_CLASS} htmlFor="apply-phone">
          {strings.phoneLabel}
        </label>
        <input id="apply-phone" name="phone" type="tel" autoComplete="tel" className={`mt-2 ${FIELD_CLASS}`} />
      </div>

      <div className="sm:col-span-2">
        <label className={LABEL_CLASS} htmlFor="apply-email">
          {strings.emailLabel}
          <RequiredMark />
        </label>
        <input id="apply-email" name="email" type="email" required autoComplete="email" className={`mt-2 ${FIELD_CLASS}`} />
      </div>

      <div className="sm:col-span-2">
        <label className={LABEL_CLASS} htmlFor="apply-resume">
          {strings.resumeLabel}
        </label>
        <input
          id="apply-resume"
          name="resume"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png"
          aria-describedby="apply-resume-hint"
          className={`mt-2 ${FIELD_CLASS}`}
        />
        <p id="apply-resume-hint" className="text-fg-muted mt-1 text-xs">
          {strings.resumeHint}
        </p>
      </div>

      <div className="sm:col-span-2">
        <label className={LABEL_CLASS} htmlFor="apply-message">
          {strings.messageLabel}
        </label>
        <textarea id="apply-message" name="message" rows={5} className={`mt-2 ${FIELD_CLASS}`} />
      </div>
    </div>
  );
}
