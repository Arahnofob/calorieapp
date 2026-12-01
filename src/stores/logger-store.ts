import { getLang, tr, uiLocale } from '@/lib/i18n';
import { create } from 'zustand';
import type {
  CustomRecipeIngredient,
  FoodLogEntry,
  MacroNutrients,
  Micronutrients,
  WeightLogEntry,
  BodyMeasurementEntry,
} from '@/types/nutrition';
import type { TransitionDirection } from '@/lib/motion';
import { mealSlotForTime } from '@/lib/meals/meals';

export type LogSheetType =
  | 'ai-scan'
  | 'barcode'
  | 'search'
  | 'quick-add'
  | 'weight'
  | 'measurements'
  | 'meal-ideas';

export interface UndoToastItem {
  id: string;
  message: string;
  onUndo: () => Promise<void> | void;
}

export interface AiDraftItem {
  id: string;
  name: string;
  grams: number;
  per100g: MacroNutrients;
  microsPer100g?: Micronutrients;
  verifiedSource: string | null;
  verifiedFoodId?: string;
}

export interface AiDraft {
  imageDataUrl: string | null;
  /** Optional extra photos (a label, the sauce jar, the bread) sent with the meal photo. */
  extraImages?: string[];
  contextPrompt: string;
  items: AiDraftItem[];
  /** Short name for the whole dish from the AI, used when logging it as one meal. */
  mealName?: string;
  /** Set when updating foods that are already logged: saving replaces them. */
  recheck?: { entryIds: string[]; date: string; mealSlot: string };
}

export interface LoggerState {
  activeDate: string;
  dateDirection: TransitionDirection;
  activeMealSlot: string;
  activeSheet: LogSheetType | null;
  searchInitialQuery: string;
  aiDraft: AiDraft | null;
  editingEntry: FoodLogEntry | null;
  editingWeight: WeightLogEntry | null;
  editingMeasurement: BodyMeasurementEntry | null;
  recipeSeedIngredients: CustomRecipeIngredient[] | null;
  undoToast: UndoToastItem | null;
  isCommandPaletteOpen: boolean;
  syncAuthLocked: boolean;
  openSheet: (sheet: LogSheetType, mealSlot?: string) => void;
  /** The + menu: open/closed, and which meal it logs to (null = by time of day). */
  isDockOpen: boolean;
  dockMealSlot: string | null;
  openDock: (mealSlot?: string | null) => void;
  closeDock: () => void;
  closeSheet: () => void;
  setSearchInitialQuery: (query: string) => void;
  setActiveDate: (date: string) => void;
  setActiveMealSlot: (slot: string) => void;
  setAiDraft: (draft: AiDraft | null) => void;
  /** Opens the AI review with a logged meal's foods, to update them with a photo or note. */
  startAiRecheck: (draft: AiDraft) => void;
  resetDraft: () => void;
  setEditingEntry: (entry: FoodLogEntry | null) => void;
  setEditingWeight: (entry: WeightLogEntry | null) => void;
  /** Opens the measurements sheet, optionally editing an existing entry. */
  openMeasurements: (entry?: BodyMeasurementEntry | null) => void;
  setRecipeSeedIngredients: (ingredients: CustomRecipeIngredient[] | null) => void;
  openRecipeBuilderWithIngredients: (ingredients: CustomRecipeIngredient[]) => void;
  showUndoToast: (item: Omit<UndoToastItem, 'id'>) => void;
  dismissUndoToast: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSyncAuthLocked: (locked: boolean) => void;
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatHumanDate(iso: string): string {
  const parts = (iso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return iso;
  const [y, m, day] = parts;
  const dateObj = new Date(y, m - 1, day);
  const monthName = dateObj.toLocaleDateString(uiLocale(), { month: 'short' });
  // Ukrainian puts the day first ("30 лист."), English the month ("Nov 30").
  const monthDay = getLang() === 'uk' ? `${day} ${monthName}` : `${monthName} ${day}`;
  const todayIso = getTodayIsoDate();
  if (iso === todayIso) {
    return `${tr('Today')}, ${monthDay}`;
  }
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yestIso = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
  if (iso === yestIso) {
    return `${tr('Yesterday')}, ${monthDay}`;
  }
  const dayName = dateObj.toLocaleDateString(uiLocale(), { weekday: 'short' });
  return `${dayName}, ${monthDay}`;
}

export const useLoggerStore = create<LoggerState>((set) => ({
  activeDate: getTodayIsoDate(),
  dateDirection: null,
  activeMealSlot: 'log',
  activeSheet: null,
  searchInitialQuery: '',
  aiDraft: null,
  editingEntry: null,
  editingWeight: null,
  editingMeasurement: null,
  recipeSeedIngredients: null,
  undoToast: null,
  isCommandPaletteOpen: false,
  syncAuthLocked: false,
  openSheet: (sheet, mealSlot) =>
    set((state) => ({
      activeSheet: sheet,
      // Log to the meal that was picked, else to the meal that fits the time of day.
      activeMealSlot:
        mealSlot ??
        state.dockMealSlot ??
        (state.activeMealSlot && state.activeMealSlot !== 'log' ? state.activeMealSlot : mealSlotForTime()),
      dockMealSlot: null,
    })),
  isDockOpen: false,
  dockMealSlot: null,
  openDock: (mealSlot = null) => set({ isDockOpen: true, dockMealSlot: mealSlot }),
  closeDock: () => set({ isDockOpen: false, dockMealSlot: null }),
  closeSheet: () =>
    set((state) => ({
      activeSheet: null,
      // An unsaved update of logged foods is dropped, so it can't replace them later by surprise.
      aiDraft: state.aiDraft?.recheck ? null : state.aiDraft,
      searchInitialQuery: '',
      activeMealSlot: 'log',
      editingWeight: null,
      editingMeasurement: null,
    })),
  setSearchInitialQuery: (query) => set({ searchInitialQuery: query }),
  setActiveDate: (date) =>
    set((state) => ({
      activeDate: date,
      dateDirection:
        date > state.activeDate
          ? 'forward'
          : date < state.activeDate
            ? 'backward'
            : null,
    })),
  setActiveMealSlot: (slot) => set({ activeMealSlot: slot }),
  setAiDraft: (draft) => set({ aiDraft: draft }),
  startAiRecheck: (draft) =>
    set({
      aiDraft: draft,
      activeSheet: 'ai-scan',
      activeMealSlot: draft.recheck?.mealSlot ?? 'log',
      isDockOpen: false,
      dockMealSlot: null,
    }),
  resetDraft: () => set({ aiDraft: null }),
  setEditingEntry: (entry) => set({ editingEntry: entry }),
  setEditingWeight: (entry) => set({ editingWeight: entry }),
  openMeasurements: (entry = null) => set({ activeSheet: 'measurements', editingMeasurement: entry }),
  setRecipeSeedIngredients: (ingredients) =>
    set({ recipeSeedIngredients: ingredients }),
  openRecipeBuilderWithIngredients: (ingredients) =>
    set({ recipeSeedIngredients: ingredients }),
  showUndoToast: (item) =>
    set({
      undoToast: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...item,
      },
    }),
  dismissUndoToast: () => set({ undoToast: null }),
  setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
  setSyncAuthLocked: (locked) => set({ syncAuthLocked: locked }),
}));
