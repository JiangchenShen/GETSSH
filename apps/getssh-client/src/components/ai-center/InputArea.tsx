import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ClipboardPaste, 
  Send, 
  Brain, 
  Globe, 
  Bot, 
  Sparkles, 
  ChevronDown, 
  Check, 
  Shield, 
  MessageSquare,
  Search,
  Plus,
  ExternalLink,
  Cpu,
  RefreshCw
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { useAiStore } from '../../store/aiStore';
import { AiBridge } from '../../services/aiBridge';
import { useTranslation } from 'react-i18next';
import { settingButtonClass, settingFieldClass } from '../settings/SettingsControls';
import '../ManagementSurface.css';
import { 
  cleanModelId, 
  isConversationalModel, 
  formatModelDisplayName, 
  matchModelQuery, 
  isSameModel,
  defaultModelFor,
  isUsableEndpoint
} from '../../utils/aiModelUtils';

interface ModelItem {
  id: string;
  name: string;
  badge?: string;
  desc?: string;
  isCustom?: boolean;
}

const BASELINE_PRESETS: Record<string, ModelItem[]> = {
  gemini: [
    { id: 'gemini-3.7-flash', name: 'Gemini 3.7 Flash', badge: 'Interactions' },
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', badge: 'Long Context' },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', badge: 'Fast' },
    { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', badge: 'Multimodal' },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', badge: 'Lite' },
  ],
  openai: [
    { id: 'gpt-5.6-terra', name: 'GPT-5.6 Terra', badge: 'Balanced' },
    { id: 'gpt-5.6-sol', name: 'GPT-5.6 Sol', badge: 'Reasoning' },
    { id: 'gpt-5.6-luna', name: 'GPT-5.6 Luna', badge: 'Fast' },
    { id: 'gpt-4o', name: 'GPT-4o', badge: 'Omni' },
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini', badge: 'Mini' },
    { id: 'o3-mini', name: 'o3-mini', badge: 'Reasoning' },
  ],
  claude: [
    { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', badge: 'Adaptive' },
    { id: 'claude-opus-5', name: 'Claude Opus 5', badge: 'Deep' },
    { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', badge: 'Fast' },
    { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', badge: 'Classic' },
  ],
  ollama: [
    { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder', badge: 'Code' },
    { id: 'llama3.3:70b', name: 'Llama 3.3 (70B)', badge: 'Reasoning' },
    { id: 'deepseek-r1:14b', name: 'DeepSeek-R1 (14B)', badge: 'CoT' },
    { id: 'mistral:latest', name: 'Mistral', badge: 'Local' },
  ],
  custom: [
    { id: 'deepseek-r1', name: 'DeepSeek-R1', badge: 'Reasoning' },
    { id: 'deepseek-v3', name: 'DeepSeek-V3', badge: 'General' },
  ],
  deepseek: [
    { id: 'deepseek-v4-pro', name: 'DeepSeek-V4 Pro', badge: 'Pro' },
    { id: 'deepseek-v4-flash', name: 'DeepSeek-V4 Flash', badge: 'Flash' },
  ],
  zhipu: [
    { id: 'glm-5.3', name: 'GLM-5.3', badge: 'V5' },
    { id: 'glm-5.2', name: 'GLM-5.2', badge: 'V5' },
    { id: 'glm-4.7', name: 'GLM-4.7', badge: 'Fast' },
  ],
  kimi: [
    { id: 'kimi-k3', name: 'Kimi K3', badge: 'K3' },
    { id: 'kimi-k2.7-code', name: 'Kimi K2.7 Code', badge: 'Code' },
    { id: 'kimi-k2.6', name: 'Kimi K2.6', badge: 'Classic' },
  ],
  minimax: [
    { id: 'MiniMax-M3', name: 'MiniMax M3', badge: 'M3' },
    { id: 'MiniMax-M3.1-Flash', name: 'MiniMax M3.1 Flash', badge: 'Fast' },
  ],
  qwen: [
    { id: 'qwen3.8-max', name: 'Qwen3.8 Max', badge: 'Max' },
    { id: 'qwen3.7-plus', name: 'Qwen3.7 Plus', badge: 'Plus' },
    { id: 'qwen3.8-flash', name: 'Qwen3.8 Flash', badge: 'Fast' },
  ],
};

const PROVIDER_METADATA: Record<string, { zh: string; en: string }> = {
  gemini: { zh: 'Google Gemini', en: 'Google Gemini' },
  openai: { zh: 'OpenAI', en: 'OpenAI' },
  claude: { zh: 'Anthropic Claude', en: 'Anthropic Claude' },
  ollama: { zh: 'Ollama（本地）', en: 'Ollama (Local)' },
  deepseek: { zh: 'DeepSeek（深度求索）', en: 'DeepSeek' },
  zhipu: { zh: '智谱 GLM', en: 'Zhipu GLM' },
  kimi: { zh: '月之暗面 Kimi', en: 'Moonshot Kimi' },
  minimax: { zh: 'MiniMax', en: 'MiniMax' },
  qwen: { zh: '阿里云通义千问 Qwen', en: 'Alibaba Qwen' },
  custom: { zh: '自定义端点', en: 'Custom endpoint' },
};

const THINKING_LEVELS = [
  { id: 'none', zh: '关闭', en: 'Off', zhDesc: '不开启额外推理过程', enDesc: 'Direct response without reasoning tokens' },
  { id: 'low', zh: '轻量', en: 'Low', zhDesc: '简短思考，响应更快', enDesc: 'Brief reasoning for quicker replies' },
  { id: 'medium', zh: '均衡', en: 'Medium', zhDesc: '默认设置，平衡速度与推理深度', enDesc: 'Default balance of speed and depth' },
  { id: 'high', zh: '深度', en: 'High', zhDesc: '用于多步骤排障与日志分析', enDesc: 'Deeper analysis for multi-step troubleshooting' },
  { id: 'xhigh', zh: '更深', en: 'Extra high', zhDesc: '延长推理预算，适合复杂诊断', enDesc: 'Extended reasoning budget for complex issues' },
  { id: 'max', zh: '最大', en: 'Maximum', zhDesc: '使用模型允许的最大推理预算', enDesc: 'Maximum reasoning budget supported by the model' },
] as const;

const AGENT_MODES = [
  { id: 'readonly', icon: Shield, zh: '只读问答', en: 'Read-only Q&A', zhDesc: '仅根据提问回答，不读取终端也不执行命令', enDesc: 'Answer questions only without reading or running commands' },
  { id: 'assistant', icon: MessageSquare, zh: '感知助手', en: 'Context assistant', zhDesc: '可读取当前关联终端的输出，不执行命令', enDesc: 'Read output from the linked terminal without running commands' },
  { id: 'agent_semi', icon: Sparkles, zh: '审批执行', en: 'Approval mode', zhDesc: '起草排障命令，每条命令需您确认后执行', enDesc: 'Propose commands and wait for your confirmation before running' },
  { id: 'agent_full', icon: Bot, zh: '自动执行', en: 'Automatic mode', zhDesc: '自动读取终端并执行命令，无需逐条确认', enDesc: 'Run audited commands automatically without per-command prompts' },
] as const;

export const InputArea: React.FC<{
  prompt: string;
  setPrompt: React.Dispatch<React.SetStateAction<string>>;
  isGenerating: boolean;
  onSubmit: (e: React.FormEvent) => void;
  formId?: string;
}> = ({ prompt, setPrompt, isGenerating, onSubmit, formId = 'ai-chat-form' }) => {
  const { t, i18n } = useTranslation();
  const copy = (cn: string, en: string) => i18n.language?.startsWith('zh') ? cn : en;
  const appConfig = useAppStore(state => state.appConfig);
  const updateConfig = useAppStore(state => state.updateConfig);

  const aiConfig = useAiStore(state => state.aiConfig);
  const updateAiConfig = useAiStore(state => state.updateAiConfig);

  const currentTerminalSelection = useAppStore(state => state.currentTerminalSelection);
  const setCurrentTerminalSelection = useAppStore(state => state.setCurrentTerminalSelection);

  // Popover States
  const [activeMenu, setActiveMenu] = useState<'model' | 'thinking' | 'mode' | null>(null);
  const [customModelInput, setCustomModelInput] = useState('');
  const [modelSearchQuery, setModelSearchQuery] = useState('');

  // Dynamic API Models
  const [dynamicApiModels, setDynamicApiModels] = useState<string[]>([]);
  const [isFetchingModels, setIsFetchingModels] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Current active provider
  const currentProvider = (appConfig.aiProvider || aiConfig.aiProvider || 'gemini') as 'openai' | 'claude' | 'gemini' | 'ollama' | 'deepseek' | 'zhipu' | 'kimi' | 'minimax' | 'qwen' | 'custom';
  const providerMeta = PROVIDER_METADATA[currentProvider] || PROVIDER_METADATA.gemini;
  const providerLabel = copy(providerMeta.zh, providerMeta.en);

  // Resolve current active model with clean ID
  const defaultModelForProvider = defaultModelFor(currentProvider);

  const rawCurrentModel = appConfig.aiModel || aiConfig.aiModel || defaultModelForProvider;
  const currentModel = cleanModelId(rawCurrentModel);
  const currentThinking = appConfig.aiThinkingEffort || aiConfig.aiThinkingEffort || 'medium';
  const currentMode = appConfig.aiMode || aiConfig.aiMode || 'readonly';
  const isSearchOn = (appConfig.aiSearchEnabled ?? aiConfig.aiSearchEnabled) ?? true;

  const currentThinkingInfo = THINKING_LEVELS.find(l => l.id === currentThinking) || THINKING_LEVELS[2];
  const currentModeInfo = AGENT_MODES.find(m => m.id === currentMode) || AGENT_MODES[0];

  // Fetch dynamic models from API for current provider
  const fetchLiveModels = async () => {
    // A half-typed or malformed address gets no request carrying the saved API key.
    if (!isUsableEndpoint(appConfig.aiEndpoint)) return;
    setIsFetchingModels(true);
    try {
      const fetched = await AiBridge.getModels({
        provider: currentProvider,
        endpoint: appConfig.aiEndpoint
      });
      if (Array.isArray(fetched) && fetched.length > 0) {
        const cleanList = fetched
          .map(cleanModelId)
          .filter(isConversationalModel);
        const unique = Array.from(new Set(cleanList));
        setDynamicApiModels(unique);
      }
    } catch {
      // Keep baseline presets if fetch fails or unconfigured
    } finally {
      setIsFetchingModels(false);
    }
  };

  useEffect(() => {
    fetchLiveModels();
  }, [currentProvider, appConfig.aiEndpoint]);

  // Merge dynamic models and baseline presets
  const allAvailableModels = useMemo<ModelItem[]>(() => {
    const baselines = BASELINE_PRESETS[currentProvider] || BASELINE_PRESETS.gemini;
    
    if (dynamicApiModels.length === 0) {
      return baselines;
    }

    // Convert dynamic API models into ModelItem structures
    const fromApi: ModelItem[] = dynamicApiModels.map(id => {
      const matchedBaseline = baselines.find(b => isSameModel(b.id, id));
      return {
        id,
        name: formatModelDisplayName(id),
        badge: matchedBaseline?.badge || 'API',
        desc: matchedBaseline?.desc || id
      };
    });

    // Also include any baseline models that weren't in API list as reference
    const remainingBaselines = baselines.filter(b => !fromApi.some(a => isSameModel(a.id, b.id)));
    return [...fromApi, ...remainingBaselines];
  }, [currentProvider, dynamicApiModels]);

  // Filter models via fuzzy/cleaned match
  const filteredModels = useMemo(() => {
    return allAvailableModels.filter(m => matchModelQuery(m.id, m.name, modelSearchQuery));
  }, [allAvailableModels, modelSearchQuery]);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInjectSelection = () => {
    if (!currentTerminalSelection) return;
    setPrompt(prev => prev + (prev ? '\n' : '') + `\`\`\`stderr\n${currentTerminalSelection}\n\`\`\`\n`);
    setCurrentTerminalSelection('');
  };

  const handleSelectModel = (modelId: string) => {
    const cleanId = cleanModelId(modelId);
    updateConfig('aiModel', cleanId);
    updateAiConfig('aiModel', cleanId);
    setActiveMenu(null);
  };

  const handleApplyCustomModel = () => {
    if (!customModelInput.trim()) return;
    const cleanId = cleanModelId(customModelInput);
    updateConfig('aiModel', cleanId);
    updateAiConfig('aiModel', cleanId);
    setCustomModelInput('');
    setActiveMenu(null);
  };

  const handleSelectThinking = (level: typeof THINKING_LEVELS[number]['id']) => {
    updateConfig('aiThinkingEffort', level);
    updateAiConfig('aiThinkingEffort', level);
    setActiveMenu(null);
  };

  const handleSelectMode = (mode: typeof AGENT_MODES[number]['id']) => {
    updateConfig('aiMode', mode);
    updateAiConfig('aiMode', mode);
    setActiveMenu(null);
  };

  const handleToggleSearch = () => {
    const nextVal = !(aiConfig.aiSearchEnabled ?? true);
    updateConfig('aiSearchEnabled', nextVal);
    updateAiConfig('aiSearchEnabled', nextVal);
  };

  return (
    <div 
      ref={containerRef} 
      className="ai-composer relative flex shrink-0 flex-col gap-2.5 border-t border-line bg-surf p-3.5 text-ink"
    >
      {/* ── Selection Injection Pill ── */}
      <AnimatePresence>
        {currentTerminalSelection && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              onClick={handleInjectSelection}
              className={settingButtonClass}
            >
              <ClipboardPaste size={13} />
              {copy('插入终端选中文本', 'Insert terminal selection')} · {currentTerminalSelection.length}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Quick Action Popovers ── */}
      <AnimatePresence>
        {/* 1. Dynamic Model Selector Popover (Auto-Cleaned & Fuzzy Matched) */}
        {activeMenu === 'model' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="ai-composer-menu"
          >
            {/* Header with active provider badge & refresh button */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <Cpu size={13} className="shrink-0 text-primary" />
                <span className="text-xs font-medium">
                  {providerLabel}
                </span>
                <span className="text-xs font-mono text-ink-3">
                  {dynamicApiModels.length > 0 ? dynamicApiModels.length : copy('默认模型', 'Default models')}
                </span>
              </div>
              
              <div className="flex items-center gap-1.5">
                <button
                  onClick={fetchLiveModels}
                  disabled={isFetchingModels}
                  className="management-icon-button"
                  aria-label={copy('刷新模型列表', 'Refresh models')}
                  title={copy('刷新模型列表', 'Refresh models')}
                >
                  <RefreshCw size={13} className={isFetchingModels ? 'animate-spin' : undefined} />
                </button>
                <button 
                  onClick={() => {
                    setActiveMenu(null);
                    window.dispatchEvent(new CustomEvent('app:open-center', { detail: { type: 'settings', title: t('statusBar.settings'), settingsTab: 'AI' } }));
                  }}
                  className={settingButtonClass}
                >
                  <span>{copy('供应商设置', 'Provider settings')}</span>
                  <ExternalLink size={10} />
                </button>
              </div>
            </div>

            {/* Search Input (Automatic cleaning of hyphens & fuzzy matching) */}
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-3 text-ink-3" />
              <input
                type="text"
                aria-label={copy('搜索模型', 'Search models')}
                placeholder={copy('搜索模型', 'Search models')}
                value={modelSearchQuery}
                onChange={e => setModelSearchQuery(e.target.value)}
                className={`pl-8 ${settingFieldClass}`}
              />
            </div>

            {/* Dynamic & Cleaned Model List */}
            <div className="max-h-56 overflow-y-auto flex flex-col gap-1 pr-1 scrollbar-hide">
              {filteredModels.length > 0 ? (
                filteredModels.map(m => {
                  const isSelected = isSameModel(currentModel, m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={() => handleSelectModel(m.id)}
                      className="ai-composer-option"
                      aria-pressed={isSelected}
                    >
                      <div className="flex flex-col min-w-0 pr-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs truncate">{m.name}</span>
                          {m.badge && (
                            <span className="rounded bg-surf-2 px-1.5 py-0.5 font-mono text-[10px] text-ink-3">
                              {m.badge}
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 truncate font-mono text-[10px] leading-tight text-ink-3">
                          {m.id}
                        </span>
                      </div>
                      {isSelected && <Check size={14} className="mt-0.5 shrink-0 text-primary" />}
                    </button>
                  );
                })
              ) : (
                <div className="p-3 text-center text-xs text-ink-2">
                  {copy('没有匹配的模型。可输入模型 ID。', 'No matching models. Enter a model ID below.')}
                </div>
              )}
            </div>

            {/* Custom Model Input */}
            <div className="flex gap-1.5 border-t border-line-soft pt-2">
              <input
                type="text"
                aria-label={copy('模型 ID', 'Model ID')}
                placeholder={copy('模型 ID', 'Model ID')}
                value={customModelInput}
                onChange={e => setCustomModelInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleApplyCustomModel()}
                className={`min-w-0 flex-1 font-mono ${settingFieldClass}`}
              />
              <button
                onClick={handleApplyCustomModel}
                disabled={!customModelInput.trim()}
                className={`shrink-0 ${settingButtonClass}`}
              >
                <Plus size={13} />
                {copy('应用', 'Apply')}
              </button>
            </div>
          </motion.div>
        )}

        {/* 2. Thinking Effort Popover */}
        {activeMenu === 'thinking' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="ai-composer-menu"
          >
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <Brain size={13} className="text-primary" />
                {copy('思考深度', 'Reasoning effort')}
              </span>
            </div>

            <div className="flex flex-col gap-1">
              {THINKING_LEVELS.filter(lvl => appConfig.aiProvider !== 'gemini' || (lvl.id !== 'xhigh' && lvl.id !== 'max')).map(lvl => {
                const isSelected = currentThinking === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    onClick={() => handleSelectThinking(lvl.id)}
                    className="ai-composer-option"
                    aria-pressed={isSelected}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">{copy(lvl.zh, lvl.en)}</span>
                        <span className="text-[11px] leading-tight text-ink-2">{copy(lvl.zhDesc, lvl.enDesc)}</span>
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* 3. Agent Mode Popover */}
        {activeMenu === 'mode' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="ai-composer-menu"
          >
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <Bot size={13} className="text-primary" />
                {copy('智能体模式', 'Agent mode')}
              </span>
            </div>

            <div className="flex flex-col gap-1">
              {AGENT_MODES.map(m => {
                const isSelected = currentMode === m.id;
                const IconComponent = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleSelectMode(m.id)}
                    className="ai-composer-option"
                    aria-pressed={isSelected}
                  >
                    <div className="flex items-center gap-2.5">
                      <IconComponent size={15} className={isSelected ? 'text-primary' : 'text-ink-3'} />
                      <div className="flex flex-col">
                        <span className="font-semibold text-xs">{copy(m.zh, m.en)}</span>
                        <span className="text-[11px] leading-tight text-ink-2">{copy(m.zhDesc, m.enDesc)}</span>
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form id={formId} onSubmit={onSubmit} className="relative flex flex-col gap-2">
        <textarea
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              onSubmit(event);
            }
          }}
          disabled={isGenerating}
          aria-label={copy('消息', 'Message')}
          placeholder={isGenerating ? copy('正在生成…', 'Generating…') : copy('输入消息。Shift+Enter 换行。', 'Enter a message. Shift+Enter adds a line.')}
          className="min-h-16 w-full resize-none rounded-lg border border-line bg-bg p-3 text-sm text-ink outline-none placeholder:text-ink-3 focus:border-primary"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <button type="button" className="ai-composer-tool" aria-expanded={activeMenu === 'model'}
              onClick={() => setActiveMenu(activeMenu === 'model' ? null : 'model')}
              title={copy('选择模型', 'Choose model') + ' · ' + providerLabel}>
              <Bot size={13} aria-hidden="true" />
              <span className="max-w-[130px] truncate">{formatModelDisplayName(currentModel)}</span>
              <ChevronDown size={11} aria-hidden="true" />
            </button>
            <button type="button" className="ai-composer-tool" aria-expanded={activeMenu === 'thinking'}
              onClick={() => setActiveMenu(activeMenu === 'thinking' ? null : 'thinking')}
              title={copy('思考深度', 'Reasoning effort')}>
              <Brain size={13} aria-hidden="true" />
              <span>{copy(currentThinkingInfo.zh, currentThinkingInfo.en)}</span>
              <ChevronDown size={11} aria-hidden="true" />
            </button>
            <button type="button" className="ai-composer-tool" aria-pressed={isSearchOn} onClick={handleToggleSearch}>
              <Globe size={13} aria-hidden="true" /><span>{copy('联网搜索', 'Web search')}</span>
            </button>
            <button type="button" className="ai-composer-tool" aria-expanded={activeMenu === 'mode'}
              onClick={() => setActiveMenu(activeMenu === 'mode' ? null : 'mode')}
              title={copy('智能体权限模式', 'Agent permissions')}>
              <currentModeInfo.icon size={13} aria-hidden="true" />
              <span>{copy(currentModeInfo.zh, currentModeInfo.en)}</span>
              <ChevronDown size={11} aria-hidden="true" />
            </button>
          </div>
          <button type="submit" disabled={isGenerating || !prompt.trim()}
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-[var(--primary-ink)] hover:brightness-95 disabled:opacity-45">
            {isGenerating ? copy('生成中', 'Generating') : copy('发送', 'Send')}
            <Send size={13} aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
};
