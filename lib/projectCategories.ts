export const PROJECT_CATEGORY_MAX_LENGTH = 40;
export const LS_PROJECT_CATEGORIES_KEY = 'depa.projectCategories.v1';

export const DEFAULT_PROJECT_CATEGORIES = [
  'finanzas',
  'salud',
  'lectura',
  'estudios',
  'musica',
  'otro',
] as const;

export const DEFAULT_PROJECT_CATEGORY_LABELS: Record<string, string> = {
  finanzas: 'Finanzas',
  salud: 'Salud',
  lectura: 'Lectura',
  estudios: 'Estudios',
  musica: 'Música',
  otro: 'Otro',
};

const DEFAULT_CATEGORY_ALIASES: Record<string, string> = {
  finanzas: 'finanzas',
  salud: 'salud',
  lectura: 'lectura',
  estudios: 'estudios',
  musica: 'musica',
  'música': 'musica',
  otro: 'otro',
};

export interface ProjectCategoryMutationResult {
  ok: boolean;
  error?: string;
  category?: string;
  movedProjects?: number;
}

export function normalizeProjectCategoryName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.replace(/\s+/g, ' ').trim().slice(0, PROJECT_CATEGORY_MAX_LENGTH);
  if (!clean) return '';
  const alias = DEFAULT_CATEGORY_ALIASES[clean.toLocaleLowerCase('es')];
  return alias ?? clean;
}

export function projectCategoryKey(name: string): string {
  return name.trim().toLocaleLowerCase('es');
}

export function getProjectCategoryLabel(category: string): string {
  return DEFAULT_PROJECT_CATEGORY_LABELS[category] ?? category;
}

function categoryMatchKeys(category: string): string[] {
  return Array.from(
    new Set([
      projectCategoryKey(category),
      projectCategoryKey(getProjectCategoryLabel(category)),
    ]),
  );
}

export function isDefaultProjectCategory(category: string): boolean {
  return (DEFAULT_PROJECT_CATEGORIES as readonly string[]).includes(category);
}

export function findProjectCategoryByName(
  categories: readonly string[],
  name: string,
): string | undefined {
  const targetKeys = new Set(categoryMatchKeys(normalizeProjectCategoryName(name) || name));
  return categories.find((category) =>
    categoryMatchKeys(category).some((key) => targetKeys.has(key)),
  );
}

export function normalizeProjectCategories(
  raw: unknown,
  projects?: readonly { category?: unknown }[],
): string[] {
  const values = Array.isArray(raw) ? raw : [];
  const result: string[] = [...DEFAULT_PROJECT_CATEGORIES];
  const seen = new Set(result.map(projectCategoryKey));

  const add = (value: unknown) => {
    const clean = normalizeProjectCategoryName(value);
    if (!clean) return;
    const key = projectCategoryKey(clean);
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const value of values) add(value);
  if (Array.isArray(projects)) {
    for (const project of projects) add(project?.category);
  }

  return result;
}

export function loadProjectCategories(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_PROJECT_CATEGORIES];
  try {
    const raw = window.localStorage.getItem(LS_PROJECT_CATEGORIES_KEY);
    if (!raw) return [...DEFAULT_PROJECT_CATEGORIES];
    return normalizeProjectCategories(JSON.parse(raw));
  } catch {
    return [...DEFAULT_PROJECT_CATEGORIES];
  }
}

export function saveProjectCategories(categories: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LS_PROJECT_CATEGORIES_KEY,
      JSON.stringify(normalizeProjectCategories(categories)),
    );
  } catch {
    // Sin localStorage disponible: el estado en memoria sigue funcionando.
  }
}
