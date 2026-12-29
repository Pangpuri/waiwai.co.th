"use client";

import Image from "next/image";
import { useState } from "react";

import { saveHeroCardAction } from "@/app/admin/hero/pr-card-actions";
import { ColorSwatchSelect } from "@/features/admin/ui/color-swatch-select";
import { ImageDrop } from "@/features/admin/ui/image-drop";
import { ImageSpecTooltip } from "@/features/admin/ui/image-spec-tooltip";
import { useAdminSiteTheme } from "@/features/admin/ui/site-theme-provider";
import type { HeroCardContent, HeroCardInput } from "@/lib/content/home-card";
import { themePaletteOptions } from "@/lib/chrome/theme";
import {
  HERO_CARD_CLOSE_BUTTON_CLASS,
  heroCardBackgroundClass,
  isHeroCardBackground,
  type HeroCardBackground,
} from "@/lib/hero/model";
import { clampAutoRatio, frameRatioOf, PR_CARD_FRAMES, frameOf, previewAspectOf, type PrCardFrame } from "@/lib/hero/pr-card-frame";
import type { Messages } from "@/lib/i18n/messages/th";

/**
 * ตัวแก้ "การ์ด PR แคมเปญ" (การ์ดที่ขยับมุมขวาบนของ hero) — รอบที่ 203 · ทบทวนผังรอบที่ 204
 *
 * ที่มา
 * - รอบ 200: การ์ดนี้เดิมแก้ได้ที่หน้าจอ "เนื้อหาแบบมีโครง" เท่านั้น (ต้องออกจากหน้าแคมเปญไปหาช่องนั้น)
 * - รอบ 203: ย้ายมาเป็นส่วนของตัวเองในหน้าแคมเปญ (คำเจ้าของ) — แก้ข้อความสั้น + อัปโหลดภาพได้ในที่เดียว
 * - รอบ 204: เจ้าของเสนอผังใหม่ *"บล็อคของรูปภาพให้อยู่ด้านซ้ายของบล็อค ข้อความให้อยู่ด้านขวา
 *   เพื่อจะได้เห็นภาพเต็ม ๆ ก่อนโพสต์"* ⇒ จัด 2 คอลัมน์ + ภาพตัวอย่างแบบ **เห็นเต็มใบ** (ไม่ตัดขอบ)
 *
 * กติกา
 * - ฟอร์มเดียวจบ (ไม่ซ้อนฟอร์ม) · ทำงานได้โดยไม่ต้องมี JS
 * - ⚠️ `ImageDrop` มีฟอร์มของตัวเอง (อัปโหลด) ⇒ **ต้องอยู่นอกฟอร์มบันทึก** เสมอ
 *   (เคสจริงรอบ 203: วางซ้อนแล้ว React ฟ้อง hydration error และเบราว์เซอร์ตัดฟอร์มชั้นในทิ้ง)
 * - ค่าภาพส่งไปกับฟอร์มบันทึกด้วย input ซ่อน (state ฝั่งจอ = ค่าล่าสุดที่เลือก/อัปโหลด)
 */
