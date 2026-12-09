import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Header } from '@/components/Header';
import { AssistantWidget } from '@/components/AssistantWidget';
import { DataProvider, useData, type View } from '@/lib/DataContext';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { RealtimeProvider } from '@/lib/RealtimeContext';
import { HomeView } from '@/views/HomeView';
import { DashboardView } from '@/views/DashboardView';
import { TasksView } from '@/views/TasksView';
import { TeamView } from '@/views/TeamView';
import { DirectoryView } from '@/views/DirectoryView';
import { AuditLogView } from '@/views/AuditLogView';
import { UploadView } from '../upload/UploadView';
import { AuthView } from '@/views/AuthView';

function Shell() {
  const [view, setView] = useState<View>('home');
  const { isAdmin, signOut } = useAuth();

  function navigate(next: View) {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-neutral-900 antialiased">
      <Header view={view} onNavigate={navigate} onSignOut={() => void signOut()} />
      {view === 'home' && <HomeView onNavigate={navigate} />}
      {view === 'dashboard' && <DashboardView onNavigate={navigate} />}
      {view === 'tasks' && <TasksView />}
      {view === 'team' && <TeamView />}
      {view === 'directory' && <DirectoryView />}
      {view === 'upload' && <UploadView />}
      {view === 'audit' && isAdmin && <AuditLogView />}
    </div>
  );
}

function AuthenticatedApp() {
  const { loading: dataLoading } = useData();

  if (dataLoading) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-red-500" />
      </div>
    );
  }

  return (
    <>
      <Shell />
      <AssistantWidget />
    </>
  );
}

function Gate() {
  const { session, loading, error, retrySession } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-red-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FFFBF5] flex flex-col items-center justify-center gap-4 px-6">
        <p role="alert" className="max-w-xl rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</p>
        <button
          type="button"
          onClick={() => void retrySession()}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Retry connection
        </button>
      </div>
    );
  }

  if (!session) return <AuthView />;
  return (
    <RealtimeProvider>
      <DataProvider>
        <AuthenticatedApp />
      </DataProvider>
    </RealtimeProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

export default App;
