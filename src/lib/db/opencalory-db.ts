import Dexie, { type Table } from 'dexie';
import type {
  FoodItem,
  FoodLogEntry,
  CustomRecipe,
  UserGoals,
  WeightLogEntry,
  PinnedFood,
  SyncTombstone,
  BodyMeasurementEntry,
} from '@/types/nutrition';
import { createCentralSyncMiddleware } from './cloud-sync';
import { getActiveProfileId } from '@/lib/household/active-profile';

/**
 * Each household member gets their own local database so their diary, goals
 * and weight never mix on a shared device. Shared foods and recipes are copied
 * into each database by the central sync.
 */
export function localDbNameForProfile(profileId: string | null): string {
  return profileId ? `openCaloryDB_${profileId}` : 'openCaloryDB';
}

export class OpenCaloryDB extends Dexie {
  foodLogs!: Table<FoodLogEntry, string>;
  foodsCache!: Table<FoodItem, string>;
  customRecipes!: Table<CustomRecipe, string>;
  userGoals!: Table<UserGoals, string>;
  weightLogs!: Table<WeightLogEntry, string>;
  pinnedFoods!: Table<PinnedFood, string>;
  tombstones!: Table<SyncTombstone, string>;
  bodyMeasurements!: Table<BodyMeasurementEntry, string>;

  constructor(name: string = localDbNameForProfile(getActiveProfileId())) {
    super(name);
    this.version(1).stores({
      foodLogs: 'id, date, mealSlot, foodId, createdAt',
      foodsCache: 'id, barcode, source, name, updatedAt',
      customRecipes: 'id, name, createdAt',
      userGoals: 'id, updatedAt',
    });
    this.version(2).stores({
      weightLogs: 'id, date, createdAt, updatedAt',
      pinnedFoods: 'id, kind, pinnedAt',
      tombstones: 'id, tableName, deletedAt',
    });
    this.version(3).stores({
      bodyMeasurements: 'id, date, createdAt, updatedAt',
    });
    this.use(createCentralSyncMiddleware(() => this));
  }
}

export const generateId = (): string => crypto.randomUUID();

export const db = new OpenCaloryDB();