export function HeroPrCardEditor({
  card,
  frame: cardFrame,
  showPrCard,
  showPrCardTablet,
  showPrCardMobile,
  cardBackground,
  previewCard,
  previewControls,
  strings,
}: {
  readonly card: HeroCardInput;
  readonly frame: PrCardFrame;
  readonly showPrCard: boolean;
  readonly showPrCardTablet: boolean;
  readonly showPrCardMobile: boolean;
  readonly cardBackground: HeroCardBackground;
  readonly previewCard: HeroCardContent;
  readonly previewControls: Pick<Messages["hero"]["card"], "close" | "muteToday">;
  readonly strings: Messages["admin"];
}) {
  const { themeConfig } = useAdminSiteTheme();
  /* ค่าภาพ = state ฝั่งจอ (อัปโหลด/เลือกจากคลังแล้วส่งค่าล่าสุดตอนกดบันทึก) */
  const [image, setImage] = useState({
    path: card.imagePath,
    altTh: card.imageAltTh,
    altEn: card.imageAltEn,
    hasWatermark: false,
  });

  /* กรอบภาพ (รอบที่ 208) — เลือกได้ว่า "ยืดหดตามภาพ" หรือกรอบคงที่ · พรีวิวเปลี่ยนตามทันที */
  const [frame, setFrame] = useState<PrCardFrame>(cardFrame);
  const [background, setBackground] = useState<HeroCardBackground>(cardBackground);
  const [naturalPreviewRatio, setNaturalPreviewRatio] = useState(4 / 5);
  const [previewText, setPreviewText] = useState({
    title: card.titleTh.trim() || previewCard.title,
    body: card.bodyTh.trim() || previewCard.body,
    linkLabel: card.linkLabelTh.trim() || previewCard.linkLabel,
  });
  /* ช่องบังคับที่ผู้ใช้ลบข้อความออก — แสดงคำเตือนแทนการทำให้หน้าพัง */
  const [missingRequired, setMissingRequired] = useState({ titleTh: false, bodyTh: false });
  const previewImage = {
    src: image.path.trim() === "" ? previewCard.image.src : image.path,
    alt: image.path.trim() === "" || image.altTh.trim() === "" ? previewCard.image.alt : image.altTh,
  };
  const previewRatio = frameRatioOf(frame) ?? naturalPreviewRatio;
  const backgroundOptions = [
    { value: "auto", label: strings.prCardBackgroundAuto, swatchClass: "site-color-swatch-none" },
    ...themePaletteOptions(themeConfig.siteTheme),
  ];

  const field = "border-line text-fg w-full rounded-md border px-2 py-1 text-sm";

  return (
    <section className="border-line bg-surface flex flex-col gap-3 rounded-xl border p-3">
      <div className="flex flex-col gap-1">
        <p className="text-fg text-sm font-semibold">{strings.prCardTitle}</p>
        <p className="text-fg-muted text-xs">{strings.prCardHint}</p>
      </div>

      {/* ผัง: ภาพ (ซ้าย) · ข้อความ (ขวา) — บนจอเล็กจะเรียงบนลงล่างตามลำดับนี้ */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/*
          ซ้าย: ภาพการ์ด — แสดงแบบ "เห็นเต็มใบ" (contain)
          ⚠️ `ImageDrop` **มีฟอร์มของตัวเอง** (สำหรับอัปโหลด) ⇒ ห้ามวางซ้อนในฟอร์มบันทึก
          (เคสจริง: React ฟ้อง hydration error ว่าแท็กฟอร์มซ้อนกัน แล้วเบราว์เซอร์ตัดฟอร์มชั้นในทิ้ง
          = ปุ่มอัปโหลดพัง) — รูปแบบเดียวกับจอแคมเปญ
          ⚠️ คอมเมนต์นี้ **ห้ามมีตัวอักษรแท็กฟอร์ม** เพราะเทสต์สแกนซอร์สนับความลึกของฟอร์มแบบตรง ๆ
        */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-muted">
            <span>{strings.prCardFieldImage}</span>
            <ImageSpecTooltip slot="prCard" />
          </div>
          <ImageDrop
            strings={strings}
            value={image.path.trim() === "" ? null : image}
            onChange={(patch) => setImage((current) => ({ ...current, ...patch }))}
            label={strings.prCardFieldImage}
            /* กรอบว่างโชว์สัดส่วนโปสเตอร์แนวตั้ง (4:5) · ภาพจริงแสดงเต็มใบ */
            frameAspect={4 / 5}
            frameHint={strings.prCardImageHint}
            previewFit="contain"
            previewAspect={previewAspectOf(frame)}
            showWatermark={false}
          />
        </div>

        {/* ขวา: ข้อความ + ปุ่มบันทึก (ค่าภาพส่งไปกับฟอร์มนี้ด้วย input ซ่อน) */}
        <form action={saveHeroCardAction} className="flex flex-col gap-3">
          <label className="text-fg inline-flex w-fit cursor-pointer items-center gap-2 text-xs">
            <span className="relative inline-flex h-6 w-11">
              <input
                type="checkbox"
                name="showPrCard"
                value="on"
                role="switch"
                defaultChecked={showPrCard}
                className="peer sr-only"
              />
              <span className="absolute inset-0 rounded-full bg-bg-subtle transition-colors peer-checked:bg-brand-red peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-red" />
              <span className="pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-surface transition-transform peer-checked:translate-x-5" />
            </span>
            {strings.prCardVisibility}
          </label>

          <fieldset className="border-line flex flex-col gap-2 rounded-md border p-2">
            <legend className="text-fg-muted px-1 text-[11px]">{strings.prCardResponsiveVisibility}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {[
                {
                  name: "showPrCardTablet",
                  checked: showPrCardTablet,
                  label: strings.prCardVisibilityTablet,
                },
                {
                  name: "showPrCardMobile",
                  checked: showPrCardMobile,
                  label: strings.prCardVisibilityMobile,
                },
              ].map((option) => (
                <label key={option.name} className="text-fg inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    name={option.name}
                    value="on"
                    role="switch"
                    defaultChecked={option.checked}
                    className="accent-brand-red"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-fg-muted flex flex-col gap-1 text-[11px]">
              {strings.prCardFieldTitleTh}
              <input
                type="text"
                name="titleTh"
                required
                maxLength={80}
                defaultValue={card.titleTh}
                aria-invalid={missingRequired.titleTh || undefined}
                onChange={(event) => {
                  /*
                    ⚠️ ต้อง capture ค่าก่อนเรียก setState — ห้ามอ่าน event.currentTarget ใน updater
                    (React เคลียร์ currentTarget หลังจบ event handler → เคยทำให้หน้า admin/hero แตกทันทีที่พิมพ์/ลบ)
                  */
                  const value = event.currentTarget.value;
                  setPreviewText((current) => ({
                    ...current,
                    title: value.trim() || previewCard.title,
                  }));
                  setMissingRequired((current) => ({ ...current, titleTh: value.trim() === "" }));
                }}
                className={field}
              />
              {missingRequired.titleTh ? (
                <span role="alert" className="text-brand-red text-[11px] font-semibold">
                  {strings.prCardRequired}
                </span>
              ) : null}
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px]">
              {strings.prCardFieldTitleEn}
              <input type="text" name="titleEn" maxLength={80} defaultValue={card.titleEn} className={field} />
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px] sm:col-span-2">
              {strings.prCardFieldBodyTh}
              <input
                type="text"
                name="bodyTh"
                required
                maxLength={200}
                defaultValue={card.bodyTh}
                aria-invalid={missingRequired.bodyTh || undefined}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setPreviewText((current) => ({
                    ...current,
                    body: value.trim() || previewCard.body,
                  }));
                  setMissingRequired((current) => ({ ...current, bodyTh: value.trim() === "" }));
                }}
                className={field}
              />
              {missingRequired.bodyTh ? (
                <span role="alert" className="text-brand-red text-[11px] font-semibold">
                  {strings.prCardRequired}
                </span>
              ) : null}
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px] sm:col-span-2">
              {strings.prCardFieldBodyEn}
              <input type="text" name="bodyEn" maxLength={200} defaultValue={card.bodyEn} className={field} />
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px]">
              {strings.prCardFieldLinkLabelTh}
              <input
                type="text"
                name="linkLabelTh"
                maxLength={30}
                defaultValue={card.linkLabelTh}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setPreviewText((current) => ({
                    ...current,
                    linkLabel: value.trim() || previewCard.linkLabel,
                  }));
                }}
                className={field}
              />
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px]">
              {strings.prCardFieldLinkLabelEn}
              <input type="text" name="linkLabelEn" maxLength={30} defaultValue={card.linkLabelEn} className={field} />
            </label>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px] sm:col-span-2">
              {strings.prCardFieldFrame}
              <select
                name="imageFrame"
                value={frame}
                onChange={(event) => setFrame(frameOf(event.target.value))}
                className={field}
              >
                {PR_CARD_FRAMES.map((option) => (
                  <option key={option} value={option}>
                    {strings.prCardFrameLabels[option]}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <ColorSwatchSelect
                id="pr-card-background"
                label={strings.prCardFieldBackground}
                options={backgroundOptions}
                value={background}
                name="cardBackground"
                onChange={(value) => {
                  if (isHeroCardBackground(value)) setBackground(value);
                }}
              />
              <p className="text-fg-muted mt-1 text-[11px]">{strings.prCardBackgroundHint}</p>
            </div>
            <label className="text-fg-muted flex flex-col gap-1 text-[11px] sm:col-span-2">
              {strings.prCardFieldHref}
              <input
                type="text"
                name="href"
                maxLength={300}
                defaultValue={card.href}
                placeholder="/news · https://..."
                className={field}
              />
              <span className="text-fg-muted text-[11px] font-normal">{strings.prCardHrefHint}</span>
            </label>
          </div>

          <input type="hidden" name="imagePath" value={image.path} />
          <input type="hidden" name="imageAltTh" value={image.altTh} />
          <input type="hidden" name="imageAltEn" value={image.altEn} />

          <div className="border-line rounded-lg border p-2">
            <p className="text-fg-muted text-[11px] font-semibold">{strings.prCardPreview}</p>
            <div className="mt-2 flex justify-end">
              <aside
                aria-label={strings.prCardPreview}
                /* ผังเดียวกับการ์ดจริงบนจอใหญ่ (lg): gap-0 + แถวควบคุม mt-3 · เงา/พื้น/ความกว้างเท่ากัน */
                className={`relative flex w-56 flex-col gap-0 rounded-2xl border border-line ${heroCardBackgroundClass(background)} p-3.5 shadow-2xl backdrop-blur-sm`}
              >
                <div className="flex flex-col items-stretch">
                  <span
                    style={{ aspectRatio: `${previewRatio}` }}
                    className="relative block w-full overflow-hidden rounded-xl"
                  >
                    <Image
                      src={previewImage.src}
                      alt={previewImage.alt}
                      fill
                      sizes="208px"
                      className="object-contain"
                      onLoad={(event) => {
                        const { naturalWidth, naturalHeight } = event.currentTarget;
                        if (naturalWidth > 0 && naturalHeight > 0) {
                          setNaturalPreviewRatio(clampAutoRatio(naturalWidth / naturalHeight));
                        }
                      }}
                    />
                  </span>
                  <div className="mt-3 min-w-0">
                    <p className="font-display text-sm leading-snug font-extrabold text-fg">{previewText.title}</p>
                    <p className="mt-1 text-xs leading-snug text-fg-muted">{previewText.body}</p>
                    <span className="mt-1.5 inline-block text-xs font-bold text-link underline underline-offset-4">
                      {previewText.linkLabel}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-2.5">
                  <label className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <input
                      type="checkbox"
                      disabled
                      aria-label={previewControls.muteToday}
                      className="h-3.5 w-3.5 shrink-0 accent-brand-red"
                    />
                    {previewControls.muteToday}
                  </label>
                  <button
                    type="button"
                    disabled
                    aria-label={previewControls.close}
                    className={HERO_CARD_CLOSE_BUTTON_CLASS}
                  >
                    <span aria-hidden="true">✕</span>
                  </button>
                </div>
              </aside>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="bg-brand-red text-on-brand rounded-md px-3 py-1.5 text-xs font-semibold">
              {strings.prCardSave}
            </button>
            <span className="text-fg-muted text-[11px]">{strings.prCardSaveHint}</span>
          </div>
        </form>
      </div>
    </section>
  );
}
