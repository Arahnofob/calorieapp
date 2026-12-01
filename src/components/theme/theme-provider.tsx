"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  DEFAULT_PALETTE,
  isPaletteId,
  PALETTE_STORAGE_KEY,
  PALETTES,
  paletteClass,
  type PaletteId,
} from "./palettes";

export type Theme = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: ResolvedTheme;
  palette: PaletteId;
  setPalette: (palette: PaletteId) => void;
}

const STORAGE_KEY = "opencalory-theme";
const DEFAULT_THEME: Theme = "system";

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) {
    return "dark";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === "system") {
    return getSystemTheme();
  }
  return theme;
}

let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;

function applyThemeClass(resolved: ResolvedTheme, animate = false) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const currentIsLight = root.classList.contains("light");
  const currentIsDark = root.classList.contains("dark");
  const changed =
    (resolved === "light" && !currentIsLight) ||
    (resolved === "dark" && !currentIsDark);

  if (animate && changed) {
    root.classList.add("theme-transitioning");
    if (themeTransitionTimer) {
      clearTimeout(themeTransitionTimer);
    }
    themeTransitionTimer = setTimeout(() => {
      root.classList.remove("theme-transitioning");
      themeTransitionTimer = null;
    }, 460);
  }

  root.classList.remove("light", "dark");
  root.classList.add(resolved);

  syncThemeColorMeta(resolved);
}

function readSavedPalette(): PaletteId {
  try {
    const saved = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isPaletteId(saved)) return saved;
  } catch {
    // localStorage unavailable
  }
  return DEFAULT_PALETTE;
}

function applyPaletteClass(palette: PaletteId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const option of PALETTES) {
    const cls = paletteClass(option.id);
    if (cls) root.classList.remove(cls);
  }
  const cls = paletteClass(palette);
  if (cls) root.classList.add(cls);
  syncThemeColorMeta(root.classList.contains("light") ? "light" : "dark");
}

/** Tints the iOS Safari status bar / home-screen app chrome with the palette background. */
function syncThemeColorMeta(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const computed = getComputedStyle(document.documentElement)
    .getPropertyValue("--background")
    .trim();
  const themeColor = computed || (resolved === "light" ? "#f2f4f8" : "#1e2229");
  const existing = document.querySelectorAll('meta[name="theme-color"]');
  if (existing.length > 0) {
    existing.forEach((meta) => {
      meta.setAttribute("content", themeColor);
    });
  } else {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = themeColor;
    document.head.appendChild(meta);
  }
}

export function ThemeProvider({
  children,
  defaultTheme = DEFAULT_THEME,
  storageKey = STORAGE_KEY,
}: {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
}) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  // The palette only drives the <html> class (set pre-paint by the boot script) and
  // the picker, which renders client-side, so reading storage up front is safe.
  const [palette, setPaletteState] = useState<PaletteId>(() =>
    typeof window === "undefined" ? DEFAULT_PALETTE : readSavedPalette()
  );

  useEffect(() => {
    applyPaletteClass(palette);
  }, [palette]);

  const setPalette = (next: PaletteId) => {
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, next);
    } catch {
      // localStorage unavailable
    }
    const root = document.documentElement;
    root.classList.add("theme-transitioning");
    setPaletteState(next);
    setTimeout(() => root.classList.remove("theme-transitioning"), 460);
  };
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    defaultTheme === "light" ? "light" : "dark"
  );

  // Sync saved localStorage theme after mount to prevent SSR/client hydration mismatch
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(storageKey) as Theme | null;
      if (saved && (saved === "dark" || saved === "light" || saved === "system")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate one-time sync with browser-only state
        setThemeState(saved);
        const resolved = resolveTheme(saved);
        setResolvedTheme(resolved);
        applyThemeClass(resolved);
        return;
      }
    } catch {
      // localStorage unavailable
    }
    const resolved = resolveTheme(defaultTheme);
    setResolvedTheme(resolved);
    applyThemeClass(resolved);
  }, [defaultTheme, storageKey]);

  useEffect(() => {
    const resolved = resolveTheme(theme);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate one-time sync with browser-only state
    setResolvedTheme(resolved);
    applyThemeClass(resolved);

    if (theme === "system" && typeof window !== "undefined" && window.matchMedia) {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const handleChange = () => {
        const updated = mediaQuery.matches ? "dark" : "light";
        setResolvedTheme(updated);
        applyThemeClass(updated);
      };

      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener("change", handleChange);
        return () => mediaQuery.removeEventListener("change", handleChange);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
      }
    }
  }, [theme]);

  const setTheme = (newTheme: Theme) => {
    try {
      localStorage.setItem(storageKey, newTheme);
    } catch {
      // localStorage unavailable
    }
    const resolved = resolveTheme(newTheme);
    setThemeState(newTheme);
    setResolvedTheme(resolved);
    applyThemeClass(resolved, true);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme, palette, setPalette }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

export function useOptionalTheme(): ThemeContextType | null {
  return useContext(ThemeContext) ?? null;
}
