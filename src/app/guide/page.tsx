'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  ChefHat,
  ChevronRight,
  HeartHandshake,
  House,
  Lightbulb,
  ListChecks,
  Palette,
  Plus,
  Ruler,
  Scale,
  ScanBarcode,
  Search,
  Settings,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/shell/app-shell';
import { PageStagger, StaggerItem } from '@/components/motion/motion-primitives';
import { getLang, type Lang } from '@/lib/i18n';
import { GUIDE_SEEN_KEY, getGuide, type GuideIcon } from '@/lib/guide/content';

const ICONS: Record<GuideIcon, React.ComponentType<{ className?: string }>> = {
  plus: Plus,
  search: Search,
  barcode: ScanBarcode,
  sparkles: Sparkles,
  zap: Zap,
  scale: Scale,
  ruler: Ruler,
  user: UserRound,
  settings: Settings,
  chef: ChefHat,
  chart: BarChart3,
  list: ListChecks,
  home: House,
  palette: Palette,
  heart: HeartHandshake,
};

/** A chip that looks like the real button, so people recognise it on screen. */
function ButtonChip({ icon, label }: { icon?: GuideIcon; label: string }) {
  const Icon = icon ? ICONS[icon] : null;
  if (icon === 'plus' && label === '+') {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full liquid-pill-primary" aria-label="+">
        <Plus className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full liquid-pill-glass text-xs font-semibold text-foreground">
      {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
      {label}
    </span>
  );
}

export default function GuidePage() {
  const [lang] = useState<Lang>(() => getLang());
  const guide = getGuide(lang);

  useEffect(() => {
    try {
      window.localStorage.setItem(GUIDE_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  return (
    <AppShell>
      <PageStagger
        className="flex flex-col gap-5 px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 pb-10 max-w-3xl w-full mx-auto"
        data-no-translate
      >
        <StaggerItem>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-pill-glass text-xs font-semibold text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {lang === 'uk' ? 'Назад' : 'Back'}
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground">{guide.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-prose">{guide.intro}</p>
        </StaggerItem>

        <StaggerItem>
          <nav aria-label={guide.contentsLabel} className="flex flex-wrap gap-2">
            {guide.sections.map((section) => {
              const Icon = ICONS[section.icon];
              return (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-sub border border-border text-xs font-medium text-foreground"
                >
                  <Icon className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  {section.title}
                </a>
              );
            })}
          </nav>
        </StaggerItem>

        {guide.sections.map((section, index) => {
          const Icon = ICONS[section.icon];
          return (
            <StaggerItem key={section.id}>
              <section
                id={section.id}
                data-testid={`guide-${section.id}`}
                className="scroll-mt-6 bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {index + 1} / {guide.sections.length}
                    </span>
                    <h2 className="text-lg font-bold tracking-tight text-foreground">{section.title}</h2>
                  </div>
                </div>
                <p className="text-sm text-foreground">
                  <span className="font-semibold">{guide.whyLabel}: </span>
                  {section.why}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-surface-sub/70 px-3 py-2">
                  <span className="text-xs font-semibold text-muted-foreground mr-1">{guide.whereLabel}:</span>
                  {section.where.map((chip, i) => (
                    <React.Fragment key={`${chip.label}-${i}`}>
                      {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />}
                      <ButtonChip icon={chip.icon} label={chip.label} />
                    </React.Fragment>
                  ))}
                </div>
                <ol className="space-y-2">
                  {section.steps.map((step, i) => (
                    <li key={i} className="flex gap-3 text-sm text-foreground">
                      <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0 mt-px">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
                {section.tip && (
                  <p className="flex gap-2 text-xs text-muted-foreground border-t border-border/50 pt-3">
                    <Lightbulb className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-semibold text-foreground">{guide.tipLabel}: </span>
                      {section.tip}
                    </span>
                  </p>
                )}
              </section>
            </StaggerItem>
          );
        })}
      </PageStagger>
    </AppShell>
  );
}
