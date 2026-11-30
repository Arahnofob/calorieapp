"use client";

import React, { useState } from "react";
import { LANGUAGES, getLang, setLang, type Lang } from "@/lib/i18n";

/** English / Українська toggle. Switching reloads the app in the new language. */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const [current] = useState<Lang>(() => getLang());
  return (
    <div
      role="radiogroup"
      aria-label="Language"
      data-testid="language-switcher"
      data-no-translate
      className={`inline-flex rounded-full bg-surface-sub border border-border p-1 ${compact ? "text-xs" : "text-sm"}`}
    >
      {LANGUAGES.map((lang) => {
        const active = lang.id === current;
        return (
          <button
            key={lang.id}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`lang-${lang.id}`}
            onClick={() => {
              if (!active) setLang(lang.id);
            }}
            className={`rounded-full px-3 py-1.5 font-semibold transition-colors ${
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
}
