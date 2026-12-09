import { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { NotificationBell } from '@/components/NotificationBell';
import { useAuth } from '@/lib/AuthContext';
import type { View } from '@/lib/DataContext';

interface HeaderProps {
  view: View;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
}

const navItems: { id: View; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'team', label: 'Team' },
  { id: 'directory', label: 'Directory' },
  { id: 'upload', label: 'Upload' },
  { id: 'audit', label: 'Audit Logs' },
];

export function Header({ view, onNavigate, onSignOut }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const { isAdmin, session } = useAuth();
  const visibleNavItems = navItems.filter(({ id }) => id !== 'audit' || isAdmin);

  const linkClass = (id: View) =>
    `text-sm transition-colors ${
      view === id
        ? 'text-red-600 font-semibold'
        : 'text-neutral-500 hover:text-orange-600'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-amber-100">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <button onClick={() => onNavigate('home')}>
          <Logo size="sm" />
        </button>

        <nav className="hidden md:flex items-center gap-6">
          {visibleNavItems.map(({ id, label }) => (
            <button key={id} onClick={() => onNavigate(id)} className={linkClass(id)}>
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <NotificationBell onNavigate={onNavigate} />
          <span
            className={`hidden md:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              isAdmin ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isAdmin && <ShieldCheck className="h-3 w-3" />}
            {isAdmin ? 'Admin' : 'User'}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="hidden items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 md:inline-flex"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
          <button
            className="md:hidden px-3 py-1.5 rounded-lg text-sm font-semibold text-white"
            style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
          >
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {open && (
        <nav className="md:hidden border-t border-neutral-200 bg-white px-6 py-4 space-y-4">
          <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isAdmin ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
          }`}>
            {isAdmin && <ShieldCheck className="h-3 w-3" />}
            {session?.email} · {isAdmin ? 'Admin' : 'User'}
          </div>
          {visibleNavItems.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => {
                onNavigate(id);
                setOpen(false);
              }}
              className={`block text-sm ${view === id ? 'text-red-600 font-semibold' : 'text-neutral-500'}`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onSignOut();
              setOpen(false);
            }}
            className="flex items-center gap-2 text-sm text-neutral-500"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </nav>
      )}
    </header>
  );
}
