"use client";

import { useActionState, useEffect, useState } from "react";

import { publishNavbarAction, saveNavbarDraftAction } from "@/app/admin/builder/navbar/actions";
import { INITIAL_BUILDER_STATE, type BuilderState } from "@/features/admin/builder-state";
import { AdminToast } from "@/features/admin/ui/admin-toast";
import { ColorSwatchSelect } from "@/features/admin/ui/color-swatch-select";
import { useAdminSiteTheme } from "@/features/admin/ui/site-theme-provider";
import { ImageDrop } from "@/features/admin/ui/image-drop";
import { latestVersionOf } from "@/lib/blocks/version";
import { formatBangkokStamp } from "@/lib/format";
import { toggleOpenId } from "@/lib/chrome/accordion";
import {
  MAX_NAV_BUTTONS,
  MAX_NAV_ITEMS,
  MAX_TOPBAR_LINK_LABEL_LENGTH,
  MAX_TOPBAR_MESSAGE_LENGTH,
  navbarBackgroundChoices,
  navbarButtonBackgroundChoices,
  navbarButtonBackgroundClass,
  navbarButtonTextColorClass,
  navbarButtonTextColorOptions,
  isNavbarButtonBackground,
  isNavbarButtonTextColor,
  textSurfaceForNavbarBackground,
  NAVBAR_BUTTON_POSITIONS,
  NAVBAR_HEIGHTS,
  NAV_ICON_KEYS,
  topbarBackgroundChoices,
  navbarErrorsOf,
  validateNavbarConfig,
  type NavbarConfig,
  type NavbarItem,
} from "@/lib/chrome/navbar";
import {
  isThemeTextColor,
  paletteValueForSelection,
  safeThemeTextColor,
  themeTextColorOptions,
  THEME_TEXT_SIZES,
  isThemeTextSize,
} from "@/lib/chrome/theme";
import { NavIcon } from "@/features/shell/ui/nav-icon";

/**
 * ตัวแก้ "แถบเมนู (navbar)" — ใช้ในแผงขวาของหน้าสร้างหน้าเว็บ (ผู้ใช้สั่ง รอบที่ 53)
 *
 * ออกแบบให้ตรงกับที่ผู้ใช้สั่ง: โลโก้ (ลากวาง) · สไตล์ (พื้นหลัง/ความสูง) ·
 * เมนูเพิ่ม/ลบ/สลับ · ปุ่มเพิ่ม/ลบ + ตำแหน่ง + โทนสีแบรนด์ + ไอคอนพื้นฐาน
 *
 * ⚠️ แก้ในหน้าจอก่อนเสมอ — ต้องกด "บันทึกฉบับร่าง" หรือ "เผยแพร่" จึงมีผล
 */

type Props = {
  readonly initial: NavbarConfig;
  /** id ของเมนูที่เป็น "หน้า" — ชื่อเมนูพวกนี้มาจากตาราง page (แก้ที่แท็บของหน้านั้น) */
  readonly pageNameIds?: readonly string[];
  readonly draftUpdatedAt: string | null;
  readonly draftVersion: string | null;
  readonly publishedAt: string | null;
  readonly strings: {
    readonly [key: string]: string | { readonly [key: string]: string };
  };
};

type NavbarStrings = {
  readonly navbarTitle: string;
  readonly navbarHint: string;
  readonly navbarTopbarTitle: string;
  readonly navbarTopbarHint: string;
  readonly navbarTopbarEnabled: string;
  readonly navbarTopbarMessageTh: string;
  readonly navbarTopbarMessageEn: string;
  readonly navbarTopbarLinkLabelTh: string;
  readonly navbarTopbarLinkLabelEn: string;
  readonly navbarTopbarHref: string;
  readonly navbarTopbarBackground: string;
  readonly navbarLogo: string;
  readonly navbarLogoSize: string;
  readonly navbarNoLogo: string;
  readonly navbarBackground: string;
  readonly navbarTextColor: string;
  readonly navbarTextColorAuto: string;
  readonly navbarTextSize: string;
  readonly navbarHeight: string;
  readonly navbarItems: string;
  readonly navbarAddItem: string;
  readonly navbarItemLabelTh: string;
  readonly navbarItemLabelEn: string;
  readonly navbarItemHref: string;
  readonly navbarItemIcon: string;
  readonly navbarButtons: string;
  readonly navbarAddButton: string;
  readonly navbarButtonTone: string;
  readonly navbarButtonTextColor: string;
  readonly navbarButtonTextColorAuto: string;
  readonly navbarButtonPosition: string;
  readonly navbarMoveUp: string;
  readonly navbarMoveDown: string;
  readonly navbarRemove: string;
  readonly navbarPreview: string;
  readonly navbarSaveDraft: string;
  readonly navbarPublish: string;
  readonly navbarIssues: string;
  readonly sizeSm: string;
  readonly sizeMd: string;
  readonly sizeLg: string;
};

