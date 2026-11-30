"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, UserRound } from "lucide-react";
import {
  getActiveProfile,
  getActiveProfileId,
  getCachedProfiles,
  switchToProfile,
} from "@/lib/household/active-profile";
import type { HouseholdProfile } from "@/lib/household/profiles";

/** Small chip showing who is logged in on this phone, with a switch menu. */
export function ProfileChip() {
  // Rendered only in the browser (after the boot gate), so local storage is safe here.
  const [profiles] = useState<HouseholdProfile[]>(() => getCachedProfiles());
  const [active] = useState<HouseholdProfile | null>(() => getActiveProfile());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  if (!active) return null;
  const activeId = getActiveProfileId();

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="profile-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full liquid-pill-glass text-[11px] font-semibold text-foreground max-w-[9rem]"
      >
        <UserRound className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{active.name}</span>
        {profiles.length > 1 && <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />}
      </button>
      {open && profiles.length > 1 && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-1.5 z-50 min-w-[11rem] surface-elevated-sheet rounded-2xl p-1.5 shadow-lg"
        >
          <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Switch person
          </p>
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                if (profile.id !== activeId) switchToProfile(profile.id);
              }}
              className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm text-foreground hover:bg-surface-sub"
            >
              <span className="truncate">{profile.name}</span>
              {profile.id === activeId && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
