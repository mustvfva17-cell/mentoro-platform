// Provider adapters and the only place that knows how to reach a model.
//
// One provider today (Groq free tier), with adapters ready for the others so a new free key
// is a config line, not a rewrite. Every provider here speaks the OpenAI chat-completions
// shape, so the request builder is shared.
//
// Keys are never printed, logged or written into the repo. Resolution order:
//   1. an environment variable (GROQ_API_KEY, ...)
//   2. the key file named by GROQ_API_KEY_FILE, if set
//   3. a vault copy in ~/.vault/<slug>/password, matched by slug prefix
// The vault copy only exists after the user allows sandbox use for that item
// (`tools vault write-file --name "Groq API key muse-fcc-2" --key password`).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const HOME = homedir();
const VAULT_DIR = join(HOME, '.vault');

export const PROVIDERS = {
  groq: {
    id: 'groq',
    label: 'Groq (free tier)',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyEnv: 'GROQ_API_KEY',
    keyFileEnv: 'GROQ_API_KEY_FILE',
    vaultPrefixes: ['groq-api-key-'],
    // Free tier is per organisation, so a second key from the same account buys nothing.
    notes: 'Per-model request and token ceilings; resets inside a minute.',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini API (free tier)',
    // The OpenAI-compatible surface, so the same request builder serves every provider.
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyEnv: 'GEMINI_API_KEY',
    keyFileEnv: 'GEMINI_API_KEY_FILE',
    vaultPrefixes: ['gemini-api-key-'],
    // Free tier on the owner's project (checked in AI Studio, 2026-12-08):
    // gemini-3.5-flash-lite 15 RPM / 250K TPM / 500 RPD; gemini-4-hydrogen 5 RPM / 250K TPM / 20 RPD;
    // every other text model is 0 on this tier.
    notes: 'Per-day caps are low; planner and reviewer only.',
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM (free trial credits)',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyEnv: 'NVIDIA_API_KEY',
    keyFileEnv: 'NVIDIA_API_KEY_FILE',
    vaultPrefixes: ['nvidia-api-key-'],
    notes: 'Adapter ready; no key in the vault yet.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter (free models)',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyEnv: 'OPENROUTER_API_KEY',
    keyFileEnv: 'OPENROUTER_API_KEY_FILE',
    vaultPrefixes: ['openrouter-api-key-'],
    notes: 'Adapter ready; no key in the vault yet.',
  },
};

function readSecret(path) {
  try {
    const value = readFileSync(path, 'utf8').trim();
    return value || null;
  } catch {
    return null;
  }
}

function vaultCandidates(prefixes) {
  if (!existsSync(VAULT_DIR)) return [];
  let entries = [];
  try {
    entries = readdirSync(VAULT_DIR, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => prefixes.some((prefix) => name.startsWith(prefix)))
    .sort()
    .map((name) => join(VAULT_DIR, name, 'password'));
}

// Returns { value, source } or { value: null, source, reason } without ever exposing the key.
export function resolveKey(providerId, { keyFile } = {}) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error(`Unknown provider "${providerId}".`);
  const explicit = keyFile || (provider.keyFileEnv ? process.env[provider.keyFileEnv] : null);
  if (explicit) {
    const value = readSecret(explicit);
    if (value) return { value, source: `file:${explicit}` };
  }
  if (process.env[provider.keyEnv]) {
    return { value: process.env[provider.keyEnv].trim(), source: `env:${provider.keyEnv}` };
  }
  for (const path of vaultCandidates(provider.vaultPrefixes)) {
    const value = readSecret(path);
    if (value) return { value, source: `vault:${path}` };
  }
  return {
    value: null,
    source: 'none',
    reason: `No ${provider.label} key. Set ${provider.keyEnv} or ${provider.keyFileEnv}, or store it in the vault as "${provider.vaultPrefixes[0]}…" and allow sandbox use for it.`,
  };
}

// Where the pipeline looked, so a caller can see a wrong box or a missing file instead of
// guessing. Paths only, never values.
export function keySearchPaths(providerId) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error(`Unknown provider "${providerId}".`);
  const paths = [];
  if (provider.keyFileEnv) paths.push({ source: `env ${provider.keyFileEnv}`, path: process.env[provider.keyFileEnv] || null });
  paths.push({ source: `env ${provider.keyEnv}`, path: process.env[provider.keyEnv] ? '(set)' : null });
  for (const path of vaultCandidates(provider.vaultPrefixes)) paths.push({ source: 'vault', path });
  return { provider: provider.id, home: HOME, vaultDir: VAULT_DIR, vaultExists: existsSync(VAULT_DIR), paths };
}

export function providerStatus() {
  return Object.values(PROVIDERS).map((provider) => {
    const resolved = resolveKey(provider.id);
    return {
      provider: provider.id,
      label: provider.label,
      configured: Boolean(resolved.value),
      keySource: resolved.value ? resolved.source.replace(/[^:]+$/, '<redacted>') : null,
      reason: resolved.value ? undefined : resolved.reason,
      notes: provider.notes,
    };
  });
}

// ---- rate limiting -------------------------------------------------------
// Groq reports the window in the response headers. We keep one serial queue per model and
// respect the token reset it reports, so a burst of calls does not burn a minute of budget.

