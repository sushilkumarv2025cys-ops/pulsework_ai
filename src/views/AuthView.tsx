import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { Logo } from '@/components/Logo';
import { Scene } from '@/components/Scene';

export function AuthView() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    const result =
      mode === 'signin'
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, name.trim());
    setBusy(false);
    if (result) setError(result);
  }

  function switchMode() {
    setMode(mode === 'signin' ? 'register' : 'signin');
    setError(null);
  }

  function chooseMode(nextMode: 'signin' | 'register') {
    setMode(nextMode);
    setError(null);
    document.getElementById('account-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <Scene />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => chooseMode('signin')}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-white/70"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => chooseMode('register')}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-500/20"
            style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}
          >
            Register
          </button>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <section>
          <p className="inline-flex items-center rounded-full border border-orange-200 bg-white/70 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-orange-700">
            A clearer way to work together
          </p>
          <h1 className="mt-6 max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-neutral-900 sm:text-6xl">
            Keep your team&apos;s work moving.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-neutral-600">
            Bring tasks, teammates, and progress into one focused workspace.
          </p>

          <div className="mt-8 space-y-4">
            {[
              'See every task and its current status',
              'Keep team progress visible in one place',
              'Find workspace tasks with the AI assistant',
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3 text-sm font-medium text-neutral-700">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-orange-600" />
                {feature}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => chooseMode('register')}
            className="mt-9 inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-500/25 transition-transform hover:-translate-y-0.5"
            style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}
          >
            Create an account <ArrowRight className="h-4 w-4" />
          </button>
        </section>

        <section id="account-form" className="w-full max-w-md justify-self-center lg:justify-self-end">
          <div className="rounded-2xl border border-amber-100 bg-white/90 p-8 shadow-xl shadow-red-500/10 backdrop-blur">
            <h2 className="text-xl font-extrabold text-neutral-900">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {mode === 'signin'
                ? 'Sign in to your Pulse Work AI workspace.'
                : 'Set up your Pulse Work AI workspace.'}
            </p>

            <form className="mt-6 space-y-4" onSubmit={submit}>
              <div>
                {mode === 'register' && (
                  <>
                    <label className="text-xs font-semibold uppercase tracking-wide text-neutral-700">Name</label>
                    <input
                      type="text"
                      maxLength={120}
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your name"
                      className="mt-1.5 w-full rounded-xl border border-amber-200 px-4 py-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 placeholder:text-neutral-400"
                    />
                  </>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-neutral-700">Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  className="mt-1.5 w-full rounded-xl border border-amber-200 px-4 py-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 placeholder:text-neutral-400"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-neutral-700">Password</label>
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                  className="mt-1.5 w-full rounded-xl border border-amber-200 px-4 py-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 placeholder:text-neutral-400"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!email.trim() || !password || busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-lg shadow-red-500/30 transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === 'signin' ? (
                  <>
                    <LogIn className="h-4 w-4" /> Sign In
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" /> Create Account
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-neutral-500">
              {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
              <button onClick={switchMode} className="font-semibold text-red-600 hover:text-orange-600">
                {mode === 'signin' ? 'Register' : 'Sign in'}
              </button>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
