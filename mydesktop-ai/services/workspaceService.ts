import type { WorkspaceState } from '../App';
import { apiGet, apiPost } from './apiClient';

export const workspaceService = {
  async getWorkspace(): Promise<WorkspaceState | null> {
    try {
      const data = await apiGet<{ workspace: WorkspaceState | null }>('/api/workspace', true);
      return data.workspace ?? null;
    } catch (error) {
      console.error('Failed to load workspace:', error);
      return null;
    }
  },

  async saveWorkspace(workspace: WorkspaceState): Promise<boolean> {
    try {
      await apiPost('/api/workspace', { workspace }, true);
      return true;
    } catch (error) {
      console.error('Failed to save workspace:', error);
      return false;
    }
  },
};
