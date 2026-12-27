
import React from 'react';
import ReactDOM from 'react-dom/client';
import type { WorkspaceState } from './App';
import { AuthGate } from './components/AuthGate';
import { PublicAgent } from './components/AgentVault';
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
  const persistenceReadyRef = React.useRef(false);
  const reconnectProbeRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    let mounted = true;
    const userId = session.user.id;
    persistenceReadyRef.current = false;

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

      const result = await workspaceService.getWorkspace(userId);
      if (!mounted) return;
      if (result.workspace) {
        latestWorkspaceRef.current = result.workspace;
        setWorkspace(result.workspace);
      }
      persistenceReadyRef.current = result.remoteAvailable;
      if (result.remoteAvailable) {
        void workspaceService.syncPendingWorkspace(userId);
      } else if (!reconnectProbeRef.current) {
        reconnectProbeRef.current = window.setInterval(() => {
          void workspaceService.getWorkspace(userId).then((retryResult) => {
            if (!mounted || !retryResult.remoteAvailable) return;
            if (retryResult.workspace) {
              latestWorkspaceRef.current = retryResult.workspace;
              setWorkspace(retryResult.workspace);
            }
            persistenceReadyRef.current = true;
            void workspaceService.syncPendingWorkspace(userId);
            if (reconnectProbeRef.current) {
              window.clearInterval(reconnectProbeRef.current);
              reconnectProbeRef.current = null;
            }
          });
        }, 8000) as unknown as number;
      }
    };

    loadWorkspace();

    const onBackOnline = () => {
      if (persistenceReadyRef.current) {
        void workspaceService.syncPendingWorkspace(userId);
        return;
      }
      void workspaceService.getWorkspace(userId).then((retryResult) => {
        if (!mounted || !retryResult.remoteAvailable) return;
        if (retryResult.workspace) {
          latestWorkspaceRef.current = retryResult.workspace;
          setWorkspace(retryResult.workspace);
        }
        persistenceReadyRef.current = true;
        void workspaceService.syncPendingWorkspace(userId);
      });
    };
    window.addEventListener('online', onBackOnline);

    return () => {
      mounted = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (reconnectProbeRef.current) {
        window.clearInterval(reconnectProbeRef.current);
        reconnectProbeRef.current = null;
      }
      window.removeEventListener('online', onBackOnline);
    };
  }, [session.user.id]);

  const handleWorkspaceChange = React.useCallback(
    (next: WorkspaceState) => {
      pendingVersionRef.current += 1;
      latestWorkspaceRef.current = next;
      if (!persistenceReadyRef.current) {
        // During bootstrap or remote outage, cache locally but do not mark dirty for remote sync.
        workspaceService.cacheWorkspace(session.user.id, next, false);
        return;
      }
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        const pending = latestWorkspaceRef.current ?? next;
        const versionToSave = pendingVersionRef.current;
        if (versionToSave <= savedVersionRef.current) return;
        void workspaceService.saveWorkspace(session.user.id, pending).then((result) => {
          if (result.ok) {
            savedVersionRef.current = versionToSave;
            return;
          }
          if (result.conflict && result.remoteWorkspace) {
            latestWorkspaceRef.current = result.remoteWorkspace;
            setWorkspace(result.remoteWorkspace);
          }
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
const share = new URLSearchParams(window.location.search).get('mdshare');
root.render(
  <React.StrictMode>
    {share ? <PublicAgent token={share} /> : <AuthGate>{(session) => <WorkspaceShell session={session} />}</AuthGate>}
  </React.StrictMode>
);
