import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import axios from 'axios';
import { Loader2, Plus, Pencil, Trash2, Users, BriefcaseBusiness, X } from 'lucide-react';
import {
  createWorkspaceProject,
  createWorkspaceTeam,
  deleteWorkspaceProject,
  deleteWorkspaceTeam,
  fetchRegisteredUsers,
  fetchWorkspaceProjects,
  fetchWorkspaceTeams,
  updateWorkspaceProject,
  updateWorkspaceTeam,
  type RegisteredUser,
  type WorkspaceProject,
  type WorkspaceTeam,
} from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useData } from '@/lib/DataContext';
import { useRealtime } from '@/lib/RealtimeContext';
import { Tilt } from '@/components/Motion';

type FormMode = 'team' | 'project' | null;
type TeamForm = { id: string | null; name: string; description: string; members: string[] };
type ProjectForm = { id: string | null; name: string; description: string; teamId: string; members: string[] };

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? fallback;
  return fallback;
}

function selectedIds(event: ChangeEvent<HTMLSelectElement>) {
  return Array.from(event.target.selectedOptions, (option) => option.value);
}

export function TeamView() {
  const { isAdmin } = useAuth();
  const { members: legacyMembers, tasks, loading, error: workspaceError } = useData();
  const { socket } = useRealtime();
  const [teams, setTeams] = useState<WorkspaceTeam[]>([]);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [accounts, setAccounts] = useState<RegisteredUser[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<FormMode>(null);
  const [teamForm, setTeamForm] = useState<TeamForm>({ id: null, name: '', description: '', members: [] });
  const [projectForm, setProjectForm] = useState<ProjectForm>({ id: null, name: '', description: '', teamId: '', members: [] });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setPageLoading(true);
    setError(null);
    try {
      const [nextTeams, nextProjects, nextAccounts] = await Promise.all([
        fetchWorkspaceTeams(),
        fetchWorkspaceProjects(),
        isAdmin ? fetchRegisteredUsers() : Promise.resolve([]),
      ]);
      setTeams(nextTeams);
      setProjects(nextProjects);
      setAccounts(nextAccounts);
    } catch (cause) {
      console.error('Could not load teams and projects:', cause);
      setError(getErrorMessage(cause, 'Could not load teams and projects.'));
    } finally {
      setPageLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    socket.on('team_membership_updated', load);
    socket.on('team_deleted', load);
    return () => {
      socket.off('team_membership_updated', load);
      socket.off('team_deleted', load);
    };
  }, [socket, load]);

  function openTeamForm(team?: WorkspaceTeam) {
    setTeamForm(team
      ? { id: team.id, name: team.name, description: team.description, members: team.members.map((member) => member.id) }
      : { id: null, name: '', description: '', members: [] });
    setMode('team');
    setError(null);
  }

  function openProjectForm(project?: WorkspaceProject) {
    setProjectForm(project
      ? { id: project.id, name: project.name, description: project.description, teamId: project.teamId, members: project.members.map((member) => member.id) }
      : { id: null, name: '', description: '', teamId: teams[0]?.id ?? '', members: teams[0]?.members.map((member) => member.id) ?? [] });
    setMode('project');
    setError(null);
  }

  async function saveTeam(event: FormEvent) {
    event.preventDefault();
    if (!teamForm.name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const input = { name: teamForm.name.trim(), description: teamForm.description.trim(), members: teamForm.members };
      if (teamForm.id) await updateWorkspaceTeam(teamForm.id, input);
      else await createWorkspaceTeam(input);
      setMode(null);
      await load();
    } catch (cause) {
      console.error('Could not save team:', cause);
      setError(getErrorMessage(cause, 'Could not save this team.'));
    } finally {
      setSaving(false);
    }
  }

  async function saveProject(event: FormEvent) {
    event.preventDefault();
    if (!projectForm.name.trim() || !projectForm.teamId) return;
    setSaving(true);
    setError(null);
    try {
      const input = {
        name: projectForm.name.trim(),
        description: projectForm.description.trim(),
        teamId: projectForm.teamId,
        members: projectForm.members,
      };
      if (projectForm.id) await updateWorkspaceProject(projectForm.id, input);
      else await createWorkspaceProject(input);
      setMode(null);
      await load();
    } catch (cause) {
      console.error('Could not save project:', cause);
      setError(getErrorMessage(cause, 'Could not save this project.'));
    } finally {
      setSaving(false);
    }
  }

  async function removeTeam(team: WorkspaceTeam) {
    if (!window.confirm(`Delete team "${team.name}"?`)) return;
    setError(null);
    try {
      await deleteWorkspaceTeam(team.id);
      await load();
    } catch (cause) {
      console.error('Could not delete team:', cause);
      setError(getErrorMessage(cause, 'Could not delete this team.'));
    }
  }

  async function removeProject(project: WorkspaceProject) {
    if (!window.confirm(`Delete project "${project.name}"?`)) return;
    setError(null);
    try {
      await deleteWorkspaceProject(project.id);
      await load();
    } catch (cause) {
      console.error('Could not delete project:', cause);
      setError(getErrorMessage(cause, 'Could not delete this project.'));
    }
  }

  if (pageLoading || loading) {
    return <div className="min-h-[60vh] flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-red-500" /></div>;
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[radial-gradient(ellipse_60%_50%_at_100%_0%,rgba(220,38,38,0.12),transparent_60%),radial-gradient(ellipse_60%_50%_at_0%_100%,rgba(251,191,36,0.18),transparent_60%)]">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-extrabold text-neutral-900"><Users className="h-6 w-6 text-orange-500" /> Team</h1>
            <p className="mt-1 text-sm text-neutral-500">Teams, projects, and the people behind the pulse.</p>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <button onClick={() => openTeamForm()} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white" style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}>
                <Plus className="h-4 w-4" /> Create Team
              </button>
              <button onClick={() => openProjectForm()} disabled={!teams.length} className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
                <Plus className="h-4 w-4" /> Create Project
              </button>
            </div>
          )}
        </div>

        {(error || workspaceError) && (
          <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error || workspaceError}</div>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold text-neutral-900">Teams</h2>
          {teams.length === 0 ? (
            <p className="mt-4 rounded-xl border border-amber-100 bg-white p-5 text-sm text-neutral-500">
              {isAdmin ? 'No teams yet. Create a team and add registered users.' : 'You are not a member of any team yet.'}
            </p>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((team) => (
                <article key={team.id} className="rounded-2xl border border-amber-100 bg-white/90 p-5 shadow-lg shadow-orange-500/5">
                  <div className="flex items-start justify-between gap-3">
                    <div><h3 className="font-bold text-neutral-900">{team.name}</h3><p className="mt-1 text-sm text-neutral-500">{team.description || 'No description'}</p></div>
                    {isAdmin && <div className="flex gap-1">
                      <button onClick={() => openTeamForm(team)} aria-label={`Edit ${team.name}`} className="rounded p-1 text-neutral-400 hover:text-orange-600"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => void removeTeam(team)} aria-label={`Delete ${team.name}`} className="rounded p-1 text-neutral-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>}
                  </div>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-orange-600">{team.members.length} members</p>
                  <ul className="mt-2 space-y-2">
                    {team.members.map((member) => <li key={member.id} className="flex justify-between gap-2 text-sm"><span className="font-medium text-neutral-700">{member.name || member.email}</span><span className="text-neutral-400">{member.email}</span></li>)}
                  </ul>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-xl font-bold text-neutral-900"><BriefcaseBusiness className="h-5 w-5 text-orange-500" /> Projects</h2>
          {projects.length === 0 ? (
            <p className="mt-4 rounded-xl border border-amber-100 bg-white p-5 text-sm text-neutral-500">
              {isAdmin ? 'No projects yet. Create a project inside a team.' : 'No projects are available for your teams yet.'}
            </p>
          ) : (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => (
                <article key={project.id} className="rounded-2xl border border-amber-100 bg-white/90 p-5 shadow-lg shadow-red-500/5">
                  <div className="flex items-start justify-between gap-3">
                    <div><h3 className="font-bold text-neutral-900">{project.name}</h3><p className="mt-1 text-xs font-semibold text-orange-600">{project.teamName || teams.find((team) => team.id === project.teamId)?.name}</p></div>
                    {isAdmin && <div className="flex gap-1">
                      <button onClick={() => openProjectForm(project)} aria-label={`Edit ${project.name}`} className="rounded p-1 text-neutral-400 hover:text-orange-600"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => void removeProject(project)} aria-label={`Delete ${project.name}`} className="rounded p-1 text-neutral-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>}
                  </div>
                  <p className="mt-2 text-sm text-neutral-500">{project.description || 'No description'}</p>
                  <p className="mt-4 text-xs text-neutral-500">{project.members.length} project members</p>
                </article>
              ))}
            </div>
          )}
        </section>

        {legacyMembers.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xl font-bold text-neutral-900">Team roster</h2>
            <p className="mt-1 text-sm text-neutral-500">Existing roster entries are kept alongside registered teams.</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {legacyMembers.map((member) => {
                const openTasks = tasks.filter((task) => task.assignee === member.name && task.status !== 'done').length;
                return (
                  <Tilt key={member.id} intensity={8}>
                    <article className="rounded-2xl border border-amber-100 bg-white p-5 text-center shadow-lg shadow-orange-500/5">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white" style={{ background: `linear-gradient(135deg,${member.color},#DC2626)` }}>
                        {member.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <h3 className="mt-3 font-bold text-neutral-900">{member.name}</h3>
                      <p className="text-xs text-neutral-500">{member.role}</p>
                      <p className="mt-3 text-xs text-neutral-500">{member.tasks_completed} completed · {openTasks} open</p>
                    </article>
                  </Tilt>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {mode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <button className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={() => setMode(null)} aria-label="Close form" />
          <form onSubmit={mode === 'team' ? saveTeam : saveProject} className="relative max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-amber-100 bg-white p-7 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">{mode === 'team' ? teamForm.id ? 'Edit Team' : 'Create Team' : projectForm.id ? 'Edit Project' : 'Create Project'}</h2>
              <button type="button" onClick={() => setMode(null)} className="text-neutral-400 hover:text-red-500"><X className="h-4 w-4" /></button>
            </div>
            <input required maxLength={120} value={mode === 'team' ? teamForm.name : projectForm.name} onChange={(event) => mode === 'team' ? setTeamForm({ ...teamForm, name: event.target.value }) : setProjectForm({ ...projectForm, name: event.target.value })} placeholder={mode === 'team' ? 'Team name' : 'Project name'} className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
            <textarea maxLength={2000} value={mode === 'team' ? teamForm.description : projectForm.description} onChange={(event) => mode === 'team' ? setTeamForm({ ...teamForm, description: event.target.value }) : setProjectForm({ ...projectForm, description: event.target.value })} placeholder="Description" rows={3} className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
            {mode === 'project' && (
              <label className="block text-sm text-neutral-600">Team
                <select required value={projectForm.teamId} onChange={(event) => {
                  const team = teams.find((entry) => entry.id === event.target.value);
                  setProjectForm({ ...projectForm, teamId: event.target.value, members: team?.members.map((member) => member.id) ?? [] });
                }} className="mt-1 w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm">
                  {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </label>
            )}
            <label className="block text-sm text-neutral-600">{mode === 'team' ? 'Team members' : 'Project members'} (Ctrl/Cmd-click to select)
              <select multiple value={mode === 'team' ? teamForm.members : projectForm.members} onChange={(event) => mode === 'team' ? setTeamForm({ ...teamForm, members: selectedIds(event) }) : setProjectForm({ ...projectForm, members: selectedIds(event) })} className="mt-1 h-32 w-full rounded-xl border border-amber-200 px-3 py-2 text-sm">
                {(mode === 'team' ? accounts : teams.find((team) => team.id === projectForm.teamId)?.members ?? []).map((account) => <option key={account.id} value={account.id}>{account.name || account.email} · {account.email}</option>)}
              </select>
            </label>
            <button type="submit" disabled={saving} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}>
              {saving ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : mode === 'team' ? 'Save Team' : 'Save Project'}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
