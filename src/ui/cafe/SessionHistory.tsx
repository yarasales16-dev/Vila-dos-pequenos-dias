import { useMemo, useState } from 'react';
import { formatDateLong, formatTime, localDateFromTimestamp } from '../../domain/dates';
import { focusMinutesOn } from '../../domain/summary';
import type { FocusSession } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { ConfirmDialog } from '../common/ConfirmDialog';

const VISIBLE_DAYS = 7;

/** Histórico de sessões de foco, separado das tarefas concluídas. */
export function SessionHistory() {
  const { data, today, timer } = useApp();
  const [removing, setRemoving] = useState<FocusSession | null>(null);
  const [showAll, setShowAll] = useState(false);

  const groups = useMemo(() => {
    const byDay = new Map<string, FocusSession[]>();
    for (const s of [...data.focusSessions].sort((a, b) => b.endedAt - a.endedAt)) {
      const day = localDateFromTimestamp(s.endedAt);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day)!.push(s);
    }
    return [...byDay.entries()];
  }, [data.focusSessions]);

  const visible = showAll ? groups : groups.slice(0, VISIBLE_DAYS);

  return (
    <section className="panel" aria-labelledby="historico-titulo">
      <h2 id="historico-titulo" className="section-title">
        Histórico de foco
      </h2>
      <p className="muted small">Hoje: {focusMinutesOn(data.focusSessions, today)} minutos registrados.</p>
      {groups.length === 0 ? (
        <p className="muted">Nenhuma sessão registrada ainda. Ao terminar um foco, você escolhe se quer registrá-lo.</p>
      ) : (
        <div className="history">
          {visible.map(([day, sessions]) => (
            <div key={day} className="history__day">
              <h3 className="history__date">
                {day === today ? 'Hoje' : formatDateLong(day)} · {sessions.reduce((n, s) => n + s.minutes, 0)} min
              </h3>
              <ul className="history__list">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <span className="history__time">
                      {formatTime(s.startedAt)}–{formatTime(s.endedAt)}
                    </span>
                    <span className="history__what">
                      {s.minutes} min · {s.taskTitle ?? 'foco livre'}
                      {s.demo && <span className="tag tag--demo">exemplo</span>}
                    </span>
                    <button type="button" className="icon-btn icon-btn--small" aria-label={`Remover sessão das ${formatTime(s.startedAt)}`} onClick={() => setRemoving(s)}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {groups.length > VISIBLE_DAYS && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Mostrar menos' : `Mostrar todos os ${groups.length} dias`}
            </button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Remover sessão?"
        confirmLabel="Remover"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const s = removing!;
          setRemoving(null);
          await timer.removeSession(s.id);
        }}
      >
        <p>A sessão de {removing?.minutes} minutos sairá do histórico e do resumo de hoje.</p>
      </ConfirmDialog>
    </section>
  );
}
