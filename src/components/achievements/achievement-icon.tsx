import React from 'react';
import {
  Barcode,
  Beef,
  CalendarCheck,
  ChefHat,
  Flame,
  Ruler,
  Scale,
  Sparkles,
  Target,
  TrendingDown,
  Trophy,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import type { AchievementIcon as IconName } from '@/lib/achievements/achievements';

const ICONS: Record<IconName, React.ComponentType<{ className?: string }>> = {
  utensils: Utensils,
  flame: Flame,
  calendar: CalendarCheck,
  plate: UtensilsCrossed,
  sparkles: Sparkles,
  barcode: Barcode,
  chef: ChefHat,
  target: Target,
  trophy: Trophy,
  beef: Beef,
  scale: Scale,
  trending: TrendingDown,
  ruler: Ruler,
};

export function AchievementIcon({ name, className }: { name: IconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}
