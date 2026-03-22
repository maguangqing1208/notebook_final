import type { WorkspaceState } from '../App';
import { ApiHttpError, apiGet, apiPost } from './apiClient';

const CACHE_PREFIX = 'workspace_cache_v1';
const DIRTY_PREFIX = 'workspace_dirty_v1';
const META_PREFIX = 'workspace_meta_v1';
const LOCAL_WRITE_DEBOUNCE_MS = 350;
const pendingLocalWrites = new Map<string, number>();

type WorkspaceMeta = {
  updatedAt?: string | null;
};

type WorkspaceGetResult = {
  workspace: WorkspaceState | null;
  source: 'remote' | 'cache' | 'empty';
  remoteAvailable: boolean;
  updatedAt: string | null;
};

type WorkspaceSaveResult = {
  ok: boolean;
  conflict?: boolean;
  remoteWorkspace?: WorkspaceState | null;
};

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}:${userId}`;
}

function dirtyKey(userId: string): string {
  return `${DIRTY_PREFIX}:${userId}`;
}

function metaKey(userId: string): string {
  return `${META_PREFIX}:${userId}`;
}

function readLocalWorkspace(userId: string): WorkspaceState | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    return raw ? (JSON.parse(raw) as WorkspaceState) : null;
  } catch {
    return null;
  }
}

function writeLocalWorkspace(userId: string, workspace: WorkspaceState): void {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(workspace));
  } catch {
    // Ignore storage errors.
  }
}

function scheduleLocalWorkspaceWrite(userId: string, workspace: WorkspaceState): void {
  const key = cacheKey(userId);
  const prev = pendingLocalWrites.get(key);
  if (prev) window.clearTimeout(prev);
  const timer = window.setTimeout(() => {
    writeLocalWorkspace(userId, workspace);
    pendingLocalWrites.delete(key);
  }, LOCAL_WRITE_DEBOUNCE_MS);
  pendingLocalWrites.set(key, timer);
}

function readMeta(userId: string): WorkspaceMeta {
  try {
    const raw = window.localStorage.getItem(metaKey(userId));
    if (!raw) return {};
    return JSON.parse(raw) as WorkspaceMeta;
  } catch {
    return {};
  }
}

function writeMeta(userId: string, meta: WorkspaceMeta): void {
  try {
    window.localStorage.setItem(metaKey(userId), JSON.stringify(meta));
  } catch {
    // Ignore storage errors.
  }
}

function setDirty(userId: string, dirty: boolean): void {
  try {
    if (dirty) window.localStorage.setItem(dirtyKey(userId), '1');
    else window.localStorage.removeItem(dirtyKey(userId));
  } catch {
    // Ignore storage errors.
  }
}

function isDirty(userId: string): boolean {
  try {
    return window.localStorage.getItem(dirtyKey(userId)) === '1';
  } catch {
    return false;
  }
}

export const workspaceService = {
  getCachedWorkspace(userId: string): WorkspaceState | null {
    return readLocalWorkspace(userId);
  },

  cacheWorkspace(userId: string, workspace: WorkspaceState, markDirty = false): void {
    scheduleLocalWorkspaceWrite(userId, workspace);
    if (markDirty) setDirty(userId, true);
  },

  async getWorkspace(userId: string): Promise<WorkspaceGetResult> {
    try {
      const data = await apiGet<{ workspace: WorkspaceState | null; updatedAt?: string | null }>('/api/workspace', true);
      const remote = data.workspace ?? null;
      if (remote) {
        writeLocalWorkspace(userId, remote);
        writeMeta(userId, { updatedAt: data.updatedAt ?? null });
        setDirty(userId, false);
        return { workspace: remote, source: 'remote', remoteAvailable: true, updatedAt: data.updatedAt ?? null };
      }
      const local = readLocalWorkspace(userId);
      if (local) return { workspace: local, source: 'cache', remoteAvailable: true, updatedAt: data.updatedAt ?? null };
      writeMeta(userId, { updatedAt: data.updatedAt ?? null });
      return { workspace: null, source: 'empty', remoteAvailable: true, updatedAt: data.updatedAt ?? null };
    } catch (error) {
      console.error('Failed to load workspace:', error);
      const local = readLocalWorkspace(userId);
      if (local) return { workspace: local, source: 'cache', remoteAvailable: false, updatedAt: null };
      return { workspace: null, source: 'empty', remoteAvailable: false, updatedAt: null };
    }
  },

  async saveWorkspace(userId: string, workspace: WorkspaceState): Promise<WorkspaceSaveResult> {
    scheduleLocalWorkspaceWrite(userId, workspace);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setDirty(userId, true);
      return { ok: true };
    }

    try {
      const meta = readMeta(userId);
      const data = await apiPost<{ ok: boolean; updatedAt?: string | null }>(
        '/api/workspace',
        { workspace, baseUpdatedAt: meta.updatedAt ?? null },
        true
      );
      writeMeta(userId, { updatedAt: data.updatedAt ?? null });
      setDirty(userId, false);
      return { ok: true };
    } catch (error) {
      if (error instanceof ApiHttpError && error.status === 409) {
        const payload = error.payload as { workspace?: WorkspaceState | null; updatedAt?: string | null } | null;
        if (payload?.workspace) {
          writeLocalWorkspace(userId, payload.workspace);
          writeMeta(userId, { updatedAt: payload.updatedAt ?? null });
          setDirty(userId, false);
          return { ok: false, conflict: true, remoteWorkspace: payload.workspace };
        }
      }
      console.error('Failed to save workspace:', error);
      setDirty(userId, true);
      return { ok: true };
    }
  },

  async syncPendingWorkspace(userId: string): Promise<boolean> {
    if (!isDirty(userId)) return true;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    const local = readLocalWorkspace(userId);
    if (!local) {
      setDirty(userId, false);
      return true;
    }

    try {
      const meta = readMeta(userId);
      const data = await apiPost<{ ok: boolean; updatedAt?: string | null }>(
        '/api/workspace',
        { workspace: local, baseUpdatedAt: meta.updatedAt ?? null },
        true
      );
      writeMeta(userId, { updatedAt: data.updatedAt ?? null });
      setDirty(userId, false);
      return true;
    } catch (error) {
      if (error instanceof ApiHttpError && error.status === 409) {
        const payload = error.payload as { workspace?: WorkspaceState | null; updatedAt?: string | null } | null;
        if (payload?.workspace) {
          writeLocalWorkspace(userId, payload.workspace);
          writeMeta(userId, { updatedAt: payload.updatedAt ?? null });
          setDirty(userId, false);
          return true;
        }
      }
      console.error('Failed to sync pending workspace:', error);
      return false;
    }
  },
};
