import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarEntriesForRange,
  deleteCalendarEventFromList,
  expandRecurringEvent,
  normalizeCalendarEvent,
  normalizeCalendarEventsList,
  saveCalendarEventDraft,
  toggleCalendarEventCompleted,
} from '../lib/calendarAgenda.ts';

function makeEvent(overrides = {}) {
  return {
    id: 'evt_1',
    title: 'Evento de prueba',
    date: '2026-01-05', // lunes
    category: 'personal',
    color: 'indigo',
    completed: false,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

test('evento sin recurrencia se devuelve solo si cae en el rango', () => {
  const event = makeEvent();
  assert.equal(expandRecurringEvent(event, '2026-01-01', '2026-01-10').length, 1);
  assert.equal(expandRecurringEvent(event, '2026-01-06', '2026-01-10').length, 0);
});

test('recurrencia diaria respeta interval, until y ventana máxima', () => {
  const event = makeEvent({
    recurrence: { freq: 'daily', interval: 2, endType: 'until', until: '2026-01-11' },
  });
  const dates = expandRecurringEvent(event, '2026-01-01', '2026-01-31').map((e) => e.date);
  assert.deepEqual(dates, ['2026-01-05', '2026-01-07', '2026-01-09', '2026-01-11']);

  const capped = expandRecurringEvent(
    makeEvent({ recurrence: { freq: 'daily', endType: 'never' } }),
    '2026-01-01',
    '2028-12-31',
  );
  // La ventana se acota a 366 días como máximo.
  assert.ok(capped.length <= 366);
  assert.equal(capped[0].date, '2026-01-05');
});

test('recurrencia semanal usa días elegidos, intervalo y cantidad', () => {
  const event = makeEvent({
    recurrence: {
      freq: 'weekly',
      interval: 2,
      byWeekday: [1, 3], // lunes y miércoles
      endType: 'count',
      count: 5,
    },
  });
  const dates = expandRecurringEvent(event, '2026-01-01', '2026-02-28').map((e) => e.date);
  // Semana del lunes 5: lun 5, mié 7; luego semana del 19: 19 y 21; luego semana del 2 feb: 2.
  assert.deepEqual(dates, [
    '2026-01-05',
    '2026-01-07',
    '2026-01-19',
    '2026-01-21',
    '2026-02-02',
  ]);
});

test('recurrencia mensual omite meses sin el día (31) y anual respeta bisiestos', () => {
  const monthly = makeEvent({
    date: '2026-01-31',
    recurrence: { freq: 'monthly', endType: 'until', until: '2026-05-31' },
  });
  assert.deepEqual(
    expandRecurringEvent(monthly, '2026-01-01', '2026-06-30').map((e) => e.date),
    ['2026-01-31', '2026-03-31', '2026-05-31'],
  );

  const yearly = makeEvent({
    date: '2024-02-29',
    recurrence: { freq: 'yearly', endType: 'until', until: '2032-12-31' },
  });
  assert.deepEqual(
    expandRecurringEvent(yearly, '2024-01-01', '2024-12-31').map((e) => e.date),
    ['2024-02-29'],
  );
  assert.deepEqual(
    expandRecurringEvent(yearly, '2028-01-01', '2028-12-31').map((e) => e.date),
    ['2028-02-29'],
  );
  assert.deepEqual(
    expandRecurringEvent(yearly, '2026-01-01', '2026-12-31').map((e) => e.date),
    [],
  );
});

test('las excepciones excluyen ocurrencias sin correr el conteo de la serie', () => {
  const event = makeEvent({
    recurrence: {
      freq: 'daily',
      endType: 'count',
      count: 4,
      exceptions: ['2026-01-06'],
    },
  });
  const dates = expandRecurringEvent(event, '2026-01-01', '2026-01-31').map((e) => e.date);
  assert.deepEqual(dates, ['2026-01-05', '2026-01-07', '2026-01-08']);
});

test('normalización es compatible con backups viejos y descarta datos inválidos', () => {
  const legacy = normalizeCalendarEvent({
    id: 'legacy',
    title: 'Legado',
    date: '2026-02-10',
    time: '09:30',
    category: 'trabajo',
    color: 'sky',
    notes: 'nota vieja',
  });
  assert.ok(legacy);
  assert.equal(legacy.recurrence, undefined);
  assert.equal(legacy.allDay, undefined);
  assert.equal(legacy.description, undefined);
  assert.equal(legacy.location, undefined);

  const rich = normalizeCalendarEvent({
    id: 'rich',
    title: 'Serie',
    date: '2026-02-10',
    time: '09:30',
    endTime: '08:00', // inválida: se descarta
    allDay: false,
    category: 'invalida',
    color: 'violet',
    location: '  Oficina  ',
    description: '  Detalle  ',
    recurrence: {
      freq: 'weekly',
      interval: 0,
      byWeekday: [9, 1, 1, 3],
      endType: 'count',
      count: 0,
      exceptions: ['2026-02-17', 'no-es-fecha'],
    },
    reminders: [1440, 30, 30, -5],
    seriesId: 'serie_1',
    occurrenceDate: '2026-02-10',
  });
  assert.ok(rich);
  assert.equal(rich.endTime, undefined);
  assert.equal(rich.location, 'Oficina');
  assert.equal(rich.description, 'Detalle');
  assert.equal(rich.category, 'personal');
  assert.equal(rich.recurrence.interval, 1);
  assert.deepEqual(rich.recurrence.byWeekday, [1, 3]);
  assert.equal(rich.recurrence.endType, 'never');
  assert.deepEqual(rich.recurrence.exceptions, ['2026-02-17']);
  assert.deepEqual(rich.reminders, [30, 1440]);

  assert.equal(normalizeCalendarEventsList([legacy, null, { title: 'sin fecha' }]).length, 1);
});

test('editar una ocurrencia con alcance single crea excepción y override independiente', () => {
  const master = makeEvent({
    recurrence: { freq: 'daily', endType: 'never' },
    title: 'Original',
  });
  const events = [master];
  const next = saveCalendarEventDraft({
    events,
    editing: { eventId: master.id, occurrenceDate: '2026-01-07' },
    scope: 'single',
    now: 100,
    draft: {
      title: 'Solo ese día',
      date: '2026-01-07',
      time: '11:00',
      category: 'personal',
      color: 'emerald',
    },
  });
  assert.equal(next.length, 2);
  const updatedMaster = next.find((e) => e.id === master.id);
  assert.deepEqual(updatedMaster.recurrence.exceptions, ['2026-01-07']);
  const override = next.find((e) => e.id !== master.id);
  assert.equal(override.title, 'Solo ese día');
  assert.equal(override.seriesId, master.id);
  assert.equal(override.occurrenceDate, '2026-01-07');
  assert.equal(override.recurrence, undefined);

  const expanded = expandRecurringEvent(updatedMaster, '2026-01-05', '2026-01-09');
  assert.equal(expanded.some((e) => e.date === '2026-01-07'), false);
  assert.equal(expanded.length, 4);
});

test('editar toda la serie actualiza el maestro y desplaza la fecha si se movió la ocurrencia', () => {
  const master = makeEvent({
    date: '2026-01-05',
    recurrence: { freq: 'weekly', endType: 'never' },
    title: 'Semanal',
  });
  const next = saveCalendarEventDraft({
    events: [master],
    editing: { eventId: master.id, occurrenceDate: '2026-01-12' },
    scope: 'series',
    now: 200,
    draft: {
      title: 'Serie renombrada',
      date: '2026-01-13', // se corre un día
      time: '10:00',
      category: 'trabajo',
      color: 'amber',
      recurrence: { freq: 'weekly', endType: 'never' },
    },
  });
  assert.equal(next.length, 1);
  assert.equal(next[0].title, 'Serie renombrada');
  assert.equal(next[0].date, '2026-01-06');
  assert.equal(next[0].id, master.id);
});

test('eliminar occurrence agrega excepción y eliminar serie borra maestro y overrides', () => {
  const master = makeEvent({
    recurrence: { freq: 'daily', endType: 'never' },
  });
  const withOverride = [
    master,
    makeEvent({
      id: 'override_1',
      title: 'Override',
      seriesId: master.id,
      occurrenceDate: '2026-01-07',
      date: '2026-01-07',
    }),
  ];

  const deletedSingle = deleteCalendarEventFromList({
    events: withOverride,
    eventId: master.id,
    occurrenceDate: '2026-01-07',
    scope: 'single',
    now: 300,
  });
  assert.equal(deletedSingle.length, 1);
  assert.deepEqual(deletedSingle[0].recurrence.exceptions, ['2026-01-07']);

  const deletedSeries = deleteCalendarEventFromList({
    events: withOverride,
    eventId: master.id,
    occurrenceDate: '2026-01-07',
    scope: 'series',
    now: 300,
  });
  assert.equal(deletedSeries.length, 0);
});

test('marcar completada una ocurrencia recurrente no altera las demás', () => {
  const master = makeEvent({
    recurrence: { freq: 'daily', endType: 'never' },
  });
  const next = toggleCalendarEventCompleted({
    events: [master],
    eventId: master.id,
    occurrenceDate: '2026-01-06',
    now: 400,
  });
  assert.equal(next.length, 2);
  assert.equal(next[0].completed, false);
  assert.deepEqual(next[0].recurrence.exceptions, ['2026-01-06']);
  const override = next.find((e) => e.id !== master.id);
  assert.equal(override.completed, true);
  assert.equal(override.occurrenceDate, '2026-01-06');
});

test('las entradas del rango expanden la serie, ordenan todo el día primero y respetan overlays', () => {
  const timed = makeEvent({
    id: 'timed',
    title: 'Reunión',
    time: '09:00',
    endTime: '10:00',
    recurrence: {
      freq: 'daily',
      endType: 'count',
      count: 3,
      exceptions: ['2026-01-06'],
    },
  });
  const allDay = makeEvent({
    id: 'allday',
    title: 'Vacaciones',
    date: '2026-01-05',
    allDay: true,
  });
  const candidates = [
    {
      id: 'task_1',
      source: 'tasks',
      title: 'Pagar alquiler',
      date: '2026-01-05',
      originView: 'tareas',
      taskId: 'task_1',
    },
  ];

  const withOverlays = buildCalendarEntriesForRange({
    startIso: '2026-01-05',
    endIso: '2026-01-07',
    events: [timed, allDay],
    overlays: { tasks: true, recurring: false, cards: false, maintenance: false },
    candidates,
  });

  // 5 ene: todo el día y overlays primero (alfabéticos), luego el evento con hora.
  assert.deepEqual(
    withOverlays['2026-01-05'].map((e) => e.title),
    ['Pagar alquiler', 'Vacaciones', 'Reunión'],
  );
  assert.equal(withOverlays['2026-01-05'][0].overlayTaskId, 'task_1');
  assert.equal(withOverlays['2026-01-05'][0].overlayOriginView, 'tareas');
  assert.equal(withOverlays['2026-01-05'][2].endTime, '10:00');

  // La excepción del 6 no aparece; el 7 sí (el conteo incluyó la excepción).
  assert.equal(withOverlays['2026-01-06'], undefined);
  assert.deepEqual(
    withOverlays['2026-01-07'].map((e) => e.title),
    ['Reunión'],
  );

  const withoutOverlays = buildCalendarEntriesForRange({
    startIso: '2026-01-05',
    endIso: '2026-01-05',
    events: [allDay],
    overlays: { tasks: false, recurring: false, cards: false, maintenance: false },
    candidates,
  });
  assert.deepEqual(
    withoutOverlays['2026-01-05'].map((e) => e.title),
    ['Vacaciones'],
  );
});
