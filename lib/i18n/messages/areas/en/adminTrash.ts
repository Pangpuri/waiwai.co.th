/**
 * Dictionary area: admin — X2.4 — trash
 *
 * แยกไฟล์ตามกติกาด่าน check:i18n ("พื้นที่หลังบ้านชนเพดาน ⇒ แยกพื้นที่ย่อย อย่าขยายเพดาน")
 * ⚠️ ชนิดอ้างจาก "รายการคีย์ของไฟล์ไทย" ⇒ ขาด/เกินคีย์เดียว typecheck แดงทันที
 * ⚠️ ห้ามพิมพ์ตัวเลขระยะเก็บในไฟล์นี้ — ตัวเลขมาจาก `lib/retention/plan.ts` แล้วเติมด้วย `{days}`
 */
import type { Messages } from "@/lib/i18n/messages/th";
import type { adminTrash as thAdminTrash } from "@/lib/i18n/messages/areas/th/adminTrash";

export const adminTrash: Pick<Messages["admin"], keyof typeof thAdminTrash> = {
  trashTitle: "Trash",
  trashHint: "Items deleted from the media library or presets land here first — restorable until the retention window ends.",
  trashRetentionNote: "Kept for {days}, then permanently deleted automatically · job postings are kept indefinitely and never deleted automatically (or delete them permanently right away).",
  trashDbMissing: "Database not configured — the trash cannot be opened until it is set up.",
  trashEmpty: "Trash is empty — nothing to restore.",
  trashStats: "In trash: {media} images · {preset} presets · {chrome} site presets",
  trashColItem: "Item",
  trashColKind: "Type",
  trashColDeletedAt: "Moved in",
  trashColDeletedBy: "By",
  trashColExpiry: "Time left",
  trashColActions: "Manage",
  trashKindMedia: "Image",
  trashKindPreset: "Block preset",
  trashKindChromePreset: "Site-wide preset",
  /* Content kinds (รอบที่ 176 — combined table started with 6 kinds) */
  trashKindProduct: "Product",
  trashKindRecipe: "Recipe",
  trashKindJob: "Job posting",
  trashKindNews: "News/event",
  /* 7th kind (รอบที่ 237) — home page slides (missed because slide trash came after round 176) */
  trashKindSlide: "Home page slide",
  trashDaysLeft: "{days} days left",
  trashDueNow: "Will be deleted in the next run",
  trashKeptForever: "Kept indefinitely",
  trashRestore: "Restore",
  trashRestoreDone: "Restored — it is back to normal",
  trashDeleteForever: "Delete permanently",
  trashDeleteForeverDone: "Permanently deleted",
  trashDeleteForeverWarning: "Permanent deletion cannot be undone — the file leaves the system immediately.",
  trashEmptyAction: "Delete everything permanently",
  trashEmptyDone: "Permanently deleted {count} items",
  trashNotFound: "Item not found (it may already be gone)",
  trashNoPreview: "The thumbnail above is visible to admins only — trashed images are never served on the website (restore it first).",
  trashPurgeNow: "Delete expired items now",
  trashPurgeHint: "Use this instead of waiting for the automatic cleanup.",
  trashBackToMedia: "Go to the media library",
  trashListLabel: "Items in the trash",
  trashConfirmEmpty: "Confirm: I understand this cannot be undone",
  trashEmptyIncludesContent: "This deletes every type in the trash — including any products, recipes, news items and home page slides kept there.",
  trashCardTitle: "Trash",
  trashCardHint: "Deleted items stay restorable until the retention window ends.",
  trashCardCount: "{count} items in the trash",
  trashCardEmpty: "Trash is empty",
  /* Combined table (รอบที่ 176 · slides added รอบที่ 237) */
  trashTableHint: "All trash types in one table (images · presets · slides · products · recipes · news) — restore or delete permanently right here.",
  trashContentTitle: "Content trash",
  trashContentHint: "The counts above show what is still restorable — restore or delete permanently in the table below, or open the item's own screen “Trash” tab for full context.",
  trashContentStats: "{product} products · {recipe} recipes · {news} news · {job} job postings",
  trashContentProduct: "Products & categories",
  trashContentRecipe: "Recipes",
  trashContentJob: "Job postings",
  trashContentNews: "News & events",
  /* Slide trash index (รอบที่ 237) — slides are owned by /admin/hero */
  trashHeroTitle: "Home page slide trash",
  trashHeroStats: "{slide} slides in the trash",
  trashHeroHint: "Restore or delete permanently in the table below — or use the button above to manage slides on the home page screen.",
  auditTrashMove: "Moved to trash",
  auditTrashRestore: "Restored from trash",
  auditTrashDelete: "Permanently deleted from trash",
  auditTrashPurge: "Permanent deletion by retention policy",
};
