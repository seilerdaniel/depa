import type {
  PersonalProject,
  ProjectCategory,
  ProjectProgressMode,
  ProjectStatus,
} from '@/lib/types';

export const PROJECT_INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

export const PROJECT_LABEL_CLASS =
  'mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted';

export const CATEGORY_STYLES: Record<string, string> = {
  finanzas: 'border-accent/30 bg-accent/10 text-accent-ink',
  salud: 'border-low/30 bg-low/10 text-low',
  lectura: 'border-medium/30 bg-medium/10 text-medium',
  estudios: 'border-high/30 bg-high/10 text-high',
  musica: 'border-danger/30 bg-danger/10 text-danger',
  otro: 'border-line bg-surface-2 text-muted',
};

const CUSTOM_CATEGORY_STYLES = [
  'border-accent/30 bg-accent/10 text-accent-ink',
  'border-low/30 bg-low/10 text-low',
  'border-medium/30 bg-medium/10 text-medium',
  'border-high/30 bg-high/10 text-high',
  'border-danger/30 bg-danger/10 text-danger',
] as const;

export function getProjectCategoryStyle(category: string): string {
  const known = CATEGORY_STYLES[category];
  if (known) return known;
  let hash = 0;
  for (let index = 0; index < category.length; index += 1) {
    hash = (hash * 31 + category.charCodeAt(index)) >>> 0;
  }
  return CUSTOM_CATEGORY_STYLES[hash % CUSTOM_CATEGORY_STYLES.length];
}

export const STATUS_STYLES: Record<ProjectStatus, string> = {
  activa: 'border-accent/30 bg-accent/10 text-accent-ink',
  pausada: 'border-medium/30 bg-medium/10 text-medium',
  completada: 'border-low/30 bg-low/10 text-low',
};

export type ProjectFormPayload = Partial<PersonalProject> & { title: string };

export interface ProjectTemplateMilestone {
  title: string;
  dueDate?: string;
}

export interface ProjectTemplate {
  id: string;
  title: string;
  subtitle: string;
  category: ProjectCategory;
  progressMode: ProjectProgressMode;
  currentValue?: number;
  targetValue?: number;
  unit?: string;
  progressPct?: number;
  milestones: ProjectTemplateMilestone[];
  notes: string;
}

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  {
    id: 'save-usd-3000',
    title: 'Ahorrar USD 3.000',
    subtitle: 'Meta financiera anual con aportes y hitos de control.',
    category: 'finanzas',
    progressMode: 'manual',
    currentValue: 0,
    targetValue: 3000,
    unit: 'USD',
    milestones: [
      { title: 'Definir aporte mensual', dueDate: '2027-01' },
      { title: 'Ahorrar USD 1.500', dueDate: '2027-06' },
      { title: 'Llegar a USD 3.000', dueDate: '2027-12' },
    ],
    notes:
      'Podés vincular esta meta a una meta de ahorro desde Editar para seguir su avance real sin duplicar montos.',
  },
  {
    id: 'weight-61-71',
    title: 'Subir de 61 a 71 kg',
    subtitle: 'Objetivo de salud con seguimiento de peso y constancia.',
    category: 'salud',
    progressMode: 'manual',
    currentValue: 61,
    targetValue: 71,
    unit: 'kg',
    milestones: [
      { title: 'Rutina de fuerza 3x semana', dueDate: '2027-02' },
      { title: 'Llegar a 66 kg', dueDate: '2027-07' },
      { title: 'Alcanzar 71 kg', dueDate: '2027-12' },
    ],
    notes: 'Acompañar con alimentación y control médico periódico.',
  },
  {
    id: 'read-20-books',
    title: 'Leer 20 libros',
    subtitle: 'Hábito de lectura medido en libros completados.',
    category: 'lectura',
    progressMode: 'manual',
    currentValue: 0,
    targetValue: 20,
    unit: 'libros',
    milestones: [
      { title: 'Leer 5 libros', dueDate: '2027-03' },
      { title: 'Leer 10 libros', dueDate: '2027-07' },
      { title: 'Completar 20 libros', dueDate: '2027-12' },
    ],
    notes: 'Registrar cada libro terminado con un check-in rápido.',
  },
  {
    id: 'start-university',
    title: 'Iniciar universidad',
    subtitle: 'Proyecto de estudios con hitos administrativos y de cursada.',
    category: 'estudios',
    progressMode: 'milestones',
    milestones: [
      { title: 'Elegir carrera', dueDate: '2027-02' },
      { title: 'Completar inscripción', dueDate: '2027-03' },
      { title: 'Comenzar cursada', dueDate: '2027-04' },
    ],
    notes: 'Revisar requisitos, documentación y fechas del calendario académico.',
  },
  {
    id: 'learn-violin',
    title: 'Aprender violín',
    subtitle: 'Meta musical con práctica sostenida y primeros logros.',
    category: 'musica',
    progressMode: 'milestones',
    milestones: [
      { title: 'Conseguir instrumento', dueDate: '2027-01' },
      { title: 'Practicar escalas y arpegios', dueDate: '2027-04' },
      { title: 'Tocar primera canción completa', dueDate: '2027-08' },
    ],
    notes: 'Reservar al menos tres prácticas cortas por semana.',
  },
] as const;

export function buildTemplateProjectInput(template: ProjectTemplate): ProjectFormPayload {
  return {
    title: template.title,
    description: template.subtitle,
    category: template.category,
    status: 'activa',
    targetDate: '2027-12',
    progressMode: template.progressMode,
    ...(template.currentValue !== undefined ? { currentValue: template.currentValue } : {}),
    ...(template.targetValue !== undefined ? { targetValue: template.targetValue } : {}),
    ...(template.unit ? { unit: template.unit } : {}),
    ...(template.progressPct !== undefined ? { progressPct: template.progressPct } : {}),
    milestones: template.milestones.map((milestone) => ({
      id: '',
      title: milestone.title,
      done: false,
      ...(milestone.dueDate ? { dueDate: milestone.dueDate } : {}),
    })),
    notes: template.notes,
  };
}
