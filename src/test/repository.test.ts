import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Repository } from '../db/repository';
import { DB_VERSION, openDatabase } from '../db/idb';
import type { Habit, HabitLog, Task } from '../domain/types';
import { logId } from '../domain/habits';

const habit = (id: string): Habit => ({
  id,
  name: 'Ler',
  description: '',
  species: 'girassol',
  startDate: '2026-10-01',
  schedule: [{ effectiveFrom: '2026-10-01', frequency: { type: 'daily' } }],
  pauses: [],
  archivedAt: null,
  createdAt: 1,
  updatedAt: 1,
});
const log = (habitId: string, date: string): HabitLog => ({ id: logId(habitId, date), habitId, date, createdAt: 1 });

async function fresh() {
  return Repository.open('teste', new IDBFactory());
}

describe('repositório IndexedDB', () => {
  it('cria todas as stores e registra a versão do esquema', async () => {
    const factory = new IDBFactory();
    const db = await openDatabase('v', factory);
    expect([...db.objectStoreNames].sort()).toEqual(
      ['focusSessions', 'habitLogs', 'habits', 'meta', 'preferences', 'tasks', 'terrarium', 'timer'].sort(),
    );
    const meta = await new Promise((res) => {
      const r = db.transaction('meta').objectStore('meta').get('schemaVersion');
      r.onsuccess = () => res(r.result);
    });
    expect(meta).toEqual({ key: 'schemaVersion', value: DB_VERSION });
    db.close();
  });

  it('persiste e recarrega dados entre aberturas', async () => {
    const factory = new IDBFactory();
    const a = await Repository.open('p', factory);
    await a.putHabit(habit('h1'));
    await a.addLog(log('h1', '2026-10-02'));
    a.close();
    const b = await Repository.open('p', factory);
    const data = await b.loadAll();
    expect(data.habits.map((h) => h.id)).toEqual(['h1']);
    expect(data.habitLogs).toHaveLength(1);
    expect(data.preferences.villageName).toBe('Vila dos Pequenos Dias');
    b.close();
  });

  it('não duplica conclusão do mesmo hábito na mesma data', async () => {
    const repo = await fresh();
    await repo.putHabit(habit('h1'));
    await repo.addLog(log('h1', '2026-10-02'));
    await repo.addLog({ ...log('h1', '2026-10-02'), createdAt: 99 });
    const data = await repo.loadAll();
    expect(data.habitLogs).toHaveLength(1);
    expect(data.habitLogs[0].createdAt).toBe(1);
  });

  it('excluir hábito remove só os registros dele', async () => {
    const repo = await fresh();
    await repo.putHabit(habit('h1'));
    await repo.putHabit(habit('h2'));
    await repo.addLog(log('h1', '2026-10-02'));
    await repo.addLog(log('h2', '2026-10-02'));
    await repo.deleteHabit('h1');
    const data = await repo.loadAll();
    expect(data.habits.map((h) => h.id)).toEqual(['h2']);
    expect(data.habitLogs.map((l) => l.habitId)).toEqual(['h2']);
  });

  it('excluir tarefa preserva sessões de foco sem a referência', async () => {
    const repo = await fresh();
    const task: Task = {
      id: 't1', title: 'X', notes: '', dueDate: null, priority: 'media', status: 'todo',
      completedAt: null, highlightedAt: null, createdAt: 1, updatedAt: 1,
    };
    await repo.putTask(task);
    await repo.registerSession({ id: 's1', taskId: 't1', taskTitle: 'X', startedAt: 0, endedAt: 60_000, minutes: 1 });
    await repo.deleteTask('t1');
    const data = await repo.loadAll();
    expect(data.tasks).toHaveLength(0);
    expect(data.focusSessions).toEqual([{ id: 's1', taskId: null, taskTitle: 'X', startedAt: 0, endedAt: 60_000, minutes: 1 }]);
  });
});
