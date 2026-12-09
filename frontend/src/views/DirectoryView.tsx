import { useCallback, useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Loader2, RefreshCw, Contact, Plus, Pencil, Trash2, X } from 'lucide-react';
import {
  createRegisteredUser,
  createUser,
  deleteRegisteredUser,
  deleteUser,
  fetchRegisteredUsers,
  fetchUsers,
  updateRegisteredUser,
  updateUser,
  type ApiUser,
  type RegisteredUser,
} from '@/lib/api';
import { useAuth, type UserRole } from '@/lib/AuthContext';

type FormMode = 'account' | 'contact' | null;
type AccountForm = { id: string | null; name: string; email: string; role: UserRole; password: string };
type ContactForm = { id: string | null; name: string; email: string; phone: string; company: string };

function getApiError(cause: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(cause)) return cause.response?.data?.error ?? fallback;
  return fallback;
}

export function DirectoryView() {
  const { isAdmin } = useAuth();
  const [accounts, setAccounts] = useState<RegisteredUser[]>([]);
  const [contacts, setContacts] = useState<ApiUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [saving, setSaving] = useState(false);
  const [accountForm, setAccountForm] = useState<AccountForm>({ id: null, name: '', email: '', role: 'user', password: '' });
  const [contactForm, setContactForm] = useState<ContactForm>({ id: null, name: '', email: '', phone: '', company: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextAccounts, nextContacts] = await Promise.all([
        fetchRegisteredUsers(),
        isAdmin ? fetchUsers() : Promise.resolve([]),
      ]);
      setAccounts(nextAccounts);
      setContacts(nextContacts);
    } catch (cause) {
      console.error('Failed to load directory:', cause);
      setError(getApiError(cause, 'Failed to load directory data. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreateAccount() {
    setAccountForm({ id: null, name: '', email: '', role: 'user', password: '' });
    setFormMode('account');
    setError(null);
  }

  function openEditAccount(account: RegisteredUser) {
    setAccountForm({ id: account.id, name: account.name, email: account.email, role: account.role ?? 'user', password: '' });
    setFormMode('account');
    setError(null);
  }

  function openCreateContact() {
    setContactForm({ id: null, name: '', email: '', phone: '', company: '' });
    setFormMode('contact');
    setError(null);
  }

  function openEditContact(contact: ApiUser) {
    setContactForm({ id: contact.id, name: contact.name, email: contact.email, phone: contact.phone, company: contact.company.name });
    setFormMode('contact');
    setError(null);
  }

  async function saveAccount(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const input = {
        name: accountForm.name.trim(),
        email: accountForm.email.trim(),
        role: accountForm.role,
        ...(accountForm.password ? { password: accountForm.password } : {}),
      };
      if (accountForm.id) await updateRegisteredUser(accountForm.id, input);
      else await createRegisteredUser({ ...input, password: accountForm.password });
      setFormMode(null);
      await load();
    } catch (cause) {
      console.error('Failed to save account:', cause);
      setError(getApiError(cause, 'Could not save this account. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function saveContact(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const input = {
        name: contactForm.name.trim(),
        email: contactForm.email.trim(),
        phone: contactForm.phone.trim(),
        company: contactForm.company.trim(),
      };
      if (contactForm.id) await updateUser(contactForm.id, input);
      else await createUser(input);
      setFormMode(null);
      await load();
    } catch (cause) {
      console.error('Failed to save contact:', cause);
      setError(getApiError(cause, 'Could not save this contact. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function removeAccount(account: RegisteredUser) {
    if (!window.confirm(`Delete the account for ${account.email}? This removes their team memberships and unassigns their tasks.`)) return;
    setError(null);
    try {
      await deleteRegisteredUser(account.id);
      await load();
    } catch (cause) {
      console.error('Failed to delete account:', cause);
      setError(getApiError(cause, 'Could not delete this account.'));
    }
  }

  async function removeContact(contact: ApiUser) {
    if (!window.confirm(`Delete ${contact.name} from the contact directory?`)) return;
    setError(null);
    try {
      await deleteUser(contact.id);
      await load();
    } catch (cause) {
      console.error('Failed to delete contact:', cause);
      setError(getApiError(cause, 'Could not delete this contact.'));
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-extrabold text-neutral-900"><Contact className="h-6 w-6 text-orange-500" /> Directory</h1>
          <p className="mt-1 text-sm text-neutral-500">{isAdmin ? 'Manage registered accounts and existing contacts.' : 'Basic information for members of your teams.'}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && <>
            <button onClick={openCreateAccount} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white" style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}><Plus className="h-4 w-4" /> Add Account</button>
            <button onClick={openCreateContact} className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Add Contact</button>
          </>}
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-700 disabled:opacity-40">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-red-500" /></div>
      ) : (
        <>
          <section className="mt-10">
            <h2 className="text-xl font-bold text-neutral-900">{isAdmin ? 'Registered accounts' : 'Team members'}</h2>
            {accounts.length === 0 ? (
              <p className="mt-4 rounded-xl border border-amber-100 bg-white p-5 text-sm text-neutral-500">
                {isAdmin ? 'No registered accounts found.' : 'You do not share a team with any other registered users yet.'}
              </p>
            ) : (
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {accounts.map((account) => (
                  <article key={account.id} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-lg shadow-orange-500/5">
                    <div className="flex items-start justify-between gap-3">
                      <div><h3 className="font-bold text-neutral-900">{account.name || account.email}</h3><p className="mt-1 text-sm text-neutral-600">{account.email}</p></div>
                      {isAdmin && <div className="flex gap-1">
                        <button onClick={() => openEditAccount(account)} aria-label={`Edit ${account.email}`} className="rounded p-1 text-neutral-400 hover:text-orange-600"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => void removeAccount(account)} aria-label={`Delete ${account.email}`} className="rounded p-1 text-neutral-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>}
                    </div>
                    {isAdmin && <span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${account.role === 'admin' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{account.role === 'admin' ? 'Admin' : 'User'}</span>}
                  </article>
                ))}
              </div>
            )}
          </section>

          {isAdmin && (
            <section className="mt-12">
              <h2 className="text-xl font-bold text-neutral-900">Existing contact directory</h2>
              {contacts.length === 0 ? (
                <p className="mt-4 rounded-xl border border-amber-100 bg-white p-5 text-sm text-neutral-500">No contact entries have been added.</p>
              ) : (
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {contacts.map((contact) => (
                    <article key={contact.id} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-lg shadow-orange-500/5">
                      <div className="flex items-start justify-between gap-3">
                        <div><h3 className="font-bold text-neutral-900">{contact.name}</h3><p className="text-xs text-orange-600">{contact.company.name}</p></div>
                        <div className="flex gap-1">
                          <button onClick={() => openEditContact(contact)} aria-label={`Edit ${contact.name}`} className="rounded p-1 text-neutral-400 hover:text-orange-600"><Pencil className="h-4 w-4" /></button>
                          <button onClick={() => void removeContact(contact)} aria-label={`Delete ${contact.name}`} className="rounded p-1 text-neutral-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </div>
                      <p className="mt-3 text-sm text-neutral-600">{contact.email}</p>
                      <p className="text-sm text-neutral-500">{contact.phone}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {formMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <button className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm" onClick={() => setFormMode(null)} aria-label="Close form" />
          <form onSubmit={formMode === 'account' ? saveAccount : saveContact} className="relative max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-amber-100 bg-white p-7 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">{formMode === 'account' ? accountForm.id ? 'Edit account' : 'Create account' : contactForm.id ? 'Edit contact' : 'Add contact'}</h2>
              <button type="button" onClick={() => setFormMode(null)} className="text-neutral-400 hover:text-red-500"><X className="h-4 w-4" /></button>
            </div>
            {formMode === 'account' ? (
              <>
                <input required maxLength={120} value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} placeholder="Full name" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
                <input required type="email" value={accountForm.email} onChange={(event) => setAccountForm({ ...accountForm, email: event.target.value })} placeholder="Email" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
                <select value={accountForm.role} onChange={(event) => setAccountForm({ ...accountForm, role: event.target.value as UserRole })} className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm">
                  <option value="user">User</option><option value="admin">Admin</option>
                </select>
                <input required={!accountForm.id} minLength={8} type="password" autoComplete="new-password" value={accountForm.password} onChange={(event) => setAccountForm({ ...accountForm, password: event.target.value })} placeholder={accountForm.id ? 'New password (optional)' : 'Initial password (8+ characters)'} className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
              </>
            ) : (
              <>
                <input required value={contactForm.name} onChange={(event) => setContactForm({ ...contactForm, name: event.target.value })} placeholder="Full name" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
                <input required type="email" value={contactForm.email} onChange={(event) => setContactForm({ ...contactForm, email: event.target.value })} placeholder="Email" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
                <input value={contactForm.phone} onChange={(event) => setContactForm({ ...contactForm, phone: event.target.value })} placeholder="Phone" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
                <input value={contactForm.company} onChange={(event) => setContactForm({ ...contactForm, company: event.target.value })} placeholder="Company" className="w-full rounded-xl border border-amber-200 px-3 py-2.5 text-sm" />
              </>
            )}
            <button type="submit" disabled={saving} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50" style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}>
              {saving ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : 'Save'}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
