import type { PantryItem } from './types';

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

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJsonArray<T>(key: string): T[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJson(key: string, value: unknown): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Evita fallos si localStorage supera cuota o está restringido
  }
}

export function loadRecipes(): RecipeItem[] {
  return readJsonArray<RecipeItem>(NUTRITION_STORAGE_KEYS.recipes);
}

export function saveRecipes(items: RecipeItem[]): void {
  writeJson(NUTRITION_STORAGE_KEYS.recipes, items);
}

export function loadMealLogs(): MealLogEntry[] {
  return readJsonArray<MealLogEntry>(NUTRITION_STORAGE_KEYS.meals);
}

export function saveMealLogs(items: MealLogEntry[]): void {
  writeJson(NUTRITION_STORAGE_KEYS.meals, items);
}

export function loadWeeklyMealPlan(): WeeklyMealPlanSlot[] {
  return readJsonArray<WeeklyMealPlanSlot>(NUTRITION_STORAGE_KEYS.weeklyPlan);
}

export function saveWeeklyMealPlan(slots: WeeklyMealPlanSlot[]): void {
  writeJson(NUTRITION_STORAGE_KEYS.weeklyPlan, slots);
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