import test from 'node:test';
import assert from 'node:assert/strict';
import { createDictionary, extractAudioUrls, normalizeAudioUrl } from '../src/dictionary.js';
import {
  createSpeechService,
  isNoveltyVoice,
  isSingleEnglishWord,
  selectBestVoice
} from '../src/speech.js';

function memoryStorage() {
  const store = {};
  return {
    async get(key) {
      return typeof key === 'string' ? { [key]: store[key] } : { ...store };
    },
    async set(patch) {
      Object.assign(store, patch);
    }
  };
}

function mockTts(voices = []) {
  const spoken = [];
  let stops = 0;
  return {
    spoken,
    get stops() { return stops; },
    getVoices(cb) {
      if (typeof cb === 'function') cb(voices);
      return Promise.resolve(voices);
    },
    speak(text, options, cb) {
      spoken.push({ text, lang: options.lang, voiceName: options.voiceName });
      cb?.();
      options.onEvent?.({ type: 'end' });
    },
    stop() {
      stops++;
    }
  };
}

test('selectBestVoice ranks US voices: Google US > natural voices > other en-US > other en, rejecting novelty voices', () => {
  const voices = [
    { voiceName: 'Zarvox', lang: 'en-US' },
    { voiceName: 'Fred', lang: 'en-US' },
    { voiceName: 'Eddy (English (US))', lang: 'en-US' },
    { voiceName: 'Samantha', lang: 'en-US' },
    { voiceName: 'Google US English', lang: 'en-US' },
    { voiceName: 'Daniel', lang: 'en-GB' }
  ];
  assert.equal(selectBestVoice(voices, 'en-US'), 'Google US English');

  // Without Google US English, picks high-quality natural voice over novelty voices
  const noGoogle = voices.filter(v => v.voiceName !== 'Google US English');
  assert.equal(selectBestVoice(noGoogle, 'en-US'), 'Samantha');

  // Picks Enhanced / Microsoft Aria when Samantha is absent
  const winVoices = [
    { voiceName: 'Bubbles', lang: 'en-US' },
    { voiceName: 'Microsoft David', lang: 'en-US' },
    { voiceName: 'Microsoft Aria Online (Natural)', lang: 'en-US' }
  ];
  assert.equal(selectBestVoice(winVoices, 'en-US'), 'Microsoft Aria Online (Natural)');

  // Rejects all novelty voices and falls back to non-novelty en-GB when no en-US left
  const fallbackToEn = [
    { voiceName: 'Albert', lang: 'en-US' },
    { voiceName: 'Whisper', lang: 'en-US' },
    { voiceName: 'Grandma (English (US))', lang: 'en-US' },
    { voiceName: 'Daniel', lang: 'en-GB' }
  ];
  assert.equal(selectBestVoice(fallbackToEn, 'en-US'), 'Daniel');

  // Empty or novelty-only list returns null gracefully
  assert.equal(selectBestVoice([], 'en-US'), null);
  assert.equal(selectBestVoice([{ voiceName: 'Zarvox', lang: 'en-US' }, { voiceName: 'Fred', lang: 'en-GB' }], 'en-US'), null);
});

test('selectBestVoice ranks UK voices: Google UK Female/Male > natural UK voices > other en-GB', () => {
  const voices = [
    { voiceName: 'Shelley (English (UK))', lang: 'en-GB' },
    { voiceName: 'Daniel', lang: 'en-GB' },
    { voiceName: 'Google UK English Male', lang: 'en-GB' },
    { voiceName: 'Google UK English Female', lang: 'en-GB' }
  ];
  assert.equal(selectBestVoice(voices, 'en-GB'), 'Google UK English Female');

  const maleOnly = voices.filter(v => v.voiceName !== 'Google UK English Female');
  assert.equal(selectBestVoice(maleOnly, 'en-GB'), 'Google UK English Male');

  const macUk = [
    { voiceName: 'Reed (English (UK))', lang: 'en-GB' },
    { voiceName: 'Arthur', lang: 'en-GB' },
    { voiceName: 'Daniel', lang: 'en-GB' }
  ];
  assert.equal(selectBestVoice(macUk, 'en-GB'), 'Daniel');
});

test('isNoveltyVoice catches bare and locale-suffixed novelty voice names', () => {
  assert.equal(isNoveltyVoice('Zarvox'), true);
  assert.equal(isNoveltyVoice('Fred'), true);
  assert.equal(isNoveltyVoice('Eddy (English (US))'), true);
  assert.equal(isNoveltyVoice('Bad News'), true);
  assert.equal(isNoveltyVoice('Samantha'), false);
  assert.equal(isNoveltyVoice('Google US English'), false);
});

