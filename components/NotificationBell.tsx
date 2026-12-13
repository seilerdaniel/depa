'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useData, useFinance, useTasks, useToast, useUI } from '@/state/AppProvider';
import {
  analyzeRecurringExpenseStatus,
  currentDateKey,
  currentMonthKey,
  daysBetween,
  formatMonth,
  money,
  moneyWithCurrency,
} from '@/lib/utils';
import { getFinalSubscriptionPrice, isSubscriptionExpense } from '@/lib/subscriptions';
import { Icon } from './Icon';

function readNotificationPermission(): NotificationPermission {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission;
  }
  return 'default';
}

export function NotificationBell() {
  const { items } = useData();
  const { accounts, recurringExpenses, payRecurringExpense } = useFinance();
  const { tasks } = useTasks();
  const { setSelectedItem, setView } = useUI();
  const { showToast } = useToast();

  const [permission, setPermission] = useState<NotificationPermission>(readNotificationPermission);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentMonth = currentMonthKey();

  const pendingThisMonth = useMemo(
    () =>
      items.filter(
        (i) => !i.bought && !i.wishlist && i.purchaseMonth === currentMonth,
      ),
    [items, currentMonth],
  );

  // Recurrentes vencidos o por vencer en los próximos 5 días
  const dueRecurring = useMemo(
    () =>
      recurringExpenses
        .map((expense) => ({
          expense,
          status: analyzeRecurringExpenseStatus(expense),
        }))
        .filter(
          ({ expense, status }) =>
            expense.active &&
            status.appliesThisMonth &&
            !status.isPaidThisMonth &&
            (status.state === 'overdue' || status.state === 'due-soon'),
        )
        .sort((a, b) => (a.status.daysUntilDue ?? 0) - (b.status.daysUntilDue ?? 0)),
    [recurringExpenses],
  );

  const pendingSubscriptions = useMemo(
    () => dueRecurring.filter(({ expense }) => isSubscriptionExpense(expense)),
    [dueRecurring],
  );

  const pendingServices = useMemo(
    () => dueRecurring.filter(({ expense }) => !isSubscriptionExpense(expense)),
    [dueRecurring],
  );

  // Tareas vencidas, para hoy o que vencen en los próximos 7 días
  const todayKey = currentDateKey();
  const dueTasks = useMemo(() => {
    const todayDate = new Date(`${todayKey}T12:00:00`);
    return tasks
      .filter((task) => !task.completed && task.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate))
      .map((task) => ({
        task,
        daysUntil: daysBetween(new Date(`${task.dueDate}T12:00:00`), todayDate),
      }))
      .filter(({ daysUntil }) => daysUntil <= 7)
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [tasks, todayKey]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const hasPending =
    dueTasks.length > 0 ||
    pendingThisMonth.length > 0 ||
    pendingSubscriptions.length > 0 ||
    pendingServices.length > 0;
  const totalPending =
    dueTasks.length +
    pendingThisMonth.length +
    pendingSubscriptions.length +
    pendingServices.length;

  const sendSystemNotification = () => {
    if (!hasPending) {
      new Notification('Depa', {
        body: 'No tenés tareas por vencer, compras planificadas, servicios ni suscripciones por debitar. ¡Todo al día!',
        icon: '/favicon.svg',
      });
      return;
    }

    const parts: string[] = [];
    if (dueTasks.length > 0) {
      parts.push(`Tareas: ${dueTasks.map(({ task }) => task.title).join(', ')}`);
    }
    if (pendingSubscriptions.length > 0) {
      parts.push(`Suscripciones: ${pendingSubscriptions.map(({ expense }) => expense.name).join(', ')}`);
    }
    if (pendingServices.length > 0) {
      parts.push(`Servicios: ${pendingServices.map(({ expense }) => expense.name).join(', ')}`);
    }
    if (pendingThisMonth.length > 0) {
      parts.push(`Compras: ${pendingThisMonth.map((i) => i.name).join(', ')}`);
    }

    new Notification('Recordatorio de Depa', {
      body: parts.join(' · '),
      icon: '/favicon.svg',
    });
  };

  const handleSystemAlert = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Este entorno no soporta notificaciones del sistema.');
      return;
    }

    if (permission === 'granted') {
      sendSystemNotification();
      showToast('Notificación enviada');
      return;
    }

    if (permission === 'denied') {
      showToast('Las notificaciones del sistema están bloqueadas en este navegador/ventana.');
      return;
    }

    const result = await Notification.requestPermission();
    setPermission(result);

    if (result === 'granted') {
      sendSystemNotification();
      showToast('Notificaciones activadas');
    } else {
      showToast('No se otorgó permiso para notificaciones del sistema.');
    }
  };

  const renderRecurringRow = ({
    expense,
    status,
  }: (typeof dueRecurring)[number]) => {
    const days = status.daysUntilDue ?? 0;
    const isOverdue = status.state === 'overdue';
    const finalAmount = getFinalSubscriptionPrice(expense);
    const account = accounts.find((a) => a.id === expense.accountId);

    return (
      <div
        key={expense.id}
        className="flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-surface-2"
      >
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setView('finance');
          }}
          className="min-w-0 cursor-pointer text-left"
        >
          <p className="truncate text-xs font-semibold text-ink">{expense.name}</p>
          <p
            className={`text-[0.65rem] ${
              isOverdue ? 'font-semibold text-danger' : 'text-muted'
            }`}
          >
            {isOverdue
              ? `Venció hace ${Math.abs(days)} d`
              : days === 0
                ? 'Debita hoy'
                : `En ${days} d`}
            {account ? ` · ${account.name}` : ''}
          </p>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-xs font-bold tabular-nums text-ink">
            {moneyWithCurrency(finalAmount, expense.currency ?? 'ARS')}
          </span>
          {expense.accountId ? (
            <button
              type="button"
              onClick={() => payRecurringExpense(expense.id)}
              className="inline-flex min-h-[28px] cursor-pointer items-center rounded-lg bg-accent px-2.5 text-[0.65rem] font-bold text-accent-on transition-opacity hover:opacity-90"
            >
              Pagar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setView('finance');
              }}
              className="cursor-pointer text-[0.65rem] font-bold text-accent hover:underline"
            >
              Ver
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          hasPending
            ? `Recordatorios: ${totalPending} pendientes entre tareas, compras, servicios y suscripciones`
            : 'Recordatorios del mes'
        }
        title="Recordatorios de tareas, compras, servicios y suscripciones"
        className={`relative cursor-pointer rounded-full border p-2 transition-colors ${
          open
            ? 'border-accent bg-accent-soft text-accent-ink'
            : 'border-line bg-surface text-muted hover:text-ink'
        }`}
      >
        <Icon name="bell" size={18} />
        {hasPending && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full bg-danger"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recordatorios"
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between border-b border-line bg-surface-2/40 px-4 py-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                Recordatorios
              </h3>
              <p className="text-[0.68rem] capitalize text-muted">
                {formatMonth(currentMonth)}
              </p>
            </div>
            {hasPending && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.65rem] font-bold text-accent-ink">
                {totalPending} {totalPending === 1 ? 'pendiente' : 'pendientes'}
              </span>
            )}
          </div>

          <div className="max-h-80 divide-y divide-line/60 overflow-y-auto">
            {dueTasks.length > 0 && (
              <>
                <div className="bg-surface-2/30 px-4 py-1.5">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                    Tareas por vencer
                  </p>
                </div>
                {dueTasks.map(({ task, daysUntil }) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setView('tareas');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{task.title}</p>
                      <p
                        className={`text-[0.65rem] ${
                          daysUntil < 0 ? 'font-semibold text-danger' : 'text-muted'
                        }`}
                      >
                        {daysUntil < 0
                          ? `Venció hace ${Math.abs(daysUntil)} d`
                          : daysUntil === 0
                            ? 'Vence hoy'
                            : daysUntil === 1
                              ? 'Vence mañana'
                              : `En ${daysUntil} d`}
                      </p>
                    </div>
                    {task.important && (
                      <span className="shrink-0 rounded-full bg-high-soft px-2 py-0.5 text-[0.6rem] font-bold text-high">
                        Importante
                      </span>
                    )}
                  </button>
                ))}
              </>
            )}

            {pendingSubscriptions.length > 0 && (
              <>
                <div className="bg-surface-2/30 px-4 py-1.5">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                    Suscripciones por debitar
                  </p>
                </div>
                {pendingSubscriptions.map(renderRecurringRow)}
              </>
            )}

            {pendingServices.length > 0 && (
              <>
                <div className="bg-surface-2/30 px-4 py-1.5">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                    Servicios por vencer
                  </p>
                </div>
                {pendingServices.map(renderRecurringRow)}
              </>
            )}

            {pendingThisMonth.length > 0 && (
              <>
                <div className="bg-surface-2/30 px-4 py-1.5">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                    Compras planificadas este mes
                  </p>
                </div>
                {pendingThisMonth.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setSelectedItem(item);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                      <p className="truncate text-[0.65rem] text-muted">{item.category}</p>
                    </div>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-ink">
                      {money(item.price)}
                    </span>
                  </button>
                ))}
              </>
            )}

            {!hasPending && (
              <div className="px-4 py-6 text-center">
                <p className="text-xs font-semibold text-ink">¡Todo al día!</p>
                <p className="mt-1 text-[0.7rem] text-muted">
                  No tenés tareas, compras, servicios ni suscripciones por vencer este mes.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-2/30 px-4 py-2.5">
            <span className="text-[0.65rem] text-muted">
              {permission === 'granted'
                ? 'Alertas del sistema activas'
                : permission === 'denied'
                  ? 'Alertas del sistema bloqueadas'
                  : 'Alertas del sistema sin activar'}
            </span>
            <button
              type="button"
              onClick={handleSystemAlert}
              className="shrink-0 cursor-pointer text-[0.68rem] font-bold text-accent hover:underline"
            >
              {permission === 'granted' ? 'Probar alerta' : 'Activar alerta'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}