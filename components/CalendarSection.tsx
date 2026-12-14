'use client';

import React, { useMemo, useState } from 'react';
import {
  addDaysIso,
  addMonthsIso,
  buildCalendarEntriesForRange,
  buildMonthGridIso,
  buildWeekDaysIso,
  CALENDAR_CATEGORY_LABELS,
  CALENDAR_OVERLAY_LABELS,
  formatDayShortAr,
  formatFullDateAr,
  formatMonthYearAr,
  loadCalendarEvents,
  loadCalendarOverlays,
  saveCalendarEvents,
  saveCalendarOverlays,
  toIsoDateLocal,
  type CalendarDisplayEntry,
  type CalendarEventCategory,
  type CalendarEventItem,
  type CalendarOverlayCandidate,
  type CalendarOverlaySettings,
  type CalendarOverlaySource,
} from '@/lib/calendarAgenda';
import type { CardAccentColor } from '@/lib/types';
import { useToast, useUI } from '@/state/AppProvider';

type CalendarViewMode = 'month' | 'week';

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const ACCENT_OPTIONS: Array<{ value: CardAccentColor; label: string; dot: string }> = [
  { value: 'indigo', label: 'Índigo', dot: 'bg-indigo-500' },
  { value: 'emerald', label: 'Esmeralda', dot: 'bg-emerald-500' },
  { value: 'amber', label: 'Ámbar', dot: 'bg-amber-500' },
  { value: 'rose', label: 'Coral', dot: 'bg-rose-500' },
  { value: 'sky', label: 'Cielo', dot: 'bg-sky-500' },
  { value: 'violet', label: 'Violeta', dot: 'bg-violet-500' },
  { value: 'slate', label: 'Neutro', dot: 'bg-slate-500' },
];

const BADGE_CLASSES: Record<CardAccentColor, string> = {
  accent:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  high:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  medium:
    'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  low:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  urgent:
    'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  neutral:
    'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  indigo:
    'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  emerald:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  amber:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  rose:
    'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  sky:
    'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  violet:
    'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  slate:
    'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
};

export interface CalendarSectionProps {
  externalEvents?: CalendarEventItem[];
  onChangeExternalEvents?: (next: CalendarEventItem[]) => void;
  overlayCandidates?: CalendarOverlayCandidate[];
}

