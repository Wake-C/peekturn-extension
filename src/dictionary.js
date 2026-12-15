const CACHE_KEY = 'peekturn_freedict_cache_v1';
const CACHE_LIMIT = 500;
const FREE_DICT_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const ALLOWED_AUDIO_HOSTS = new Set(['api.dictionaryapi.dev', 'upload.wikimedia.org']);

export function normalizeAudioUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (!ALLOWED_AUDIO_HOSTS.has(url.hostname.toLowerCase())) return null;
  return url.toString();
}

export function extractAudioUrls(payload) {
  const entries = Array.isArray(payload) ? payload : payload && typeof payload === 'object' ? [payload] : [];
  let usAudio = null;
  let ukAudio = null;

  for (const entry of entries) {
    const phonetics = Array.isArray(entry?.phonetics) ? entry.phonetics : [];
    for (const item of phonetics) {
      const url = normalizeAudioUrl(item?.audio);
      if (!url) continue;
      let pathname = '';
      try {
        pathname = new URL(url).pathname.toLowerCase();
      } catch {
        continue;
      }
      if (!usAudio && /(?:^|[-_/])us(?:\.[a-z0-9]+|\/|$)/i.test(pathname)) {
        usAudio = url;
      } else if (!ukAudio && /(?:^|[-_/])(?:uk|gb)(?:\.[a-z0-9]+|\/|$)/i.test(pathname)) {
        ukAudio = url;
      }
      if (usAudio && ukAudio) return { usAudio, ukAudio };
    }
  }

  return { usAudio, ukAudio };
}

export function normalizeLookupTerm(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').toLowerCase();
}

export function candidateLemmas(rawWord) {
  const word = normalizeLookupTerm(rawWord);
  if (!word) return [];
  const seen = new Set();
  const add = candidate => {
    if (candidate && candidate.length >= 2 && !seen.has(candidate)) seen.add(candidate);
  };
  add(word);

  if (word.endsWith("'s") || word.endsWith("’s")) add(word.slice(0, -2));
  if (word.endsWith('ies') && word.length > 4) add(`${word.slice(0, -3)}y`);
  if (/(?:ches|shes|xes|zes|ses|oes)$/.test(word) && word.length > 4) add(word.slice(0, -2));
  if (word.endsWith('ves') && word.length > 4) {
    add(`${word.slice(0, -3)}f`);
    add(`${word.slice(0, -3)}fe`);
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) add(word.slice(0, -1));

  if (word.endsWith('ied') && word.length > 4) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('ed') && word.length > 4) {
    const stem = word.slice(0, -2);
    add(stem);
    add(word.slice(0, -1));
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
  }

  if (word.endsWith('ing') && word.length > 5) {
    const stem = word.slice(0, -3);
    add(stem);
    add(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
  }

  if (word.endsWith('ier') && word.length > 4) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('iest') && word.length > 5) add(`${word.slice(0, -4)}y`);
  if (word.endsWith('er') && word.length > 4) {
    const stem = word.slice(0, -2);
    add(stem);
    add(word.slice(0, -1));
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
  }
  if (word.endsWith('est') && word.length > 5) {
    const stem = word.slice(0, -3);
    add(stem);
    add(`${stem}e`);
    if (stem.length >= 3 && stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
  }
  if (word.endsWith('ily') && word.length > 5) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('ly') && word.length > 4) add(word.slice(0, -2));

  return [...seen];
}

function formatIpa(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  if (!cleaned) return '';
  return cleaned.startsWith('/') && cleaned.endsWith('/') ? cleaned : `/${cleaned.replace(/^\/+|\/+$/g, '')}/`;
}

