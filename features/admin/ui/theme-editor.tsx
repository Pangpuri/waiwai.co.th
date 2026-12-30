"use client";

import { useActionState, useEffect, useState } from "react";

import { publishThemeAction, saveThemeDraftAction } from "@/app/admin/builder/theme/actions";
import { INITIAL_BUILDER_STATE, type BuilderState } from "@/features/admin/builder-state";
import { AdminToast } from "@/features/admin/ui/admin-toast";
import { useAdminSiteTheme } from "@/features/admin/ui/site-theme-provider";
import { BASE_PALETTE } from "@/lib/blocks/palette";
import { latestVersionOf } from "@/lib/blocks/version";
import { formatBangkokStamp } from "@/lib/format";
import { CHRISTMAS_PALETTE, FOREST_GOLD_PALETTE, SITE_THEMES, THEME_DIM_LEVELS, type ThemeConfig } from "@/lib/chrome/theme";

/**
 * ตัวแก้ “สีธีมเว็บ” — แยกจากป้ายประกาศโดยเจตนา
 *
 * แก้ในหน้าจอก่อนเสมอ — ต้องกด “บันทึกฉบับร่าง” หรือ “เผยแพร่” จึงมีผล
 * ⚠️ ข้อความทั้งหมดมาจากพจนานุกรม (ห้ามพิมพ์ไทยใน .tsx)
 */

type Strings = {
  readonly themeTitle: string;
  readonly themeIntro: string;
  readonly themePaletteTitle: string;
  readonly themePaletteHint: string;
  readonly themePaletteShopNote: string;
  readonly themePresetLabel: string;
  readonly themePresetHint: string;
  readonly themeChristmasPaletteTitle: string;
  readonly themeForestGoldPaletteTitle: string;
  readonly themeDimLabel: string;
  readonly themeDimHint: string;
  readonly themeSaveDraft: string;
  readonly themePublish: string;
  readonly themeSaved: string;
  readonly themePublished: string;
  readonly themeConflict: string;
  readonly themePublishedHint: string;
};

