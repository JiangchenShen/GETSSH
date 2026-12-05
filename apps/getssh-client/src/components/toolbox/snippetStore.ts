import { create } from 'zustand';
import { useAppLockStore } from '../../store/appLockStore';

const storageKey = 'toolbox.snippets.v1';

export interface Snippet {
  id: string;
  name: string;
  code: string;
}

interface SnippetStore {
  snippets: Snippet[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  saving: boolean;
  load: () => Promise<void>;
  update: (change: (snippets: Snippet[]) => Snippet[]) => Promise<boolean>;
}

function isSnippet(value: unknown): value is Snippet {
  return !!value && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string'
    && 'name' in value && typeof value.name === 'string'
    && 'code' in value && typeof value.code === 'string';
}

const isAppReady = () => useAppLockStore.getState().state?.phase === 'ready';

export const useSnippetStore = create<SnippetStore>((set, get) => ({
  snippets: [],
  status: 'idle',
  saving: false,
  load: async () => {
    const { status } = get();
    if (status === 'ready' || status === 'loading' || !isAppReady()) return;
    set({ status: 'loading' });
    try {
      const raw = await window.electronAPI.getGlobalSetting(storageKey);
      if (!isAppReady()) {
        set({ status: 'idle' });
        return;
      }
      const parsed: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(isSnippet)) {
        set({ status: 'error' });
        return;
      }
      set({ status: 'ready', snippets: parsed });
    } catch {
      set({ status: 'error' });
    }
  },
  update: async change => {
    const { status, saving, snippets } = get();
    if (status !== 'ready' || saving || !isAppReady()) return false;
    const next = change(snippets);
    const encoded = JSON.stringify(next);
    set({ saving: true });
    try {
      const result = await window.electronAPI.setGlobalSetting(storageKey, encoded);
      // The settings API can acknowledge a write while the app locks. Verify it reached storage.
      if (!result.success) return false;
      if (await window.electronAPI.getGlobalSetting(storageKey) !== encoded) {
        set({ status: 'idle' });
        return false;
      }
      set({ snippets: next });
      return true;
    } catch {
      set({ status: 'idle' });
      return false;
    } finally {
      set({ saving: false });
    }
  },
}));
