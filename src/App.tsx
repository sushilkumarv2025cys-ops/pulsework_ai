import { useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { Header } from '@/components/Header';
import { DataProvider, useData, type View } from '@/lib/DataContext';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { HomeView } from '@/views/HomeView';
import { DashboardView } from '@/views/DashboardView';
import { TasksView } from '@/views/TasksView';
import { TeamView } from '@/views/TeamView';
import { DirectoryView } from '@/views/DirectoryView';
import { UploadView } from '@/views/UploadView';
import { AuthView } from '@/views/AuthView';

function Shell() {
  const [view, setView] = useState<View>('home');

  function navigate(next: View) {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-neutral-900 antialiased">
      <Header view={view} onNavigate={navigate} />
      {view === 'home' && <HomeView onNavigate={navigate} />}
      {view === 'dashboard' && <DashboardView onNavigate={navigate} />}
      {view === 'tasks' && <TasksView />}
      {view === 'team' && <TeamView />}
      {view === 'directory' && <DirectoryView />}
      {view === 'upload' && <UploadView />}
    </div>
  );
}

function AuthenticatedApp() {
  const { session, signOut } = useAuth();
  const { loading: dataLoading } = useData();

  if (dataLoading) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-red-500" />
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => {
          (async () => {
            await signOut();
          })();
        }}
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 text-white text-xs font-semibold shadow-lg hover:bg-neutral-800 transition-colors"
        title={`Signed in as ${session?.email ?? 'user'}`}
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign out
      </button>
      <Shell />
    </div>
  );
}

function Gate() {
  const { session, loading, error } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-red-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex items-center justify-center px-6">
        <p className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</p>
      </div>
    );
  }

  if (!session) return <AuthView />;
  return <DataProvider><AuthenticatedApp /></DataProvider>;
}

function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

export default App;
