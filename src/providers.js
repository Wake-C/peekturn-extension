export const PROVIDER_PRESETS = Object.freeze([
  Object.freeze({
    id: 'openai',
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    hosts: Object.freeze(['api.openai.com'])
  }),
  Object.freeze({
    id: 'gemini',
    label: 'Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    hosts: Object.freeze(['generativelanguage.googleapis.com'])
  }),
  Object.freeze({
    id: 'deepseek',
    label: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    hosts: Object.freeze(['api.deepseek.com'])
  }),
  Object.freeze({
    id: 'openrouter',
    label: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'openai/gpt-4o-mini',
    hosts: Object.freeze(['openrouter.ai'])
  }),
  Object.freeze({
    id: 'custom',
    label: 'Custom',
    endpoint: '',
    model: '',
    hosts: Object.freeze([])
  })
]);

export function getPreset(id) {
  return PROVIDER_PRESETS.find(preset => preset.id === id) || PROVIDER_PRESETS.at(-1);
}

export function detectProvider(endpoint) {
  if (!endpoint || typeof endpoint !== 'string') return 'custom';
  let host = '';
  try { host = new URL(endpoint).hostname.toLowerCase(); } catch { return 'custom'; }
  for (const preset of PROVIDER_PRESETS) {
    if (preset.hosts.includes(host)) return preset.id;
  }
  return 'custom';
}

export function providerDisplayName(endpoint) {
  const id = detectProvider(endpoint);
  if (id !== 'custom') return getPreset(id).label;
  try { return new URL(endpoint).hostname; } catch { return 'Custom AI'; }
}

export function providerExtraParams(endpoint, { disableThinking = true } = {}) {
  if (!disableThinking) return {};
  const id = detectProvider(endpoint);
  if (id === 'deepseek') return { thinking: { type: 'disabled' } };
  if (id === 'gemini') return { reasoning_effort: 'none' };
  if (id === 'openrouter') return { reasoning: { effort: 'none' } };
  return {};
}
