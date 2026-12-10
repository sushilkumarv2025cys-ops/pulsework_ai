import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getAuthToken, type ActivityEntry, type NotificationItem, type Task, type TaskComment } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';

interface TaskEvent {
  task: Task;
  taskId: string;
  teamId: string | null;
  changedFields?: string[];
}

interface TaskDeletedEvent {
  taskId: string;
  teamId: string | null;
}

interface CommentEvent {
  taskId: string;
  teamId: string | null;
  comment: TaskComment;
}

interface CommentDeletedEvent {
  taskId: string;
  commentId: string;
}

interface RoomAck {
  ok: boolean;
  error?: string;
}

interface ServerEvents {
  task_created: (event: TaskEvent) => void;
  task_assigned: (event: TaskEvent) => void;
  task_updated: (event: TaskEvent) => void;
  task_status_changed: (event: TaskEvent) => void;
  task_deleted: (event: TaskDeletedEvent) => void;
  task_removed: (event: TaskDeletedEvent) => void;
  team_activity: (activity: ActivityEntry) => void;
  team_membership_updated: (event: { teamId: string; name: string; memberIds: string[] }) => void;
  team_deleted: (event: { teamId: string }) => void;
  new_notification: (notification: NotificationItem) => void;
  new_comment: (event: CommentEvent) => void;
  comment_deleted: (event: CommentDeletedEvent) => void;
}

interface ClientEvents {
  join_team: (input: { teamId: string }, acknowledge: (result: RoomAck) => void) => void;
  leave_team: (input: { teamId: string }, acknowledge: (result: RoomAck) => void) => void;
  join_task: (input: { taskId: string }, acknowledge: (result: RoomAck) => void) => void;
  leave_task: (input: { taskId: string }, acknowledge: (result: RoomAck) => void) => void;
  send_comment: (
    input: { taskId: string; text: string },
    acknowledge: (result: { ok: boolean; error?: string; comment?: TaskComment }) => void
  ) => void;
}

export type RealtimeSocket = Socket<ServerEvents, ClientEvents>;

interface RealtimeState {
  socket: RealtimeSocket | null;
  connected: boolean;
}

const RealtimeContext = createContext<RealtimeState>({ socket: null, connected: false });

function resolveSocketUrl(): string {
  const explicit = import.meta.env.VITE_SOCKET_URL?.trim();
  if (explicit) return explicit;

  const apiUrl = import.meta.env.VITE_API_URL?.trim();
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    return apiUrl.replace(/\/api\/?$/i, '');
  }

  return window.location.origin;
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [socket, setSocket] = useState<RealtimeSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const userId = session?.id;

  useEffect(() => {
    if (!userId) return;
    const token = getAuthToken();
    const connection = io(
      resolveSocketUrl(),
      {
        withCredentials: true,
        autoConnect: false,
        auth: token ? { token } : undefined,
      }
    ) as RealtimeSocket;
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onConnectError = (error: Error) => {
      setConnected(false);
      console.error('Realtime connection failed:', error.message);
    };

    connection.on('connect', onConnect);
    connection.on('disconnect', onDisconnect);
    connection.on('connect_error', onConnectError);
    setSocket(connection);
    connection.connect();

    return () => {
      connection.off('connect', onConnect);
      connection.off('disconnect', onDisconnect);
      connection.off('connect_error', onConnectError);
      connection.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  return (
    <RealtimeContext.Provider value={{ socket, connected }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime(): RealtimeState {
  return useContext(RealtimeContext);
}
