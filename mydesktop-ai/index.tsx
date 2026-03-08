
import React from 'react';
import ReactDOM from 'react-dom/client';
import type { WorkspaceState } from './App';
import { AuthGate } from './components/AuthGate';
import { authService, type AppSession } from './services/authService';
import { workspaceService } from './services/workspaceService';

const App = React.lazy(() => import('./App'));

const SAVE_DEBOUNCE_MS = 1200;

const WorkspaceShell: React.FC<{ session: AppSession }> = ({ session }) => {
  const [loading, setLoading] = React.useState(true);
  const [workspace, setWorkspace] = React.useState<WorkspaceState | null>(null);
  const saveTimerRef = React.useRef<number | null>(null);
  const latestWorkspaceRef = React.useRef<WorkspaceState | null>(null);
  const pendingVersionRef = React.useRef(0);
  const savedVersionRef = React.useRef(0);

  React.useEffect(() => {
    let mounted = true;
    const userId = session.user.id;

    const loadWorkspace = async () => {
      const cached = workspaceService.getCachedWorkspace(userId);
      if (cached && mounted) {
        latestWorkspaceRef.current = cached;
        setWorkspace(cached);
        setLoading(false);
      } else if (mounted) {
        // Render immediately to avoid blocking on network when there is no cache yet.
        setWorkspace(null);
        setLoading(false);
      }

      const saved = await workspaceService.getWorkspace(userId);
      if (!mounted) return;
      if (saved) {
        latestWorkspaceRef.current = saved;
        setWorkspace(saved);
      }
      void workspaceService.syncPendingWorkspace(userId);
    };

    loadWorkspace();

    const onBackOnline = () => {
      void workspaceService.syncPendingWorkspace(userId);
    };
    window.addEventListener('online', onBackOnline);

    return () => {
      mounted = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      window.removeEventListener('online', onBackOnline);
    };
  }, [session.user.id]);

  const handleWorkspaceChange = React.useCallback(
    (next: WorkspaceState) => {
      pendingVersionRef.current += 1;
      latestWorkspaceRef.current = next;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        const pending = latestWorkspaceRef.current ?? next;
        const versionToSave = pendingVersionRef.current;
        if (versionToSave <= savedVersionRef.current) return;
        void workspaceService.saveWorkspace(session.user.id, pending).then((ok) => {
          if (ok) savedVersionRef.current = versionToSave;
        });
      }, SAVE_DEBOUNCE_MS);
    },
    [session.user.id]
  );

  const handleSignOut = async () => {
    await authService.signOut();
    window.location.reload();
  };

  const userDisplayName =
    session.user.user_metadata?.name ||
    session.user.user_metadata?.full_name ||
    session.user.email ||
    session.user.phone ||
    session.user.id;

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#020617] text-slate-200 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-indigo-600/20 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <React.Suspense
      fallback={
        <div className="h-screen w-screen bg-[#020617] text-slate-200 flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-indigo-600/20 border-t-indigo-500 rounded-full animate-spin" />
        </div>
      }
    >
      <App
        initialWorkspace={workspace}
        onWorkspaceChange={handleWorkspaceChange}
        userDisplayName={userDisplayName}
        onSignOut={handleSignOut}
      />
    </React.Suspense>
  );
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <AuthGate>{(session) => <WorkspaceShell session={session} />}</AuthGate>
  </React.StrictMode>
);
