'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  addDaysIso,
  CALENDAR_CATEGORY_LABELS,
  CALENDAR_REMINDER_OPTIONS,
  CALENDAR_WEEKDAY_OPTIONS,
  getWeekdayFromIso,
  parseIsoDateLocal,
  type CalendarEditScope,
  type CalendarEventCategory,
  type CalendarEventDraft,
  type CalendarEventItem,
  type CalendarRecurrence,
  type CalendarRecurrenceEndType,
  type CalendarRecurrenceFrequency,
  type CalendarWeekday,
} from '@/lib/calendarAgenda';
import { CALENDAR_COLOR_ORDER, CALENDAR_COLOR_STYLES } from './calendarTheme';
import { Icon } from './Icon';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const INPUT_CLASS =
  'w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25';

export interface CalendarEventModalProps {
  mode: 'create' | 'edit';
  event?: CalendarEventItem | null;
  occurrenceDate?: string;
  defaultDate: string;
  defaultTime?: string;
  canScopeSeries?: boolean;
  onClose: () => void;
  onSave: (draft: CalendarEventDraft, scope: CalendarEditScope) => void;
  onDelete?: (scope: CalendarEditScope) => void;
}

export function CalendarEventModal({
  mode,
  event,
  defaultDate,
  defaultTime,
  canScopeSeries = false,
  onClose,
  onSave,
  onDelete,
}: CalendarEventModalProps) {
  const initialRecurrence = event?.recurrence;
  const initialDate = event?.date ?? defaultDate;

  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(initialDate);
  const [allDay, setAllDay] = useState(Boolean(event?.allDay));
  const [time, setTime] = useState(event?.time ?? defaultTime ?? '');
  const [endTime, setEndTime] = useState(event?.endTime ?? '');
  const [category, setCategory] = useState<CalendarEventCategory>(
    event?.category ?? 'personal',
  );
  const [color, setColor] = useState(event?.color ?? 'indigo');
  const [location, setLocation] = useState(event?.location ?? '');
  const [description, setDescription] = useState(
    event?.description ?? event?.notes ?? '',
  );

  const [recurrenceFreq, setRecurrenceFreq] = useState<CalendarRecurrenceFrequency>(
    initialRecurrence?.freq ?? 'none',
  );
  const [interval, setIntervalValue] = useState(
    String(initialRecurrence?.interval ?? 1),
  );
  const [byWeekday, setByWeekday] = useState<CalendarWeekday[]>(
    initialRecurrence?.byWeekday?.length
      ? [...initialRecurrence.byWeekday]
      : [getWeekdayFromIso(initialDate)],
  );
  const [endType, setEndType] = useState<CalendarRecurrenceEndType>(
    initialRecurrence?.endType ?? 'never',
  );
  const [until, setUntil] = useState(initialRecurrence?.until ?? '');
  const [count, setCount] = useState(String(initialRecurrence?.count ?? 10));
  const [reminders, setReminders] = useState<number[]>(
    event?.reminders ? [...event.reminders] : [],
  );

  const [scope, setScope] = useState<CalendarEditScope>('single');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const deleteConfirmRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const errorId = useId();

  const titleText = mode === 'create' ? 'Nuevo evento' : 'Editar evento';
  const recurrenceLocked = canScopeSeries && scope === 'single';

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      titleRef.current?.focus();
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      restoreFocusRef.current?.focus();
    };
  }, []);

  useEffect(() => {
    if (confirmingDelete) {
      const timer = window.setTimeout(() => deleteConfirmRef.current?.focus(), 0);
      return () => window.clearTimeout(timer);
    }
  }, [confirmingDelete]);

  const toggleWeekday = (day: CalendarWeekday) => {
    setByWeekday((prev) =>
      prev.includes(day) ? prev.filter((value) => value !== day) : [...prev, day],
    );
  };

  const toggleReminder = (minutes: number) => {
    setReminders((prev) =>
      prev.includes(minutes)
        ? prev.filter((value) => value !== minutes)
        : [...prev, minutes],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Ingresá un título para el evento.');
      titleRef.current?.focus();
      return;
    }
    if (!parseIsoDateLocal(date)) {
      setError('Elegí una fecha válida.');
      return;
    }

    const cleanTime = allDay ? '' : time.trim();
    const cleanEndTime = allDay ? '' : endTime.trim();
    if (!cleanTime && cleanEndTime) {
      setError('Ingresá una hora de inicio o quitá la hora de fin.');
      return;
    }
    if (cleanTime && cleanEndTime && cleanEndTime <= cleanTime) {
      setError('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    let recurrence: CalendarRecurrence | undefined;
    if (recurrenceFreq !== 'none') {
      const intervalNumber = Number(interval);
      if (!Number.isInteger(intervalNumber) || intervalNumber < 1 || intervalNumber > 99) {
        setError('La repetición debe indicar cada cuánto (entre 1 y 99).');
        return;
      }
      if (recurrenceFreq === 'weekly' && byWeekday.length === 0) {
        setError('Elegí al menos un día de la semana para la repetición.');
        return;
      }

      let untilValue: string | undefined;
      let countValue: number | undefined;
      if (endType === 'until') {
        if (!parseIsoDateLocal(until)) {
          setError('Elegí una fecha de finalización válida.');
          return;
        }
        untilValue = until;
      }
      if (endType === 'count') {
        const countNumber = Number(count);
        if (!Number.isInteger(countNumber) || countNumber < 1) {
          setError('Ingresá al menos una repetición.');
          return;
        }
        countValue = countNumber;
      }

      recurrence = {
        freq: recurrenceFreq,
        interval: intervalNumber,
        ...(recurrenceFreq === 'weekly'
          ? {
              byWeekday: [...byWeekday].sort(
                (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
              ),
            }
          : {}),
        endType,
        ...(untilValue ? { until: untilValue } : {}),
        ...(countValue ? { count: countValue } : {}),
        ...(initialRecurrence?.exceptions?.length
          ? { exceptions: [...initialRecurrence.exceptions] }
          : {}),
      };
    }

    const cleanDescription = description.trim();
    const draft: CalendarEventDraft = {
      title: cleanTitle,
      date,
      ...(allDay
        ? { allDay: true }
        : {
            time: cleanTime || undefined,
            endTime: cleanEndTime || undefined,
          }),
      location: location.trim() || undefined,
      description: cleanDescription || undefined,
      notes: cleanDescription || undefined,
      category,
      color,
      recurrence,
      reminders:
        reminders.length > 0 ? [...reminders].sort((a, b) => a - b) : undefined,
    };
    onSave(draft, canScopeSeries ? scope : 'single');
  };

  const intervalUnit =
    recurrenceFreq === 'daily'
      ? 'día(s)'
      : recurrenceFreq === 'weekly'
        ? 'semana(s)'
        : recurrenceFreq === 'monthly'
          ? 'mes(es)'
          : 'año(s)';

  const deleteTargetLabel = canScopeSeries
    ? scope === 'series'
      ? 'toda la serie'
      : 'solo este evento'
    : 'este evento';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="my-auto w-full max-w-2xl rounded-2xl border border-line bg-surface p-4 text-ink shadow-soft sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-ink">
              {titleText}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Completá los datos del evento y, si corresponde, su repetición.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de evento"
            className="rounded-lg p-1.5 text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="cancel" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="calendar-event-title"
              className="mb-1 block text-xs font-semibold text-ink-soft"
            >
              Título
            </label>
            <input
              ref={titleRef}
              id="calendar-event-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Turno médico, reunión, entrega..."
              aria-invalid={Boolean(error && !title.trim())}
              aria-describedby={error ? errorId : undefined}
              className={INPUT_CLASS}
            />
          </div>

          {canScopeSeries && (
            <fieldset className="rounded-xl border border-line bg-surface-2/50 p-3">
              <legend className="px-1 text-xs font-semibold text-ink-soft">
                Aplicar cambios a
              </legend>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent-ink">
                  <input
                    type="radio"
                    name="calendar-edit-scope"
                    value="single"
                    checked={scope === 'single'}
                    onChange={() => setScope('single')}
                    className="accent-[var(--accent)]"
                  />
                  Este evento
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent-ink">
                  <input
                    type="radio"
                    name="calendar-edit-scope"
                    value="series"
                    checked={scope === 'series'}
                    onChange={() => setScope('series')}
                    className="accent-[var(--accent)]"
                  />
                  Toda la serie
                </label>
              </div>
              <p className="mt-2 text-xs text-muted">
                {scope === 'single'
                  ? 'Los cambios valen solo para esta fecha. El resto de la serie se mantiene.'
                  : 'Los cambios se aplican a todas las repeticiones de la serie.'}
              </p>
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="calendar-event-date"
                className="mb-1 block text-xs font-semibold text-ink-soft"
              >
                Fecha
              </label>
              <input
                id="calendar-event-date"
                type="date"
                value={date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setDate(nextDate);
                  if (!initialRecurrence && nextDate && parseIsoDateLocal(nextDate)) {
                    setByWeekday([getWeekdayFromIso(nextDate)]);
                  }
                }}
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-1 py-2 text-sm font-medium text-ink-soft">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 rounded border-line accent-[var(--accent)]"
                />
                Todo el día
              </label>
            </div>
          </div>

          {!allDay && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="calendar-event-time"
                  className="mb-1 block text-xs font-semibold text-ink-soft"
                >
                  Hora de inicio
                </label>
                <input
                  id="calendar-event-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="calendar-event-end-time"
                  className="mb-1 block text-xs font-semibold text-ink-soft"
                >
                  Hora de fin
                </label>
                <input
                  id="calendar-event-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="calendar-event-category"
                className="mb-1 block text-xs font-semibold text-ink-soft"
              >
                Categoría
              </label>
              <select
                id="calendar-event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                className={INPUT_CLASS}
              >
                {(Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {CALENDAR_CATEGORY_LABELS[cat]}
                    </option>
                  ),
                )}
              </select>
            </div>

            <fieldset>
              <legend className="mb-1 block text-xs font-semibold text-ink-soft">
                Color
              </legend>
              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                {CALENDAR_COLOR_ORDER.map((value) => {
                  const style = CALENDAR_COLOR_STYLES[value];
                  const selected = color === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      title={style.label}
                      aria-label={`Color ${style.label}`}
                      aria-pressed={selected}
                      onClick={() => setColor(value)}
                      className={`h-7 w-7 rounded-full border-2 transition ${style.dot} ${
                        selected
                          ? 'scale-110 border-ink ring-2 ring-accent/50 ring-offset-2 ring-offset-surface'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    />
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div>
            <label
              htmlFor="calendar-event-location"
              className="mb-1 block text-xs font-semibold text-ink-soft"
            >
              Ubicación (opcional)
            </label>
            <input
              id="calendar-event-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej. Consultorio, oficina, dirección..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="calendar-event-description"
              className="mb-1 block text-xs font-semibold text-ink-soft"
            >
              Notas y descripción (opcional)
            </label>
            <textarea
              id="calendar-event-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalle, teléfono, recordatorio..."
              className={`${INPUT_CLASS} resize-y`}
            />
          </div>

          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-xs font-semibold text-ink-soft">
              Repetición
            </legend>
            {recurrenceLocked ? (
              <p className="text-xs text-muted">
                Estás editando solo este evento. Para cambiar la repetición, elegí
                «Toda la serie» arriba.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="calendar-event-recurrence"
                      className="mb-1 block text-xs font-semibold text-ink-soft"
                    >
                      Se repite
                    </label>
                    <select
                      id="calendar-event-recurrence"
                      value={recurrenceFreq}
                      onChange={(e) => {
                        const next = e.target.value as CalendarRecurrenceFrequency;
                        setRecurrenceFreq(next);
                        if (next === 'weekly' && byWeekday.length === 0) {
                          setByWeekday([getWeekdayFromIso(date)]);
                        }
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="none">No se repite</option>
                      <option value="daily">Todos los días</option>
                      <option value="weekly">Todas las semanas</option>
                      <option value="monthly">Todos los meses</option>
                      <option value="yearly">Todos los años</option>
                    </select>
                  </div>

                  {recurrenceFreq !== 'none' && (
                    <div>
                      <label
                        htmlFor="calendar-event-interval"
                        className="mb-1 block text-xs font-semibold text-ink-soft"
                      >
                        Cada
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="calendar-event-interval"
                          type="number"
                          min={1}
                          max={99}
                          step={1}
                          value={interval}
                          onChange={(e) => setIntervalValue(e.target.value)}
                          className={`${INPUT_CLASS} w-24`}
                        />
                        <span className="text-xs text-muted">{intervalUnit}</span>
                      </div>
                    </div>
                  )}
                </div>

                {recurrenceFreq === 'weekly' && (
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-ink-soft">
                      Días de la semana
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CALENDAR_WEEKDAY_OPTIONS.map((option) => {
                        const active = byWeekday.includes(option.value);
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            aria-label={option.label}
                            title={option.label}
                            onClick={() => toggleWeekday(option.value)}
                            className={`min-w-11 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                              active
                                ? 'border-accent bg-accent-soft text-accent-ink'
                                : 'border-line bg-surface-2 text-muted hover:text-ink'
                            }`}
                          >
                            {option.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {recurrenceFreq !== 'none' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="calendar-event-end-type"
                        className="mb-1 block text-xs font-semibold text-ink-soft"
                      >
                        Finaliza
                      </label>
                      <select
                        id="calendar-event-end-type"
                        value={endType}
                        onChange={(e) => {
                          const next = e.target.value as CalendarRecurrenceEndType;
                          setEndType(next);
                          if (next === 'until' && !until) {
                            setUntil(addDaysIso(date, 30));
                          }
                        }}
                        className={INPUT_CLASS}
                      >
                        <option value="never">Nunca</option>
                        <option value="until">En una fecha</option>
                        <option value="count">Después de N veces</option>
                      </select>
                    </div>

                    {endType === 'until' && (
                      <div>
                        <label
                          htmlFor="calendar-event-until"
                          className="mb-1 block text-xs font-semibold text-ink-soft"
                        >
                          Hasta el día
                        </label>
                        <input
                          id="calendar-event-until"
                          type="date"
                          value={until}
                          min={date}
                          onChange={(e) => setUntil(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                    )}

                    {endType === 'count' && (
                      <div>
                        <label
                          htmlFor="calendar-event-count"
                          className="mb-1 block text-xs font-semibold text-ink-soft"
                        >
                          Cantidad de veces
                        </label>
                        <input
                          id="calendar-event-count"
                          type="number"
                          min={1}
                          max={999}
                          step={1}
                          value={count}
                          onChange={(e) => setCount(e.target.value)}
                          className={`${INPUT_CLASS} w-28`}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </fieldset>

          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-xs font-semibold text-ink-soft">
              Recordatorios
            </legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {CALENDAR_REMINDER_OPTIONS.map((option) => (
                <label
                  key={option.minutes}
                  className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-soft"
                >
                  <input
                    type="checkbox"
                    checked={reminders.includes(option.minutes)}
                    onChange={() => toggleReminder(option.minutes)}
                    className="h-4 w-4 rounded border-line accent-[var(--accent)]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {reminders.some(
              (minutes) => !CALENDAR_REMINDER_OPTIONS.some((o) => o.minutes === minutes),
            ) && (
              <p className="mt-2 text-[11px] text-muted">
                Se conservan recordatorios personalizados ya guardados en este evento.
              </p>
            )}
          </fieldset>

          {error && (
            <p
              id={errorId}
              role="alert"
              className="rounded-xl border border-danger/35 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
            >
              {error}
            </p>
          )}

          {confirmingDelete ? (
            <div className="rounded-xl border border-danger/35 bg-danger-soft p-3">
              <p className="text-sm font-semibold text-danger">
                ¿Eliminar {deleteTargetLabel}?
              </p>
              <p className="mt-0.5 text-xs text-danger/85">
                {scope === 'series' && canScopeSeries
                  ? 'Se borrarán todas las repeticiones y excepciones de la serie.'
                  : 'Podés deshacerlo desde el aviso si fue un error.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  ref={deleteConfirmRef}
                  type="button"
                  onClick={() => onDelete?.(canScopeSeries ? scope : 'single')}
                  className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  Sí, eliminar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:bg-surface-2"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            {mode === 'edit' && onDelete && !confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="rounded-xl border border-danger/35 px-3 py-2 text-xs font-semibold text-danger transition hover:bg-danger-soft"
              >
                Eliminar
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-soft transition hover:bg-surface-2"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-on shadow-sm transition hover:brightness-110"
              >
                {mode === 'create' ? 'Guardar evento' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
