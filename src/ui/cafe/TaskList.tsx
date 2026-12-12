import { useState } from 'react';
import { formatDateShort } from '../../domain/dates';
import { canHighlight, filterTasks, isHighlighted, isOverdue, PRIORITY_LABEL, STATUS_LABEL, type TaskFilter } from '../../domain/tasks';
import type { Task } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmptyState } from '../common/EmptyState';
import { CupArt } from './CafeScene';
import { TaskForm } from './TaskForm';

const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'todas', label: 'Todas' },
  { id: 'sem-data', label: 'Sem data' },
  { id: 'concluidas', label: 'Concluídas' },
];

const EMPTY_TEXT: Record<TaskFilter, string> = {
  hoje: 'Nada marcado para hoje. Tarefas com data até hoje e os destaques da mesa aparecem aqui.',
  todas: 'Nenhuma tarefa anotada ainda.',
  'sem-data': 'Nenhuma tarefa sem data.',
  concluidas: 'As tarefas concluídas aparecem aqui.',
};

export function DueLabel({ task }: { task: Task }) {
  const { today } = useApp();
  if (!task.dueDate) return null;
  if (task.dueDate === today) return <span className="tag tag--sage">para hoje</span>;
  if (isOverdue(task, today)) return <span className="tag tag--terracotta">prevista para {formatDateShort(task.dueDate)} · segue em aberto</span>;
  return <span className="tag">para {formatDateShort(task.dueDate)}</span>;
}

export function useCompleteTask() {
  const { tasks } = useApp();
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const toggle = async (task: Task) => {
    const done = task.status === 'done';
    const ok = await tasks.setStatus(task.id, done ? 'todo' : 'done');
    if (ok && !done) {
      setCelebrating(task.id);
      window.setTimeout(() => setCelebrating((c) => (c === task.id ? null : c)), 1400);
    }
  };
  return { celebrating, toggle };
}

export function CompleteButton({ task, onToggle }: { task: Task; onToggle: (t: Task) => void }) {
  const done = task.status === 'done';
  return (
    <button
      type="button"
      className={`task-check${done ? ' is-done' : ''}`}
      aria-pressed={done}
      aria-label={done ? `Reabrir: ${task.title}` : `Concluir: ${task.title}`}
      onClick={() => onToggle(task)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function Celebration() {
  return (
    <span className="celebrate" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`celebrate__leaf celebrate__leaf--${i}`} />
      ))}
    </span>
  );
}

function TaskRow({ task, celebrating, onToggle, onEdit, onDelete }: {
  task: Task;
  celebrating: boolean;
  onToggle: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
}) {
  const { data, tasks } = useApp();
  const highlighted = isHighlighted(task);
  const done = task.status === 'done';
  const highlightDisabled = !highlighted && !canHighlight(data.tasks, task);
  return (
    <li className={`task-row priority--${task.priority}${done ? ' is-done' : ''}${celebrating ? ' is-celebrating' : ''}`}>
      <CompleteButton task={task} onToggle={onToggle} />
      {celebrating && <Celebration />}
      <div className="task-row__main">
        <span className="task-row__title">{task.title}</span>
        {task.notes && <span className="task-row__notes">{task.notes}</span>}
        <span className="task-row__meta">
          <DueLabel task={task} />
          <span className="tag">prioridade {PRIORITY_LABEL[task.priority].toLowerCase()}</span>
          {task.status === 'doing' && <span className="tag tag--sage">{STATUS_LABEL.doing.toLowerCase()}</span>}
          {highlighted && <span className="tag tag--demo">na mesa de hoje</span>}
          {task.demo && <span className="tag tag--demo">exemplo</span>}
        </span>
      </div>
      <div className="task-row__actions">
        {!done && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => tasks.setStatus(task.id, task.status === 'doing' ? 'todo' : 'doing')}
          >
            {task.status === 'doing' ? 'Voltar para a fazer' : 'Começar'}
          </button>
        )}
        {!done && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            aria-pressed={highlighted}
            disabled={highlightDisabled}
            title={highlightDisabled ? 'A mesa de hoje já tem três destaques' : undefined}
            onClick={() => tasks.toggleHighlight(task.id)}
          >
            {highlighted ? 'Tirar da mesa' : 'Pôr na mesa'}
          </button>
        )}
        <button type="button" className="btn btn--ghost btn--small" onClick={() => onEdit(task)} aria-label={`Editar: ${task.title}`}>
          Editar
        </button>
        <button type="button" className="btn btn--ghost btn--small danger-text" onClick={() => onDelete(task)} aria-label={`Excluir: ${task.title}`}>
          Excluir
        </button>
      </div>
    </li>
  );
}

export function TaskList({ onNew }: { onNew: () => void }) {
  const { data, today, tasks } = useApp();
  const [filter, setFilter] = useState<TaskFilter>('hoje');
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const { celebrating, toggle } = useCompleteTask();
  const list = filterTasks(data.tasks, filter, today);

  return (
    <section className="panel" aria-labelledby="tarefas-titulo">
      <h2 id="tarefas-titulo" className="section-title">
        Caderno de tarefas
      </h2>
      <div className="tabs" role="group" aria-label="Filtrar tarefas">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="tabs__count">{filterTasks(data.tasks, f.id, today).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState
          art={<CupArt />}
          title={data.tasks.length === 0 ? 'A mesa está limpa' : 'Nada por aqui'}
          action={
            data.tasks.length === 0 ? (
              <button type="button" className="btn btn--primary" onClick={onNew}>
                Anotar primeira tarefa
              </button>
            ) : undefined
          }
        >
          {EMPTY_TEXT[filter]}
        </EmptyState>
      ) : (
        <ul className="task-list">
          {list.map((t) => (
            <TaskRow key={t.id} task={t} celebrating={celebrating === t.id} onToggle={toggle} onEdit={setEditing} onDelete={setDeleting} />
          ))}
        </ul>
      )}
      {editing && <TaskForm task={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        title="Excluir tarefa?"
        confirmLabel="Excluir"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          const t = deleting!;
          setDeleting(null);
          await tasks.remove(t.id);
        }}
      >
        <p>“{deleting?.title}” será apagada. Sessões de foco ligadas a ela continuam no histórico, sem o vínculo.</p>
      </ConfirmDialog>
    </section>
  );
}
