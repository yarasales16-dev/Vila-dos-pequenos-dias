import { describe, expect, it } from 'vitest';
import {
  frequencyOn,
  growthProgress,
  growthStage,
  isScheduled,
  logBlockReason,
  summarize,
  validateHabitInput,
  weeklySummary,
  withFrequency,
  withPause,
  withResume,
  describeSummary,
  summaryRatio,
} from '../domain/habits';
import type { Habit } from '../domain/types';

const base = (over: Partial<Habit> = {}): Habit => ({
  id: 'h',
  name: 'Ler',
  description: '',
  species: 'girassol',
  startDate: '2026-10-01',
  schedule: [{ effectiveFrom: '2026-10-01', frequency: { type: 'daily' } }],
  pauses: [],
  archivedAt: null,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe('crescimento', () => {
  it('segue os limites de estágio', () => {
    const cases: [number, string][] = [
      [0, 'semente'], [1, 'broto'], [3, 'broto'], [4, 'muda'], [9, 'muda'], [10, 'adulta'], [19, 'adulta'], [20, 'floracao'], [57, 'floracao'],
    ];
    for (const [n, stage] of cases) expect(growthStage(n)).toBe(stage);
  });

  it('desfazer um registro recalcula o estágio (deriva do total)', () => {
    const dates = new Set(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
    expect(growthStage(dates.size)).toBe('muda');
    dates.delete('2026-10-04');
    expect(growthStage(dates.size)).toBe('broto');
  });

  it('informa quanto falta para o próximo estágio', () => {
    expect(growthProgress(0).next).toEqual({ stage: 'broto', remaining: 1 });
    expect(growthProgress(12).next).toEqual({ stage: 'floracao', remaining: 8 });
    expect(growthProgress(25).next).toBeNull();
  });
});

describe('agenda, datas e pausas', () => {
  it('bloqueia datas futuras e anteriores ao início, permite passado', () => {
    const h = base();
    expect(logBlockReason(h, '2026-10-26', '2026-10-25')).toBe('future');
    expect(logBlockReason(h, '2026-09-30', '2026-10-25')).toBe('before-start');
    expect(logBlockReason(h, '2026-10-05', '2026-10-25')).toBeNull();
    expect(logBlockReason({ ...h, archivedAt: 1 }, '2026-10-05', '2026-10-25')).toBe('archived');
  });

  it('dias específicos da semana', () => {
    const h = base({ schedule: [{ effectiveFrom: '2026-10-01', frequency: { type: 'weekly', days: [1, 3] } }] });
    expect(isScheduled(h, '2026-10-05')).toBe(true); // segunda
    expect(isScheduled(h, '2026-10-06')).toBe(false); // terça
    expect(isScheduled(h, '2026-10-07')).toBe(true); // quarta
  });

  it('mudança de frequência vale a partir de hoje e preserva o passado', () => {
    const h = base();
    const schedule = withFrequency(h, { type: 'weekly', days: [1] }, '2026-10-20');
    const h2 = { ...h, schedule };
    expect(frequencyOn(h2, '2026-10-19')).toEqual({ type: 'daily' });
    expect(isScheduled(h2, '2026-10-18')).toBe(true); // domingo, antes da mudança
    expect(isScheduled(h2, '2026-10-25')).toBe(false); // domingo, depois
    expect(isScheduled(h2, '2026-10-26')).toBe(true); // segunda
    // Segunda alteração no mesmo dia substitui a anterior em vez de empilhar.
    const again = withFrequency(h2, { type: 'weekly', days: [2] }, '2026-10-20');
    expect(again).toHaveLength(2);
    expect(again[1].frequency).toEqual({ type: 'weekly', days: [2] });
  });

  it('frequência igual não cria nova versão; hábito futuro troca a única versão', () => {
    const h = base();
    expect(withFrequency(h, { type: 'daily' }, '2026-10-20')).toBe(h.schedule);
    const future = base({ startDate: '2026-11-10', schedule: [{ effectiveFrom: '2026-11-10', frequency: { type: 'daily' } }] });
    expect(withFrequency(future, { type: 'weekly', days: [0] }, '2026-10-20')).toEqual([
      { effectiveFrom: '2026-11-10', frequency: { type: 'weekly', days: [0] } },
    ]);
  });

  it('pausa registra o período sem apagar nada e retomada fecha o intervalo', () => {
    const h = base();
    const paused = { ...h, pauses: withPause(h, '2026-10-10') };
    expect(paused.pauses).toEqual([{ start: '2026-10-10', end: null }]);
    expect(isScheduled(paused, '2026-10-09')).toBe(true);
    expect(isScheduled(paused, '2026-10-12')).toBe(false);
    const resumed = { ...paused, pauses: withResume(paused, '2026-10-15') };
    expect(resumed.pauses).toEqual([{ start: '2026-10-10', end: '2026-10-15' }]);
    expect(isScheduled(resumed, '2026-10-14')).toBe(false);
    expect(isScheduled(resumed, '2026-10-15')).toBe(true);
  });

  it('pausar e retomar no mesmo dia não deixa período vazio', () => {
    const h = base();
    const p = { ...h, pauses: withPause(h, '2026-10-10') };
    expect(withResume(p, '2026-10-10')).toEqual([]);
  });

  it('valida campos e impede início depois do primeiro registro', () => {
    const input = { name: ' ', description: '', species: 'girassol' as const, frequency: { type: 'weekly' as const, days: [] }, startDate: '2026-10-01' };
    expect(validateHabitInput(input, null)).toEqual(['Dê um nome ao hábito.', 'Escolha pelo menos um dia da semana.']);
    const ok = { ...input, name: 'Ler', frequency: { type: 'daily' as const }, startDate: '2026-10-05' };
    expect(validateHabitInput(ok, '2026-10-03')).toHaveLength(1);
    expect(validateHabitInput(ok, '2026-10-05')).toHaveLength(0);
  });
});

describe('resumo semanal', () => {
  // Semana de 25/10/2026 (domingo) a 31/10/2026.
  it('conta previstas realizadas / previstas até hoje e separa extras', () => {
    const h = base({ schedule: [{ effectiveFrom: '2026-10-01', frequency: { type: 'weekly', days: [0, 2, 4] } }] });
    const logs = new Set(['2026-10-25', '2026-10-26', '2026-10-27']); // dom (prevista), seg (extra), ter (prevista)
    const s = weeklySummary(h, logs, '2026-10-28'); // quarta
    expect(s).toEqual({ done: 2, expected: 2, extras: 1 }); // quinta (29) ainda é futura
  });

  it('exclui datas futuras, anteriores ao início e pausas do denominador', () => {
    const h = base({ startDate: '2026-10-27', schedule: [{ effectiveFrom: '2026-10-27', frequency: { type: 'daily' } }], pauses: [{ start: '2026-10-28', end: '2026-10-30' }] });
    const s = weeklySummary(h, new Set(['2026-10-27']), '2026-10-30');
    // previstas: 27 e 30 (28 e 29 em pausa; 25–26 antes do início; 31 futura)
    expect(s).toEqual({ done: 1, expected: 2, extras: 0 });
  });

  it('conclusão durante pausa conta como extra', () => {
    const h = base({ pauses: [{ start: '2026-10-25', end: null }] });
    expect(weeklySummary(h, new Set(['2026-10-26']), '2026-10-27')).toEqual({ done: 0, expected: 0, extras: 1 });
  });

  it('período sem ocorrências previstas não divide por zero', () => {
    const h = base({ startDate: '2026-11-02', schedule: [{ effectiveFrom: '2026-11-02', frequency: { type: 'daily' } }] });
    const s = weeklySummary(h, new Set(), '2026-10-28');
    expect(s).toEqual({ done: 0, expected: 0, extras: 0 });
    expect(summaryRatio(s)).toBeNull();
    expect(describeSummary(s)).toMatch(/Nenhuma ocorrência prevista/);
  });

  it('mudança de frequência no meio da semana usa cada regra no seu período', () => {
    const h = base();
    const h2 = { ...h, schedule: withFrequency(h, { type: 'weekly', days: [5] }, '2026-10-28') };
    // 25, 26, 27 diárias (3 previstas); 28 em diante só sexta (30)
    expect(summarize(h2, new Set(['2026-10-25', '2026-10-30']), '2026-10-25', '2026-10-31', '2026-10-31')).toEqual({ done: 2, expected: 4, extras: 0 });
  });
});
