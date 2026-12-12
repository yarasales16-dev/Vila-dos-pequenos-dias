/**
 * Datas de calendário são strings locais `YYYY-MM-DD` (LocalDate).
 * Nunca convertemos LocalDate via `new Date('YYYY-MM-DD')`, que é interpretado em UTC.
 */
export type LocalDate = string;

const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number) => String(n).padStart(2, '0');

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') return false;
  const m = LOCAL_DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

export function toLocalDate(date: Date): LocalDate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localDateFromTimestamp(ts: number): LocalDate {
  return toLocalDate(new Date(ts));
}

export function todayLocal(now: number = Date.now()): LocalDate {
  return localDateFromTimestamp(now);
}

/** Converte para Date ao meio-dia local, evitando problemas de horário de verão. */
export function parseLocalDate(date: LocalDate): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const dt = parseLocalDate(date);
  dt.setDate(dt.getDate() + days);
  return toLocalDate(dt);
}

/** 0 = domingo … 6 = sábado */
export function weekday(date: LocalDate): number {
  return parseLocalDate(date).getDay();
}

/** Comparação lexicográfica funciona para o formato YYYY-MM-DD. */
export function compareDates(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export const minDate = (a: LocalDate, b: LocalDate) => (a < b ? a : b);
export const maxDate = (a: LocalDate, b: LocalDate) => (a > b ? a : b);

/** Semana de domingo a sábado contendo a data. */
export function weekRange(date: LocalDate): { start: LocalDate; end: LocalDate } {
  const start = addDays(date, -weekday(date));
  return { start, end: addDays(start, 6) };
}

/** Lista inclusiva de datas entre start e end. */
export function eachDate(start: LocalDate, end: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthKey(date: LocalDate): string {
  return date.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1, 12);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
}

/** Grade do mês: semanas (domingo→sábado) com `null` nas posições fora do mês. */
export function monthGrid(month: string): (LocalDate | null)[][] {
  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (LocalDate | null)[] = Array(weekday(first)).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (LocalDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAY_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function formatDateLong(date: LocalDate): string {
  const dt = parseLocalDate(date);
  return `${dt.getDate()} de ${MONTHS[dt.getMonth()]} de ${dt.getFullYear()}`;
}

export function formatDateShort(date: LocalDate): string {
  const dt = parseLocalDate(date);
  return `${dt.getDate()} ${MONTHS[dt.getMonth()].slice(0, 3)}`;
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS[m - 1];
  return `${name[0].toUpperCase()}${name.slice(1)} de ${y}`;
}

export function formatTime(ts: number): string {
  const dt = new Date(ts);
  return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}
