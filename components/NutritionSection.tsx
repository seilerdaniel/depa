'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useGrocery, useToast, useUI } from '@/state/AppProvider';
import {
  MEAL_SLOT_LABELS,
  MEAL_SLOT_ORDER,
  computeMissingIngredients,
  loadMealLogs,
  loadRecipes,
  loadWeeklyMealPlan,
  saveMealLogs,
  saveRecipes,
  saveWeeklyMealPlan,
  type MealLogEntry,
  type MealSlot,
  type RecipeItem,
  type WeeklyMealPlanSlot,
} from '@/lib/nutrition';
import type { GroceryUnit, PantryItem } from '@/lib/types';
import { Icon } from './Icon';

type NutritionTab = 'diario' | 'recetas' | 'plan';

const EMPTY_PANTRY_ITEMS: PantryItem[] = [];

const TAB_META: { id: NutritionTab; label: string; icon: string }[] = [
  { id: 'diario', label: 'Diario de comidas', icon: 'list' },
  { id: 'recetas', label: 'Recetario', icon: 'archive' },
  { id: 'plan', label: 'Planificador semanal', icon: 'calendar' },
];

const FALLBACK_SHOPPING_KEY = 'depa.nutrition.pendingShopping.v1';

const INPUT_CLASS =
  'w-full min-h-[40px] rounded-xl border border-line bg-surface-2/50 px-3 text-sm text-ink placeholder:text-muted outline-none transition-colors focus:border-accent';
const LABEL_CLASS = 'block text-[0.68rem] font-bold uppercase tracking-wider text-muted';
const BUTTON_PRIMARY =
  'inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40';
const BUTTON_SECONDARY =
  'inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40';

const DATE_LONG = new Intl.DateTimeFormat('es-AR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const DATE_SHORT = new Intl.DateTimeFormat('es-AR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
});
const DAY_NUMBER = new Intl.DateTimeFormat('es-AR', { day: '2-digit' });
const WEEKDAY_SHORT = new Intl.DateTimeFormat('es-AR', { weekday: 'short' });
const QUANTITY = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

interface RecipeDraftIngredient {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  optional: boolean;
}

interface RecipeDraft {
  title: string;
  description: string;
  servings: string;
  prepMinutes: string;
  defaultSlot: MealSlot;
  favorite: boolean;
  ingredients: RecipeDraftIngredient[];
  steps: string[];
}

interface PlanCellDraft {
  date: string;
  slot: MealSlot;
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function fallbackDate(): Date {
  return new Date(2000, 0, 1, 12, 0, 0, 0);
}

function addDaysKey(key: string, delta: number): string {
  const base = parseDateKey(key) ?? fallbackDate();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta, 12, 0, 0, 0);
  return toDateKey(next);
}

function startOfWeekKey(key: string): string {
  const base = parseDateKey(key) ?? fallbackDate();
  const day = base.getDay(); // 0 = domingo
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysKey(toDateKey(base), diff);
}

