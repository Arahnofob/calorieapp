"use client";

import { getLang, tr, uiLocale } from '@/lib/i18n';
import React, { useEffect, useState } from "react";
import { ChevronDown, HeartHandshake } from "lucide-react";
import { aggregateDailySummary } from "@/lib/nutrition/daily-summary";
import { DEFAULT_RDA_MICROS, resolveGoalsForDate } from "@/lib/nutrition/goals";
import { getActiveProfileId, getCachedProfiles } from "@/lib/household/active-profile";
import type { HouseholdProfile } from "@/lib/household/profiles";
import type { FoodLogEntry, UserGoals } from "@/types/nutrition";

interface PartnerDay {
  profile: HouseholdProfile;
  entries: FoodLogEntry[];
  goals: UserGoals | null;
}

const FALLBACK_GOALS: UserGoals = {
  id: "active",
  dailyCalories: 2000,
  proteinG: 150,
  carbsG: 200,
  fatG: 65,
  fiberG: 30,
  micronutrientTargets: { ...DEFAULT_RDA_MICROS },
  mealSlots: [],
  weightUnit: "kg",
  updatedAt: 0,
};

async function fetchPartnerDay(
  profile: HouseholdProfile,
  date: string,
  signal: AbortSignal
): Promise<PartnerDay | null> {
  try {
    const params = new URLSearchParams({ profile: profile.id, date });
    const res = await fetch(`/api/household/day?${params}`, { cache: "no-store", signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { entries?: FoodLogEntry[]; goals?: UserGoals | null };
    return { profile, entries: data.entries ?? [], goals: data.goals ?? null };
  } catch {
    return null;
  }
}

/** Read-only summary of the other household member(s) for the selected day. */
export function PartnerDayCard({ date }: { date: string }) {
  const [days, setDays] = useState<PartnerDay[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const activeId = getActiveProfileId();
    const others = getCachedProfiles().filter((p) => p.id !== activeId);
    if (others.length === 0) return;

    const controller = new AbortController();
    const load = () =>
      void Promise.all(others.map((p) => fetchPartnerDay(p, date, controller.signal))).then(
        (results) => {
          if (!controller.signal.aborted) {
            setDays(results.filter((r): r is PartnerDay => r !== null));
          }
        }
      );
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [date]);

  if (days.length === 0) return null;

  return (
    <section aria-label="Household" className="space-y-2" data-testid="partner-day-card">
      {days.map(({ profile, entries, goals }) => {
        const summary = aggregateDailySummary(
          entries,
          resolveGoalsForDate(goals ?? FALLBACK_GOALS, date)
        );
        const isOpen = expanded === profile.id;
        const consumed = Math.round(summary.calories.consumed);
        const target = Math.round(summary.calories.target);
        return (
          <div key={profile.id} className="bg-card border border-border rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setExpanded(isOpen ? null : profile.id)}
              aria-expanded={isOpen}
              className="w-full flex items-center gap-3 p-3.5 text-left"
            >
              <span className="w-9 h-9 rounded-full liquid-pill-glass flex items-center justify-center text-foreground shrink-0">
                <HeartHandshake className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-foreground truncate">
                  {getLang() === "uk" ? `День: ${profile.name}` : `${profile.name}'s day`}
                </span>
                <span className="block text-[11px] text-muted-foreground tabular-nums">
                  {consumed.toLocaleString(uiLocale())} / {target.toLocaleString(uiLocale())} kcal ·{" "}
                  <span className="text-[var(--macro-protein)]">{Math.round(summary.protein.consumed)}P</span>{" "}
                  <span className="text-[var(--macro-carbs)]">{Math.round(summary.carbs.consumed)}C</span>{" "}
                  <span className="text-[var(--macro-fat)]">{Math.round(summary.fat.consumed)}F</span>
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <ul className="border-t border-border/40 bg-surface-sub/35 px-4 py-2.5 space-y-1.5 text-xs">
                {entries.length === 0 && (
                  <li className="text-muted-foreground">{tr("Nothing logged yet.")}</li>
                )}
                {entries.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3">
                    <span className="truncate text-foreground">{entry.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {Math.round(entry.nutritionSnapshot?.calories ?? 0)} kcal
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
