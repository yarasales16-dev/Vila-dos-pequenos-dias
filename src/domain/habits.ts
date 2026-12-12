import { eachDate, isLocalDate, maxDate, minDate, weekday, weekRange, type LocalDate } from './dates';
import type { Frequency, Habit, HabitLog, Id, PausePeriod, PlantSpecies, ScheduleVersion } from './types';
import { PLANT_SPECIES } from './types';

/* ---------- Crescimento ---------- */

export type GrowthStage = 'semente' | 'broto' | 'muda' | 'adulta' | 'floracao';

export const STAGES: { stage: GrowthStage; label: string; min: number }[] = [
  { stage: 'semente', label: 'Semente', min: 0 },
  { stage: 'broto', label: 'Broto', min: 1 },
  { stage: 'muda', label: 'Muda', min: 4 },
  { stage: 'adulta', label: 'Planta adulta', min: 10 },
  { stage: 'floracao', label: 'Floração', min: 20 },
];

export function growthStage(completions: number): GrowthStage {
  let current: GrowthStage = 'semente';
  for (const s of STAGES) if (completions >= s.min) current = s.stage;
  return current;
}

export function stageLabel(stage: GrowthStage): string {
  return STAGES.find((s) => s.stage === stage)!.label;
}

/** Progresso até o próximo estágio; `next` é null na floração. */
export function growthProgress(completions: number): {
  stage: GrowthStage;
  next: { stage: GrowthStage; remaining: number } | null;
  ratio: number;
} {
  const stage = growthStage(completions);
  const idx = STAGES.findIndex((s) => s.stage === stage);
  const nextDef = STAGES[idx + 1];
  if (!nextDef) return { stage, next: null, ratio: 1 };
  const cur = STAGES[idx].min;
  return {
    stage,
    next: { stage: nextDef.stage, remaining: nextDef.min - completions },
    ratio: (completions - cur) / (nextDef.min - cur),
  };
}

/* ---------- Agenda ---------- */

export const logId = (habitId: Id, date: LocalDate) => `${habitId}|${date}`;

export function frequencyOn(habit: Habit, date: LocalDate): Frequency {
  let current = habit.schedule[0];
  for (const v of habit.schedule) if (v.effectiveFrom <= date) current = v;
  return current.frequency;
}

export function currentFrequency(habit: Habit, today: LocalDate): Frequency {
  return frequencyOn(habit, maxDate(today, habit.startDate));
}

export function isPausedOn(habit: Habit, date: LocalDate): boolean {
  return habit.pauses.some((p) => p.start <= date && (p.end === null || date < p.end));
}

export function isPausedNow(habit: Habit): boolean {
  return habit.pauses.some((p) => p.end === null);
}

function frequencyIncludes(freq: Frequency, date: LocalDate): boolean {
  return freq.type === 'daily' || freq.days.includes(weekday(date));
}

/** Ocorrência prevista: depois do início, prevista pela frequência vigente e fora de pausa. */
export function isScheduled(habit: Habit, date: LocalDate): boolean {
  if (date < habit.startDate) return false;
  if (isPausedOn(habit, date)) return false;
  return frequencyIncludes(frequencyOn(habit, date), date);
}

export type LogBlockReason = 'future' | 'before-start' | 'archived' | null;

export function logBlockReason(habit: Habit, date: LocalDate, today: LocalDate): LogBlockReason {
  if (habit.archivedAt !== null) return 'archived';
  if (date > today) return 'future';
  if (date < habit.startDate) return 'before-start';
  return null;
}

/* ---------- Edição ---------- */

function sameFrequency(a: Frequency, b: Frequency): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'daily') return true;
  const da = [...a.days].sort().join(',');
  const db = [...(b as { days: number[] }).days].sort().join(',');
  return da === db;
}

