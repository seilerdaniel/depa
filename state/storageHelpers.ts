import type { TaskList } from '@/lib/types';
import { LS_STUDIES_KEY } from '@/lib/studiesStorage';
import { LS_PROJECTS_KEY } from '@/lib/projectsStorage';
import { LS_HEALTH_KEY } from '@/lib/healthStorage';
import {
  readLocalJsonValue,
  writeLocalJsonValue,
  type LocalWriteResult,
} from '@/lib/localStorageSafe';
import type { StorageDomain } from '@/lib/storageHealth';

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

interface ExtraKeyConfig {
  domain: StorageDomain;
  requireArray?: boolean;
  requireObject?: boolean;
  invalidMessage: string;
}

const EXTRA_KEY_CONFIGS: Record<string, ExtraKeyConfig> = {
  [EXTRA_KEYS.TASKS]: {
    domain: 'tasks',
    requireObject: true,
    invalidMessage: 'Las tareas guardadas tienen un formato inválido.',
  },
  [EXTRA_KEYS.HABITS]: {
    domain: 'habits',
    requireArray: true,
    invalidMessage: 'Los hábitos guardados tienen un formato inválido.',
  },
  [EXTRA_KEYS.GROCERY]: {
    domain: 'grocery',
    requireObject: true,
    invalidMessage: 'La despensa y los tickets guardados tienen un formato inválido.',
  },
  [EXTRA_KEYS.STUDIES]: {
    domain: 'studies',
    requireArray: true,
    invalidMessage: 'Los estudios guardados tienen un formato inválido.',
  },
  [EXTRA_KEYS.PROJECTS]: {
    domain: 'projects',
    requireArray: true,
    invalidMessage: 'Los proyectos guardados tienen un formato inválido.',
  },
  [EXTRA_KEYS.HEALTH]: {
    domain: 'health',
    requireObject: true,
    invalidMessage: 'Los datos de salud guardados tienen un formato inválido.',
  },
};

function readJson<T>(key: string, fallback: T): T {
  const config = EXTRA_KEY_CONFIGS[key];
  if (config) {
    return readLocalJsonValue(
      key,
      config.domain,
      (parsed) => parsed as T,
      () => fallback,
      {
        requireArray: config.requireArray,
        requireObject: config.requireObject,
        invalidMessage: config.invalidMessage,
      },
    );
  }
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): LocalWriteResult {
  const config = EXTRA_KEY_CONFIGS[key];
  if (config) {
    return writeLocalJsonValue(key, config.domain, value);
  }
  if (typeof window === 'undefined') {
    return {
      success: false,
      error: new Error('El almacenamiento local del navegador no está disponible.'),
    };
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
}

export { EXTRA_KEYS, DEFAULT_TASK_LISTS, readJson, writeJson };