test('extractAudioUrls strictly matches US vs UK accents, normalizes protocol-relative URLs, and rejects unsafe URLs', () => {
  const payload = [{
    word: 'hello',
    phonetics: [
      { audio: 'http://api.dictionaryapi.dev/media/pronunciations/en/hello-us.mp3' },
      { audio: 'https://evil.example.com/hello-us.mp3' },
      { audio: '//api.dictionaryapi.dev/media/pronunciations/en/hello-au.mp3' },
      { audio: '//api.dictionaryapi.dev/media/pronunciations/en/hello-uk.mp3' }
    ]
  }];
  const urls = extractAudioUrls(payload);
  assert.equal(urls.usAudio, null, 'must not cross-accent or accept http/untrusted hosts');
  assert.equal(urls.ukAudio, 'https://api.dictionaryapi.dev/media/pronunciations/en/hello-uk.mp3');

  const both = extractAudioUrls([{
    phonetics: [
      { audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3' },
      { audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient_gb.mp3' }
    ]
  }]);
  assert.equal(both.usAudio, 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3');
  assert.equal(both.ukAudio, 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient_gb.mp3');

  assert.equal(normalizeAudioUrl('javascript:alert(1)'), null);
  assert.equal(normalizeAudioUrl('https://upload.wikimedia.org/wikipedia/commons/en-us-hello.ogg'), 'https://upload.wikimedia.org/wikipedia/commons/en-us-hello.ogg');
});

test('isSingleEnglishWord distinguishes single words from multi-word sentences', () => {
  assert.equal(isSingleEnglishWord('resilient'), true);
  assert.equal(isSingleEnglishWord('well-known'), true);
  assert.equal(isSingleEnglishWord("don't"), true);
  assert.equal(isSingleEnglishWord('Hello, welcome to Peekturn.'), false);
  assert.equal(isSingleEnglishWord('two words'), false);
  assert.equal(isSingleEnglishWord(''), false);
});

test('speech service returns real audio data URL when available and caches both lookup and audio', async () => {
  const calls = [];
  const storage = memoryStorage();
  const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02]).buffer;

  const fetchImpl = async url => {
    calls.push(url);
    if (url.includes('/api/v2/entries/en/resilient')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{
          word: 'resilient',
          phonetics: [
            { text: '/rɪˈzɪljənt/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3' }
          ],
          meanings: [{ partOfSpeech: 'adjective', definitions: [{ definition: 'Able to recover quickly.' }] }]
        }]
      };
    }
    if (url === 'https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3') {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'audio/mpeg', 'content-length': String(fakeMp3.byteLength) }),
        arrayBuffer: async () => fakeMp3
      };
    }
    return { ok: false, status: 404, headers: new Headers({ 'content-type': 'text/html' }) };
  };

  const dict = createDictionary({ storage, fetchImpl });
  const tts = mockTts([{ voiceName: 'Google US English', lang: 'en-US' }]);
  const speech = createSpeechService({ tts, dictionary: dict, fetchImpl });

  const first = await speech.speak('resilient', 'US', { allowAudio: true });
  assert.ok(first.audioDataUrl?.startsWith('data:audio/mpeg;base64,'));
  assert.equal(tts.spoken.length, 0);
  assert.equal(tts.stops, 1);
  assert.equal(calls.length, 2);

  // Repeat click hits both dictionary storage cache and in-memory audio LRU cache (0 network calls)
  const second = await speech.speak('resilient', 'US', { allowAudio: true });
  assert.equal(second.audioDataUrl, first.audioDataUrl);
  assert.equal(calls.length, 2);

  // Requesting UK when only US audio exists falls back to ranked UK chrome.tts
  const uk = await speech.speak('resilient', 'UK', { allowAudio: true });
  assert.equal(uk.usedTts, true);
  assert.equal(tts.spoken.length, 1);
  assert.equal(tts.spoken[0].lang, 'en-GB');
});

test('speech service falls back seamlessly to ranked chrome.tts on 404, timeout, and multi-word sentences', async () => {
  const calls = [];
  const storage = memoryStorage();
  const fetchImpl = async url => {
    calls.push(url);
    if (url.includes('/api/v2/entries/en/hello')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{
          word: 'hello',
          phonetics: [
            { text: '/həˈləʊ/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/hello-uk.mp3' }
          ],
          meanings: [{ partOfSpeech: 'interjection', definitions: [{ definition: 'A greeting.' }] }]
        }]
      };
    }
    if (url.includes('/api/v2/entries/en/slowword')) {
      throw new DOMException('Timed out', 'TimeoutError');
    }
    return { ok: false, status: 404, headers: new Headers({ 'content-type': 'text/html' }) };
  };

  const dict = createDictionary({ storage, fetchImpl });
  const tts = mockTts([
    { voiceName: 'Fred', lang: 'en-US' },
    { voiceName: 'Samantha', lang: 'en-US' },
    { voiceName: 'Google UK English Female', lang: 'en-GB' }
  ]);
  const speech = createSpeechService({ tts, dictionary: dict, fetchImpl });

  // 404 on MP3 -> falls back cleanly to Google UK English Female
  const res404 = await speech.speak('hello', 'UK', { allowAudio: true });
  assert.equal(res404.usedTts, true);
  assert.equal(tts.spoken[0].voiceName, 'Google UK English Female');
  const callsAfterFirst404 = calls.length;

  // Second click on known-404 word skips MP3 network fetch via negative cache
  const res404Repeat = await speech.speak('hello', 'UK', { allowAudio: true });
  assert.equal(res404Repeat.usedTts, true);
  assert.equal(calls.length, callsAfterFirst404);

  // Timeout -> falls back cleanly to Samantha (skipping novelty voice Fred)
  const resTimeout = await speech.speak('slowword', 'US', { allowAudio: true });
  assert.equal(resTimeout.usedTts, true);
  assert.equal(tts.spoken[2].voiceName, 'Samantha');

  // Multi-word sentence -> skips dictionary lookup completely, uses ranked chrome.tts
  const callsBeforeSentence = calls.length;
  const resSentence = await speech.speak('Small teams are often remarkably resilient.', 'US', { allowAudio: true });
  assert.equal(resSentence.usedTts, true);
  assert.equal(calls.length, callsBeforeSentence);
  assert.equal(tts.spoken[3].voiceName, 'Samantha');
});
