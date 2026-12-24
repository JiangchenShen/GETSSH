import { useMemo } from 'react';
import { useAppLockStore } from '../../store/appLockStore';
import { useAppStore } from '../../store/appStore';
import { savedProfiles, useSessionStore } from '../../store/sessionStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { ToolboxProxy, ToolboxTarget } from '../../types/toolbox';

export function useToolboxTargets(): { workspaceId: string; targets: ToolboxTarget[] } {
  const workspaceId = useWorkspaceStore(state => state.activeWorkspaceId);
  const ready = useWorkspaceStore(state => !state.isSwitching && !state.isVaultLocked);
  const unlocked = useAppLockStore(state => state.state?.phase === 'ready');
  const profiles = useSessionStore(state => state.sessions);
  const profilesWorkspaceId = useSessionStore(state => state.profilesWorkspaceId);
  const targets = useMemo(() => {
    if (!ready || !unlocked || workspaceId !== profilesWorkspaceId) return [];
    return savedProfiles(profiles).flatMap(profile => {
      if (!profile.id || !profile.host || profile.protocol === 'local' || profile.protocol === 'telnet') return [];
      return [{
        id: profile.id,
        host: profile.host,
        port: profile.port || 22,
        username: profile.username,
        name: profile.alias || profile.host,
        group: profile.group,
        strictHostKeyChecking: profile.strictHostKeyChecking,
      }];
    });
  }, [profiles, profilesWorkspaceId, ready, unlocked, workspaceId]);
  return { workspaceId, targets };
}

export function toolboxAddress(target: ToolboxTarget): string {
  const host = target.host.includes(':') && !target.host.startsWith('[') ? `[${target.host}]` : target.host;
  return `${target.username ? target.username + '@' : ''}${host}:${target.port}`;
}

export function useToolboxProxy(): ToolboxProxy | undefined {
  const type = useAppStore(state => state.appConfig.proxyType);
  const host = useAppStore(state => state.appConfig.proxyHost);
  const port = useAppStore(state => state.appConfig.proxyPort);
  return type === 'none' ? undefined : { type, host, port };
}
