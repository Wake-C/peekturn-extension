import { normalizeAudioUrl } from './dictionary.js';

export const NOVELTY_VOICES = new Set([
  'albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos',
  'eddy', 'flo', 'good news', 'grandma', 'grandpa', 'jester', 'junior',
  'kathy', 'organ', 'ralph', 'reed', 'rocko', 'sandy', 'shelley',
  'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox', 'fred'
]);

const US_TIER_1 = ['google us english'];
const US_TIER_2 = [
  'samantha', 'ava', 'allison', 'alex',
  'microsoft aria', 'microsoft jenny', 'microsoft guy',
  'natural', 'enhanced', 'premium'
];

const GB_TIER_1 = ['google uk english female', 'google uk english male'];
const GB_TIER_2 = [
  'daniel', 'serena', 'kate', 'martha',
  'microsoft sonia', 'microsoft ryan',
  'natural', 'enhanced', 'premium'
];

const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;

export function isNoveltyVoice(voiceName) {
  if (typeof voiceName !== 'string' || !voiceName.trim()) return false;
  const normalized = voiceName.trim().toLowerCase();
  for (const bad of NOVELTY_VOICES) {
    if (normalized === bad || normalized.startsWith(`${bad} `) || normalized.startsWith(`${bad}(`)) {
      return true;
    }
  }
  return false;
}

function normalizeLang(lang) {
  return typeof lang === 'string' ? lang.trim().toLowerCase().replace(/_/g, '-') : '';
}

function normalizeTargetLang(targetLang) {
  const norm = normalizeLang(targetLang);
  if (norm === 'uk' || norm === 'en-gb' || norm.startsWith('en-gb-')) return 'en-gb';
  return 'en-us';
}

function matchesLocale(voiceLang, target) {
  return voiceLang === target || voiceLang.startsWith(`${target}-`);
}

function isEnglishLang(voiceLang) {
  return voiceLang === 'en' || voiceLang.startsWith('en-');
}

function matchesPattern(nameLower, pattern) {
  if (pattern === 'natural' || pattern === 'enhanced' || pattern === 'premium') {
    return nameLower.includes(pattern);
  }
  return nameLower === pattern || nameLower.startsWith(`${pattern} `) || nameLower.startsWith(`${pattern}(`);
}

export function selectBestVoice(voices, targetLang = 'en-US') {
  if (!Array.isArray(voices) || !voices.length) return null;
  const target = normalizeTargetLang(targetLang);
  const tier1 = target === 'en-gb' ? GB_TIER_1 : US_TIER_1;
  const tier2 = target === 'en-gb' ? GB_TIER_2 : US_TIER_2;

  const candidates = voices
    .filter(v => v && typeof v.voiceName === 'string' && v.voiceName.trim() && !isNoveltyVoice(v.voiceName))
    .map(v => ({
      voiceName: v.voiceName,
      nameLower: v.voiceName.trim().toLowerCase(),
      lang: normalizeLang(v.lang)
    }));

  if (!candidates.length) return null;

  // Tier 1: Preferred Google voices
  for (const pattern of tier1) {
    const match = candidates.find(c =>
      matchesPattern(c.nameLower, pattern) && (!c.lang || matchesLocale(c.lang, target) || isEnglishLang(c.lang))
    );
    if (match) return match.voiceName;
  }

  // Tier 2: High-quality natural voices matching the target accent
  const localeCandidates = candidates.filter(c => matchesLocale(c.lang, target));
  for (const pattern of tier2) {
    const match = localeCandidates.find(c => matchesPattern(c.nameLower, pattern));
    if (match) return match.voiceName;
  }

  // Tier 3: Any remaining non-novelty voice for the target accent
  if (localeCandidates.length) return localeCandidates[0].voiceName;

  // Tier 4: Any remaining non-novelty English voice
  const anyEnglish = candidates.find(c => isEnglishLang(c.lang));
  if (anyEnglish) return anyEnglish.voiceName;

  return null;
}

export async function getVoicesSafe(tts = globalThis.chrome?.tts) {
  if (!tts || typeof tts.getVoices !== 'function') return [];
  try {
    if (tts.getVoices.length === 0) {
      const maybePromise = tts.getVoices();
      if (maybePromise && typeof maybePromise.then === 'function') {
        const result = await maybePromise;
        return Array.isArray(result) ? result : [];
      }
      if (Array.isArray(maybePromise)) return maybePromise;
    }
    return await new Promise(resolve => {
      let settled = false;
      const done = voices => {
        if (settled) return;
        settled = true;
        resolve(Array.isArray(voices) ? voices : []);
      };
      try {
        const ret = tts.getVoices(done);
        if (ret && typeof ret.then === 'function') ret.then(done, () => done([]));
      } catch {
        done([]);
      }
    });
  } catch {
    return [];
  }
}

