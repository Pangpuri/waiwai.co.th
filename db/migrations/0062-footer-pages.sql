-- หน้า "ส่วนท้ายเว็บ" 3 หน้า (รอบ 428): รางวัล · คำถามที่พบบ่อย · ประชาสัมพันธ์
-- - in_menu = false ⇒ ไม่ขึ้นเมนูหลัก (ลิงก์จาก footer เท่านั้น)
-- - editor = 'blocks' ⇒ แก้เนื้อหาจากตัวสร้างหน้าเว็บ + พรีวิวได้
-- - อยู่ใน sitemap ผ่าน MENU_HIDDEN_INDEXABLE_PAGE_IDS
insert into page (id, name_th, name_en, menu_order, in_menu, editor)
values
  ('awards', 'รางวัลและเกียรติยศ', 'Awards & Recognition', 100, false, 'blocks'),
  ('faq', 'คำถามที่พบบ่อย', 'FAQ', 110, false, 'blocks'),
  ('pr', 'ประชาสัมพันธ์', 'PR & Campaigns', 120, false, 'blocks')
on conflict (id) do update set
  in_menu = false,
  editor = 'blocks';
