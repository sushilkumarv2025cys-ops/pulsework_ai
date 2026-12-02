import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import axios from 'axios';
import { api } from '@/lib/api';

interface AuthState {
  session: { email?: string } | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

interface AuthResponse {
  user: { id: string; email: string };
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ email?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<AuthResponse>('/auth/me')
      .then(({ data }) => setSession(data.user))
      .catch((cause: unknown) => {
        if (axios.isAxiosError(cause) && cause.response?.status === 401) {
          setSession(null);
          return;
        }
        console.error('Could not restore the login session:', cause);
        setError('Could not connect to the server. Please check that the backend is running.');
      })
      .finally(() => setLoading(false));
  }, []);

  async function signIn(email: string, password: string): Promise<string | null> {
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
      setSession(data.user);
      setError(null);
      return null;
    } catch (cause) {
      if (axios.isAxiosError<{ error?: string }>(cause)) {
        return cause.response?.data?.error ?? 'Could not sign in. Please try again.';
      }
      return 'Could not sign in. Please try again.';
    }
  }

  async function signUp(email: string, password: string): Promise<string | null> {
    try {
      const { data } = await api.post<AuthResponse>('/auth/register', { email, password });
      setSession(data.user);
      setError(null);
      return null;
    } catch (cause) {
      if (axios.isAxiosError<{ error?: string }>(cause)) {
        return cause.response?.data?.error ?? 'Could not create your account. Please try again.';
      }
      return 'Could not create your account. Please try again.';
    }
  }

  async function signOut() {
    try {
      await api.post('/auth/logout');
      setSession(null);
      setError(null);
    } catch (cause) {
      console.error('Could not sign out:', cause);
      setError('Could not sign out. Please check the server connection and try again.');
    }
  }

  return (
    <AuthContext.Provider value={{ session, loading, error, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
