import { z } from 'zod';

const MICRONUTRIENT_KEYS = [
  'sodiumMg',
  'potassiumMg',
  'calciumMg',
  'ironMg',
  'magnesiumMg',
  'zincMg',
  'vitaminAMcg',
  'vitaminCMg',
  'vitaminDMcg',
  'vitaminB6Mg',
  'vitaminB12Mcg',
  'folateMcg',
  'sugarG',
  'addedSugarG',
  'saturatedFatG',
  'cholesterolMg',
  'caffeineMg',
  'alcoholG',
] as const;

function coerceFiniteNumberInput(val: unknown): unknown {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return val;
}

const positiveNumber = z.preprocess(coerceFiniteNumberInput, z.number().positive());
const nonNegativeNumber = z.preprocess(coerceFiniteNumberInput, z.number().nonnegative());

const defaultZeroNonNegativeNumber = z.preprocess(
  (val) => {
    const coerced = coerceFiniteNumberInput(val);
    return coerced === null || coerced === undefined ? 0 : coerced;
  },
  z.number().nonnegative()
);

const optionalNonNegativeNumber = z.preprocess(
  (val) => {
    const coerced = coerceFiniteNumberInput(val);
    return coerced === null || coerced === undefined ? undefined : coerced;
  },
  z.number().nonnegative().optional()
);

const optionalTrimmedString = z.preprocess((val) => {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return val;
}, z.string().optional());

function normalizeServingUnit(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  const cleaned = val.trim().toLowerCase();
  if (cleaned === 'g' || cleaned === 'gram' || cleaned === 'grams') return 'g';
  if (cleaned === 'ml' || cleaned === 'milliliter' || cleaned === 'milliliters') return 'ml';
  if (cleaned === 'serving' || cleaned === 'servings') return 'serving';
  return cleaned;
}

function normalizeMealItemInput(val: unknown): unknown {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    return val;
  }
  const item = val as Record<string, unknown>;
  const liftedMicros: Record<string, unknown> = {};
  let hasLifted = false;

  const liftFromObject = (source: unknown) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      return;
    }
    const obj = source as Record<string, unknown>;
    for (const key of MICRONUTRIENT_KEYS) {
      if (obj[key] !== undefined && obj[key] !== null) {
        liftedMicros[key] = obj[key];
        hasLifted = true;
      }
    }
  };

  // Lift from top-level item keys, per100g, and common alias objects
  liftFromObject(item);
  liftFromObject(item.per100g);
  liftFromObject(item.micronutrients);
  liftFromObject(item.micros);
  liftFromObject(item.micronutrientsPer100g);

  if (!hasLifted) {
    return val;
  }

  const existingMicros =
    item.microsPer100g &&
    typeof item.microsPer100g === 'object' &&
    !Array.isArray(item.microsPer100g)
      ? (item.microsPer100g as Record<string, unknown>)
      : {};

  return {
    ...item,
    microsPer100g: {
      ...liftedMicros,
      ...existingMicros,
    },
  };
}

export const AiMacroNutrientsSchema = z.object({
  calories: nonNegativeNumber,
  protein: nonNegativeNumber,
  carbs: nonNegativeNumber,
  fat: nonNegativeNumber,
  fiber: defaultZeroNonNegativeNumber,
});

export const AiMicronutrientsSchema = z.object({
  sodiumMg: optionalNonNegativeNumber,
  potassiumMg: optionalNonNegativeNumber,
  calciumMg: optionalNonNegativeNumber,
  ironMg: optionalNonNegativeNumber,
  magnesiumMg: optionalNonNegativeNumber,
  zincMg: optionalNonNegativeNumber,
  vitaminAMcg: optionalNonNegativeNumber,
  vitaminCMg: optionalNonNegativeNumber,
  vitaminDMcg: optionalNonNegativeNumber,
  vitaminB6Mg: optionalNonNegativeNumber,
  vitaminB12Mcg: optionalNonNegativeNumber,
  folateMcg: optionalNonNegativeNumber,
  sugarG: optionalNonNegativeNumber,
  addedSugarG: optionalNonNegativeNumber,
  saturatedFatG: optionalNonNegativeNumber,
  cholesterolMg: optionalNonNegativeNumber,
  caffeineMg: optionalNonNegativeNumber,
  alcoholG: optionalNonNegativeNumber,
});

export const AiMealItemSchema = z.preprocess(
  normalizeMealItemInput,
  z.object({
    name: z.string().trim().min(1),
    grams: positiveNumber,
    per100g: AiMacroNutrientsSchema,
    microsPer100g: AiMicronutrientsSchema.nullable()
      .optional()
      .transform((v) => v ?? undefined),
  })
);

