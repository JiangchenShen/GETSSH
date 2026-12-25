// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createInstance, type i18n } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import enUS from '../locales/en-US.json';
import zhCN from '../locales/zh-CN.json';
import { __setEditionForTests, getAppEdition, isFusionEdition, isLiteEdition } from './edition';
import { HomeNavigation } from '../components/HomeNavigation';
import { StatusBar } from '../components/StatusBar';
import { SettingsView } from '../components/SettingsView';
import { useAppStore } from '../store/appStore';

let container: HTMLDivElement;
let root: Root;
let translation: i18n;

beforeEach(async () => {
  vi.clearAllMocks();
  __setEditionForTests(null);
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  translation = createInstance();
  await translation.use(initReactI18next).init({
    resources: { 'en-US': enUS, 'zh-CN': zhCN },
    lng: 'en-US',
    fallbackLng: 'en-US',
    interpolation: { escapeValue: false },
  });
  window.electronAPI = {
    getEnvInfo: () => ({ electron: '44.10.0', chrome: '152.0', node: '24.22.1', platform: 'darwin', arch: 'arm64', edition: 'fusion' }),
    getSentinelStatus: vi.fn().mockResolvedValue({ status: 'secure', lastPing: Date.now() }),
  } as unknown as Window['electronAPI'];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  __setEditionForTests(null);
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = (node: React.ReactElement) => act(async () => root.render(<I18nextProvider i18n={translation}>{node}</I18nextProvider>));

describe('FUSION and LITE edition gating', () => {
  it('defaults to FUSION and exposes AI navigation and settings', async () => {
    expect(getAppEdition()).toBe('fusion');
    expect(isFusionEdition()).toBe(true);
    expect(isLiteEdition()).toBe(false);

    await render(<HomeNavigation onHome={() => {}} onHosts={() => {}} hostsOpen={false} poll={false} />);
    expect(container.textContent).toContain(translation.t('statusBar.ai'));

    await render(<StatusBar pollSentinel={false} />);
    expect(container.textContent).toContain(translation.t('statusBar.ai'));

    await render(<SettingsView settingsActiveTab="System" setSettingsActiveTab={() => {}} />);
    expect(container.textContent).toContain('AI & Integrations');
  });

  it('removes AI entry points from navigation, status bar, settings, and store in LITE', async () => {
    __setEditionForTests('lite');
    expect(getAppEdition()).toBe('lite');
    expect(isLiteEdition()).toBe(true);
    expect(isFusionEdition()).toBe(false);

    useAppStore.getState().setIsAiCenterOpen(true);
    expect(useAppStore.getState().isAiCenterOpen).toBe(false);

    await render(<HomeNavigation onHome={() => {}} onHosts={() => {}} hostsOpen={false} poll={false} />);
    expect(container.textContent).not.toContain(translation.t('statusBar.ai'));
    expect(container.textContent).toContain(translation.t('statusBar.plugins'));

    await render(<StatusBar pollSentinel={false} />);
    expect(container.textContent).not.toContain(translation.t('statusBar.ai'));
    expect(container.textContent).toContain(translation.t('statusBar.plugins'));

    await render(<SettingsView settingsActiveTab="AI" setSettingsActiveTab={() => {}} />);
    expect(container.textContent).not.toContain('AI & Integrations');
    expect(container.textContent).toContain('General');
  });
});