export function normalizeFreeDictResponse(payload, queriedWord, matchedWord) {
  if (!Array.isArray(payload) || !payload.length) return null;
  const entry = payload[0];
  if (!entry || typeof entry !== 'object') return null;

  let ukIpa = '';
  let usIpa = '';
  let fallbackIpa = formatIpa(entry.phonetic || '');
  if (Array.isArray(entry.phonetics)) {
    for (const item of entry.phonetics) {
      const text = formatIpa(item?.text || '');
      if (!text) continue;
      if (!fallbackIpa) fallbackIpa = text;
      const audio = String(item?.audio || '').toLowerCase();
      if (audio.includes('-uk') && !ukIpa) ukIpa = text;
      else if (audio.includes('-us') && !usIpa) usIpa = text;
    }
  }
  if (!usIpa) usIpa = fallbackIpa;
  if (!ukIpa) ukIpa = fallbackIpa;

  const definitions = [];
  const examples = [];
  const synonyms = new Set();
  const antonyms = new Set();
  let primaryPos = '';

  for (const item of payload) {
    if (!Array.isArray(item?.meanings)) continue;
    for (const meaning of item.meanings) {
      const pos = typeof meaning?.partOfSpeech === 'string' ? meaning.partOfSpeech.trim() : '';
      if (pos && !primaryPos) primaryPos = pos;
      if (Array.isArray(meaning?.synonyms)) {
        for (const s of meaning.synonyms) if (typeof s === 'string' && s.trim() && synonyms.size < 6) synonyms.add(s.trim());
      }
      if (Array.isArray(meaning?.antonyms)) {
        for (const a of meaning.antonyms) if (typeof a === 'string' && a.trim() && antonyms.size < 6) antonyms.add(a.trim());
      }
      if (!Array.isArray(meaning?.definitions)) continue;
      for (const def of meaning.definitions) {
        const text = typeof def?.definition === 'string' ? def.definition.trim() : '';
        if (!text) continue;
        if (definitions.length < 3) {
          definitions.push({
            partOfSpeech: pos,
            definition: text,
            example: typeof def.example === 'string' ? def.example.trim() : ''
          });
        }
        if (typeof def.example === 'string' && def.example.trim() && examples.length < 2) {
          examples.push({ text: def.example.trim(), translation: '' });
        }
        if (Array.isArray(def?.synonyms)) {
          for (const s of def.synonyms) if (typeof s === 'string' && s.trim() && synonyms.size < 6) synonyms.add(s.trim());
        }
        if (Array.isArray(def?.antonyms)) {
          for (const a of def.antonyms) if (typeof a === 'string' && a.trim() && antonyms.size < 6) antonyms.add(a.trim());
        }
      }
    }
  }

  if (!definitions.length) return null;
  const term = typeof entry.word === 'string' && entry.word.trim() ? entry.word.trim() : matchedWord;
  const { usAudio, ukAudio } = extractAudioUrls(payload);
  return {
    source: 'dictionary',
    term,
    matchedFrom: matchedWord !== queriedWord ? queriedWord : '',
    partOfSpeech: primaryPos,
    ukIpa,
    usIpa,
    usAudio,
    ukAudio,
    meaning: definitions[0].definition,
    definitions,
    context: '',
    examples,
    synonyms: [...synonyms].join(', '),
    antonyms: [...antonyms].join(', ')
  };
}

const POS_LABELS = {
  'n.': 'n.', 'v.': 'v.', 'vt.': 'vt.', 'vi.': 'vi.',
  'a.': 'adj.', 'adj.': 'adj.', 'ad.': 'adv.', 'adv.': 'adv.',
  'prep.': 'prep.', 'conj.': 'conj.', 'pron.': 'pron.',
  'interj.': 'interj.', 'art.': 'art.', 'num.': 'num.', 'aux.': 'aux.'
};

