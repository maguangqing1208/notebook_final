import type { WorkspaceState } from '../App';
import { apiGet, apiPost } from './apiClient';

const CACHE_PREFIX = 'workspace_cache_v1';
const DIRTY_PREFIX = 'workspace_dirty_v1';

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}:${userId}`;
}

function dirtyKey(userId: string): string {
  return `${DIRTY_PREFIX}:${userId}`;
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
  async getWorkspace(userId: string): Promise<WorkspaceState | null> {
    try {
      const data = await apiGet<{ workspace: WorkspaceState | null }>('/api/workspace', true);
      const remote = data.workspace ?? null;
      if (remote) writeLocalWorkspace(userId, remote);
      return remote ?? readLocalWorkspace(userId);
    } catch (error) {
      console.error('Failed to load workspace:', error);
      return readLocalWorkspace(userId);
    }
  },

  async saveWorkspace(userId: string, workspace: WorkspaceState): Promise<boolean> {
    writeLocalWorkspace(userId, workspace);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setDirty(userId, true);
      return true;
    }

    try {
      await apiPost('/api/workspace', { workspace }, true);
      setDirty(userId, false);
      return true;
    } catch (error) {
      console.error('Failed to save workspace:', error);
      setDirty(userId, true);
      return true;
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
      await apiPost('/api/workspace', { workspace: local }, true);
      setDirty(userId, false);
      return true;
    } catch (error) {
      console.error('Failed to sync pending workspace:', error);
      return false;
    }
  },
};
