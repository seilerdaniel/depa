import type { PantryItem } from './types';
import { createId, normalizeLabel, roundMoney } from './utils';
import {
  readLocalJsonValue,
  writeLocalJsonValue,
  type LocalWriteResult,
} from './localStorageSafe';
import type { StorageDomain } from './storageHealth';

export type MealSlot = 'desayuno' | 'almuerzo' | 'merienda' | 'cena' | 'colacion';

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  merienda: 'Merienda',
  cena: 'Cena',
  colacion: 'Colación',
};

export const MEAL_SLOT_ORDER: readonly MealSlot[] = [
  'desayuno',
  'almuerzo',
  'merienda',
  'cena',
  'colacion',
];

export interface RecipeIngredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  optional?: boolean;
}

export interface RecipeItem {
  id: string;
  title: string;
  description?: string;
  servings: number;
  prepMinutes?: number;
  defaultSlot?: MealSlot;
  ingredients: RecipeIngredient[];
  steps: string[];
  favorite?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MealLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  title: string;
  recipeId?: string;
  servings?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface WeeklyMealPlanSlot {
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  recipeId?: string;
  customTitle?: string;
  servings?: number;
}

export interface MissingIngredientItem {
  name: string;
  requiredQuantity: number;
  availableQuantity: number;
  missingQuantity: number;
  unit: string;
  fromRecipes: string[];
}

export const NUTRITION_STORAGE_KEYS = {
  recipes: 'depa.nutrition.recipes.v1',
  meals: 'depa.nutrition.meals.v1',
  weeklyPlan: 'depa.nutrition.weeklyPlan.v1',
} as const;

function readNutritionList<T>(
  key: string,
  domain: StorageDomain,
  normalize: (raw: unknown) => T[],
  invalidMessage: string,
): T[] {
  return readLocalJsonValue(
    key,
    domain,
    (parsed) => normalize(parsed),
    () => [],
    { requireArray: true, invalidMessage },
  );
}

const VALID_MEAL_SLOTS = new Set<MealSlot>(MEAL_SLOT_ORDER);
const DATE_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function optionalText(value: unknown, maxLength: number): string | undefined {
  const clean = cleanText(value, maxLength);
  return clean || undefined;
}

function positiveTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizeMealSlot(value: unknown): MealSlot {
  return typeof value === 'string' && VALID_MEAL_SLOTS.has(value as MealSlot)
    ? (value as MealSlot)
    : 'almuerzo';
}

export function normalizeRecipeIngredient(raw: unknown): RecipeIngredient | null {
  if (!isRecord(raw)) return null;
  const name = cleanText(raw.name, 120);
  if (!name) return null;
  const rawQuantity = Number(raw.quantity);
  const quantity = Number.isFinite(rawQuantity) && rawQuantity >= 0 ? roundMoney(rawQuantity) : 1;
  const id = cleanText(raw.id, 120) || createId();
  const unit = cleanText(raw.unit, 24) || 'u';
  return {
    id,
    name,
    quantity,
    unit,
    ...(raw.optional === true ? { optional: true } : {}),
  };
}

export function normalizeRecipeItem(raw: unknown): RecipeItem | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 120);
  const title = cleanText(raw.title, 160);
  if (!id || !title) return null;

  const rawServings = Number(raw.servings);
  const servings =
    Number.isFinite(rawServings) && rawServings > 0
      ? Math.min(100, Math.max(1, Math.round(rawServings)))
      : 1;

  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients
        .map(normalizeRecipeIngredient)
        .filter((ingredient): ingredient is RecipeIngredient => ingredient !== null)
        .slice(0, 120)
    : [];

  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .map((step) => cleanText(step, 600))
        .filter(Boolean)
        .slice(0, 60)
    : [];

  const description = optionalText(raw.description, 2000);
  const prepRaw = raw.prepMinutes;
  const prepMinutes =
    prepRaw !== null &&
    prepRaw !== undefined &&
    prepRaw !== '' &&
    Number.isFinite(Number(prepRaw)) &&
    Number(prepRaw) >= 0
      ? Math.min(1440, Math.round(Number(prepRaw)))
      : undefined;
  const defaultSlot =
    typeof raw.defaultSlot === 'string' && VALID_MEAL_SLOTS.has(raw.defaultSlot as MealSlot)
      ? (raw.defaultSlot as MealSlot)
      : undefined;

  const now = Date.now();
  const createdAt = positiveTimestamp(raw.createdAt, now);
  const updatedAt = positiveTimestamp(raw.updatedAt, createdAt);

  return {
    id,
    title,
    ...(description ? { description } : {}),
    servings,
    ...(prepMinutes !== undefined ? { prepMinutes } : {}),
    ...(defaultSlot ? { defaultSlot } : {}),
    ingredients,
    steps,
    ...(typeof raw.favorite === 'boolean' || typeof raw.favorite === 'number'
      ? { favorite: Boolean(raw.favorite) }
      : {}),
    createdAt,
    updatedAt,
  };
}

