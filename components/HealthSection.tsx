'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  HEALTH_MEAL_TYPES,
  HEALTH_MEAL_TYPE_LABELS,
  HEALTH_RECORD_KINDS,
  HEALTH_RECORD_KIND_LABELS,
  HEALTH_RECORD_STATUS_LABELS,
} from '@/lib/config';
import type {
  HealthMeal,
  HealthMealType,
  HealthRecord,
  HealthRecordKind,
  HealthRecordStatus,
  HealthLog,
} from '@/lib/types';
import { currentDateKey } from '@/lib/utils';
import { useHealth, useToast } from '@/state/AppProvider';
import { Icon } from './Icon';

type HealthTab = 'alimentacion' | 'bienestar' | 'turnos';

const TABS: readonly { id: HealthTab; label: string }[] = [
  { id: 'alimentacion', label: 'Alimentación' },
  { id: 'bienestar', label: 'Bienestar' },
  { id: 'turnos', label: 'Turnos y Salud' },
];

const INPUT_CLASS =
  'w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';
const LABEL_CLASS = 'mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted';
const WATER_GOAL = 8;

const MEAL_TYPE_STYLES: Record<HealthMealType, string> = {
  desayuno: 'border-high/30 bg-high/10 text-high',
  almuerzo: 'border-accent/30 bg-accent/10 text-accent-ink',
  merienda: 'border-medium/30 bg-medium/10 text-medium',
  cena: 'border-low/30 bg-low/10 text-low',
  snack: 'border-line bg-surface-2 text-muted',
};

const RECORD_STATUS_STYLES: Record<HealthRecordStatus, string> = {
  pendiente: 'border-high/30 bg-high/10 text-high',
  activo: 'border-accent/30 bg-accent/10 text-accent-ink',
  realizado: 'border-low/30 bg-low/10 text-low',
  cancelado: 'border-line bg-surface-2 text-muted',
};

function formatShortDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('es', { day: '2-digit', month: 'short' });
}

function sortRecords(a: HealthRecord, b: HealthRecord): number {
  const weight = (record: HealthRecord) =>
    record.status === 'pendiente' ? 0 : record.status === 'activo' ? 1 : 2;
  const byWeight = weight(a) - weight(b);
  if (byWeight !== 0) return byWeight;
  return a.date.localeCompare(b.date);
}

function WaterCard() {
  const { logs, incrementWater } = useHealth();
  const today = useMemo(() => currentDateKey(), []);
  const glasses = logs.find((log) => log.date === today)?.waterGlasses ?? 0;
  const ratio = Math.min(1, glasses / WATER_GOAL);

  return (
    <article className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">Agua de hoy</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {glasses}
            <span className="ml-1 text-xs font-semibold text-muted">/ {WATER_GOAL} vasos</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => incrementWater(today, -1)}
            disabled={glasses === 0}
            aria-label="Quitar un vaso de agua"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 text-base font-bold text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => incrementWater(today, 1)}
            aria-label="Agregar un vaso de agua"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-accent text-base font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.98]"
          >
            +
          </button>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
      <p className="mt-2 text-[0.68rem] text-muted">
        {glasses === 0
          ? 'Empezá el día con un vaso de agua.'
          : glasses >= WATER_GOAL
            ? 'Objetivo diario alcanzado.'
            : `Te faltan ${WATER_GOAL - glasses} vasos para el objetivo.`}
      </p>
    </article>
  );
}

