import type { SavingsGoal } from '@/lib/types';
import { toArs } from '@/lib/utils';

export interface SavingsGoalStats {
  savedArs: number;
  targetArs: number;
  activeSavedArs: number;
  activeTargetArs: number;
  activeCount: number;
  completedCount: number;
  progress: number;
  activeProgress: number;
}

const clampProgress = (value: number): number =>
  Math.min(100, Math.max(0, Math.round(value)));

export function selectSavingsGoalStats(
  savingsGoals: readonly SavingsGoal[],
  usdRate?: number | null,
): SavingsGoalStats {
  let savedArs = 0;
  let targetArs = 0;
  let activeSavedArs = 0;
  let activeTargetArs = 0;
  let activeCount = 0;
  let completedCount = 0;

  for (const goal of savingsGoals) {
    const currency = goal.currency ?? 'ARS';
    const current = goal.currentAmount ?? 0;
    const target = goal.targetAmount ?? 0;
    const currentArs = toArs(current, currency, usdRate ?? undefined);
    const targetArsValue = toArs(target, currency, usdRate ?? undefined);

    savedArs += currentArs;
    targetArs += targetArsValue;

    if (target > 0 && current >= target) {
      completedCount += 1;
    } else {
      activeCount += 1;
      activeSavedArs += currentArs;
      activeTargetArs += targetArsValue;
    }
  }

  return {
    savedArs,
    targetArs,
    activeSavedArs,
    activeTargetArs,
    activeCount,
    completedCount,
    progress: targetArs > 0 ? clampProgress((savedArs / targetArs) * 100) : 0,
    activeProgress:
      activeTargetArs > 0
        ? clampProgress((activeSavedArs / activeTargetArs) * 100)
        : completedCount > 0
          ? 100
          : 0,
  };
}
