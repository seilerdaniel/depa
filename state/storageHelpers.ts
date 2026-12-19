import type { TaskList } from '@/lib/types';
import { LS_STUDIES_KEY } from '@/lib/studiesStorage';
import { LS_PROJECTS_KEY } from '@/lib/projectsStorage';
import { LS_HEALTH_KEY } from '@/lib/healthStorage';

const EXTRA_KEYS = {
  TASKS: 'depa.tasks.v1',
  HABITS: 'depa.habits.v1',
  GROCERY: 'depa.grocery.v1',
  STUDIES: LS_STUDIES_KEY,
  PROJECTS: LS_PROJECTS_KEY,
  HEALTH: LS_HEALTH_KEY,
} as const;

const DEFAULT_TASK_LISTS: TaskList[] = [
  { id: 'list-general', name: 'General', color: 'accent', createdAt: 1 },
  { id: 'list-tramites', name: 'Trámites', color: 'high', createdAt: 2 },
  { id: 'list-hogar', name: 'Departamento', color: 'low', createdAt: 3 },
];

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Evita romper en modo privado o cuota llena
  }
}

export { EXTRA_KEYS, DEFAULT_TASK_LISTS, readJson, writeJson };
