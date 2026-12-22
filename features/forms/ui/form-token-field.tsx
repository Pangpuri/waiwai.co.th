"use client";

import { useEffect, useState } from "react";

type FormTokenKind = "contact" | "newsletter" | "careers";

const TOKEN_REFRESH_MS = 15 * 60 * 1000;

/**
 * Time-trap field for public forms.
 *
 * The public pages are ISR-rendered, so the token is requested fresh from
 * `/api/forms/token` after mount and attached as a hidden `formToken` field.
 * Bots that POST directly without running JS have no valid token.
 */
export function FormTokenField({
  formKind,
  refreshKey,
}: {
  readonly formKind: FormTokenKind;
  /** Changes whenever the form action returns a new state — re-fetch a fresh token. */
  readonly refreshKey?: unknown;
}) {
  const [token, setToken] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/forms/token?form=${encodeURIComponent(formKind)}`, { cache: "no-store" });
        if (!response.ok) return;
        const data: unknown = await response.json();
        if (typeof data !== "object" || data === null || !("token" in data)) return;
        const next = (data as { readonly token?: unknown }).token;
        if (typeof next === "string" && next !== "" && !cancelled) setToken(next);
      } catch {
        /* keep the previous token if refresh fails */
      }
    };

    void load();
    const timer = setInterval(() => void load(), TOKEN_REFRESH_MS);
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [formKind, refreshKey]);

  return <input type="hidden" name="formToken" value={token} autoComplete="off" />;
}
