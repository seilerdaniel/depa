'use client';

import { useMemo, useState } from 'react';
import { useFinance, useTasks, useToast } from '@/state/AppProvider';
import { money, parsePrice, roundMoney, sortAccountsByFavorite } from '@/lib/utils';
import type { TaskDueGroup, TaskItem } from '@/lib/types';
import { Icon } from './Icon';

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysKey(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function classifyDueDate(dueDate: string | null): TaskDueGroup {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return 'nodate';
  const today = todayKey();
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  return 'upcoming';
}

function formatDueLabel(dueDate: string | null): string {
  if (!dueDate) return 'Sin fecha';
  const group = classifyDueDate(dueDate);
  if (group === 'today') return 'Hoy';
  if (group === 'overdue') return `Venció ${dueDate}`;
  return `Vence ${dueDate}`;
}

export function TasksSection() {
  const {
    taskLists,
    tasks,
    addTaskList,
    updateTaskList,
    deleteTaskList,
    addTask,
    updateTask,
    deleteTask,
    toggleTaskCompleted,
    toggleTaskImportant,
    toggleTaskSubtask,
    addTaskSubtask,
    deleteTaskSubtask,
  } = useTasks();

  const { accounts, addTransaction } = useFinance();
  const { showToast } = useToast();

  // Filtro de lista y vista
  const [selectedListId, setSelectedListId] = useState<string>('all'); // 'all' | 'important' | listId
  const [dueFilter, setDueFilter] = useState<'all' | TaskDueGroup>('all');
  const [search, setSearch] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);

  // Gestión de listas
  const [managingLists, setManagingLists] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState('');

  // Composer de nueva tarea
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState<string>('');
  const [listId, setListId] = useState<string>(() => taskLists[0]?.id ?? 'personal');
  const [important, setImportant] = useState(false);
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newSubtaskInput, setNewSubtaskInput] = useState('');
  const [composerExpanded, setComposerExpanded] = useState(false);

  // Edición de tarea y nuevo sub-ítem inline
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editListId, setEditListId] = useState('personal');
  const [inlineSubtaskByTask, setInlineSubtaskByTask] = useState<Record<string, string>>({});

  // Vincular gasto de trámite/tarea en Mis Finanzas
  const [expenseTask, setExpenseTask] = useState<TaskItem | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseAccountId, setExpenseAccountId] = useState<string>(
    () => sortAccountsByFavorite(accounts)[0]?.id ?? '',
  );
  const [expenseCategory, setExpenseCategory] = useState('Trámites');

  const stats = useMemo(() => {
    const pending = tasks.filter((t) => !t.completed);
    const overdue = pending.filter((t) => classifyDueDate(t.dueDate) === 'overdue').length;
    const today = pending.filter((t) => classifyDueDate(t.dueDate) === 'today').length;
    const importantCount = pending.filter((t) => t.important).length;
    const completedCount = tasks.filter((t) => t.completed).length;

    return {
      pendingCount: pending.length,
      overdue,
      today,
      importantCount,
      completedCount,
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (!showCompleted && t.completed) return false;
        if (selectedListId === 'important' && !t.important) return false;
        if (
          selectedListId !== 'all' &&
          selectedListId !== 'important' &&
          t.listId !== selectedListId
        ) {
          return false;
        }
        if (dueFilter !== 'all' && classifyDueDate(t.dueDate) !== dueFilter) return false;
        if (q) {
          const matchesTitle = t.title.toLowerCase().includes(q);
          const matchesNotes = t.notes.toLowerCase().includes(q);
          const matchesSub = t.subtasks.some((s) => s.title.toLowerCase().includes(q));
          if (!matchesTitle && !matchesNotes && !matchesSub) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.important !== b.important) return a.important ? -1 : 1;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.createdAt - a.createdAt;
      });
  }, [tasks, showCompleted, selectedListId, dueFilter, search]);

  const groupedPending = useMemo(() => {
    const groups: Record<TaskDueGroup, TaskItem[]> = {
      overdue: [],
      today: [],
      upcoming: [],
      nodate: [],
      none: [],
    };
    const done: TaskItem[] = [];

    for (const item of filteredTasks) {
      if (item.completed) {
        done.push(item);
      } else {
        groups[classifyDueDate(item.dueDate)].push(item);
      }
    }

    return { groups, done };
  }, [filteredTasks]);

  const handleAddDraftSubtask = () => {
    const clean = newSubtaskInput.trim();
    if (!clean) return;
    setDraftSubtasks((prev) => [...prev, clean]);
    setNewSubtaskInput('');
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;

    const pendingSubs = [...draftSubtasks];
    if (newSubtaskInput.trim()) pendingSubs.push(newSubtaskInput.trim());

    const ok = addTask({
      listId: selectedListId !== 'all' && selectedListId !== 'important' ? selectedListId : listId,
      title: clean,
      notes,
      dueDate: dueDate || null,
      important,
      subtasks: pendingSubs.map((subtask) => ({
        id: crypto.randomUUID(),
        title: subtask,
        done: false,
      })),
    });

    if (ok) {
      setTitle('');
      setNotes('');
      setDueDate('');
      setImportant(false);
      setDraftSubtasks([]);
      setNewSubtaskInput('');
      setComposerExpanded(false);
    }
  };

  const startEditTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes);
    setEditDueDate(task.dueDate ?? '');
    setEditListId(task.listId);
  };

  const saveEditTask = (task: TaskItem) => {
    const clean = editTitle.trim();
    if (!clean) return;

    updateTask(task.id, {
      title: clean,
      notes: editNotes.trim(),
      dueDate: editDueDate || null,
      listId: editListId,
    });
    setEditingTaskId(null);
    showToast('Tarea actualizada');
  };

  const handleLinkExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseTask) return;
    const amt = roundMoney(parsePrice(expenseAmount));
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('Ingresá un monto válido mayor a 0');
      return;
    }
    if (!expenseAccountId) {
      showToast('Seleccioná una cuenta para registrar el gasto');
      return;
    }

    const ok = addTransaction({
      accountId: expenseAccountId,
      destinationAccountId: null,
      type: 'gasto',
      amount: amt,
      date: Date.now(),
      createdAt: Date.now(),
      category: expenseCategory.trim() || 'Trámites',
      notes: `Tarea: ${expenseTask.title}`,
      linkedItemId: null,
    });

    if (ok) {
      setExpenseTask(null);
      setExpenseAmount('');
    }
  };

  const listMap = useMemo(
    () => new Map(taskLists.map((l) => [l.id, l] as const)),
    [taskLists],
  );

  const renderTaskCard = (task: TaskItem) => {
    const group = classifyDueDate(task.dueDate);
    const listObj = listMap.get(task.listId);
    const doneSubs = task.subtasks.filter((s) => s.done).length;
    const isEditing = editingTaskId === task.id;
    const inlineSubValue = inlineSubtaskByTask[task.id] ?? '';

    return (
      <li
        key={task.id}
        className={`rounded-2xl border p-4 transition-all ${
          task.completed
            ? 'border-line bg-surface/60 opacity-75'
            : group === 'overdue'
              ? 'border-danger/40 bg-danger-soft/15'
              : 'border-line bg-surface'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <button
              type="button"
              onClick={() => toggleTaskCompleted(task.id)}
              aria-label={task.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
              className={`mt-0.5 grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
                task.completed
                  ? 'border-low bg-low text-accent-on'
                  : 'border-line-strong bg-surface-2 text-muted hover:border-accent'
              }`}
            >
              {task.completed && <Icon name="check" size={13} />}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-sm font-bold ${
                    task.completed ? 'text-muted line-through' : 'text-ink'
                  }`}
                >
                  {task.title}
                </span>

                {listObj && (
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-semibold text-muted">
                    {listObj.name}
                  </span>
                )}

                {task.dueDate && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold tabular-nums ${
                      !task.completed && group === 'overdue'
                        ? 'bg-danger-soft text-danger'
                        : !task.completed && group === 'today'
                          ? 'bg-accent-soft text-accent-ink'
                          : 'bg-surface-2 text-muted'
                    }`}
                  >
                    {formatDueLabel(task.dueDate)}
                  </span>
                )}

                {task.subtasks.length > 0 && (
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-semibold tabular-nums text-muted">
                    {doneSubs}/{task.subtasks.length} subtareas
                  </span>
                )}
              </div>

              {task.notes && (
                <p className="mt-1 whitespace-pre-line text-xs text-muted">{task.notes}</p>
              )}

              {/* Subtareas interactivas */}
              {task.subtasks.length > 0 && (
                <ul className="mt-2.5 space-y-1.5 border-l-2 border-line pl-3">
                  {task.subtasks.map((sub) => (
                    <li key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleTaskSubtask(task.id, sub.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <span
                          className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${
                            sub.done
                              ? 'border-low bg-low text-accent-on'
                              : 'border-line-strong bg-surface-2'
                          }`}
                        >
                          {sub.done && <Icon name="check" size={10} />}
                        </span>
                        <span
                          className={`truncate ${
                            sub.done ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTaskSubtask(task.id, sub.id)}
                        title="Quitar subtarea"
                        className="cursor-pointer text-muted hover:text-danger"
                      >
                        <Icon name="cancel" size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* Agregar subtarea rápido */}
              {!task.completed && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={inlineSubValue}
                    onChange={(e) =>
                      setInlineSubtaskByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (!inlineSubValue.trim()) return;
                        addTaskSubtask(task.id, inlineSubValue);
                        setInlineSubtaskByTask((prev) => ({ ...prev, [task.id]: '' }));
                      }
                    }}
                    placeholder="+ Agregar subtarea..."
                    className="w-44 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[0.7rem] text-muted placeholder:text-muted/70 focus:border-line focus:bg-surface-2 focus:text-ink focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Acciones de tarea */}
          <div className="flex shrink-0 items-center gap-1">
            {accounts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setExpenseTask(task);
                  setExpenseAmount('');
                  setExpenseCategory(listObj?.name === 'Trámites' ? 'Trámites' : 'Otros');
                }}
                title="Vincular gasto en Mis Finanzas"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line bg-surface-2/60 text-muted hover:border-accent hover:text-accent-ink"
              >
                <Icon name="finance" size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleTaskImportant(task.id)}
              aria-label={
                task.important
                  ? `Quitar ${task.title} de importantes`
                  : `Marcar ${task.title} como importante`
              }
              aria-pressed={task.important}
              title={task.important ? 'Quitar importante' : 'Marcar importante'}
              className={`grid h-8 w-8 cursor-pointer place-items-center rounded-xl border transition-colors ${
                task.important
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-line bg-surface-2/60 text-muted hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-400'
              }`}
            >
              <Icon name="star" size={14} />
            </button>
            <button
              type="button"
              onClick={() => (isEditing ? setEditingTaskId(null) : startEditTask(task))}
              title="Editar tarea"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line bg-surface-2/60 text-muted hover:text-ink"
            >
              <Icon name="edit" size={14} />
            </button>
            <button
              type="button"
              onClick={() => deleteTask(task.id)}
              title="Eliminar tarea"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line bg-surface-2/60 text-muted hover:border-danger/40 hover:text-danger"
            >
              <Icon name="cancel" size={14} />
            </button>
          </div>
        </div>

        {/* Editor inline de tarea */}
        {isEditing && (
          <div className="mt-3 grid gap-2.5 border-t border-line pt-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-[0.65rem] font-bold text-muted">Título</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div>
              <label className="block text-[0.65rem] font-bold text-muted">Lista</label>
              <select
                value={editListId}
                onChange={(e) => setEditListId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink"
              >
                {taskLists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[0.65rem] font-bold text-muted">Vencimiento</label>
              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[0.65rem] font-bold text-muted">Notas</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Detalles o recordatorio..."
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => saveEditTask(task)}
                className="w-full cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-accent-on"
              >
                Guardar
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };

  const sections: Array<{ key: TaskDueGroup; title: string; items: TaskItem[] }> = [
    { key: 'overdue', title: 'Vencidas', items: groupedPending.groups.overdue },
    { key: 'today', title: 'Hoy', items: groupedPending.groups.today },
    { key: 'upcoming', title: 'Próximas', items: groupedPending.groups.upcoming },
    { key: 'nodate', title: 'Sin fecha', items: groupedPending.groups.nodate },
    { key: 'none', title: 'Completadas', items: groupedPending.done },
  ];

  return (
    <div className="space-y-6">
      {/* KPIs SUPERIORES */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Pendientes
          </p>
          <p className="mt-3 text-2xl font-bold tabular-nums text-ink">{stats.pendingCount}</p>
          <p className="mt-1 text-xs text-muted">{stats.completedCount} completadas</p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Vencen hoy
          </p>
          <p className="mt-3 text-2xl font-bold tabular-nums text-accent-ink">{stats.today}</p>
          <p className="mt-1 text-xs text-muted">Enfocá lo urgente del día</p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Vencidas
          </p>
          <p
            className={`mt-3 text-2xl font-bold tabular-nums ${
              stats.overdue > 0 ? 'text-danger' : 'text-ink'
            }`}
          >
            {stats.overdue}
          </p>
          <p className="mt-1 text-xs text-muted">Reprogramá o resolvé primero</p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Importantes
          </p>
          <p className="mt-3 text-2xl font-bold tabular-nums text-medium">{stats.importantCount}</p>
          <p className="mt-1 text-xs text-muted">Marcadas con estrella</p>
        </article>
      </div>

      {/* COMPOSITOR ESTILO GOOGLE TASKS */}
      <form
        onSubmit={handleCreateTask}
        className="rounded-3xl border border-line bg-surface p-5 shadow-soft"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={title}
            onFocus={() => setComposerExpanded(true)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Agregar una tarea..."
            className="min-w-[200px] flex-1 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent"
          />

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="Fecha de vencimiento"
            className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          />

          <button
            type="button"
            onClick={() => setImportant((v) => !v)}
            aria-label={
              important
                ? 'Quitar importante de la nueva tarea'
                : 'Marcar nueva tarea como importante'
            }
            aria-pressed={important}
            title={important ? 'Quitar importante' : 'Marcar como importante'}
            className={`grid h-10 w-10 cursor-pointer place-items-center rounded-xl border transition-colors ${
              important
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-600 shadow-sm dark:text-amber-400'
                : 'border-line bg-surface-2 text-muted hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-400'
            }`}
          >
            <Icon name="star" size={16} />
          </button>

          <button
            type="submit"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
          >
            <Icon name="plus" size={15} />
            <span>Agregar</span>
          </button>
        </div>

        {(composerExpanded || title.trim().length > 0) && (
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                  Detalles / Notas
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Llevar DNI, comprobar horario, link..."
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                  Lista
                </label>
                <select
                  value={
                    selectedListId !== 'all' && selectedListId !== 'important'
                      ? selectedListId
                      : listId
                  }
                  onChange={(e) => {
                    setListId(e.target.value);
                    if (selectedListId !== 'all' && selectedListId !== 'important') {
                      setSelectedListId(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
                >
                  {taskLists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDueDate(todayKey())}
                className="cursor-pointer rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[0.68rem] font-semibold text-muted hover:text-ink"
              >
                Vence hoy
              </button>
              <button
                type="button"
                onClick={() => setDueDate(addDaysKey(1))}
                className="cursor-pointer rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[0.68rem] font-semibold text-muted hover:text-ink"
              >
                Mañana
              </button>
              <button
                type="button"
                onClick={() => setDueDate(addDaysKey(7))}
                className="cursor-pointer rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[0.68rem] font-semibold text-muted hover:text-ink"
              >
                En 7 días
              </button>
              {dueDate && (
                <button
                  type="button"
                  onClick={() => setDueDate('')}
                  className="cursor-pointer rounded-full px-2 py-1 text-[0.68rem] text-muted hover:text-danger"
                >
                  Quitar fecha
                </button>
              )}
            </div>

            {/* Subtareas al crear */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSubtaskInput}
                  onChange={(e) => setNewSubtaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftSubtask();
                    }
                  }}
                  placeholder="Agregar subtarea (Enter para sumar)..."
                  className="flex-1 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={handleAddDraftSubtask}
                  className="cursor-pointer rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent"
                >
                  + Subtarea
                </button>
              </div>
              {draftSubtasks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draftSubtasks.map((s, idx) => (
                    <span
                      key={`${s}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs text-ink"
                    >
                      <span>{s}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="cursor-pointer text-muted hover:text-danger"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </form>

      {/* PESTAÑAS DE LISTAS + GESTOR DE LISTAS */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedListId('all')}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                selectedListId === 'all'
                  ? 'border-accent bg-accent-soft text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setSelectedListId('important')}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                selectedListId === 'important'
                  ? 'border-medium bg-medium-soft text-medium'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              ★ Importantes
            </button>
            {taskLists.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelectedListId(l.id)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedListId === l.id
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setManagingLists((v) => !v)}
            className="cursor-pointer text-xs font-semibold text-accent-ink hover:underline"
          >
            {managingLists ? 'Listo' : 'Gestionar listas'}
          </button>
        </div>

        {managingLists && (
          <div className="space-y-2.5 rounded-2xl border border-line bg-surface p-4 shadow-soft">
            <div className="flex gap-2">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (addTaskList({ name: newListName })) {
                      setNewListName('');
                    }
                  }
                }}
                placeholder="Nueva lista (ej: Mudanza, Salud, Compras del depto)..."
                className="flex-1 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => {
                  if (addTaskList({ name: newListName })) {
                    setNewListName('');
                  }
                }}
                className="cursor-pointer rounded-xl bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-on"
              >
                Crear lista
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {taskLists.map((l) => (
                <div
                  key={l.id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-2.5 py-1 text-xs"
                >
                  {editingListId === l.id ? (
                    <>
                      <input
                        type="text"
                        autoFocus
                        value={editingListName}
                        onChange={(e) => setEditingListName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            updateTaskList(l.id, { name: editingListName });
                            setEditingListId(null);
                          }
                        }}
                        className="w-28 rounded border border-accent bg-surface px-1.5 py-0.5 text-xs text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateTaskList(l.id, { name: editingListName });
                          setEditingListId(null);
                        }}
                        className="cursor-pointer font-bold text-accent-ink"
                      >
                        OK
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-ink">{l.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingListId(l.id);
                          setEditingListName(l.name);
                        }}
                        title="Renombrar lista"
                        className="cursor-pointer text-muted hover:text-ink"
                      >
                        <Icon name="edit" size={12} />
                      </button>
                      {taskLists.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteTaskList(l.id)}
                          title="Eliminar lista"
                          className="cursor-pointer text-muted hover:text-danger"
                        >
                          <Icon name="cancel" size={12} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FILTROS POR VENCIMIENTO Y BÚSQUEDA */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Cualquier fecha' },
                { id: 'overdue', label: 'Vencidas' },
                { id: 'today', label: 'Hoy' },
                { id: 'upcoming', label: 'Próximas' },
                { id: 'nodate', label: 'Sin fecha' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDueFilter(f.id)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[0.7rem] font-semibold transition-colors ${
                  dueFilter === f.id
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="cursor-pointer rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              {showCompleted ? 'Ocultar completadas' : 'Mostrar completadas'}
            </button>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tarea o subtarea..."
              className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* LISTADO AGRUPADO */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-surface/50 p-10 text-center">
          <p className="text-sm font-bold text-ink">No hay tareas para mostrar</p>
          <p className="mt-1 text-xs text-muted">
            Escribí arriba tu próxima tarea, trámite o subtarea para organizarla.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map(
            (sec) =>
              sec.items.length > 0 && (
                <section key={sec.key} className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    {sec.title} ({sec.items.length})
                  </h3>
                  <ul className="space-y-2.5">{sec.items.map(renderTaskCard)}</ul>
                </section>
              ),
          )}

          {showCompleted && groupedPending.done.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                Completadas ({groupedPending.done.length})
              </h3>
              <ul className="space-y-2.5">{groupedPending.done.map(renderTaskCard)}</ul>
            </section>
          )}
        </div>
      )}

      {/* MODAL PARA VINCULAR GASTO A MIS FINANZAS */}
      {expenseTask && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setExpenseTask(null)}
        >
          <form
            onSubmit={handleLinkExpenseSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">Vincular gasto a tarea</h3>
              <button
                type="button"
                onClick={() => setExpenseTask(null)}
                className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:text-ink"
              >
                <Icon name="cancel" size={16} />
              </button>
            </div>

            <p className="text-xs text-muted">
              Tarea: <strong className="text-ink">{expenseTask.title}</strong>
            </p>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Monto</label>
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="$ 0"
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Cuenta</label>
              <select
                value={expenseAccountId}
                onChange={(e) => setExpenseAccountId(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              >
                {sortAccountsByFavorite(accounts).map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency ?? 'ARS'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Categoría</label>
              <input
                type="text"
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            {parsePrice(expenseAmount) > 0 && (
              <p className="text-xs text-muted">
                Se registrará un gasto de{' '}
                <strong className="tabular-nums text-ink">
                  {money(roundMoney(parsePrice(expenseAmount)))}
                </strong>
                .
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExpenseTask(null)}
                className="cursor-pointer rounded-xl border border-line px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on"
              >
                Registrar gasto
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}