export function normalizeRecipeList(raw: unknown): RecipeItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: RecipeItem[] = [];
  for (const entry of raw) {
    const recipe = normalizeRecipeItem(entry);
    if (!recipe || seen.has(recipe.id)) continue;
    seen.add(recipe.id);
    out.push(recipe);
  }
  return out;
}

export function normalizeMealLogEntry(raw: unknown): MealLogEntry | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 120);
  const title = cleanText(raw.title, 160);
  if (!id || !title) return null;

  const rawDate = cleanText(raw.date, 10);
  const date = DATE_KEY_RE.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
  const slot = normalizeMealSlot(raw.slot);

  const recipeId = optionalText(raw.recipeId, 120);
  const notes = optionalText(raw.notes, 2000);
  const rawServings = Number(raw.servings);
  const servings =
    raw.servings !== null &&
    raw.servings !== undefined &&
    raw.servings !== '' &&
    Number.isFinite(rawServings) &&
    rawServings > 0
      ? Math.min(100, roundMoney(rawServings))
      : undefined;

  const now = Date.now();
  const createdAt = positiveTimestamp(raw.createdAt, now);
  const updatedAt = positiveTimestamp(raw.updatedAt, createdAt);

  return {
    id,
    date,
    slot,
    title,
    ...(recipeId ? { recipeId } : {}),
    ...(servings !== undefined ? { servings } : {}),
    ...(notes ? { notes } : {}),
    createdAt,
    updatedAt,
  };
}

export function normalizeMealLogList(raw: unknown): MealLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MealLogEntry[] = [];
  for (const entry of raw) {
    const meal = normalizeMealLogEntry(entry);
    if (!meal || seen.has(meal.id)) continue;
    seen.add(meal.id);
    out.push(meal);
  }
  return out;
}

export function normalizeWeeklyMealPlanSlot(raw: unknown): WeeklyMealPlanSlot | null {
  if (!isRecord(raw)) return null;
  const rawDate = cleanText(raw.date, 10);
  if (!DATE_KEY_RE.test(rawDate)) return null;
  const slot = normalizeMealSlot(raw.slot);
  const recipeId = optionalText(raw.recipeId, 120);
  const customTitle = optionalText(raw.customTitle, 160);
  if (!recipeId && !customTitle) return null;
  const rawServings = Number(raw.servings);
  const servings =
    raw.servings !== null &&
    raw.servings !== undefined &&
    raw.servings !== '' &&
    Number.isFinite(rawServings) &&
    rawServings > 0
      ? Math.min(100, roundMoney(rawServings))
      : undefined;
  return {
    date: rawDate,
    slot,
    ...(recipeId ? { recipeId } : {}),
    ...(customTitle ? { customTitle } : {}),
    ...(servings !== undefined ? { servings } : {}),
  };
}

