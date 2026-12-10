import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import axios from 'axios';
import { api, clearAuthToken, setAuthToken } from '@/lib/api';

export type UserRole = 'user' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  name?: string;
}

interface AuthState {
  session: AuthUser | null;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
  retrySession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, name?: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

interface AuthResponse {
  user: AuthUser;
  token?: string;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const retrySession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<AuthResponse>('/auth/me');
      setSession(data.user);
    } catch (cause: unknown) {
      if (axios.isAxiosError(cause) && cause.response?.status === 401) {
        clearAuthToken();
        setSession(null);
        return;
      }

      console.error('Could not restore the login session:', cause);
      if (axios.isAxiosError<{ error?: string }>(cause)) {
        const status = cause.response?.status;
        const serverError = cause.response?.data?.error;
        if (status === 429) {
          setError(serverError ?? 'The API rate limit was reached. Wait briefly, then retry.');
        } else if (status) {
          setError(`The backend returned HTTP ${status}${serverError ? `: ${serverError}` : '.'}`);
        } else if (cause.code === 'ECONNABORTED' || cause.code === 'ETIMEDOUT') {
          setError('The request to the backend timed out. Check the backend and database, then retry.');
        } else {
          setError(`Could not reach the API at ${api.defaults.baseURL}. Check the backend connection, then retry.`);
        }
      } else {
        setError('Could not restore the login session. Please retry.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void retrySession();
  }, [retrySession]);

  async function signIn(email: string, password: string): Promise<string | null> {
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
      if (data.token) setAuthToken(data.token);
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

  async function signUp(email: string, password: string, name = ''): Promise<string | null> {
    try {
      const { data } = await api.post<AuthResponse>('/auth/register', { email, password, name });
      if (data.token) setAuthToken(data.token);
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
      clearAuthToken();
      setSession(null);
      setError(null);
    } catch (cause) {
      console.error('Could not sign out:', cause);
      setError('Could not sign out. Please check the server connection and try again.');
    }
  }

  const isAdmin = session?.role === 'admin';

  return (
    <AuthContext.Provider value={{ session, isAdmin, loading, error, retrySession, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
