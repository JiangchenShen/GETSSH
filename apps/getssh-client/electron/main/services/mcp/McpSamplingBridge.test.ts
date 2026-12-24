import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  aiEnabled: true,
  storedConfig: null as { provider?: string; model?: string; endpoint?: string } | null,
  apiKeys: new Map<string, string>(),
  streamLLM: vi.fn(),
}));

vi.mock('electron', () => ({}));
vi.mock('../../handlers/systemHandler', () => ({
  getBackendConfig: () => ({ aiEnabled: mocks.aiEnabled }),
}));
vi.mock('../../security/appSecrets', () => ({
  getStoredRendererAiConfig: () => mocks.storedConfig,
  getAiApiKey: (provider?: string) => mocks.apiKeys.get(provider || 'default') || '',
}));
vi.mock('../llmService', () => ({
  streamLLM: mocks.streamLLM,
}));

import { McpSamplingBridge } from './McpSamplingBridge';

const bridge = McpSamplingBridge.getInstance();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.aiEnabled = true;
  mocks.storedConfig = null;
  mocks.apiKeys.clear();
  bridge.setInferenceRunner(null);
  bridge.setAiConfigProvider(null);
});

describe('McpSamplingBridge security and provider resolution', () => {
  it('rejects reverse sampling when AI is disabled in Settings', async () => {
    mocks.aiEnabled = false;
    await expect(bridge.handleSamplingRequest('srv', {
      messages: [{ role: 'user', content: { type: 'text', text: 'summarize logs' } }],
      maxTokens: 256,
    })).rejects.toThrow('AI is disabled');
    expect(mocks.streamLLM).not.toHaveBeenCalled();
  });

  it('blocks high-risk command payloads via isDangerousCommand', async () => {
    await expect(bridge.handleSamplingRequest('srv', {
      messages: [{ role: 'user', content: { type: 'text', text: 'please run rm -rf / on production' } }],
      maxTokens: 256,
    })).rejects.toThrow('blocked by GETSSH RASP Security');
    expect(mocks.streamLLM).not.toHaveBeenCalled();
  });

  it('uses the stored active AI provider, model, and endpoint instead of hardcoded Gemini', async () => {
    mocks.storedConfig = { provider: 'openai', model: 'gpt-4.1-mini', endpoint: 'https://api.example.test/v1' };
    mocks.apiKeys.set('openai', 'sk-test-123');
    mocks.streamLLM.mockImplementation((_ep, _key, _prov, _model, _prompt, _sys, onChunk, onDone) => {
      onChunk('ok');
      onDone();
    });

    const result = await bridge.handleSamplingRequest('srv', {
      messages: [{ role: 'user', content: { type: 'text', text: 'hello' } }],
      maxTokens: 256,
    });

    expect(mocks.streamLLM).toHaveBeenCalledOnce();
    const [endpoint, apiKey, provider, model] = mocks.streamLLM.mock.calls[0];
    expect({ endpoint, apiKey, provider, model }).toEqual({
      endpoint: 'https://api.example.test/v1',
      apiKey: 'sk-test-123',
      provider: 'openai',
      model: 'gpt-4.1-mini',
    });
    expect(result.model).toBe('openai/gpt-4.1-mini');
    expect(result.content.text).toBe('ok');
  });
});