export function parseEcdictEntry(word, rawEntry, queriedWord) {
  if (!Array.isArray(rawEntry) || rawEntry.length < 2) return null;
  const [rawPhonetic, rawTranslation] = rawEntry;
  const ipa = formatIpa(rawPhonetic);
  const lines = String(rawTranslation || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;

  let primaryPos = '';
  const definitions = lines.map(line => {
    const match = line.match(/^([a-z]{1,6}\.)\s*(.+)$/i);
    if (match) {
      const pos = POS_LABELS[match[1].toLowerCase()] || match[1].toLowerCase();
      if (!primaryPos) primaryPos = pos;
      return { partOfSpeech: pos, definition: match[2].trim(), example: '' };
    }
    return { partOfSpeech: '', definition: line, example: '' };
  });

  return {
    source: 'ecdict',
    term: word,
    matchedFrom: word !== queriedWord ? queriedWord : '',
    partOfSpeech: primaryPos,
    ukIpa: ipa,
    usIpa: ipa,
    meaning: definitions[0].definition,
    definitions,
    context: '',
    examples: [],
    synonyms: '',
    antonyms: ''
  };
}

export function createDictionary({ storage = null, fetchImpl = globalThis.fetch, loadEcdict = null } = {}) {
  let ecdictPromise = null;
  let cacheQueue = Promise.resolve();

  async function readCache() {
    if (!storage) return {};
    try {
      const data = await storage.get(CACHE_KEY);
      const map = data?.[CACHE_KEY];
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    } catch {
      return {};
    }
  }

  async function writeCacheEntry(key, value) {
    if (!storage) return;
    cacheQueue = cacheQueue.then(async () => {
      const map = await readCache();
      delete map[key];
      map[key] = { value, at: Date.now() };
      const keys = Object.keys(map);
      if (keys.length > CACHE_LIMIT) {
        const excess = keys.length - CACHE_LIMIT;
        for (let i = 0; i < excess; i++) delete map[keys[i]];
      }
      await storage.set({ [CACHE_KEY]: map });
    }).catch(() => {});
    await cacheQueue;
  }

  async function getEcdictData() {
    if (!ecdictPromise) {
      ecdictPromise = (async () => {
        if (loadEcdict) return await loadEcdict();
        const url = chrome.runtime.getURL('src/data/ecdict-compact.json');
        const response = await fetchImpl(url);
        if (!response.ok) throw new Error('Could not load offline Chinese dictionary.');
        return await response.json();
      })().catch(error => {
        ecdictPromise = null;
        throw error;
      });
    }
    return ecdictPromise;
  }

  async function lookupEn(rawWord) {
    const queried = normalizeLookupTerm(rawWord);
    if (!queried) throw new Error('Select a word to look up.');
    const cache = await readCache();
    if (cache[queried]?.value) {
      void writeCacheEntry(queried, cache[queried].value);
      return cache[queried].value;
    }

    const candidates = candidateLemmas(queried);
    let lastNetworkError = null;
    for (const candidate of candidates) {
      if (candidate !== queried && cache[candidate]?.value) {
        const hit = { ...cache[candidate].value, matchedFrom: queried };
        void writeCacheEntry(queried, hit);
        return hit;
      }
      const signal = AbortSignal.timeout(10000);
      let response;
      try {
        response = await fetchImpl(`${FREE_DICT_BASE}${encodeURIComponent(candidate)}`, {
          method: 'GET',
          redirect: 'error',
          signal
        });
      } catch {
        lastNetworkError = new Error('Could not reach Free Dictionary. Check your connection or configure AI in Settings.');
        break;
      }
      if (response.status === 404) continue;
      if (!response.ok) {
        lastNetworkError = new Error(`Free Dictionary returned HTTP ${response.status}.`);
        break;
      }
      let payload;
      try { payload = await response.json(); } catch { continue; }
      const normalized = normalizeFreeDictResponse(payload, queried, candidate);
      if (normalized) {
        await writeCacheEntry(queried, normalized);
        if (candidate !== queried) await writeCacheEntry(candidate, { ...normalized, matchedFrom: '' });
        return normalized;
      }
    }
    if (lastNetworkError) throw lastNetworkError;
    throw new Error(`No dictionary entry found for “${rawWord.trim()}”.`);
  }

  async function lookupZh(rawWord) {
    const queried = normalizeLookupTerm(rawWord);
    if (!queried) throw new Error('Select a word to look up.');
    const dict = await getEcdictData();
    const candidates = candidateLemmas(queried);
    for (const candidate of candidates) {
      if (Object.hasOwn(dict, candidate)) {
        const parsed = parseEcdictEntry(candidate, dict[candidate], queried);
        if (parsed) return parsed;
      }
    }
    throw new Error(`词典未收录 “${rawWord.trim()}”，可在设置中配置 AI 获取语境释义。`);
  }

  function pickAudio(entry, accent) {
    if (!entry || typeof entry !== 'object') return null;
    const key = accent === 'UK' || accent === 'en-GB' ? 'ukAudio' : 'usAudio';
    return typeof entry[key] === 'string' && entry[key] ? entry[key] : null;
  }

  async function lookupAudioUrl(rawWord, accent = 'US', { timeoutMs = 1300 } = {}) {
    const queried = normalizeLookupTerm(rawWord);
    if (!queried) return null;
    const cache = await readCache();
    const cached = cache[queried]?.value;
    if (cached && (Object.hasOwn(cached, 'usAudio') || Object.hasOwn(cached, 'ukAudio'))) {
      return pickAudio(cached, accent);
    }

    const candidates = candidateLemmas(queried).slice(0, 2);
    const deadline = Date.now() + Math.max(200, timeoutMs);

    for (const candidate of candidates) {
      if (candidate !== queried) {
        const lemmaCached = cache[candidate]?.value;
        if (lemmaCached && (Object.hasOwn(lemmaCached, 'usAudio') || Object.hasOwn(lemmaCached, 'ukAudio'))) {
          return pickAudio(lemmaCached, accent);
        }
      }
      const remaining = deadline - Date.now();
      if (remaining <= 50) return null;
      let response;
      try {
        response = await fetchImpl(`${FREE_DICT_BASE}${encodeURIComponent(candidate)}`, {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(remaining)
        });
      } catch {
        return null;
      }
      if (response.status === 404) continue;
      if (!response.ok) return null;
      let payload;
      try { payload = await response.json(); } catch { continue; }
      const normalized = normalizeFreeDictResponse(payload, queried, candidate);
      if (normalized) {
        await writeCacheEntry(queried, normalized);
        if (candidate !== queried) await writeCacheEntry(candidate, { ...normalized, matchedFrom: '' });
        return pickAudio(normalized, accent);
      }
      const extracted = extractAudioUrls(payload);
      return pickAudio(extracted, accent);
    }
    return null;
  }

  return {
    async lookup(word, language = 'en') {
      return language === 'zh' ? lookupZh(word) : lookupEn(word);
    },
    lookupAudioUrl
  };
}