export function CalendarSection({
  externalEvents,
  onChangeExternalEvents,
  overlayCandidates = [],
}: CalendarSectionProps) {
  const ui = useUI();
  const { showToast } = useToast();

  const todayIso = useMemo(() => toIsoDateLocal(new Date()), []);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [localEvents, setLocalEvents] = useState<CalendarEventItem[]>(() =>
    loadCalendarEvents(),
  );
  const [overlays, setOverlays] = useState<CalendarOverlaySettings>(() =>
    loadCalendarOverlays(),
  );

  // Formulario rápido de nuevo evento
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayIso);
  const [eventTime, setEventTime] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('personal');
  const [color, setColor] = useState<CardAccentColor>('indigo');
  const [notes, setNotes] = useState('');

  const events = externalEvents ?? localEvents;

  const commitEvents = (next: CalendarEventItem[]) => {
    setLocalEvents(next);
    saveCalendarEvents(next);
    onChangeExternalEvents?.(next);
  };

  const selectDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    setEventDate(nextDate);
  };

  const monthCells = useMemo(() => buildMonthGridIso(anchorDate), [anchorDate]);
  const weekDays = useMemo(() => buildWeekDaysIso(anchorDate), [anchorDate]);

  const visibleDays = useMemo(
    () => (viewMode === 'month' ? monthCells.map((c) => c.date) : weekDays),
    [viewMode, monthCells, weekDays],
  );

  const entriesByDate = useMemo(() => {
    if (visibleDays.length === 0) return {};
    const startIso = visibleDays[0];
    const endIso = visibleDays[visibleDays.length - 1];
    return buildCalendarEntriesForRange({
      startIso,
      endIso,
      events,
      overlays,
      candidates: overlayCandidates,
    });
  }, [visibleDays, events, overlays, overlayCandidates]);

  const selectedEntries: CalendarDisplayEntry[] = useMemo(() => {
    const built = buildCalendarEntriesForRange({
      startIso: selectedDate,
      endIso: selectedDate,
      events,
      overlays,
      candidates: overlayCandidates,
    });
    return built[selectedDate] ?? [];
  }, [selectedDate, events, overlays, overlayCandidates]);

  const handlePrev = () => {
    const nextAnchor =
      viewMode === 'month' ? addMonthsIso(anchorDate, -1) : addDaysIso(anchorDate, -7);
    setAnchorDate(nextAnchor);
    selectDate(nextAnchor);
  };

  const handleNext = () => {
    const nextAnchor =
      viewMode === 'month' ? addMonthsIso(anchorDate, 1) : addDaysIso(anchorDate, 7);
    setAnchorDate(nextAnchor);
    selectDate(nextAnchor);
  };

  const handleToday = () => {
    setAnchorDate(todayIso);
    selectDate(todayIso);
  };

  const toggleOverlay = (source: CalendarOverlaySource) => {
    const next: CalendarOverlaySettings = {
      ...overlays,
      [source]: !overlays[source],
    };
    setOverlays(next);
    saveCalendarOverlays(next);
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('Ingresá un título para el evento');
      return;
    }
    const now = Date.now();
    const newItem: CalendarEventItem = {
      id: `cal_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      date: eventDate || selectedDate || todayIso,
      time: eventTime.trim() ? eventTime.trim() : undefined,
      category,
      color,
      notes: notes.trim() ? notes.trim() : undefined,
      completed: false,
      createdAt: now,
      updatedAt: now,
    };

    const nextList = [...events, newItem];
    commitEvents(nextList);
    selectDate(newItem.date);
    setAnchorDate(newItem.date);
    setTitle('');
    setEventTime('');
    setNotes('');
    showToast('Evento agregado a la agenda');
  };

  const handleToggleCompleted = (eventId: string) => {
    const nextList = events.map((ev) =>
      ev.id === eventId
        ? { ...ev, completed: !ev.completed, updatedAt: Date.now() }
        : ev,
    );
    commitEvents(nextList);
  };

  const handleDeleteEvent = (eventId: string) => {
    const nextList = events.filter((ev) => ev.id !== eventId);
    commitEvents(nextList);
    showToast('Evento eliminado');
  };

  const headerPeriodLabel = useMemo(() => {
    if (viewMode === 'month') {
      const label = formatMonthYearAr(anchorDate);
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
    const first = weekDays[0];
    const last = weekDays[weekDays.length - 1];
    return `Semana: ${formatDayShortAr(first)} — ${formatDayShortAr(last)}`;
  }, [viewMode, anchorDate, weekDays]);

  return (
    <section className="space-y-5">
      {/* Encabezado del módulo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Calendario y Agenda
            </h2>
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
              {headerPeriodLabel}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Organizá tus eventos y superponé vencimientos y recordatorios clave de DEPA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${viewMode === 'month'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
                }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${viewMode === 'week'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
                }`}
            >
              Semanal
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrev}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Anterior
          </button>
          <button
            type="button"
            onClick={handleToday}
            className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Siguiente
          </button>

          <button
            type="button"
            onClick={() => ui.setView('home')}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Inicio
          </button>
        </div>
      </div>

      {/* Interruptores de superposición de fechas clave */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Superponer en calendario:
        </span>
        {(Object.keys(CALENDAR_OVERLAY_LABELS) as CalendarOverlaySource[]).map(
          (src) => {
            const active = overlays[src];
            return (
              <button
                key={src}
                type="button"
                onClick={() => toggleOverlay(src)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${active
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 bg-transparent text-slate-500 dark:text-slate-400 opacity-75'
                  }`}
              >
                {active ? '✓ ' : '+ '}
                {CALENDAR_OVERLAY_LABELS[src]}
              </button>
            );
          },
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Grilla mensual o semanal */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm lg:col-span-8">
          <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            {WEEKDAY_HEADERS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {viewMode === 'month' ? (
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map(({ date, inCurrentMonth }) => {
                const dayEntries = entriesByDate[date] ?? [];
                const isToday = date === todayIso;
                const isSelected = date === selectedDate;
                const dayNumber = Number(date.slice(-2));

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => selectDate(date)}
                    className={`flex min-h-[84px] flex-col rounded-xl border p-1.5 text-left transition ${isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-500/5'
                        : 'border-slate-200/70 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      } ${!inCurrentMonth ? 'opacity-45' : ''}`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isToday
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-700 dark:text-slate-200'
                          }`}
                      >
                        {dayNumber}
                      </span>
                      {dayEntries.length > 0 && (
                        <span className="text-[10px] font-medium text-slate-400">
                          {dayEntries.length}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex w-full flex-col gap-1 overflow-hidden">
                      {dayEntries.slice(0, 2).map((entry) => (
                        <span
                          key={entry.id}
                          className={`truncate rounded border px-1.5 py-0.5 text-[10px] font-medium ${BADGE_CLASSES[entry.color]
                            } ${entry.done ? 'line-through opacity-60' : ''}`}
                        >
                          {entry.time ? `${entry.time} ` : ''}
                          {entry.title}
                        </span>
                      ))}
                      {dayEntries.length > 2 && (
                        <span className="px-1 text-[10px] text-slate-400">
                          +{dayEntries.length - 2} más
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              {weekDays.map((date) => {
                const dayEntries = entriesByDate[date] ?? [];
                const isToday = date === todayIso;
                const isSelected = date === selectedDate;

                return (
                  <div
                    key={date}
                    onClick={() => selectDate(date)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectDate(date);
                      }
                    }}
                    className={`flex min-h-[160px] cursor-pointer flex-col rounded-xl border p-2 transition ${isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-500/5'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {formatDayShortAr(date)}
                      </span>
                      {isToday && (
                        <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Hoy
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5">
                      {dayEntries.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Sin actividades</p>
                      ) : (
                        dayEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className={`rounded-lg border px-2 py-1 text-xs ${BADGE_CLASSES[entry.color]
                              } ${entry.done ? 'line-through opacity-60' : ''}`}
                          >
                            <div className="font-semibold leading-tight">
                              {entry.time ? `${entry.time} · ` : ''}
                              {entry.title}
                            </div>
                            {entry.subtitle && (
                              <div className="mt-0.5 truncate text-[10px] opacity-80">
                                {entry.subtitle}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Columna derecha: Agenda del día + Alta rápida de evento */}
        <div className="space-y-4 lg:col-span-4">
          {/* Alta de evento */}
          <form
            onSubmit={handleCreateEvent}
            className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Nuevo evento en agenda
            </h3>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Título
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Turno médico, reunión, entrega..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Fecha
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    if (nextDate) {
                      selectDate(nextDate);
                      setAnchorDate(nextDate);
                    } else {
                      setEventDate('');
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Hora (opcional)
                </label>
                <input
                  type="time"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as CalendarEventCategory)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                >
                  {(
                    Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {CALENDAR_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Color
                </label>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.label}
                      onClick={() => setColor(opt.value)}
                      className={`h-5 w-5 rounded-full ${opt.dot} transition ${color === opt.value
                          ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-slate-900'
                          : 'opacity-70 hover:opacity-100'
                        }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Notas (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalle breve o recordatorio..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              Guardar evento
            </button>
          </form>

          {/* Detalle del día seleccionado */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold capitalize text-slate-900 dark:text-slate-100">
                {formatFullDateAr(selectedDate)}
              </h3>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {selectedEntries.length}
              </span>
            </div>

            {selectedEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-400">
                No hay eventos ni fechas superpuestas para este día.
              </p>
            ) : (
              <ul className="space-y-2">
                {selectedEntries.map((entry) => {
                  const isOwnEvent = entry.kind === 'event' && entry.eventRef;
                  return (
                    <li
                      key={entry.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 ${BADGE_CLASSES[entry.color]
                        }`}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {isOwnEvent && entry.eventRef ? (
                          <input
                            type="checkbox"
                            checked={Boolean(entry.eventRef.completed)}
                            onChange={() => handleToggleCompleted(entry.eventRef!.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600"
                          />
                        ) : (
                          <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-current" />
                        )}
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-semibold ${entry.done ? 'line-through opacity-65' : ''
                              }`}
                          >
                            {entry.time ? `${entry.time} · ` : ''}
                            {entry.title}
                          </div>
                          {entry.subtitle && (
                            <div className="mt-0.5 text-[11px] opacity-85">
                              {entry.subtitle}
                            </div>
                          )}
                        </div>
                      </div>

                      {isOwnEvent && entry.eventRef && (
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(entry.eventRef!.id)}
                          title="Eliminar evento"
                          className="shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold opacity-75 hover:bg-black/10 dark:hover:bg-white/10 hover:opacity-100"
                        >
                          Borrar
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}