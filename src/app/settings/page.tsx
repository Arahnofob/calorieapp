"use client";

import { RemindersCard } from "@/components/notifications/reminders-card";
import { AchievementsSection } from "@/components/achievements/achievements-section";
import { GuideLinkCard } from "@/components/guide/guide-prompt-card";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SoundToggle } from "@/components/settings/sound-toggle";
import React, { useState } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { PalettePicker } from "@/components/theme/palette-picker";
import { StylePicker } from "@/components/theme/style-picker";
import { BackupPanel } from "@/components/settings/backup-panel";
import { GoalsCalculatorForm } from "@/components/settings/goals-calculator-form";
import { AiHealthStatusCard } from "@/components/settings/ai-health-status-card";
import { CentralDbStatusCard } from "@/components/settings/central-db-status-card";
import { FoodCatalogCard } from "@/components/settings/food-catalog-card";
import { AppleHealthShortcutCard } from "@/components/settings/apple-health-shortcut-card";
import { BurnedCaloriesCard } from "@/components/settings/burned-calories-card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { HouseholdCard } from "@/components/household/household-card";
import {
  PageStagger,
  ScrollReveal,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { triggerHaptic } from "@/lib/motion";
import { Moon, ShieldCheck, Database } from "lucide-react";

type SettingsSectionTab = "targets" | "integrations" | "data";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsSectionTab>("targets");


  return (
    <AppShell>
      <PageStagger className="flex flex-col gap-4 sm:gap-5 px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 pb-8">
        {/* Compact Header matching Dashboard Obsidian Aesthetic */}
        <StaggerItem>
        <header>
          <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-foreground">Settings</h1>
        </header>
        </StaggerItem>

        {/* Mobile & Tablet Segmented Section Switcher (eliminates 3.7x VH vertical scroll) */}
        <StaggerItem className="lg:hidden">
          <SegmentedControl<SettingsSectionTab>
            role="tablist"
            ariaLabel="Settings sections"
            value={activeTab}
            onChange={(next) => {
              triggerHaptic(6);
              setActiveTab(next);
            }}
            className="w-full bg-card border border-border/50 p-1"
            buttonClassName="flex-1 text-xs py-2"
            options={[
              { value: "targets", label: "Targets" },
              { value: "integrations", label: "Sync & AI" },
              { value: "data", label: "Data & Theme" },
            ]}
          />
        </StaggerItem>

        {/* Responsive 12-Column Obsidian Bento Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-start">
          {/* Left Column: Goals & TDEE Calculator */}
          <StaggerItem
            className={`lg:col-span-7 space-y-4 sm:space-y-5 ${
              activeTab === "targets" ? "block" : "hidden lg:block"
            }`}
          >
            <GuideLinkCard />
            <RemindersCard />
            <HouseholdCard />
            <AchievementsSection collapsible />
            <GoalsCalculatorForm />

            {/* Compact Principles Footer Disclosure (replaces two heavy manifesto cards) */}
            <div className="rounded-2xl bg-surface-sub/45 border border-border/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <ShieldCheck
                  className="w-4 h-4 text-foreground/80 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground font-semibold">
                    Adherence-Neutral Analytics:
                  </strong>{" "}
                  Surplus intake stays neutral scientific telemetry—never red alerts.
                </span>
              </div>
              <div className="flex items-start gap-2 flex-1 min-w-0 sm:border-l sm:border-border/50 sm:pl-3">
                <Database
                  className="w-4 h-4 text-foreground/80 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground font-semibold">
                    Offline Storage &amp; Privacy:
                  </strong>{" "}
                  100% stored on-device in IndexedDB with optional cloud sync.
                </span>
              </div>
            </div>
          </StaggerItem>

          {/* Right Column: Appearance, Sync, AI Vision & Backup */}
          <ScrollReveal
            className={`lg:col-span-5 lg:sticky lg:top-[max(1.5rem,env(safe-area-inset-top))] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-5 items-start ${
              activeTab === "targets" ? "hidden lg:grid" : "grid"
            }`}
          >
            {/* Theme Section */}
            <section
              className={`bg-card border border-border/50 rounded-2xl p-4 sm:p-5 space-y-3 md:col-span-2 lg:col-span-1 ${
                activeTab === "data" ? "block" : "hidden lg:block"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full liquid-pill-glass flex items-center justify-center text-foreground shrink-0">
                    <Moon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-foreground tracking-tight">
                      Theme &amp; Appearance
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Colour palette, plus dark, light, or match your phone
                    </p>
                  </div>
                </div>
                <ThemeSwitcher />
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-foreground">Style</h3>
                <StylePicker />
              </div>
              <PalettePicker />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Language</h3>
                  <p className="text-xs text-muted-foreground">App language on this phone</p>
                </div>
                <LanguageSwitcher />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Sounds</h3>
                  <p className="text-xs text-muted-foreground">
                    A soft sound when search fixes a typo
                  </p>
                </div>
                <SoundToggle />
              </div>
            </section>

            {/* Central Database Sync */}
            <div className={activeTab === "integrations" ? "block" : "hidden lg:block"}>
              <CentralDbStatusCard />
            </div>

            {/* AI Vision & OCR Service */}
            <div className={activeTab === "integrations" ? "block" : "hidden lg:block"}>
              <AiHealthStatusCard />
            </div>

            {/* Burned calories from Apple Health (iOS Shortcut) */}
            <div
              className={`md:col-span-2 lg:col-span-1 ${
                activeTab === "integrations" ? "block" : "hidden lg:block"
              }`}
            >
              <BurnedCaloriesCard />
            </div>

            {/* Apple Health iOS Shortcut Bridge */}
            <div
              className={`md:col-span-2 lg:col-span-1 ${
                activeTab === "integrations" ? "block" : "hidden lg:block"
              }`}
            >
              <AppleHealthShortcutCard />
            </div>

            {/* Food Database Catalog, Importer & ODbL Attribution */}
            <div
              className={`md:col-span-2 lg:col-span-1 ${
                activeTab === "data" ? "block" : "hidden lg:block"
              }`}
            >
              <FoodCatalogCard />
            </div>

            {/* Data Backup & Restore */}
            <div
              className={`md:col-span-2 lg:col-span-1 ${
                activeTab === "data" ? "block" : "hidden lg:block"
              }`}
            >
              <BackupPanel />
            </div>
          </ScrollReveal>
        </div>
      </PageStagger>
    </AppShell>
  );
}
