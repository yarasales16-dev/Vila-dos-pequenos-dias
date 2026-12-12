import type { LocalDate } from './dates';

export type Id = string;

/* ---------- Jardim ---------- */

export const PLANT_SPECIES = ['samambaia', 'girassol', 'mandacaru', 'lavanda', 'costela-de-adao', 'ipe-rosa'] as const;
export type PlantSpecies = (typeof PLANT_SPECIES)[number];

export type Frequency = { type: 'daily' } | { type: 'weekly'; days: number[] };

/** Versão da agenda: vale a partir de `effectiveFrom` até a próxima versão. */
export interface ScheduleVersion {
  effectiveFrom: LocalDate;
  frequency: Frequency;
}

/** Período de pausa: `[start, end)`. `end === null` significa pausa em curso. */
export interface PausePeriod {
  start: LocalDate;
  end: LocalDate | null;
}

export interface Habit {
  id: Id;
  name: string;
  description: string;
  species: PlantSpecies;
  startDate: LocalDate;
  schedule: ScheduleVersion[];
  pauses: PausePeriod[];
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
  demo?: boolean;
}

export interface HabitLog {
  /** `${habitId}|${date}` — garante uma conclusão por hábito por data. */
  id: Id;
  habitId: Id;
  date: LocalDate;
  createdAt: number;
  demo?: boolean;
}

/* ---------- Cafeteria ---------- */

export const PRIORITIES = ['baixa', 'media', 'alta'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
  id: Id;
  title: string;
  notes: string;
  dueDate: LocalDate | null;
  priority: Priority;
  status: TaskStatus;
  completedAt: number | null;
  /** Instante em que foi destacada na mesa de hoje (ordena os destaques); null = sem destaque. */
  highlightedAt: number | null;
  createdAt: number;
  updatedAt: number;
  demo?: boolean;
}

export interface FocusSession {
  /** Mesmo id da execução do temporizador: impede registro duplicado. */
  id: Id;
  taskId: Id | null;
  taskTitle: string | null;
  startedAt: number;
  endedAt: number;
  minutes: number;
  demo?: boolean;
}

/* ---------- Terrário ---------- */

export const CONTAINERS = ['pote', 'cupula', 'aquario'] as const;
export type ContainerKind = (typeof CONTAINERS)[number];

export interface TerrariumItem {
  id: Id;
  kind: string;
  /** Posição relativa (0–1) dentro da área útil do recipiente; âncora na base do objeto. */
  x: number;
  y: number;
}

export interface TerrariumComposition {
  id: 'main';
  container: ContainerKind;
  items: TerrariumItem[];
  lighting: 'dia' | 'noite';
  rain: boolean;
  animations: boolean;
  updatedAt: number;
}

/* ---------- Preferências ---------- */

export type Appearance = 'dia' | 'noite' | 'auto';

export interface Preferences {
  id: 'main';
  villageName: string;
  appearance: Appearance;
  onboarded: boolean;
  focusMinutes: number;
  breakMinutes: number;
  soundEnabled: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  id: 'main',
  villageName: 'Vila dos Pequenos Dias',
  appearance: 'auto',
  onboarded: false,
  focusMinutes: 25,
  breakMinutes: 5,
  soundEnabled: false,
};
