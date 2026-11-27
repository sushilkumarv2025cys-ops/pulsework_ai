import { Loader2, TrendingUp, Users } from 'lucide-react';
import { useData } from '@/lib/DataContext';
import type { Task } from '@/lib/supabase';
import { Tilt } from '@/components/Motion';

export function DashboardView({ onNavigate }: { onNavigate: (view: 'tasks' | 'team') => void }) {
  const { tasks, members, activity, loading, error } = useData();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-red-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="rounded-2xl bg-red-50 border border-red-200 px-6 py-5 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);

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
        <p className="mt-1 text-sm text-neutral-500">Everything at a glance.</p>

        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Total Tasks', value: total, icon: TrendingUp, grad: 'linear-gradient(135deg,#F59E0B,#F97316)' },
            { label: 'Completed', value: done, icon: TrendingUp, grad: 'linear-gradient(135deg,#F97316,#DC2626)' },
            { label: 'In Progress', value: inProgress, icon: TrendingUp, grad: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
            { label: 'Team', value: members.length, icon: Users, grad: 'linear-gradient(135deg,#EF4444,#DC2626)' },
          ].map((s) => (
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
                { label: 'To Do', count: tasks.filter((t) => t.status === 'todo').length, color: '#FBBF24' },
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
              <h2 className="font-bold text-neutral-900">Recent activity</h2>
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
          </div>
        </div>
      </div>
    </div>
  );
}