export const AiMealScanResponseSchema = z.preprocess(
  (val) => (Array.isArray(val) ? { items: val } : val),
  z.object({
    /** Short name for the whole dish, used when logging it as one meal. */
    mealName: optionalTrimmedString,
    items: z.array(AiMealItemSchema).min(1),
  })
);

/** A recipe read from a web page: title, servings and its ingredients with nutrition. */
export const AiRecipeImportSchema = z.object({
  title: optionalTrimmedString,
  servings: z.preprocess((v) => {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.round(n) : undefined;
  }, z.number().int().min(1).max(100).optional()),
  items: z.array(AiMealItemSchema),
});

export const AiMealIdeaSchema = z.object({
  title: z.string().trim().min(1),
  prepMinutes: optionalNonNegativeNumber,
  summary: optionalTrimmedString,
  items: z.array(AiMealItemSchema).min(1),
});

export const AiMealIdeasResponseSchema = z.preprocess(
  (val) => (Array.isArray(val) ? { ideas: val } : val),
  z.object({
    ideas: z.array(AiMealIdeaSchema).min(1).max(6),
  })
);

export const AiLabelOcrResponseSchema = z.preprocess(
  (val) => (Array.isArray(val) && val.length === 1 ? val[0] : val),
  z.object({
    name: optionalTrimmedString,
    brand: optionalTrimmedString,
    servingSize: positiveNumber,
    servingUnit: z.preprocess(normalizeServingUnit, z.enum(['g', 'ml', 'serving'])),
    servingWeightGrams: optionalNonNegativeNumber,
    calories: nonNegativeNumber,
    protein: defaultZeroNonNegativeNumber,
    carbs: defaultZeroNonNegativeNumber,
    fat: defaultZeroNonNegativeNumber,
    fiber: optionalNonNegativeNumber,
    sodiumMg: optionalNonNegativeNumber,
    potassiumMg: optionalNonNegativeNumber,
    calciumMg: optionalNonNegativeNumber,
    ironMg: optionalNonNegativeNumber,
    vitaminCMg: optionalNonNegativeNumber,
    sugarG: optionalNonNegativeNumber,
    addedSugarG: optionalNonNegativeNumber,
    saturatedFatG: optionalNonNegativeNumber,
    cholesterolMg: optionalNonNegativeNumber,
    caffeineMg: optionalNonNegativeNumber,
    alcoholG: optionalNonNegativeNumber,
  })
);

export type AiMacroNutrients = z.infer<typeof AiMacroNutrientsSchema>;
export type AiMealItem = z.infer<typeof AiMealItemSchema>;
export type AiMealScanResponse = z.infer<typeof AiMealScanResponseSchema>;
export type AiMealIdea = z.infer<typeof AiMealIdeaSchema>;
export type AiMealIdeasResponse = z.infer<typeof AiMealIdeasResponseSchema>;
export type AiLabelOcrResponse = z.infer<typeof AiLabelOcrResponseSchema>;

/**
 * Strips markdown code fences, parses JSON, and strictly validates against a Zod schema.
 * Handles commentary/text both outside and inside code fences by finding outer JSON delimiters.
 */
export function parseAiJsonResponse<T>(rawText: string, schema: z.ZodType<T>): T {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('AI response is empty or not a string');
  }

  let text = rawText.trim();

  // Strip markdown code fences if present (e.g. ```json ... ``` or ``` ... ```)
  const codeFenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeFenceMatch) {
    text = codeFenceMatch[1].trim();
  }

  // Find outer JSON delimiters ({...} or [...]) to strip any commentary before/after inside or outside fences
  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  let startIdx = -1;
  let endIdx = -1;

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    startIdx = firstBrace;
    endIdx = text.lastIndexOf('}');
  } else if (firstBracket !== -1) {
    startIdx = firstBracket;
    endIdx = text.lastIndexOf(']');
  }

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    text = text.slice(startIdx, endIdx + 1).trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    console.error('AI response was not valid JSON:', err instanceof Error ? err.message : err);
    throw new Error(AI_UNREADABLE_MESSAGE);
  }

  const result = schema.safeParse(microListsToObjects(parsed));
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join(', ');
    console.error('AI response failed schema validation:', issues);
    throw new Error(AI_UNREADABLE_MESSAGE);
  }

  return result.data;
}


/** Shown when an AI answer can't be used (instead of a technical parse error). */
export const AI_UNREADABLE_MESSAGE = 'The AI answer came back incomplete. Please try again.';

/**
 * Structured-output schemas sent to Claude: the reply is then guaranteed to be
 * valid JSON of this shape. Vitamins and minerals come as a list of
 * {nutrient, per100g} pairs (only the ones the food has), which keeps the
 * schema free of optional fields; microListsToObjects turns them back into
 * the microsPer100g objects the app uses.
 */
