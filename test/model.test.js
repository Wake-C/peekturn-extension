import test from 'node:test';
import assert from 'node:assert/strict';
import { chat, explain, merge, endpointUrl, originPattern, resolveExplainPrompt } from '../src/model.js';
import { PROMPT_EN, PROMPT_ZH, MERGE_PROMPT } from '../src/prompts.js';
import { detectProvider, providerExtraParams } from '../src/providers.js';

const config = { endpoint: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'secret' };
const answer = { term: 'hello', partOfSpeech: 'interjection', ukIpa: '', usIpa: '', meaning: 'A greeting.', context: 'It greets someone.', examples: [{ text: 'Hello, Sam.', translation: '' }], synonyms: 'hi', antonyms: '' };
function provider(value, inspect = () => {}) {
  return async (url, init) => { inspect(url, JSON.parse(init.body), init.headers); return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }] }) }; };
}

test('explains with exact prompt, context clipping, schema and authentication', async () => {
  let request;
  const result = await explain(config, { selection: 'hello', before: Array.from({ length: 35 }, (_, i) => i).join(' '), after: 'next', sourceTitle: 'Title' }, provider(answer, (url, body, headers) => {
    assert.equal(url, 'https://api.deepseek.com/v1/chat/completions');
    assert.equal(headers.Authorization, 'Bearer secret');
    assert.ok(body.messages[0].content.startsWith(PROMPT_EN));
    assert.equal(JSON.parse(body.messages[1].content).before.split(' ').length, 30);
    assert.equal(body.response_format.type, 'json_object');
    request = body;
  }));
  assert.deepEqual(request.thinking, { type: 'disabled' });
  assert.deepEqual(result, { ...answer, source: 'ai' });
});

test('OpenAI provider omits thinking param and uses strict json_schema', async () => {
  let seenBody;
  const openaiConfig = { endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test' };
  await explain(openaiConfig, { selection: 'hello' }, provider(answer, (url, body) => {
    assert.equal(url, 'https://api.openai.com/v1/chat/completions');
    seenBody = body;
  }));
  assert.equal('thinking' in seenBody, false);
  assert.equal('reasoning' in seenBody, false);
  assert.equal('reasoning_effort' in seenBody, false);
  assert.equal(seenBody.response_format.type, 'json_schema');
  assert.equal(seenBody.response_format.json_schema.strict, true);
});

test('Gemini, OpenRouter, and Custom providers apply provider-specific params and normalize URLs', async () => {
  let geminiBody;
  await explain(
    { endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', apiKey: 'gm-key' },
    { selection: 'hello' },
    provider(answer, (url, body) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
      geminiBody = body;
    })
  );
  assert.equal(geminiBody.reasoning_effort, 'none');
  assert.equal('thinking' in geminiBody, false);

  let orBody;
  await explain(
    { endpoint: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', apiKey: 'or-key' },
    { selection: 'hello' },
    provider(answer, (url, body) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      orBody = body;
    })
  );
  assert.deepEqual(orBody.reasoning, { effort: 'none' });

  let customBody;
  await explain(
    { endpoint: 'https://gateway.example.com/v1', model: 'my-model', apiKey: 'cust-key' },
    { selection: 'hello' },
    provider(answer, (url, body) => {
      assert.equal(url, 'https://gateway.example.com/v1/chat/completions');
      customBody = body;
    })
  );
  assert.deepEqual(customBody.thinking, { type: 'disabled' });
  assert.equal('reasoning' in customBody, false);
  assert.equal('reasoning_effort' in customBody, false);
  assert.equal(detectProvider('https://gateway.example.com/v1'), 'custom');
  assert.deepEqual(providerExtraParams('https://gateway.example.com/v1/chat/completions'), { thinking: { type: 'disabled' } });

  let localBody;
  await explain(
    { endpoint: 'http://localhost:11434/v1', model: 'qwen3:8b', apiKey: 'ollama' },
    { selection: 'hello' },
    provider(answer, (url, body) => {
      assert.equal(url, 'http://localhost:11434/v1/chat/completions');
      localBody = body;
    })
  );
  assert.deepEqual(localBody.thinking, { type: 'disabled' });
  assert.deepEqual(providerExtraParams('http://localhost:11434/v1/chat/completions'), { thinking: { type: 'disabled' } });
  assert.deepEqual(providerExtraParams('https://api.openai.com/v1/chat/completions'), {});
});

test('disableThinking: false omits thinking/reasoning params for every provider', async () => {
  const endpoints = [
    { endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test' },
    { endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'ds-test' },
    { endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', apiKey: 'gm-test' },
    { endpoint: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', apiKey: 'or-test' },
    { endpoint: 'https://gateway.example.com/v1', model: 'my-model', apiKey: 'cust-test' },
    { endpoint: 'http://localhost:11434/v1', model: 'qwen3:8b', apiKey: 'ollama' }
  ];
  for (const cfg of endpoints) {
    let seenBody;
    await explain({ ...cfg, disableThinking: false }, { selection: 'hello' }, provider(answer, (_url, body) => {
      seenBody = body;
    }));
    assert.equal('thinking' in seenBody, false, `expected no thinking param for ${cfg.endpoint}`);
    assert.equal('reasoning' in seenBody, false, `expected no reasoning param for ${cfg.endpoint}`);
    assert.equal('reasoning_effort' in seenBody, false, `expected no reasoning_effort param for ${cfg.endpoint}`);
    assert.deepEqual(providerExtraParams(cfg.endpoint, { disableThinking: false }), {});
  }
});

test('retries once without optional reasoning params on HTTP 400', async () => {
  for (const cfg of [config, { endpoint: 'https://strict-proxy.example.com/v1', model: 'my-model', apiKey: 'proxy-key' }]) {
    const bodies = [];
    const flakyFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (bodies.length === 1) return { ok: false, status: 400 };
      return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }] }) };
    };
    const result = await explain(cfg, { selection: 'hello' }, flakyFetch);
    assert.equal(bodies.length, 2);
    assert.deepEqual(bodies[0].thinking, { type: 'disabled' });
    assert.equal('thinking' in bodies[1], false);
    assert.equal(result.term, 'hello');
  }
});

