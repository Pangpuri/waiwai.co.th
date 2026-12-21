-- ─────────────────────────────────────────────────────────────────────────────
-- waiwai.com — migration 0061: สีพื้นหลัง 3 ส่วนของหน้าหมวดสินค้า
--
-- เก็บเป็นชื่อช่องพาเลตต์ของธีม (`palette-1`..`palette-6`) หรือค่าว่าง = ดีไซน์เดิม
-- - product_category: ค่าที่ใช้จริงบนหน้าเว็บ
-- - product_category_default: สำเนาค่าเริ่มต้นถาวรสำหรับ "คืนค่าเริ่มต้น"
-- ─────────────────────────────────────────────────────────────────────────────

alter table product_category
  add column if not exists hero_background     text not null default '',
  add column if not exists intro_background    text not null default '',
  add column if not exists products_background text not null default '';

alter table product_category_default
  add column if not exists hero_background     text not null default '',
  add column if not exists intro_background    text not null default '',
  add column if not exists products_background text not null default '';
