import { createClient, type Client, type InStatement } from '@libsql/client';
import {
  BodyMeasurementEntrySchema,
  CentralTablesSyncSchema,
  CustomRecipeSchema,
  FoodItemSchema,
  FoodLogEntrySchema,
  PinnedFoodSchema,
  SyncTombstoneSchema,
  UserGoalsSchema,
  WeightLogEntrySchema,
} from './backup';
import type {
  BodyMeasurementEntry,
  CustomRecipe,
  FoodItem,
  FoodLogEntry,
  PinnedFood,
  SyncTableName,
  SyncTombstone,
  UserGoals,
  WeightLogEntry,
} from '@/types/nutrition';
import {
  DEFAULT_PROFILE_ID,
  PERSONAL_TABLES,
  SHARED_SCOPE,
  SHARED_TABLES,
  scopeForTable,
} from '@/lib/household/profiles';

export type CentralTableName = SyncTableName;
export type ServerDbMode = 'turso-cloud' | 'local-sqlite' | 'vercel-ephemeral';

export const TOMBSTONE_RETENTION_MS = 90 * 86_400_000;

export interface ServerDbStatus {
  configured: boolean;
  mode: ServerDbMode;
  label: string;
}

export interface ShortcutSyncStatus {
  connected: boolean;
  lastSyncedAt: string | null;
}

const SHORTCUT_SYNC_METADATA_KEY = 'shortcut_last_sync_at';

export interface CentralTablesPayload {
  foodLogs: FoodLogEntry[];
  foodsCache: FoodItem[];
  customRecipes: CustomRecipe[];
  userGoals: UserGoals[];
  weightLogs: WeightLogEntry[];
  pinnedFoods: PinnedFood[];
  bodyMeasurements: BodyMeasurementEntry[];
  tombstones: SyncTombstone[];
}

export interface CentralTableCounts {
  foodLogs: number;
  foodsCache: number;
  customRecipes: number;
  userGoals: number;
  weightLogs: number;
  pinnedFoods: number;
  bodyMeasurements?: number;
  tombstones?: number;
}

export interface AllCentralTablesResult {
  tables: CentralTablesPayload;
  counts: CentralTableCounts;
}

export interface TableMutationInput {
  table: CentralTableName;
  op: 'put' | 'delete' | 'clear';
  values?: unknown[];
  keys?: string[];
  deletedAt?: number;
  /** Household profile making the change. Defaults to the first profile. */
  profileId?: string;
}

const SQL_TABLE_MAP: Record<CentralTableName, string> = {
  foodLogs: 'food_logs',
  foodsCache: 'foods_cache',
  customRecipes: 'custom_recipes',
  userGoals: 'user_goals',
  weightLogs: 'weight_logs',
  pinnedFoods: 'pinned_foods',
  bodyMeasurements: 'body_measurements',
};

const DATA_TABLE_NAMES: CentralTableName[] = [
  'foodLogs',
  'foodsCache',
  'customRecipes',
  'userGoals',
  'weightLogs',
  'pinnedFoods',
  'bodyMeasurements',
];

let cachedClient: Client | null = null;
let cachedConfigKey: string | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function resolveConnectionConfig(): {
  url: string;
  authToken?: string;
  status: ServerDbStatus;
} {
  const rawUrl =
    process.env.TURSO_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
  const authToken =
    process.env.TURSO_AUTH_TOKEN?.trim() || process.env.DATABASE_AUTH_TOKEN?.trim();

  if (rawUrl) {
    const isLocal = rawUrl.startsWith('file:') || rawUrl === ':memory:';
    return {
      url: rawUrl,
      authToken: authToken || undefined,
      status: isLocal
        ? {
            configured: true,
            mode: 'local-sqlite',
            label: 'Local SQLite',
          }
        : {
            configured: true,
            mode: 'turso-cloud',
            label: 'Turso Cloud (libSQL)',
          },
    };
  }

  if (process.env.NODE_ENV === 'test') {
    return {
      url: ':memory:',
      status: {
        configured: true,
        mode: 'local-sqlite',
        label: 'Local SQLite (Test Memory)',
      },
    };
  }

  if (process.env.VERCEL === '1') {
    return {
      url: 'file:/tmp/opencalory.db',
      status: {
        configured: false,
        mode: 'vercel-ephemeral',
        label: 'Ephemeral (/tmp) — Set TURSO_DATABASE_URL',
      },
    };
  }

  return {
    url: 'file:./opencalory.db',
    status: {
      configured: true,
      mode: 'local-sqlite',
      label: 'Local SQLite (opencalory.db)',
    },
  };
}

