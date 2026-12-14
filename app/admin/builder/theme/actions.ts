"use server";

import { revalidatePath } from "next/cache";

import { type BuilderState } from "@/features/admin/builder-state";
import { requireAdminUser } from "@/lib/auth/dal";
import { publishJsonDraftIfCurrent, saveJsonDraftIfCurrent, type DraftWriteConflict } from "@/lib/blocks/repository";
import { refreshPublicSite } from "@/lib/cache/refresh";
import { THEME_PAGE_KEY, parseThemeConfig, themeErrorsOf, validateThemeConfig } from "@/lib/chrome/theme";

/**
 * Server Actions ของ “สีธีมเว็บ” — แยกจากป้ายประกาศโดยเจตนา
 *
 * เก็บใน `page_document` แถว `page = "chrome-theme"` ⇒ ได้ฉบับร่าง/เผยแพร่/ประวัติเหมือนส่วนกลางอื่น
 * หลังเผยแพร่ต้อง `refreshPublicSite("chrome")` เพราะสีธีมมีผลกับ layout ทุกหน้า
 */

const CHROME_PATH = "/admin/builder/chrome";

type Prepared = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly state: BuilderState };

function failure(problems: readonly string[]): BuilderState {
  return { status: "invalid", errors: [], warnings: [], problems, revision: null };
}

function expectedVersionOf(formData: FormData): string | null {
  const value = formData.get("version");
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function conflictState(conflict: DraftWriteConflict): BuilderState {
  return { status: "conflict", errors: [], warnings: [], problems: [], revision: null, conflict };
}

function prepare(formData: FormData): Prepared {
  const payload = formData.get("payload");
  if (typeof payload !== "string" || payload.trim() === "") {
    return { ok: false, state: failure(["ไม่พบข้อมูลที่ส่งมาจากหน้าจอ"]) };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(payload);
  } catch {
    return { ok: false, state: failure(["ข้อมูลที่ส่งมาไม่ใช่ JSON ที่อ่านได้"]) };
  }

  const parsed = parseThemeConfig(raw);
  if (!parsed.ok) return { ok: false, state: failure(parsed.problems) };

  const errors = themeErrorsOf(validateThemeConfig(parsed.config));
  if (errors.length > 0) {
    return {
      ok: false,
      state: {
        status: "invalid",
        errors: errors.map((entry) => ({ code: entry.code, path: entry.path, detail: entry.detail })),
        warnings: [],
        problems: [],
        revision: null,
      },
    };
  }

  return { ok: true, value: parsed.config };
}

export async function saveThemeDraftAction(_previous: BuilderState, formData: FormData): Promise<BuilderState> {
  const user = await requireAdminUser("presets");
  const prepared = prepare(formData);
  if (!prepared.ok) return prepared.state;

  try {
    const saved = await saveJsonDraftIfCurrent(THEME_PAGE_KEY, prepared.value, user.email, expectedVersionOf(formData));
    if (!saved.ok) return conflictState(saved.conflict);

    revalidatePath(CHROME_PATH);
    return {
      status: "draft-saved",
      errors: [],
      warnings: [],
      problems: [],
      revision: null,
      draftVersion: saved.version,
    };
  } catch {
    return { status: "failed", errors: [], warnings: [], problems: ["บันทึกลงฐานข้อมูลไม่สำเร็จ"], revision: null };
  }
}

export async function publishThemeAction(_previous: BuilderState, formData: FormData): Promise<BuilderState> {
  const user = await requireAdminUser("presets");
  const prepared = prepare(formData);
  if (!prepared.ok) return prepared.state;

  try {
    const saved = await saveJsonDraftIfCurrent(THEME_PAGE_KEY, prepared.value, user.email, expectedVersionOf(formData));
    if (!saved.ok) return conflictState(saved.conflict);

    const published = await publishJsonDraftIfCurrent(THEME_PAGE_KEY, user.email, null, saved.version);
    if (!published.ok) return conflictState(published.conflict);

    revalidatePath(CHROME_PATH);
    await refreshPublicSite("chrome");
    return {
      status: "published",
      errors: [],
      warnings: [],
      problems: [],
      revision: published.revision,
      draftVersion: saved.version,
    };
  } catch {
    return { status: "failed", errors: [], warnings: [], problems: ["เผยแพร่ไม่สำเร็จ"], revision: null };
  }
}