test('built-in SP-7 prompts front-load abbreviation expansion in the context clause only', () => {
  const sp7En = 'context: For an abbreviation, acronym or initialism (including shorthand like i18n, a11y or k8s), write the full English term with the short form in brackets, then the rest of the meaning, as in “the Content Delivery Network (CDN) serves the images”; use the exact words behind the letters, not a synonym, and the expansion this sentence means (PR is Pull Request in code, Public Relations in press). Give only the meaning at the click.';
  const sp7Zh = 'context 遇到缩写或首字母缩写（包括 i18n、a11y、k8s 这类写法）时，先写英文全称并在括号里带上缩写，再接解释，例如“内容分发网络（Content Delivery Network，CDN）负责分发这些图片”，要用字母对应的原词而不是同义词，并按这句的意思选全称（PR 在代码里是 Pull Request，在新闻里是 Public Relations）；普通词照原样解释。只解释点击处在原句里的具体意思，需要时带上实际的人或事物。';
  assert.ok(PROMPT_EN.includes(sp7En));
  assert.ok(PROMPT_ZH.includes(sp7Zh));
});

test('supports customPromptEn/customPromptZh overrides with immediate updates and blank fallback', async () => {
  const chinese = { ...answer, examples: [{ text: 'Hello, Sam.', translation: '你好，山姆。' }] };

  // Legacy promptEn/promptZh keys remain ignored.
  await explain({ ...config, language: 'zh', promptZh: 'legacy' }, { selection: 'hello' }, provider(chinese, (_, body) => assert.ok(body.messages[0].content.startsWith(PROMPT_ZH))));
  await explain({ ...config, promptEn: 'legacy' }, { selection: 'hello' }, provider(answer, (_, body) => assert.ok(body.messages[0].content.startsWith(PROMPT_EN))));

  // Blank or whitespace-only custom prompts fall back to built-in SP-7.
  assert.equal(resolveExplainPrompt({ language: 'en', customPromptEn: '   ' }), PROMPT_EN);
  assert.equal(resolveExplainPrompt({ language: 'zh', customPromptZh: '\n\t' }), PROMPT_ZH);
  assert.equal(resolveExplainPrompt({ language: 'en', customPromptEn: PROMPT_EN }), PROMPT_EN);
  assert.equal(resolveExplainPrompt({ language: 'zh', customPromptZh: PROMPT_ZH }), PROMPT_ZH);

  // Per-language override applies immediately without stale cached responses.
  const seenPrompts = [];
  await explain({ ...config, language: 'en', customPromptEn: 'Custom EN v1' }, { selection: 'hello' }, provider(answer, (_, body) => seenPrompts.push(body.messages[0].content)));
  await explain({ ...config, language: 'en', customPromptEn: 'Custom EN v2' }, { selection: 'hello' }, provider(answer, (_, body) => seenPrompts.push(body.messages[0].content)));
  await explain({ ...config, language: 'en', customPromptEn: '' }, { selection: 'hello' }, provider(answer, (_, body) => seenPrompts.push(body.messages[0].content)));
  assert.ok(seenPrompts[0].startsWith('Custom EN v1'));
  assert.ok(seenPrompts[1].startsWith('Custom EN v2'));
  assert.ok(seenPrompts[2].startsWith(PROMPT_EN));

  await explain({ ...config, language: 'zh', customPromptEn: 'Custom EN only', customPromptZh: '自定义中文提示词' }, { selection: 'hello' }, provider(chinese, (_, body) => assert.ok(body.messages[0].content.startsWith('自定义中文提示词'))));
  await explain({ ...config, language: 'zh', customPromptEn: 'Custom EN only', customPromptZh: '' }, { selection: 'hello' }, provider(chinese, (_, body) => assert.ok(body.messages[0].content.startsWith(PROMPT_ZH))));

  await assert.rejects(explain({ ...config, language: 'zh' }, { selection: 'hello' }, provider(answer)), /invalid explanation/);
  await assert.rejects(explain(config, { selection: 'hello' }, provider({ ...answer, extra: true })), /invalid explanation/);
});