function MealForm() {
  const { addMeal } = useHealth();
  const { showToast } = useToast();
  const today = useMemo(() => currentDateKey(), []);
  const [title, setTitle] = useState('');
  const [mealType, setMealType] = useState<HealthMealType>('desayuno');
  const [date, setDate] = useState(today);
  const [prepMinutes, setPrepMinutes] = useState('15');
  const [ingredients, setIngredients] = useState('');
  const [isHealthy, setIsHealthy] = useState(true);
  const [isFavoriteRecipe, setIsFavoriteRecipe] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setError('Escribí qué comiste o qué receta querés guardar.');
      return;
    }

    addMeal({
      title: clean,
      mealType,
      date,
      prepMinutes: Number(prepMinutes) || 0,
      ingredients: ingredients
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
      isHealthy,
      isFavoriteRecipe,
      notes,
    });

    setTitle('');
    setIngredients('');
    setNotes('');
    setIsFavoriteRecipe(false);
    setError('');
    showToast(isFavoriteRecipe ? 'Receta guardada' : 'Comida registrada');
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <h3 className="text-sm font-bold text-ink">Registrar comida o receta</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={LABEL_CLASS}>Nombre</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
            placeholder="Ej: Avena con frutas"
            className={INPUT_CLASS}
          />
        </label>

        <label>
          <span className={LABEL_CLASS}>Momento</span>
          <select
            value={mealType}
            onChange={(event) => setMealType(event.target.value as HealthMealType)}
            className={INPUT_CLASS}
          >
            {HEALTH_MEAL_TYPES.map((type) => (
              <option key={type} value={type}>
                {HEALTH_MEAL_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className={LABEL_CLASS}>Fecha</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>

        <label>
          <span className={LABEL_CLASS}>Preparación (min)</span>
          <input
            type="number"
            min={0}
            max={1440}
            value={prepMinutes}
            onChange={(event) => setPrepMinutes(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>

        <label>
          <span className={LABEL_CLASS}>Ingredientes</span>
          <input
            value={ingredients}
            onChange={(event) => setIngredients(event.target.value)}
            placeholder="Separados por coma"
            className={INPUT_CLASS}
          />
        </label>

        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={isHealthy}
              onChange={(event) => setIsHealthy(event.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Opción saludable
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={isFavoriteRecipe}
              onChange={(event) => setIsFavoriteRecipe(event.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Guardar como receta rápida
          </label>
        </div>

        <label className="sm:col-span-2">
          <span className={LABEL_CLASS}>Notas</span>
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={2000}
            placeholder="Porción, antojo o ajustes..."
            className={INPUT_CLASS}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs font-semibold text-danger">
          {error}
        </p>
      )}

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
        >
          <Icon name="plus" size={13} />
          {isFavoriteRecipe ? 'Guardar receta' : 'Registrar comida'}
        </button>
      </div>
    </form>
  );
}

function MealRow({ meal }: { meal: HealthMeal }) {
  const { deleteMeal, updateMeal, addMeal } = useHealth();
  const { showToast } = useToast();
  const today = currentDateKey();

  const registerToday = () => {
    addMeal({
      title: meal.title,
      mealType: meal.mealType,
      date: today,
      prepMinutes: meal.prepMinutes,
      ingredients: meal.ingredients,
      isHealthy: meal.isHealthy,
      isFavoriteRecipe: meal.isFavoriteRecipe,
      notes: meal.notes,
    });
    showToast('Receta registrada para hoy');
  };

  return (
    <li className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/50 p-2.5">
      <span
        className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[0.6rem] font-bold ${MEAL_TYPE_STYLES[meal.mealType]}`}
      >
        {HEALTH_MEAL_TYPE_LABELS[meal.mealType]}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-ink" title={meal.title}>
          {meal.title}
        </p>
        <p className="mt-0.5 truncate text-[0.65rem] text-muted">
          {[
            meal.isHealthy ? 'Saludable' : 'Antojo',
            meal.prepMinutes > 0 ? `${meal.prepMinutes} min` : '',
            meal.ingredients.length > 0 ? meal.ingredients.join(', ') : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => updateMeal(meal.id, { isFavoriteRecipe: !meal.isFavoriteRecipe })}
          aria-pressed={meal.isFavoriteRecipe}
          aria-label={meal.isFavoriteRecipe ? 'Quitar de recetas' : 'Guardar como receta'}
          className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-sm transition-colors hover:bg-surface-3 ${
            meal.isFavoriteRecipe ? 'text-high' : 'text-muted'
          }`}
        >
          {meal.isFavoriteRecipe ? '★' : '☆'}
        </button>
        {meal.isFavoriteRecipe && (
          <button
            type="button"
            onClick={registerToday}
            className="inline-flex h-7 cursor-pointer items-center rounded-lg bg-surface-3 px-2 text-[0.62rem] font-bold text-muted transition-colors hover:text-ink"
          >
            Hoy
          </button>
        )}
        <button
          type="button"
          onClick={() => deleteMeal(meal.id)}
          aria-label={`Eliminar ${meal.title}`}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-3 hover:text-danger"
        >
          <Icon name="cancel" size={11} />
        </button>
      </div>
    </li>
  );
}

function AlimentacionTab() {
  const { meals } = useHealth();
  const today = useMemo(() => currentDateKey(), []);
  const [listDate, setListDate] = useState(today);

  const dayMeals = useMemo(
    () =>
      meals
        .filter((meal) => meal.date === listDate)
        .sort((a, b) => b.createdAt - a.createdAt),
    [meals, listDate],
  );
  const recipes = useMemo(
    () =>
      meals
        .filter((meal) => meal.isFavoriteRecipe)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 12),
    [meals],
  );

  return (
    <div className="space-y-4">
      <WaterCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <MealForm />

        <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Comidas del día</h3>
            <label className="flex items-center gap-2 text-[0.65rem] font-semibold text-muted">
              <span className="sr-only">Fecha del registro</span>
              <input
                type="date"
                value={listDate}
                onChange={(event) => setListDate(event.target.value)}
                className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-[0.7rem] text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          {dayMeals.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
              Sin comidas registradas para {formatShortDate(listDate)}.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {dayMeals.map((meal) => (
                <MealRow key={meal.id} meal={meal} />
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <h3 className="text-sm font-bold text-ink">Recetas e ideas rápidas</h3>
        <p className="mt-0.5 text-[0.68rem] text-muted">
          Marcá comidas con la estrella para reutilizarlas cuando no sepas qué cocinar.
        </p>
        {recipes.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
            Todavía no guardaste recetas. Marcá una comida con ★.
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {recipes.map((meal) => (
              <div
                key={`recipe-${meal.id}`}
                className="rounded-xl border border-line bg-surface-2/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-xs font-bold text-ink" title={meal.title}>
                    {meal.title}
                  </p>
                  <span className="shrink-0 text-[0.62rem] font-semibold text-muted">
                    {meal.prepMinutes > 0 ? `${meal.prepMinutes} min` : 'Rápida'}
                  </span>
                </div>
                {meal.ingredients.length > 0 && (
                  <p className="mt-1 line-clamp-2 text-[0.65rem] text-muted">
                    {meal.ingredients.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function WellnessForm({ log }: { log: HealthLog | null }) {
  const { upsertLog } = useHealth();
  const { showToast } = useToast();
  const today = useMemo(() => currentDateKey(), []);

  const [sleepHours, setSleepHours] = useState(
    log && log.sleepHours > 0 ? String(log.sleepHours) : '',
  );
  const [energyLevel, setEnergyLevel] = useState(String(log?.energyLevel ?? 3));
  const [weightKg, setWeightKg] = useState(
    log && log.weightKg !== null ? String(log.weightKg) : '',
  );
  const [notes, setNotes] = useState(log?.notes ?? '');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    upsertLog({
      date: today,
      sleepHours: Number(sleepHours) || 0,
      energyLevel: Number(energyLevel) || 3,
      weightKg: weightKg.trim() ? Number(weightKg) : null,
      notes,
    });
    showToast('Bienestar de hoy guardado');
  };

  return (
      <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <h3 className="text-sm font-bold text-ink">Registro de hoy</h3>
        <p className="mt-0.5 text-[0.68rem] text-muted">{formatShortDate(today)}</p>

        <div className="mt-3 space-y-3">
          <label>
            <span className={LABEL_CLASS}>Horas de sueño</span>
            <input
              type="number"
              min={0}
              max={24}
              step={0.5}
              value={sleepHours}
              onChange={(event) => setSleepHours(event.target.value)}
              placeholder="Ej: 7.5"
              className={INPUT_CLASS}
            />
          </label>

          <div>
            <span className={LABEL_CLASS}>Nivel de energía</span>
            <div className="flex gap-1.5" role="group" aria-label="Nivel de energía de 1 a 5">
              {[1, 2, 3, 4, 5].map((level) => {
                const active = Number(energyLevel) === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEnergyLevel(String(level))}
                    className={`h-9 flex-1 cursor-pointer rounded-xl text-xs font-bold transition-colors ${
                      active
                        ? 'bg-accent text-accent-on shadow-sm'
                        : 'bg-surface-2 text-muted hover:text-ink'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          <label>
            <span className={LABEL_CLASS}>Peso (kg, opcional)</span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={weightKg}
              onChange={(event) => setWeightKg(event.target.value)}
              placeholder="Opcional"
              className={INPUT_CLASS}
            />
          </label>

          <label>
            <span className={LABEL_CLASS}>Notas</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Cómo te sentiste, molestias, energía..."
              className={`${INPUT_CLASS} resize-y`}
            />
          </label>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
          >
            <Icon name="check" size={13} />
            Guardar
          </button>
        </div>
      </form>
  );
}

function BienestarTab() {
  const { logs } = useHealth();
  const today = useMemo(() => currentDateKey(), []);
  const todayLog = logs.find((log) => log.date === today) ?? null;
  const history = useMemo(
    () => [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14),
    [logs],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <WellnessForm key={todayLog?.id ?? 'new'} log={todayLog} />

      <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <h3 className="text-sm font-bold text-ink">Historial reciente</h3>
        {history.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
            Todavía no hay registros de bienestar.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {history.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2"
              >
                <span className="w-14 shrink-0 text-[0.65rem] font-bold text-muted">
                  {log.date === today ? 'Hoy' : formatShortDate(log.date)}
                </span>
                <span className="flex-1 truncate text-[0.7rem] text-ink">
                  {log.sleepHours > 0 ? `${log.sleepHours} h de sueño` : 'Sin dato de sueño'}
                  {log.weightKg !== null ? ` · ${log.weightKg} kg` : ''}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[0.65rem] font-semibold text-muted">
                  <span className="rounded-full bg-surface-3 px-1.5 py-0.5 tabular-nums">
                    ⚡ {log.energyLevel}
                  </span>
                  <span className="rounded-full bg-surface-3 px-1.5 py-0.5 tabular-nums">
                    💧 {log.waterGlasses}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RecordForm() {
  const { addRecord } = useHealth();
  const { showToast } = useToast();
  const today = useMemo(() => currentDateKey(), []);
  const [kind, setKind] = useState<HealthRecordKind>('turno');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const detailLabel =
    kind === 'turno' ? 'Especialidad' : kind === 'control' ? 'Motivo / profesional' : 'Dosis y horario';

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setError('Escribí un título para el registro.');
      return;
    }

    addRecord({
      kind,
      title: clean,
      specialtyOrSchedule: detail,
      date,
      notes,
    });

    setTitle('');
    setDetail('');
    setNotes('');
    setError('');
    showToast('Registro de salud agregado');
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <h3 className="text-sm font-bold text-ink">Nuevo turno, control o medicación</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label>
          <span className={LABEL_CLASS}>Tipo</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as HealthRecordKind)}
            className={INPUT_CLASS}
          >
            {HEALTH_RECORD_KINDS.map((option) => (
              <option key={option} value={option}>
                {HEALTH_RECORD_KIND_LABELS[option]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className={LABEL_CLASS}>Fecha</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={INPUT_CLASS}
          />
        </label>

        <label className="sm:col-span-2">
          <span className={LABEL_CLASS}>Título</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
            placeholder={
              kind === 'medicacion' ? 'Ej: Vitamina D' : 'Ej: Turno con clínico'
            }
            className={INPUT_CLASS}
          />
        </label>

        <label>
          <span className={LABEL_CLASS}>{detailLabel}</span>
          <input
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            maxLength={160}
            placeholder={kind === 'medicacion' ? 'Ej: 1 cápsula al día' : 'Ej: Dra. Pérez'}
            className={INPUT_CLASS}
          />
        </label>

        <label>
          <span className={LABEL_CLASS}>Notas</span>
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={2000}
            placeholder="Indicaciones, dirección..."
            className={INPUT_CLASS}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs font-semibold text-danger">
          {error}
        </p>
      )}

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
        >
          <Icon name="plus" size={13} />
          Agregar
        </button>
      </div>
    </form>
  );
}

function RecordRow({ record }: { record: HealthRecord }) {
  const { deleteRecord, setRecordStatus } = useHealth();

  return (
    <li className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/50 p-2.5">
      <span
        className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[0.6rem] font-bold ${RECORD_STATUS_STYLES[record.status]}`}
      >
        {HEALTH_RECORD_STATUS_LABELS[record.status]}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-ink" title={record.title}>
          {record.title}
        </p>
        <p className="mt-0.5 truncate text-[0.65rem] text-muted">
          {[
            HEALTH_RECORD_KIND_LABELS[record.kind],
            record.specialtyOrSchedule,
            formatShortDate(record.date),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {record.status === 'pendiente' && (
          <>
            <button
              type="button"
              onClick={() => setRecordStatus(record.id, 'realizado')}
              className="inline-flex h-7 cursor-pointer items-center rounded-lg bg-surface-3 px-2 text-[0.62rem] font-bold text-muted transition-colors hover:text-ink"
            >
              Realizado
            </button>
            <button
              type="button"
              onClick={() => setRecordStatus(record.id, 'cancelado')}
              className="inline-flex h-7 cursor-pointer items-center rounded-lg px-1.5 text-[0.62rem] font-bold text-muted transition-colors hover:text-danger"
            >
              Cancelar
            </button>
          </>
        )}
        {record.status === 'activo' && (
          <button
            type="button"
            onClick={() => setRecordStatus(record.id, 'realizado')}
            className="inline-flex h-7 cursor-pointer items-center rounded-lg bg-surface-3 px-2 text-[0.62rem] font-bold text-muted transition-colors hover:text-ink"
          >
            Finalizar
          </button>
        )}
        {(record.status === 'realizado' || record.status === 'cancelado') && (
          <button
            type="button"
            onClick={() => setRecordStatus(record.id, record.kind === 'medicacion' ? 'activo' : 'pendiente')}
            className="inline-flex h-7 cursor-pointer items-center rounded-lg px-1.5 text-[0.62rem] font-bold text-muted transition-colors hover:text-ink"
          >
            Reabrir
          </button>
        )}
        <button
          type="button"
          onClick={() => deleteRecord(record.id)}
          aria-label={`Eliminar ${record.title}`}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-3 hover:text-danger"
        >
          <Icon name="cancel" size={11} />
        </button>
      </div>
    </li>
  );
}

function TurnosTab() {
  const { records } = useHealth();

  const { pending, closed } = useMemo(() => {
    const sorted = [...records].sort(sortRecords);
    return {
      pending: sorted.filter((record) => record.status === 'pendiente' || record.status === 'activo'),
      closed: sorted.filter((record) => record.status === 'realizado' || record.status === 'cancelado'),
    };
  }, [records]);

  return (
    <div className="space-y-4">
      <RecordForm />

      <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <h3 className="text-sm font-bold text-ink">Próximos y activos</h3>
        {pending.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
            No hay turnos pendientes ni medicación activa.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {pending.map((record) => (
              <RecordRow key={record.id} record={record} />
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <h3 className="text-sm font-bold text-ink">Historial</h3>
          <ul className="mt-3 space-y-1.5">
            {closed.slice(0, 20).map((record) => (
              <RecordRow key={record.id} record={record} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function HealthSection() {
  const { isLoading } = useHealth();
  const [tab, setTab] = useState<HealthTab>('alimentacion');

  return (
    <section className="space-y-4">
      <div
        role="tablist"
        aria-label="Secciones de Salud y Bienestar"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-surface p-2 shadow-soft"
      >
        {TABS.map((entry) => {
          const active = tab === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(entry.id)}
              className={`min-h-[38px] flex-1 cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-colors ${
                active ? 'bg-accent text-accent-on shadow-sm' : 'bg-surface-2 text-muted hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <p className="animate-pulse rounded-2xl border border-line bg-surface p-6 text-center text-sm text-muted">
          Cargando Salud y Bienestar...
        </p>
      ) : tab === 'alimentacion' ? (
        <AlimentacionTab />
      ) : tab === 'bienestar' ? (
        <BienestarTab />
      ) : (
        <TurnosTab />
      )}
    </section>
  );
}
