import { isLocalDate } from './dates';
import { logId } from './habits';
import { MAX_HIGHLIGHTS } from './tasks';
import { CONTAINER_DEFS, MAX_ITEMS, catalogEntry } from './terrarium';
import type { FocusSession, Habit, HabitLog, Preferences, Task, TerrariumComposition } from './types';
import { DEFAULT_PREFERENCES, PLANT_SPECIES, PRIORITIES, TASK_STATUSES } from './types';

export const BACKUP_FORMAT = 'vila-dos-pequenos-dias';
export const SCHEMA_VERSION = 1;

export interface AppData {
  habits: Habit[];
  habitLogs: HabitLog[];
  tasks: Task[];
  focusSessions: FocusSession[];
  terrarium: TerrariumComposition | null;
  preferences: Preferences;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: number;
  data: AppData;
}

export function createBackup(data: AppData, now: number): BackupFile {
  return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now, data };
}

export function backupFileName(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_vila-dos-pequenos-dias_backup_v${SCHEMA_VERSION}.json`;
}

export interface BackupPreview {
  exportedAt: number;
  villageName: string;
  habits: number;
  archivedHabits: number;
  habitLogs: number;
  tasks: number;
  doneTasks: number;
  focusSessions: number;
  focusMinutes: number;
  terrariumItems: number;
  hasDemo: boolean;
}

export type BackupValidation = { ok: true; backup: BackupFile; preview: BackupPreview } | { ok: false; errors: string[] };

/* ---------- validação ---------- */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNonEmptyStr = (v: unknown): v is string => isStr(v) && v.trim().length > 0;
const isTs = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isTsOrNull = (v: unknown) => v === null || isTs(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const optBool = (v: unknown) => v === undefined || isBool(v);

/**
 * Migrações do formato de backup. Cada entrada leva os dados da versão `n` para `n + 1`.
 * Ainda não há versões anteriores à 1.
 */
const BACKUP_MIGRATIONS: Record<number, (data: Obj) => Obj> = {};

function migrate(raw: Obj, from: number): Obj {
  let data = raw;
  for (let v = from; v < SCHEMA_VERSION; v++) {
    const step = BACKUP_MIGRATIONS[v];
    if (!step) throw new Error(`Sem migração da versão ${v}.`);
    data = step(data);
  }
  return data;
}

function checkHabit(h: unknown, i: number, errors: string[]): h is Habit {
  const where = `Hábito ${i + 1}`;
  if (!isObj(h)) return void errors.push(`${where}: formato inválido.`), false;
  const before = errors.length;
  if (!isNonEmptyStr(h.id)) errors.push(`${where}: identificador ausente.`);
  if (!isNonEmptyStr(h.name)) errors.push(`${where}: nome ausente.`);
  if (!isStr(h.description)) errors.push(`${where}: descrição inválida.`);
  if (!PLANT_SPECIES.includes(h.species as never)) errors.push(`${where}: espécie desconhecida.`);
  if (!isLocalDate(h.startDate)) errors.push(`${where}: data de início inválida.`);
  if (!Array.isArray(h.schedule) || h.schedule.length === 0) errors.push(`${where}: frequência ausente.`);
  else
    h.schedule.forEach((v: unknown) => {
      if (!isObj(v) || !isLocalDate(v.effectiveFrom) || !isObj(v.frequency)) return void errors.push(`${where}: versão de frequência inválida.`);
      const f = v.frequency;
      if (f.type === 'daily') return;
      if (
        f.type !== 'weekly' ||
        !Array.isArray(f.days) ||
        f.days.length === 0 ||
        !f.days.every((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)
      )
        errors.push(`${where}: dias da semana inválidos.`);
    });
  if (!Array.isArray(h.pauses)) errors.push(`${where}: pausas inválidas.`);
  else
    h.pauses.forEach((p: unknown) => {
      if (!isObj(p) || !isLocalDate(p.start) || !(p.end === null || (isLocalDate(p.end) && p.end > p.start)))
        errors.push(`${where}: período de pausa inválido.`);
    });
  if (!isTsOrNull(h.archivedAt) || !isTs(h.createdAt) || !isTs(h.updatedAt)) errors.push(`${where}: datas de registro inválidas.`);
  if (!optBool(h.demo)) errors.push(`${where}: marcação de exemplo inválida.`);
  return errors.length === before;
}

function checkTask(t: unknown, i: number, errors: string[]): t is Task {
  const where = `Tarefa ${i + 1}`;
  if (!isObj(t)) return void errors.push(`${where}: formato inválido.`), false;
  const before = errors.length;
  if (!isNonEmptyStr(t.id)) errors.push(`${where}: identificador ausente.`);
  if (!isNonEmptyStr(t.title)) errors.push(`${where}: título ausente.`);
  if (!isStr(t.notes)) errors.push(`${where}: notas inválidas.`);
  if (!(t.dueDate === null || isLocalDate(t.dueDate))) errors.push(`${where}: data prevista inválida.`);
  if (!PRIORITIES.includes(t.priority as never)) errors.push(`${where}: prioridade desconhecida.`);
  if (!TASK_STATUSES.includes(t.status as never)) errors.push(`${where}: estado desconhecido.`);
  if (!isTsOrNull(t.completedAt) || !isTsOrNull(t.highlightedAt) || !isTs(t.createdAt) || !isTs(t.updatedAt))
    errors.push(`${where}: datas de registro inválidas.`);
  if (t.status === 'done' && t.completedAt === null) errors.push(`${where}: concluída sem data de conclusão.`);
  if (t.status !== 'done' && t.completedAt !== null) errors.push(`${where}: data de conclusão em tarefa aberta.`);
  if (!optBool(t.demo)) errors.push(`${where}: marcação de exemplo inválida.`);
  return errors.length === before;
}

export function validateBackup(raw: unknown): BackupValidation {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['O arquivo não contém um backup da vila.'] };
  if (raw.format !== BACKUP_FORMAT) return { ok: false, errors: ['Este arquivo não é um backup da Vila dos Pequenos Dias.'] };
  const version = raw.schemaVersion;
  if (!Number.isInteger(version) || (version as number) < 1) return { ok: false, errors: ['Versão do backup ausente ou inválida.'] };
  if ((version as number) > SCHEMA_VERSION)
    return { ok: false, errors: [`Este backup é da versão ${version}, mais nova que a deste aplicativo (${SCHEMA_VERSION}).`] };
  if (!isTs(raw.exportedAt)) errors.push('Data de exportação inválida.');
  if (!isObj(raw.data)) return { ok: false, errors: ['O backup não contém dados.'] };

  let data: Obj;
  try {
    data = migrate(raw.data, version as number);
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] };
  }

  for (const key of ['habits', 'habitLogs', 'tasks', 'focusSessions']) {
    if (!Array.isArray(data[key])) errors.push(`Lista "${key}" ausente.`);
  }
  if (errors.length) return { ok: false, errors };

  const habits = data.habits as unknown[];
  const logs = data.habitLogs as unknown[];
  const tasks = data.tasks as unknown[];
  const sessions = data.focusSessions as unknown[];

  habits.forEach((h, i) => checkHabit(h, i, errors));
  tasks.forEach((t, i) => checkTask(t, i, errors));

  const habitById = new Map<string, Habit>();
  for (const h of habits as Habit[]) {
    if (!isObj(h)) continue;
    if (habitById.has(h.id)) errors.push(`Identificador de hábito repetido: ${h.id}.`);
    habitById.set(h.id, h);
  }
  const taskIds = new Set<string>();
  for (const t of tasks as Task[]) {
    if (!isObj(t)) continue;
    if (taskIds.has(t.id)) errors.push(`Identificador de tarefa repetido: ${t.id}.`);
    taskIds.add(t.id);
  }
  const openHighlights = (tasks as Task[]).filter((t) => isObj(t) && t.highlightedAt !== null && t.status !== 'done');
  if (openHighlights.length > MAX_HIGHLIGHTS) errors.push(`Há mais de ${MAX_HIGHLIGHTS} tarefas em destaque.`);

  const logIds = new Set<string>();
  logs.forEach((l, i) => {
    const where = `Registro de hábito ${i + 1}`;
    if (!isObj(l) || !isNonEmptyStr(l.habitId) || !isLocalDate(l.date) || !isTs(l.createdAt) || !optBool(l.demo))
      return void errors.push(`${where}: formato inválido.`);
    const habit = habitById.get(l.habitId);
    if (!habit) return void errors.push(`${where}: refere-se a um hábito inexistente.`);
    if (l.id !== logId(l.habitId, l.date)) errors.push(`${where}: identificador inconsistente.`);
    if (logIds.has(l.id as string)) errors.push(`${where}: conclusão repetida na mesma data.`);
    logIds.add(l.id as string);
    if (isLocalDate(habit.startDate) && l.date < habit.startDate) errors.push(`${where}: data anterior ao início do hábito.`);
  });

  const sessionIds = new Set<string>();
  sessions.forEach((s, i) => {
    const where = `Sessão de foco ${i + 1}`;
    if (
      !isObj(s) ||
      !isNonEmptyStr(s.id) ||
      !(s.taskId === null || isNonEmptyStr(s.taskId)) ||
      !(s.taskTitle === null || isStr(s.taskTitle)) ||
      !isTs(s.startedAt) ||
      !isTs(s.endedAt) ||
      !Number.isInteger(s.minutes) ||
      (s.minutes as number) < 1 ||
      (s.minutes as number) > 24 * 60 ||
      !optBool(s.demo)
    )
      return void errors.push(`${where}: formato inválido.`);
    if (s.taskId !== null && !taskIds.has(s.taskId as string)) errors.push(`${where}: refere-se a uma tarefa inexistente.`);
    if (sessionIds.has(s.id as string)) errors.push(`${where}: identificador repetido.`);
    sessionIds.add(s.id as string);
  });

  const terr = data.terrarium;
  if (terr !== null && terr !== undefined) {
    if (!isObj(terr) || terr.id !== 'main' || !(typeof terr.container === 'string' && Object.hasOwn(CONTAINER_DEFS, terr.container)) || !Array.isArray(terr.items))
      errors.push('Terrário: formato inválido.');
    else {
      if (terr.lighting !== 'dia' && terr.lighting !== 'noite') errors.push('Terrário: iluminação inválida.');
      if (!isBool(terr.rain) || !isBool(terr.animations) || !isTs(terr.updatedAt)) errors.push('Terrário: opções inválidas.');
      if (terr.items.length > MAX_ITEMS) errors.push(`Terrário: mais de ${MAX_ITEMS} objetos.`);
      const itemIds = new Set<string>();
      terr.items.forEach((it: unknown, i: number) => {
        const ok =
          isObj(it) &&
          isNonEmptyStr(it.id) &&
          isStr(it.kind) &&
          !!catalogEntry(it.kind) &&
          typeof it.x === 'number' &&
          typeof it.y === 'number' &&
          it.x >= 0 &&
          it.x <= 1 &&
          it.y >= 0 &&
          it.y <= 1;
        if (!ok) return void errors.push(`Terrário: objeto ${i + 1} inválido.`);
        if (itemIds.has((it as Obj).id as string)) errors.push(`Terrário: objeto ${i + 1} com identificador repetido.`);
        itemIds.add((it as Obj).id as string);
      });
    }
  }

  const prefs = data.preferences;
  if (!isObj(prefs)) errors.push('Preferências ausentes.');
  else {
    if (prefs.id !== 'main') errors.push('Preferências: identificador inválido.');
    if (!isNonEmptyStr(prefs.villageName) || (prefs.villageName as string).length > 60) errors.push('Preferências: nome da vila inválido.');
    if (!['dia', 'noite', 'auto'].includes(prefs.appearance as string)) errors.push('Preferências: aparência inválida.');
    if (!isBool(prefs.onboarded) || !isBool(prefs.soundEnabled)) errors.push('Preferências: opções inválidas.');
    for (const k of ['focusMinutes', 'breakMinutes'])
      if (!Number.isInteger(prefs[k]) || (prefs[k] as number) < 1 || (prefs[k] as number) > 180) errors.push(`Preferências: duração inválida (${k}).`);
  }

  if (errors.length) return { ok: false, errors: errors.slice(0, 20).concat(errors.length > 20 ? [`… e mais ${errors.length - 20} problemas.`] : []) };

  const appData: AppData = {
    habits: habits as Habit[],
    habitLogs: logs as HabitLog[],
    tasks: tasks as Task[],
    focusSessions: sessions as FocusSession[],
    terrarium: (terr ?? null) as TerrariumComposition | null,
    preferences: { ...DEFAULT_PREFERENCES, ...(prefs as Obj) } as Preferences,
  };
  const backup: BackupFile = { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: raw.exportedAt as number, data: appData };
  return { ok: true, backup, preview: previewOf(backup) };
}

export function previewOf(b: BackupFile): BackupPreview {
  const d = b.data;
  return {
    exportedAt: b.exportedAt,
    villageName: d.preferences.villageName,
    habits: d.habits.length,
    archivedHabits: d.habits.filter((h) => h.archivedAt !== null).length,
    habitLogs: d.habitLogs.length,
    tasks: d.tasks.length,
    doneTasks: d.tasks.filter((t) => t.status === 'done').length,
    focusSessions: d.focusSessions.length,
    focusMinutes: d.focusSessions.reduce((s, f) => s + f.minutes, 0),
    terrariumItems: d.terrarium?.items.length ?? 0,
    hasDemo: [...d.habits, ...d.tasks, ...d.focusSessions, ...d.habitLogs].some((x) => x.demo === true),
  };
}

export function parseBackupText(text: string): BackupValidation {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['O arquivo não é um JSON válido.'] };
  }
  return validateBackup(raw);
}
