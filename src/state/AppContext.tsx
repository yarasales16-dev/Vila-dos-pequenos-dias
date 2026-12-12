import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createBackup, type AppData, type BackupFile } from '../domain/backup';
import { todayLocal, type LocalDate } from '../domain/dates';
import { buildDemoData } from '../domain/demo';
import {
  logId,
  normalizeFrequency,
  validateHabitInput,
  withFrequency,
  withPause,
  withResume,
  type HabitInput,
} from '../domain/habits';
import { canHighlight, isHighlighted, validateTaskInput, withStatus, type TaskInput } from '../domain/tasks';
import { initialComposition } from '../domain/terrarium';
import * as T from '../domain/timer';
import type { Habit, HabitLog, Id, Preferences, Task, TaskStatus, TerrariumComposition } from '../domain/types';
import { Repository, type LoadedData } from '../db/repository';
import { describeOpenError, describeStorageError } from './errors';
import { newId } from './ids';
import { useNotify } from './Notifications';

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

export type Result = { ok: true } | { ok: false; errors: string[] };

function useToday(): LocalDate {
  const [today, setToday] = useState(() => todayLocal());
  useEffect(() => {
    const check = () => setToday(todayLocal());
    const id = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

function useAppState() {
  const notify = useNotify();
  const today = useToday();
  const repoRef = useRef<Repository | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [data, setData] = useState<LoadedData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const repo = await Repository.open();
        let loaded = await repo.loadAll();
        // O terrário existe desde o primeiro acesso.
        if (!loaded.terrarium) {
          const terrarium = await repo.putTerrarium(initialComposition(Date.now()));
          loaded = { ...loaded, terrarium };
        }
        if (cancelled) return repo.close();
        repoRef.current = repo;
        setData(loaded);
        setStatus({ kind: 'ready' });
      } catch (e) {
        if (!cancelled) setStatus({ kind: 'error', message: describeOpenError(e) });
      }
    })();
    return () => {
      cancelled = true;
      repoRef.current?.close();
      repoRef.current = null;
    };
  }, []);

  /** Grava primeiro; só depois atualiza a tela. Em caso de erro, nada muda e a pessoa é avisada. */
  const commit = useCallback(
    async <R,>(action: string, op: (repo: Repository) => Promise<R>, apply: (d: LoadedData, r: R) => LoadedData): Promise<boolean> => {
      const repo = repoRef.current;
      if (!repo) return false;
      try {
        const r = await op(repo);
        setData((d) => (d ? apply(d, r) : d));
        return true;
      } catch (e) {
        console.error(e);
        notify(describeStorageError(e, action), 'error');
        return false;
      }
    },
    [notify],
  );

  const dataRef = useRef(data);
  dataRef.current = data;
  const current = () => dataRef.current!;

  const replaceIn = <X extends { id: string }>(list: X[], item: X) =>
    list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

  /* ---------- hábitos ---------- */

  const saveHabit = (habit: Habit, action: string) =>
    commit(action, (r) => r.putHabit(habit), (d, h) => ({ ...d, habits: replaceIn(d.habits, h) }));

  const habitActions = {
    async create(input: HabitInput): Promise<Result> {
      const errors = validateHabitInput(input, null);
      if (errors.length) return { ok: false, errors };
      const now = Date.now();
      const habit: Habit = {
        id: newId(),
        name: input.name.trim(),
        description: input.description.trim(),
        species: input.species,
        startDate: input.startDate,
        schedule: [{ effectiveFrom: input.startDate, frequency: normalizeFrequency(input.frequency) }],
        pauses: [],
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      return (await saveHabit(habit, 'Não foi possível plantar o hábito')) ? { ok: true } : { ok: false, errors: [] };
    },
    async update(id: Id, input: HabitInput): Promise<Result> {
      const habit = current().habits.find((h) => h.id === id);
      if (!habit) return { ok: false, errors: ['Hábito não encontrado.'] };
      const logs = current().habitLogs.filter((l) => l.habitId === id).map((l) => l.date).sort();
      const errors = validateHabitInput(input, logs[0] ?? null);
      if (errors.length) return { ok: false, errors };
      const withStart: Habit = { ...habit, startDate: input.startDate };
      const updated: Habit = {
        ...withStart,
        name: input.name.trim(),
        description: input.description.trim(),
        species: input.species,
        schedule: withFrequency(withStart, input.frequency, today),
        updatedAt: Date.now(),
      };
      return (await saveHabit(updated, 'Não foi possível salvar as alterações')) ? { ok: true } : { ok: false, errors: [] };
    },
    pause(id: Id) {
      const h = current().habits.find((x) => x.id === id)!;
      return saveHabit({ ...h, pauses: withPause(h, today), updatedAt: Date.now() }, 'Não foi possível pausar');
    },
    resume(id: Id) {
      const h = current().habits.find((x) => x.id === id)!;
      return saveHabit({ ...h, pauses: withResume(h, today), updatedAt: Date.now() }, 'Não foi possível retomar');
    },
    archive(id: Id) {
      const h = current().habits.find((x) => x.id === id)!;
      return saveHabit({ ...h, archivedAt: Date.now(), updatedAt: Date.now() }, 'Não foi possível arquivar');
    },
    unarchive(id: Id) {
      const h = current().habits.find((x) => x.id === id)!;
      return saveHabit({ ...h, archivedAt: null, updatedAt: Date.now() }, 'Não foi possível restaurar');
    },
    remove(id: Id) {
      return commit(
        'Não foi possível excluir o hábito',
        (r) => r.deleteHabit(id),
        (d) => ({ ...d, habits: d.habits.filter((h) => h.id !== id), habitLogs: d.habitLogs.filter((l) => l.habitId !== id) }),
      );
    },
    /** Marca ou desfaz a conclusão em uma data. */
    toggleLog(habitId: Id, date: LocalDate) {
      const id = logId(habitId, date);
      if (current().habitLogs.some((l) => l.id === id))
        return commit('Não foi possível desfazer o registro', (r) => r.deleteLog(id), (d) => ({
          ...d,
          habitLogs: d.habitLogs.filter((l) => l.id !== id),
        }));
      const log: HabitLog = { id, habitId, date, createdAt: Date.now() };
      return commit('Não foi possível registrar', (r) => r.addLog(log), (d, saved) => ({
        ...d,
        habitLogs: d.habitLogs.some((l) => l.id === id) ? d.habitLogs : [...d.habitLogs, saved],
      }));
    },
  };

  /* ---------- tarefas ---------- */

  const saveTask = (task: Task, action: string) =>
    commit(action, (r) => r.putTask(task), (d, t) => ({ ...d, tasks: replaceIn(d.tasks, t) }));

  const taskActions = {
    async create(input: TaskInput): Promise<Result> {
      const errors = validateTaskInput(input);
      if (errors.length) return { ok: false, errors };
      const now = Date.now();
      const task: Task = {
        id: newId(),
        title: input.title.trim(),
        notes: input.notes.trim(),
        dueDate: input.dueDate,
        priority: input.priority,
        status: 'todo',
        completedAt: null,
        highlightedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      return (await saveTask(task, 'Não foi possível anotar a tarefa')) ? { ok: true } : { ok: false, errors: [] };
    },
    async update(id: Id, input: TaskInput & { status: TaskStatus }): Promise<Result> {
      const errors = validateTaskInput(input);
      if (errors.length) return { ok: false, errors };
      const task = current().tasks.find((t) => t.id === id);
      if (!task) return { ok: false, errors: ['Tarefa não encontrada.'] };
      const now = Date.now();
      const updated = withStatus(
        { ...task, title: input.title.trim(), notes: input.notes.trim(), dueDate: input.dueDate, priority: input.priority, updatedAt: now },
        input.status,
        now,
      );
      return (await saveTask(updated, 'Não foi possível salvar a tarefa')) ? { ok: true } : { ok: false, errors: [] };
    },
    setStatus(id: Id, status: TaskStatus) {
      const task = current().tasks.find((t) => t.id === id)!;
      return saveTask(withStatus(task, status, Date.now()), 'Não foi possível atualizar a tarefa');
    },
    toggleHighlight(id: Id) {
      const tasks = current().tasks;
      const task = tasks.find((t) => t.id === id)!;
      if (isHighlighted(task)) return saveTask({ ...task, highlightedAt: null, updatedAt: Date.now() }, 'Não foi possível tirar o destaque');
      if (!canHighlight(tasks, task)) {
        notify('A mesa de hoje comporta até três destaques. Retire um para destacar outra tarefa.', 'info');
        return Promise.resolve(false);
      }
      return saveTask({ ...task, highlightedAt: Date.now(), updatedAt: Date.now() }, 'Não foi possível destacar');
    },
    remove(id: Id) {
      return commit(
        'Não foi possível excluir a tarefa',
        (r) => r.deleteTask(id),
        (d, updatedSessions) => ({
          ...d,
          tasks: d.tasks.filter((t) => t.id !== id),
          focusSessions: d.focusSessions.map((s) => updatedSessions.find((u) => u.id === s.id) ?? s),
          timer: d.timer && d.timer.taskId === id ? { ...d.timer, taskId: null } : d.timer,
        }),
      );
    },
  };

  /* ---------- foco ---------- */

  const saveTimer = (state: T.TimerState | null, action: string) =>
    commit(action, (r) => r.saveTimer(state), (d) => ({ ...d, timer: state }));

  const timerActions = {
    startFocus(taskId: Id | null) {
      const p = current().preferences;
      return saveTimer(T.startTimer({ runId: newId(), phase: 'focus', minutes: p.focusMinutes, taskId, now: Date.now() }), 'Não foi possível iniciar');
    },
    startBreak() {
      const p = current().preferences;
      return saveTimer(T.startTimer({ runId: newId(), phase: 'break', minutes: p.breakMinutes, taskId: null, now: Date.now() }), 'Não foi possível iniciar a pausa');
    },
    pause() {
      const t = current().timer;
      return t ? saveTimer(T.pauseTimer(t, Date.now()), 'Não foi possível pausar') : Promise.resolve(false);
    },
    resume() {
      const t = current().timer;
      return t ? saveTimer(T.resumeTimer(t, Date.now()), 'Não foi possível retomar') : Promise.resolve(false);
    },
    end() {
      const t = current().timer;
      return t ? saveTimer(T.endTimer(t, Date.now()), 'Não foi possível encerrar') : Promise.resolve(false);
    },
    /** Persiste o término detectado pelo relógio (e que o aviso já foi dado). */
    settle(notified: boolean) {
      const t = current().timer;
      if (!t) return Promise.resolve(false);
      const s = T.settle(t, Date.now());
      const next = notified ? { ...s, notified: true } : s;
      if (next === t) return Promise.resolve(true);
      return saveTimer(next, 'Não foi possível atualizar o temporizador');
    },
    discard() {
      return saveTimer(null, 'Não foi possível descartar');
    },
    async register(): Promise<boolean> {
      const t = current().timer;
      if (!t) return false;
      const taskTitle = t.taskId ? (current().tasks.find((x) => x.id === t.taskId)?.title ?? null) : null;
      const session = T.sessionFromTimer(t, taskTitle);
      if (!session) return saveTimer(null, 'Não foi possível limpar o temporizador');
      return commit(
        'Não foi possível registrar a sessão',
        (r) => r.registerSession(session),
        (d) => ({
          ...d,
          timer: null,
          focusSessions: d.focusSessions.some((s) => s.id === session.id) ? d.focusSessions : [...d.focusSessions, session],
        }),
      );
    },
    removeSession(id: Id) {
      return commit('Não foi possível remover a sessão', (r) => r.deleteSession(id), (d) => ({
        ...d,
        focusSessions: d.focusSessions.filter((s) => s.id !== id),
      }));
    },
  };

  /* ---------- terrário, preferências, dados ---------- */

  const otherActions = {
    saveTerrarium(c: TerrariumComposition) {
      const next = { ...c, updatedAt: Date.now() };
      return commit('Não foi possível salvar o terrário', (r) => r.putTerrarium(next), (d, saved) => ({ ...d, terrarium: saved }));
    },
    updatePreferences(patch: Partial<Omit<Preferences, 'id'>>) {
      const next = { ...current().preferences, ...patch };
      return commit('Não foi possível salvar a preferência', (r) => r.putPreferences(next), (d, p) => ({ ...d, preferences: p }));
    },
    exportBackup(): BackupFile {
      const d = current();
      const appData: AppData = {
        habits: d.habits,
        habitLogs: d.habitLogs,
        tasks: d.tasks,
        focusSessions: d.focusSessions,
        terrarium: d.terrarium,
        preferences: d.preferences,
      };
      return createBackup(appData, Date.now());
    },
    replaceAll(imported: AppData) {
      // Um backup sem terrário recebe a composição inicial; quem importa já passou pelo primeiro acesso.
      const appData: AppData = {
        ...imported,
        terrarium: imported.terrarium ?? initialComposition(Date.now()),
        preferences: { ...imported.preferences, onboarded: true },
      };
      return commit('Não foi possível restaurar o backup', (r) => r.replaceAll(appData), () => ({ ...appData, timer: null }));
    },
    seedDemo() {
      const demo = buildDemoData(today, Date.now(), newId);
      return commit('Não foi possível criar os exemplos', (r) => r.addMany(demo), (d) => ({
        ...d,
        habits: [...d.habits, ...demo.habits],
        habitLogs: [...d.habitLogs, ...demo.habitLogs],
        tasks: [...d.tasks, ...demo.tasks],
        focusSessions: [...d.focusSessions, ...demo.focusSessions],
      }));
    },
    removeDemo() {
      return commit('Não foi possível remover os exemplos', (r) => r.removeDemo(), (d) => {
        const demoHabits = new Set(d.habits.filter((h) => h.demo).map((h) => h.id));
        const demoTasks = new Set(d.tasks.filter((t) => t.demo).map((t) => t.id));
        return {
          ...d,
          habits: d.habits.filter((h) => !h.demo),
          habitLogs: d.habitLogs.filter((l) => !l.demo && !demoHabits.has(l.habitId)),
          tasks: d.tasks.filter((t) => !t.demo),
          focusSessions: d.focusSessions
            .filter((s) => !s.demo)
            .map((s) => (s.taskId && demoTasks.has(s.taskId) ? { ...s, taskId: null } : s)),
          timer: d.timer?.taskId && demoTasks.has(d.timer.taskId) ? { ...d.timer, taskId: null } : d.timer,
        };
      });
    },
  };

  return {
    status,
    data,
    today,
    habits: habitActions,
    tasks: taskActions,
    timer: timerActions,
    ...otherActions,
  };
}

export type AppApi = ReturnType<typeof useAppState> & { data: LoadedData };

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const api = useAppState();
  return <AppContext.Provider value={api}>{children}</AppContext.Provider>;
}

export function useAppStatus() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppProvider ausente');
  return ctx.status;
}

/** Acesso aos dados já carregados (use dentro de telas renderizadas após o carregamento). */
export function useApp(): AppApi {
  const ctx = useContext(AppContext);
  if (!ctx || !ctx.data) throw new Error('Dados ainda não carregados');
  return ctx as AppApi;
}