function formatLongDate(key: string): string {
  const date = parseDateKey(key);
  if (!date) return key;
  const label = DATE_LONG.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatShortDate(key: string): string {
  const date = parseDateKey(key);
  return date ? DATE_SHORT.format(date) : key;
}

function formatWeekday(key: string): string {
  const date = parseDateKey(key);
  return date ? WEEKDAY_SHORT.format(date).replace('.', '') : key;
}

function formatDayNumber(key: string): string {
  const date = parseDateKey(key);
  return date ? DAY_NUMBER.format(date) : '--';
}

function toGroceryUnit(unit: string): GroceryUnit {
  const clean = unit.trim().toLowerCase();
  if (clean === 'kg' || clean === 'g' || clean === 'l' || clean === 'ml' || clean === 'pack') {
    return clean;
  }
  return 'un';
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function emptyRecipeDraft(): RecipeDraft {
  return {
    title: '',
    description: '',
    servings: '2',
    prepMinutes: '',
    defaultSlot: 'almuerzo',
    favorite: false,
    ingredients: [{ id: '', name: '', quantity: '1', unit: 'u', optional: false }],
    steps: [''],
  };
}

function draftFromRecipe(recipe: RecipeItem): RecipeDraft {
  return {
    title: recipe.title,
    description: recipe.description ?? '',
    servings: String(recipe.servings || 1),
    prepMinutes: recipe.prepMinutes != null ? String(recipe.prepMinutes) : '',
    defaultSlot: recipe.defaultSlot ?? 'almuerzo',
    favorite: Boolean(recipe.favorite),
    ingredients:
      recipe.ingredients.length > 0
        ? recipe.ingredients.map((ing) => ({
            id: ing.id,
            name: ing.name,
            quantity: String(ing.quantity),
            unit: ing.unit || 'u',
            optional: Boolean(ing.optional),
          }))
        : [{ id: '', name: '', quantity: '1', unit: 'u', optional: false }],
    steps: recipe.steps.length > 0 ? [...recipe.steps] : [''],
  };
}

function recipeTitleFor(recipes: RecipeItem[], recipeId?: string): string | null {
  if (!recipeId) return null;
  return recipes.find((recipe) => recipe.id === recipeId)?.title ?? null;
}

function pushShoppingFallback(items: { name: string; quantity: number; unit: string }[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(FALLBACK_SHOPPING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const previous = Array.isArray(parsed) ? parsed : [];
    window.localStorage.setItem(FALLBACK_SHOPPING_KEY, JSON.stringify([...previous, ...items]));
    return true;
  } catch {
    return false;
  }
}

export function NutritionSection() {
  const ui = useUI();
  const toast = useToast();
  const grocery = useGrocery();

  const setView = ui?.setView;
  const showToast = toast?.showToast;
  const pantryItems = grocery?.pantryItems ?? EMPTY_PANTRY_ITEMS;
  const addPantryItem = grocery?.addPantryItem;
  const updatePantryItem = grocery?.updatePantryItem;

  const notify = (message: string) => {
    try {
      showToast?.(message);
    } catch {
      // Sin sistema de toasts disponible: la acción igual se completa.
    }
  };

  const [tab, setTab] = useState<NutritionTab>('diario');
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const [recipes, setRecipes] = useState<RecipeItem[]>(() =>
    typeof window === 'undefined' ? [] : loadRecipes(),
  );
  const [mealLogs, setMealLogs] = useState<MealLogEntry[]>(() =>
    typeof window === 'undefined' ? [] : loadMealLogs(),
  );
  const [planSlots, setPlanSlots] = useState<WeeklyMealPlanSlot[]>(() =>
    typeof window === 'undefined' ? [] : loadWeeklyMealPlan(),
  );

  useEffect(() => {
    const reload = () => {
      setRecipes(loadRecipes());
      setMealLogs(loadMealLogs());
      setPlanSlots(loadWeeklyMealPlan());
    };
    window.addEventListener('depa:restore-lifestyle-modules', reload);
    return () => window.removeEventListener('depa:restore-lifestyle-modules', reload);
  }, []);

  const persistRecipes = (next: RecipeItem[]) => {
    setRecipes(next);
    saveRecipes(next);
  };

  const persistMealLogs = (next: MealLogEntry[]) => {
    setMealLogs(next);
    saveMealLogs(next);
  };

  const persistPlan = (next: WeeklyMealPlanSlot[]) => {
    setPlanSlots(next);
    saveWeeklyMealPlan(next);
  };

  // ==========================================
  // DIARIO DE COMIDAS
  // ==========================================
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));
  const [mealSlot, setMealSlot] = useState<MealSlot>('desayuno');
  const [mealTitle, setMealTitle] = useState('');
  const [mealRecipeId, setMealRecipeId] = useState('');
  const [mealServings, setMealServings] = useState('');
  const [mealNotes, setMealNotes] = useState('');

  const moveSelectedDate = (delta: number) => {
    setSelectedDate((current) => addDaysKey(current, delta));
  };

  const handleMealRecipeChange = (recipeId: string) => {
    setMealRecipeId(recipeId);
    if (!recipeId) return;
    const recipe = recipes.find((item) => item.id === recipeId);
    if (!recipe) return;
    if (!mealTitle.trim()) setMealTitle(recipe.title);
    if (!mealServings.trim()) setMealServings(String(recipe.servings || 1));
  };

  const handleAddMeal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = mealTitle.trim();
    if (!title) {
      notify('Ingresá un título para registrar la comida.');
      return;
    }
    const now = Date.now();
    const servingsValue = Number(mealServings.replace(',', '.'));
    const entry: MealLogEntry = {
      id: createId('meal'),
      date: selectedDate,
      slot: mealSlot,
      title,
      recipeId: mealRecipeId || undefined,
      servings:
        mealServings.trim() && Number.isFinite(servingsValue) && servingsValue > 0
          ? servingsValue
          : undefined,
      notes: mealNotes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    persistMealLogs([...mealLogs, entry]);
    setMealTitle('');
    setMealRecipeId('');
    setMealServings('');
    setMealNotes('');
    notify('Comida registrada en el diario.');
  };

  const handleDeleteMeal = (entryId: string) => {
    persistMealLogs(mealLogs.filter((entry) => entry.id !== entryId));
    notify('Comida eliminada del diario.');
  };

  const mealsForSelectedDate = useMemo(() => {
    const grouped = new Map<MealSlot, MealLogEntry[]>();
    for (const slot of MEAL_SLOT_ORDER) grouped.set(slot, []);
    for (const entry of mealLogs) {
      if (entry.date !== selectedDate) continue;
      const bucket = grouped.get(entry.slot);
      if (bucket) bucket.push(entry);
    }
    for (const bucket of grouped.values()) {
      bucket.sort((a, b) => a.createdAt - b.createdAt);
    }
    return grouped;
  }, [mealLogs, selectedDate]);

  const selectedDayCount = useMemo(
    () => mealLogs.filter((entry) => entry.date === selectedDate).length,
    [mealLogs, selectedDate],
  );

  // ==========================================
  // RECETARIO
  // ==========================================
  const [recipeQuery, setRecipeQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [recipeDraft, setRecipeDraft] = useState<RecipeDraft>(() => emptyRecipeDraft());
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeFormOpen, setRecipeFormOpen] = useState(false);
  const [confirmRecipeDeleteId, setConfirmRecipeDeleteId] = useState<string | null>(null);
  const [expandedRecipeId, setExpandedRecipeId] = useState<string | null>(null);

  const filteredRecipes = useMemo(() => {
    const query = normalizeKey(recipeQuery);
    return recipes
      .filter((recipe) => (favoriteOnly ? Boolean(recipe.favorite) : true))
      .filter((recipe) => {
        if (!query) return true;
        return (
          normalizeKey(recipe.title).includes(query) ||
          normalizeKey(recipe.description ?? '').includes(query) ||
          recipe.ingredients.some((ing) => normalizeKey(ing.name).includes(query))
        );
      })
      .sort((a, b) => {
        const favoriteDiff = Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
        if (favoriteDiff !== 0) return favoriteDiff;
        return b.updatedAt - a.updatedAt;
      });
  }, [recipes, recipeQuery, favoriteOnly]);

  const openCreateRecipe = () => {
    setEditingRecipeId(null);
    setRecipeDraft(emptyRecipeDraft());
    setRecipeFormOpen(true);
    setConfirmRecipeDeleteId(null);
  };

  const openEditRecipe = (recipe: RecipeItem) => {
    setEditingRecipeId(recipe.id);
    setRecipeDraft(draftFromRecipe(recipe));
    setRecipeFormOpen(true);
    setConfirmRecipeDeleteId(null);
  };

  const closeRecipeForm = () => {
    setRecipeFormOpen(false);
    setEditingRecipeId(null);
    setRecipeDraft(emptyRecipeDraft());
  };

  const updateDraftIngredient = (index: number, patch: Partial<RecipeDraftIngredient>) => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing, i) => (i === index ? { ...ing, ...patch } : ing)),
    }));
  };

  const addDraftIngredient = () => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients: [...prev.ingredients, { id: '', name: '', quantity: '1', unit: 'u', optional: false }],
    }));
  };

  const removeDraftIngredient = (index: number) => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients:
        prev.ingredients.length > 1
          ? prev.ingredients.filter((_, i) => i !== index)
          : prev.ingredients,
    }));
  };

  const addDraftStep = () => {
    setRecipeDraft((prev) => ({ ...prev, steps: [...prev.steps, ''] }));
  };

  const updateDraftStep = (index: number, value: string) => {
    setRecipeDraft((prev) => ({
      ...prev,
      steps: prev.steps.map((step, i) => (i === index ? value : step)),
    }));
  };

  const removeDraftStep = (index: number) => {
    setRecipeDraft((prev) => ({
      ...prev,
      steps: prev.steps.length > 1 ? prev.steps.filter((_, i) => i !== index) : prev.steps,
    }));
  };

  const handleSaveRecipe = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = recipeDraft.title.trim();
    if (!title) {
      notify('La receta necesita un título.');
      return;
    }
    const now = Date.now();
    const previous = editingRecipeId ? recipes.find((recipe) => recipe.id === editingRecipeId) : null;
    const ingredients = recipeDraft.ingredients
      .map((ing) => {
        const name = ing.name.trim();
        if (!name) return null;
        const quantityValue = Number(ing.quantity.replace(',', '.'));
        return {
          id: ing.id || createId('ing'),
          name,
          quantity: Number.isFinite(quantityValue) && quantityValue > 0 ? quantityValue : 1,
          unit: ing.unit.trim() || 'u',
          optional: ing.optional || undefined,
        };
      })
      .filter((ing): ing is NonNullable<typeof ing> => ing !== null);

    const servingsValue = Number(recipeDraft.servings.replace(',', '.'));
    const prepValue = Number(recipeDraft.prepMinutes.replace(',', '.'));

    const recipe: RecipeItem = {
      id: previous?.id ?? createId('recipe'),
      title,
      description: recipeDraft.description.trim() || undefined,
      servings: Number.isFinite(servingsValue) && servingsValue > 0 ? servingsValue : 1,
      prepMinutes:
        recipeDraft.prepMinutes.trim() && Number.isFinite(prepValue) && prepValue > 0
          ? Math.round(prepValue)
          : undefined,
      defaultSlot: recipeDraft.defaultSlot,
      ingredients,
      steps: recipeDraft.steps.map((step) => step.trim()).filter(Boolean),
      favorite: recipeDraft.favorite || undefined,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };

    const next = previous
      ? recipes.map((item) => (item.id === previous.id ? recipe : item))
      : [recipe, ...recipes];
    persistRecipes(next);
    closeRecipeForm();
    notify(previous ? 'Receta actualizada.' : 'Receta creada.');
  };

  const handleDeleteRecipe = (recipe: RecipeItem) => {
    persistRecipes(recipes.filter((item) => item.id !== recipe.id));
    // Conserva el plato en el plan semanal como texto libre.
    if (planSlots.some((slot) => slot.recipeId === recipe.id)) {
      persistPlan(
        planSlots.map((slot) =>
          slot.recipeId === recipe.id
            ? { ...slot, recipeId: undefined, customTitle: slot.customTitle || recipe.title }
            : slot,
        ),
      );
    }
    setConfirmRecipeDeleteId(null);
    setExpandedRecipeId((current) => (current === recipe.id ? null : current));
    notify('Receta eliminada.');
  };

  const toggleRecipeFavorite = (recipe: RecipeItem) => {
    persistRecipes(
      recipes.map((item) =>
        item.id === recipe.id
          ? { ...item, favorite: !item.favorite || undefined, updatedAt: Date.now() }
          : item,
      ),
    );
  };

  const addRecipeToDiary = (recipe: RecipeItem) => {
    const now = Date.now();
    const entry: MealLogEntry = {
      id: createId('meal'),
      date: selectedDate,
      slot: recipe.defaultSlot ?? mealSlot,
      title: recipe.title,
      recipeId: recipe.id,
      servings: recipe.servings || 1,
      createdAt: now,
      updatedAt: now,
    };
    persistMealLogs([...mealLogs, entry]);
    setTab('diario');
    notify(`${recipe.title} agregada al diario del ${formatShortDate(selectedDate)}.`);
  };

  // ==========================================
  // PLANIFICADOR SEMANAL
  // ==========================================
  const [planWeekAnchor, setPlanWeekAnchor] = useState<string>(() => toDateKey(new Date()));
  const [editingCell, setEditingCell] = useState<PlanCellDraft | null>(null);
  const [cellRecipeId, setCellRecipeId] = useState('');
  const [cellCustomTitle, setCellCustomTitle] = useState('');
  const [cellServings, setCellServings] = useState('');

  const [quickRecipeId, setQuickRecipeId] = useState('');
  const [quickDate, setQuickDate] = useState<string>(() => toDateKey(new Date()));
  const [quickSlot, setQuickSlot] = useState<MealSlot>('almuerzo');
  const [quickServings, setQuickServings] = useState('');

  const weekStart = useMemo(() => startOfWeekKey(planWeekAnchor), [planWeekAnchor]);
  const planWeekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDaysKey(weekStart, index)),
    [weekStart],
  );

  const planSlotsByCell = useMemo(() => {
    const map = new Map<string, WeeklyMealPlanSlot>();
    for (const slot of planSlots) {
      map.set(`${slot.date}|${slot.slot}`, slot);
    }
    return map;
  }, [planSlots]);

  const weekFilledCells = useMemo(() => {
    const weekSet = new Set(planWeekDays);
    return planSlots.filter((slot) => weekSet.has(slot.date)).length;
  }, [planSlots, planWeekDays]);

  const planRecipeFromCard = (recipe: RecipeItem) => {
    setQuickRecipeId(recipe.id);
    setQuickSlot(recipe.defaultSlot ?? 'almuerzo');
    setQuickServings(String(recipe.servings || 1));
    setQuickDate((current) => (planWeekDays.includes(current) ? current : planWeekDays[0] ?? current));
    setTab('plan');
    notify('Elegí día y momento para planificar la receta.');
  };

  const upsertPlanSlot = (
    date: string,
    slot: MealSlot,
    patch: { recipeId?: string; customTitle?: string; servings?: number },
  ) => {
    const rest = planSlots.filter((item) => !(item.date === date && item.slot === slot));
    const hasRecipe = Boolean(patch.recipeId);
    const hasCustom = Boolean((patch.customTitle ?? '').trim());
    if (!hasRecipe && !hasCustom) {
      persistPlan(rest);
      return;
    }
    const nextSlot: WeeklyMealPlanSlot = {
      date,
      slot,
      recipeId: hasRecipe ? patch.recipeId : undefined,
      customTitle: hasRecipe ? undefined : (patch.customTitle ?? '').trim(),
      servings: patch.servings && patch.servings > 0 ? patch.servings : undefined,
    };
    persistPlan([...rest, nextSlot]);
  };

  const openPlanCell = (date: string, slot: MealSlot) => {
    const current = planSlotsByCell.get(`${date}|${slot}`);
    setEditingCell({ date, slot });
    setCellRecipeId(current?.recipeId ?? '');
    setCellCustomTitle(current?.customTitle ?? '');
    setCellServings(current?.servings != null ? String(current.servings) : '');
  };

  const closePlanCell = () => {
    setEditingCell(null);
    setCellRecipeId('');
    setCellCustomTitle('');
    setCellServings('');
  };

  const handleSavePlanCell = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingCell) return;
    const customTitle = cellCustomTitle.trim();
    if (!cellRecipeId && !customTitle) {
      notify('Elegí una receta o escribí un plato libre.');
      return;
    }
    const servingsValue = Number(cellServings.replace(',', '.'));
    upsertPlanSlot(editingCell.date, editingCell.slot, {
      recipeId: cellRecipeId || undefined,
      customTitle: cellRecipeId ? undefined : customTitle,
      servings:
        cellServings.trim() && Number.isFinite(servingsValue) && servingsValue > 0
          ? servingsValue
          : undefined,
    });
    closePlanCell();
    notify('Plan semanal actualizado.');
  };

  const clearPlanCell = (date: string, slot: MealSlot) => {
    upsertPlanSlot(date, slot, {});
    closePlanCell();
    notify('Casillero vaciado.');
  };

  const handleQuickPlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quickRecipeId) {
      notify('Elegí una receta para planificar.');
      return;
    }
    const servingsValue = Number(quickServings.replace(',', '.'));
    upsertPlanSlot(quickDate, quickSlot, {
      recipeId: quickRecipeId,
      servings:
        quickServings.trim() && Number.isFinite(servingsValue) && servingsValue > 0
          ? servingsValue
          : undefined,
    });
    notify('Receta asignada al plan semanal.');
  };

  // ==========================================
  // INGREDIENTES FALTANTES
  // ==========================================
  const pantryForCalc = useMemo(
    () =>
      pantryItems.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
      })),
    [pantryItems],
  );

  const missingIngredients = useMemo(() => {
    try {
      return computeMissingIngredients({
        planSlots,
        recipes,
        pantryItems: pantryForCalc,
      });
    } catch {
      return [];
    }
  }, [planSlots, recipes, pantryForCalc]);

  const sendMissingToShopping = () => {
    if (missingIngredients.length === 0) {
      notify('No hay ingredientes faltantes para enviar.');
      return;
    }
    let sent = 0;
    const fallback: { name: string; quantity: number; unit: string }[] = [];
    for (const item of missingIngredients) {
      const unit = toGroceryUnit(item.unit);
      const existing = pantryItems.find(
        (pantry) => normalizeKey(pantry.name) === normalizeKey(item.name),
      );
      if (existing && typeof updatePantryItem === 'function') {
        updatePantryItem(existing.id, { status: 'falta' });
        sent += 1;
      } else if (typeof addPantryItem === 'function') {
        addPantryItem({
          name: item.name,
          status: 'falta',
          quantity: item.missingQuantity,
          unit,
          minStock: 1,
        });
        sent += 1;
      } else {
        fallback.push({ name: item.name, quantity: item.missingQuantity, unit: item.unit });
      }
    }
    if (fallback.length > 0) {
      const stored = pushShoppingFallback(fallback);
      if (stored) sent += fallback.length;
    }
    notify(
      sent > 0
        ? `${sent} ${sent === 1 ? 'ingrediente enviado' : 'ingredientes enviados'} a la lista del súper.`
        : 'No se pudo enviar la lista de compras.',
    );
  };

  const sendMissingToPantry = () => {
    if (missingIngredients.length === 0) {
      notify('No hay ingredientes faltantes para cargar en la despensa.');
      return;
    }
    let loaded = 0;
    for (const item of missingIngredients) {
      const unit = toGroceryUnit(item.unit);
      const existing = pantryItems.find(
        (pantry) => normalizeKey(pantry.name) === normalizeKey(item.name),
      );
      if (existing && typeof updatePantryItem === 'function') {
        updatePantryItem(existing.id, {
          status: 'en_stock',
          quantity: Math.max(existing.quantity, item.missingQuantity),
        });
        loaded += 1;
      } else if (typeof addPantryItem === 'function') {
        addPantryItem({
          name: item.name,
          status: 'en_stock',
          quantity: item.missingQuantity,
          unit,
          minStock: 1,
        });
        loaded += 1;
      }
    }
    notify(
      loaded > 0
        ? `${loaded} ${loaded === 1 ? 'ingrediente cargado' : 'ingredientes cargados'} en la despensa.`
        : 'La despensa no está disponible en este entorno.',
    );
  };

  return (
    <section className="mx-auto w-full space-y-5 pb-10">
      {/* Encabezado propio con regreso al inicio */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setView?.('home')}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-muted transition-colors hover:text-ink"
        >
          <Icon name="chevron" size={14} className="rotate-90" />
          Volver al inicio
        </button>

        <div className="inline-flex rounded-2xl border border-line bg-surface p-1">
          {TAB_META.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active ? 'bg-accent text-accent-on shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon name={item.icon} size={14} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================== */}
      {/* TAB 1: DIARIO DE COMIDAS                   */}
      {/* ========================================== */}
      {tab === 'diario' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface p-4 shadow-soft">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Fecha del diario
              </p>
              <p className="mt-0.5 text-base font-bold text-ink">{formatLongDate(selectedDate)}</p>
              <p className="text-[0.7rem] text-muted">
                {selectedDayCount} {selectedDayCount === 1 ? 'comida registrada' : 'comidas registradas'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => moveSelectedDate(-1)}
                className={BUTTON_SECONDARY}
                aria-label="Día anterior"
              >
                <Icon name="chevron" size={14} className="rotate-90" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(toDateKey(new Date()))}
                className={BUTTON_SECONDARY}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => moveSelectedDate(1)}
                className={BUTTON_SECONDARY}
                aria-label="Día siguiente"
              >
                Siguiente
                <Icon name="chevron" size={14} className="-rotate-90" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(event) => {
                  if (event.target.value) setSelectedDate(event.target.value);
                }}
                className="min-h-[36px] rounded-xl border border-line bg-surface-2/50 px-2.5 text-xs text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          <form
            onSubmit={handleAddMeal}
            className="grid gap-3 rounded-3xl border border-line bg-surface p-4 shadow-soft md:grid-cols-2"
          >
            <div className="md:col-span-2">
              <p className="text-sm font-bold text-ink">Registrar comida</p>
              <p className="text-[0.7rem] text-muted">
                Vinculá una receta del recetario o cargá un plato libre.
              </p>
            </div>

            <div className="grid gap-1.5">
              <label className={LABEL_CLASS} htmlFor="meal-slot">
                Momento del día
              </label>
              <select
                id="meal-slot"
                value={mealSlot}
                onChange={(event) => setMealSlot(event.target.value as MealSlot)}
                className={INPUT_CLASS}
              >
                {MEAL_SLOT_ORDER.map((slot) => (
                  <option key={slot} value={slot}>
                    {MEAL_SLOT_LABELS[slot]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <label className={LABEL_CLASS} htmlFor="meal-recipe">
                Receta (opcional)
              </label>
              <select
                id="meal-recipe"
                value={mealRecipeId}
                onChange={(event) => handleMealRecipeChange(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Sin receta vinculada</option>
                {recipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5 md:col-span-2">
              <label className={LABEL_CLASS} htmlFor="meal-title">
                Título
              </label>
              <input
                id="meal-title"
                type="text"
                value={mealTitle}
                onChange={(event) => setMealTitle(event.target.value)}
                placeholder="Ej. Milanesa con puré, yogur con frutas..."
                maxLength={120}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-1.5">
              <label className={LABEL_CLASS} htmlFor="meal-servings">
                Porciones
              </label>
              <input
                id="meal-servings"
                type="text"
                inputMode="decimal"
                value={mealServings}
                onChange={(event) => setMealServings(event.target.value)}
                placeholder="1"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-1.5">
              <label className={LABEL_CLASS} htmlFor="meal-notes">
                Notas
              </label>
              <input
                id="meal-notes"
                type="text"
                value={mealNotes}
                onChange={(event) => setMealNotes(event.target.value)}
                placeholder="Opcional"
                maxLength={200}
                className={INPUT_CLASS}
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button type="submit" className={BUTTON_PRIMARY}>
                <Icon name="plus" size={14} />
                Registrar comida
              </button>
            </div>
          </form>

          <div className="grid gap-3 md:grid-cols-2">
            {MEAL_SLOT_ORDER.map((slot) => {
              const entries = mealsForSelectedDate.get(slot) ?? [];
              return (
                <section
                  key={slot}
                  className="rounded-2xl border border-line bg-surface p-4 shadow-soft"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">{MEAL_SLOT_LABELS[slot]}</h3>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-bold tabular-nums text-muted">
                      {entries.length}
                    </span>
                  </div>

                  {entries.length === 0 ? (
                    <p className="mt-2 rounded-xl border border-dashed border-line px-3 py-3 text-center text-[0.7rem] text-muted">
                      Sin comidas para este momento.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {entries.map((entry) => (
                        <li
                          key={entry.id}
                          className="rounded-xl border border-line bg-surface-2/40 px-3 py-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink">{entry.title}</p>
                              <p className="mt-0.5 text-[0.65rem] text-muted">
                                {entry.servings
                                  ? `${QUANTITY.format(entry.servings)} ${
                                      entry.servings === 1 ? 'porción' : 'porciones'
                                    }`
                                  : 'Porción no indicada'}
                                {entry.recipeId
                                  ? ` · ${recipeTitleFor(recipes, entry.recipeId) ?? 'Receta vinculada'}`
                                  : ''}
                              </p>
                              {entry.notes && (
                                <p className="mt-0.5 line-clamp-2 text-[0.65rem] text-muted">
                                  {entry.notes}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteMeal(entry.id)}
                              aria-label={`Eliminar ${entry.title}`}
                              className="shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            >
                              <Icon name="delete" size={13} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: RECETARIO                           */}
      {/* ========================================== */}
      {tab === 'recetas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <input
                type="search"
                value={recipeQuery}
                onChange={(event) => setRecipeQuery(event.target.value)}
                placeholder="Buscar receta, ingrediente o descripción..."
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="button"
              onClick={() => setFavoriteOnly((current) => !current)}
              aria-pressed={favoriteOnly}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                favoriteOnly
                  ? 'border-accent bg-accent-soft text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <Icon name="check" size={14} />
              Solo favoritas
            </button>
            <button type="button" onClick={openCreateRecipe} className={BUTTON_PRIMARY}>
              <Icon name="plus" size={14} />
              Nueva receta
            </button>
          </div>

          {recipeFormOpen && (
            <form
              onSubmit={handleSaveRecipe}
              className="space-y-3 rounded-3xl border border-line bg-surface p-4 shadow-soft"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">
                  {editingRecipeId ? 'Editar receta' : 'Nueva receta'}
                </h3>
                <button
                  type="button"
                  onClick={closeRecipeForm}
                  className="cursor-pointer text-xs font-semibold text-muted hover:text-ink"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-1.5 md:col-span-2">
                  <label className={LABEL_CLASS} htmlFor="recipe-title">
                    Título
                  </label>
                  <input
                    id="recipe-title"
                    type="text"
                    value={recipeDraft.title}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({ ...prev, title: event.target.value }))
                    }
                    placeholder="Ej. Tarta de verduras"
                    maxLength={120}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-1.5 md:col-span-2">
                  <label className={LABEL_CLASS} htmlFor="recipe-description">
                    Descripción (opcional)
                  </label>
                  <input
                    id="recipe-description"
                    type="text"
                    value={recipeDraft.description}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({ ...prev, description: event.target.value }))
                    }
                    placeholder="Una línea para recordar la receta"
                    maxLength={240}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-1.5">
                  <label className={LABEL_CLASS} htmlFor="recipe-servings">
                    Porciones base
                  </label>
                  <input
                    id="recipe-servings"
                    type="text"
                    inputMode="decimal"
                    value={recipeDraft.servings}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({ ...prev, servings: event.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-1.5">
                  <label className={LABEL_CLASS} htmlFor="recipe-minutes">
                    Minutos de preparación
                  </label>
                  <input
                    id="recipe-minutes"
                    type="text"
                    inputMode="numeric"
                    value={recipeDraft.prepMinutes}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({ ...prev, prepMinutes: event.target.value }))
                    }
                    placeholder="Opcional"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-1.5">
                  <label className={LABEL_CLASS} htmlFor="recipe-slot">
                    Momento por defecto
                  </label>
                  <select
                    id="recipe-slot"
                    value={recipeDraft.defaultSlot}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({
                        ...prev,
                        defaultSlot: event.target.value as MealSlot,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    {MEAL_SLOT_ORDER.map((slot) => (
                      <option key={slot} value={slot}>
                        {MEAL_SLOT_LABELS[slot]}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 self-end text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={recipeDraft.favorite}
                    onChange={(event) =>
                      setRecipeDraft((prev) => ({ ...prev, favorite: event.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-[var(--accent)]"
                  />
                  Marcar como favorita
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={LABEL_CLASS}>Ingredientes</span>
                  <button type="button" onClick={addDraftIngredient} className={BUTTON_SECONDARY}>
                    <Icon name="plus" size={13} />
                    Agregar
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {recipeDraft.ingredients.map((ing, index) => (
                    <div
                      key={index}
                      className="grid gap-2 rounded-xl border border-line bg-surface-2/30 p-2 sm:grid-cols-[1fr_90px_80px_auto_auto]"
                    >
                      <input
                        type="text"
                        value={ing.name}
                        onChange={(event) =>
                          updateDraftIngredient(index, { name: event.target.value })
                        }
                        placeholder="Ingrediente"
                        className={INPUT_CLASS}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={ing.quantity}
                        onChange={(event) =>
                          updateDraftIngredient(index, { quantity: event.target.value })
                        }
                        placeholder="Cant."
                        aria-label="Cantidad"
                        className={INPUT_CLASS}
                      />
                      <input
                        type="text"
                        value={ing.unit}
                        onChange={(event) =>
                          updateDraftIngredient(index, { unit: event.target.value })
                        }
                        placeholder="u"
                        aria-label="Unidad"
                        className={INPUT_CLASS}
                      />
                      <label className="flex cursor-pointer items-center gap-1.5 px-1 text-[0.65rem] font-semibold text-muted">
                        <input
                          type="checkbox"
                          checked={ing.optional}
                          onChange={(event) =>
                            updateDraftIngredient(index, { optional: event.target.checked })
                          }
                          className="h-4 w-4 rounded accent-[var(--accent)]"
                        />
                        Opcional
                      </label>
                      <button
                        type="button"
                        onClick={() => removeDraftIngredient(index)}
                        aria-label="Quitar ingrediente"
                        className="justify-self-end rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Icon name="delete" size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={LABEL_CLASS}>Pasos de preparación</span>
                  <button type="button" onClick={addDraftStep} className={BUTTON_SECONDARY}>
                    <Icon name="plus" size={13} />
                    Agregar paso
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {recipeDraft.steps.map((step, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-[0.65rem] font-bold tabular-nums text-muted">
                        {index + 1}
                      </span>
                      <input
                        type="text"
                        value={step}
                        onChange={(event) => updateDraftStep(index, event.target.value)}
                        placeholder={`Paso ${index + 1}`}
                        className={INPUT_CLASS}
                      />
                      <button
                        type="button"
                        onClick={() => removeDraftStep(index)}
                        aria-label="Quitar paso"
                        className="shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Icon name="delete" size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button type="submit" className={BUTTON_PRIMARY}>
                  <Icon name="check" size={14} />
                  {editingRecipeId ? 'Guardar cambios' : 'Crear receta'}
                </button>
              </div>
            </form>
          )}

          {filteredRecipes.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line bg-surface/50 p-10 text-center">
              <p className="text-sm font-bold text-ink">Todavía no hay recetas</p>
              <p className="mt-1 text-xs text-muted">
                Creá tu primera receta para usarla en el diario y en el planificador.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredRecipes.map((recipe) => {
                const expanded = expandedRecipeId === recipe.id;
                const confirmingDelete = confirmRecipeDeleteId === recipe.id;
                return (
                  <article
                    key={recipe.id}
                    className="rounded-3xl border border-line bg-surface p-4 shadow-soft"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-ink">{recipe.title}</h3>
                        {recipe.description && (
                          <p className="mt-0.5 line-clamp-2 text-[0.7rem] text-muted">
                            {recipe.description}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.62rem] font-semibold text-muted">
                          <span className="rounded-full bg-surface-2 px-2 py-0.5">
                            {QUANTITY.format(recipe.servings)} porc.
                          </span>
                          {recipe.prepMinutes != null && (
                            <span className="rounded-full bg-surface-2 px-2 py-0.5">
                              {recipe.prepMinutes} min
                            </span>
                          )}
                          <span className="rounded-full bg-surface-2 px-2 py-0.5">
                            {MEAL_SLOT_LABELS[recipe.defaultSlot ?? 'almuerzo']}
                          </span>
                          <span className="rounded-full bg-surface-2 px-2 py-0.5">
                            {recipe.ingredients.length} ing.
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleRecipeFavorite(recipe)}
                        aria-pressed={Boolean(recipe.favorite)}
                        aria-label={recipe.favorite ? 'Quitar de favoritas' : 'Marcar favorita'}
                        className={`shrink-0 rounded-full border p-2 transition-colors ${
                          recipe.favorite
                            ? 'border-accent bg-accent-soft text-accent-ink'
                            : 'border-line text-muted hover:text-ink'
                        }`}
                      >
                        <Icon name="check" size={13} />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRecipeId((current) => (current === recipe.id ? null : recipe.id))
                      }
                      className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[0.68rem] font-bold text-muted hover:text-ink"
                    >
                      <Icon
                        name="chevron"
                        size={13}
                        className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
                      />
                      {expanded ? 'Ocultar detalle' : 'Ver ingredientes y pasos'}
                    </button>

                    {expanded && (
                      <div className="mt-2 space-y-2 rounded-xl border border-line bg-surface-2/30 p-3">
                        <div>
                          <p className={LABEL_CLASS}>Ingredientes</p>
                          {recipe.ingredients.length === 0 ? (
                            <p className="text-[0.7rem] text-muted">Sin ingredientes cargados.</p>
                          ) : (
                            <ul className="mt-1 space-y-0.5 text-[0.7rem] text-ink">
                              {recipe.ingredients.map((ing) => (
                                <li key={ing.id} className="flex items-center gap-1.5">
                                  <span className="text-muted">•</span>
                                  <span>
                                    {QUANTITY.format(ing.quantity)} {ing.unit} · {ing.name}
                                    {ing.optional ? ' (opcional)' : ''}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <p className={LABEL_CLASS}>Pasos</p>
                          {recipe.steps.length === 0 ? (
                            <p className="text-[0.7rem] text-muted">Sin pasos cargados.</p>
                          ) : (
                            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[0.7rem] text-ink">
                              {recipe.steps.map((step, index) => (
                                <li key={index}>{step}</li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
                      <button
                        type="button"
                        onClick={() => addRecipeToDiary(recipe)}
                        className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-[0.65rem] font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
                      >
                        <Icon name="plus" size={12} />
                        Usar en diario
                      </button>
                      <button
                        type="button"
                        onClick={() => planRecipeFromCard(recipe)}
                        className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.65rem] font-bold text-muted transition-colors hover:text-ink"
                      >
                        <Icon name="calendar" size={12} />
                        Planificar
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditRecipe(recipe)}
                        className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.65rem] font-bold text-muted transition-colors hover:text-ink"
                      >
                        <Icon name="edit" size={12} />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmRecipeDeleteId((current) =>
                            current === recipe.id ? null : recipe.id,
                          )
                        }
                        className={`ml-auto inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[0.65rem] font-bold transition-colors ${
                          confirmingDelete
                            ? 'bg-danger text-white'
                            : 'text-muted hover:bg-danger-soft hover:text-danger'
                        }`}
                      >
                        <Icon name={confirmingDelete ? 'check' : 'delete'} size={12} />
                        {confirmingDelete ? 'Confirmar' : 'Eliminar'}
                      </button>
                      {confirmingDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipe(recipe)}
                          className="rounded-lg border border-danger/40 px-2.5 text-[0.62rem] font-bold text-danger"
                        >
                          Sí, borrar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: PLANIFICADOR SEMANAL                */}
      {/* ========================================== */}
      {tab === 'plan' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-line bg-surface p-4 shadow-soft">
            <div>
              <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Semana del plan
              </p>
              <p className="mt-0.5 text-base font-bold text-ink">
                {formatShortDate(planWeekDays[0])} — {formatShortDate(planWeekDays[6])}
              </p>
              <p className="text-[0.7rem] text-muted">
                {weekFilledCells} de 35 casilleros planificados
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPlanWeekAnchor(addDaysKey(weekStart, -7))}
                className={BUTTON_SECONDARY}
              >
                <Icon name="chevron" size={14} className="rotate-90" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setPlanWeekAnchor(toDateKey(new Date()))}
                className={BUTTON_SECONDARY}
              >
                Esta semana
              </button>
              <button
                type="button"
                onClick={() => setPlanWeekAnchor(addDaysKey(weekStart, 7))}
                className={BUTTON_SECONDARY}
              >
                Siguiente
                <Icon name="chevron" size={14} className="-rotate-90" />
              </button>
            </div>
          </div>

          <form
            onSubmit={handleQuickPlan}
            className="grid gap-2 rounded-2xl border border-line bg-surface p-3 shadow-soft sm:grid-cols-[1.4fr_1fr_1fr_90px_auto]"
          >
            <div className="grid gap-1">
              <label className={LABEL_CLASS} htmlFor="quick-recipe">
                Asignación rápida
              </label>
              <select
                id="quick-recipe"
                value={quickRecipeId}
                onChange={(event) => setQuickRecipeId(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Elegí una receta...</option>
                {recipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label className={LABEL_CLASS} htmlFor="quick-date">
                Día
              </label>
              <select
                id="quick-date"
                value={quickDate}
                onChange={(event) => setQuickDate(event.target.value)}
                className={INPUT_CLASS}
              >
                {planWeekDays.map((day) => (
                  <option key={day} value={day}>
                    {formatWeekday(day)} {formatDayNumber(day)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label className={LABEL_CLASS} htmlFor="quick-slot">
                Momento
              </label>
              <select
                id="quick-slot"
                value={quickSlot}
                onChange={(event) => setQuickSlot(event.target.value as MealSlot)}
                className={INPUT_CLASS}
              >
                {MEAL_SLOT_ORDER.map((slot) => (
                  <option key={slot} value={slot}>
                    {MEAL_SLOT_LABELS[slot]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label className={LABEL_CLASS} htmlFor="quick-servings">
                Porc.
              </label>
              <input
                id="quick-servings"
                type="text"
                inputMode="decimal"
                value={quickServings}
                onChange={(event) => setQuickServings(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex items-end">
              <button type="submit" className={BUTTON_PRIMARY}>
                <Icon name="check" size={14} />
                Asignar
              </button>
            </div>
          </form>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {planWeekDays.map((day) => {
              const isToday = day === todayKey;
              return (
                <section
                  key={day}
                  className={`rounded-2xl border bg-surface p-3 shadow-soft ${
                    isToday ? 'border-accent' : 'border-line'
                  }`}
                >
                  <header className="flex items-center justify-between gap-2 border-b border-line/60 pb-2">
                    <div>
                      <p className="text-sm font-bold capitalize text-ink">{formatWeekday(day)}</p>
                      <p className="text-[0.65rem] text-muted">{formatShortDate(day)}</p>
                    </div>
                    {isToday && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.6rem] font-bold text-accent-ink">
                        Hoy
                      </span>
                    )}
                  </header>

                  <div className="mt-2 space-y-1.5">
                    {MEAL_SLOT_ORDER.map((slot) => {
                      const cell = planSlotsByCell.get(`${day}|${slot}`);
                      const recipeTitle = recipeTitleFor(recipes, cell?.recipeId);
                      const label = recipeTitle ?? cell?.customTitle ?? '';
                      const isEditing =
                        editingCell?.date === day && editingCell.slot === slot;

                      return (
                        <div key={slot} className="rounded-xl border border-line/70 px-2 py-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                                {MEAL_SLOT_LABELS[slot]}
                              </p>
                              <p
                                className={`truncate text-[0.7rem] ${
                                  label ? 'font-semibold text-ink' : 'italic text-muted'
                                }`}
                              >
                                {label || 'Sin asignar'}
                                {cell?.servings ? ` · ${QUANTITY.format(cell.servings)} porc.` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? closePlanCell() : openPlanCell(day, slot)
                              }
                              aria-label={`Editar ${MEAL_SLOT_LABELS[slot]} de ${formatShortDate(day)}`}
                              className="shrink-0 rounded-lg p-1 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                            >
                              <Icon name={isEditing ? 'cancel' : 'edit'} size={13} />
                            </button>
                          </div>

                          {isEditing && (
                            <form onSubmit={handleSavePlanCell} className="mt-2 space-y-1.5">
                              <select
                                value={cellRecipeId}
                                onChange={(event) => setCellRecipeId(event.target.value)}
                                className={INPUT_CLASS}
                                aria-label="Receta del casillero"
                              >
                                <option value="">Plato libre (sin receta)</option>
                                {recipes.map((recipe) => (
                                  <option key={recipe.id} value={recipe.id}>
                                    {recipe.title}
                                  </option>
                                ))}
                              </select>
                              {!cellRecipeId && (
                                <input
                                  type="text"
                                  value={cellCustomTitle}
                                  onChange={(event) => setCellCustomTitle(event.target.value)}
                                  placeholder="Plato libre"
                                  maxLength={120}
                                  className={INPUT_CLASS}
                                />
                              )}
                              <input
                                type="text"
                                inputMode="decimal"
                                value={cellServings}
                                onChange={(event) => setCellServings(event.target.value)}
                                placeholder="Porciones"
                                className={INPUT_CLASS}
                              />
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="submit"
                                  className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-accent px-2.5 text-[0.65rem] font-bold text-accent-on"
                                >
                                  <Icon name="check" size={12} />
                                  Guardar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => clearPlanCell(day, slot)}
                                  className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line px-2.5 text-[0.65rem] font-bold text-muted hover:text-danger"
                                >
                                  <Icon name="delete" size={12} />
                                  Limpiar
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* INGREDIENTES FALTANTES */}
          <section className="rounded-3xl border border-line bg-surface p-4 shadow-soft">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-ink">Ingredientes faltantes</h3>
                <p className="text-[0.7rem] text-muted">
                  Calculado con las recetas planificadas esta semana y el stock de la despensa.
                </p>
                <p className="mt-0.5 text-[0.68rem] font-semibold text-accent-ink">
                  {missingIngredients.length}{' '}
                  {missingIngredients.length === 1 ? 'ingrediente' : 'ingredientes'} por comprar
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={sendMissingToShopping}
                  disabled={missingIngredients.length === 0}
                  className={BUTTON_PRIMARY}
                >
                  <Icon name="shopping-cart" size={14} />
                  Enviar a lista del súper
                </button>
                <button
                  type="button"
                  onClick={sendMissingToPantry}
                  disabled={missingIngredients.length === 0}
                  className={BUTTON_SECONDARY}
                >
                  <Icon name="archive" size={14} />
                  Cargar en despensa
                </button>
              </div>
            </div>

            {missingIngredients.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                No hay faltantes: planificá recetas o cargá stock en la despensa para ver el cálculo.
              </p>
            ) : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {missingIngredients.map((item) => (
                  <li
                    key={`${item.name}-${item.unit}`}
                    className="rounded-xl border border-line bg-surface-2/40 px-3 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-xs font-bold text-ink">{item.name}</p>
                      <span className="shrink-0 rounded-full bg-medium-soft px-2 py-0.5 text-[0.62rem] font-bold tabular-nums text-medium">
                        Faltan {QUANTITY.format(item.missingQuantity)} {item.unit}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[0.65rem] text-muted">
                      Requiere {QUANTITY.format(item.requiredQuantity)} {item.unit} · hay{' '}
                      {QUANTITY.format(item.availableQuantity)} {item.unit}
                    </p>
                    {item.fromRecipes.length > 0 && (
                      <p className="mt-0.5 truncate text-[0.62rem] text-muted">
                        {item.fromRecipes.join(' · ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

export default NutritionSection;
