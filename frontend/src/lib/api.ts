import axios from 'axios';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: string;
  assigneeUserId?: string | null;
  assigneeUserName?: string;
  assigneeUserEmail?: string;
  projectId?: string | null;
  due_date: string | null;
  completed: boolean;
  created_at: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  color: string;
  tasks_completed: number;
  active: boolean;
  createdBy?: string | null;
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  created_at: string;
  teamId?: string | null;
  taskId?: string | null;
}

export interface NotificationItem {
  id: string;
  type:
    | 'task_assigned'
    | 'task_details_updated'
    | 'task_status_changed'
    | 'deadline_approaching'
    | 'new_comment'
    | 'team_member_added';
  message: string;
  taskId: string | null;
  teamId: string | null;
  actorUserId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: 'user' | 'admin';
  action: string;
  entityType: string;
  entityId: string;
  target: string;
  changedFields: string[];
  createdAt: string;
}

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: { name: string };
  createdBy?: string | null;
}

export interface TaskAssignee {
  id: string;
  email: string;
  name?: string;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  role?: 'user' | 'admin';
}

export interface AccountInput {
  name: string;
  email: string;
  role: 'user' | 'admin';
  password?: string;
}

export interface WorkspaceTeam {
  id: string;
  name: string;
  description: string;
  members: RegisteredUser[];
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  teamId: string;
  teamName: string;
  members: RegisteredUser[];
}

export interface DashboardSummary {
  totalUsers?: number;
  assignedTasks?: number;
  totalTeams: number;
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  progress: number;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorName: string;
  authorEmail: string;
  text: string;
  createdAt: string;
}

export interface NewApiUser {
  name: string;
  email: string;
  phone: string;
  company: string;
}

export interface AssistantMessage {
  role: 'user' | 'model';
  content: string;
}

interface MongoRecord {
  id?: string;
  _id?: string;
}

type MongoResponse<T> = Omit<T, 'id'> & MongoRecord;

const AUTH_TOKEN_KEY = 'pulsework_session_token';

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

function resolveApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_URL?.trim();
  if (!raw) return '/api';
  const normalized = raw.replace(/\/+$/, '');
  return /\/api$/i.test(normalized) ? normalized : `${normalized}/api`;
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 30000,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function sendAssistantMessage(messages: AssistantMessage[]): Promise<string> {
  const { data } = await api.post<{ reply: string }>('/ai/chat', { messages }, { timeout: 60000 });
  return data.reply;
}

function withId<T extends MongoRecord>(record: T): T & { id: string } {
  const id = record.id ?? record._id;
  if (!id) throw new Error('API response is missing a record ID');
  return { ...record, id };
}

export async function fetchTasks(): Promise<Task[]> {
  const { data } = await api.get<MongoResponse<Task>[]>('/tasks');
  return data.map(withId);
}

export async function fetchTaskAssignees(): Promise<TaskAssignee[]> {
  const { data } = await api.get<TaskAssignee[]>('/auth/users');
  return data;
}

export async function fetchRegisteredUsers(): Promise<RegisteredUser[]> {
  const { data } = await api.get<MongoResponse<RegisteredUser>[]>('/users');
  return data.map(withId);
}

export async function createRegisteredUser(user: AccountInput & { password: string }): Promise<RegisteredUser> {
  const { data } = await api.post<MongoResponse<RegisteredUser>>('/users', user);
  return withId(data);
}

export async function updateRegisteredUser(id: string, updates: Partial<AccountInput>): Promise<RegisteredUser> {
  const { data } = await api.patch<MongoResponse<RegisteredUser>>(`/users/${id}`, updates);
  return withId(data);
}

export async function deleteRegisteredUser(id: string): Promise<void> {
  await api.delete(`/users/${id}`);
}

export async function fetchWorkspaceTeams(): Promise<WorkspaceTeam[]> {
  const { data } = await api.get<MongoResponse<WorkspaceTeam>[]>('/teams');
  return data.map((team) => ({
    ...withId(team),
    members: (team.members ?? []).map(withId),
  }));
}

export async function createWorkspaceTeam(input: Pick<WorkspaceTeam, 'name' | 'description'> & { members: string[] }): Promise<WorkspaceTeam> {
  const { data } = await api.post<MongoResponse<WorkspaceTeam>>('/teams', input);
  return {
    ...withId(data),
    members: (data.members ?? []).map(withId),
  };
}

export async function updateWorkspaceTeam(
  id: string,
  updates: Partial<Pick<WorkspaceTeam, 'name' | 'description'>> & { members?: string[] }
): Promise<WorkspaceTeam> {
  const { data } = await api.patch<MongoResponse<WorkspaceTeam>>(`/teams/${id}`, updates);
  return {
    ...withId(data),
    members: (data.members ?? []).map(withId),
  };
}

export async function deleteWorkspaceTeam(id: string): Promise<void> {
  await api.delete(`/teams/${id}`);
}

export async function fetchWorkspaceProjects(): Promise<WorkspaceProject[]> {
  const { data } = await api.get<Array<
    Omit<MongoResponse<WorkspaceProject>, 'teamId'> & {
      teamId: string | { _id?: string; id?: string; name: string };
    }
  >>('/projects');
  return data.map((project) => {
    const teamId = typeof project.teamId === 'string'
      ? project.teamId
      : project.teamId.id ?? project.teamId._id ?? '';
    const teamName = typeof project.teamId === 'string' ? '' : project.teamId.name;
    return {
      ...withId(project),
      teamId,
      teamName,
      members: (project.members ?? []).map(withId),
    };
  });
}

