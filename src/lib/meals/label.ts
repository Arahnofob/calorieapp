import { formatHumanDate } from '@/stores/logger-store';
import { tr } from '@/lib/i18n';
import { MEAL_SLOTS, isMealSlotId } from './meals';

/** Header line for logging sheets, e.g. "Breakfast · Today, Nov 30". */
export function loggingTargetLabel(dateIso: string, mealSlot?: string | null): string {
  const date = formatHumanDate(dateIso);
  if (mealSlot && isMealSlotId(mealSlot)) {
    const meal = MEAL_SLOTS.find((m) => m.id === mealSlot)!;
    return `${tr(meal.label)} · ${date}`;
  }
  return date;
}
