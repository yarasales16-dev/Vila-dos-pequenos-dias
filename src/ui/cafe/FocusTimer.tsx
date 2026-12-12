import { useEffect, useRef, useState } from 'react';
import { highlights } from '../../domain/tasks';
import { clampMinutes, elapsedMinutes, formatClock, MAX_MINUTES, MIN_MINUTES, remainingMs, settle } from '../../domain/timer';
import type { Id } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { playChime, prepareAudio } from './sound';

/** Relógio de parede para redesenhar; o tempo em si vem sempre dos instantes persistidos. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    const id = active ? window.setInterval(update, 500) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      if (id) window.clearInterval(id);
    };
  }, [active]);
  return now;
}

function MinutesInput({ id, label, value, disabled, onSave }: { id: string; label: string; value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const v = clampMinutes(Number(draft));
    setDraft(String(v));
    if (v !== value) onSave(v);
  };
  return (
    <label className="field field--inline" htmlFor={id}>
      <span className="field__label">{label}</span>
      <span className="minutes-input">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={MIN_MINUTES}
          max={MAX_MINUTES}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        <span aria-hidden="true">min</span>
      </span>
    </label>
  );
}

export function FocusTimer({ selectedTaskId, onSelectTask }: { selectedTaskId: Id | null; onSelectTask: (id: Id | null) => void }) {
  const { data, timer, updatePreferences } = useApp();
  const state = data.timer;
  const prefs = data.preferences;
  const now = useNow(state?.status === 'running');
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const settling = useRef(false);

  const view = state ? settle(state, now) : null;
  const finishedNow = state?.status === 'running' && view?.status === 'finished';

  // O tempo acabou: persiste o término e, se a página estava aberta naquele momento, toca o aviso (se ativado).
  useEffect(() => {
    if (!finishedNow || !state || settling.current) return;
    settling.current = true;
    const endedAt = view!.endedAt ?? now;
    const justNow = now - endedAt < 5000;
    if (prefs.soundEnabled && !state.notified && justNow) playChime();
    setAnnounce(state.phase === 'focus' ? 'Tempo de foco terminado.' : 'Pausa terminada.');
    void timer.settle(true).finally(() => {
      settling.current = false;
    });
  }, [finishedNow, state, view, now, prefs.soundEnabled, timer]);

  const run = async (fn: () => Promise<boolean>, message?: string) => {
    if (busy) return;
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok && message) setAnnounce(message);
  };

  const startFocus = () => {
    if (prefs.soundEnabled) prepareAudio();
    return run(() => timer.startFocus(selectedTaskId), 'Foco iniciado.');
  };
  const startBreak = () => {
    if (prefs.soundEnabled) prepareAudio();
    return run(() => timer.startBreak(), 'Pausa iniciada.');
  };

  const openTasks = data.tasks.filter((t) => t.status !== 'done');
  const desk = highlights(data.tasks);
  const others = openTasks.filter((t) => !desk.includes(t));
  const timerTask = view?.taskId ? data.tasks.find((t) => t.id === view.taskId) : null;
  const selectedExists = selectedTaskId === null || openTasks.some((t) => t.id === selectedTaskId);

  const remaining = view ? (view.status === 'finished' ? 0 : remainingMs(view, now)) : prefs.focusMinutes * 60_000;
  const total = view ? view.durationMs : prefs.focusMinutes * 60_000;
  const progress = 1 - remaining / total;
  const phaseLabel = view ? (view.phase === 'focus' ? 'Foco' : 'Pausa') : 'Pronto para começar';

  return (
    <section className="panel focus" aria-labelledby="foco-titulo">
      <h2 id="foco-titulo" className="section-title">
        Sessão de foco
      </h2>

      <div className={`focus__dial${view?.phase === 'break' ? ' is-break' : ''}`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" className="dial-track" />
          {progress > 0.002 && <circle
            cx="60"
            cy="60"
            r="52"
            className="dial-progress"
            strokeDasharray={`${Math.max(0, Math.min(1, progress)) * 326.7} 326.7`}
            transform="rotate(-90 60 60)"
          />}
        </svg>
        <div className="focus__clock">
          <span className="focus__phase">{phaseLabel}</span>
          <span className="focus__time" role="timer" aria-label={`Tempo restante: ${formatClock(remaining)}`}>
            {formatClock(remaining)}
          </span>
          {view?.status === 'paused' && <span className="focus__phase">em pausa</span>}
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>

      {!view && (
        <>
          <label className="field">
            <span className="field__label">Tarefa associada (opcional)</span>
            <select value={selectedExists ? (selectedTaskId ?? '') : ''} onChange={(e) => onSelectTask(e.target.value || null)}>
              <option value="">Sem tarefa — só foco</option>
              {desk.length > 0 && (
                <optgroup label="Mesa de hoje">
                  {desk.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label="Outras tarefas">
                  {others.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <div className="toolbar">
            <button type="button" className="btn btn--accent" onClick={startFocus} disabled={busy}>
              Iniciar foco ({prefs.focusMinutes} min)
            </button>
            <button type="button" className="btn" onClick={startBreak} disabled={busy}>
              Iniciar pausa ({prefs.breakMinutes} min)
            </button>
          </div>
        </>
      )}

      {view && view.status !== 'finished' && (
        <>
          {view.phase === 'focus' && <p className="focus__task">{timerTask ? <>Focando em: <strong>{timerTask.title}</strong></> : 'Foco livre, sem tarefa associada.'}</p>}
          <div className="toolbar">
            {view.status === 'running' ? (
              <button type="button" className="btn btn--primary" onClick={() => run(timer.pause, 'Temporizador pausado.')} disabled={busy}>
                Pausar
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => run(timer.resume, 'Temporizador retomado.')} disabled={busy}>
                Retomar
              </button>
            )}
            <button type="button" className="btn" onClick={() => run(timer.end, 'Sessão encerrada.')} disabled={busy}>
              Encerrar
            </button>
          </div>
        </>
      )}

      {view && view.status === 'finished' && view.phase === 'focus' && (
        <div className="focus__finish" role="group" aria-label="Registrar sessão">
          {elapsedMinutes(view) >= 1 ? (
            <>
              <p>
                <strong>
                  {elapsedMinutes(view)} {elapsedMinutes(view) === 1 ? 'minuto' : 'minutos'} de foco
                </strong>
                {timerTask ? ` em “${timerTask.title}”` : ''}. Quer registrar esta sessão?
              </p>
              <p className="muted small">Registrar não conclui a tarefa — isso fica com você.</p>
              <div className="toolbar">
                <button type="button" className="btn btn--primary" onClick={() => run(timer.register, 'Sessão registrada.')} disabled={busy}>
                  Registrar sessão
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => run(timer.discard, 'Sessão descartada.')} disabled={busy}>
                  Descartar
                </button>
              </div>
            </>
          ) : (
            <>
              <p>Foi menos de um minuto, então não há sessão para registrar.</p>
              <button type="button" className="btn" onClick={() => run(timer.discard)} disabled={busy}>
                Ok
              </button>
            </>
          )}
        </div>
      )}

      {view && view.status === 'finished' && view.phase === 'break' && (
        <div className="focus__finish">
          <p>Pausa concluída. Quando quiser, comece outro foco.</p>
          <button type="button" className="btn btn--primary" onClick={() => run(timer.discard)} disabled={busy}>
            Ok
          </button>
        </div>
      )}

      <details className="focus__settings">
        <summary>Ajustes do temporizador</summary>
        <div className="focus__settings-grid">
          <MinutesInput id="focus-min" label="Foco" value={prefs.focusMinutes} disabled={!!view} onSave={(v) => updatePreferences({ focusMinutes: v })} />
          <MinutesInput id="break-min" label="Pausa" value={prefs.breakMinutes} disabled={!!view} onSave={(v) => updatePreferences({ breakMinutes: v })} />
        </div>
        {view && <p className="muted small">As durações podem ser alteradas quando não houver sessão em andamento.</p>}
        <label className="switch">
          <input
            type="checkbox"
            checked={prefs.soundEnabled}
            onChange={(e) => {
              if (e.target.checked) prepareAudio();
              void updatePreferences({ soundEnabled: e.target.checked });
            }}
          />
          <span>Tocar um som curto ao terminar</span>
        </label>
        <p className="muted small">
          O som vem desligado. O aviso só acontece com esta página aberta: com o navegador fechado não há alarme, mas o tempo é recalculado
          quando você voltar.
        </p>
      </details>
    </section>
  );
}