const MODEL_CLOCK = new Map();

function parseDuration(text) {
  if (!text) return 0;
  const match = /^(?:(\d+)m)?([\d.]+)s$/.exec(text.trim());
  if (!match) return 0;
  const minutes = Number(match[1] || 0);
  const seconds = Number(match[2] || 0);
  return minutes * 60_000 + seconds * 1000;
}

function rememberReset(model, headers) {
  const reset = parseDuration(headers.get('x-ratelimit-reset-tokens'));
  if (reset > 0) MODEL_CLOCK.set(model, Date.now() + reset);
}

async function waitForModel(model) {
  const until = MODEL_CLOCK.get(model) || 0;
  const delay = until - Date.now();
  if (delay > 0) await sleep(Math.min(delay, 20_000));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---- chat ----------------------------------------------------------------

export class Budget {
  constructor({ maxCalls = 40, maxTokens = 200_000 } = {}) {
    this.maxCalls = maxCalls;
    this.maxTokens = maxTokens;
    this.calls = 0;
    this.tokens = 0;
  }

  charge(usage) {
    this.calls += 1;
    this.tokens += (usage?.prompt_tokens || 0) + (usage?.completion_tokens || 0);
    if (this.calls > this.maxCalls) throw new Error(`Call budget exhausted (${this.maxCalls} calls).`);
    if (this.tokens > this.maxTokens) throw new Error(`Token budget exhausted (${this.maxTokens} tokens).`);
  }
}

export function makeChat({ budget = new Budget(), log = () => {} } = {}) {
  const keys = new Map();

  function keyFor(providerId, keyFile) {
    if (!keys.has(providerId)) keys.set(providerId, resolveKey(providerId, { keyFile }));
    const entry = keys.get(providerId);
    if (!entry.value) throw new Error(entry.reason);
    return entry.value;
  }

  return async function chat({
    model,
    provider = 'groq',
    messages,
    temperature = 0.2,
    maxTokens = 1200,
    json = false,
    keyFile,
    label = '',
    attempts = 5,
  }) {
    const providerConfig = PROVIDERS[provider];
    if (!providerConfig) throw new Error(`Unknown provider "${provider}".`);
    const key = keyFor(provider, keyFile);
    let lastError = null;
    let useJson = json;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      await waitForModel(model);
      const started = Date.now();
      const body = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      };
      if (useJson) body.response_format = { type: 'json_object' };
      let response;
      try {
        response = await fetch(`${providerConfig.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(120_000),
        });
      } catch (error) {
        lastError = new Error(`${model} network error: ${error.message}`);
        await sleep(1000 * attempt);
        continue;
      }
      rememberReset(model, response.headers);
      const latencyMs = Date.now() - started;
      const raw = await response.text();
      if (response.ok) {
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          lastError = new Error(`${model} returned non-JSON body`);
          continue;
        }
        const usage = parsed.usage || {};
        budget.charge(usage);
        const text = parsed.choices?.[0]?.message?.content ?? '';
        log({ event: 'call', model, label, attempt, latencyMs, usage, chars: text.length });
        return { text, usage, model, latencyMs, attempts: attempt };
      }
      // JSON mode and reasoning models fight each other: drop the mode and retry once.
      if (response.status === 400 && /json_validate_failed|Failed to generate JSON/.test(raw) && useJson) {
        useJson = false;
        lastError = new Error(`${model} failed JSON mode; retrying as text`);
        continue;
      }
      if (response.status === 429 && /quota|exceeded/i.test(raw)) {
        throw new Error(`${model} HTTP 429: quota exhausted (${raw.slice(0, 160)})`);
      }
      if (response.status === 503) {
        throw new Error(`${model} HTTP 503: model unavailable (${raw.slice(0, 160)})`);
      }
      if (response.status === 429 || response.status >= 500) {
        const retryAfter = parseDuration(response.headers.get('retry-after'))
          || parseDuration(response.headers.get('x-ratelimit-reset-tokens'))
          || 2000 * attempt;
        lastError = new Error(`${model} HTTP ${response.status}: ${raw.slice(0, 200)}`);
        log({ event: 'retry', model, label, attempt, status: response.status, waitMs: retryAfter });
        await sleep(Math.min(retryAfter + 250, 25_000));
        continue;
      }
      throw new Error(`${model} HTTP ${response.status}: ${raw.slice(0, 400)}`);
    }
    throw lastError || new Error(`${model} failed after ${attempts} attempts`);
  };
}

// Pull the first JSON object or array out of a model reply, tolerating fences and prose.
export function extractJson(text) {
  if (!text) throw new Error('Empty model reply.');
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [];
  if (fenced) candidates.push(fenced[1]);
  candidates.push(text);
  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      // fall through to balanced scan
    }
    const start = trimmed.search(/[{[]/);
    if (start === -1) continue;
    const open = trimmed[start];
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < trimmed.length; index += 1) {
      const char = trimmed[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === open) depth += 1;
      else if (char === close) {
        depth -= 1;
        if (depth === 0) {
          const slice = trimmed.slice(start, index + 1);
          try {
            return JSON.parse(slice);
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new Error(`No JSON found in reply: ${text.slice(0, 200)}`);
}
