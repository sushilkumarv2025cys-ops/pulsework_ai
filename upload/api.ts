import { api } from '@/lib/api';

export interface UploadedFile {
  id: string;
  originalName: string;
  mimetype: string;
  size: number;
  createdAt: string;
  taskId: string | null;
  ownerId: string | null;
  ownerEmail: string;
}

export async function fetchUploads(): Promise<UploadedFile[]> {
  const { data } = await api.get<UploadedFile[]>('/uploads');
  return data;
}

export async function uploadFiles(
  files: File[],
  onProgress?: (progress: number) => void,
  taskId?: string
): Promise<UploadedFile[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  if (taskId) formData.append('taskId', taskId);
  const { data } = await api.post<UploadedFile[]>('/uploads', formData, {
    timeout: 120_000,
    onUploadProgress: (event) => {
      if (event.total) onProgress?.(Math.round((event.loaded * 100) / event.total));
    },
  });
  return data;
}

export async function downloadUpload(id: string): Promise<Blob> {
  const { data } = await api.get<Blob>(`/uploads/${id}/download`, { responseType: 'blob' });
  return data;
}

export async function deleteUpload(id: string): Promise<void> {
  await api.delete(`/uploads/${id}`);
}
