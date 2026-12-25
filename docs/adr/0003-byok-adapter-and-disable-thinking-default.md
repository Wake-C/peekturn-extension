---
status: accepted
---

# BYOK OpenAI-Compatible Adapter, Internal Prompts, and Disable-Thinking Default

Peekturn for YouTube runs with zero developer backend and zero user accounts, so AI features use a Bring-Your-Own-Key (BYOK) OpenAI-compatible adapter (`src/providers.js`, `src/model.js`) covering cloud presets (OpenAI, Gemini, DeepSeek, OpenRouter) and custom HTTP/HTTPS endpoints (such as self-hosted proxies, Ollama, or LM Studio) gated behind Chrome's on-demand `optional_host_permissions`. Lookup and merge prompts remain internal (`src/prompts.js`, removed from Options in v0.3.1), and `disableThinking` defaults to `true` across all non-OpenAI endpoints — including Custom endpoints (`thinking: { type: "disabled" }`, fixed in v0.3.2) — with a single automatic retry stripping optional reasoning parameters on HTTP `400`.

## Considered Options

- **Send `thinking: { type: "disabled" }` only to known presets (not Custom)**: Safer on strict endpoints, but leaves custom gateways and proxies running reasoning models slow and prone to burning tokens or breaking JSON output.
- **Expose editable prompt templates in Settings**: Gives power users control, but adds UI clutter and lets broken prompts violate the strict JSON schema expected by the Lookup Popover and Merge Cache.

## Consequences

- Providers that reject `thinking` or `reasoning_effort` with HTTP `400` still work automatically via the single fallback retry without extra parameters.
- `endpointUrl()` permits `http:` in addition to `https:` for local gateways, while rejecting embedded credentials, queries, and fragments and stripping ports when requesting Chrome host permissions.
- Changing internal merge prompts or merge policy requires bumping `POLICY` in `src/merge-cache.js` so stale cached partitions invalidate cleanly.
- As of v0.3.4, built-in SP-7 lookup prompts remain the default (`src/prompts.js`), while optional `customPromptEn`/`customPromptZh` overrides live in a collapsed-by-default **Advanced** section in Options (blank values store `""` so unmodified installs still receive built-in updates; AI explanations are never cached).
