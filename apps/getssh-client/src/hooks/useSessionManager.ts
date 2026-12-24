import { useTranslation } from 'react-i18next';
import { unlockActiveWorkspaceWithPassword } from '../lib/workspaceUnlock';
import { callTidal, savedProfiles, useSessionStore, type PaneLeaf, type SessionProfile } from '../store/sessionStore';
import { useAppStore } from '../store/appStore';
import { useCryptoStore } from '../store/cryptoStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { findLeaf, findWelcomePane, updateLeafInTree } from '../utils/paneHelpers';
import { buildConnectionConfig, buildStartupCommand, stripConnectionSecrets } from '../utils/connectionProfile';

export const useSessionManager = () => {
  const { t } = useTranslation();

  const sessions = useSessionStore(state => state.sessions);
  const setSessions = useSessionStore(state => state.setSessions);
  const selectedSessionIndex = useSessionStore(state => state.selectedSessionIndex);
  const setSelectedSessionIndex = useSessionStore(state => state.setSelectedSessionIndex);
  const setActiveTabId = useSessionStore(state => state.setActiveTabId);
  const setActivePaneId = useSessionStore(state => state.setActivePaneId);
  const setTabs = useSessionStore(state => state.setTabs);
  const setConnecting = useSessionStore(state => state.setConnecting);
  const setError = useSessionStore(state => state.setError);

  const appConfig = useAppStore(state => state.appConfig);
  const setCryptoMode = useCryptoStore(state => state.setCryptoMode);

  // The main process refuses the save while the workspace is locked; no password travels with it.
  const syncProfiles = async (updatedSessions: SessionProfile[]) => {
    setSessions(updatedSessions);
    const workspaceId = useWorkspaceStore.getState().activeWorkspaceId;
    if (useSessionStore.getState().profilesWorkspaceId !== workspaceId) return;
    await window.electronAPI.saveProfiles({ payload: savedProfiles(updatedSessions), workspaceId });
  };

  const handleSetup = async (pwd: string) => {
    const workspaceId = useWorkspaceStore.getState().activeWorkspaceId;
    const result = await window.electronAPI.workspace.setPassword({ workspaceId, password: pwd });
    if (!result.ok) return false;
    useCryptoStore.getState().setWorkspaceUnprotected(false);
    setCryptoMode('idle');
    return true;
  };

  const handleUnlock = (pwd: string) => unlockActiveWorkspaceWithPassword(pwd);

  // Sidebar calls (event, session) and asks here; Command Center calls (session) after its own two-step confirm.
  const deleteSession = (eventOrSession: React.MouseEvent | SessionProfile, sidebarSession?: SessionProfile) => {
    const fromSidebar = typeof (eventOrSession as React.MouseEvent).stopPropagation === 'function';
    const targetSession = fromSidebar ? sidebarSession : eventOrSession as SessionProfile;
    if (fromSidebar) (eventOrSession as React.MouseEvent).stopPropagation();
    if (!targetSession) return;
    const index = sessions.findIndex(s => s === targetSession || (!!targetSession.id && s.id === targetSession.id));
    if (index === -1) return;
    if (fromSidebar && !window.confirm(t('common.confirmDelete'))) return;
    const updated = [...sessions];
    updated.splice(index, 1);
    syncProfiles(updated);
    if (selectedSessionIndex === index) {
      setSelectedSessionIndex(null);
    } else if (selectedSessionIndex !== null && selectedSessionIndex > index) {
      setSelectedSessionIndex(selectedSessionIndex - 1);
    }
  };

  const toggleAutoStart = (e: React.MouseEvent, targetSession: any) => {
    e.stopPropagation();
    const index = sessions.findIndex(s => s === targetSession);
    if (index === -1) return;
    const updated = [...sessions];
    updated[index] = { ...updated[index], autoStart: !updated[index].autoStart };
    syncProfiles(updated);
  };

  const handleConnect = async (targetSession: any) => {
    // Read synchronously: a second click can arrive before React renders the disabled state.
    const { connecting, tabs, activeTabId: originTabId, activePaneId: originPaneId, selectedSessionIndex: originEditor } = useSessionStore.getState();
    if (connecting) return;
    const connectionWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;
    const destinationTab = (candidates: typeof tabs) => candidates.find(tab => tab.id === originTabId
      && !tab.isTornOff && (tab.workspaceId ?? connectionWorkspaceId) === connectionWorkspaceId);
    const originTree = destinationTab(tabs)?.paneTree;
    const activeLeaf = originTree && originPaneId ? findLeaf(originTree, originPaneId) : null;
    const destinationPaneId = originTree
      ? (activeLeaf?.paneType === 'welcome' ? activeLeaf : findWelcomePane(originTree))?.paneId
      : undefined;
    const stayedInWorkspace = () => useWorkspaceStore.getState().activeWorkspaceId === connectionWorkspaceId;
    const canReveal = () => {
      const current = useSessionStore.getState();
      return stayedInWorkspace() && current.activeTabId === originTabId
        && current.activePaneId === originPaneId && current.selectedSessionIndex === originEditor;
    };
    const reportFailure = (reason: string) => {
      if (!stayedInWorkspace()) return;
      const missingSavedCredential = reason === 'The saved credentials could not be read (not_found)'
        || (Boolean(targetSession.privateKeyPath) && reason === 'The saved credentials could not be read (io)');
      const message = missingSavedCredential
        ? t(targetSession.keyId ? 'connection.savedKeyUnavailable'
          : targetSession.privateKeyPath ? 'connection.keyFileUnavailable' : 'connection.savedCredentialsUnavailable')
        : reason;
      setError(message);
      if (missingSavedCredential && originEditor === null && canReveal() && targetSession.id) {
        const workspace = useWorkspaceStore.getState();
        const current = useSessionStore.getState();
        const index = current.sessions.findIndex(profile => profile.id === targetSession.id && !profile.isDraft && !profile.isQuickConnect);
        if (!workspace.isSwitching && !workspace.isVaultLocked
            && current.profilesWorkspaceId === connectionWorkspaceId && index >= 0) {
          setSelectedSessionIndex(index);
          return;
        }
      }
      // Direct connections from Command Center have no form to show their error in a split.
      if (originTabId && originEditor === null) {
        useAppStore.getState().addToast(message, 'error');
      }
    };
    setError(null);
    setConnecting(true);

    const config = {
      ...buildConnectionConfig(targetSession, appConfig),
      profileId: targetSession.isQuickConnect ? undefined : targetSession.id,
      workspaceId: connectionWorkspaceId,
    };
    
    const payload = { ...config, enableAuditLogging: appConfig.enableAuditLogging };
    try {
      const res = await window.electronAPI.sshConnect(payload);
      if (!res.success || !res.sessionId) {
        reportFailure(res.error === 'Host denied (verification failed)' ? t('connection.hostDenied') : res.error || t('connection.failed'));
        return;
      }

      const workspaceHooks = config.protocol === 'ssh'
        ? useWorkspaceStore.getState().workspaces?.find(w => w.id === connectionWorkspaceId)?.preferences?.envHooks
        : undefined;
      const startupCommand = buildStartupCommand(targetSession, workspaceHooks);
      if (stayedInWorkspace() && startupCommand && window.confirm(t('connection.confirmStartup', { command: startupCommand }))) {
        window.electronAPI.sshWrite(res.sessionId, `${startupCommand}\n`);
      }
      const tabTitle = targetSession.alias || `${config.username}@${config.host}`;
      const rootPaneId = res.sessionId;
      // Leaf configs reach tidal-engine and every window: never with credentials (the tab config may keep them).
      const paneConfig = stripConnectionSecrets(config);
      const paneTree: PaneLeaf = { type: 'leaf', paneId: rootPaneId, paneType: 'terminal', sessionId: res.sessionId, config: paneConfig };

      const tree = destinationTab(useSessionStore.getState().tabs)?.paneTree;
      const destination = tree && destinationPaneId ? findLeaf(tree, destinationPaneId) : null;
      let attached = false;
      if (destination?.paneType === 'welcome') {
        // Keep the original split destination even if another pane gains focus during login.
        const result = await callTidal('replace pane with terminal', window.electronAPI.tidalReplacePane(destination.paneId, 'terminal', res.sessionId, JSON.stringify(paneConfig)));
        if (result.success) {
          attached = true;
          const latestTabs = useSessionStore.getState().tabs;
          const tab = destinationTab(latestTabs);
          const current = tab?.paneTree ? findLeaf(tab.paneTree, destination.paneId) : null;
          // Tidal can broadcast the replacement before the invoke reply.
          if (current?.paneType === 'welcome') {
            setTabs(latestTabs.map(item => item === tab && item.paneTree ? {
              ...item,
              paneTree: updateLeafInTree(item.paneTree, destination.paneId, { paneType: 'terminal', sessionId: res.sessionId, config: paneConfig }),
            } : item));
          }
          if (current && canReveal()) {
            setSelectedSessionIndex(null);
            setActivePaneId(destination.paneId);
          }
        }
      }
      if (!attached) {
        setTabs([...useSessionStore.getState().tabs, {
          id: res.sessionId,
          title: tabTitle,
          config,
          workspaceId: connectionWorkspaceId,
          paneTree,
        }]);
        if (canReveal()) {
          setActiveTabId(res.sessionId);
          setActivePaneId(rootPaneId);
          setSelectedSessionIndex(null);
        }
        await callTidal('register terminal tab', window.electronAPI.tidalRegisterTab(res.sessionId, rootPaneId, res.sessionId, 'terminal', JSON.stringify(paneConfig), tabTitle, connectionWorkspaceId));
      }
      if (targetSession.isQuickConnect) {
        const current = useSessionStore.getState();
        current.setSessions(current.sessions.filter(session => session.id !== targetSession.id));
      }
    } catch (error) {
      reportFailure(error instanceof Error && error.message ? error.message : t('connection.failed'));
    } finally {
      setConnecting(false);
    }
  };

  const handleOpenPlugin = (plugin: any) => {
     // Manifests carry `getssh.pluginId` (not `id`); the pane needs a URL the getssh-plugin:// handler can serve.
     const pluginId: string | undefined = plugin?.getssh?.pluginId ?? plugin?.id ?? plugin?.name;
     if (!pluginId) return;
     const title = plugin.getssh?.name || plugin.displayName || plugin.name || plugin.title || 'Plugin';
     const pluginDir = typeof plugin.localPath === 'string' ? plugin.localPath.split(/[\\/]/).filter(Boolean).pop() : plugin.name;
     const pluginUrl = pluginDir && typeof plugin.main === 'string' && /\.html?$/i.test(plugin.main)
       ? `getssh-plugin://${pluginDir}/${plugin.main.replace(/^\.?\/+/, '')}`
       : undefined;
     const config = pluginUrl ? { pluginId, pluginUrl } : { pluginId };

     const { tabs, activeTabId, activePaneId } = useSessionStore.getState();
     const workspaceId = useWorkspaceStore.getState().activeWorkspaceId;
     const existingTab = tabs.find(t => (t.workspaceId ?? workspaceId) === workspaceId && t.config && 'pluginId' in t.config && t.config.pluginId === pluginId);
     if (existingTab) {
       setActiveTabId(existingTab.id);
       return;
     }

     const currentTab = tabs.find(t => t.id === activeTabId);
     let targetPaneId: string | null = null;
     if (currentTab && currentTab.paneTree) {
        if (activePaneId) {
            const activeLeaf = findLeaf(currentTab.paneTree, activePaneId);
            if (activeLeaf && activeLeaf.paneType === 'welcome') targetPaneId = activeLeaf.paneId;
        }
        if (!targetPaneId) {
            const welcomeLeaf = findWelcomePane(currentTab.paneTree);
            if (welcomeLeaf) targetPaneId = welcomeLeaf.paneId;
        }
     }

     if (targetPaneId) {
       setTabs(tabs.map(t => {
         if (t.id !== activeTabId || !t.paneTree) return t;
         return {
           ...t,
           workspaceId,
           paneTree: updateLeafInTree(t.paneTree, targetPaneId!, { paneType: 'plugin', sessionId: null, config }),
         };
       }));
       void callTidal('replace pane with plugin', window.electronAPI.tidalReplacePane(targetPaneId, 'plugin', null, JSON.stringify(stripConnectionSecrets(config))));
     } else {
       const newTabId = `plugin-${pluginId}-${Date.now()}`;
       const newPaneId = `pane-${Date.now()}`;
       setTabs([...tabs, {
         id: newTabId,
         title,
         config,
         workspaceId,
         paneTree: { type: 'leaf', paneId: newPaneId, paneType: 'plugin', sessionId: null, config }
       }]);
       setActiveTabId(newTabId);
       void callTidal('register plugin tab', window.electronAPI.tidalRegisterTab(newTabId, newPaneId, "", 'plugin', JSON.stringify(stripConnectionSecrets(config)), title, workspaceId));
     }
  };

  // tidal-engine owns the layout: it creates the new welcome leaf and broadcasts the tree.
  // The user then connects inside that leaf (handleConnect replaces it).
  const splitPane = async (paneId: string, direction: 'hsplit' | 'vsplit'): Promise<void> => {
    const res = await callTidal('split pane', window.electronAPI.tidalSplit(paneId, direction === 'hsplit' ? 'horizontal' : 'vertical'));
    if (!res.success || !res.newPaneId) {
      const reason = res.error || 'unknown';
      const message = reason === 'max_panes' ? t('pane.splitMaxPanes', 'A tab can hold at most 4 panes')
        : reason === 'direction_not_allowed' ? t('pane.splitDirectionNotAllowed', 'This pane cannot be split in that direction')
        : reason === 'tidal_engine_unavailable' ? t('pane.layoutEngineUnavailable', 'Pane layout engine is unavailable')
        : t('pane.splitFailed', { defaultValue: 'Split failed: {{reason}}', reason });
      useAppStore.getState().addToast(message, 'error');
      return;
    }
    // The invoke reply can overtake the sync broadcast; pull the tab so the new pane exists before focusing it.
    if (res.tabId) {
      const snapshot = await window.electronAPI.tidalGetTab(res.tabId).catch(() => null);
      if (snapshot) useSessionStore.getState().syncTidalTree(snapshot);
    }
    const state = useSessionStore.getState();
    const activeTab = state.tabs.find(t => t.id === state.activeTabId);
    if (activeTab?.paneTree && findLeaf(activeTab.paneTree, res.newPaneId)) state.setActivePaneId(res.newPaneId);
  };

  return {
    syncProfiles,
    handleSetup,
    handleUnlock,
    deleteSession,
    toggleAutoStart,
    handleConnect,
    handleOpenPlugin,
    splitPane
  };
};
