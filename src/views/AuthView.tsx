import { useState } from 'react';
import { Loader2, LogIn, UserPlus, AlertCircle, MailCheck } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { Logo } from '@/components/Logo';
import { Scene } from '@/components/Scene';

export function AuthView() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    const err = mode === 'signin' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
    setBusy(false);
    if (err === 'CONFIRM_EMAIL') {
      setRegistered(true);
    } else if (err) {
      setError(err);
    }
  }

  function switchMode() {
    setMode(mode === 'signin' ? 'register' : 'signin');
    setError(null);
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6 py-12 overflow-hidden">
      <Scene />
      <div className="relative w-full max-w-md">
        <div className="flex justify-center mb-8">
          <Logo size="lg" />
        </div>
        <div className="rounded-2xl bg-white/85 backdrop-blur border border-amber-100 shadow-xl shadow-red-500/10 p-8">
          {registered ? (
            <div className="text-center">
              <div
                className="mx-auto h-14 w-14 rounded-2xl flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg,#FBBF24,#F97316,#DC2626)' }}
              >
                <MailCheck className="h-7 w-7 text-white" />
              </div>
              <h2 className="mt-5 text-xl font-extrabold text-neutral-900">Check your email</h2>
              <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
                We sent a confirmation link to <span className="font-semibold text-neutral-900">{email}</span>.
                Click it, then come back to sign in.
              </p>
              <button
                onClick={() => {
                  setRegistered(false);
                  setMode('signin');
                }}
                className="mt-6 w-full py-3 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all"
                style={{ background: 'linear-gradient(135deg,#F97316,#DC2626)' }}
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-extrabold text-neutral-900">
                {mode === 'signin' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className="mt-1 text-sm text-neutral-500">
                {mode === 'signin'
                  ? 'Sign in to your Pulse Work AI workspace.'
                  : 'Start your Pulse Work AI workspace in seconds.'}
              </p>

              <div className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 uppercase tracking-wide">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="mt-1.5 w-full rounded-xl border border-amber-200 px-4 py-3 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 placeholder:text-neutral-400"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-neutral-700 uppercase tracking-wide">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                    className="mt-1.5 w-full rounded-xl border border-amber-200 px-4 py-3 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 placeholder:text-neutral-400"
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    {error}
                  </div>
                )}

                <button
                  onClick={submit}
                  disabled={!email.trim() || !password || busy}
                  className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-lg shadow-red-500/30 hover:-translate-y-0.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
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
              </div>

              <p className="mt-6 text-center text-sm text-neutral-500">
                {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
                <button onClick={switchMode} className="font-semibold text-red-600 hover:text-orange-600">
                  {mode === 'signin' ? 'Register' : 'Sign in'}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
