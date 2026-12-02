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
}

export interface ActivityEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  created_at: string;
}

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: { name: string };
}

export interface NewApiUser {
  name: string;
  email: string;
  phone: string;
  company: string;
}

export interface UploadedFile {
  id: string;
  originalName: string;
  mimetype: string;
  size: number;
  createdAt: string;
}

interface MongoRecord {
  id?: string;
  _id?: string;
}

type MongoResponse<T> = Omit<T, 'id'> & MongoRecord;

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
  withCredentials: true,
});

function withId<T extends MongoRecord>(record: T): T & { id: string } {
  const id = record.id ?? record._id;
  if (!id) throw new Error('API response is missing a record ID');
  return { ...record, id };
}

export async function fetchTasks(): Promise<Task[]> {
  const { data } = await api.get<MongoResponse<Task>[]>('/tasks');
  return data.map(withId);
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

export async function fetchActivity(): Promise<ActivityEntry[]> {
  const { data } = await api.get<MongoResponse<ActivityEntry>[]>('/activity');
  return data.map(withId);
}

export async function createActivity(
  entry: Pick<ActivityEntry, 'actor' | 'action' | 'target'>
): Promise<ActivityEntry> {
  const { data } = await api.post<MongoResponse<ActivityEntry>>('/activity', entry);
  return withId(data);
}

export async function fetchUsers(): Promise<ApiUser[]> {
  const { data } = await api.get<MongoResponse<{ name: string; email: string; phone: string; company: string }>[]>('/employees');
  return data.map(toApiUser);
}

export async function createUser(employee: NewApiUser): Promise<ApiUser> {
  const { data } = await api.post<MongoResponse<{ name: string; email: string; phone: string; company: string }>>('/employees', employee);
  return toApiUser(data);
}

export async function fetchUploads(): Promise<UploadedFile[]> {
  const { data } = await api.get<MongoResponse<UploadedFile>[]>('/uploads');
  return data.map(withId);
}

export async function uploadFiles(
  files: File[],
  onProgress?: (progress: number) => void
): Promise<UploadedFile[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  const { data } = await api.post<MongoResponse<UploadedFile>[]>('/uploads', formData, {
    onUploadProgress: (event) => {
      if (event.total) onProgress?.(Math.round((event.loaded * 100) / event.total));
    },
  });
  return data.map(withId);
}

export async function downloadUpload(id: string): Promise<Blob> {
  const { data } = await api.get<Blob>(`/uploads/${id}/download`, { responseType: 'blob' });
  return data;
}

export async function deleteUpload(id: string): Promise<void> {
  await api.delete(`/uploads/${id}`);
}

function toApiUser(record: MongoRecord & { name: string; email: string; phone?: string; company?: string }): ApiUser {
  const employee = withId(record);
  return {
    id: employee.id,
    name: employee.name,
    email: employee.email,
    phone: employee.phone ?? '',
    company: { name: employee.company ?? '' },
  };
}
