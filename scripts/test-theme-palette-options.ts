import assert from "node:assert/strict";
import { test } from "node:test";

import { blockBackgroundChoices } from "@/lib/blocks/style";
import { marketplaceCardToneChoices } from "@/lib/blocks/marketplace-links";
import { footerBackgroundChoices } from "@/lib/chrome/footer";
import { navbarBackgroundChoices, topbarBackgroundChoices } from "@/lib/chrome/navbar";
import {
  SITE_THEMES,
  THEME_PALETTE_SLOTS,
  paletteValueForSelection,
  themeTextColorOptions,
  themePaletteOptions,
} from "@/lib/chrome/theme";
import { pageHeaderBackgroundChoices } from "@/lib/page-copy/model";

const choicesByArea = {
  block: (theme: (typeof SITE_THEMES)[number]["value"]) => blockBackgroundChoices(theme),
  marketplace: (theme: (typeof SITE_THEMES)[number]["value"]) => marketplaceCardToneChoices(theme),
  navbar: (theme: (typeof SITE_THEMES)[number]["value"]) => navbarBackgroundChoices(theme),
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

test("text color choices keep AA contrast on dark, light, and theme surfaces", () => {
  for (const { value: siteTheme } of SITE_THEMES) {
    for (const slot of THEME_PALETTE_SLOTS) {
      assert.ok(
        themeTextColorOptions(siteTheme, slot, "auto").some((option) => option.value === slot),
        `${siteTheme}/${slot} default foreground must meet AA on its own palette surface`,
      );
    }
  }

  const christmasDark = themeTextColorOptions("christmas", "palette-1", "auto");
  assert.deepEqual(christmasDark.map((option) => option.value), ["auto", "palette-1", "palette-3"]);

  const christmasLight = themeTextColorOptions("christmas", "palette-6", "auto");
  assert.deepEqual(christmasLight.map((option) => option.value), ["auto", "palette-2", "palette-4", "palette-5", "palette-6"]);

  const brandDarkModeSurface = themeTextColorOptions("brand", "palette-4", "auto");
  assert.ok(brandDarkModeSurface.some((option) => option.value === "palette-4"), "the light/dark foreground pair must remain readable");
  assert.deepEqual(themeTextColorOptions("forest-gold", "none", "auto").map((option) => option.value), ["auto"]);
});