export function ThemeEditor({
  initial,
  draftUpdatedAt,
  draftVersion,
  publishedAt,
  strings,
}: {
  readonly initial: ThemeConfig;
  readonly draftUpdatedAt: string | null;
  readonly draftVersion: string | null;
  readonly publishedAt: string | null;
  readonly strings: Strings;
}) {
  const { setThemeConfig } = useAdminSiteTheme();
  const [config, setConfig] = useState<ThemeConfig>(initial);
  const [draftState, draftAction, draftPending] = useActionState(saveThemeDraftAction, INITIAL_BUILDER_STATE);
  const [publishState, publishAction, publishPending] = useActionState(publishThemeAction, INITIAL_BUILDER_STATE);
  const effectiveVersion = latestVersionOf([draftVersion, draftState.draftVersion, publishState.draftVersion]);
  const conflict = draftState.status === "conflict" || publishState.status === "conflict";
  const payload = JSON.stringify(config);

  useEffect(() => {
    setThemeConfig(config);
    const target = window.parent === window ? window : window.parent;
    const timer = window.setTimeout(() => {
      target.postMessage({ type: "waiwai:theme", config }, window.location.origin);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [config, setThemeConfig]);

  const statusLine = (state: BuilderState): string | null => {
    switch (state.status) {
      case "draft-saved":
        return strings.themeSaved;
      case "published":
        return strings.themePublished;
      case "conflict":
        return strings.themeConflict;
      case "invalid":
      case "failed":
        return state.problems.length > 0 ? state.problems.join(" · ") : null;
      default:
        return null;
    }
  };

  const dateLine = (value: string | null): string => (value === null ? "" : formatBangkokStamp(value));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-fg text-sm font-semibold">{strings.themeTitle}</h2>
        <p className="text-fg-muted text-xs">{strings.themeIntro}</p>
      </div>

      {/* ชาร์ทแบรนด์เดิมสำหรับเทียบกับพาเลตต์ของธีมที่เลือก */}
      <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-xl border p-3">
        <h3 className="text-fg text-sm font-semibold">{strings.themePaletteTitle}</h3>
        <p className="text-fg-muted text-xs">{strings.themePaletteHint}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BASE_PALETTE.map((entry) => (
            <div key={entry.id} className="border-line bg-surface flex flex-col gap-1 rounded-lg border p-2">
              <span className={`${entry.swatchClass} border-line h-10 rounded-md border`} aria-hidden="true" />
              <span className="text-fg text-xs font-semibold">{entry.label}</span>
              <span className="text-fg-muted font-mono text-[10px]">{entry.token}</span>
            </div>
          ))}
        </div>
        <p className="text-fg-muted text-xs">{strings.themePaletteShopNote}</p>
      </div>

      <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-xl border p-3">
        <label className="flex flex-col gap-1">
          <span className="text-fg text-sm font-medium">{strings.themePresetLabel}</span>
          <select
            value={config.siteTheme}
            onChange={(event) =>
              setConfig({ ...config, siteTheme: event.target.value as ThemeConfig["siteTheme"] })
            }
            className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
          >
            {SITE_THEMES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-fg-muted text-xs">{strings.themePresetHint}</p>
      </div>

      {config.siteTheme === "christmas" ? (
        <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-xl border p-3">
          <h3 className="text-fg text-sm font-semibold">{strings.themeChristmasPaletteTitle}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CHRISTMAS_PALETTE.map((entry) => (
              <div key={entry.id} className="border-line bg-surface flex flex-col gap-1 rounded-lg border p-2">
                <span className={`${entry.swatchClass} border-line h-10 rounded-md border`} aria-hidden="true" />
                <span className="text-fg text-xs font-semibold">{entry.label}</span>
                <span className="text-fg-muted font-mono text-[10px]">{entry.token}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {config.siteTheme === "forest-gold" ? (
        <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-xl border p-3">
          <h3 className="text-fg text-sm font-semibold">{strings.themeForestGoldPaletteTitle}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FOREST_GOLD_PALETTE.map((entry) => (
              <div key={entry.id} className="border-line bg-surface flex flex-col gap-1 rounded-lg border p-2">
                <span className={`${entry.swatchClass} border-line h-10 rounded-md border`} aria-hidden="true" />
                <span className="text-fg text-xs font-semibold">{entry.label}</span>
                <span className="text-fg-muted font-mono text-[10px]">{entry.token}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-xl border p-3">
        <label className="flex flex-col gap-1">
          <span className="text-fg text-sm font-medium">{strings.themeDimLabel}</span>
          <select
            value={config.dimLevel}
            onChange={(event) =>
              setConfig({ ...config, dimLevel: event.target.value as ThemeConfig["dimLevel"] })
            }
            className="border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
          >
            {THEME_DIM_LEVELS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-fg-muted text-xs">{strings.themeDimHint}</p>
      </div>

      <p className="text-fg-muted text-xs">{strings.themePublishedHint}</p>
      <p className="text-fg-muted text-[11px]">
        {dateLine(publishedAt)}
        {draftUpdatedAt === null ? "" : ` · ${dateLine(draftUpdatedAt)}`}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <form action={draftAction}>
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="version" value={effectiveVersion ?? ""} />
          <button
            type="submit"
            disabled={draftPending || conflict}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.themeSaveDraft}
          </button>
        </form>

        <form action={publishAction}>
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="version" value={effectiveVersion ?? ""} />
          <button
            type="submit"
            disabled={publishPending || conflict}
            className="bg-brand-red text-on-brand focus-visible:ring-ring rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.themePublish}
          </button>
        </form>

        <span className="text-fg-muted text-xs">
          {statusLine(draftState) ?? statusLine(publishState) ?? ""}
        </span>
        <AdminToast
          message={statusLine(draftState) ?? ""}
          tone={draftState.status === "conflict" ? "error" : "success"}
          trigger={draftState}
        />
        <AdminToast
          message={statusLine(publishState) ?? ""}
          tone={publishState.status === "conflict" ? "error" : "success"}
          trigger={publishState}
        />
      </div>
    </div>
  );
}
