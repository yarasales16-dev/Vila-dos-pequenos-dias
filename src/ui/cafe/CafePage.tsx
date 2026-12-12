import { useState } from 'react';
import { completedOn } from '../../domain/tasks';
import type { Id } from '../../domain/types';
import { useApp } from '../../state/AppContext';
import { PageHeader } from '../common/PageHeader';
import { useResolvedTheme } from '../theme';
import { CafeScene } from './CafeScene';
import { FocusTimer } from './FocusTimer';
import { SessionHistory } from './SessionHistory';
import { TaskForm } from './TaskForm';
import { TaskList } from './TaskList';
import { TodayDesk } from './TodayDesk';

export function CafePage() {
  const { data, today } = useApp();
  const night = useResolvedTheme(data.preferences.appearance) === 'noite';
  const [creating, setCreating] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState<Id | null>(null);
  const doneToday = completedOn(data.tasks, today).length;

  const chooseForFocus = (id: Id) => {
    setFocusTaskId(id);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('foco-titulo')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="cafe">
      <PageHeader title="Cafeteria" subtitle={`Tarefas e foco · ${doneToday} ${doneToday === 1 ? 'concluída' : 'concluídas'} hoje`}>
        <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>
          Nova tarefa
        </button>
      </PageHeader>
      <div className="cafe__banner">
        <CafeScene night={night} />
      </div>
      <div className="grid-2">
        <div className="stack">
          <TodayDesk onFocus={chooseForFocus} focusTaskId={focusTaskId} />
          <TaskList onNew={() => setCreating(true)} />
        </div>
        <div className="stack">
          <FocusTimer selectedTaskId={focusTaskId} onSelectTask={setFocusTaskId} />
          <SessionHistory />
        </div>
      </div>
      {creating && <TaskForm onClose={() => setCreating(false)} />}
    </div>
  );
}
