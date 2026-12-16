import assert from "node:assert/strict";
import { test } from "node:test";

import { blockBackgroundChoices } from "@/lib/blocks/style";
import { marketplaceCardToneChoices } from "@/lib/blocks/marketplace-links";
import { footerBackgroundChoices } from "@/lib/chrome/footer";
import {
  navbarBackgroundChoices,
  navbarButtonBackgroundChoices,
  navbarButtonTextColorOptions,
  topbarBackgroundChoices,
} from "@/lib/chrome/navbar";
import {
  SITE_THEMES,
  THEME_PALETTE_SLOTS,
  paletteValueForSelection,
  safeThemeTextColor,
  themeTextColorOptions,
  themeTextColorClass,
  themePaletteOptions,
} from "@/lib/chrome/theme";
import { pageHeaderBackgroundChoices } from "@/lib/page-copy/model";

import { codeOf } from "./source-scan.ts";

const choicesByArea = {
  block: (theme: (typeof SITE_THEMES)[number]["value"]) => blockBackgroundChoices(theme),
  marketplace: (theme: (typeof SITE_THEMES)[number]["value"]) => marketplaceCardToneChoices(theme),
  navbar: (theme: (typeof SITE_THEMES)[number]["value"]) => navbarBackgroundChoices(theme),
  buttonBackground: (theme: (typeof SITE_THEMES)[number]["value"]) => navbarButtonBackgroundChoices(theme),
  buttonText: (theme: (typeof SITE_THEMES)[number]["value"]) => navbarButtonTextColorOptions(theme, "auto"),
  topbar: (theme: (typeof SITE_THEMES)[number]["value"]) => topbarBackgroundChoices(theme),
  footer: (theme: (typeof SITE_THEMES)[number]["value"]) => footerBackgroundChoices(theme),
  pageHeader: (theme: (typeof SITE_THEMES)[number]["value"]) => pageHeaderBackgroundChoices(theme),
};

test("every color picker exposes the selected theme's exact six palette slots", () => {
  for (const { value: siteTheme } of SITE_THEMES) {
    const palette = themePaletteOptions(siteTheme);
    assert.deepEqual(palette.map((option) => option.value), THEME_PALETTE_SLOTS);
    assert.equal(
      topbarBackgroundChoices(siteTheme).find((option) => option.value === "auto")?.swatchClass,
      "site-picked-yellow dark:site-color-ink",
      "auto swatch should match the theme's slot 3 in light mode and ink in dark mode",
    );

    for (const [area, getChoices] of Object.entries(choicesByArea)) {
      const options = getChoices(siteTheme);
      const visiblePalette = options.filter((option) => THEME_PALETTE_SLOTS.includes(option.value as (typeof THEME_PALETTE_SLOTS)[number]));
      assert.deepEqual(
        visiblePalette,
        palette,
        `${area} options should match ${siteTheme}'s palette labels and swatches`,
      );
    }
  }
});

test("special color choices remain available without leaking legacy palette labels", () => {
  const expectedSpecials = {
    block: ["none", "theme"],
    marketplace: ["ink", "theme"],
    navbar: ["ink", "transparent", "theme"],
    buttonBackground: ["ink", "outline"],
    buttonText: ["auto"],
    topbar: ["auto", "ink", "theme"],
    footer: ["ink", "theme"],
    pageHeader: ["ink", "theme", "none"],
  } as const;

  for (const { value: siteTheme } of SITE_THEMES) {
    for (const [area, getChoices] of Object.entries(choicesByArea)) {
      const values = getChoices(siteTheme).map((option) => option.value);
      const specials = values.filter(
        (value) => !THEME_PALETTE_SLOTS.includes(value as (typeof THEME_PALETTE_SLOTS)[number]),
      );
      assert.deepEqual(specials, expectedSpecials[area as keyof typeof expectedSpecials]);
    }
  }
});

test("legacy colors migrate to their intended palette slots", () => {
  assert.equal(paletteValueForSelection("cream", { cream: "palette-4" }), "palette-4");
  assert.equal(paletteValueForSelection("yellow", { yellow: "palette-3" }), "palette-3");
  assert.equal(paletteValueForSelection("ink", {}), "ink");
});

test("text color choices expose and render every color from the selected theme palette", () => {
  for (const { value: siteTheme } of SITE_THEMES) {
    const palette = themePaletteOptions(siteTheme);
    for (const surface of [...THEME_PALETTE_SLOTS, "ink", "theme", "none", null] as const) {
      const options = themeTextColorOptions(siteTheme, surface, "auto");
      assert.deepEqual(options.map((option) => option.value), ["auto", ...THEME_PALETTE_SLOTS]);
      assert.deepEqual(
        options.slice(1).map(({ label }) => label),
        palette.map(({ label }) => label),
        `${siteTheme} labels should match its theme palette`,
      );
      assert.deepEqual(
        options.slice(1).map(({ swatchClass }) => swatchClass),
        palette.map(({ swatchClass }) => swatchClass),
        `${siteTheme} swatches should correspond to the displayed palette colors`,
      );
    }

    for (const slot of THEME_PALETTE_SLOTS) {
      assert.equal(safeThemeTextColor(siteTheme, "palette-1", slot), slot, "surface changes must not clear a chosen color");
      assert.equal(themeTextColorClass(slot), `theme-text-${slot}`);
    }
  }

  const css = codeOf("app/globals.css");
  for (const slot of THEME_PALETTE_SLOTS) {
    assert.ok(
      css.includes(`.theme-text-${slot} { --theme-text-color: var(--theme-${slot}-bg); }`),
      `${slot} text color should use the same palette color as its swatch`,
    );
  }
  for (const { value: siteTheme } of SITE_THEMES) {
    for (const { swatchClass } of themePaletteOptions(siteTheme)) {
      assert.ok(css.includes(`.${swatchClass}`), `${siteTheme} picker swatch class ${swatchClass} must be styled`);
    }
  }
});
