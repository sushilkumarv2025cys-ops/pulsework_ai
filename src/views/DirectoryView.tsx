import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Contact, Plus } from 'lucide-react';
import { createUser, fetchUsers, type ApiUser } from '@/lib/api';

export function DirectoryView() {
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await fetchUsers());
    } catch (error) {
      console.error('Failed to load directory:', error);
      setError('Failed to load data from the API. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  async function addEmployee() {
    setSaving(true);
    setError(null);
    try {
      await createUser(form);
      setForm({ name: '', email: '', phone: '', company: '' });
      setShowForm(false);
      await load();
    } catch (error) {
      console.error('Failed to create directory entry:', error);
      setError('Could not add this person. Check the email is unique and try again.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-14">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold text-neutral-900 flex items-center gap-2">
          <Contact className="h-6 w-6 text-orange-500" /> Directory
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => setShowForm((open) => !open)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            <Plus className="h-4 w-4" /> Add Person
          </button>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {showForm && (
        <form
          className="mt-6 grid gap-3 rounded-2xl border border-amber-100 bg-white p-5 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void addEmployee();
          }}
        >
          <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Full name" className="rounded-lg border border-amber-200 px-3 py-2 text-sm" />
          <input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="Email" className="rounded-lg border border-amber-200 px-3 py-2 text-sm" />
          <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="Phone" className="rounded-lg border border-amber-200 px-3 py-2 text-sm" />
          <input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} placeholder="Company" className="rounded-lg border border-amber-200 px-3 py-2 text-sm" />
          <button type="submit" disabled={saving} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">
            {saving ? 'Saving…' : 'Save Person'}
          </button>
        </form>
      )}

      {loading && (
        <div className="min-h-[40vh] flex items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-red-500" />
        </div>
      )}

      {error && !loading && (
        <div className="mt-6 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {users.length === 0 && (
            <p className="text-sm text-neutral-500 sm:col-span-2 lg:col-span-3">No people have been added to the directory yet.</p>
          )}
          {users.map((u) => (
            <div key={u.id} className="rounded-2xl bg-white border border-amber-100 p-6 shadow-lg shadow-orange-500/5">
              <h3 className="font-bold text-neutral-900">{u.name}</h3>
              <p className="text-xs text-orange-600">{u.company.name}</p>
              <p className="mt-3 text-sm text-neutral-600">{u.email}</p>
              <p className="text-sm text-neutral-500">{u.phone}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
