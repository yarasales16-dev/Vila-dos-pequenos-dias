import { highlights, MAX_HIGHLIGHTS } from '../../domain/tasks';
import type { Id } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { Celebration, CompleteButton, DueLabel, useCompleteTask } from './TaskList';

/** Mesa de hoje: até três destaques, que ficam até serem retirados ou concluídos. */
export function TodayDesk({ onFocus, focusTaskId }: { onFocus: (id: Id) => void; focusTaskId: Id | null }) {
  const { data, tasks } = useApp();
  const desk = highlights(data.tasks);
  const { celebrating, toggle } = useCompleteTask();
  const timerBusy = data.timer !== null;

  return (
    <section className="panel desk" aria-labelledby="mesa-titulo">
      <h2 id="mesa-titulo" className="section-title">
        Mesa de hoje <span className="muted small">({desk.length}/{MAX_HIGHLIGHTS})</span>
      </h2>
      {desk.length === 0 ? (
        <p className="muted">
          Escolha até três tarefas para ter à mão. Use “Pôr na mesa” no caderno de tarefas. Elas ficam aqui até você tirar ou concluir.
        </p>
      ) : (
        <ol className="desk__list">
          {desk.map((t) => (
            <li key={t.id} className={`desk__card${celebrating === t.id ? ' is-celebrating' : ''}`}>
              <CompleteButton task={t} onToggle={toggle} />
              {celebrating === t.id && <Celebration />}
              <div className="desk__info">
                <span className="desk__title">{t.title}</span>
                <span className="task-row__meta">
                  <DueLabel task={t} />
                  {focusTaskId === t.id && !timerBusy && <span className="tag tag--sage">escolhida para o foco</span>}
                </span>
              </div>
              <div className="desk__actions">
                <button type="button" className="btn btn--small" onClick={() => onFocus(t.id)} disabled={timerBusy} aria-label={`Escolher para o foco: ${t.title}`}>
                  Focar
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => tasks.toggleHighlight(t.id)} aria-label={`Tirar da mesa: ${t.title}`}>
                  Tirar
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