export function getLibsqlClient(): Client {
  const config = resolveConnectionConfig();
  const configKey = `${config.url}|${config.authToken ?? ''}`;

  if (!cachedClient || cachedConfigKey !== configKey) {
    if (cachedClient) {
      cachedClient.close();
    }
    cachedClient = createClient({
      url: config.url,
      authToken: config.authToken,
    });
    cachedConfigKey = configKey;
    schemaReadyPromise = null;
  }

  return cachedClient;
}

export function resetServerDbForTests(): void {
  if (cachedClient) {
    cachedClient.close();
  }
  cachedClient = null;
  cachedConfigKey = null;
  schemaReadyPromise = null;
}

export function getServerDbStatus(): ServerDbStatus {
  return resolveConnectionConfig().status;
}

export async function ensureServerSchema(): Promise<void> {
  const client = getLibsqlClient();
  if (!schemaReadyPromise) {
    schemaReadyPromise = client
      .executeMultiple(`
        -- Every row carries a scope: the owner's profile id for personal data
        -- (diary, goals, weight, pins) or '' for data the household shares.
        CREATE TABLE IF NOT EXISTS food_logs (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          date TEXT NOT NULL,
          meal_slot TEXT NOT NULL,
          food_id TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );
        CREATE INDEX IF NOT EXISTS idx_food_logs_scope_date ON food_logs(scope, date);

        CREATE TABLE IF NOT EXISTS foods_cache (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          barcode TEXT,
          source TEXT NOT NULL,
          name TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );
        CREATE INDEX IF NOT EXISTS idx_foods_cache_barcode ON foods_cache(barcode);

        CREATE TABLE IF NOT EXISTS custom_recipes (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );

        CREATE TABLE IF NOT EXISTS user_goals (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );

        CREATE TABLE IF NOT EXISTS weight_logs (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          date TEXT NOT NULL,
          recorded_at TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );
        CREATE INDEX IF NOT EXISTS idx_weight_logs_scope_date_recorded ON weight_logs(scope, date DESC, recorded_at DESC, created_at DESC);

        CREATE TABLE IF NOT EXISTS pinned_foods (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          kind TEXT NOT NULL,
          ref_id TEXT NOT NULL,
          pinned_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );

        CREATE TABLE IF NOT EXISTS body_measurements (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          date TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );
        CREATE INDEX IF NOT EXISTS idx_body_measurements_scope_date ON body_measurements(scope, date DESC);

        CREATE TABLE IF NOT EXISTS tombstones (
          scope TEXT NOT NULL DEFAULT '',
          id TEXT NOT NULL,
          table_name TEXT NOT NULL,
          record_id TEXT NOT NULL,
          deleted_at INTEGER NOT NULL,
          PRIMARY KEY (scope, id)
        );
        CREATE INDEX IF NOT EXISTS idx_tombstones_table_record ON tombstones(scope, table_name, record_id);
        CREATE INDEX IF NOT EXISTS idx_tombstones_deleted_at ON tombstones(deleted_at);

        CREATE TABLE IF NOT EXISTS server_metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `)
      .catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
  }
  await schemaReadyPromise;
}

function getRecordTimestamp(item: {
  updatedAt?: number;
  createdAt?: number;
  pinnedAt?: number;
}): number {
  return Math.max(item.updatedAt ?? 0, item.createdAt ?? 0, item.pinnedAt ?? 0);
}

