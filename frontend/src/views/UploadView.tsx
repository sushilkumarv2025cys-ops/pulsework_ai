import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Download, FileText, Loader2, Trash2, UploadCloud, X } from 'lucide-react';
import { deleteUpload, downloadUpload, fetchUploads, uploadFiles, type UploadedFile } from '@/lib/uploadApi';
import { useAuth } from '@/lib/AuthContext';
import { useData } from '@/lib/DataContext';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 5;

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    if (error.response?.data?.error) return error.response.data.error;
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return 'The upload timed out. Check your connection and try again.';
    }
    if (!error.response) return 'Could not reach the server. Check that the backend is running and try again.';
  }
  return fallback;
}

export function UploadView() {
  const { isAdmin, session } = useAuth();
  const { tasks } = useData();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taskId, setTaskId] = useState('');

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      setFiles(await fetchUploads());
      setError(null);
    } catch (loadError) {
      console.error('Failed to load uploaded files:', loadError);
      setError(getErrorMessage(loadError, 'Could not load your files. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  function addFiles(incoming: FileList | File[]) {
    const additions = Array.from(incoming);
    const tooLarge = additions.filter((file) => file.size > MAX_FILE_SIZE);
    const valid = additions.filter((file) => file.size <= MAX_FILE_SIZE);

    setError(
      tooLarge.length
        ? `${tooLarge.map((file) => file.name).join(', ')} exceed the 10 MB per-file limit.`
        : null
    );
    setSelectedFiles((current) => [...current, ...valid].slice(0, MAX_FILES));
    if (selectedFiles.length + valid.length > MAX_FILES) {
      setError(`You can upload up to ${MAX_FILES} files at a time.`);
    }
  }

  async function handleUpload() {
    if (!selectedFiles.length) return;
    setUploading(true);
    setProgress(0);
    setError(null);
    try {
      await uploadFiles(selectedFiles, setProgress, taskId || undefined);
      setSelectedFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      await loadFiles();
    } catch (uploadError) {
      console.error('Failed to upload files:', uploadError);
      setError(getErrorMessage(uploadError, 'Upload failed. Please try again.'));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(file: UploadedFile) {
    setBusyFileId(file.id);
    setError(null);
    try {
      const blob = await downloadUpload(file.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.originalName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (downloadError) {
      console.error('Failed to download file:', downloadError);
      setError(getErrorMessage(downloadError, `Could not download ${file.originalName}.`));
    } finally {
      setBusyFileId(null);
    }
  }

  async function handleDelete(file: UploadedFile) {
    if (!window.confirm(`Delete "${file.originalName}"? This cannot be undone.`)) return;
    setBusyFileId(file.id);
    setError(null);
    try {
      await deleteUpload(file.id);
      setFiles((current) => current.filter((entry) => entry.id !== file.id));
    } catch (deleteError) {
      console.error('Failed to delete uploaded file:', deleteError);
      setError(getErrorMessage(deleteError, `Could not delete ${file.originalName}.`));
    } finally {
      setBusyFileId(null);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-6 py-14">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-orange-600">Workspace files</p>
        <h1 className="mt-2 text-3xl font-extrabold text-neutral-900">Upload files</h1>
        <p className="mt-2 text-sm text-neutral-500">
          {isAdmin
            ? 'Upload files, view all workspace files, and remove files when needed.'
            : 'Upload private files or attach files to one of your assigned tasks.'} Maximum 10 MB per file, up to 5 files at a time.
        </p>
      </div>

      <label className="mt-5 block text-sm font-medium text-neutral-700">
        Attach to task (optional)
        <select
          value={taskId}
          onChange={(event) => setTaskId(event.target.value)}
          className="mt-1.5 w-full rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
        >
          <option value="">Private file, not attached to a task</option>
          {tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>
      </label>

      <section className="mt-8 rounded-2xl border border-dashed border-orange-200 bg-white p-6 shadow-lg shadow-orange-500/5 sm:p-10">
        <input
          ref={inputRef}
          type="file"
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
          }}
          aria-label="Choose files to upload"
        />
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`flex min-h-48 flex-col items-center justify-center rounded-xl px-5 py-8 text-center transition-colors ${
            dragging ? 'bg-orange-50' : 'bg-amber-50/60'
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
            <UploadCloud className="h-7 w-7" />
          </div>
          <p className="mt-4 font-semibold text-neutral-800">Drag and drop files here</p>
          <p className="mt-1 text-sm text-neutral-500">or choose files from your device</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            Browse files
          </button>
        </div>

        {selectedFiles.length > 0 && (
          <div className="mt-5 space-y-2">
            {selectedFiles.map((file, index) => (
              <div key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center gap-3 rounded-xl border border-amber-100 px-4 py-3">
                <FileText className="h-5 w-5 shrink-0 text-orange-500" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-800">{file.name}</span>
                <span className="text-xs text-neutral-500">{formatFileSize(file.size)}</span>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setSelectedFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                  className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-40"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 pt-2">
              {uploading ? (
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-orange-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
              ) : <span className="text-xs text-neutral-500">{selectedFiles.length} selected</span>}
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleUpload()}
                className="rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {uploading ? `Uploading ${progress}%` : 'Upload'}
              </button>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-neutral-900">{isAdmin ? 'Workspace files' : 'Files you can access'}</h2>
          {!loading && <span className="text-sm text-neutral-500">{files.length} files</span>}
        </div>

        {loading ? (
          <div className="flex min-h-40 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-red-500" />
          </div>
        ) : files.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-amber-100 bg-white px-6 py-12 text-center">
            <FileText className="mx-auto h-8 w-8 text-orange-300" />
            <p className="mt-3 text-sm text-neutral-500">No files uploaded yet.</p>
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-2xl border border-amber-100 bg-white">
            {files.map((file) => (
              <div key={file.id} className="flex flex-wrap items-center gap-3 border-b border-amber-50 px-4 py-4 last:border-b-0 sm:px-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-neutral-800">{file.originalName}</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {formatFileSize(file.size)} · {new Date(file.createdAt).toLocaleDateString()}
                    {file.ownerEmail ? ` · ${file.ownerEmail}` : ''}
                    {file.taskId ? ' · Task attachment' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyFileId === file.id}
                  onClick={() => void handleDownload(file)}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-600 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-40"
                >
                  {busyFileId === file.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span className="sr-only sm:not-sr-only">Download</span>
                </button>
                {(isAdmin || file.ownerId === session?.id) && (
                  <button
                    type="button"
                    disabled={busyFileId === file.id}
                    onClick={() => void handleDelete(file)}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">Delete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
