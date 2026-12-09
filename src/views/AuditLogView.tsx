import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { fetchAuditLogs, type AuditLogEntry } from '@/lib/api';

function formatAction(action: string) {
  return action
    .split(/[._]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function AuditLogView() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLogs(await fetchAuditLogs());
    } catch (cause) {
      console.error('Could not load audit logs:', cause);
      setError('Could not load audit logs. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="max-w-6xl mx-auto px-6 py-14">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight text-neutral-900">
              <ShieldCheck className="h-6 w-6 text-red-600" /> Audit Logs
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Latest 100 sign-ins and workspace operations. Credentials and tokens are never recorded.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-amber-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-red-500" />
          </div>
        ) : !error && logs.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-amber-100 bg-white p-6 text-sm text-neutral-500">
            No audit events have been recorded yet.
          </p>
        ) : !error ? (
          <ul className="mt-8 divide-y divide-amber-100 overflow-hidden rounded-2xl border border-amber-100 bg-white">
            {logs.map((log) => (
              <li key={log.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-neutral-900">{formatAction(log.action)}</p>
                  <p className="mt-1 text-sm text-neutral-600">
                    {log.actorEmail}
                    <span className="mx-2 text-neutral-300">·</span>
                    <span className="capitalize">{log.actorRole}</span>
                  </p>
                  {(log.target || log.entityId) && (
                    <p className="mt-1 break-all text-sm text-neutral-500">
                      {log.target || log.entityId}
                    </p>
                  )}
                  {log.changedFields.length > 0 && (
                    <p className="mt-1 text-xs text-neutral-400">
                      Changed: {log.changedFields.join(', ')}
                    </p>
                  )}
                </div>
                <time className="shrink-0 text-xs text-neutral-400">{formatDate(log.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