export function normalizeFrequency(freq: Frequency): Frequency {
  if (freq.type === 'daily') return { type: 'daily' };
  const days = [...new Set(freq.days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  return days.length === 7 ? { type: 'daily' } : { type: 'weekly', days };
}

/**
 * A nova frequência vale a partir de hoje (ou do início, se ainda não começou).
 * Versões com vigência a partir dessa data são substituídas; as anteriores ficam intactas.
 */
export function withFrequency(habit: Habit, frequency: Frequency, today: LocalDate): ScheduleVersion[] {
  const freq = normalizeFrequency(frequency);
  if (sameFrequency(currentFrequency(habit, today), freq)) return habit.schedule;
  const effectiveFrom = maxDate(today, habit.startDate);
  const kept = habit.schedule.filter((v) => v.effectiveFrom < effectiveFrom);
  if (kept.length === 0) return [{ effectiveFrom: habit.startDate, frequency: freq }];
  return [...kept, { effectiveFrom, frequency: freq }];
}

export function withPause(habit: Habit, today: LocalDate): PausePeriod[] {
  if (isPausedNow(habit)) return habit.pauses;
  const last = habit.pauses[habit.pauses.length - 1];
  // Retomou e pausou no mesmo dia: reabre o período anterior em vez de criar outro.
  if (last && last.end === today) return [...habit.pauses.slice(0, -1), { start: last.start, end: null }];
  return [...habit.pauses, { start: today, end: null }];
}

export function withResume(habit: Habit, today: LocalDate): PausePeriod[] {
  return habit.pauses
    .map((p) => (p.end === null ? { start: p.start, end: maxDate(today, p.start) } : p))
    .filter((p) => p.end === null || p.start < p.end);
}

export interface HabitInput {
  name: string;
  description: string;
  species: PlantSpecies;
  frequency: Frequency;
  startDate: LocalDate;
}

export function validateHabitInput(input: HabitInput, earliestLog: LocalDate | null): string[] {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push('Dê um nome ao hábito.');
  if (input.name.trim().length > 80) errors.push('Use até 80 caracteres no nome.');
  if (input.description.length > 500) errors.push('Use até 500 caracteres na descrição.');
  if (!PLANT_SPECIES.includes(input.species)) errors.push('Escolha uma espécie de planta.');
  if (!isLocalDate(input.startDate)) errors.push('Informe uma data de início válida.');
  if (input.frequency.type === 'weekly' && input.frequency.days.length === 0)
    errors.push('Escolha pelo menos um dia da semana.');
  if (earliestLog && isLocalDate(input.startDate) && input.startDate > earliestLog)
    errors.push('Há registros antes dessa data. Escolha uma data de início até o primeiro registro.');
  return errors;
}

/* ---------- Resumos ---------- */

export interface PeriodSummary {
  /** Ocorrências previstas realizadas */
  done: number;
  /** Ocorrências previstas até hoje (exclui futuro, antes do início e pausas) */
  expected: number;
  /** Conclusões em dias não previstos */
  extras: number;
}

export function summarize(
  habit: Habit,
  logDates: Set<LocalDate>,
  start: LocalDate,
  end: LocalDate,
  today: LocalDate,
): PeriodSummary {
  const result: PeriodSummary = { done: 0, expected: 0, extras: 0 };
  const last = minDate(end, today);
  if (last < start) return result;
  for (const d of eachDate(start, last)) {
    const scheduled = isScheduled(habit, d);
    const logged = logDates.has(d);
    if (scheduled) {
      result.expected++;
      if (logged) result.done++;
    } else if (logged) {
      result.extras++;
    }
  }
  return result;
}

export function weeklySummary(habit: Habit, logDates: Set<LocalDate>, today: LocalDate): PeriodSummary {
  const { start, end } = weekRange(today);
  return summarize(habit, logDates, start, end, today);
}

export function combineSummaries(list: PeriodSummary[]): PeriodSummary {
  return list.reduce((acc, s) => ({ done: acc.done + s.done, expected: acc.expected + s.expected, extras: acc.extras + s.extras }), {
    done: 0,
    expected: 0,
    extras: 0,
  });
}

/** Texto sem divisão por zero: períodos sem ocorrências previstas não viram 0%. */
export function describeSummary(s: PeriodSummary): string {
  if (s.expected === 0) return 'Nenhuma ocorrência prevista até hoje nesta semana';
  return `${s.done} de ${s.expected} ${s.expected === 1 ? 'ocorrência prevista' : 'ocorrências previstas'}`;
}

export function summaryRatio(s: PeriodSummary): number | null {
  return s.expected === 0 ? null : s.done / s.expected;
}

export function logDatesByHabit(logs: HabitLog[]): Map<Id, Set<LocalDate>> {
  const map = new Map<Id, Set<LocalDate>>();
  for (const l of logs) {
    let set = map.get(l.habitId);
    if (!set) map.set(l.habitId, (set = new Set()));
    set.add(l.date);
  }
  return map;
}

export function describeFrequency(freq: Frequency): string {
  if (freq.type === 'daily') return 'Todos os dias';
  const names = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  return freq.days.map((d) => names[d]).join(', ');
}

export function isActive(habit: Habit): boolean {
  return habit.archivedAt === null;
}
