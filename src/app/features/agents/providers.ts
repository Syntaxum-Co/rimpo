export const PROVIDER_NAMES = {
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  qwen: 'Qwen (Alibaba Cloud)',
  deepseek: 'DeepSeek',
} as const;

export type ProviderId = keyof typeof PROVIDER_NAMES;

export const isProviderId = (value: unknown): value is ProviderId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(PROVIDER_NAMES, value);
