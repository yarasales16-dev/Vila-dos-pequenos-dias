import { isLocalDate, localDateFromTimestamp, type LocalDate } from './dates';
import type { Priority, Task, TaskStatus } from './types';
import { PRIORITIES } from './types';

export const MAX_HIGHLIGHTS = 3;

export type TaskFilter = 'hoje' | 'todas' | 'sem-data' | 'concluidas';

export const PRIORITY_LABEL: Record<Priority, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };
export const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'A fazer', doing: 'Em andamento', done: 'Concluída' };

const PRIORITY_WEIGHT: Record<Priority, number> = { alta: 0, media: 1, baixa: 2 };

export function isOverdue(task: Task, today: LocalDate): boolean {
  return task.status !== 'done' && task.dueDate !== null && task.dueDate < today;
}

export function isHighlighted(task: Task): boolean {
  return task.highlightedAt !== null && task.status !== 'done';
}

export function highlights(tasks: Task[]): Task[] {
  return tasks.filter(isHighlighted).sort((a, b) => a.highlightedAt! - b.highlightedAt!);
}

export function canHighlight(tasks: Task[], task: Task): boolean {
  return task.status !== 'done' && !isHighlighted(task) && highlights(tasks).length < MAX_HIGHLIGHTS;
}

function byRelevance(a: Task, b: Task): number {
  // Datas mais próximas primeiro, sem data depois; empate por prioridade e criação.
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  if (a.priority !== b.priority) return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
  return a.createdAt - b.createdAt;
}

export function filterTasks(tasks: Task[], filter: TaskFilter, today: LocalDate): Task[] {
  const open = tasks.filter((t) => t.status !== 'done');
  const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  switch (filter) {
    case 'hoje':
      return open.filter((t) => isHighlighted(t) || (t.dueDate !== null && t.dueDate <= today)).sort(byRelevance);
    case 'sem-data':
      return open.filter((t) => t.dueDate === null).sort(byRelevance);
    case 'concluidas':
      return done;
    case 'todas':
      return [...open.sort(byRelevance), ...done];
  }
}

export function completedOn(tasks: Task[], date: LocalDate): Task[] {
  return tasks.filter((t) => t.status === 'done' && t.completedAt !== null && localDateFromTimestamp(t.completedAt) === date);
}

/** Muda o estado mantendo as invariantes: concluir remove o destaque; reabrir limpa a conclusão. */
export function withStatus(task: Task, status: TaskStatus, now: number): Task {
  if (task.status === status) return task;
  return {
    ...task,
    status,
    completedAt: status === 'done' ? now : null,
    highlightedAt: status === 'done' ? null : task.highlightedAt,
    updatedAt: now,
  };
}

export interface TaskInput {
  title: string;
  notes: string;
  dueDate: LocalDate | null;
  priority: Priority;
}

export function validateTaskInput(input: TaskInput): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push('Dê um título à tarefa.');
  if (input.title.trim().length > 120) errors.push('Use até 120 caracteres no título.');
  if (input.notes.length > 2000) errors.push('Use até 2000 caracteres nas notas.');
  if (input.dueDate !== null && !isLocalDate(input.dueDate)) errors.push('Informe uma data prevista válida.');
  if (!PRIORITIES.includes(input.priority)) errors.push('Escolha uma prioridade.');
  return errors;
}