const NUMBER = { type: 'number' } as const;

const MEAL_ITEM_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'grams', 'per100g', 'micros'],
  properties: {
    name: { type: 'string' },
    grams: NUMBER,
    per100g: {
      type: 'object',
      additionalProperties: false,
      required: ['calories', 'protein', 'carbs', 'fat', 'fiber'],
      properties: { calories: NUMBER, protein: NUMBER, carbs: NUMBER, fat: NUMBER, fiber: NUMBER },
    },
    micros: {
      type: 'array',
      description: 'Vitamins, minerals and extended nutrients per 100 g; leave out zeros.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['nutrient', 'per100g'],
        properties: {
          nutrient: { type: 'string', enum: [...MICRONUTRIENT_KEYS] },
          per100g: NUMBER,
        },
      },
    },
  },
} as const;

const ITEMS_ARRAY = { type: 'array', items: MEAL_ITEM_JSON_SCHEMA } as const;

export const MEAL_SCAN_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['mealName', 'items'],
  properties: { mealName: { type: 'string' }, items: ITEMS_ARRAY },
};

export const MEAL_ITEMS_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: { items: ITEMS_ARRAY },
};

export const RECIPE_IMPORT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'servings', 'items'],
  properties: { title: { type: 'string' }, servings: { type: 'integer' }, items: ITEMS_ARRAY },
};

export const MEAL_IDEAS_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['ideas'],
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'prepMinutes', 'summary', 'items'],
        properties: { title: { type: 'string' }, prepMinutes: { type: 'integer' }, summary: { type: 'string' }, items: ITEMS_ARRAY },
      },
    },
  },
};

const LABEL_EXTRA_FIELDS = [
  'servingWeightGrams', 'fiber', 'sodiumMg', 'potassiumMg', 'calciumMg', 'ironMg', 'vitaminCMg',
  'sugarG', 'addedSugarG', 'saturatedFatG', 'cholesterolMg', 'caffeineMg', 'alcoholG',
] as const;

/** Nutrition label: the always-present facts, plus the optional ones the label shows as a {field, value} list. */
export const LABEL_OCR_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'brand', 'servingSize', 'servingUnit', 'calories', 'protein', 'carbs', 'fat', 'extras'],
  properties: {
    name: { type: 'string' },
    brand: { type: 'string' },
    servingSize: NUMBER,
    servingUnit: { type: 'string', enum: ['g', 'ml', 'serving'] },
    calories: NUMBER,
    protein: NUMBER,
    carbs: NUMBER,
    fat: NUMBER,
    extras: {
      type: 'array',
      description: 'Other values printed on the label, per serving; leave out what is not shown.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'value'],
        properties: { field: { type: 'string', enum: [...LABEL_EXTRA_FIELDS] }, value: NUMBER },
      },
    },
  },
};

/** The JSON example the prompts show, matching the schemas above. */
export const MEAL_ITEM_JSON_EXAMPLE =
  '{"name":"Chicken Breast, Grilled","grams":150,"per100g":{"calories":165,"protein":31,"carbs":0,"fat":3.6,"fiber":0},"micros":[{"nutrient":"sodiumMg","per100g":74},{"nutrient":"potassiumMg","per100g":256},{"nutrient":"saturatedFatG","per100g":1},{"nutrient":"cholesterolMg","per100g":85}]}';

/** Converts items' "micros" pair lists into microsPer100g objects (other shapes pass through). */
export function microListsToObjects(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(microListsToObjects);
  if (!value || typeof value !== 'object') return value;
  const obj = { ...(value as Record<string, unknown>) };
  // Label extras: [{field, value}] -> flat fields.
  if (Array.isArray(obj.extras)) {
    for (const pair of obj.extras as Array<Record<string, unknown>>) {
      if (pair && typeof pair.field === 'string' && typeof pair.value === 'number' && !(pair.field in obj)) {
        obj[pair.field] = pair.value;
      }
    }
    delete obj.extras;
  }
  if (Array.isArray(obj.micros)) {
    const micros: Record<string, number> = { ...((obj.microsPer100g as Record<string, number>) ?? {}) };
    for (const pair of obj.micros as Array<Record<string, unknown>>) {
      if (pair && typeof pair.nutrient === 'string' && typeof pair.per100g === 'number' && pair.per100g > 0) {
        micros[pair.nutrient] = pair.per100g;
      }
    }
    obj.microsPer100g = micros;
    delete obj.micros;
  }
  for (const key of Object.keys(obj)) {
    if (Array.isArray(obj[key]) || (obj[key] && typeof obj[key] === 'object')) obj[key] = microListsToObjects(obj[key]);
  }
  return obj;
}