export async function createWorkspaceProject(
  input: Pick<WorkspaceProject, 'name' | 'description'> & { teamId: string; members?: string[] }
): Promise<WorkspaceProject> {
  const { data } = await api.post<MongoResponse<WorkspaceProject>>('/projects', input);
  const team = data.teamId as unknown as { id?: string; _id?: string; name?: string } | string;
  return {
    ...withId(data),
    teamId: typeof team === 'string' ? team : team.id ?? team._id ?? '',
    teamName: typeof team === 'string' ? '' : team.name ?? '',
    members: (data.members ?? []).map(withId),
  };
}

export async function updateWorkspaceProject(
  id: string,
  updates: Partial<Pick<WorkspaceProject, 'name' | 'description'>> & { teamId?: string; members?: string[] }
): Promise<WorkspaceProject> {
  const { data } = await api.patch<MongoResponse<WorkspaceProject>>(`/projects/${id}`, updates);
  const team = data.teamId as unknown as { id?: string; _id?: string; name?: string } | string;
  return {
    ...withId(data),
    teamId: typeof team === 'string' ? team : team.id ?? team._id ?? '',
    teamName: typeof team === 'string' ? '' : team.name ?? '',
    members: (data.members ?? []).map(withId),
  };
}

export async function deleteWorkspaceProject(id: string): Promise<void> {
  await api.delete(`/projects/${id}`);
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>('/dashboard/summary');
  return data;
}

export async function fetchTaskComments(taskId: string): Promise<TaskComment[]> {
  const { data } = await api.get<MongoResponse<TaskComment>[]>(`/tasks/${taskId}/comments`);
  return data.map(withId);
}

export async function addTaskComment(taskId: string, text: string): Promise<TaskComment> {
  const { data } = await api.post<MongoResponse<TaskComment>>(`/tasks/${taskId}/comments`, { text });
  return withId(data);
}

export async function deleteTaskComment(taskId: string, commentId: string): Promise<void> {
  await api.delete(`/tasks/${taskId}/comments/${commentId}`);
}

export async function createTask(task: Partial<Task>): Promise<Task> {
  const { data } = await api.post<MongoResponse<Task>>('/tasks', task);
  return withId(data);
}

export async function updateTask(id: string, updates: Partial<Task>): Promise<Task> {
  const { data } = await api.patch<MongoResponse<Task>>(`/tasks/${id}`, updates);
  return withId(data);
}

export async function deleteTask(id: string): Promise<void> {
  await api.delete(`/tasks/${id}`);
}

export async function fetchTeamMembers(): Promise<TeamMember[]> {
  const { data } = await api.get<MongoResponse<TeamMember>[]>('/team');
  return data.map(withId);
}

export async function createTeamMember(member: Omit<TeamMember, 'id' | 'tasks_completed' | 'active'>): Promise<TeamMember> {
  const { data } = await api.post<MongoResponse<TeamMember>>('/team', member);
  return withId(data);
}

export async function updateTeamMember(
  id: string,
  updates: Pick<TeamMember, 'name' | 'role'>
): Promise<TeamMember> {
  const { data } = await api.patch<MongoResponse<TeamMember>>(`/team/${id}`, updates);
  return withId(data);
}

export async function deleteTeamMember(id: string): Promise<void> {
  await api.delete(`/team/${id}`);
}

export async function fetchActivity(): Promise<ActivityEntry[]> {
  const { data } = await api.get<MongoResponse<ActivityEntry>[]>('/activity');
  return data.map(withId);
}

export async function fetchNotifications(): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
  const { data } = await api.get<{
    notifications: MongoResponse<NotificationItem>[];
    unreadCount: number;
  }>('/notifications');
  return {
    notifications: data.notifications.map(withId),
    unreadCount: data.unreadCount,
  };
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  const { data } = await api.patch<MongoResponse<NotificationItem>>(`/notifications/${id}/read`);
  return withId(data);
}

export async function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  const { data } = await api.patch<{ updatedCount: number }>('/notifications/read-all');
  return data;
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  const { data } = await api.get<MongoResponse<AuditLogEntry>[]>('/audit-logs');
  return data.map(withId);
}

export async function createActivity(
  entry: Pick<ActivityEntry, 'actor' | 'action' | 'target'>
): Promise<ActivityEntry> {
  const { data } = await api.post<MongoResponse<ActivityEntry>>('/activity', entry);
  return withId(data);
}

export async function fetchUsers(): Promise<ApiUser[]> {
  const { data } = await api.get<MongoResponse<EmployeeRecord>[]>('/employees');
  return data.map(toApiUser);
}

export async function createUser(employee: NewApiUser): Promise<ApiUser> {
  const { data } = await api.post<MongoResponse<EmployeeRecord>>('/employees', employee);
  return toApiUser(data);
}

export async function updateUser(id: string, employee: NewApiUser): Promise<ApiUser> {
  const { data } = await api.put<MongoResponse<EmployeeRecord>>(`/employees/${id}`, employee);
  return toApiUser(data);
}

export async function deleteUser(id: string): Promise<void> {
  await api.delete(`/employees/${id}`);
}

interface EmployeeRecord {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  createdBy?: string | null;
}

function toApiUser(record: MongoRecord & EmployeeRecord): ApiUser {
  const employee = withId(record);
  return {
    id: employee.id,
    name: employee.name,
    email: employee.email,
    phone: employee.phone ?? '',
    company: { name: employee.company ?? '' },
    createdBy: employee.createdBy ?? null,
  };
}
