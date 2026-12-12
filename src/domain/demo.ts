import { addDays, parseLocalDate, type LocalDate } from './dates';
import { logId } from './habits';
import type { FocusSession, Habit, HabitLog, Task } from './types';

/**
 * Dados demonstrativos, sempre marcados com `demo: true` para poderem ser removidos.
 * As datas são relativas a hoje para que a demonstração faça sentido em qualquer dia.
 */
export function buildDemoData(today: LocalDate, now: number, newId: () => string) {
  const mk = (partial: Pick<Habit, 'name' | 'description' | 'species' | 'schedule'> & { startOffset: number }): Habit => ({
    id: newId(),
    name: partial.name,
    description: partial.description,
    species: partial.species,
    startDate: addDays(today, partial.startOffset),
    schedule: partial.schedule.map((v) => ({ ...v, effectiveFrom: addDays(today, partial.startOffset) })),
    pauses: [],
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    demo: true,
  });

  const habits: Habit[] = [
    mk({
      name: 'Beber água ao acordar',
      description: 'Um copo antes do café.',
      species: 'samambaia',
      schedule: [{ effectiveFrom: today, frequency: { type: 'daily' } }],
      startOffset: -30,
    }),
    mk({
      name: 'Ler 10 páginas',
      description: '',
      species: 'girassol',
      schedule: [{ effectiveFrom: today, frequency: { type: 'weekly', days: [1, 3, 5] } }],
      startOffset: -20,
    }),
    mk({
      name: 'Alongar',
      description: 'Cinco minutos já contam.',
      species: 'lavanda',
      schedule: [{ effectiveFrom: today, frequency: { type: 'daily' } }],
      startOffset: -6,
    }),
  ];

  // Padrão determinístico de conclusões passadas, com lacunas (sem culpa).
  const counts = [24, 9, 2];
  const habitLogs: HabitLog[] = [];
  habits.forEach((h, i) => {
    let added = 0;
    for (let back = 1; added < counts[i] && back <= 30; back++) {
      const date = addDays(today, -back);
      if (date < h.startDate) break;
      if ((back + i) % 4 === 0) continue;
      habitLogs.push({ id: logId(h.id, date), habitId: h.id, date, createdAt: now, demo: true });
      added++;
    }
  });

  const task = (title: string, extra: Partial<Task>): Task => ({
    id: newId(),
    title,
    notes: '',
    dueDate: null,
    priority: 'media',
    status: 'todo',
    completedAt: null,
    highlightedAt: null,
    createdAt: now,
    updatedAt: now,
    demo: true,
    ...extra,
  });

  const tasks: Task[] = [
    task('Responder e-mails pendentes', { dueDate: today, priority: 'alta', highlightedAt: now }),
    task('Organizar a mesa de trabalho', { dueDate: addDays(today, -2), priority: 'baixa' }),
    task('Planejar a semana', { status: 'doing', dueDate: addDays(today, 1), notes: 'Revisar compromissos e prioridades.' }),
    task('Separar livros para doar', {}),
    task('Regar as plantas da varanda', { status: 'done', completedAt: now - 3_600_000 }),
  ];

  const start = parseLocalDate(addDays(today, -1)).getTime();
  const focusSessions: FocusSession[] = [
    { id: newId(), taskId: tasks[0].id, taskTitle: tasks[0].title, startedAt: start, endedAt: start + 25 * 60_000, minutes: 25, demo: true },
  ];

  return { habits, habitLogs, tasks, focusSessions };
}
