export interface AiRequest {
  requestId: string;
  conversationId?: string;
  prompt: string;
  contextData?: {
    workspaceName: string;
    sessionId?: string;
    sessionName?: string;
    terminalBuffer?: string; // Automatically extracted terminal history
    language?: string;
    personaContent?: string;
    runbooks: Array<{
      name: string;
      description: string;
      dangerLevel: string;
    }>;
    aiSearchEnabled?: boolean;
  };
  mode?: 'readonly' | 'assistant' | 'agent_semi' | 'agent_full';
  endpoint?: string;
  apiKey?: string;
  provider?: string;
  model?: string;
  thinkingEffort?: 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  aiMaxTokens?: number;
  searchConfig?: any;
}

export interface StreamPayload {
  chunk: string;
  isDone: boolean;
  error?: string;
}


export interface AiResponse {
  success: boolean;
  data?: any;
  _audit?: {
    sanitizedPrompt: string;
    sanitizedContext: string;
  };
}

/**
 * AI Bridge SDK
 * The pure data pipeline connecting the React Frontend with the Main Process Ocean Sentinel.
 * Strictly decoupled from any UI components.
 */
/** Chats per page of the list, and the most the list holds. A chat in the list has no messages yet. */
const CHAT_PAGE = 200;
const MAX_LISTED_CHATS = 2000;
/** Messages read when a chat is opened, and per "earlier messages" page. */
const MESSAGE_PAGE = 200;

export class AiBridge {
  /**
   * Invokes the privileged AI gateway.
   * This method will securely sanitize and proxy the request to the cloud LLM via the backend,
   * while streaming back the response via the onChunk callback.
   */
  static async invokePrivileged(
    request: AiRequest,
    onChunk?: (payload: StreamPayload) => void,
    onApprovalRequest?: (command: string, requestId: string) => void
  ): Promise<AiResponse> {
    try {
      if (!window.electronAPI || !window.electronAPI.ai) {
        throw new Error('Security Error: AI Bridge is not available in the current context.');
      }

      let unsubscribeChunk: (() => void) | undefined;
      let unsubscribeApproval: (() => void) | undefined;
      
      // Setup the stream listener before making the invoke call
      if (onChunk) {
        unsubscribeChunk = window.electronAPI.ai.onStreamChunk(request.requestId, (payload) => {
          onChunk(payload);
          // Automatically clean up listener when stream finishes
          if (payload.isDone) {
            if (unsubscribeChunk) unsubscribeChunk();
            if (unsubscribeApproval) unsubscribeApproval();
          }
        });
      }

      if (onApprovalRequest && window.electronAPI.ai.onAgentApprovalRequest) {
        // payload.requestId is the per-command approval id; payload.streamRequestId names the stream it belongs to.
        unsubscribeApproval = window.electronAPI.ai.onAgentApprovalRequest((payload) => {
          if (payload.streamRequestId === request.requestId) {
             onApprovalRequest(payload.command, payload.requestId);
          }
        });
      }

      // Sends the request to the Main Process Gateway for sanitization and origin verification
      const response = await window.electronAPI.ai.invokePrivileged(request);
      
      if (!response.success) {
        if (unsubscribeChunk) unsubscribeChunk();
        if (unsubscribeApproval) unsubscribeApproval();
        throw new Error((response as { error?: string }).error || 'AI Gateway invocation failed or blocked.');
      }

      return response;
    } catch (error) {
      console.error('[AiBridge] 🔴 AI Pipeline invocation failed. Ocean Sentinel may have blocked the request:', error);
      throw error;
    }
  }

  /**
   * Fetches the live list of models securely via the Main Process Gateway.
   * This ensures the API key is retrieved from the secure Vault on disk.
   */
  static async getModels(request: Omit<AiRequest, 'requestId' | 'prompt'>): Promise<string[]> {
    const { provider, endpoint } = request;

    try {
      if (!window.electronAPI || !window.electronAPI.ai) {
        throw new Error('Security Error: AI Bridge is not available in the current context.');
      }
      
      const response = await window.electronAPI.ai.getModels({ endpoint, provider });
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch models from AI Gateway.');
      }
      
      // The backend returns a raw list of models (except for gemini which might need some mapping, 
      // but llmService.fetchAvailableModels already maps it properly)
      let models = response.models || [];
      if (provider === 'gemini') {
        models = models.sort();
      }
      return models;
    } catch (error: any) {
      console.error('[AiBridge] 🔴 Failed to fetch models from provider API:', error);
      throw new Error(`Failed to fetch models: ${error.message}`);
    }
  }

  /**
   * Commands the backend to securely zero-out all memory associated with a workspace.
   */
  static async clearHistory(workspaceId: string): Promise<void> {
    try {
      if (!window.electronAPI || !window.electronAPI.ai) {
        throw new Error('Security Error: AI Bridge is not available in the current context.');
      }

      const response = await window.electronAPI.ai.clearHistory(workspaceId);
      
      if (!response.success) {
        throw new Error('Failed to zero-out workspace memory.');
      }
      
      console.info(`[AiBridge] 🟡 Memory for workspace ${workspaceId} successfully zeroed out.`);
    } catch (error) {
      console.error('[AiBridge] 🔴 Memory zero-out failed:', error);
      throw error;
    }
  }

  // ── SQLite Persistence ──────────────────────────────────────────────────
  /** Every chat of the workspace without its messages, a page at a time, up to MAX_LISTED_CHATS. */
  static async listSessions(): Promise<any[]> {
    if (!window.electronAPI || !window.electronAPI.ai) return [];
    const sessions: any[] = [];
    let cursor: string | null = null;
    do {
      const res = await window.electronAPI.ai.listSessions(CHAT_PAGE, cursor);
      if (!res.success) break;
      sessions.push(...(res.sessions ?? []));
      cursor = res.next ?? null;
    } while (cursor && sessions.length < MAX_LISTED_CHATS);
    return sessions;
  }

  /** The newest messages of a chat before `before` (from the end when null), oldest first. */
  static async getMessages(sessionId: string, before: string | null = null): Promise<{ messages: any[]; before: string | null } | null> {
    if (!window.electronAPI || !window.electronAPI.ai) return null;
    const res = await window.electronAPI.ai.getMessages(sessionId, MESSAGE_PAGE, before);
    return res.success ? { messages: res.messages ?? [], before: res.before ?? null } : null;
  }

  static async createSession(id: string, title: string, timestamp: number): Promise<boolean> {
    if (!window.electronAPI || !window.electronAPI.ai) return false;
    const res = await window.electronAPI.ai.createSession(id, title, timestamp);
    return res.success;
  }

  static async saveMessage(msg: any): Promise<boolean> {
    if (!window.electronAPI || !window.electronAPI.ai) return false;
    const res = await window.electronAPI.ai.saveMessage(msg);
    return res.success;
  }

  static async deleteSession(id: string): Promise<boolean> {
    if (!window.electronAPI || !window.electronAPI.ai) return false;
    const res = await window.electronAPI.ai.deleteSession(id);
    return res.success;
  }

  static async updateSessionTitle(id: string, title: string): Promise<boolean> {
    if (!window.electronAPI || !window.electronAPI.ai) return false;
    const res = await window.electronAPI.ai.updateSessionTitle(id, title);
    return res.success;
  }

  static async testSearch(config: any): Promise<{success: boolean, count?: number, error?: string}> {
    if (!window.electronAPI || !window.electronAPI.ai) return { success: false, error: 'Electron API unavailable' };
    const res = await window.electronAPI.ai.testSearch(config);
    return res;
  }
}
