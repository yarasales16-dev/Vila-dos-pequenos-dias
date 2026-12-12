import type { AppData } from '../domain/backup';
import type { TimerState } from '../domain/timer';
import type { FocusSession, Habit, HabitLog, Id, Preferences, Task, TerrariumComposition } from '../domain/types';
import { DEFAULT_PREFERENCES } from '../domain/types';
import { openDatabase, req, transact, type StoreName } from './idb';

export interface LoadedData extends AppData {
  timer: TimerState | null;
}

const DATA_STORES: StoreName[] = ['habits', 'habitLogs', 'tasks', 'focusSessions', 'terrarium', 'preferences', 'timer'];

/** Acesso aos dados. Cada método é uma transação: ou grava tudo, ou nada. */
export class Repository {
  private constructor(private db: IDBDatabase) {}

  static async open(name?: string, factory?: IDBFactory): Promise<Repository> {
    return new Repository(await openDatabase(name, factory));
  }

  close() {
    this.db.close();
  }

  loadAll(): Promise<LoadedData> {
    return transact(this.db, DATA_STORES, 'readonly', async (tx) => {
      const [habits, habitLogs, tasks, focusSessions, terr, prefs, timer] = await Promise.all([
        req(tx.objectStore('habits').getAll()),
        req(tx.objectStore('habitLogs').getAll()),
        req(tx.objectStore('tasks').getAll()),
        req(tx.objectStore('focusSessions').getAll()),
        req(tx.objectStore('terrarium').get('main')),
        req(tx.objectStore('preferences').get('main')),
        req(tx.objectStore('timer').get('current')),
      ]);
      return {
        habits,
        habitLogs,
        tasks,
        focusSessions,
        terrarium: (terr as TerrariumComposition | undefined) ?? null,
        preferences: { ...DEFAULT_PREFERENCES, ...(prefs as Preferences | undefined) },
        timer: (timer as { state: TimerState } | undefined)?.state ?? null,
      };
    });
  }

  /* ---------- hábitos ---------- */

  putHabit(habit: Habit) {
    return transact(this.db, ['habits'], 'readwrite', (tx) => req(tx.objectStore('habits').put(habit)).then(() => habit));
  }

  /** Exclui o hábito e todos os seus registros. */
  deleteHabit(id: Id) {
    return transact(this.db, ['habits', 'habitLogs'], 'readwrite', async (tx) => {
      const logs = tx.objectStore('habitLogs');
      const keys = await req(logs.index('byHabit').getAllKeys(id));
      await Promise.all([req(tx.objectStore('habits').delete(id)), ...keys.map((k) => req(logs.delete(k)))]);
    });
  }

  /** Grava uma conclusão; se já existir para a mesma data, mantém a existente. */
  addLog(log: HabitLog): Promise<HabitLog> {
    return transact(this.db, ['habitLogs'], 'readwrite', async (tx) => {
      const store = tx.objectStore('habitLogs');
      const existing = (await req(store.get(log.id))) as HabitLog | undefined;
      if (existing) return existing;
      await req(store.add(log));
      return log;
    });
  }

  deleteLog(id: Id) {
    return transact(this.db, ['habitLogs'], 'readwrite', (tx) => req(tx.objectStore('habitLogs').delete(id)).then(() => undefined));
  }

  /* ---------- tarefas ---------- */

  putTask(task: Task) {
    return transact(this.db, ['tasks'], 'readwrite', (tx) => req(tx.objectStore('tasks').put(task)).then(() => task));
  }

  /** Exclui a tarefa; as sessões de foco ligadas a ela são mantidas, sem a referência. */
  deleteTask(id: Id): Promise<FocusSession[]> {
    return transact(this.db, ['tasks', 'focusSessions', 'timer'], 'readwrite', async (tx) => {
      const sessions = tx.objectStore('focusSessions');
      const all = (await req(sessions.getAll())) as FocusSession[];
      const updated = all.filter((s) => s.taskId === id).map((s) => ({ ...s, taskId: null }));
      const timerStore = tx.objectStore('timer');
      const timer = (await req(timerStore.get('current'))) as { id: string; state: TimerState } | undefined;
      const ops: Promise<unknown>[] = [req(tx.objectStore('tasks').delete(id)), ...updated.map((s) => req(sessions.put(s)))];
      if (timer && timer.state.taskId === id) ops.push(req(timerStore.put({ id: 'current', state: { ...timer.state, taskId: null } })));
      await Promise.all(ops);
      return updated;
    });
  }

  /* ---------- foco ---------- */

