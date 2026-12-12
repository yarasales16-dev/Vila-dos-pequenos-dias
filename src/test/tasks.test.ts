import { describe, expect, it } from 'vitest';
import { canHighlight, completedOn, filterTasks, highlights, isOverdue, validateTaskInput, withStatus } from '../domain/tasks';
import type { Task } from '../domain/types';

let seq = 0;
const task = (over: Partial<Task> = {}): Task => ({
  id: `t${++seq}`,
  title: 'Tarefa',
  notes: '',
  dueDate: null,
  priority: 'media',
  status: 'todo',
  completedAt: null,
  highlightedAt: null,
  createdAt: seq,
  updatedAt: seq,
  ...over,
});

describe('tarefas', () => {
  it('concluir registra o instante e retira o destaque; reabrir limpa a conclusão', () => {
    const t = task({ highlightedAt: 5 });
    const done = withStatus(t, 'done', 1000);
    expect(done).toMatchObject({ status: 'done', completedAt: 1000, highlightedAt: null });
    const reopened = withStatus(done, 'todo', 2000);
    expect(reopened).toMatchObject({ status: 'todo', completedAt: null, highlightedAt: null });
    expect(withStatus(reopened, 'doing', 3000)).toMatchObject({ status: 'doing', completedAt: null });
  });

  it('limita a mesa de hoje a três destaques, na ordem em que foram escolhidos', () => {
    const list = [task({ highlightedAt: 30 }), task({ highlightedAt: 10 }), task({ highlightedAt: 20 }), task()];
    expect(highlights(list).map((t) => t.highlightedAt)).toEqual([10, 20, 30]);
    expect(canHighlight(list, list[3])).toBe(false);
    const fewer = [...list.slice(0, 2), list[3]];
    expect(canHighlight(fewer, list[3])).toBe(true);
    expect(canHighlight(fewer, withStatus(list[3], 'done', 1))).toBe(false);
  });

  it('atraso usa a data local e ignora concluídas', () => {
    expect(isOverdue(task({ dueDate: '2026-10-24' }), '2026-10-25')).toBe(true);
    expect(isOverdue(task({ dueDate: '2026-10-25' }), '2026-10-25')).toBe(false);
    expect(isOverdue(task({ dueDate: '2026-10-24', status: 'done', completedAt: 1 }), '2026-10-25')).toBe(false);
  });

  it('filtros: hoje, todas, sem data e concluídas', () => {
    const today = '2026-10-25';
    const a = task({ dueDate: '2026-10-20' });
    const b = task({ dueDate: today, priority: 'alta' });
    const c = task({ dueDate: '2026-10-30' });
    const d = task();
    const e = task({ dueDate: '2026-11-01', highlightedAt: 1 });
    const f = task({ status: 'done', completedAt: new Date(2026, 9, 25, 9).getTime() });
    const all = [a, b, c, d, e, f];
    expect(filterTasks(all, 'hoje', today).map((t) => t.id)).toEqual([a.id, b.id, e.id]);
    expect(filterTasks(all, 'sem-data', today).map((t) => t.id)).toEqual([d.id]);
    expect(filterTasks(all, 'concluidas', today).map((t) => t.id)).toEqual([f.id]);
    expect(filterTasks(all, 'todas', today)).toHaveLength(6);
    expect(filterTasks(all, 'todas', today).at(-1)!.id).toBe(f.id);
  });

  it('conta concluídas hoje pela data local do instante de conclusão', () => {
    const lateYesterday = new Date(2026, 9, 24, 23, 59).getTime();
    const earlyToday = new Date(2026, 9, 25, 0, 1).getTime();
    const list = [task({ status: 'done', completedAt: lateYesterday }), task({ status: 'done', completedAt: earlyToday })];
    expect(completedOn(list, '2026-10-25')).toHaveLength(1);
  });

  it('valida título obrigatório e data', () => {
    expect(validateTaskInput({ title: '  ', notes: '', dueDate: null, priority: 'media' })).toEqual(['Dê um título à tarefa.']);
    expect(validateTaskInput({ title: 'x', notes: '', dueDate: '2026-13-01', priority: 'media' })).toHaveLength(1);
  });
});
