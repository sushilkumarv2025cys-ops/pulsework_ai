import { useEffect, useState } from 'react';
import { BriefcaseBusiness, Loader2, TrendingUp, Users } from 'lucide-react';
import { useData } from '@/lib/DataContext';
import { fetchDashboardSummary, fetchWorkspaceProjects, type DashboardSummary, type Task, type WorkspaceProject } from '@/lib/api';
import { Tilt } from '@/components/Motion';
import { useAuth } from '@/lib/AuthContext';
import { useRealtime } from '@/lib/RealtimeContext';

export function DashboardView({ onNavigate }: { onNavigate: (view: 'tasks' | 'team') => void }) {
  const { isAdmin } = useAuth();
  const { tasks, activity, loading, error } = useData();
  const { socket } = useRealtime();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchDashboardSummary(), fetchWorkspaceProjects()])
      .then(([nextSummary, nextProjects]) => {
        setSummary(nextSummary);
        setProjects(nextProjects);
      })
      .catch((cause: unknown) => {
        console.error('Could not load dashboard summary:', cause);
        setSummaryError('Could not load dashboard totals or projects. Please try again.');
      });
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refreshSummary = () => {
      fetchDashboardSummary()
        .then(setSummary)
        .catch((cause: unknown) => {
          console.error('Could not refresh dashboard summary:', cause);
          setSummaryError('Could not refresh dashboard progress. Please try again.');
        });
    };
    socket.on('task_created', refreshSummary);
    socket.on('task_assigned', refreshSummary);
    socket.on('task_updated', refreshSummary);
    socket.on('task_status_changed', refreshSummary);
    socket.on('task_deleted', refreshSummary);
    socket.on('task_removed', refreshSummary);
    socket.on('connect', refreshSummary);
    socket.on('team_membership_updated', refreshSummary);
    socket.on('team_deleted', refreshSummary);
    return () => {
      socket.off('task_created', refreshSummary);
      socket.off('task_assigned', refreshSummary);
      socket.off('task_updated', refreshSummary);
      socket.off('task_status_changed', refreshSummary);
      socket.off('task_deleted', refreshSummary);
      socket.off('task_removed', refreshSummary);
      socket.off('connect', refreshSummary);
      socket.off('team_membership_updated', refreshSummary);
      socket.off('team_deleted', refreshSummary);
    };
  }, [socket]);

  if (loading || !summary) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-red-500" />
      </div>
    );
  }

  if (error || summaryError) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="rounded-2xl bg-red-50 border border-red-200 px-6 py-5 text-sm text-red-700">
          {error || summaryError}
        </div>
      </div>
    );
  }

  const total = summary.totalTasks;
  const done = summary.completedTasks;
  const inProgress = summary.inProgressTasks;
  const completionRate = summary.progress;

  const nextTasks = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => {
      const order: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    })
    .slice(0, 4);

  return (
    <div
      className="min-h-[calc(100vh-4rem)]"
      style={{
        background:
          'radial-gradient(ellipse 60% 50% at 0% 0%, rgba(251,191,36,0.2), transparent 60%), radial-gradient(ellipse 60% 50% at 100% 100%, rgba(220,38,38,0.14), transparent 60%)',
      }}
    >
      <div className="max-w-6xl mx-auto px-6 py-14">
        <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">Dashboard</h1>
        <p className="mt-1 text-sm text-neutral-500">{isAdmin ? 'Workspace activity and progress at a glance.' : 'Your assigned work and team progress at a glance.'}</p>

        <div className="mt-8 grid grid-cols-2 gap-5 lg:grid-cols-4">
          {(isAdmin ? [
            { label: 'Total Users', value: summary.totalUsers ?? 0, icon: Users, grad: 'linear-gradient(135deg,#F59E0B,#F97316)' },
            { label: 'Total Teams', value: summary.totalTeams, icon: Users, grad: 'linear-gradient(135deg,#F97316,#DC2626)' },
            { label: 'Total Projects', value: summary.totalProjects, icon: BriefcaseBusiness, grad: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
            { label: 'Total Tasks', value: total, icon: TrendingUp, grad: 'linear-gradient(135deg,#EF4444,#DC2626)' },
            { label: 'Completed', value: done, icon: TrendingUp, grad: 'linear-gradient(135deg,#F97316,#DC2626)' },
            { label: 'In Progress', value: inProgress, icon: TrendingUp, grad: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
            { label: 'Pending', value: summary.pendingTasks, icon: TrendingUp, grad: 'linear-gradient(135deg,#F59E0B,#F97316)' },
          ] : [
            { label: 'Team Tasks', value: total, icon: TrendingUp, grad: 'linear-gradient(135deg,#F59E0B,#F97316)' },
            { label: 'Completed', value: done, icon: TrendingUp, grad: 'linear-gradient(135deg,#F97316,#DC2626)' },
            { label: 'In Progress', value: inProgress, icon: TrendingUp, grad: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
            { label: 'Pending', value: summary.pendingTasks, icon: TrendingUp, grad: 'linear-gradient(135deg,#EF4444,#DC2626)' },
            { label: 'My Tasks', value: summary.assignedTasks ?? 0, icon: TrendingUp, grad: 'linear-gradient(135deg,#F59E0B,#F97316)' },
            { label: 'My Teams', value: summary.totalTeams, icon: Users, grad: 'linear-gradient(135deg,#F97316,#DC2626)' },
            { label: 'Projects', value: summary.totalProjects, icon: BriefcaseBusiness, grad: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
          ]).map((s) => (
            <Tilt key={s.label} intensity={9}>
              <div
                className="rounded-2xl p-5 text-white shadow-lg hover:shadow-xl transition-shadow"
                style={{ background: s.grad }}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium uppercase tracking-wide opacity-90">{s.label}</p>
                  <s.icon className="h-4 w-4 opacity-80" />
                </div>
                <p className="mt-2 text-4xl font-extrabold">{s.value}</p>
              </div>
            </Tilt>
          ))}
        </div>

        <div className="mt-8 grid lg:grid-cols-2 gap-8">
          <div className="rounded-2xl bg-white/80 backdrop-blur border border-amber-100 p-7 shadow-md shadow-orange-500/5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-neutral-900">Completion</h2>
              <span
                className="text-2xl font-extrabold bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(90deg,#F59E0B,#DC2626)' }}
              >
                {completionRate}%
              </span>
            </div>
            <div className="mt-4 h-2.5 rounded-full bg-amber-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${completionRate}%`,
                  background: 'linear-gradient(90deg,#FBBF24,#F97316,#DC2626)',
                }}
              />
            </div>
            <div className="mt-6 space-y-2.5">
              {[
                { label: 'To Do', count: summary.pendingTasks, color: '#FBBF24' },
                { label: 'In Progress', count: inProgress, color: '#F97316' },
                { label: 'Review', count: tasks.filter((t) => t.status === 'review').length, color: '#EF4444' },
                { label: 'Done', count: done, color: '#DC2626' },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-3 text-sm">
                  <span className="w-24 text-neutral-500">{row.label}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-amber-50 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: total === 0 ? 0 : `${(row.count / total) * 100}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                  <span className="w-6 text-right font-semibold text-neutral-800">{row.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-8">
            <div className="rounded-2xl bg-white/80 backdrop-blur border border-amber-100 p-7 shadow-md shadow-red-500/5">
              <h2 className="font-bold text-neutral-900">Next up</h2>
              <ul className="mt-4 space-y-2.5">
                {nextTasks.length === 0 && <li className="text-sm text-neutral-400">Nothing pending.</li>}
                {nextTasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-2.5 text-sm text-neutral-700">
                    <span
                      className={`mt-1.5 h-2 w-2 rounded-full flex-shrink-0 ${
                        t.priority === 'high' ? 'bg-red-500' : t.priority === 'medium' ? 'bg-orange-500' : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      <span className="font-medium">{t.title}</span>
                      <span className="text-neutral-400"> · {t.priority}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => onNavigate('tasks')}
                className="mt-5 text-sm font-semibold text-red-600 hover:text-orange-600 transition-colors"
              >
                Open board →
              </button>
            </div>

            <div className="rounded-2xl bg-white/80 backdrop-blur border border-amber-100 p-7 shadow-md shadow-orange-500/5">
              <h2 className="font-bold text-neutral-900">Team Activity</h2>
              <ul className="mt-4 space-y-2.5">
                {activity.slice(0, 5).length === 0 && (
                  <li className="text-sm text-neutral-400">No activity yet.</li>
                )}
                {activity.slice(0, 5).map((a) => (
                  <li key={a.id} className="text-sm">
                    <span className="font-semibold text-neutral-900">{a.actor}</span>{' '}
                    <span className="text-neutral-500">{a.action}</span>{' '}
                    {a.target && <span className="font-medium text-red-600">"{a.target}"</span>}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => onNavigate('team')}
                className="mt-5 text-sm font-semibold text-red-600 hover:text-orange-600 transition-colors"
              >
                View team →
              </button>
            </div>

            <div className="rounded-2xl bg-white/80 backdrop-blur border border-amber-100 p-7 shadow-md shadow-orange-500/5">
              <h2 className="font-bold text-neutral-900">{isAdmin ? 'Workspace projects' : 'Your projects'}</h2>
              {projects.length === 0 ? (
                <p className="mt-4 text-sm text-neutral-400">No projects are available yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {projects.slice(0, 5).map((project) => (
                    <li key={project.id}>
                      <p className="text-sm font-semibold text-neutral-800">{project.name}</p>
                      <p className="text-xs text-neutral-500">{project.teamName || 'Team project'}</p>
                    </li>
                  ))}
                </ul>
              )}
              <button
                onClick={() => onNavigate('team')}
                className="mt-5 text-sm font-semibold text-red-600 hover:text-orange-600 transition-colors"
              >
                View projects and teams →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
