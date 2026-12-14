-- ─────────────────────────────────────────────────────────────────────────────
-- waiwai.com — migration 0057: chrome_preset รองรับ “สีธีมเว็บ”
--
-- ที่มา (2026-12-14): แยก “สีธีมเว็บ” ออกจากป้ายประกาศ
--   · kind = 'theme' เก็บ ThemeConfig (ตอนนี้มี dimLevel; อนาคตเพิ่มธีมเทศกาล)
--   · ค่าจริงของธีมอยู่ใน page_document คีย์ 'chrome-theme'
--
-- ⚠️ idempotent: drop constraint ก่อน add ทุกครั้ง
-- ─────────────────────────────────────────────────────────────────────────────

alter table chrome_preset drop constraint if exists chrome_preset_kind_check;

alter table chrome_preset
  add constraint chrome_preset_kind_check check (kind in ('navbar', 'footer', 'mourning', 'theme'));

comment on table chrome_preset is
  'พรีเซ็ตของส่วนกลาง (W3b) — ชุดสำเร็จของ navbar/footer/ป้ายประกาศ/สีธีมเว็บ · ลบแล้วเข้าถังขยะกลาง (X2.4)';
