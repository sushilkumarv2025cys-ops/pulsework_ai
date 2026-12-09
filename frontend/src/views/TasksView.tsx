import { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2, Plus, X, Flame, Pencil, MessageCircle, Send, Trash2 } from 'lucide-react';
import {
  addTaskComment,
  createTask as saveTask,
  deleteTask as removeTask,
  deleteTaskComment,
  fetchTaskAssignees,
  fetchTaskComments,
  fetchWorkspaceProjects,
  updateTask,
  type Task,
  type TaskAssignee,
  type TaskComment,
  type TaskPriority,
  type TaskStatus,
  type WorkspaceProject,
} from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useData } from '@/lib/DataContext';
import { useRealtime } from '@/lib/RealtimeContext';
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

interface TaskForm {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: string;
  assigneeUserId: string;
  projectId: string;
  due_date: string;
}

function createEmptyForm(assigneeUserId = ''): TaskForm {
  return {
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    assignee: 'Unassigned',
    assigneeUserId,
    projectId: '',
    due_date: '',
  };
}

function getApiError(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? fallback;
  return fallback;
}

function mergeComments(current: TaskComment[], incoming: TaskComment[]) {
  const commentsById = new Map(current.map((comment) => [comment.id, comment]));
  for (const comment of incoming) commentsById.set(comment.id, comment);
  return [...commentsById.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export function TasksView() {
  const { isAdmin, session } = useAuth();
  const { tasks, members, refresh, loading, error } = useData();
  const { socket } = useRealtime();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<TaskForm>(() => createEmptyForm());
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskAssignees, setTaskAssignees] = useState<TaskAssignee[]>([]);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [detailsTask, setDetailsTask] = useState<Task | null>(null);
  const detailsTaskId = detailsTask?.id;
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [savingComment, setSavingComment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([fetchTaskAssignees(), fetchWorkspaceProjects()])
      .then(([assignees, nextProjects]) => {
        setTaskAssignees(assignees);
        setProjects(nextProjects);
      })
      .catch((error: unknown) => {
        console.error('Could not load task options:', error);
        setActionError(getApiError(error, 'Could not load account or project options.'));
      });
  }, [isAdmin]);

  useEffect(() => {
    if (!socket || !detailsTaskId) return;
    const taskId = detailsTaskId;
    let active = true;
    const syncComments = () => {
      fetchTaskComments(taskId)
        .then((loadedComments) => {
          if (active) setComments((current) => mergeComments(current, loadedComments));
        })
        .catch((error: unknown) => {
          console.error('Could not sync task comments:', error);
          if (active) setActionError('Could not refresh comments for this task.');
        });
    };
    const joinTask = () => socket.emit('join_task', { taskId }, (result) => {
      if (!result.ok) {
        setActionError(result.error ?? 'Could not join task updates.');
        setDetailsTask(null);
        setComments([]);
        return;
      }
      syncComments();
    });
    const addComment = (event: { taskId: string; comment: TaskComment }) => {
      if (event.taskId !== taskId) return;
      setComments((current) => mergeComments(current, [event.comment]));
    };
    const removeComment = (event: { taskId: string; commentId: string }) => {
      if (event.taskId === taskId) {
        setComments((current) => current.filter((comment) => comment.id !== event.commentId));
      }
    };
    const handleTaskRemoved = (event: { taskId: string }) => {
      if (event.taskId === taskId) {
        setDetailsTask(null);
        setComments([]);
      }
    };
    const handleMembershipUpdate = (event: { memberIds: string[] }) => {
      if (session?.id && !event.memberIds.includes(session.id)) {
        setDetailsTask(null);
        setComments([]);
      }
    };
    socket.on('new_comment', addComment);
    socket.on('comment_deleted', removeComment);
    socket.on('task_removed', handleTaskRemoved);
    socket.on('task_deleted', handleTaskRemoved);
    socket.on('team_membership_updated', handleMembershipUpdate);
    if (socket.connected) joinTask();
    socket.on('connect', joinTask);
    return () => {
      socket.off('new_comment', addComment);
      socket.off('comment_deleted', removeComment);
      socket.off('task_removed', handleTaskRemoved);
      socket.off('task_deleted', handleTaskRemoved);
      socket.off('team_membership_updated', handleMembershipUpdate);
      socket.off('connect', joinTask);
      active = false;
      socket.emit('leave_task', { taskId }, () => {});
    };
  }, [socket, detailsTaskId, session?.id]);

  function canEditTask(task: Task) {
    return isAdmin || task.assigneeUserId === session?.id;
  }

  function openCreateForm() {
    setEditingTask(null);
    setForm(createEmptyForm());
    setShowForm(true);
    setActionError(null);
  }

  function openEditForm(task: Task) {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description ?? '',
      status: task.status,
      priority: task.priority,
      assignee: task.assignee,
      assigneeUserId: task.assigneeUserId ?? '',
      projectId: task.projectId ?? '',
      due_date: task.due_date?.slice(0, 10) ?? '',
    });
    setShowForm(true);
    setActionError(null);
  }

  async function saveTaskForm() {
    if (!form.title.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      const taskData = {
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        assignee: form.assignee,
        due_date: form.due_date || null,
        completed: form.status === 'done',
        assigneeUserId: form.assigneeUserId || null,
        projectId: form.projectId || null,
      };
      if (editingTask) {
        await updateTask(editingTask.id, taskData);
      } else {
        await saveTask(taskData);
      }
      setForm(createEmptyForm());
      setEditingTask(null);
      setShowForm(false);
      await refresh();
    } catch (error) {
      console.error('Could not save task:', error);
      setActionError(getApiError(error, 'Could not save the task. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function moveTask(task: Task, status: TaskStatus) {
    if (!canEditTask(task) || task.status === status) return;
    setActionError(null);
    try {
      await updateTask(task.id, { status });
      await refresh();
    } catch (error) {
      console.error('Could not update task:', error);
      setActionError(getApiError(error, 'Could not update the task. Please try again.'));
    }
  }

  async function openTaskDetails(task: Task) {
      setDetailsTask(task);
      setComments([]);
      setCommentText('');
      setLoadingComments(true);
      setActionError(null);
      try {
        const loadedComments = await fetchTaskComments(task.id);
        setComments((current) => mergeComments(current, loadedComments));
      } catch (error) {
        console.error('Could not load task comments:', error);
        setActionError('Could not load comments for this task.');
      } finally {
        setLoadingComments(false);
      }
  }

  async function submitComment() {
      if (!detailsTask || !commentText.trim()) return;
      setSavingComment(true);
      setActionError(null);
      try {
        const comment = await addTaskComment(detailsTask.id, commentText.trim());
        setComments((current) => mergeComments(current, [comment]));
        setCommentText('');
      } catch (error) {
        console.error('Could not add task comment:', error);
        setActionError(getApiError(error, 'Could not add the comment. Please try again.'));
      } finally {
        setSavingComment(false);
      }
  }

  async function removeComment(comment: TaskComment) {
      if (!isAdmin || !detailsTask) return;
      try {
        await deleteTaskComment(detailsTask.id, comment.id);
        setComments((current) => current.filter((entry) => entry.id !== comment.id));
      } catch (error) {
        console.error('Could not delete task comment:', error);
        setActionError('Could not delete the comment. Please try again.');
    }
  }

  async function deleteTask(task: Task) {
    if (!isAdmin) return;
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
          {isAdmin && <button
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            <Plus className="h-4 w-4" /> New Task
          </button>}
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
                          <div className="flex shrink-0 items-center gap-2">
                            {isAdmin && (
                              <button
                                onClick={() => openEditForm(task)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-orange-600"
                                aria-label={`Edit ${task.title}`}
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            )}
                            <button
                              onClick={() => void openTaskDetails(task)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-orange-600"
                              aria-label={`View ${task.title} details and comments`}
                            >
                              <MessageCircle className="h-3 w-3" /> Details
                            </button>
                            {isAdmin && (
                              <button
                                onClick={() => deleteTask(task)}
                                className="opacity-0 group-hover:opacity-100 text-neutral-300 hover:text-red-500 transition-all text-xs"
                                aria-label="Delete task"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                        {task.description && <p className="mt-2 line-clamp-2 text-xs text-neutral-500">{task.description}</p>}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
                          <span>
                            Assigned to {task.assigneeUserName || task.assigneeUserEmail || task.assignee || 'Unassigned'}
                          </span>
                          {task.due_date && <span>Due {task.due_date.slice(0, 10)}</span>}
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${priorityTone[task.priority]}`}>
                            {task.priority}
                          </span>
                          {isAdmin ? (
                            <button
                              onClick={() => moveTask(task, task.status === 'done' ? 'todo' : 'done')}
                              className="text-[11px] font-semibold text-orange-600 hover:text-red-600 transition-colors"
                            >
                              {task.status === 'done' ? 'Reopen' : 'Mark done'}
                            </button>
                          ) : canEditTask(task) && (
                            <select
                              value={task.status}
                              onChange={(event) => void moveTask(task, event.target.value as TaskStatus)}
                              aria-label={`Update status for ${task.title}`}
                              className="rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] font-semibold text-orange-700"
                            >
                              {columns.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
                            </select>
                          )}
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
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl p-8 border border-amber-100">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">{editingTask ? 'Edit task' : 'New task'}</h2>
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
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Description"
                rows={3}
                className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm focus:outline-none focus:border-orange-500 placeholder:text-neutral-400"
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
              <label className="block text-sm text-neutral-600">
                Team member
                <select
                  value={form.assignee}
                  onChange={(e) => setForm({ ...form, assignee: e.target.value })}
                  className="mt-1 w-full text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                >
                  <option value="Unassigned">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.name}>{m.name}</option>
                  ))}
                </select>
              </label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                aria-label="Due date"
              />
              {isAdmin ? (
                <label className="block text-sm text-neutral-600">
                  Assigned account
                  <select
                    value={form.assigneeUserId}
                    onChange={(e) => setForm({ ...form, assigneeUserId: e.target.value })}
                    className="mt-1 w-full text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                  >
                    <option value="">Unassigned</option>
                    {taskAssignees.map((user) => (
                      <option key={user.id} value={user.id}>{user.email}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="text-xs text-neutral-500">
                  Assigned to your account: {session?.email}
                </p>
              )}
              {isAdmin && (
                <label className="block text-sm text-neutral-600">
                  Project
                  <select
                    value={form.projectId}
                    onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                    className="mt-1 w-full text-sm border border-amber-200 rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                  >
                    <option value="">No project</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>{project.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <button
                onClick={saveTaskForm}
                disabled={!form.title.trim() || saving}
                className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : editingTask ? 'Save Changes' : 'Create Task'}
              </button>
            </div>
          </div>
        </div>
      )}
      {detailsTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={() => setDetailsTask(null)} />
          <section className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-amber-100 bg-white p-7 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-neutral-900">{detailsTask.title}</h2>
                <p className="mt-1 text-sm text-neutral-500">{detailsTask.description || 'No description provided.'}</p>
                <p className="mt-2 text-xs text-neutral-500">
                  Assigned to {detailsTask.assigneeUserName || detailsTask.assigneeUserEmail || detailsTask.assignee || 'Unassigned'}
                  {' · '}{detailsTask.priority}
                  {detailsTask.due_date ? ` · Due ${detailsTask.due_date.slice(0, 10)}` : ''}
                </p>
              </div>
              <button onClick={() => setDetailsTask(null)} aria-label="Close task details" className="text-neutral-400 hover:text-red-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-6 font-semibold text-neutral-900">Comments</h3>
            {actionError && <p role="alert" className="mt-2 text-sm text-red-600">{actionError}</p>}
            {loadingComments ? (
              <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-orange-500" /></div>
            ) : comments.length === 0 ? (
              <p className="py-5 text-sm text-neutral-400">No comments yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {comments.map((comment) => (
                  <li key={comment.id} className="rounded-xl bg-amber-50/70 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-neutral-700">{comment.authorName || comment.authorEmail}</span>
                      <div className="flex items-center gap-2">
                        <time className="text-[11px] text-neutral-400">{new Date(comment.createdAt).toLocaleString()}</time>
                        {isAdmin && (
                          <button onClick={() => void removeComment(comment)} className="text-neutral-400 hover:text-red-600" aria-label="Delete comment">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{comment.text}</p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex gap-2">
              <textarea
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                maxLength={2000}
                rows={2}
                placeholder="Add a comment"
                className="min-w-0 flex-1 rounded-xl border border-amber-200 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void submitComment()}
                disabled={!commentText.trim() || savingComment}
                className="self-end rounded-xl bg-neutral-900 p-3 text-white disabled:opacity-40"
                aria-label="Send comment"
              >
                {savingComment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
