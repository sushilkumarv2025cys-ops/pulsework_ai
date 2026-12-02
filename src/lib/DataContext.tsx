import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createActivity, fetchActivity, fetchTasks, fetchTeamMembers, type ActivityEntry, type Task, type TeamMember } from '@/lib/api';

export type View = 'home' | 'dashboard' | 'tasks' | 'team' | 'directory' | 'upload';

interface DataState {
  tasks: Task[];
  members: TeamMember[];
  activity: ActivityEntry[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addActivity: (actor: string, action: string, target: string) => Promise<void>;
}

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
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
  }

  async function addActivity(actor: string, action: string, target: string) {
    await createActivity({ actor, action, target });
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <DataContext.Provider value={{ tasks, members, activity, loading, error, refresh, addActivity }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