export function isSingleEnglishWord(text) {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return /^[A-Za-z]+(?:[-'’][A-Za-z]+)*$/.test(trimmed);
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function createSpeechService({
  tts = globalThis.chrome?.tts,
  dictionary = null,
  fetchImpl = globalThis.fetch,
  audioTimeoutMs = 1500,
  dictTimeoutMs = 1300,
  maxAudioBytes = 256 * 1024,
  cacheLimit = 64
} = {}) {
  const audioCache = new Map();

  function readAudioCache(url) {
    if (!audioCache.has(url)) return undefined;
    const entry = audioCache.get(url);
    if (entry.value === null && Date.now() - entry.at > NEGATIVE_CACHE_TTL_MS) {
      audioCache.delete(url);
      return undefined;
    }
    // Refresh LRU order
    audioCache.delete(url);
    audioCache.set(url, entry);
    return entry.value;
  }

  function writeAudioCache(url, value) {
    audioCache.delete(url);
    audioCache.set(url, { value, at: Date.now() });
    if (audioCache.size > cacheLimit) {
      const oldest = audioCache.keys().next().value;
      if (oldest !== undefined) audioCache.delete(oldest);
    }
  }

  async function fetchAudioDataUrl(rawUrl) {
    const url = normalizeAudioUrl(rawUrl);
    if (!url || typeof fetchImpl !== 'function') return null;

    const cached = readAudioCache(url);
    if (cached !== undefined) return cached;

    let response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(audioTimeoutMs)
      });
    } catch {
      return null;
    }

    if (!response.ok) {
      if (response.status === 404 || response.status === 410) writeAudioCache(url, null);
      return null;
    }

    const rawContentType = (response.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!rawContentType.startsWith('audio/')) {
      writeAudioCache(url, null);
      return null;
    }

    const declaredLength = Number(response.headers?.get?.('content-length') || 0);
    if (Number.isFinite(declaredLength) && declaredLength > maxAudioBytes) return null;

    let buffer;
    try {
      buffer = await response.arrayBuffer();
    } catch {
      return null;
    }

    if (!buffer || buffer.byteLength === 0 || buffer.byteLength > maxAudioBytes) return null;
    const mimeType = rawContentType || 'audio/mpeg';
    const dataUrl = `data:${mimeType};base64,${arrayBufferToBase64(buffer)}`;
    writeAudioCache(url, dataUrl);
    return dataUrl;
  }

  async function resolveWordAudio(text, accent) {
    if (!isSingleEnglishWord(text) || !dictionary || typeof dictionary.lookupAudioUrl !== 'function') {
      return null;
    }
    try {
      const audioUrl = await dictionary.lookupAudioUrl(text, accent, { timeoutMs: dictTimeoutMs });
      if (!audioUrl) return null;
      const dataUrl = await fetchAudioDataUrl(audioUrl);
      return dataUrl ? { dataUrl } : null;
    } catch {
      return null;
    }
  }

  async function speakTts(text, accent) {
    if (!tts || typeof tts.speak !== 'function') throw new Error('Speech could not be played.');
    const lang = accent === 'UK' ? 'en-GB' : 'en-US';
    const voices = await getVoicesSafe(tts);
    const voiceName = selectBestVoice(voices, lang);

    return new Promise((resolve, reject) => {
      const options = {
        lang,
        ...(voiceName ? { voiceName } : {}),
        onEvent(event) {
          if (event.type === 'end') resolve();
          else if (event.type === 'interrupted' || event.type === 'cancelled') resolve();
          else if (event.type === 'error') reject(new Error('Speech could not be played.'));
        }
      };
      tts.speak(text, options, () => {
        if (globalThis.chrome?.runtime?.lastError) reject(new Error('Speech could not be played.'));
      });
    });
  }

  async function speak(text, accent, { allowAudio = false } = {}) {
    if (typeof text !== 'string' || !text.trim() || text.length > 10000 || !['US', 'UK'].includes(accent)) {
      throw new Error('Invalid speech request.');
    }
    if (allowAudio && isSingleEnglishWord(text)) {
      const audio = await resolveWordAudio(text, accent);
      if (audio?.dataUrl) {
        tts?.stop?.();
        return { audioDataUrl: audio.dataUrl };
      }
    }
    await speakTts(text, accent);
    return { usedTts: true };
  }

  function stop() {
    tts?.stop?.();
  }

  return {
    resolveWordAudio,
    fetchAudioDataUrl,
    speakTts,
    speak,
    stop
  };
}
