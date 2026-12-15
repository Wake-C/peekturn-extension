import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidateLemmas, createDictionary, normalizeFreeDictResponse } from '../src/dictionary.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

test('generates clean lemmatization candidates for common English inflections', () => {
  assert.ok(candidateLemmas('running').includes('run'));
  assert.ok(candidateLemmas('studies').includes('study'));
  assert.ok(candidateLemmas('played').includes('play'));
  assert.ok(candidateLemmas('books').includes('book'));
  assert.ok(candidateLemmas('making').includes('make'));
});

test('normalizes Free Dictionary API payload with US/UK IPA, definitions, examples and relations', () => {
  const payload = [{
    word: 'resilient',
    phonetics: [
      { text: '/rɪˈzɪljənt/', audio: 'https://example.com/resilient-us.mp3' },
      { text: '/rɪˈzɪliənt/', audio: 'https://example.com/resilient-uk.mp3' }
    ],
    meanings: [{
      partOfSpeech: 'adjective',
      synonyms: ['adaptable', 'tough'],
      antonyms: ['fragile'],
      definitions: [{
        definition: 'Able to recover quickly from difficult conditions.',
        example: 'Small teams are often remarkably resilient.'
      }]
    }]
  }];
  const result = normalizeFreeDictResponse(payload, 'resilient', 'resilient');
  assert.equal(result.source, 'dictionary');
  assert.equal(result.usIpa, '/rɪˈzɪljənt/');
  assert.equal(result.ukIpa, '/rɪˈzɪliənt/');
  assert.equal(result.partOfSpeech, 'adjective');
  assert.equal(result.examples[0].text, 'Small teams are often remarkably resilient.');
  assert.equal(result.synonyms, 'adaptable, tough');
  assert.equal(result.antonyms, 'fragile');
});

test('falls back to base lemma on 404 and caches results in storage', async () => {
  const calls = [];
  const storage = memoryStorage();
  const dict = createDictionary({
    storage,
    fetchImpl: async url => {
      calls.push(url);
      if (url.endsWith('/studies')) return { ok: false, status: 404 };
      if (url.endsWith('/study')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{
            word: 'study',
            phonetic: '/ˈstʌdi/',
            meanings: [{ partOfSpeech: 'verb', definitions: [{ definition: 'Devote time to acquiring knowledge.' }] }]
          }]
        };
      }
      return { ok: false, status: 404 };
    }
  });

  const first = await dict.lookup('Studies', 'en');
  assert.equal(first.term, 'study');
  assert.equal(first.matchedFrom, 'studies');
  assert.equal(calls.length, 2);

  // Second lookup hits local cache with zero extra network fetches
  const second = await dict.lookup('studies', 'en');
  assert.equal(second.term, 'study');
  assert.equal(calls.length, 2);
});

test('looks up Chinese definitions offline from bundled ECDICT compact dataset with inflection fallback', async () => {
  const ecdictPath = path.join(root, 'src/data/ecdict-compact.json');
  const raw = JSON.parse(fs.readFileSync(ecdictPath, 'utf8'));
  const entryCount = Object.keys(raw).length;
  assert.ok(entryCount >= 25000 && entryCount <= 35000, `Expected 25k-35k entries, got ${entryCount}`);

  const dict = createDictionary({ loadEcdict: async () => raw });
  const exact = await dict.lookup('resilient', 'zh');
  assert.equal(exact.source, 'ecdict');
  assert.equal(exact.term, 'resilient');
  assert.ok(exact.usIpa.startsWith('/'));
  assert.ok(exact.definitions.length >= 1);

  const inflected = await dict.lookup('studies', 'zh');
  assert.equal(inflected.source, 'ecdict');
  assert.ok(inflected.definitions.length >= 1);
});
