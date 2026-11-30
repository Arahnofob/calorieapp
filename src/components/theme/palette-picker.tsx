"use client";

import React from "react";
import { Check } from "lucide-react";
import { useTheme } from "./theme-provider";
import { PALETTES } from "./palettes";
import { triggerHaptic } from "@/lib/motion";

/** Grid of colour palettes; each card previews the palette in the current light/dark mode. */
export function PalettePicker() {
  const { palette, setPalette, resolvedTheme } = useTheme();

  return (
    <div role="radiogroup" aria-label="Colour palette" className="grid grid-cols-2 gap-2" data-testid="palette-picker">
      {PALETTES.map((option) => {
        const [bg, card, primary, accent] = resolvedTheme === "light" ? option.light : option.dark;
        const selected = option.id === palette;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`palette-${option.id}`}
            onClick={() => {
              triggerHaptic(6);
              setPalette(option.id);
            }}
            className={`relative text-left rounded-2xl p-2 border transition-colors ${
              selected ? "border-primary ring-2 ring-primary/40" : "border-border/60"
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-14 rounded-xl overflow-hidden border border-black/5"
              style={{ background: bg }}
            >
              <span className="m-1.5 flex-1 rounded-lg flex items-end gap-1 p-1.5" style={{ background: card }}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: primary }} />
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: accent }} />
                <span className="ml-auto h-4 w-8 rounded-full" style={{ background: primary }} />
              </span>
            </span>
            <span className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
              <span className="text-xs font-semibold text-foreground">{option.name}</span>
              {selected && <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />}
            </span>
            <span className="block px-0.5 text-[10px] leading-snug text-muted-foreground line-clamp-2">
              {option.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}