export function normalizeWeeklyMealPlanList(raw: unknown): WeeklyMealPlanSlot[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WeeklyMealPlanSlot[] = [];
  for (const entry of raw) {
    const slot = normalizeWeeklyMealPlanSlot(entry);
    if (!slot) continue;
    const key = `${slot.date}|${slot.slot}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(slot);
  }
  return out;
}

export function loadRecipes(): RecipeItem[] {
  return readNutritionList(
    NUTRITION_STORAGE_KEYS.recipes,
    'nutrition_recipes',
    normalizeRecipeList,
    'Las recetas guardadas tienen un formato inválido.',
  );
}

export function saveRecipes(items: RecipeItem[]): LocalWriteResult {
  return writeLocalJsonValue(
    NUTRITION_STORAGE_KEYS.recipes,
    'nutrition_recipes',
    normalizeRecipeList(items),
  );
}

export function loadMealLogs(): MealLogEntry[] {
  return readNutritionList(
    NUTRITION_STORAGE_KEYS.meals,
    'nutrition_meals',
    normalizeMealLogList,
    'Los registros de comidas guardados tienen un formato inválido.',
  );
}

export function saveMealLogs(items: MealLogEntry[]): LocalWriteResult {
  return writeLocalJsonValue(
    NUTRITION_STORAGE_KEYS.meals,
    'nutrition_meals',
    normalizeMealLogList(items),
  );
}

export function loadWeeklyMealPlan(): WeeklyMealPlanSlot[] {
  return readNutritionList(
    NUTRITION_STORAGE_KEYS.weeklyPlan,
    'nutrition_weekly_plan',
    normalizeWeeklyMealPlanList,
    'El plan semanal guardado tiene un formato inválido.',
  );
}

export function saveWeeklyMealPlan(slots: WeeklyMealPlanSlot[]): LocalWriteResult {
  return writeLocalJsonValue(
    NUTRITION_STORAGE_KEYS.weeklyPlan,
    'nutrition_weekly_plan',
    normalizeWeeklyMealPlanList(slots),
  );
}

function normalizeIngredientKey(name: string, unit: string): string {
  return `${name.trim().toLowerCase()}__${unit.trim().toLowerCase()}`;
}

/**
 * Calcula los ingredientes faltantes a partir de los slots planificados de la semana
 * comparando contra el stock disponible en la despensa (si existe).
 */
export function computeMissingIngredients(params: {
  planSlots: WeeklyMealPlanSlot[];
  recipes: RecipeItem[];
  pantryItems?: Array<Pick<PantryItem, 'name'> & { quantity?: number; stock?: number; unit?: string }>;
}): MissingIngredientItem[] {
  const { planSlots, recipes, pantryItems = [] } = params;
  const recipeMap = new Map<string, RecipeItem>();
  for (const r of recipes) {
    recipeMap.set(r.id, r);
  }

  const requiredMap = new Map<
    string,
    {
      name: string;
      unit: string;
      requiredQuantity: number;
      fromRecipes: Set<string>;
    }
  >();

  for (const slot of planSlots) {
    if (!slot.recipeId) continue;
    const recipe = recipeMap.get(slot.recipeId);
    if (!recipe) continue;

    const baseServings = recipe.servings > 0 ? recipe.servings : 1;
    const targetServings = slot.servings && slot.servings > 0 ? slot.servings : baseServings;
    const scale = targetServings / baseServings;

    for (const ing of recipe.ingredients) {
      if (ing.optional) continue;
      const cleanName = ing.name.trim();
      if (!cleanName) continue;
      const unit = ing.unit.trim() || 'u';
      const key = normalizeIngredientKey(cleanName, unit);
      const qty = Math.max(0, Number(ing.quantity) || 0) * scale;

      const existing = requiredMap.get(key);
      if (existing) {
        existing.requiredQuantity += qty;
        existing.fromRecipes.add(recipe.title);
      } else {
        requiredMap.set(key, {
          name: cleanName,
          unit,
          requiredQuantity: qty,
          fromRecipes: new Set([recipe.title]),
        });
      }
    }
  }

  const pantryStockByKey = new Map<string, number>();
  for (const p of pantryItems) {
    const pName = (p.name ?? '').trim();
    if (!pName) continue;
    const pUnit = (p.unit ?? 'u').trim();
    const qty = Number(p.quantity ?? p.stock ?? 0);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const key = normalizeIngredientKey(pName, pUnit);
    pantryStockByKey.set(key, (pantryStockByKey.get(key) ?? 0) + qty);
  }

  const result: MissingIngredientItem[] = [];
  for (const [key, req] of requiredMap.entries()) {
    const available = pantryStockByKey.get(key) ?? 0;
    const missing = Math.max(0, Number((req.requiredQuantity - available).toFixed(2)));
    if (missing > 0) {
      result.push({
        name: req.name,
        requiredQuantity: Number(req.requiredQuantity.toFixed(2)),
        availableQuantity: Number(available.toFixed(2)),
        missingQuantity: missing,
        unit: req.unit,
        fromRecipes: Array.from(req.fromRecipes),
      });
    }
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}