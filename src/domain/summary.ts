import { localDateFromTimestamp, type LocalDate } from './dates';
import { completedOn } from './tasks';
import type { FocusSession, Habit, HabitLog, Task } from './types';

export interface VillageSummary {
  habitsDoneToday: number;
  tasksDoneToday: number;
  focusMinutesToday: number;
}

/** Sempre derivado dos registros — não há contadores independentes que possam divergir. */
export function villageSummary(
  data: { habits: Habit[]; habitLogs: HabitLog[]; tasks: Task[]; focusSessions: FocusSession[] },
  today: LocalDate,
): VillageSummary {
  const habitIds = new Set(data.habits.map((h) => h.id));
  const habitsDone = new Set(data.habitLogs.filter((l) => l.date === today && habitIds.has(l.habitId)).map((l) => l.habitId));
  return {
    habitsDoneToday: habitsDone.size,
    tasksDoneToday: completedOn(data.tasks, today).length,
    focusMinutesToday: focusMinutesOn(data.focusSessions, today),
  };
}

export function focusMinutesOn(sessions: FocusSession[], date: LocalDate): number {
  return sessions.filter((s) => localDateFromTimestamp(s.endedAt) === date).reduce((sum, s) => sum + s.minutes, 0);
}
