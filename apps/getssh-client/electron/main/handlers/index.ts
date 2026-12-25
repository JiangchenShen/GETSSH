import { BrowserWindow } from 'electron';
import { registerCryptoHandlers } from './cryptoHandler';
import { registerKeystoreHandlers } from './keystoreHandler';
import { registerStoreHandlers } from './storeHandler';
import { registerSshHandlers } from './sshHandler';
import { registerTerminalPasteHandler } from './terminalPasteHandler';
import { registerSftpHandlers } from './sftpHandler';
import { registerProfileHandlers } from './profileHandler';
import { registerSystemHandlers } from './systemHandler';
import { registerThemeHandlers } from './themeHandler';
import { registerWindowHandlers } from './windowHandler';
import { registerAiHandlers } from './aiHandler';
import { setupWorkspaceHandlers } from './workspaceHandler';
import { registerAgentHandlers } from '../services/AgentExecutor';
import { registerAppHandlers } from './appHandler';
import { registerMcpHandlers } from './mcpHandler';
import { registerAssetFolderHandlers } from './assetFolderHandler';
import { registerLegacyImportHandlers } from './legacyImportHandler';
import { isFusionEdition } from '../edition';

/**
 * Central Registry for all Main Process IPC handlers.
 * Promotes Domain-Driven Design and keeps the main entry file clean.
 */
export function registerAllIpcHandlers(ipcMain: Electron.IpcMain, app: Electron.App, getWin: () => BrowserWindow | null) {
  // Security/Crypto Handlers
  registerCryptoHandlers(ipcMain, app);
  registerKeystoreHandlers(ipcMain);
  registerStoreHandlers(ipcMain);
  
  // Connection Handlers
  registerSshHandlers(ipcMain, app, getWin);
  registerTerminalPasteHandler(ipcMain);
  registerSftpHandlers(ipcMain);
  
  // Storage Handlers
  registerProfileHandlers(ipcMain);
  registerAssetFolderHandlers(ipcMain, getWin);
  // Server profiles saved by GETSSH 2.0
  registerLegacyImportHandlers(ipcMain);
  
  // System/App Lifecycle Handlers
  registerSystemHandlers(ipcMain, app, getWin);
  
  // UI/Theme Handlers
  registerThemeHandlers(ipcMain, getWin);
  
  // Window/Native OS Interactions
  registerWindowHandlers(ipcMain, getWin);

  // Workspace 2.0 Engine
  setupWorkspaceHandlers();

  // App-Level Settings Engine
  registerAppHandlers();

  if (isFusionEdition()) {
    // AI Center Security Gateway
    registerAiHandlers(ipcMain, getWin);

    // Agentic Execution Shell & TECTONIUM Integration
    registerAgentHandlers(ipcMain);

    // Model Context Protocol (MCP) Integration
    registerMcpHandlers(ipcMain);
  }
}
