import { useState } from 'react';
import { Loader2, Plus, X, Users } from 'lucide-react';
import { createTeamMember } from '@/lib/api';
import { useData } from '@/lib/DataContext';
import { Tilt } from '@/components/Motion';

const palette = ['#F59E0B', '#F97316', '#DC2626', '#EF4444', '#FBBF24', '#B91C1C'];

export function TeamView() {
  const { members, tasks, refresh, addActivity, loading, error } = useData();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function addMember() {
    if (!name.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await createTeamMember({
        name: name.trim(),
        role: role.trim() || 'Member',
        color: palette[members.length % palette.length],
      });
      await addActivity('You', 'added team member', name.trim());
      setName('');
      setRole('');
      setShowForm(false);
      await refresh();
    } catch (error) {
      console.error('Could not add team member:', error);
      setActionError('Could not add the team member. Please try again.');
    } finally {
      setSaving(false);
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
          'radial-gradient(ellipse 60% 50% at 100% 0%, rgba(220,38,38,0.14), transparent 60%), radial-gradient(ellipse 60% 50% at 0% 100%, rgba(251,191,36,0.2), transparent 60%)',
      }}
    >
      <div className="max-w-6xl mx-auto px-6 py-14">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900 flex items-center gap-2">
              <Users className="h-6 w-6 text-orange-500" /> Team
            </h1>
            <p className="mt-1 text-sm text-neutral-500">The people behind the pulse.</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            <Plus className="h-4 w-4" /> Add Member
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

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {members.map((m) => {
            const openTasks = tasks.filter((t) => t.assignee === m.name && t.status !== 'done').length;
            return (
              <Tilt key={m.id} intensity={12}>
                <div className="rounded-2xl bg-white/85 backdrop-blur border border-amber-100 p-6 text-center shadow-lg shadow-orange-500/5 hover:shadow-xl hover:shadow-red-500/15 transition-shadow">
                  <div
                    className="mx-auto h-16 w-16 rounded-full flex items-center justify-center text-white text-xl font-extrabold shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, ${m.color}, #DC2626)`,
                      boxShadow: `0 10px 24px -6px ${m.color}80`,
                    }}
                  >
                    {m.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <h3 className="mt-4 font-bold text-neutral-900">{m.name}</h3>
                  <p className="text-xs text-neutral-500">{m.role}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-amber-50 py-2.5">
                      <p className="text-lg font-extrabold text-orange-600">{m.tasks_completed}</p>
                      <p className="text-[11px] text-neutral-500">done</p>
                    </div>
                    <div className="rounded-xl bg-red-50 py-2.5">
                      <p className="text-lg font-extrabold text-red-600">{openTasks}</p>
                      <p className="text-[11px] text-neutral-500">open</p>
                    </div>
                  </div>
                </div>
              </Tilt>
            );
          })}
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl p-8 border border-amber-100">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">Add member</h2>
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
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="w-full border-b-2 border-amber-200 focus:border-orange-500 pb-2 text-sm focus:outline-none placeholder:text-neutral-400"
                autoFocus
              />
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Role"
                className="w-full border-b-2 border-amber-200 focus:border-orange-500 pb-2 text-sm focus:outline-none placeholder:text-neutral-400"
              />
              <button
                onClick={addMember}
                disabled={!name.trim() || saving}
                className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : 'Add Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
