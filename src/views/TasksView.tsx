import { useState } from 'react';
import { Loader2, Plus, X, Flame } from 'lucide-react';
import { createTask as saveTask, deleteTask as removeTask, updateTask, type Task, type TaskPriority, type TaskStatus } from '@/lib/api';
import { useData } from '@/lib/DataContext';
import { Tilt } from '@/components/Motion';

const columns: { id: TaskStatus; label: string; accent: string }[] = [
  { id: 'todo', label: 'To Do', accent: 'bg-amber-400' },
  { id: 'in_progress', label: 'In Progress', accent: 'bg-orange-500' },
  { id: 'review', label: 'Review', accent: 'bg-red-400' },
  { id: 'done', label: 'Done', accent: 'bg-red-600' },
];

const priorityTone: Record<TaskPriority, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-orange-50 text-orange-600',
};

interface NewTaskForm {
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: string;
}

const emptyForm: NewTaskForm = { title: '', status: 'todo', priority: 'medium', assignee: 'Unassigned' };

export function TasksView() {
  const { tasks, members, refresh, addActivity, loading, error } = useData();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewTaskForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function createTask() {
    if (!form.title.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await saveTask({
        title: form.title.trim(),
        status: form.status,
        priority: form.priority,
        assignee: form.assignee,
        completed: form.status === 'done',
      });
      await addActivity('You', 'created', form.title.trim());
      setForm(emptyForm);
      setShowForm(false);
      await refresh();
    } catch (error) {
      console.error('Could not create task:', error);
      setActionError('Could not create the task. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function moveTask(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    setActionError(null);
    try {
      await updateTask(task.id, { status, completed: status === 'done' });
      await addActivity('You', status === 'done' ? 'completed' : 'moved', task.title);
      await refresh();
    } catch (error) {
      console.error('Could not update task:', error);
      setActionError('Could not update the task. Please try again.');
    }
  }

  async function deleteTask(task: Task) {
    setActionError(null);
    try {
      await removeTask(task.id);
      await refresh();
    } catch (error) {
      console.error('Could not delete task:', error);
      setActionError('Could not delete the task. Please try again.');
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-red-500" />
      </div>
    );
  }

  return (
    <div
      className="min-h-[calc(100vh-4rem)]"
      style={{
        background:
          'radial-gradient(ellipse 60% 50% at 90% 0%, rgba(251,191,36,0.18), transparent 60%), radial-gradient(ellipse 60% 50% at 0% 100%, rgba(220,38,38,0.12), transparent 60%)',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900 flex items-center gap-2">
              <Flame className="h-6 w-6 text-orange-500" /> Tasks
            </h1>
            <p className="mt-1 text-sm text-neutral-500">Move work across the board.</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            <Plus className="h-4 w-4" /> New Task
          </button>
        </div>

        {actionError && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {actionError}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-10 grid sm:grid-cols-2 xl:grid-cols-4 gap-6">
          {columns.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="rounded-2xl bg-white/70 backdrop-blur border border-amber-100 p-4">
                <div className="flex items-center justify-between pb-3 border-b border-amber-100">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.accent}`} />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-neutral-900">{col.label}</h2>
                  </div>
                  <span className="text-xs font-semibold text-red-500">{colTasks.length}</span>
                </div>
                <div className="mt-4 space-y-3">
                  {colTasks.length === 0 && <p className="text-xs text-neutral-400 text-center py-6">Empty</p>}
                  {colTasks.map((task) => (
                    <Tilt key={task.id} intensity={7}>
                      <article className="group rounded-xl border border-amber-100 bg-white p-4 shadow-md shadow-orange-500/5 hover:shadow-lg hover:shadow-red-500/15 transition-shadow">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            className={`text-sm font-medium leading-snug ${
                              task.status === 'done' ? 'text-neutral-400 line-through' : 'text-neutral-900'
                            }`}
                          >
                            {task.title}
                          </h3>
                          <button
                            onClick={() => deleteTask(task)}
                            className="opacity-0 group-hover:opacity-100 text-neutral-300 hover:text-red-500 transition-all text-xs"
                            aria-label="Delete task"
                          >
                            ×
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${priorityTone[task.priority]}`}>
                            {task.priority}
                          </span>
                          <button
                            onClick={() => moveTask(task, task.status === 'done' ? 'todo' : 'done')}
                            className="text-[11px] font-semibold text-orange-600 hover:text-red-600 transition-colors"
                          >
                            {task.status === 'done' ? 'Reopen' : 'Mark done'}
                          </button>
                        </div>
                      </article>
                    </Tilt>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-8 border border-amber-100">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">New task</h2>
              <button
                onClick={() => setShowForm(false)}
                className="text-neutral-400 hover:text-red-500"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-6 space-y-5">
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Task title"
                className="w-full border-b-2 border-amber-200 focus:border-orange-500 pb-2 text-sm focus:outline-none placeholder:text-neutral-400"
                autoFocus
              />
              <div className="grid grid-cols-2 gap-4">
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                  className="text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                >
                  {columns.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                  className="text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <select
                value={form.assignee}
                onChange={(e) => setForm({ ...form, assignee: e.target.value })}
                className="w-full text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
              >
                <option value="Unassigned">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </select>
              <button
                onClick={createTask}
                disabled={!form.title.trim() || saving}
                className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : 'Create Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