test('accepts HTTP and HTTPS endpoints and produces port-free Chrome origin patterns', () => {
  assert.equal(endpointUrl('http://localhost:11434/v1').href, 'http://localhost:11434/v1/chat/completions');
  assert.equal(endpointUrl('http://127.0.0.1:11434/v1').href, 'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(endpointUrl('http://192.168.1.5:8080/v1/chat/completions').href, 'http://192.168.1.5:8080/v1/chat/completions');
  assert.equal(endpointUrl('https://api.openai.com/v1').href, 'https://api.openai.com/v1/chat/completions');

  assert.equal(originPattern('http://localhost:11434/v1'), 'http://localhost/*');
  assert.equal(originPattern('http://127.0.0.1:11434/v1'), 'http://127.0.0.1/*');
  assert.equal(originPattern('http://192.168.1.5:8080/v1/chat/completions'), 'http://192.168.1.5/*');
  assert.equal(originPattern('http://example.internal:8080/v1'), 'http://example.internal/*');
  assert.equal(originPattern('https://api.openai.com/v1'), 'https://api.openai.com/*');
});

test('rejects malformed provider responses and unsafe endpoints', async () => {
  assert.throws(() => endpointUrl('ftp://example.com/v1'), /HTTP or HTTPS/);
  assert.throws(() => endpointUrl('javascript:alert(1)'), /HTTP or HTTPS/);
  assert.throws(() => endpointUrl('file:///etc/passwd'), /HTTP or HTTPS/);
  assert.throws(() => endpointUrl('https://user:pass@example.com'), /credentials/);
  assert.throws(() => endpointUrl('http://localhost:11434/v1?foo=bar'), /query/);
  assert.throws(() => endpointUrl('https://example.com/v1#frag'), /fragment/);
  assert.equal(endpointUrl('https://example.com/v1').pathname, '/v1/chat/completions');
  await assert.rejects(chat(config, [], { name: 'x', schema: {} }, async () => ({ ok: false, status: 401 })), /HTTP 401/);
  await assert.rejects(chat(config, [], { name: 'x', schema: {} }, async () => ({ ok: true, json: async () => ({ choices: [{ finish_reason: 'length', message: { content: '{}' } }] }) })), /incomplete/);
});

test('computes ceilings and splits model boundaries at local limits', async () => {
  let request;
  const cues = [{ id: 1, startMs: 0, endMs: 1000, text: 'one' }, { id: 2, startMs: 1500, endMs: 2000, text: 'two' }, { id: 3, startMs: 4000, endMs: 5000, text: 'three' }];
  const ids = await merge(config, cues, provider({ endCueIds: [3] }, (_, body) => {
    assert.ok(body.messages[0].content.startsWith(MERGE_PROMPT));
    request = body;
    assert.deepEqual(JSON.parse(body.messages[1].content).cues.map(c => c.maxEndCueId), [2, 2, 3]);
  }));
  assert.deepEqual(request.thinking, { type: 'disabled' });
  assert.deepEqual(ids, [2, 3]);
  await assert.rejects(merge(config, cues, provider({ endCueIds: [1, 1, 3] })), /invalid caption/);
  await assert.rejects(merge(config, cues, provider({ endCueIds: [2] })), /incomplete caption/);
});

test('enforces word and duration limits and preserves oversized cues', async () => {
  const cues = [{ id: 1, startMs: 0, endMs: 100, text: 'word '.repeat(31) }, { id: 2, startMs: 100, endMs: 12000, text: 'a' }, { id: 3, startMs: 12000, endMs: 12101, text: 'b' }];
  assert.deepEqual(await merge(config, cues, provider({ endCueIds: [3] })), [1, 2, 3]);
});
