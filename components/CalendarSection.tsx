'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDaysIso,
  addMonthsIso,
  buildCalendarEntriesForRange,
  buildMonthGridIso,
  buildWeekDaysIso,
  CALENDAR_CATEGORY_LABELS,
  CALENDAR_OVERLAY_LABELS,
  deleteCalendarEventFromList,
  formatDayShortAr,
  formatFullDateAr,
  formatMonthYearAr,
  isRecurringEvent,
  loadCalendarEvents,
  loadCalendarOverlays,
  parseIsoDateLocal,
  saveCalendarEventDraft,
  saveCalendarEvents,
  saveCalendarOverlays,
  toIsoDateLocal,
  toggleCalendarEventCompleted,
  type CalendarDisplayEntry,
  type CalendarEditScope,
  type CalendarEventCategory,
  type CalendarEventDraft,
  type CalendarEventItem,
  type CalendarOverlayCandidate,
  type CalendarOverlaySettings,
  type CalendarOverlaySource,
} from '@/lib/calendarAgenda';
import type { CardAccentColor, View } from '@/lib/types';
import { useToast, useUI } from '@/state/AppProvider';
import { CalendarEventModal } from './CalendarEventModal';
import { CALENDAR_COLOR_ORDER, CALENDAR_COLOR_STYLES } from './calendarTheme';
import { Icon } from './Icon';

type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

type EditorState =
  | { mode: 'create'; date: string; time?: string }
  | { mode: 'edit'; event: CalendarEventItem; occurrenceDate?: string };

