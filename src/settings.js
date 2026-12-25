export const DEFAULTS = Object.freeze({
  endpoint: 'https://api.openai.com/v1/chat/completions',
  model: 'gpt-4o-mini',
  apiKey: '',
  language: 'en',
  autoPronounce: true,
  accent: 'US',
  merge: true,
  disableThinking: true,
  customPromptEn: '',
  customPromptZh: ''
});

export function normalizeSettings(value = {}) {
  if (!value || typeof value !== 'object') value = {};
  const result = { ...DEFAULTS };
  for (const key of ['endpoint', 'model', 'apiKey', 'customPromptEn', 'customPromptZh']) {
    if (typeof value[key] === 'string') result[key] = value[key].trim();
  }
  if (value.language === 'en' || value.language === 'zh') result.language = value.language;
  if (value.accent === 'US' || value.accent === 'UK') result.accent = value.accent;
  for (const key of ['autoPronounce', 'merge', 'disableThinking']) if (typeof value[key] === 'boolean') result[key] = value[key];
  return result;
}

export function hasConfiguredAi(value) {
  const settings = normalizeSettings(value);
  return Boolean(settings.endpoint && settings.model && settings.apiKey && /^[\x21-\x7e]+$/.test(settings.apiKey));
}

export function publicSettings(value) {
  const normalized = normalizeSettings(value);
  const { apiKey, customPromptEn, customPromptZh, ...settings } = normalized;
  return { ...settings, hasApiKey: hasConfiguredAi(normalized) };
}
