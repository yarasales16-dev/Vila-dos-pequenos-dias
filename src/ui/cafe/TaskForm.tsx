import { useState, type FormEvent } from 'react';
import { PRIORITY_LABEL, STATUS_LABEL } from '../../domain/tasks';
import type { Priority, Task, TaskStatus } from '../../domain/types';
import { PRIORITIES, TASK_STATUSES } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { Dialog } from '../common/Dialog';
import { FormErrors } from '../common/FormErrors';

export function TaskForm({ task, onClose }: { task?: Task; onClose: () => void }) {
  const { tasks } = useApp();
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'media');
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'todo');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = { title, notes, dueDate: dueDate || null, priority };
    setBusy(true);
    const result = task ? await tasks.update(task.id, { ...input, status }) : await tasks.create(input);
    setBusy(false);
    if (result.ok) onClose();
    else setErrors(result.errors);
  };

  return (
    <Dialog
      open
      title={task ? 'Editar tarefa' : 'Nova tarefa'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="task-form" className="btn btn--primary" disabled={busy}>
            {task ? 'Salvar' : 'Anotar'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} noValidate>
        <FormErrors errors={errors} />
        <label className="field">
          <span className="field__label">Título (obrigatório)</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required autoFocus />
        </label>
        <label className="field">
          <span className="field__label">Notas (opcional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={3} />
        </label>
        <div className="field">
          <label className="field__label" htmlFor="task-due">
            Data prevista (opcional)
          </label>
          <div className="date-row">
            <input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            {dueDate && (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setDueDate('')}>
                Sem data
              </button>
            )}
          </div>
        </div>
        <fieldset>
          <legend>Prioridade</legend>
          <div className="choice-row">
            {PRIORITIES.map((p) => (
              <label key={p} className="choice">
                <input type="radio" name="priority" checked={priority === p} onChange={() => setPriority(p)} />
                <span>{PRIORITY_LABEL[p]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {task && (
          <fieldset>
            <legend>Estado</legend>
            <div className="choice-row">
              {TASK_STATUSES.map((s) => (
                <label key={s} className="choice">
                  <input type="radio" name="status" checked={status === s} onChange={() => setStatus(s)} />
                  <span>{STATUS_LABEL[s]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Dialog>
  );
}