function buildPreparedPut(
  table: CentralTableName,
  rawItem: unknown,
  profileId: string
): { id: string; stmt: InStatement } {
  const scope = scopeForTable(table, profileId);
  switch (table) {
    case 'foodLogs': {
      const item = FoodLogEntrySchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO food_logs (scope, id, date, meal_slot, food_id, created_at, data)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            scope,
            item.id,
            item.date,
            item.mealSlot ?? 'log',
            item.foodId,
            item.createdAt,
            JSON.stringify(item),
          ],
        },
      };
    }
    case 'foodsCache': {
      const item = FoodItemSchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO foods_cache (scope, id, barcode, source, name, updated_at, data)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            scope,
            item.id,
            item.barcode ?? null,
            item.source,
            item.name,
            item.updatedAt,
            JSON.stringify(item),
          ],
        },
      };
    }
    case 'customRecipes': {
      const item = CustomRecipeSchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO custom_recipes (scope, id, name, created_at, data)
                VALUES (?, ?, ?, ?, ?)`,
          args: [scope, item.id, item.name, item.createdAt, JSON.stringify(item)],
        },
      };
    }
    case 'userGoals': {
      const item = UserGoalsSchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO user_goals (scope, id, updated_at, data)
                VALUES (?, ?, ?, ?)`,
          args: [scope, item.id, item.updatedAt, JSON.stringify(item)],
        },
      };
    }
    case 'weightLogs': {
      const item = WeightLogEntrySchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO weight_logs (scope, id, date, recorded_at, created_at, updated_at, data)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            scope,
            item.id,
            item.date,
            item.recordedAt,
            item.createdAt,
            item.updatedAt,
            JSON.stringify(item),
          ],
        },
      };
    }
    case 'bodyMeasurements': {
      const item = BodyMeasurementEntrySchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO body_measurements (scope, id, date, created_at, updated_at, data)
                VALUES (?, ?, ?, ?, ?, ?)`,
          args: [scope, item.id, item.date, item.createdAt, item.updatedAt, JSON.stringify(item)],
        },
      };
    }
    case 'pinnedFoods': {
      const item = PinnedFoodSchema.parse(rawItem);
      return {
        id: item.id,
        stmt: {
          sql: `INSERT OR REPLACE INTO pinned_foods (scope, id, kind, ref_id, pinned_at, data)
                VALUES (?, ?, ?, ?, ?, ?)`,
          args: [scope, item.id, item.kind, item.refId, item.pinnedAt, JSON.stringify(item)],
        },
      };
    }
  }
}

function buildTombstoneUpsertStatement(
  tombstone: SyncTombstone,
  profileId: string
): InStatement {
  const normalizedId = `${tombstone.tableName}:${tombstone.recordId}`;
  const scope = scopeForTable(tombstone.tableName, profileId);
  return {
    sql: `INSERT INTO tombstones (scope, id, table_name, record_id, deleted_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(scope, id) DO UPDATE SET
            deleted_at = MAX(tombstones.deleted_at, excluded.deleted_at)`,
    args: [scope, normalizedId, tombstone.tableName, tombstone.recordId, tombstone.deletedAt],
  };
}

function scopeArg(table: CentralTableName, profileId: string): string {
  return scopeForTable(table, profileId);
}

function parseJsonRows<T>(
  rows: Array<Record<string, unknown>>,
  schema: { parse: (v: unknown) => T }
): T[] {
  const results: T[] = [];
  for (const row of rows) {
    const rawData = row.data;
    if (typeof rawData !== 'string') continue;
    const parsedJson = JSON.parse(rawData);
    results.push(schema.parse(parsedJson));
  }
  return results;
}

export async function getAllCentralTables(
  profileId: string = DEFAULT_PROFILE_ID
): Promise<AllCentralTablesResult> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const cutoff = Date.now() - TOMBSTONE_RETENTION_MS;

  const [
    foodLogsRes,
    foodsCacheRes,
    customRecipesRes,
    userGoalsRes,
    weightLogsRes,
    pinnedFoodsRes,
    bodyMeasurementsRes,
    tombstonesRes,
  ] = await Promise.all([
    client.execute({
      sql: 'SELECT data FROM food_logs WHERE scope = ? ORDER BY created_at ASC',
      args: [scopeArg('foodLogs', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM foods_cache WHERE scope = ? ORDER BY updated_at DESC',
      args: [scopeArg('foodsCache', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM custom_recipes WHERE scope = ? ORDER BY created_at ASC',
      args: [scopeArg('customRecipes', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM user_goals WHERE scope = ? ORDER BY updated_at DESC',
      args: [scopeArg('userGoals', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM weight_logs WHERE scope = ? ORDER BY date DESC, recorded_at DESC, created_at DESC',
      args: [scopeArg('weightLogs', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM pinned_foods WHERE scope = ? ORDER BY pinned_at DESC',
      args: [scopeArg('pinnedFoods', profileId)],
    }),
    client.execute({
      sql: 'SELECT data FROM body_measurements WHERE scope = ? ORDER BY date DESC, created_at DESC',
      args: [scopeArg('bodyMeasurements', profileId)],
    }),
    client.execute({
      sql: `SELECT id, table_name, record_id, deleted_at FROM tombstones
            WHERE deleted_at >= ? AND scope IN (?, ?)
            ORDER BY deleted_at DESC`,
      args: [cutoff, profileId, SHARED_SCOPE],
    }),
  ]);

  const foodLogs = parseJsonRows(
    foodLogsRes.rows as Array<Record<string, unknown>>,
    FoodLogEntrySchema
  ) as FoodLogEntry[];
  const foodsCache = parseJsonRows(
    foodsCacheRes.rows as Array<Record<string, unknown>>,
    FoodItemSchema
  ) as FoodItem[];
  const customRecipes = parseJsonRows(
    customRecipesRes.rows as Array<Record<string, unknown>>,
    CustomRecipeSchema
  ) as CustomRecipe[];
  const userGoals = parseJsonRows(
    userGoalsRes.rows as Array<Record<string, unknown>>,
    UserGoalsSchema
  ) as UserGoals[];
  const weightLogs = parseJsonRows(
    weightLogsRes.rows as Array<Record<string, unknown>>,
    WeightLogEntrySchema
  ) as WeightLogEntry[];
  const pinnedFoods = parseJsonRows(
    pinnedFoodsRes.rows as Array<Record<string, unknown>>,
    PinnedFoodSchema
  ) as PinnedFood[];
  const bodyMeasurements = parseJsonRows(
    bodyMeasurementsRes.rows as Array<Record<string, unknown>>,
    BodyMeasurementEntrySchema
  ) as BodyMeasurementEntry[];

  const tombstones: SyncTombstone[] = [];
  for (const row of tombstonesRes.rows as Array<Record<string, unknown>>) {
    if (
      typeof row.id === 'string' &&
      typeof row.table_name === 'string' &&
      typeof row.record_id === 'string'
    ) {
      tombstones.push(
        SyncTombstoneSchema.parse({
          id: row.id,
          tableName: row.table_name,
          recordId: row.record_id,
          deletedAt: Number(row.deleted_at),
        })
      );
    }
  }

  return {
    tables: {
      foodLogs,
      foodsCache,
      customRecipes,
      userGoals,
      weightLogs,
      pinnedFoods,
      bodyMeasurements,
      tombstones,
    },
    counts: {
      foodLogs: foodLogs.length,
      foodsCache: foodsCache.length,
      customRecipes: customRecipes.length,
      userGoals: userGoals.length,
      weightLogs: weightLogs.length,
      pinnedFoods: pinnedFoods.length,
      bodyMeasurements: bodyMeasurements.length,
      tombstones: tombstones.length,
    },
  };
}

export async function getLatestWeightLog(
  date?: string,
  profileId: string = DEFAULT_PROFILE_ID
): Promise<WeightLogEntry | null> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const scope = scopeArg('weightLogs', profileId);
  const res = date
    ? await client.execute({
        sql: 'SELECT data FROM weight_logs WHERE scope = ? AND date = ? ORDER BY recorded_at DESC, created_at DESC LIMIT 1',
        args: [scope, date],
      })
    : await client.execute({
        sql: 'SELECT data FROM weight_logs WHERE scope = ? ORDER BY date DESC, recorded_at DESC, created_at DESC LIMIT 1',
        args: [scope],
      });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row || typeof row.data !== 'string') {
    return null;
  }
  return WeightLogEntrySchema.parse(JSON.parse(row.data));
}

export async function recordShortcutSyncTimestamp(
  isoTimestamp: string = new Date().toISOString()
): Promise<void> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  await client.execute({
    sql: `INSERT INTO server_metadata (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at`,
    args: [SHORTCUT_SYNC_METADATA_KEY, isoTimestamp, Date.now()],
  });
}

export async function getShortcutSyncStatus(): Promise<ShortcutSyncStatus> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const res = await client.execute({
    sql: 'SELECT value FROM server_metadata WHERE key = ? LIMIT 1',
    args: [SHORTCUT_SYNC_METADATA_KEY],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  const lastSyncedAt =
    row && typeof row.value === 'string' && row.value.trim().length > 0
      ? row.value.trim()
      : null;
  return {
    connected: lastSyncedAt !== null,
    lastSyncedAt,
  };
}

export async function applyTableMutation(
  input: TableMutationInput
): Promise<void> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const sqlTable = SQL_TABLE_MAP[input.table];

  if (!sqlTable) {
    throw new Error(`Unsupported table: ${String(input.table)}`);
  }

  const profileId = input.profileId ?? DEFAULT_PROFILE_ID;
  const scope = scopeArg(input.table, profileId);

  if (input.op === 'clear') {
    // Clearing a shared table from one device must not wipe the whole
    // household's foods or recipes, so only personal tables honour 'clear'.
    if (SHARED_TABLES.has(input.table)) return;
    await client.batch(
      [
        { sql: `DELETE FROM ${sqlTable} WHERE scope = ?`, args: [scope] },
        {
          sql: 'DELETE FROM tombstones WHERE table_name = ? AND scope = ?',
          args: [input.table, scope],
        },
      ],
      'write'
    );
    return;
  }

  if (input.op === 'delete') {
    const keys = (input.keys ?? []).filter(
      (k) => typeof k === 'string' && k.length > 0
    );
    if (keys.length === 0) return;

    const deletedAt =
      typeof input.deletedAt === 'number' && Number.isFinite(input.deletedAt)
        ? input.deletedAt
        : Date.now();

    const stmts: InStatement[] = [];
    for (const key of keys) {
      stmts.push({
        sql: `DELETE FROM ${sqlTable} WHERE scope = ? AND id = ?`,
        args: [scope, key],
      });
      stmts.push(
        buildTombstoneUpsertStatement(
          {
            id: `${input.table}:${key}`,
            tableName: input.table,
            recordId: key,
            deletedAt,
          },
          profileId
        )
      );
    }
    await client.batch(stmts, 'write');
    return;
  }

  if (input.op === 'put') {
    const values = input.values ?? [];
    if (values.length === 0) return;

    const stmts: InStatement[] = [];

    if (input.table === 'userGoals') {
      const existingRes = await client.execute({
        sql: 'SELECT id, updated_at FROM user_goals WHERE scope = ?',
        args: [scope],
      });
      const existingMap = new Map<string, number>();
      for (const row of existingRes.rows as Array<Record<string, unknown>>) {
        if (typeof row.id === 'string') {
          existingMap.set(row.id, Number(row.updated_at ?? 0));
        }
      }

      for (const rawItem of values) {
        const parsedGoal = UserGoalsSchema.parse(rawItem);
        const existingUpdatedAt = existingMap.get(parsedGoal.id);
        if (
          existingUpdatedAt !== undefined &&
          existingUpdatedAt > parsedGoal.updatedAt &&
          parsedGoal.updatedAt === 0
        ) {
          continue;
        }
        const prepared = buildPreparedPut('userGoals', parsedGoal, profileId);
        stmts.push(prepared.stmt);
        stmts.push({
          sql: 'DELETE FROM tombstones WHERE scope = ? AND id = ?',
          args: [scope, `userGoals:${prepared.id}`],
        });
      }
    } else {
      for (const rawItem of values) {
        const prepared = buildPreparedPut(input.table, rawItem, profileId);
        stmts.push(prepared.stmt);
        stmts.push({
          sql: 'DELETE FROM tombstones WHERE scope = ? AND id = ?',
          args: [scope, `${input.table}:${prepared.id}`],
        });
      }
    }

    if (stmts.length > 0) {
      await client.batch(stmts, 'write');
    }
    return;
  }

  throw new Error(`Unsupported operation: ${String(input.op)}`);
}

export async function syncCentralTables(
  incomingTables: unknown,
  mode: 'merge' | 'replace',
  profileId: string = DEFAULT_PROFILE_ID
): Promise<AllCentralTablesResult> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const tables = CentralTablesSyncSchema.parse(incomingTables ?? {});
  const cutoff = Date.now() - TOMBSTONE_RETENTION_MS;

  const stmts: InStatement[] = [];

  if (mode === 'replace') {
    // Replace this person's personal data wholesale. Shared tables (foods,
    // recipes) are only upserted so a restore never deletes what the rest of
    // the household added.
    for (const tableName of PERSONAL_TABLES) {
      stmts.push({
        sql: `DELETE FROM ${SQL_TABLE_MAP[tableName]} WHERE scope = ?`,
        args: [profileId],
      });
    }
    stmts.push({ sql: 'DELETE FROM tombstones WHERE scope = ?', args: [profileId] });

    for (const tableName of DATA_TABLE_NAMES) {
      for (const item of tables[tableName]) {
        stmts.push(buildPreparedPut(tableName, item, profileId).stmt);
      }
    }

    const activeTombstones = new Map<string, SyncTombstone>();
    for (const tomb of tables.tombstones) {
      if (tomb.deletedAt < cutoff) continue;
      const key = `${tomb.tableName}:${tomb.recordId}`;
      const prev = activeTombstones.get(key);
      if (!prev || tomb.deletedAt > prev.deletedAt) {
        activeTombstones.set(key, { ...tomb, id: key });
      }
    }
    for (const tomb of activeTombstones.values()) {
      if (SHARED_TABLES.has(tomb.tableName)) continue;
      stmts.push(buildTombstoneUpsertStatement(tomb, profileId));
    }
  } else {
    const existing = await getAllCentralTables(profileId);
    const mergedTombstones = new Map<string, SyncTombstone>();

    for (const tomb of existing.tables.tombstones) {
      if (tomb.deletedAt < cutoff) continue;
      const key = `${tomb.tableName}:${tomb.recordId}`;
      const prev = mergedTombstones.get(key);
      if (!prev || tomb.deletedAt > prev.deletedAt) {
        mergedTombstones.set(key, { ...tomb, id: key });
      }
    }
    for (const tomb of tables.tombstones) {
      if (tomb.deletedAt < cutoff) continue;
      const key = `${tomb.tableName}:${tomb.recordId}`;
      const prev = mergedTombstones.get(key);
      if (!prev || tomb.deletedAt > prev.deletedAt) {
        mergedTombstones.set(key, { ...tomb, id: key });
      }
    }

    const survivingUpdatedAt: Record<
      'userGoals' | 'weightLogs' | 'foodsCache' | 'bodyMeasurements',
      Map<string, number>
    > = {
      userGoals: new Map(),
      weightLogs: new Map(),
      foodsCache: new Map(),
      bodyMeasurements: new Map(),
    };

    for (const tableName of DATA_TABLE_NAMES) {
      const sqlTable = SQL_TABLE_MAP[tableName];
      for (const existingRow of existing.tables[tableName]) {
        const key = `${tableName}:${existingRow.id}`;
        const tomb = mergedTombstones.get(key);
        const rowTs = getRecordTimestamp(existingRow);

        if (tomb && rowTs < tomb.deletedAt) {
          stmts.push({
            sql: `DELETE FROM ${sqlTable} WHERE scope = ? AND id = ?`,
            args: [scopeArg(tableName, profileId), existingRow.id],
          });
          continue;
        }

        if (tomb && rowTs >= tomb.deletedAt) {
          mergedTombstones.delete(key);
        }

        if (
          tableName === 'userGoals' ||
          tableName === 'weightLogs' ||
          tableName === 'foodsCache' ||
          tableName === 'bodyMeasurements'
        ) {
          survivingUpdatedAt[tableName].set(
            existingRow.id,
            (existingRow as { updatedAt: number }).updatedAt
          );
        }
      }
    }

    for (const tableName of DATA_TABLE_NAMES) {
      for (const incomingRow of tables[tableName]) {
        const key = `${tableName}:${incomingRow.id}`;
        const tomb = mergedTombstones.get(key);
        const rowTs = getRecordTimestamp(incomingRow);

        if (tomb && rowTs < tomb.deletedAt) {
          continue;
        }
        if (tomb && rowTs >= tomb.deletedAt) {
          mergedTombstones.delete(key);
        }

        if (tableName === 'userGoals') {
          const existingTs = survivingUpdatedAt.userGoals.get(incomingRow.id);
          const incomingTs = (incomingRow as UserGoals).updatedAt;
          if (existingTs !== undefined && incomingTs <= existingTs) {
            continue;
          }
          survivingUpdatedAt.userGoals.set(incomingRow.id, incomingTs);
        } else if (
          tableName === 'weightLogs' ||
          tableName === 'foodsCache' ||
          tableName === 'bodyMeasurements'
        ) {
          const existingTs = survivingUpdatedAt[tableName].get(incomingRow.id);
          const incomingTs = (incomingRow as { updatedAt: number }).updatedAt;
          if (existingTs !== undefined && incomingTs < existingTs) {
            continue;
          }
          survivingUpdatedAt[tableName].set(incomingRow.id, incomingTs);
        }

        stmts.push(buildPreparedPut(tableName, incomingRow, profileId).stmt);
      }
    }

    stmts.push({
      sql: 'DELETE FROM tombstones WHERE scope IN (?, ?)',
      args: [profileId, SHARED_SCOPE],
    });
    for (const tomb of mergedTombstones.values()) {
      stmts.push(buildTombstoneUpsertStatement(tomb, profileId));
    }
  }

  if (stmts.length > 0) {
    await client.batch(stmts, 'write');
  }

  return getAllCentralTables(profileId);
}

export interface HouseholdDaySnapshot {
  entries: FoodLogEntry[];
  goals: UserGoals | null;
}

/** Read-only view of one household member's diary for a single day. */
export async function getHouseholdDay(
  profileId: string,
  date: string
): Promise<HouseholdDaySnapshot> {
  await ensureServerSchema();
  const client = getLibsqlClient();
  const [entriesRes, goalsRes] = await Promise.all([
    client.execute({
      sql: 'SELECT data FROM food_logs WHERE scope = ? AND date = ? ORDER BY created_at ASC',
      args: [scopeArg('foodLogs', profileId), date],
    }),
    client.execute({
      sql: 'SELECT data FROM user_goals WHERE scope = ? ORDER BY updated_at DESC LIMIT 1',
      args: [scopeArg('userGoals', profileId)],
    }),
  ]);
  const entries = parseJsonRows(
    entriesRes.rows as Array<Record<string, unknown>>,
    FoodLogEntrySchema
  ) as FoodLogEntry[];
  const goals = parseJsonRows(
    goalsRes.rows as Array<Record<string, unknown>>,
    UserGoalsSchema
  ) as UserGoals[];
  return { entries, goals: goals[0] ?? null };
}
