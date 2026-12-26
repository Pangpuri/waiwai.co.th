"use client";

import type { Board } from "../board";
import { NewBadge } from "@/features/shell/ui/new-badge";
import { trackClick } from "@/lib/analytics/tracking";
import { jobPositionLabel } from "@/lib/careers/model";

/**
 * กระดานรับสมัครงาน — แสดงครบทุกฟิลด์ของประกาศ (รอบ 437 · คำสั่งเจ้าของ 2026-12-25)
 *
 * ฟิลด์บนการ์ด: วันที่ประกาศ · แผนก/ฝ่าย · เพศ · อัตรา · อายุ · ประสบการณ์ · คุณสมบัติ
 * ⚠️ รอบ 342 เคยถอด "ฝ่าย" กับ "จำนวนอัตรา" ออกจาการ์ดตามคำสั่งเจ้าของรอบนั้น
 *    รอบ 437 เจ้าของขอดูครบฟิลด์อีกครั้ง โดยให้ใช้คำว่า "อัตรา" แทน "จำนวน"
 *    (ตัวกรองตามฝ่าย/การ์ดสรุปยังไม่กลับมา — ไม่ได้ขอ)
 *
 * ยังคงเป็น client component ตามโครงเดิม และรับ `Board` ชนิดเดิม
 * เพื่อไม่ให้กระทบหน้าจอ/เทสต์ที่สร้างข้อมูลชุดเดียวกัน
 */
type JobBoardProps = {
  readonly board: Board;
};

export function JobBoard({ board }: JobBoardProps) {
  const { labels } = board;

  if (board.cards.length === 0) {
    return <p className="mt-6 rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-fg">{labels.empty}</p>;
  }

  return (
    <ul className="mt-6 grid gap-5 lg:grid-cols-2">
      {board.cards.map((card) => (
        <li key={card.id} className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h3 className="font-display text-lg leading-snug font-extrabold text-fg">{card.title}</h3>
            {card.isNewThisMonth ? (
              <NewBadge label={labels.newBadge} />
            ) : null}
          </div>

          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {card.postedAtLabel.trim() === "" ? null : (
              <>
                <dt className="text-fg-muted">{labels.fieldPostedAt}</dt>
                <dd className="text-fg">{card.postedAtLabel}</dd>
              </>
            )}

            {card.departmentLabel.trim() === "" ? null : (
              <>
                <dt className="text-fg-muted">{labels.fieldDepartment}</dt>
                <dd className="text-fg">{card.departmentLabel}</dd>
              </>
            )}

            {/* ประกาศใหม่ "ไม่บังคับ" กรอกเพศ/อายุ (มติ D26 ข้อ 4) ⇒ ไม่กรอก = ไม่แสดงบรรทัดว่าง */}
            {card.genderLabel.trim() === "" ? null : (
              <>
                <dt className="text-fg-muted">{labels.fieldGender}</dt>
                <dd className="text-fg">{card.genderLabel}</dd>
              </>
            )}

            {card.openings > 0 ? (
              <>
                <dt className="text-fg-muted">{labels.fieldOpenings}</dt>
                <dd className="text-fg">{card.openings}</dd>
              </>
            ) : null}

            {card.ageLabel.trim() === "" ? null : (
              <>
                <dt className="text-fg-muted">{labels.fieldAge}</dt>
                <dd className="text-fg">{card.ageLabel}</dd>
              </>
            )}

            <dt className="text-fg-muted">{labels.fieldExperience}</dt>
            <dd className="text-fg">{card.experienceLabel}</dd>

            {card.qualificationsLabel.trim() === "" ? null : (
              <>
                <dt className="text-fg-muted">{labels.fieldQualifications}</dt>
                <dd className="text-fg">{card.qualificationsLabel}</dd>
              </>
            )}
          </dl>
          <a
            href="#careers-application"
            onClick={() => {
              /*
                ⚠️ รอบ 440: ตัวเลือกในฟอร์มใช้ค่า "ตำแหน่ง (ฝ่าย)" (รอบ 439) — ปุ่มนี้เคยตั้งค่าเป็น
                `card.title` อย่างเดียว ⇒ ไม่ตรงกับ `<option value>` จึงเลือกไม่ติด
                ต้องประกอบค่าด้วยตัวช่วยเดียวกันเพื่อให้ตรงกันเสมอ
              */
              const applyValue = jobPositionLabel(card.title, card.departmentLabel);
              const position = document.getElementById("apply-position");
              if (position instanceof HTMLSelectElement) {
                const matched = Array.from(position.options).find(
                  (option) => option.value === applyValue || option.textContent?.trim() === applyValue,
                );
                if (matched !== undefined) position.value = matched.value;
              }
              trackClick({ type: "career_apply", targetId: card.id, source: "careers" });
            }}
            className="bg-brand-red text-on-brand focus-visible:ring-ring mt-5 w-fit rounded-xl px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            {labels.applyPosition}
          </a>
        </li>
      ))}
    </ul>
  );
}
