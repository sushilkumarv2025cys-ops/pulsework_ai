import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { fetchActivity, fetchTasks, fetchTeamMembers, type ActivityEntry, type Task, type TeamMember } from '@/lib/api';
import { useRealtime } from '@/lib/RealtimeContext';

export type View = 'home' | 'dashboard' | 'tasks' | 'team' | 'directory' | 'upload' | 'audit';

interface DataState {
  tasks: Task[];
  members: TeamMember[];
  activity: ActivityEntry[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { socket } = useRealtime();

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextTasks, nextMembers, nextActivity] = await Promise.all([
        fetchTasks(),
        fetchTeamMembers(),
        fetchActivity(),
      ]);
      setTasks(nextTasks);
      setMembers(nextMembers);
      setActivity(nextActivity);
      setError(null);
    } catch (error) {
      console.error('Could not load workspace data:', error);
      setError('Could not load workspace data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!socket) return;
    const upsertTask = ({ task }: { task: Task }) => {
      setTasks((current) => {
        const index = current.findIndex((entry) => entry.id === task.id);
        if (index < 0) return [task, ...current];
        const next = [...current];
        next[index] = task;
        return next;
      });
    };
    const removeTask = ({ taskId }: { taskId: string }) => {
      setTasks((current) => current.filter((task) => task.id !== taskId));
    };
    const addTeamActivity = (entry: ActivityEntry) => {
      setActivity((current) => [
        entry,
        ...current.filter((activity) => activity.id !== entry.id),
      ].slice(0, 20));
    };
    const refreshTeamData = () => {
      void refresh();
    };

    socket.on('task_created', upsertTask);
    socket.on('task_assigned', upsertTask);
    socket.on('task_updated', upsertTask);
    socket.on('task_status_changed', upsertTask);
    socket.on('task_deleted', removeTask);
    socket.on('task_removed', removeTask);
    socket.on('team_activity', addTeamActivity);
    socket.on('team_membership_updated', refreshTeamData);
    socket.on('team_deleted', refreshTeamData);
    socket.on('connect', refreshTeamData);
    return () => {
      socket.off('task_created', upsertTask);
      socket.off('task_assigned', upsertTask);
      socket.off('task_updated', upsertTask);
      socket.off('task_status_changed', upsertTask);
      socket.off('task_deleted', removeTask);
      socket.off('task_removed', removeTask);
      socket.off('team_activity', addTeamActivity);
      socket.off('team_membership_updated', refreshTeamData);
      socket.off('team_deleted', refreshTeamData);
      socket.off('connect', refreshTeamData);
    };
  }, [socket, refresh]);

  return (
    <DataContext.Provider value={{ tasks, members, activity, loading, error, refresh }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
