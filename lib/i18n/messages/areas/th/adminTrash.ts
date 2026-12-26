/**
 * พื้นที่พจนานุกรม: หลังบ้าน — ถังขยะ (X2.4)
 *
 * แยกไฟล์ตามกติกาด่าน check:i18n ("พื้นที่หลังบ้านชนเพดาน ⇒ แยกพื้นที่ย่อย อย่าขยายเพดาน")
 * ⚠️ ห้ามพิมพ์ตัวเลขระยะเก็บในไฟล์นี้ — ตัวเลขมาจาก `lib/retention/plan.ts` แล้วเติมด้วย `{days}`
 */
export const adminTrash = {
  trashTitle: "ถังขยะ",
  trashHint: "ของที่ลบจากคลังภาพหรือพรีเซ็ตจะมาอยู่ที่นี่ก่อน — ยังกู้คืนได้จนพ้นระยะเก็บ",
  trashRetentionNote: "เก็บไว้ {days} หลังจากนั้นระบบจะลบถาวรอัตโนมัติ · ประกาศรับสมัครงานเก็บตลอดไป ไม่ถูกลบอัตโนมัติ (หรือกดลบถาวรเองได้เลย)",
  trashDbMissing: "ระบบยังไม่พร้อม — เปิดถังขยะไม่ได้",
  trashEmpty: "ถังขยะว่าง — ไม่มีอะไรให้กู้คืน",
  trashStats: "ในถัง: ภาพ {media} · พรีเซ็ต {preset} · พรีเซ็ตส่วนกลาง {chrome}",
  trashColItem: "รายการ",
  trashColKind: "ชนิด",
  trashColDeletedAt: "วันที่ย้ายเข้า",
  trashColDeletedBy: "ทำโดย",
  trashColExpiry: "เหลือเวลา",
  trashColActions: "จัดการ",
  trashKindMedia: "ภาพ",
  trashKindPreset: "พรีเซ็ตบล็อก",
  trashKindChromePreset: "พรีเซ็ตส่วนกลาง",
  /* ชนิดของเนื้อหา (รอบที่ 176 — ตารางรวมเริ่ม 6 ชนิด) */
  trashKindProduct: "สินค้า",
  trashKindRecipe: "เมนูอาหาร",
  trashKindNews: "ข่าว/กิจกรรม",
  trashKindJob: "ประกาศรับสมัครงาน",
  /* ชนิดที่ 7 (รอบที่ 237) — สไลด์หน้าแรก (เดิมตกหล่นเพราะสไลด์มีถังขยะทีหลังรอบที่ 176) */
  trashKindSlide: "สไลด์หน้าแรก",
  trashDaysLeft: "อีก {days} วัน",
  trashDueNow: "จะถูกลบในรอบถัดไป",
  trashKeptForever: "เก็บตลอดไป",
  trashRestore: "กู้คืน",
  trashRestoreDone: "กู้คืนแล้ว — กลับไปใช้งานได้ตามเดิม",
  trashDeleteForever: "ลบถาวร",
  trashDeleteForeverDone: "ลบถาวรแล้ว",
  trashDeleteForeverWarning: "ลบถาวรกู้คืนไม่ได้ — ไฟล์จะหายจากระบบทันที",
  trashEmptyAction: "ลบถาวรทั้งหมด",
  trashEmptyDone: "ลบถาวรทั้งหมดแล้ว {count} รายการ",
  trashNotFound: "ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)",
  trashNoPreview: "ตัวอย่างภาพด้านบนเห็นได้เฉพาะในหลังบ้าน — บนหน้าเว็บภาพในถังจะไม่ถูกเสิร์ฟ (ต้องกู้คืนก่อน)",
  trashPurgeNow: "ลบถาวรของที่พ้นกำหนดเดี๋ยวนี้",
  trashPurgeHint: "ใช้เมื่อไม่อยากรอระบบลบอัตโนมัติ",
  trashBackToMedia: "ไปที่คลังภาพ",
  trashListLabel: "รายการของในถังขยะ",
  trashConfirmEmpty: "ยืนยัน: ฉันเข้าใจว่าลบถาวรแล้วกู้คืนไม่ได้",
  trashEmptyIncludesContent: "ปุ่มนี้ลบถาวรทุกชนิดในถัง — รวมสินค้า/เมนูอาหาร/ข่าว และสไลด์หน้าแรกที่อยู่ในถังด้วย",
  /** ป้ายในหน้าภาพรวม (การ์ดถังขยะ + ร่องรอยการใช้งาน) */
  trashCardTitle: "ถังขยะ",
  trashCardHint: "ของที่ลบไว้จะกู้คืนได้จนพ้นระยะเก็บ",
  trashCardCount: "ในถัง {count} รายการ",
  trashCardEmpty: "ถังขยะว่าง",
  /* ตารางรวม (รอบที่ 176 · เพิ่มสไลด์ รอบที่ 237) */
  trashTableHint: "ตารางรวมทุกชนิด (ภาพ · พรีเซ็ต · สไลด์ · สินค้า · เมนูอาหาร · ข่าว) — กู้คืนหรือลบถาวรได้จากที่นี่เลย",
  /** ดัชนีถังขยะเนื้อหา (รอบที่ 175 · ปรับถ้อยคำรอบที่ 176 เมื่อแถวเนื้อหาอยู่ในตารางด้านล่างแล้ว) */
  trashContentTitle: "ถังขยะเนื้อหา",
  trashContentHint: "ตัวนับด้านบนคือของที่ยังกู้คืนได้ตอนนี้ — กู้คืน/ลบถาวรได้จากตารางด้านล่าง หรือเข้าไปดูบริบทเต็มในแท็บ “ถังขยะ” ของจอนั้น",
  trashContentStats: "สินค้า {product} · เมนูอาหาร {recipe} · ข่าว {news} · ประกาศรับสมัครงาน {job}",
  trashContentProduct: "สินค้าและหมวด",
  trashContentRecipe: "เมนูอาหาร",
  trashContentNews: "ข่าวและกิจกรรม",
  trashContentJob: "ประกาศรับสมัครงาน",
  /* ดัชนีถังขยะสไลด์ (รอบที่ 237) — สไลด์มีเจ้าของอยู่หน้า /admin/hero */
  trashHeroTitle: "ถังขยะสไลด์หน้าแรก",
  trashHeroStats: "สไลด์ในถัง {slide} ใบ",
  trashHeroHint: "กู้คืน/ลบถาวรได้จากตารางด้านล่าง หรือกดปุ่มด้านบนเพื่อไปจัดการในหน้าสไลด์หน้าแรก",
  auditTrashMove: "ย้ายเข้าถังขยะ",
  auditTrashRestore: "กู้คืนจากถังขยะ",
  auditTrashDelete: "ลบถาวรจากถังขยะ",
  auditTrashPurge: "ลบถาวรตามระยะเก็บ",
};
