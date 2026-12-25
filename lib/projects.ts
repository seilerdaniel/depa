import type { PersonalProject, ProjectMilestone, SavingsGoal } from './types';
import { moneyWithCurrency } from './utils';

export type ProjectHorizon = '2027' | '2028+' | 'Sin fecha' | 'Completados';

export const PROJECT_HORIZON_ORDER: readonly ProjectHorizon[] = [
  '2027',
  '2028+',
  'Sin fecha',
  'Completados',
];

export const PROJECT_HORIZON_DESCRIPTIONS: Record<ProjectHorizon, string> = {
  '2027': 'Metas con fecha objetivo hasta 2027',
  '2028+': 'Objetivos multi-año, viajes, moto y metas desde 2028',
  'Sin fecha': 'Metas activas o pausadas sin fecha objetivo definida',
  Completados: 'Metas finalizadas',
};

export function getProjectHorizon(
  project: Pick<PersonalProject, 'status' | 'targetDate'>,
): ProjectHorizon {
  if (project.status === 'completada') return 'Completados';
  const targetDate = typeof project.targetDate === 'string' ? project.targetDate.trim() : '';
  const match = /^(\d{4})/.exec(targetDate);
  if (!match) return 'Sin fecha';
  const year = Number(match[1]);
  if (!Number.isFinite(year)) return 'Sin fecha';
  return year <= 2027 ? '2027' : '2028+';
}

export interface ProjectProgress {
  pct: number;
  ratio: number;
  doneMilestones: number;
  totalMilestones: number;
  pendingMilestones: number;
  currentMilestone: ProjectMilestone | null;
  linkedGoal: SavingsGoal | null;
  linkedGoalMissing: boolean;
  mode: PersonalProject['progressMode'];
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

export function clampProjectPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function computeProjectProgress(
  project: PersonalProject,
  savingsGoals: readonly SavingsGoal[] = [],
): ProjectProgress {
  const milestones = Array.isArray(project.milestones) ? project.milestones : [];
  const totalMilestones = milestones.length;
  const doneMilestones = milestones.filter((milestone) => milestone.done).length;
  const pendingMilestones = totalMilestones - doneMilestones;
  const currentMilestone = milestones.find((milestone) => !milestone.done) ?? null;

  let ratio = 0;
  let linkedGoal: SavingsGoal | null = null;
  let linkedGoalMissing = false;

  if (project.status === 'completada') {
    ratio = 1;
  } else if (project.progressMode === 'linked_savings') {
    linkedGoal = project.linkedSavingsGoalId
      ? savingsGoals.find((goal) => goal.id === project.linkedSavingsGoalId) ?? null
      : null;
    linkedGoalMissing = Boolean(project.linkedSavingsGoalId) && linkedGoal === null;
    if (linkedGoal && linkedGoal.targetAmount > 0) {
      ratio = clamp01(linkedGoal.currentAmount / linkedGoal.targetAmount);
    }
  } else if (project.progressMode === 'milestones') {
    ratio = totalMilestones > 0 ? doneMilestones / totalMilestones : 0;
  } else {
    const target = typeof project.targetValue === 'number' ? project.targetValue : 0;
    const current = typeof project.currentValue === 'number' ? project.currentValue : 0;
    if (target > 0) {
      ratio = clamp01(current / target);
    } else {
      ratio = clamp01((project.progressPct ?? 0) / 100);
    }
  }

  return {
    pct: Math.round(ratio * 100),
    ratio,
    doneMilestones,
    totalMilestones,
    pendingMilestones,
    currentMilestone,
    linkedGoal,
    linkedGoalMissing,
    mode: project.progressMode,
  };
}

const MONTH_SHORT = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export function formatProjectTargetDate(targetDate?: string): string {
  if (!targetDate) return 'Sin fecha objetivo';
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(targetDate);
  if (!match) return targetDate;
  const month = MONTH_SHORT[Number(match[2]) - 1] ?? match[2];
  return `${month} ${match[1]}`;
}

const projectNumberFormatter = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 2,
});

export function formatProjectNumber(value: number): string {
  return projectNumberFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatProjectMetric(project: PersonalProject, progress: ProjectProgress): string {
  if (progress.mode === 'linked_savings' && progress.linkedGoal) {
    const goal = progress.linkedGoal;
    return `${moneyWithCurrency(goal.currentAmount, goal.currency)} / ${moneyWithCurrency(
      goal.targetAmount,
      goal.currency,
    )}`;
  }
  if (
    progress.mode === 'manual' &&
    typeof project.targetValue === 'number' &&
    project.targetValue > 0
  ) {
    const current = typeof project.currentValue === 'number' ? project.currentValue : 0;
    const unit = project.unit?.trim() ? ` ${project.unit.trim()}` : '';
    return `${formatProjectNumber(current)} → ${formatProjectNumber(project.targetValue)}${unit}`;
  }
  return `${progress.pct}%`;
}