function str(value: string | { readonly [key: string]: string } | undefined, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStrings(raw: Props["strings"]): NavbarStrings {
  return {
    navbarTitle: str(raw["navbarTitle"]),
    navbarHint: str(raw["navbarHint"]),
    navbarTopbarTitle: str(raw["navbarTopbarTitle"]),
    navbarTopbarHint: str(raw["navbarTopbarHint"]),
    navbarTopbarEnabled: str(raw["navbarTopbarEnabled"]),
    navbarTopbarMessageTh: str(raw["navbarTopbarMessageTh"]),
    navbarTopbarMessageEn: str(raw["navbarTopbarMessageEn"]),
    navbarTopbarLinkLabelTh: str(raw["navbarTopbarLinkLabelTh"]),
    navbarTopbarLinkLabelEn: str(raw["navbarTopbarLinkLabelEn"]),
    navbarTopbarHref: str(raw["navbarTopbarHref"]),
    navbarTopbarBackground: str(raw["navbarTopbarBackground"]),
    navbarLogo: str(raw["navbarLogo"]),
    navbarLogoSize: str(raw["navbarLogoSize"]),
    navbarNoLogo: str(raw["navbarNoLogo"]),
    navbarBackground: str(raw["navbarBackground"]),
    navbarTextColor: str(raw["navbarTextColor"]),
    navbarTextColorAuto: str(raw["navbarTextColorAuto"]),
    navbarTextSize: str(raw["navbarTextSize"]),
    navbarHeight: str(raw["navbarHeight"]),
    navbarItems: str(raw["navbarItems"]),
    navbarAddItem: str(raw["navbarAddItem"]),
    navbarItemLabelTh: str(raw["navbarItemLabelTh"]),
    navbarItemLabelEn: str(raw["navbarItemLabelEn"]),
    navbarItemHref: str(raw["navbarItemHref"]),
    navbarItemIcon: str(raw["navbarItemIcon"]),
    navbarButtons: str(raw["navbarButtons"]),
    navbarAddButton: str(raw["navbarAddButton"]),
    navbarButtonTone: str(raw["navbarButtonTone"]),
    navbarButtonTextColor: str(raw["navbarButtonTextColor"]),
    navbarButtonTextColorAuto: str(raw["navbarButtonTextColorAuto"]),
    navbarButtonPosition: str(raw["navbarButtonPosition"]),
    navbarMoveUp: str(raw["navbarMoveUp"]),
    navbarMoveDown: str(raw["navbarMoveDown"]),
    navbarRemove: str(raw["navbarRemove"]),
    navbarPreview: str(raw["navbarPreview"]),
    navbarSaveDraft: str(raw["navbarSaveDraft"]),
    navbarPublish: str(raw["navbarPublish"]),
    navbarIssues: str(raw["navbarIssues"]),
    sizeSm: str(raw["sizeSm"]),
    sizeMd: str(raw["sizeMd"]),
    sizeLg: str(raw["sizeLg"]),
  };
}

const FIELD_CLASS =
  "border-line bg-surface text-fg focus-visible:ring-ring w-full rounded-lg border px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none";
const LABEL_CLASS = "text-fg-muted text-xs";

export function NavbarEditor({
  initial,
  pageNameIds = [],
  draftUpdatedAt,
  draftVersion,
  publishedAt,
  strings: rawStrings,
}: Props) {
  const strings = asStrings(rawStrings);
  const { themeConfig } = useAdminSiteTheme();
  const navbarBackgroundOptions = navbarBackgroundChoices(themeConfig.siteTheme);
  const topbarBackgroundOptions = topbarBackgroundChoices(themeConfig.siteTheme);
  const buttonBackgroundOptions = navbarButtonBackgroundChoices(themeConfig.siteTheme);
  const buttonTextColorOptions = navbarButtonTextColorOptions(themeConfig.siteTheme, strings.navbarButtonTextColorAuto);
  const [config, setConfig] = useState<NavbarConfig>(initial);
  const textColorOptions = themeTextColorOptions(
    themeConfig.siteTheme,
    textSurfaceForNavbarBackground(config.background),
    strings.navbarTextColorAuto,
  );
  /*
    Accordion (รอบที่ 319) — เปิดได้ทีละรายการทั้งลิสต์เมนูและลิสต์ปุ่ม
    ค่าเริ่มต้น = เปิดรายการแรก (ถ้ามี) เพื่อให้เห็นฟิลด์ทันทีโดยไม่ต้องเดาว่าต้องกดตรงไหน
    ฟังก์ชันกติกาอยู่ที่ `lib/chrome/accordion.ts` (มีเทสต์แยก)
  */
  const [openItemId, setOpenItemId] = useState<string | null>(initial.items[0]?.id ?? null);
  const [openButtonId, setOpenButtonId] = useState<string | null>(initial.buttons[0]?.id ?? null);
  const [draftState, draftAction, draftPending] = useActionState(saveNavbarDraftAction, INITIAL_BUILDER_STATE);
  const [publishState, publishAction, publishPending] = useActionState(publishNavbarAction, INITIAL_BUILDER_STATE);
  const effectiveVersion = latestVersionOf([draftVersion, draftState.draftVersion, publishState.draftVersion]);
  const conflict = draftState.status === "conflict" || publishState.status === "conflict";

  const issues = validateNavbarConfig(config);
  const errors = navbarErrorsOf(issues);

  const update = (next: NavbarConfig) => setConfig(next);
  const setTopbar = (patch: Partial<NavbarConfig["topbar"]>) =>
    update({ ...config, topbar: { ...config.topbar, ...patch } });
  const payload = JSON.stringify(config);

  /*
    ส่งค่าที่กำลังแก้ไปให้พรีวิวทันที (ผู้ใช้สั่ง รอบที่ 54: "วางภาพแล้วโลโก้ต้องเปลี่ยนทันที")
    - ส่งเฉพาะเมื่ออยู่ใน iframe (หน้าต่างแม่ = หน้าสร้างหน้าเว็บ)
    - หน่วง 120ms กันส่งถี่ตอนพิมพ์รัว
    - ⚠️ ไม่ได้บันทึก/เผยแพร่ให้ — เป็นแค่การแสดงผลในพรีวิว
  */
  useEffect(() => {
    /*
      ส่งเสมอ (ไม่ใช่เฉพาะใน iframe): หน้าจอ "ส่วนกลางของเว็บ" เป็นหน้าต่างเดียวกัน จึงรับข้อความนี้
      แล้วส่งต่อเข้า iframe ของตัวเองอีกรอบ (ทำให้พรีวิวเปลี่ยนทันทีทั้งสองหน้าจอ)
    */
    const target = window.parent === window ? window : window.parent;

    const timer = window.setTimeout(() => {
      target.postMessage({ type: "waiwai:navbar", config }, window.location.origin);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [config]);

  const setItem = (index: number, patch: Partial<NavbarItem>) => {
    update({ ...config, items: config.items.map((item, position) => (position === index ? { ...item, ...patch } : item)) });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.items.length) return;
    const next = [...config.items];
    const [moved] = next.splice(index, 1);
    if (moved === undefined) return;
    next.splice(target, 0, moved);
    update({ ...config, items: next });
  };

  /** เพิ่มเมนูแล้วเปิดฟอร์มของรายการใหม่ทันที (ผู้ใช้ไม่ต้องกดซ้ำ) */
  const addItem = (): void => {
    if (config.items.length >= MAX_NAV_ITEMS) return;
    const id = `item-${Date.now()}`;
    update({
      ...config,
      items: [...config.items, { id, label: { th: "", en: "" }, href: "/", icon: "none" }],
    });
    setOpenItemId(id);
  };

  /** ลบเมนู — ถ้าลบรายการที่เปิดอยู่ ให้ปิด accordion ด้วย (ไม่ค้างชี้ id ที่หายไป) */
  const removeItem = (index: number): void => {
    const removed = config.items[index];
    update({ ...config, items: config.items.filter((_entry, position) => position !== index) });
    if (removed !== undefined && openItemId === removed.id) setOpenItemId(null);
  };

  /** เพิ่มปุ่มแล้วเปิดฟอร์มของปุ่มใหม่ทันที */
  const addButton = (): void => {
    if (config.buttons.length >= MAX_NAV_BUTTONS) return;
    const id = `button-${Date.now()}`;
    update({
      ...config,
      buttons: [
        ...config.buttons,
        { id, label: { th: "", en: "" }, href: "/", icon: "none", background: "palette-1", textColor: "auto", position: "right" },
      ],
    });
    setOpenButtonId(id);
  };

  /** ลบปุ่ม — ถ้าลบปุ่มที่เปิดอยู่ ให้ปิด accordion ด้วย */
  const removeButton = (index: number): void => {
    const removed = config.buttons[index];
    update({ ...config, buttons: config.buttons.filter((_entry, position) => position !== index) });
    if (removed !== undefined && openButtonId === removed.id) setOpenButtonId(null);
  };

  /** แก้ฟิลด์ของปุ่มรายการเดียว (สีพื้น/สีตัวอักษร ฯลฯ) */
  const updateButton = (index: number, patch: Partial<NavbarConfig["buttons"][number]>): void => {
    update({
      ...config,
      buttons: config.buttons.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)),
    });
  };

  const statusLine = (state: BuilderState): string | null => {
    if (state.status === "idle") return null;
    if (state.status === "conflict") return str(rawStrings["draftConflictTitle"], "");
    if (state.status === "draft-saved") return str(rawStrings["savedDraft"], "");
    if (state.status === "published") return draftState.status === "published" ? null : str(rawStrings["publishedBadge"], "");
    return null;
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-fg-muted text-xs">{strings.navbarHint}</p>

      {/* ── แถบประกาศบนสุด ── */}
      <div className="border-line bg-surface-raised flex flex-col gap-2 rounded-lg border p-2">
        <div>
          <p className="text-fg text-xs font-semibold">{strings.navbarTopbarTitle}</p>
          <p className="text-fg-muted mt-0.5 text-[11px]">{strings.navbarTopbarHint}</p>
        </div>

        <label className="text-fg flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={config.topbar.enabled}
            onChange={(event) => setTopbar({ enabled: event.target.checked })}
            className="accent-brand-red h-4 w-4"
          />
          <span>{strings.navbarTopbarEnabled}</span>
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>{strings.navbarTopbarMessageTh}</span>
            <input
              type="text"
              value={config.topbar.message.th}
              maxLength={MAX_TOPBAR_MESSAGE_LENGTH}
              onChange={(event) => setTopbar({ message: { ...config.topbar.message, th: event.target.value } })}
              className={FIELD_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>{strings.navbarTopbarMessageEn}</span>
            <input
              type="text"
              value={config.topbar.message.en}
              maxLength={MAX_TOPBAR_MESSAGE_LENGTH}
              onChange={(event) => setTopbar({ message: { ...config.topbar.message, en: event.target.value } })}
              className={FIELD_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>{strings.navbarTopbarLinkLabelTh}</span>
            <input
              type="text"
              value={config.topbar.linkLabel.th}
              maxLength={MAX_TOPBAR_LINK_LABEL_LENGTH}
              onChange={(event) => setTopbar({ linkLabel: { ...config.topbar.linkLabel, th: event.target.value } })}
              className={FIELD_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>{strings.navbarTopbarLinkLabelEn}</span>
            <input
              type="text"
              value={config.topbar.linkLabel.en}
              maxLength={MAX_TOPBAR_LINK_LABEL_LENGTH}
              onChange={(event) => setTopbar({ linkLabel: { ...config.topbar.linkLabel, en: event.target.value } })}
              className={FIELD_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className={LABEL_CLASS}>{strings.navbarTopbarHref}</span>
            <input
              type="text"
              value={config.topbar.href}
              onChange={(event) => setTopbar({ href: event.target.value })}
              className={FIELD_CLASS}
            />
          </label>
          <div className="sm:col-span-2">
            <ColorSwatchSelect
              id="navbar-topbar-background"
              label={strings.navbarTopbarBackground}
              options={topbarBackgroundOptions}
              value={paletteValueForSelection(config.topbar.background, {
                brand: "palette-1",
                yellow: "palette-3",
                cream: "palette-4",
                surface: "palette-6",
              })}
              onChange={(value) => setTopbar({ background: value as NavbarConfig["topbar"]["background"] })}
            />
          </div>
        </div>
      </div>

      {/* ── โลโก้ ── */}
      <div className="flex flex-col gap-1">
        <p className="text-fg text-xs font-semibold">{strings.navbarLogo}</p>
        <ImageDrop
          strings={rawStrings as unknown as Parameters<typeof ImageDrop>[0]["strings"]}
          compact
          /* แถบเมนูไม่ได้ใช้ลายน้ำ ⇒ ไม่มีช่องที่กดแล้วไม่มีผล (บทเรียนรอบที่ 195) */
          showWatermark={false}
          label={strings.navbarLogo}
          value={config.logo === null ? null : { path: config.logo.path, altTh: config.logo.altTh, altEn: config.logo.altEn, hasWatermark: false }}
          onChange={(patch) =>
            update({
              ...config,
              logo:
                patch.path === undefined
                  ? null
                  : {
                      path: patch.path,
                      altTh: patch.altTh ?? config.logo?.altTh ?? "",
                      altEn: patch.altEn ?? config.logo?.altEn ?? "",
                    },
            })
          }
        />
        {config.logo === null ? <p className="text-fg-muted text-[11px]">{strings.navbarNoLogo}</p> : null}
      </div>

      {/* ── สไตล์ ── */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <ColorSwatchSelect
            id="navbar-background"
            label={strings.navbarBackground}
            options={navbarBackgroundOptions}
            value={paletteValueForSelection(config.background, {
              brand: "palette-1",
              cream: "palette-4",
              surface: "palette-6",
            })}
            onChange={(value) => {
              const background = value as NavbarConfig["background"];
              update({
                ...config,
                background,
                textColor: safeThemeTextColor(
                  themeConfig.siteTheme,
                  textSurfaceForNavbarBackground(background),
                  config.textColor,
                ),
              });
            }}
          />
        </div>

        <ColorSwatchSelect
          id="navbar-text-color"
          label={strings.navbarTextColor}
          options={textColorOptions}
          value={safeThemeTextColor(
            themeConfig.siteTheme,
            textSurfaceForNavbarBackground(config.background),
            config.textColor,
          )}
          onChange={(value) => {
            if (isThemeTextColor(value)) update({ ...config, textColor: value });
          }}
        />

        <label className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>{strings.navbarTextSize}</span>
          <select
            value={config.textSize ?? "md"}
            onChange={(event) => {
              if (isThemeTextSize(event.target.value)) update({ ...config, textSize: event.target.value });
            }}
            className={FIELD_CLASS}
          >
            {THEME_TEXT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size === "sm" ? strings.sizeSm : size === "lg" ? strings.sizeLg : strings.sizeMd}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>{strings.navbarHeight}</span>
          <select
            value={config.height}
            onChange={(event) => update({ ...config, height: event.target.value as NavbarConfig["height"] })}
            className={FIELD_CLASS}
          >
            {NAVBAR_HEIGHTS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>{strings.navbarLogoSize}</span>
          <select
            value={config.logoSize}
            onChange={(event) => update({ ...config, logoSize: event.target.value as NavbarConfig["logoSize"] })}
            className={FIELD_CLASS}
          >
            <option value="sm">{strings.sizeSm}</option>
            <option value="md">{strings.sizeMd}</option>
            <option value="lg">{strings.sizeLg}</option>
          </select>
        </label>
      </div>

      {/* ── เมนู ── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-fg text-xs font-semibold">
            {strings.navbarItems} ({config.items.length}/{MAX_NAV_ITEMS})
          </p>
          <button
            type="button"
            disabled={config.items.length >= MAX_NAV_ITEMS}
            onClick={addItem}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.navbarAddItem}
          </button>
        </div>

        <ul className="flex flex-col gap-2">
          {config.items.map((item, index) => {
            const open = openItemId === item.id;
            const summary = item.label.th.trim() === "" ? strings.navbarItemLabelTh : item.label.th;

            return (
              <li key={item.id} className="border-line min-w-0 rounded-lg border">
                {/* แถวสรุป — คลิกเพื่อเปิดฟอร์มของเมนูนี้ทีละรายการ (accordion) */}
                <div className="flex items-center gap-1 p-2">
                  <button
                    type="button"
                    onClick={() => setOpenItemId((current) => toggleOpenId(current, item.id))}
                    aria-expanded={open}
                    className="focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-1.5 rounded-lg text-left focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <NavIcon name={item.icon} className="text-fg-muted shrink-0" />
                    <span className="text-fg-muted shrink-0 text-[11px]">#{index + 1}</span>
                    <span className="text-fg min-w-0 flex-1 truncate text-xs font-semibold">{summary}</span>
                    <span aria-hidden="true" className="text-fg-muted shrink-0 text-[11px]">
                      {open ? "▾" : "▸"}
                    </span>
                  </button>

                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => moveItem(index, -1)} disabled={index === 0} className="border-line text-fg rounded-lg border px-1.5 py-0.5 text-xs disabled:opacity-40">
                      {strings.navbarMoveUp}
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(index, 1)}
                      disabled={index === config.items.length - 1}
                      className="border-line text-fg rounded-lg border px-1.5 py-0.5 text-xs disabled:opacity-40"
                    >
                      {strings.navbarMoveDown}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      className="border-line text-fg-muted rounded-lg border px-1.5 py-0.5 text-xs"
                    >
                      {strings.navbarRemove}
                    </button>
                  </div>
                </div>

                {open ? (
                  <div className="border-line flex flex-col gap-1.5 border-t p-2">
                    {pageNameIds.includes(item.id) ? (
                      <p className="border-line bg-surface-raised text-fg-muted rounded-lg border p-2 text-[11px]">
                        {strings.navbarItemLabelTh}: <span className="text-fg font-semibold">{item.label.th}</span>
                        <br />
                        {str(rawStrings["pageMenuNameFromPage"], "")}
                      </p>
                    ) : (
                      <label className="flex flex-col gap-1">
                        <span className={LABEL_CLASS}>{strings.navbarItemLabelTh}</span>
                        <input
                          type="text"
                          value={item.label.th}
                          onChange={(event) => setItem(index, { label: { ...item.label, th: event.target.value } })}
                          className={FIELD_CLASS}
                        />
                      </label>
                    )}
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemLabelEn}</span>
                      <input
                        type="text"
                        value={item.label.en}
                        onChange={(event) => setItem(index, { label: { ...item.label, en: event.target.value } })}
                        className={FIELD_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemHref}</span>
                      <input
                        type="text"
                        value={item.href}
                        onChange={(event) => setItem(index, { href: event.target.value })}
                        className={FIELD_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemIcon}</span>
                      <select
                        value={item.icon}
                        onChange={(event) => setItem(index, { icon: event.target.value as NavbarItem["icon"] })}
                        className={FIELD_CLASS}
                      >
                        {NAV_ICON_KEYS.map((entry) => (
                          <option key={entry.value} value={entry.value}>
                            {entry.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* ── ปุ่ม ── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-fg text-xs font-semibold">
            {strings.navbarButtons} ({config.buttons.length}/{MAX_NAV_BUTTONS})
          </p>
          <button
            type="button"
            disabled={config.buttons.length >= MAX_NAV_BUTTONS}
            onClick={addButton}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-2 py-1 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.navbarAddButton}
          </button>
        </div>

        <ul className="flex flex-col gap-2">
          {config.buttons.map((button, index) => {
            const open = openButtonId === button.id;

            return (
              <li key={button.id} className="border-line min-w-0 rounded-lg border">
                {/* แถวสรุป — คลิกเพื่อเปิดฟอร์มของปุ่มนี้ทีละรายการ (accordion) */}
                <div className="flex items-center gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => setOpenButtonId((current) => toggleOpenId(current, button.id))}
                    aria-expanded={open}
                    className="focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${navbarButtonBackgroundClass(button.background)} ${navbarButtonTextColorClass(button.textColor)}`}
                    >
                      <NavIcon name={button.icon} />
                      <span className="truncate">
                        {button.label.th === "" ? str(rawStrings["untitledLabel"], "") : button.label.th}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-fg-muted ml-auto shrink-0 text-[11px]">
                      {open ? "▾" : "▸"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => removeButton(index)}
                    className="border-line text-fg-muted shrink-0 rounded-lg border px-1.5 py-0.5 text-xs"
                  >
                    {strings.navbarRemove}
                  </button>
                </div>

                {open ? (
                  <div className="border-line flex flex-col gap-1.5 border-t p-2">
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemLabelTh}</span>
                      <input
                        type="text"
                        value={button.label.th}
                        onChange={(event) =>
                          update({ ...config, buttons: config.buttons.map((entry, position) => (position === index ? { ...entry, label: { ...entry.label, th: event.target.value } } : entry)) })
                        }
                        className={FIELD_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemLabelEn}</span>
                      <input
                        type="text"
                        value={button.label.en}
                        onChange={(event) =>
                          update({ ...config, buttons: config.buttons.map((entry, position) => (position === index ? { ...entry, label: { ...entry.label, en: event.target.value } } : entry)) })
                        }
                        className={FIELD_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className={LABEL_CLASS}>{strings.navbarItemHref}</span>
                      <input
                        type="text"
                        value={button.href}
                        onChange={(event) =>
                          update({ ...config, buttons: config.buttons.map((entry, position) => (position === index ? { ...entry, href: event.target.value } : entry)) })
                        }
                        className={FIELD_CLASS}
                      />
                    </label>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <ColorSwatchSelect
                          id={`navbar-button-background-${button.id}`}
                          label={strings.navbarButtonTone}
                          options={buttonBackgroundOptions}
                          value={button.background}
                          onChange={(value) => {
                            if (isNavbarButtonBackground(value)) updateButton(index, { background: value });
                          }}
                        />
                      </div>
                      <div>
                        <ColorSwatchSelect
                          id={`navbar-button-text-${button.id}`}
                          label={strings.navbarButtonTextColor}
                          options={buttonTextColorOptions}
                          value={button.textColor}
                          onChange={(value) => {
                            if (isNavbarButtonTextColor(value)) updateButton(index, { textColor: value });
                          }}
                        />
                      </div>
                      <label className="flex flex-col gap-1">
                        <span className={LABEL_CLASS}>{strings.navbarButtonPosition}</span>
                        <select
                          value={button.position}
                          onChange={(event) =>
                            update({
                              ...config,
                              buttons: config.buttons.map((entry, position) =>
                                position === index ? { ...entry, position: event.target.value as NavbarConfig["buttons"][number]["position"] } : entry,
                              ),
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          {NAVBAR_BUTTON_POSITIONS.map((entry) => (
                            <option key={entry.value} value={entry.value}>
                              {entry.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className={LABEL_CLASS}>{strings.navbarItemIcon}</span>
                        <select
                          value={button.icon}
                          onChange={(event) =>
                            update({
                              ...config,
                              buttons: config.buttons.map((entry, position) =>
                                position === index ? { ...entry, icon: event.target.value as NavbarItem["icon"] } : entry,
                              ),
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          {NAV_ICON_KEYS.map((entry) => (
                            <option key={entry.value} value={entry.value}>
                              {entry.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* ── สิ่งที่ต้องแก้ ── */}
      {errors.length > 0 ? (
        <div className="border-brand-red/60 bg-surface-raised flex flex-col gap-1 rounded-lg border p-2">
          <p className="text-fg text-xs font-semibold">{strings.navbarIssues}</p>
          <ul className="text-fg-muted list-disc pl-5 text-[11px]">
            {errors.slice(0, 8).map((issue) => (
              <li key={`${issue.code}-${issue.path}`}>
                {issue.detail ?? issue.code} · <span className="font-mono">{issue.path}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-fg-muted text-[11px]">
        {publishedAt === null ? "" : `${formatBangkokStamp(publishedAt)}`}
        {draftUpdatedAt === null ? "" : ` · ${str(rawStrings["draftPrefix"], "")} ${formatBangkokStamp(draftUpdatedAt)}`}
      </p>

      {/* ── บันทึก/เผยแพร่ ── */}
      <div className="flex flex-wrap items-center gap-2">
        <form action={draftAction}>
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="version" value={effectiveVersion ?? ""} />
          <button
            type="submit"
            disabled={draftPending || errors.length > 0 || conflict}
            className="border-line text-fg hover:bg-surface-raised focus-visible:ring-ring rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.navbarSaveDraft}
          </button>
        </form>

        <form action={publishAction}>
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="version" value={effectiveVersion ?? ""} />
          <button
            type="submit"
            disabled={publishPending || errors.length > 0 || conflict}
            className="bg-brand-red text-on-brand focus-visible:ring-ring rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {strings.navbarPublish}
          </button>
        </form>

        {statusLine(draftState) ?? statusLine(publishState)}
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