const VIEW_OPTIONS: Array<{
  value: CalendarViewMode;
  label: string;
  shortcut: string;
}> = [
  { value: 'month', label: 'Mensual', shortcut: 'm' },
  { value: 'week', label: 'Semanal', shortcut: 'w' },
  { value: 'day', label: 'Diaria', shortcut: 'd' },
  { value: 'agenda', label: 'Agenda', shortcut: 'a' },
];

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const HOUR_HEIGHT = 52;
const AGENDA_DAYS = 30;
const MONTH_VISIBLE_ENTRIES = 3;

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const OVERLAY_ORIGIN_LABELS: Record<CalendarOverlaySource, string> = {
  tasks: 'Tareas',
  recurring: 'Finanzas',
  cards: 'Finanzas',
  maintenance: 'Mi Hogar',
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function padHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function weekdayShortEs(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return '';
  return dt.toLocaleDateString('es-AR', { weekday: 'short' });
}

function parseTimeToMinutes(value?: string): number | null {
  if (!value) return null;
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function eventTimeLabel(entry: CalendarDisplayEntry): string {
  if (entry.allDay || !entry.time) return 'Todo el día';
  return entry.endTime ? `${entry.time}–${entry.endTime}` : entry.time;
}

interface PositionedTimedEntry {
  entry: CalendarDisplayEntry;
  top: number;
  height: number;
  leftPercent: number;
  widthPercent: number;
}

function layoutTimedEntries(entries: CalendarDisplayEntry[]): PositionedTimedEntry[] {
  const items = entries
    .filter((entry) => !entry.allDay && Boolean(entry.time))
    .map((entry) => {
      const start = parseTimeToMinutes(entry.time) ?? 0;
      const rawEnd = parseTimeToMinutes(entry.endTime) ?? start + 60;
      const end =
        rawEnd > start ? Math.min(rawEnd, 1440) : Math.min(start + 60, 1440);
      return { entry, start, end };
    })
    .sort(
      (a, b) =>
        a.start - b.start ||
        a.end - b.end ||
        a.entry.title.localeCompare(b.entry.title, 'es'),
    );

  const out: PositionedTimedEntry[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    const laneEnds: number[] = [];
    const withLanes = cluster.map((item) => {
      let lane = laneEnds.findIndex((end) => end <= item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      return { ...item, lane };
    });
    const lanes = Math.max(1, laneEnds.length);
    for (const item of withLanes) {
      out.push({
        entry: item.entry,
        top: (item.start / 60) * HOUR_HEIGHT,
        height: Math.max(24, ((item.end - item.start) / 60) * HOUR_HEIGHT - 2),
        leftPercent: (item.lane / lanes) * 100,
        widthPercent: 100 / lanes,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.start >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();
  return out;
}

export interface CalendarSectionProps {
  externalEvents?: CalendarEventItem[];
  onChangeExternalEvents?: (next: CalendarEventItem[]) => void;
  overlayCandidates?: CalendarOverlayCandidate[];
  resolveOverlayCandidates?: (
    startIso: string,
    endIso: string,
  ) => CalendarOverlayCandidate[];
  onToggleOverlayTask?: (taskId: string) => void;
}

interface MonthGridProps {
  monthCells: Array<{ date: string; inCurrentMonth: boolean }>;
  entriesByDate: Record<string, CalendarDisplayEntry[]>;
  selectedDate: string;
  todayIso: string;
  onOpenDay: (date: string) => void;
  onEntryActivate: (entry: CalendarDisplayEntry) => void;
}

function MonthGrid({
  monthCells,
  entriesByDate,
  selectedDate,
  todayIso,
  onOpenDay,
  onEntryActivate,
}: MonthGridProps) {
  return (
    <section
      aria-label="Vista mensual del calendario"
      className="rounded-2xl border border-line bg-surface p-3 shadow-soft sm:p-4"
    >
      <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-xs font-semibold text-muted">
        {WEEKDAY_HEADERS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {monthCells.map(({ date, inCurrentMonth }) => {
          const dayEntries = entriesByDate[date] ?? [];
          const isToday = date === todayIso;
          const isSelected = date === selectedDate;
          const dayNumber = Number(date.slice(-2));
          const visibleEntries = dayEntries.slice(0, MONTH_VISIBLE_ENTRIES);
          const hiddenCount = dayEntries.length - visibleEntries.length;

          return (
            <div
              key={date}
              onClick={(e) => {
                if (e.target === e.currentTarget) onOpenDay(date);
              }}
              className={`flex min-h-[118px] flex-col rounded-xl border p-1.5 transition ${
                isSelected
                  ? 'border-accent bg-accent-soft/45 ring-2 ring-accent/25'
                  : 'border-line bg-surface hover:border-line-strong'
              } ${inCurrentMonth ? '' : 'opacity-50'}`}
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onOpenDay(date)}
                  aria-label={`Abrir panel del día ${formatFullDateAr(date)}`}
                  aria-current={isToday ? 'date' : undefined}
                  className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-bold transition hover:bg-surface-2 ${
                    isToday
                      ? 'bg-accent text-accent-on hover:brightness-110'
                      : 'text-ink-soft'
                  }`}
                >
                  {dayNumber}
                </button>
                {dayEntries.length > 0 && (
                  <span
                    className="text-[11px] font-semibold text-muted"
                    aria-hidden="true"
                  >
                    {dayEntries.length}
                  </span>
                )}
              </div>

              <div className="mt-1 flex min-h-0 flex-1 flex-col gap-1">
                {visibleEntries.map((entry) => {
                  const style =
                    CALENDAR_COLOR_STYLES[entry.color] ?? CALENDAR_COLOR_STYLES.indigo;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEntryActivate(entry);
                      }}
                      title={`${entry.title} — ${eventTimeLabel(entry)}`}
                      className={`w-full truncate rounded-md border-l-2 px-1.5 py-0.5 text-left text-xs font-medium leading-tight transition hover:brightness-95 ${style.chip} ${
                        entry.done ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {entry.time && !entry.allDay ? `${entry.time} ` : ''}
                      {entry.title}
                    </button>
                  );
                })}
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDay(date);
                    }}
                    aria-label={`Ver los ${dayEntries.length} eventos del ${formatFullDateAr(date)}`}
                    className="rounded-md px-1.5 py-0.5 text-left text-xs font-semibold text-accent transition hover:bg-accent-soft"
                  >
                    +{hiddenCount} más
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface TimeGridViewProps {
  days: string[];
  entriesByDate: Record<string, CalendarDisplayEntry[]>;
  todayIso: string;
  selectedDate: string;
  now: Date;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onOpenDay: (date: string) => void;
  onEntryActivate: (entry: CalendarDisplayEntry) => void;
}

function TimeGridView({
  days,
  entriesByDate,
  todayIso,
  selectedDate,
  now,
  scrollRef,
  onOpenDay,
  onEntryActivate,
}: TimeGridViewProps) {
  const columnsTemplate = `64px repeat(${days.length}, minmax(0, 1fr))`;
  const dayEntries = days.map((date) => entriesByDate[date] ?? []);
  const allDayByDay = dayEntries.map((entries) =>
    entries.filter((entry) => entry.allDay || !entry.time),
  );
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return (
    <section
      aria-label={days.length === 1 ? 'Vista diaria del calendario' : 'Vista semanal del calendario'}
      className="rounded-2xl border border-line bg-surface p-3 shadow-soft sm:p-4"
    >
      <div className="overflow-x-auto">
        <div className={days.length === 1 ? 'min-w-0' : 'min-w-[760px]'}>
          <div
            className="grid border-b border-line"
            style={{ gridTemplateColumns: columnsTemplate }}
          >
            <div aria-hidden="true" />
            {days.map((date) => {
              const isToday = date === todayIso;
              const dayNumber = Number(date.slice(-2));
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => onOpenDay(date)}
                  aria-label={`Abrir panel del día ${formatFullDateAr(date)}`}
                  className={`flex flex-col items-center gap-0.5 border-l border-line px-2 py-2 text-center transition hover:bg-surface-2 ${
                    date === selectedDate ? 'bg-accent-soft/60' : ''
                  }`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {weekdayShortEs(date)}
                  </span>
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                      isToday ? 'bg-accent text-accent-on' : 'text-ink'
                    }`}
                  >
                    {dayNumber}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            ref={scrollRef}
            className="max-h-[min(70vh,760px)] overflow-y-auto overscroll-contain"
          >
            <div
              className="grid border-b border-line bg-surface-2/45"
              style={{ gridTemplateColumns: columnsTemplate }}
            >
              <div className="px-2 py-1.5 text-right text-[11px] font-medium text-muted">
                Todo el día
              </div>
              {days.map((date, idx) => (
                <div
                  key={date}
                  className="min-h-[44px] space-y-1 border-l border-line p-1"
                >
                  {allDayByDay[idx].length === 0 ? (
                    <span className="sr-only">Sin eventos de todo el día</span>
                  ) : (
                    allDayByDay[idx].map((entry) => {
                      const style =
                        CALENDAR_COLOR_STYLES[entry.color] ??
                        CALENDAR_COLOR_STYLES.indigo;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => onEntryActivate(entry)}
                          title={`${entry.title} — ${eventTimeLabel(entry)}`}
                          className={`block w-full truncate rounded-md border-l-2 px-1.5 py-1 text-left text-xs font-medium transition hover:brightness-95 ${style.chip} ${
                            entry.done ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {entry.title}
                        </button>
                      );
                    })
                  )}
                </div>
              ))}
            </div>

            <div className="grid" style={{ gridTemplateColumns: columnsTemplate }}>
              <div
                aria-hidden="true"
                className="relative"
                style={{ height: 24 * HOUR_HEIGHT }}
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="border-b border-line/70 pr-2 text-right text-[11px] leading-none text-muted"
                    style={{ height: HOUR_HEIGHT }}
                  >
                    <span className="relative -top-1.5 inline-block">
                      {padHour(hour)}
                    </span>
                  </div>
                ))}
              </div>

              {days.map((date, idx) => {
                const isToday = date === todayIso;
                const positioned = layoutTimedEntries(dayEntries[idx]);
                return (
                  <div
                    key={date}
                    onClick={(e) => {
                      if (e.target === e.currentTarget) onOpenDay(date);
                    }}
                    className="relative border-l border-line"
                    style={{
                      height: 24 * HOUR_HEIGHT,
                      backgroundImage:
                        'linear-gradient(to bottom, var(--line) 1px, transparent 1px)',
                      backgroundSize: `100% ${HOUR_HEIGHT}px`,
                    }}
                  >
                    {positioned.map(
                      ({ entry, top, height, leftPercent, widthPercent }) => {
                        const style =
                          CALENDAR_COLOR_STYLES[entry.color] ??
                          CALENDAR_COLOR_STYLES.indigo;
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEntryActivate(entry);
                            }}
                            title={`${entry.title} · ${eventTimeLabel(entry)}${
                              entry.location ? ` · ${entry.location}` : ''
                            }`}
                            className={`absolute z-10 overflow-hidden rounded-lg border-l-[3px] px-1.5 py-0.5 text-left text-xs shadow-sm transition ${style.block} ${
                              entry.done ? 'line-through opacity-60' : ''
                            }`}
                            style={{
                              top: top + 1,
                              height,
                              left: `calc(${leftPercent}% + 2px)`,
                              width: `calc(${widthPercent}% - 4px)`,
                            }}
                          >
                            <div className="truncate font-semibold leading-tight">
                              {entry.title}
                            </div>
                            <div className="truncate text-[11px] opacity-80">
                              {eventTimeLabel(entry)}
                              {entry.location ? ` · ${entry.location}` : ''}
                            </div>
                          </button>
                        );
                      },
                    )}

                    {isToday && (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-20"
                        style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
                        aria-hidden="true"
                      >
                        <div className="relative h-px bg-rose-500">
                          <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface AgendaViewProps {
  days: string[];
  entriesByDate: Record<string, CalendarDisplayEntry[]>;
  todayIso: string;
  onOpenDay: (date: string) => void;
  onEntryActivate: (entry: CalendarDisplayEntry) => void;
}

function AgendaView({
  days,
  entriesByDate,
  todayIso,
  onOpenDay,
  onEntryActivate,
}: AgendaViewProps) {
  const daysWithEntries = days.filter(
    (date) => (entriesByDate[date]?.length ?? 0) > 0,
  );

  return (
    <section
      aria-label="Vista agenda del calendario"
      className="rounded-2xl border border-line bg-surface p-3 shadow-soft sm:p-4"
    >
      {daysWithEntries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No hay eventos ni fechas superpuestas en este período de {days.length} días.
        </p>
      ) : (
        <ol className="space-y-3">
          {daysWithEntries.map((date) => {
            const dayEntries = entriesByDate[date] ?? [];
            const isToday = date === todayIso;
            return (
              <li key={date} className="rounded-2xl border border-line bg-surface-2/35 p-3 sm:p-4">
                <button
                  type="button"
                  onClick={() => onOpenDay(date)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                >
                  <span
                    className={`text-sm font-bold capitalize ${
                      isToday ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {formatFullDateAr(date)}
                  </span>
                  <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
                    {dayEntries.length === 1 ? '1 evento' : `${dayEntries.length} eventos`}
                  </span>
                </button>

                <ul className="mt-3 space-y-2">
                  {dayEntries.map((entry) => {
                    const style =
                      CALENDAR_COLOR_STYLES[entry.color] ??
                      CALENDAR_COLOR_STYLES.indigo;
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => onEntryActivate(entry)}
                          className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2 text-left transition hover:border-line-strong ${style.soft} ${
                            entry.done ? 'opacity-65' : ''
                          }`}
                        >
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block truncate text-sm font-semibold ${
                                entry.done ? 'line-through' : ''
                              }`}
                            >
                              {entry.title}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs opacity-85">
                              <span>{eventTimeLabel(entry)}</span>
                              {entry.location && <span>· {entry.location}</span>}
                            </span>
                            {entry.subtitle && (
                              <span className="mt-0.5 block truncate text-xs opacity-75">
                                {entry.subtitle}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

interface DayPanelProps {
  panelRef: React.RefObject<HTMLElement | null>;
  date: string;
  entries: CalendarDisplayEntry[];
  onClose: () => void;
  onCreate: (date: string) => void;
  onEditEntry: (entry: CalendarDisplayEntry) => void;
  onQuickDelete: (entry: CalendarDisplayEntry) => void;
  onToggleCompleted: (entry: CalendarDisplayEntry) => void;
  onToggleOverlayTask?: (taskId: string) => void;
  onOpenOrigin: (view: View) => void;
}

function DayPanel({
  panelRef,
  date,
  entries,
  onClose,
  onCreate,
  onEditEntry,
  onQuickDelete,
  onToggleCompleted,
  onToggleOverlayTask,
  onOpenOrigin,
}: DayPanelProps) {
  return (
    <div className="fixed inset-0 z-40">
      <div
        className="absolute inset-0 bg-black/35"
        onMouseDown={onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle del día ${formatFullDateAr(date)}`}
        tabIndex={-1}
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-line bg-surface text-ink shadow-soft outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Agenda del día
            </p>
            <h3 className="text-base font-bold capitalize text-ink">
              {formatFullDateAr(date)}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {entries.length === 1
                ? '1 evento o vencimiento'
                : `${entries.length} eventos y vencimientos`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel del día"
            className="rounded-lg p-1.5 text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="cancel" size={18} />
          </button>
        </div>

        <div className="border-b border-line p-3">
          <button
            type="button"
            onClick={() => onCreate(date)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-on shadow-sm transition hover:brightness-110"
          >
            <Icon name="plus" size={15} />
            Nuevo evento este día
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {entries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-5 text-center text-xs text-muted">
              No hay eventos ni fechas superpuestas para este día.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {entries.map((entry) => {
                const isOwnEvent = entry.kind === 'event' && Boolean(entry.eventRef);
                const style =
                  CALENDAR_COLOR_STYLES[entry.color] ?? CALENDAR_COLOR_STYLES.indigo;
                const eventRef = entry.eventRef;
                return (
                  <li
                    key={entry.id}
                    className={`rounded-xl border p-3 ${style.soft} ${
                      entry.done ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {isOwnEvent && eventRef ? (
                        <input
                          type="checkbox"
                          checked={Boolean(eventRef.completed)}
                          onChange={() => onToggleCompleted(entry)}
                          aria-label={`Marcar ${entry.title} como ${
                            eventRef.completed ? 'pendiente' : 'completado'
                          }`}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-[var(--accent)]"
                        />
                      ) : entry.kind === 'tasks' &&
                        entry.overlayTaskId &&
                        onToggleOverlayTask ? (
                        <input
                          type="checkbox"
                          checked={Boolean(entry.done)}
                          onChange={() =>
                            onToggleOverlayTask(entry.overlayTaskId as string)
                          }
                          aria-label={`Marcar tarea ${entry.title} como ${
                            entry.done ? 'pendiente' : 'completada'
                          }`}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-[var(--accent)]"
                        />
                      ) : (
                        <span
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                          aria-hidden="true"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        {isOwnEvent ? (
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            className={`block w-full text-left text-sm font-semibold leading-snug hover:underline ${
                              entry.done ? 'line-through opacity-70' : ''
                            }`}
                          >
                            {entry.title}
                          </button>
                        ) : (
                          <div className="text-sm font-semibold leading-snug">
                            {entry.title}
                          </div>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs opacity-85">
                          <span>{eventTimeLabel(entry)}</span>
                          {entry.location && <span>· {entry.location}</span>}
                        </div>

                        {entry.subtitle && (
                          <p className="mt-1 text-xs opacity-80">{entry.subtitle}</p>
                        )}

                        {isOwnEvent && eventRef && isRecurringEvent(eventRef) && (
                          <span className="mt-1.5 inline-flex rounded-full border border-current/25 px-2 py-0.5 text-[11px] font-medium opacity-80">
                            Se repite
                          </span>
                        )}

                        {entry.kind !== 'event' && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {entry.overlayOriginView && (
                              <button
                                type="button"
                                onClick={() => onOpenOrigin(entry.overlayOriginView as View)}
                                className="rounded-lg border border-current/25 bg-surface/70 px-2 py-1 text-[11px] font-semibold transition hover:bg-surface"
                              >
                                Ir a {OVERLAY_ORIGIN_LABELS[entry.kind]}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isOwnEvent && (
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold opacity-75 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickDelete(entry)}
                            aria-label={`Eliminar ${entry.title}`}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold opacity-75 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                          >
                            Borrar
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

export function CalendarSection({
  externalEvents,
  onChangeExternalEvents,
  overlayCandidates = [],
  resolveOverlayCandidates,
  onToggleOverlayTask,
}: CalendarSectionProps) {
  const ui = useUI();
  const { showToast } = useToast();
  const setView = ui.setView;

  const todayIso = useMemo(() => toIsoDateLocal(new Date()), []);
  const [now, setNow] = useState<Date>(() => new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<
    Set<CalendarEventCategory>
  >(
    () =>
      new Set(
        Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[],
      ),
  );
  const [selectedColors, setSelectedColors] = useState<Set<CardAccentColor>>(
    () => new Set(CALENDAR_COLOR_ORDER),
  );

  const [localEvents, setLocalEvents] = useState<CalendarEventItem[]>(() =>
    loadCalendarEvents(),
  );
  const [overlays, setOverlays] = useState<CalendarOverlaySettings>(() =>
    loadCalendarOverlays(),
  );
  const [dayPanelOpen, setDayPanelOpen] = useState(false);
  const [editorState, setEditorState] = useState<EditorState | null>(null);

  const dayPanelRef = useRef<HTMLElement | null>(null);
  const dayPanelRestoreRef = useRef<HTMLElement | null>(null);
  const timeGridScrollRef = useRef<HTMLDivElement | null>(null);

  const events = externalEvents ?? localEvents;

  const commitEvents = useCallback(
    (next: CalendarEventItem[]) => {
      setLocalEvents(next);
      saveCalendarEvents(next);
      onChangeExternalEvents?.(next);
    },
    [onChangeExternalEvents],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('es');

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      if (!selectedCategories.has(event.category)) return false;
      if (!selectedColors.has(event.color)) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        event.title,
        event.notes ?? '',
        event.description ?? '',
        event.location ?? '',
      ]
        .join(' ')
        .toLocaleLowerCase('es');
      return haystack.includes(normalizedQuery);
    });
  }, [events, selectedCategories, selectedColors, normalizedQuery]);

  const monthCells = useMemo(() => buildMonthGridIso(anchorDate), [anchorDate]);
  const weekDays = useMemo(() => buildWeekDaysIso(anchorDate), [anchorDate]);
  const agendaDays = useMemo(
    () => Array.from({ length: AGENDA_DAYS }, (_, idx) => addDaysIso(anchorDate, idx)),
    [anchorDate],
  );

  const visibleDays = useMemo(() => {
    if (viewMode === 'month') return monthCells.map((cell) => cell.date);
    if (viewMode === 'week') return weekDays;
    if (viewMode === 'day') return [anchorDate];
    return agendaDays;
  }, [viewMode, monthCells, weekDays, anchorDate, agendaDays]);

  const visibleStart = visibleDays[0] ?? anchorDate;
  const visibleEnd = visibleDays[visibleDays.length - 1] ?? anchorDate;

  const overlayRangeStart = visibleStart < selectedDate ? visibleStart : selectedDate;
  const overlayRangeEnd = visibleEnd > selectedDate ? visibleEnd : selectedDate;

  const resolvedCandidates = useMemo(() => {
    const baseList = resolveOverlayCandidates
      ? resolveOverlayCandidates(overlayRangeStart, overlayRangeEnd)
      : overlayCandidates;
    if (!normalizedQuery) return baseList;
    return baseList.filter((candidate) =>
      `${candidate.title} ${candidate.subtitle ?? ''}`
        .toLocaleLowerCase('es')
        .includes(normalizedQuery),
    );
  }, [
    resolveOverlayCandidates,
    overlayCandidates,
    overlayRangeStart,
    overlayRangeEnd,
    normalizedQuery,
  ]);

  const entriesByDate = useMemo(
    () =>
      buildCalendarEntriesForRange({
        startIso: visibleStart,
        endIso: visibleEnd,
        events: filteredEvents,
        overlays,
        candidates: resolvedCandidates,
      }),
    [visibleStart, visibleEnd, filteredEvents, overlays, resolvedCandidates],
  );

  const selectedEntries = useMemo(() => {
    if (selectedDate >= visibleStart && selectedDate <= visibleEnd) {
      return entriesByDate[selectedDate] ?? [];
    }
    const built = buildCalendarEntriesForRange({
      startIso: selectedDate,
      endIso: selectedDate,
      events: filteredEvents,
      overlays,
      candidates: resolvedCandidates,
    });
    return built[selectedDate] ?? [];
  }, [
    selectedDate,
    visibleStart,
    visibleEnd,
    entriesByDate,
    filteredEvents,
    overlays,
    resolvedCandidates,
  ]);

  const headerPeriodLabel = useMemo(() => {
    if (viewMode === 'month') return capitalize(formatMonthYearAr(anchorDate));
    if (viewMode === 'week') {
      return `Semana del ${formatDayShortAr(weekDays[0])} al ${formatDayShortAr(
        weekDays[weekDays.length - 1],
      )}`;
    }
    if (viewMode === 'day') return capitalize(formatFullDateAr(anchorDate));
    const lastAgendaDay = agendaDays[agendaDays.length - 1] ?? anchorDate;
    return `Del ${formatDayShortAr(anchorDate)} al ${formatDayShortAr(lastAgendaDay)}`;
  }, [viewMode, anchorDate, weekDays, agendaDays]);

  const stepPeriod = useCallback(
    (direction: -1 | 1) => {
      let next = anchorDate;
      if (viewMode === 'month') next = addMonthsIso(anchorDate, direction);
      else if (viewMode === 'week') next = addDaysIso(anchorDate, direction * 7);
      else if (viewMode === 'day') next = addDaysIso(anchorDate, direction);
      else next = addDaysIso(anchorDate, direction * AGENDA_DAYS);
      setAnchorDate(next);
      setSelectedDate(next);
    },
    [anchorDate, viewMode],
  );

  const handleToday = useCallback(() => {
    setAnchorDate(todayIso);
    setSelectedDate(todayIso);
  }, [todayIso]);

  const changeView = useCallback(
    (next: CalendarViewMode) => {
      if (next === viewMode) return;
      if (next === 'day' || next === 'agenda') setAnchorDate(selectedDate);
      setViewMode(next);
    },
    [viewMode, selectedDate],
  );

  const openDayPanel = useCallback((date: string) => {
    setSelectedDate(date);
    setDayPanelOpen(true);
  }, []);

  const openCreateModal = useCallback((date: string, time?: string) => {
    setEditorState({ mode: 'create', date, time });
  }, []);

  const openEditModal = useCallback((entry: CalendarDisplayEntry) => {
    if (entry.kind === 'event' && entry.eventRef) {
      setEditorState({
        mode: 'edit',
        event: entry.eventRef,
        occurrenceDate: entry.eventRef.occurrenceDate,
      });
    }
  }, []);

  const handleEntryActivate = useCallback(
    (entry: CalendarDisplayEntry) => {
      if (entry.kind === 'event' && entry.eventRef) {
        openEditModal(entry);
      } else {
        openDayPanel(entry.date);
      }
    },
    [openDayPanel, openEditModal],
  );

  const toggleOverlay = (source: CalendarOverlaySource) => {
    const next: CalendarOverlaySettings = {
      ...overlays,
      [source]: !overlays[source],
    };
    setOverlays(next);
    saveCalendarOverlays(next);
  };

  const toggleCategory = (category: CalendarEventCategory) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  const toggleColor = (color: CardAccentColor) => {
    setSelectedColors((prev) => {
      const next = new Set(prev);
      if (next.has(color)) next.delete(color);
      else next.add(color);
      return next;
    });
  };

  const filtersDirty =
    searchQuery.trim().length > 0 ||
    selectedCategories.size !==
      (Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]).length ||
    selectedColors.size !== CALENDAR_COLOR_ORDER.length;

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategories(
      new Set(Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]),
    );
    setSelectedColors(new Set(CALENDAR_COLOR_ORDER));
  };

  const handleSaveEvent = useCallback(
    (draft: CalendarEventDraft, scope: CalendarEditScope) => {
      if (!editorState) return;
      const editing =
        editorState.mode === 'edit'
          ? {
              eventId: editorState.event.id,
              occurrenceDate: editorState.occurrenceDate,
            }
          : null;
      const next = saveCalendarEventDraft({
        events,
        draft,
        editing,
        scope,
        now: Date.now(),
      });
      commitEvents(next);
      if (draft.date) {
        setSelectedDate(draft.date);
        setAnchorDate(draft.date);
      }
      const savedMessage =
        editorState.mode === 'create'
          ? 'Evento agregado a la agenda'
          : scope === 'series' &&
              editorState.occurrenceDate &&
              isRecurringEvent(editorState.event)
            ? 'Serie actualizada'
            : 'Evento actualizado';
      setEditorState(null);
      showToast(savedMessage);
    },
    [editorState, events, commitEvents, showToast],
  );

  const handleDeleteFromModal = useCallback(
    (scope: CalendarEditScope) => {
      if (!editorState || editorState.mode !== 'edit') return;
      const previous = events;
      const next = deleteCalendarEventFromList({
        events,
        eventId: editorState.event.id,
        occurrenceDate: editorState.occurrenceDate,
        scope,
        now: Date.now(),
      });
      commitEvents(next);
      const removedSeries = scope === 'series' && Boolean(editorState.occurrenceDate);
      setEditorState(null);
      showToast(removedSeries ? 'Serie eliminada' : 'Evento eliminado', {
        actionLabel: 'Deshacer',
        onAction: () => commitEvents(previous),
      });
    },
    [editorState, events, commitEvents, showToast],
  );

  const handleQuickDelete = useCallback(
    (entry: CalendarDisplayEntry) => {
      const eventRef = entry.eventRef;
      if (!eventRef) return;
      const previous = events;
      const wasOccurrence = Boolean(
        eventRef.occurrenceDate && isRecurringEvent(eventRef),
      );
      const next = deleteCalendarEventFromList({
        events,
        eventId: eventRef.id,
        occurrenceDate: eventRef.occurrenceDate,
        scope: 'single',
        now: Date.now(),
      });
      commitEvents(next);
      showToast(wasOccurrence ? 'Ocurrencia eliminada' : 'Evento eliminado', {
        actionLabel: 'Deshacer',
        onAction: () => commitEvents(previous),
      });
    },
    [events, commitEvents, showToast],
  );

  const handleToggleCompleted = useCallback(
    (entry: CalendarDisplayEntry) => {
      const eventRef = entry.eventRef;
      if (!eventRef) return;
      const next = toggleCalendarEventCompleted({
        events,
        eventId: eventRef.id,
        occurrenceDate: eventRef.occurrenceDate,
        now: Date.now(),
      });
      commitEvents(next);
    },
    [events, commitEvents],
  );

  const handleOpenOrigin = useCallback(
    (view: View) => {
      setDayPanelOpen(false);
      setView(view);
    },
    [setView],
  );

  // Atajos de la vista de calendario: M/W/D/A cambian vista, T va a hoy, C crea evento.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (editorState || dayPanelOpen) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      const key = event.key.toLowerCase();
      if (key === 'm') {
        event.preventDefault();
        changeView('month');
      } else if (key === 'w') {
        event.preventDefault();
        changeView('week');
      } else if (key === 'd') {
        event.preventDefault();
        changeView('day');
      } else if (key === 'a') {
        event.preventDefault();
        changeView('agenda');
      } else if (key === 't') {
        event.preventDefault();
        handleToday();
      } else if (key === 'c') {
        event.preventDefault();
        openCreateModal(selectedDate);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editorState,
    dayPanelOpen,
    changeView,
    handleToday,
    openCreateModal,
    selectedDate,
  ]);

  // Foco atrapado y restaurado para el panel lateral del día.
  const dayPanelTrapActive = dayPanelOpen && !editorState;
  useEffect(() => {
    if (!dayPanelTrapActive) return;
    dayPanelRestoreRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = dayPanelRef.current;
    const focusTimer = window.setTimeout(() => panel?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setDayPanelOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      dayPanelRestoreRef.current?.focus();
    };
  }, [dayPanelTrapActive]);

  // Al entrar a semana/día, acercar el scroll a la mañana laboral.
  useEffect(() => {
    if (viewMode !== 'week' && viewMode !== 'day') return;
    const node = timeGridScrollRef.current;
    if (node) node.scrollTop = 7 * HOUR_HEIGHT;
  }, [viewMode, anchorDate]);

  return (
    <section className="space-y-4" aria-label="Calendario y Agenda">
      <div className="space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-soft sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-xl border border-line bg-surface-2 p-0.5"
              role="group"
              aria-label="Navegación de período"
            >
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                aria-label="Período anterior"
                title="Anterior"
                className="rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-surface hover:text-ink"
              >
                <Icon name="chevron" size={16} className="rotate-180" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                aria-keyshortcuts="t"
                title="Ir a hoy (T)"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:bg-surface hover:text-ink"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                aria-label="Período siguiente"
                title="Siguiente"
                className="rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-surface hover:text-ink"
              >
                <Icon name="chevron" size={16} />
              </button>
            </div>

            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-ink sm:text-lg">
                {headerPeriodLabel}
              </h2>
              <p className="mt-0.5 text-[11px] text-muted">
                Atajos: M mensual · W semanal · D diaria · A agenda · T hoy · C crear
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-line bg-surface-2 p-0.5"
              role="group"
              aria-label="Vista del calendario"
            >
              {VIEW_OPTIONS.map((option) => {
                const active = viewMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => changeView(option.value)}
                    aria-pressed={active}
                    aria-keyshortcuts={option.shortcut}
                    title={`${option.label} (${option.shortcut.toUpperCase()})`}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              aria-keyshortcuts="c"
              title="Nuevo evento (C)"
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-on shadow-sm transition hover:brightness-110"
            >
              <Icon name="plus" size={15} />
              Nuevo evento
            </button>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                <Icon name="search" size={15} />
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por título, notas o ubicación..."
                aria-label="Buscar eventos"
                className="w-full rounded-xl border border-line bg-surface-2 py-2 pl-9 pr-3 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
              />
            </div>

            {filtersDirty && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
              >
                Limpiar filtros
              </button>
            )}

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Superponer en calendario"
            >
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Superponer
              </span>
              {(Object.keys(CALENDAR_OVERLAY_LABELS) as CalendarOverlaySource[]).map(
                (source) => {
                  const active = overlays[source];
                  return (
                    <button
                      key={source}
                      type="button"
                      onClick={() => toggleOverlay(source)}
                      aria-pressed={active}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-accent/40 bg-accent-soft text-accent-ink'
                          : 'border-line bg-transparent text-muted opacity-75 hover:opacity-100'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {CALENDAR_OVERLAY_LABELS[source]}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filtrar por categoría"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Categorías
              </span>
              {(Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]).map(
                (category) => {
                  const active = selectedCategories.has(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => toggleCategory(category)}
                      aria-pressed={active}
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                        active
                          ? 'border-accent/40 bg-accent-soft text-accent-ink'
                          : 'border-line text-muted opacity-65 hover:opacity-100'
                      }`}
                    >
                      {CALENDAR_CATEGORY_LABELS[category]}
                    </button>
                  );
                },
              )}
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filtrar por color"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Colores
              </span>
              {CALENDAR_COLOR_ORDER.map((value) => {
                const style = CALENDAR_COLOR_STYLES[value];
                const active = selectedColors.has(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => toggleColor(value)}
                    aria-label={`Filtrar color ${style.label}`}
                    aria-pressed={active}
                    title={style.label}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
                      active
                        ? 'border-ink'
                        : 'border-transparent opacity-35 hover:opacity-70'
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full ${style.dot}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {viewMode === 'month' && (
        <MonthGrid
          monthCells={monthCells}
          entriesByDate={entriesByDate}
          selectedDate={selectedDate}
          todayIso={todayIso}
          onOpenDay={openDayPanel}
          onEntryActivate={handleEntryActivate}
        />
      )}

      {viewMode === 'week' && (
        <TimeGridView
          days={weekDays}
          entriesByDate={entriesByDate}
          todayIso={todayIso}
          selectedDate={selectedDate}
          now={now}
          scrollRef={timeGridScrollRef}
          onOpenDay={openDayPanel}
          onEntryActivate={handleEntryActivate}
        />
      )}

      {viewMode === 'day' && (
        <TimeGridView
          days={[anchorDate]}
          entriesByDate={entriesByDate}
          todayIso={todayIso}
          selectedDate={anchorDate}
          now={now}
          scrollRef={timeGridScrollRef}
          onOpenDay={openDayPanel}
          onEntryActivate={handleEntryActivate}
        />
      )}

      {viewMode === 'agenda' && (
        <AgendaView
          days={agendaDays}
          entriesByDate={entriesByDate}
          todayIso={todayIso}
          onOpenDay={openDayPanel}
          onEntryActivate={handleEntryActivate}
        />
      )}

      {dayPanelOpen && (
        <DayPanel
          panelRef={dayPanelRef}
          date={selectedDate}
          entries={selectedEntries}
          onClose={() => setDayPanelOpen(false)}
          onCreate={(date) => openCreateModal(date)}
          onEditEntry={openEditModal}
          onQuickDelete={handleQuickDelete}
          onToggleCompleted={handleToggleCompleted}
          onToggleOverlayTask={onToggleOverlayTask}
          onOpenOrigin={handleOpenOrigin}
        />
      )}

      {editorState && (
        <CalendarEventModal
          mode={editorState.mode}
          event={editorState.mode === 'edit' ? editorState.event : null}
          occurrenceDate={
            editorState.mode === 'edit' ? editorState.occurrenceDate : undefined
          }
          defaultDate={
            editorState.mode === 'create' ? editorState.date : selectedDate
          }
          defaultTime={
            editorState.mode === 'create' ? editorState.time : undefined
          }
          canScopeSeries={
            editorState.mode === 'edit' &&
            Boolean(editorState.occurrenceDate) &&
            isRecurringEvent(editorState.event)
          }
          onClose={() => setEditorState(null)}
          onSave={handleSaveEvent}
          onDelete={handleDeleteFromModal}
        />
      )}
    </section>
  );
}
