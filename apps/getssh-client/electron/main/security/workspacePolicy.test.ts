import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  activeWorkspaceId: 'ws-a',
  workspaces: [] as Array<{ id: string; preferences?: string | null }>,
  profilesByWs: new Map<string, any[]>(),
  showSaveDialog: vi.fn(),
  isMainWebContents: vi.fn(() => true),
}));

vi.mock('electron', () => ({
  dialog: { showSaveDialog: mocks.showSaveDialog, showOpenDialog: vi.fn() },
}));
vi.mock('../windowRegistry', () => ({
  isMainWebContents: mocks.isMainWebContents,
}));
vi.mock('../handlers/workspaceHandler', () => ({
  getActiveWorkspaceId: () => mocks.activeWorkspaceId,
}));
vi.mock('../services/DatabaseManager', () => ({
  DatabaseManager: {
    getWorkspaces: () => mocks.workspaces,
    getProfiles: (wsId: string) => mocks.profilesByWs.get(wsId) ?? [],
  },
}));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ISOLATION_RULES,
  getWorkspaceIsolationRules,
  parseWorkspaceIsolationRules,
} from './workspacePolicy';
import { registerProfileHandlers } from '../handlers/profileHandler';

type Handler = (event: unknown, ...args: unknown[]) => Promise<any>;
const profileHandlers = new Map<string, Handler>();
registerProfileHandlers({ handle: (channel: string, run: Handler) => profileHandlers.set(channel, run) } as any);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.activeWorkspaceId = 'ws-a';
  mocks.workspaces = [];
  mocks.profilesByWs.clear();
  mocks.isMainWebContents.mockReturnValue(true);
});

describe('workspacePolicy isolation rules', () => {
  it('defaults disableTelnet to true when preferences omit isolationRules', () => {
    expect(parseWorkspaceIsolationRules(null)).toEqual(DEFAULT_ISOLATION_RULES);
    expect(parseWorkspaceIsolationRules('{}')).toEqual({
      disableSftp: false,
      disableTelnet: true,
      strictHostKeyChecking: false,
      preventDataExport: false,
    });
  });

  it('respects explicit overrides in workspace preferences', () => {
    const rules = parseWorkspaceIsolationRules(JSON.stringify({
      isolationRules: {
        disableSftp: true,
        disableTelnet: false,
        strictHostKeyChecking: true,
        preventDataExport: true,
      },
    }));
    expect(rules).toEqual({
      disableSftp: true,
      disableTelnet: false,
      strictHostKeyChecking: true,
      preventDataExport: true,
    });
  });

  it('resolves rules per requested workspace ID', () => {
    mocks.workspaces = [
      { id: 'ws-a', preferences: JSON.stringify({ isolationRules: { disableTelnet: false, strictHostKeyChecking: false } }) },
      { id: 'ws-b', preferences: JSON.stringify({ isolationRules: { disableTelnet: true, strictHostKeyChecking: true, preventDataExport: true } }) },
    ];
    expect(getWorkspaceIsolationRules('ws-a').disableTelnet).toBe(false);
    expect(getWorkspaceIsolationRules('ws-b')).toMatchObject({
      disableTelnet: true,
      strictHostKeyChecking: true,
      preventDataExport: true,
    });
  });
});

describe('export-profiles isolation enforcement', () => {
  it('blocks export immediately when active workspace has preventDataExport enabled', async () => {
    mocks.workspaces = [
      { id: 'ws-a', preferences: JSON.stringify({ isolationRules: { preventDataExport: true } }) },
    ];
    const result = await profileHandlers.get('export-profiles')!({ sender: {} });
    expect(result).toEqual({ success: false, reason: 'export_disabled' });
    expect(mocks.showSaveDialog).not.toHaveBeenCalled();
  });

  it('skips profiles from other workspaces whose preventDataExport is enabled', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'getssh-export-test-'));
    const outFile = path.join(tmpDir, 'export.json');
    try {
      mocks.workspaces = [
        { id: 'ws-a', preferences: JSON.stringify({ isolationRules: { preventDataExport: false } }) },
        { id: 'ws-secret', preferences: JSON.stringify({ isolationRules: { preventDataExport: true } }) },
      ];
      mocks.profilesByWs.set('ws-a', [{ name: 'pub', host: 'pub.example', port: 22 }]);
      mocks.profilesByWs.set('ws-secret', [{ name: 'priv', host: 'priv.internal', port: 22 }]);
      mocks.showSaveDialog.mockResolvedValue({ canceled: false, filePath: outFile });

      const result = await profileHandlers.get('export-profiles')!({ sender: {} });
      expect(result).toEqual({ success: true, count: 1 });
      const written = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      expect(written.profiles).toHaveLength(1);
      expect(written.profiles[0].host).toBe('pub.example');
      expect(written.profiles[0].workspaceId).toBe('ws-a');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects non-main senders on export-profiles', async () => {
    mocks.isMainWebContents.mockReturnValue(false);
    const result = await profileHandlers.get('export-profiles')!({ sender: {} });
    expect(result).toEqual({ success: false, reason: 'unauthorized' });
    expect(mocks.showSaveDialog).not.toHaveBeenCalled();
  });
});
