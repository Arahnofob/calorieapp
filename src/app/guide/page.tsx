'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  ChefHat,
  House,
  BookOpenText,
  Lightbulb,
  Plus,
  Ruler,
  Scale,
  ScanBarcode,
  Search,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/shell/app-shell';
import { CaloriesCard } from '@/components/today/calories-card';
import { MacrosCard } from '@/components/today/macros-card';
import { MealCard } from '@/components/today/meal-card';
import { WeekStrip } from '@/components/today/week-strip';
import { getLang, tr, type Lang } from '@/lib/i18n';
import { GUIDE_SEEN_KEY, getGuide, type GuideVisual } from '@/lib/guide/content';
import type { FoodLogEntry } from '@/types/nutrition';

const SAMPLE_DAY = '2026-11-30';

function sampleEntry(name: string, kcal: number, amount: number, unit: string): FoodLogEntry {
  return {
    id: name,
    date: SAMPLE_DAY,
    mealSlot: 'breakfast',
    foodId: name,
    name,
    source: 'staple',
    amount,
    unit,
    nutritionSnapshot: { calories: kcal, protein: 10, carbs: 30, fat: 8, fiber: 3, micros: {} },
    createdAt: 0,
  };
}

function Option({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface-sub px-3.5 py-3">
      <span className="w-9 h-9 rounded-xl bg-primary/12 text-primary flex items-center justify-center">
        <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
      </span>
      <span className="text-sm font-semibold text-foreground">{label}</span>
    </div>
  );
}

/** A non-interactive copy of the real screen part each step talks about. */
function Visual({ id, lang }: { id: GuideVisual; lang: Lang }) {
  switch (id) {
    case 'calories':
      return <CaloriesCard consumed={1190} target={2000} />;
    case 'macros':
      return (
        <MacrosCard
          carbs={{ consumed: 80, target: 200 }}
          fat={{ consumed: 23, target: 65 }}
          protein={{ consumed: 56, target: 150 }}
        />
      );
    case 'meals':
      return (
        <MealCard
          slot="breakfast"
          label="Breakfast"
          entries={
            lang === 'uk'
              ? [sampleEntry('Вівсянка з ягодами', 320, 250, 'г'), sampleEntry('Кава з молоком', 60, 1, 'чашка')]
              : [sampleEntry('Oatmeal with berries', 320, 250, 'g'), sampleEntry('Coffee with milk', 60, 1, 'cup')]
          }
          onLog={() => {}}
          onEdit={() => {}}
        />
      );
    case 'plus':
      return (
        <div className="bg-card border border-border rounded-3xl p-4 space-y-3">
          <div className="flex justify-end">
            <span className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Plus className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Option icon={Sparkles} label={tr('AI Meal Scan')} />
            <Option icon={ScanBarcode} label={tr('Barcode Scan')} />
            <Option icon={Search} label={tr('Quick Search')} />
            <Option icon={Zap} label={tr('Quick Add Macros')} />
          </div>
        </div>
      );
    case 'ai':
      return (
        <div className="bg-card border border-border rounded-3xl p-4 space-y-3">
          <div className="h-28 rounded-2xl bg-surface-sub flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
            <Camera className="w-7 h-7" aria-hidden="true" />
            <span className="text-xs font-semibold">{tr('Take Photo')}</span>
          </div>
          <div className="rounded-2xl border border-border px-3.5 py-2.5 text-sm text-foreground">
            {lang === 'uk' ? 'Пів порції, смажене на олії' : 'Half portion, fried in oil'}
          </div>
          <div className="rounded-full bg-primary text-primary-foreground text-center text-sm font-semibold py-2.5">
            {tr('Analyze Meal')}
          </div>
        </div>
      );
    case 'barcode':
      return (
        <div className="bg-card border border-border rounded-3xl p-4">
          <div className="relative h-32 rounded-2xl bg-foreground/90 flex items-center justify-center overflow-hidden">
            <div className="flex items-end gap-[3px] h-14" aria-hidden="true">
              {[3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 3, 1, 2, 1, 3, 1, 2].map((w, i) => (
                <span key={i} className="bg-background h-full" style={{ width: `${w * 2}px` }} />
              ))}
            </div>
            <span className="absolute inset-x-6 top-1/2 h-0.5 bg-primary" aria-hidden="true" />
          </div>
          <p className="mt-3 text-center text-xs font-semibold text-muted-foreground">{tr('Point camera at a barcode')}</p>
        </div>
      );
    case 'week':
      return (
        <div className="bg-card border border-border rounded-3xl px-3 py-4">
          <WeekStrip
            activeDate={SAMPLE_DAY}
            todayIso={SAMPLE_DAY}
            caloriesByDate={new Map([['2026-11-29', 1900], ['2026-11-30', 1190]])}
            targetForDate={() => 2000}
            streak={2}
            onSelect={() => {}}
          />
        </div>
      );
    case 'progress':
      return (
        <div className="bg-card border border-border rounded-3xl p-4 space-y-3">
          <div className="flex items-center rounded-full bg-surface-sub p-1.5">
            {[
              { icon: House, label: tr('Today') },
              { icon: BookOpenText, label: tr('Diary') },
              { icon: TrendingUp, label: tr('Progress'), active: true },
              { icon: ChefHat, label: tr('Recipes') },
            ].map(({ icon: Icon, label, active }) => (
              <span
                key={label}
                className={`flex-1 flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] ${
                  active ? 'bg-card font-semibold text-foreground' : 'text-muted-foreground'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Option icon={Scale} label={tr('Log Weigh-In')} />
            <Option icon={Ruler} label={tr('Log measurements')} />
          </div>
        </div>
      );
    case 'profile':
      return (
        <div className="bg-card border border-border rounded-3xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-2xl font-bold text-foreground">{tr('Today')}</span>
          <span className="w-11 h-11 rounded-full bg-surface-sub ring-2 ring-primary flex items-center justify-center text-base font-bold text-foreground">
            A
          </span>
        </div>
      );
  }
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
      <div className="flex flex-col gap-6 px-4 sm:px-6 pt-4 sm:pt-6 pb-8 max-w-2xl w-full mx-auto" data-no-translate>
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border text-xs font-semibold text-foreground"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {lang === 'uk' ? 'Назад' : 'Back'}
          </Link>
          <h1 className="mt-4 text-[30px] leading-tight font-bold tracking-tight text-foreground">{guide.title}</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">{guide.intro}</p>
        </div>

        <ol className="space-y-7">
          {guide.steps.map((step, index) => (
            <li key={step.id} id={step.id} data-testid={`guide-${step.id}`} className="scroll-mt-6">
              <div className="flex items-start gap-3 mb-3">
                <span className="w-8 h-8 rounded-full bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center shrink-0">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight text-foreground">{step.title}</h2>
                  <p className="mt-0.5 text-[15px] leading-relaxed text-foreground/85">{step.text}</p>
                </div>
              </div>
              <div className="pointer-events-none select-none" aria-hidden="true">
                <Visual id={step.id} lang={lang} />
              </div>
              {step.tip && (
                <p className="mt-3 flex gap-2 text-sm text-muted-foreground">
                  <Lightbulb className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <span className="font-semibold text-foreground">{guide.tipLabel}: </span>
                    {step.tip}
                  </span>
                </p>
              )}
            </li>
          ))}
        </ol>

        <Link
          href="/"
          className="self-center px-8 py-3 rounded-full bg-primary text-primary-foreground font-semibold"
        >
          {guide.done}
        </Link>
      </div>
    </AppShell>
  );
}
