"use client";

import React, { useState } from "react";
import { Users } from "lucide-react";
import {
  getActiveProfileId,
  getCachedProfiles,
  switchToProfile,
} from "@/lib/household/active-profile";
import type { HouseholdProfile } from "@/lib/household/profiles";

/** Settings card: who is using this phone, and a quick way to switch. */
export function HouseholdCard() {
  // Rendered only in the browser (after the boot gate), so local storage is safe here.
  const [profiles] = useState<HouseholdProfile[]>(() => getCachedProfiles());
  const [activeId] = useState<string | null>(() => getActiveProfileId());

  if (profiles.length === 0) return null;

  return (
    <section
      data-testid="household-card"
      className="bg-card border border-border/50 rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl liquid-pill-glass flex items-center justify-center text-foreground shrink-0">
          <Users className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground tracking-tight">Household</h2>
          <p className="text-[11px] text-muted-foreground">
            Diary, goals and weight are personal. Custom foods and recipes are shared.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {profiles.map((profile) => {
          const isActive = profile.id === activeId;
          return (
            <button
              key={profile.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                if (!isActive) switchToProfile(profile.id);
              }}
              className={`rounded-xl px-3 py-2.5 text-sm font-semibold truncate border transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-surface-sub text-foreground border-border/60"
              }`}
            >
              {profile.name}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Change the names with the <code>HOUSEHOLD_MEMBERS</code> setting in Vercel.
      </p>
    </section>
  );
}
