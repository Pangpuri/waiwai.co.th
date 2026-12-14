"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import type { ThemeConfig } from "@/lib/chrome/theme";

type SiteThemeContextValue = {
  readonly themeConfig: ThemeConfig;
  readonly setThemeConfig: (themeConfig: ThemeConfig) => void;
};

const SiteThemeContext = createContext<SiteThemeContextValue | null>(null);

export function SiteThemeProvider({
  initialThemeConfig,
  children,
}: {
  readonly initialThemeConfig: ThemeConfig;
  readonly children: ReactNode;
}) {
  const [themeConfig, setThemeConfig] = useState(initialThemeConfig);

  useEffect(() => {
    document.documentElement.dataset.siteTheme = themeConfig.siteTheme;
  }, [themeConfig.siteTheme]);

  return <SiteThemeContext.Provider value={{ themeConfig, setThemeConfig }}>{children}</SiteThemeContext.Provider>;
}

export function useAdminSiteTheme(): SiteThemeContextValue {
  const context = useContext(SiteThemeContext);
  if (context === null) throw new Error("useAdminSiteTheme must be used within SiteThemeProvider");
  return context;
}
