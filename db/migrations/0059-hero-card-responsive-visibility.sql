-- ─────────────────────────────────────────────────────────────────────────────
-- waiwai.com — migration 0059: ตั้งค่าการแสดงการ์ด PR แยกมือถือ/แท็บเล็ต
--
-- ค่าเริ่มต้น true คงพฤติกรรมเดิมทุกขนาดจอ
-- ─────────────────────────────────────────────────────────────────────────────

alter table hero_setting
  add column if not exists show_pr_card_tablet boolean not null default true,
  add column if not exists show_pr_card_mobile boolean not null default true;
