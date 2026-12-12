import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { Repository } from '../db/repository';
import { endTimer, pauseTimer, remainingMs, resumeTimer, sessionFromTimer, settle, startTimer } from '../domain/timer';

const MIN = 60_000;
const T0 = 1_800_000_000_000;

describe('temporizador baseado em instantes', () => {
  it('calcula o restante pelo relógio, sem depender de ticks', () => {
    const s = startTimer({ runId: 'r', phase: 'focus', minutes: 25, taskId: null, now: T0 });
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN);
    // Uma aba em segundo plano que "perdeu" ticks continua correta.
    expect(remainingMs(s, T0 + 24 * MIN + 30_000)).toBe(30_000);
  });

  it('pausa congela o tempo e retomar continua de onde parou', () => {
    let s = startTimer({ runId: 'r', phase: 'focus', minutes: 25, taskId: null, now: T0 });
    s = pauseTimer(s, T0 + 5 * MIN);
    expect(s.status).toBe('paused');
    expect(remainingMs(s, T0 + 60 * MIN)).toBe(20 * MIN);
    s = resumeTimer(s, T0 + 60 * MIN);
    expect(remainingMs(s, T0 + 70 * MIN)).toBe(10 * MIN);
    const done = settle(s, T0 + 90 * MIN);
    expect(done.status).toBe('finished');
    expect(done.endedAt).toBe(T0 + 80 * MIN); // instante exato do fim
  });

  it('encerrar antes do fim registra só o tempo decorrido', () => {
    let s = startTimer({ runId: 'r', phase: 'focus', minutes: 25, taskId: 't1', now: T0 });
    s = endTimer(s, T0 + 7 * MIN + 40_000);
    expect(sessionFromTimer(s, 'Ler')).toMatchObject({ id: 'r', minutes: 7, taskId: 't1', taskTitle: 'Ler' });
  });

  it('não gera sessão para pausa ou para menos de um minuto', () => {
    const brk = settle(startTimer({ runId: 'b', phase: 'break', minutes: 5, taskId: 't1', now: T0 }), T0 + 6 * MIN);
    expect(brk.taskId).toBeNull();
    expect(sessionFromTimer(brk, null)).toBeNull();
    const short = endTimer(startTimer({ runId: 's', phase: 'focus', minutes: 25, taskId: null, now: T0 }), T0 + 50_000);
    expect(sessionFromTimer(short, null)).toBeNull();
  });

  it('sobrevive a recarregar: o estado persistido continua correto', async () => {
    const factory = new IDBFactory();
    let repo = await Repository.open('timer', factory);
    let s = startTimer({ runId: 'r1', phase: 'focus', minutes: 25, taskId: null, now: T0 });
    s = pauseTimer(s, T0 + 4 * MIN);
    s = resumeTimer(s, T0 + 10 * MIN);
    await repo.saveTimer(s);
    repo.close();
    repo = await Repository.open('timer', factory); // "recarregou a página"
    const loaded = (await repo.loadAll()).timer!;
    expect(loaded).toEqual(s);
    expect(remainingMs(loaded, T0 + 20 * MIN)).toBe(11 * MIN);
    expect(settle(loaded, T0 + 40 * MIN).status).toBe('finished');
    repo.close();
  });

  it('registra a sessão uma única vez, mesmo com cliques ou abas repetidas', async () => {
    const repo = await Repository.open('dup', new IDBFactory());
    const s = settle(startTimer({ runId: 'run-1', phase: 'focus', minutes: 25, taskId: null, now: T0 }), T0 + 30 * MIN);
    await repo.saveTimer(s);
    const session = sessionFromTimer(s, null)!;
    const results = await Promise.all([repo.registerSession(session), repo.registerSession(session)]);
    expect(results.sort()).toEqual(['added', 'duplicate']);
    expect(await repo.registerSession(session)).toBe('duplicate');
    const data = await repo.loadAll();
    expect(data.focusSessions).toHaveLength(1);
    expect(data.focusSessions[0].minutes).toBe(25);
    expect(data.timer).toBeNull();
  });
});
