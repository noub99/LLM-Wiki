/**
 * Registry of all supported LLM providers and their models.
 * Add new providers/models here — settings UI auto-renders them.
 */

export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'mistral'
  | 'groq'
  | 'xai'
  | 'deepseek'
  | 'openrouter'
  | 'ollama'
  | 'lmstudio'

export interface ModelInfo {
  id: string
  label: string
  contextWindow?: number
  notes?: string
}

export interface ProviderInfo {
  id: ProviderId
  name: string
  description: string
  apiKeyLabel: string
  apiKeyUrl: string             // where to get an API key
  envVar: string                // standard env var name
  /** True if this provider can run without an API key (e.g., local Ollama) */
  optionalKey?: boolean
  /** True if user can enter custom base URL (e.g., self-hosted gateway) */
  customBaseUrl?: boolean
  defaultBaseUrl?: string
  /** True if user can type any model id (not limited to the dropdown list) */
  allowCustomModel?: boolean
  models: ModelInfo[]
  defaultModel: string
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4o, o1, o3 reasoning models',
    apiKeyLabel: 'OPENAI_API_KEY',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    envVar: 'OPENAI_API_KEY',
    customBaseUrl: true,
    models: [
      { id: 'gpt-5',           label: 'GPT-5',           contextWindow: 400_000 },
      { id: 'gpt-5-mini',      label: 'GPT-5 Mini',      contextWindow: 400_000 },
      { id: 'gpt-4.1',         label: 'GPT-4.1',         contextWindow: 1_000_000 },
      { id: 'gpt-4o',          label: 'GPT-4o',          contextWindow: 128_000 },
      { id: 'gpt-4o-mini',     label: 'GPT-4o Mini',     contextWindow: 128_000 },
      { id: 'o3',              label: 'o3',              contextWindow: 200_000, notes: 'Advanced reasoning' },
      { id: 'o3-mini',         label: 'o3 Mini',         contextWindow: 200_000 },
      { id: 'o1',              label: 'o1',              contextWindow: 200_000 },
    ],
    defaultModel: 'gpt-4o',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude Opus, Sonnet, Haiku',
    apiKeyLabel: 'ANTHROPIC_API_KEY',
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    envVar: 'ANTHROPIC_API_KEY',
    models: [
      { id: 'claude-opus-4-7',     label: 'Claude Opus 4.7',  contextWindow: 200_000, notes: 'Most capable' },
      { id: 'claude-opus-4-5',     label: 'Claude Opus 4.5',  contextWindow: 200_000 },
      { id: 'claude-sonnet-4-5',   label: 'Claude Sonnet 4.5', contextWindow: 200_000, notes: 'Balanced' },
      { id: 'claude-sonnet-4',     label: 'Claude Sonnet 4',   contextWindow: 200_000 },
      { id: 'claude-haiku-4',      label: 'Claude Haiku 4',    contextWindow: 200_000, notes: 'Fast & cheap' },
      { id: 'claude-haiku-3-5',    label: 'Claude Haiku 3.5',  contextWindow: 200_000 },
    ],
    defaultModel: 'claude-sonnet-4-5',
  },
  google: {
    id: 'google',
    name: 'Google',
    description: 'Gemini 2.5 series',
    apiKeyLabel: 'GOOGLE_GENERATIVE_AI_API_KEY',
    apiKeyUrl: 'https://aistudio.google.com/apikey',
    envVar: 'GOOGLE_GENERATIVE_AI_API_KEY',
    models: [
      { id: 'gemini-2.5-pro',          label: 'Gemini 2.5 Pro',         contextWindow: 2_000_000 },
      { id: 'gemini-2.5-flash',        label: 'Gemini 2.5 Flash',       contextWindow: 1_000_000 },
      { id: 'gemini-2.5-flash-lite',   label: 'Gemini 2.5 Flash Lite',  contextWindow: 1_000_000 },
      { id: 'gemini-2.0-flash',        label: 'Gemini 2.0 Flash',       contextWindow: 1_000_000 },
    ],
    defaultModel: 'gemini-2.5-flash',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    description: 'Mistral Large, Medium, Small',
    apiKeyLabel: 'MISTRAL_API_KEY',
    apiKeyUrl: 'https://console.mistral.ai/api-keys',
    envVar: 'MISTRAL_API_KEY',
    models: [
      { id: 'mistral-large-latest',  label: 'Mistral Large', contextWindow: 128_000 },
      { id: 'mistral-medium-latest', label: 'Mistral Medium', contextWindow: 128_000 },
      { id: 'mistral-small-latest',  label: 'Mistral Small',  contextWindow: 128_000 },
      { id: 'codestral-latest',      label: 'Codestral',      contextWindow: 256_000, notes: 'Code-focused' },
    ],
    defaultModel: 'mistral-large-latest',
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    description: 'Lightning-fast inference (Llama, Mixtral, Qwen)',
    apiKeyLabel: 'GROQ_API_KEY',
    apiKeyUrl: 'https://console.groq.com/keys',
    envVar: 'GROQ_API_KEY',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', contextWindow: 128_000 },
      { id: 'llama-3.1-8b-instant',    label: 'Llama 3.1 8B',  contextWindow: 128_000 },
      { id: 'qwen-2.5-32b',            label: 'Qwen 2.5 32B',  contextWindow: 128_000 },
      { id: 'mixtral-8x7b-32768',      label: 'Mixtral 8x7B',  contextWindow: 32_768 },
    ],
    defaultModel: 'llama-3.3-70b-versatile',
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    description: 'Grok models',
    apiKeyLabel: 'XAI_API_KEY',
    apiKeyUrl: 'https://console.x.ai',
    envVar: 'XAI_API_KEY',
    models: [
      { id: 'grok-4',         label: 'Grok 4',         contextWindow: 256_000 },
      { id: 'grok-4-mini',    label: 'Grok 4 Mini',    contextWindow: 256_000 },
      { id: 'grok-3',         label: 'Grok 3',         contextWindow: 131_072 },
      { id: 'grok-3-mini',    label: 'Grok 3 Mini',    contextWindow: 131_072 },
    ],
    defaultModel: 'grok-4',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek V3, R1 reasoning',
    apiKeyLabel: 'DEEPSEEK_API_KEY',
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    envVar: 'DEEPSEEK_API_KEY',
    models: [
      { id: 'deepseek-chat',     label: 'DeepSeek V3',     contextWindow: 128_000 },
      { id: 'deepseek-reasoner', label: 'DeepSeek R1',     contextWindow: 128_000, notes: 'Reasoning model' },
    ],
    defaultModel: 'deepseek-chat',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: 'Aggregator — access 300+ models with one key',
    apiKeyLabel: 'OPENROUTER_API_KEY',
    apiKeyUrl: 'https://openrouter.ai/keys',
    envVar: 'OPENROUTER_API_KEY',
    allowCustomModel: true,
    models: [
      { id: 'anthropic/claude-opus-4.5',         label: 'Claude Opus 4.5 (via OR)' },
      { id: 'anthropic/claude-sonnet-4.5',       label: 'Claude Sonnet 4.5 (via OR)' },
      { id: 'openai/gpt-5',                       label: 'GPT-5 (via OR)' },
      { id: 'openai/gpt-4o',                      label: 'GPT-4o (via OR)' },
      { id: 'google/gemini-2.5-pro',             label: 'Gemini 2.5 Pro (via OR)' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'Llama 3.3 70B (via OR)' },
      { id: 'qwen/qwen-2.5-72b-instruct',        label: 'Qwen 2.5 72B (via OR)' },
      { id: 'deepseek/deepseek-chat',             label: 'DeepSeek V3 (via OR)' },
    ],
    defaultModel: 'anthropic/claude-sonnet-4.5',
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    description: 'Run models on your own machine — no API key needed',
    apiKeyLabel: 'Not required',
    apiKeyUrl: 'https://ollama.com',
    envVar: '',
    optionalKey: true,
    customBaseUrl: true,
    defaultBaseUrl: 'http://localhost:11434/api',
    allowCustomModel: true,
    models: [
      { id: 'llama3.3',           label: 'Llama 3.3 70B' },
      { id: 'qwen2.5:32b',        label: 'Qwen 2.5 32B' },
      { id: 'mistral-small',      label: 'Mistral Small' },
      { id: 'gemma3:27b',         label: 'Gemma 3 27B' },
      { id: 'deepseek-r1',        label: 'DeepSeek R1' },
      { id: 'phi4',               label: 'Phi 4' },
    ],
    defaultModel: 'llama3.3',
  },
  lmstudio: {
    id: 'lmstudio',
    name: 'LM Studio (Local)',
    description: 'OpenAI-compatible local server — load any GGUF model',
    apiKeyLabel: 'API Key (any value)',
    apiKeyUrl: 'https://lmstudio.ai',
    envVar: '',
    optionalKey: true,
    customBaseUrl: true,
    defaultBaseUrl: 'http://localhost:1234/v1',
    allowCustomModel: true,
    models: [
      { id: 'local-model', label: 'Currently loaded model', notes: 'Uses whatever is loaded in LM Studio' },
    ],
    defaultModel: 'local-model',
  },
}

export const PROVIDER_LIST: ProviderInfo[] = Object.values(PROVIDERS)

export function getProvider(id: ProviderId): ProviderInfo {
  return PROVIDERS[id]
}

export function getModel(providerId: ProviderId, modelId: string): ModelInfo | undefined {
  return PROVIDERS[providerId]?.models.find(m => m.id === modelId)
}
