import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Repository } from '../db/repository';
import { createBackup, parseBackupText, SCHEMA_VERSION, validateBackup, type AppData } from '../domain/backup';
import { buildDemoData } from '../domain/demo';
import { initialComposition } from '../domain/terrarium';
import { DEFAULT_PREFERENCES } from '../domain/types';

let n = 0;
const id = () => `id-${++n}`;

function sample(): AppData {
  const demo = buildDemoData('2026-10-25', new Date(2026, 9, 25, 10).getTime(), id);
  return { ...demo, terrarium: initialComposition(1), preferences: { ...DEFAULT_PREFERENCES, villageName: 'Vila Teste', onboarded: true } };
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe('backup', () => {
  it('ida e volta: exportar, validar e restaurar sem perda', async () => {
    const data = sample();
    const file = createBackup(data, 123);
    const parsed = parseBackupText(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.preview).toMatchObject({ villageName: 'Vila Teste', habits: 3, tasks: 5, focusSessions: 1, terrariumItems: 5, hasDemo: true });

    const repo = await Repository.open('bk', new IDBFactory());
    await repo.replaceAll(parsed.backup.data);
    const loaded = await repo.loadAll();
    const sortById = <T extends { id: string }>(l: T[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));
    expect(sortById(loaded.habits)).toEqual(sortById(data.habits));
    expect(sortById(loaded.habitLogs)).toEqual(sortById(data.habitLogs));
    expect(sortById(loaded.tasks)).toEqual(sortById(data.tasks));
    expect(loaded.focusSessions).toEqual(data.focusSessions);
    expect(loaded.terrarium).toEqual(data.terrarium);
    expect(loaded.preferences).toEqual(data.preferences);
  });

  it('rejeita arquivos que não são backup, versões futuras e JSON inválido', () => {
    expect(parseBackupText('{nada')).toEqual({ ok: false, errors: ['O arquivo não é um JSON válido.'] });
    expect(validateBackup({ foo: 1 }).ok).toBe(false);
    const future = { ...createBackup(sample(), 1), schemaVersion: SCHEMA_VERSION + 1 };
    const r = validateBackup(future);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/mais nova/);
  });

  it('valida referências e valores', () => {
    const bad = clone(createBackup(sample(), 1));
    bad.data.habitLogs[0].habitId = 'inexistente';
    bad.data.focusSessions[0].taskId = 'sumiu';
    bad.data.tasks[0].priority = 'urgente' as never;
    bad.data.terrarium!.items[0].x = 3;
    bad.data.preferences.appearance = 'roxo' as never;
    const r = validateBackup(bad);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const all = r.errors.join('\n');
    expect(all).toMatch(/hábito inexistente/);
    expect(all).toMatch(/tarefa inexistente/);
    expect(all).toMatch(/prioridade/);
    expect(all).toMatch(/Terrário: objeto 1/);
    expect(all).toMatch(/aparência/);
  });

  it('detecta conclusões duplicadas, registros antes do início e excesso de destaques', () => {
    const bad = clone(createBackup(sample(), 1));
    bad.data.habitLogs.push(clone(bad.data.habitLogs[0]));
    const h = bad.data.habits[0];
    bad.data.habitLogs.push({ id: `${h.id}|2000-01-01`, habitId: h.id, date: '2000-01-01', createdAt: 1 });
    bad.data.tasks.forEach((t) => {
      if (t.status !== 'done') t.highlightedAt = 1;
    });
    const r = validateBackup(bad);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const all = r.errors.join('\n');
    expect(all).toMatch(/repetida/);
    expect(all).toMatch(/anterior ao início/);
    expect(all).toMatch(/mais de 3/);
  });

  it('substituição é transacional: se falhar no meio, os dados atuais ficam intactos', async () => {
    const repo = await Repository.open('tx', new IDBFactory());
    const original = sample();
    await repo.replaceAll(original);
    const broken = clone(original);
    broken.habits.push(clone(broken.habits[0])); // id repetido → `add` falha no meio da gravação
    broken.preferences.villageName = 'Outra';
    await expect(repo.replaceAll(broken)).rejects.toBeTruthy();
    const after = await repo.loadAll();
    expect(after.habits).toHaveLength(original.habits.length);
    expect(after.preferences.villageName).toBe('Vila Teste');
    expect(after.tasks).toHaveLength(original.tasks.length);
  });

  it('remover exemplos preserva os dados da pessoa', async () => {
    const repo = await Repository.open('demo', new IDBFactory());
    const demo = sample();
    await repo.replaceAll(demo);
    await repo.putTask({ ...demo.tasks[0], id: 'minha', demo: undefined, title: 'Minha tarefa', highlightedAt: null });
    await repo.removeDemo();
    const after = await repo.loadAll();
    expect(after.habits).toHaveLength(0);
    expect(after.habitLogs).toHaveLength(0);
    expect(after.tasks.map((t) => t.id)).toEqual(['minha']);
    expect(after.focusSessions).toHaveLength(0);
  });
});
