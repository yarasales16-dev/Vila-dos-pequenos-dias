import type { FocusSession, Id } from './types';

/**
 * O temporizador é derivado de instantes persistidos, nunca de decrementos.
 * Assim o tempo restante é recalculado corretamente após recarregar a página
 * ou voltar de uma aba em segundo plano.
 */
export interface TimerState {
  /** Identificador da execução; vira o id da sessão registrada (evita duplicatas). */
  runId: Id;
  phase: 'focus' | 'break';
  status: 'running' | 'paused' | 'finished';
  durationMs: number;
  /** Tempo decorrido em segmentos já encerrados (antes de pausas). */
  accumulatedMs: number;
  /** Início do segmento em curso; null quando pausado ou terminado. */
  segmentStartedAt: number | null;
  startedAt: number;
  endedAt: number | null;
  taskId: Id | null;
  /** O aviso de término (som) já foi dado — não repetir ao recarregar. */
  notified: boolean;
}

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;

export function clampMinutes(value: number): number {
  if (!Number.isFinite(value)) return MIN_MINUTES;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(value)));
}

export function startTimer(opts: { runId: Id; phase: 'focus' | 'break'; minutes: number; taskId: Id | null; now: number }): TimerState {
  return {
    runId: opts.runId,
    phase: opts.phase,
    status: 'running',
    durationMs: clampMinutes(opts.minutes) * 60_000,
    accumulatedMs: 0,
    segmentStartedAt: opts.now,
    startedAt: opts.now,
    endedAt: null,
    taskId: opts.phase === 'focus' ? opts.taskId : null,
    notified: false,
  };
}

export function elapsedMs(state: TimerState, now: number): number {
  const running = state.segmentStartedAt !== null ? Math.max(0, now - state.segmentStartedAt) : 0;
  return Math.min(state.durationMs, state.accumulatedMs + running);
}

export function remainingMs(state: TimerState, now: number): number {
  return state.durationMs - elapsedMs(state, now);
}

/** Atualiza o estado conforme o relógio: marca como terminado se o tempo acabou. */
export function settle(state: TimerState, now: number): TimerState {
  if (state.status !== 'running' || state.segmentStartedAt === null) return state;
  if (state.accumulatedMs + (now - state.segmentStartedAt) < state.durationMs) return state;
  return {
    ...state,
    status: 'finished',
    endedAt: state.segmentStartedAt + (state.durationMs - state.accumulatedMs),
    accumulatedMs: state.durationMs,
    segmentStartedAt: null,
  };
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  const s = settle(state, now);
  if (s.status !== 'running') return s;
  return { ...s, status: 'paused', accumulatedMs: elapsedMs(s, now), segmentStartedAt: null };
}

export function resumeTimer(state: TimerState, now: number): TimerState {
  if (state.status !== 'paused') return state;
  return { ...state, status: 'running', segmentStartedAt: now };
}

/** Encerrar antes do fim: o tempo decorrido fica disponível para registro. */
export function endTimer(state: TimerState, now: number): TimerState {
  const s = settle(state, now);
  if (s.status === 'finished') return s;
  return { ...s, status: 'finished', accumulatedMs: elapsedMs(s, now), segmentStartedAt: null, endedAt: now };
}

export function elapsedMinutes(state: TimerState): number {
  return Math.floor(state.accumulatedMs / 60_000);
}

/** Sessão a registrar; null se não for foco, não terminou ou durou menos de 1 minuto. */
export function sessionFromTimer(state: TimerState, taskTitle: string | null): FocusSession | null {
  if (state.phase !== 'focus' || state.status !== 'finished') return null;
  const minutes = elapsedMinutes(state);
  if (minutes < 1) return null;
  return {
    id: state.runId,
    taskId: state.taskId,
    taskTitle,
    startedAt: state.startedAt,
    endedAt: state.endedAt ?? state.startedAt + state.accumulatedMs,
    minutes,
  };
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