  saveTimer(state: TimerState | null) {
    return transact(this.db, ['timer'], 'readwrite', (tx) => {
      const store = tx.objectStore('timer');
      const done = state ? req(store.put({ id: 'current', state })) : req(store.delete('current'));
      return done.then(() => undefined);
    });
  }

  /**
   * Registra a sessão e limpa o temporizador na mesma transação.
   * Se a sessão já foi registrada (outra aba, clique duplo), não duplica.
   */
  registerSession(session: FocusSession): Promise<'added' | 'duplicate'> {
    return transact(this.db, ['focusSessions', 'timer'], 'readwrite', async (tx) => {
      const store = tx.objectStore('focusSessions');
      const exists = await req(store.getKey(session.id));
      const ops: Promise<unknown>[] = [req(tx.objectStore('timer').delete('current'))];
      if (!exists) ops.push(req(store.add(session)));
      await Promise.all(ops);
      return exists ? 'duplicate' : 'added';
    });
  }

  deleteSession(id: Id) {
    return transact(this.db, ['focusSessions'], 'readwrite', (tx) => req(tx.objectStore('focusSessions').delete(id)).then(() => undefined));
  }

  /* ---------- terrário e preferências ---------- */

  putTerrarium(c: TerrariumComposition) {
    return transact(this.db, ['terrarium'], 'readwrite', (tx) => req(tx.objectStore('terrarium').put(c)).then(() => c));
  }

  putPreferences(p: Preferences) {
    return transact(this.db, ['preferences'], 'readwrite', (tx) => req(tx.objectStore('preferences').put(p)).then(() => p));
  }

  /* ---------- operações em bloco ---------- */

  /** Substitui todos os dados de forma transacional (importação de backup). */
  replaceAll(data: AppData) {
    return transact(this.db, DATA_STORES, 'readwrite', async (tx) => {
      await Promise.all(DATA_STORES.map((s) => req(tx.objectStore(s).clear())));
      const ops: Promise<unknown>[] = [
        ...data.habits.map((h) => req(tx.objectStore('habits').add(h))),
        ...data.habitLogs.map((l) => req(tx.objectStore('habitLogs').add(l))),
        ...data.tasks.map((t) => req(tx.objectStore('tasks').add(t))),
        ...data.focusSessions.map((s) => req(tx.objectStore('focusSessions').add(s))),
        req(tx.objectStore('preferences').put(data.preferences)),
      ];
      if (data.terrarium) ops.push(req(tx.objectStore('terrarium').put(data.terrarium)));
      await Promise.all(ops);
    });
  }

  /** Acrescenta registros (dados demonstrativos). */
  addMany(data: Pick<AppData, 'habits' | 'habitLogs' | 'tasks' | 'focusSessions'>) {
    return transact(this.db, ['habits', 'habitLogs', 'tasks', 'focusSessions'], 'readwrite', async (tx) => {
      await Promise.all([
        ...data.habits.map((h) => req(tx.objectStore('habits').put(h))),
        ...data.habitLogs.map((l) => req(tx.objectStore('habitLogs').put(l))),
        ...data.tasks.map((t) => req(tx.objectStore('tasks').put(t))),
        ...data.focusSessions.map((s) => req(tx.objectStore('focusSessions').put(s))),
      ]);
    });
  }

  /** Remove todos os registros marcados como demonstrativos. */
  removeDemo() {
    const stores: StoreName[] = ['habits', 'habitLogs', 'tasks', 'focusSessions'];
    return transact(this.db, [...stores, 'timer'], 'readwrite', async (tx) => {
      const all = await Promise.all(stores.map((s) => req(tx.objectStore(s).getAll())));
      const demoTaskIds = new Set((all[2] as Task[]).filter((t) => t.demo).map((t) => t.id));
      const demoHabitIds = new Set((all[0] as Habit[]).filter((h) => h.demo).map((h) => h.id));
      const ops: Promise<unknown>[] = [];
      stores.forEach((s, i) => {
        for (const rec of all[i] as { id: string; demo?: boolean; habitId?: string; taskId?: string | null }[]) {
          if (rec.demo || (s === 'habitLogs' && demoHabitIds.has(rec.habitId!))) ops.push(req(tx.objectStore(s).delete(rec.id)));
          else if (s === 'focusSessions' && rec.taskId && demoTaskIds.has(rec.taskId))
            ops.push(req(tx.objectStore(s).put({ ...rec, taskId: null })));
        }
      });
      const timerStore = tx.objectStore('timer');
      const timer = (await req(timerStore.get('current'))) as { state: TimerState } | undefined;
      if (timer?.state.taskId && demoTaskIds.has(timer.state.taskId))
        ops.push(req(timerStore.put({ id: 'current', state: { ...timer.state, taskId: null } })));
      await Promise.all(ops);
    });
  }
}
