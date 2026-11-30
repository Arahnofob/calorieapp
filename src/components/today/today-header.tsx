'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown, UserRound } from 'lucide-react';
import { DatePickerPopover } from '@/components/log/date-picker-popover';
import { getActiveProfile } from '@/lib/household/active-profile';
import { addDaysIso } from '@/lib/measurements/measurements';
import { tr, uiLocale } from '@/lib/i18n';

function dayTitle(iso: string, todayIso: string): string {
  if (iso === todayIso) return tr('Today');
  if (iso === addDaysIso(todayIso, -1)) return tr('Yesterday');
  if (iso === addDaysIso(todayIso, 1)) return tr('Tomorrow');
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Today ▾" (opens a calendar) and the profile button (opens Settings). */
export function TodayHeader({
  activeDate,
  todayIso,
  onSelectDate,
}: {
  activeDate: string;
  todayIso: string;
  onSelectDate: (iso: string) => void;
}) {
  const profile = getActiveProfile();
  return (
    <header className="flex items-center justify-between gap-3">
      <DatePickerPopover
        activeDate={activeDate}
        onSelectDate={onSelectDate}
        align="left"
        trigger={
          <button type="button" data-testid="today-title" className="inline-flex items-center gap-2 min-w-0">
            <h1 className="text-[32px] leading-none font-bold tracking-tight text-foreground truncate">
              {dayTitle(activeDate, todayIso)}
            </h1>
            <ChevronDown className="w-6 h-6 text-foreground shrink-0 stroke-[2.5]" aria-hidden="true" />
          </button>
        }
      />
      <Link
        href="/settings"
        aria-label={tr('Settings')}
        data-testid="profile-button"
        className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center text-foreground shrink-0"
        style={{ boxShadow: 'var(--shadow-flat)' }}
      >
        {profile ? (
          <span className="text-base font-bold">{profile.name.slice(0, 1).toUpperCase()}</span>
        ) : (
          <UserRound className="w-6 h-6" aria-hidden="true" />
        )}
      </Link>
    </header>
  );
}
