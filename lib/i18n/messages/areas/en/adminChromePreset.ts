/**
 * Dictionary area: admin — site-wide (chrome) presets (W3b)
 *
 * แยกไฟล์ตามกติกาด่าน check:i18n ("พื้นที่หลังบ้านชนเพดาน ⇒ แยกพื้นที่ย่อย")
 * ⚠️ ชนิดอ้างจาก "รายการคีย์ของไฟล์ไทย" ⇒ ขาด/เกินคีย์เดียว typecheck แดงทันที
 * ⚠️ ห้ามพิมพ์เพดานจำนวนชุดในไฟล์นี้ — มาจาก `lib/chrome/presets.ts`
 */
import type { Messages } from "@/lib/i18n/messages/th";
import type { adminChromePreset as thAdminChromePreset } from "@/lib/i18n/messages/areas/th/adminChromePreset";

export const adminChromePreset: Pick<Messages["admin"], keyof typeof thAdminChromePreset> = {
  chromePresetTitle: "Site-wide presets",
  chromePresetHint: "Save the navbar, footer and notice as reusable sets, or drop a saved set into the draft.",
  chromePresetSaveTitle: "Save the current set as a preset",
  chromePresetSaveHint: "Capture the “new” set (the draft you are working on) or the “old” set (what the live site uses now).",
  chromePresetNameLabel: "Set name",
  chromePresetNamePlaceholder: "e.g. Plain navbar · New-year footer",
  chromePresetSourceLabel: "Capture from",
  chromePresetSourceDraft: "Draft (the new one)",
  chromePresetSourcePublished: "Live version (the old one)",
  chromePresetSave: "Save as preset",
  chromePresetSaved: "Preset saved",
  chromePresetOverwritten: "Overwrote the preset with the same name",
  chromePresetEmpty: "No saved sets for this part yet",
  chromePresetListTitle: "Saved sets",
  chromePresetApply: "Use this set",
  chromePresetApplied: "Applied to the draft — the live site changes only after you publish",
  chromePresetApplyHint: "Only the draft is replaced · the live version stays untouched",
  chromePresetDelete: "Delete this set",
  chromePresetDeleted: "Moved to the trash (restore it from the trash page)",
  chromePresetSavedAt: "saved {time}",
  chromePresetCountNavbar: "{items} items · {buttons} buttons",
  chromePresetCountFooter: "{groups} groups · {socials} socials",
  chromePresetCountMourning: "{images} images",
  chromePresetCountTheme: "Site theme",
  chromePresetMourningOn: "notice on",
  chromePresetMourningOff: "notice off",
  chromePresetTooMany: "This part already has {max} sets — delete an unused one first",
  chromePresetBadName: "Give the set a name before saving",
  chromePresetSavedFromDefault: "This part was never saved before — captured the default set the live site uses",
  chromePresetInvalid: "This set cannot be used — fix the invalid values in that part first",
  chromePresetConflict: "The draft was changed elsewhere — nothing was overwritten. Reload and try again.",
  chromePresetNotFound: "Set not found (it may have been deleted)",
  chromePresetDbMissing: "Database not configured — presets are unavailable",
  chromePresetUndo: "Revert to the draft from before",
  chromePresetUndoAvailable: "Revert available: the draft from before “{name}” at {time}",
  chromePresetUndoHint: "Revert works once · it only replaces the draft (the live site changes after you publish)",
  chromePresetUndoDone: "Reverted — the draft is back to the previous set",
  chromePresetUndoMissing: "There is no earlier draft to revert to",
  auditChromePresetUndo: "Reverted a site-wide preset",
  auditChromePresetSave: "Saved a site-wide preset",
  auditChromePresetApply: "Applied a site-wide preset",
  auditChromePresetImport: "Imported site-wide presets",
  /* Preset preview + export/import (W3b follow-up, round 91) */
  chromePresetPreview: "View preset contents",
  chromePresetPreviewEmpty: "This preset has nothing to show",
  chromePresetIoTitle: "Export / import presets",
  chromePresetIoHint:
    "Download a backup file of every preset, or paste a file's contents to import (same name in the same part = overwrite)",
  chromePresetExport: "Download all presets (backup file)",
  chromePresetImportLabel: "Paste the backup file contents here",
  chromePresetImport: "Import presets",
  chromePresetImported: "Imported {imported} presets (skipped {skipped})",
  chromePresetImportBadJson: "That backup file is not valid or readable",
  chromePresetImportBadFormat: "This is not a preset file from this site, or it is a newer version",
  chromePresetImportEmpty: "No usable preset found in that file",
  chromePresetImportTooMany: "The file has more presets than the limit allows ({max})",
};
