import { getActiveWorkspaceId } from '../handlers/workspaceHandler';
import { DatabaseManager } from '../services/DatabaseManager';

export interface WorkspaceIsolationRules {
  disableSftp: boolean;
  disableTelnet: boolean;
  strictHostKeyChecking: boolean;
  preventDataExport: boolean;
}

export const DEFAULT_ISOLATION_RULES: WorkspaceIsolationRules = {
  disableSftp: false,
  disableTelnet: true,
  strictHostKeyChecking: false,
  preventDataExport: false,
};

const UNINITIALIZED_RULES: WorkspaceIsolationRules = {
  disableSftp: false,
  disableTelnet: false,
  strictHostKeyChecking: false,
  preventDataExport: false,
};

export function parseWorkspaceIsolationRules(preferences: unknown): WorkspaceIsolationRules {
  if (!preferences) return { ...DEFAULT_ISOLATION_RULES };
  try {
    const parsed = typeof preferences === 'string' ? JSON.parse(preferences) : preferences;
    const rules = parsed && typeof parsed === 'object' ? (parsed as Record<string, any>).isolationRules : null;
    if (!rules || typeof rules !== 'object') return { ...DEFAULT_ISOLATION_RULES };
    return {
      disableSftp: rules.disableSftp === true,
      disableTelnet: typeof rules.disableTelnet === 'boolean' ? rules.disableTelnet : DEFAULT_ISOLATION_RULES.disableTelnet,
      strictHostKeyChecking: rules.strictHostKeyChecking === true,
      preventDataExport: rules.preventDataExport === true,
    };
  } catch {
    return { ...DEFAULT_ISOLATION_RULES };
  }
}

/**
 * Resolves the effective isolation rules for the specified (or active) workspace.
 * Falls back to permissive rules only when the workspace store has not been initialized
 * (for example, in isolated unit tests that mock out Electron/database layers).
 */
export function getWorkspaceIsolationRules(workspaceId?: string): WorkspaceIsolationRules {
  try {
    const workspaces = DatabaseManager.getWorkspaces();
    if (!Array.isArray(workspaces) || workspaces.length === 0) {
      return { ...UNINITIALIZED_RULES };
    }
    const targetId = typeof workspaceId === 'string' && workspaceId ? workspaceId : getActiveWorkspaceId();
    const workspace = workspaces.find((w: { id: string }) => w.id === targetId);
    if (!workspace) return { ...DEFAULT_ISOLATION_RULES };
    return parseWorkspaceIsolationRules(workspace.preferences);
  } catch (error) {
    if (!process.env.VITEST) {
      console.warn('[WorkspacePolicy] Could not read workspace isolation rules:', error);
    }
    return { ...UNINITIALIZED_RULES };
  }
}
