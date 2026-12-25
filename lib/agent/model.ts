import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import type { LanguageModel } from 'ai';

export interface ModelCandidate {
  provider: 'gemini' | 'groq';
  modelId: string;
  model: LanguageModel;
}

export function getAgentModelCandidates(): ModelCandidate[] {
  const preferred = (process.env.LLM_PROVIDER ?? 'gemini').toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiModelId = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const groqModelId = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';

  const candidates: ModelCandidate[] = [];

  const pushGemini = () => {
    if (!geminiKey) return;
    const google = createGoogleGenerativeAI({ apiKey: geminiKey });
    candidates.push({ provider: 'gemini', modelId: geminiModelId, model: google(geminiModelId) });
    if (geminiModelId !== 'gemini-3.5-flash') {
      candidates.push({ provider: 'gemini', modelId: 'gemini-3.5-flash', model: google('gemini-3.5-flash') });
    }
  };

  const pushGroq = () => {
    if (!groqKey) return;
    const groq = createGroq({ apiKey: groqKey });
    candidates.push({ provider: 'groq', modelId: groqModelId, model: groq(groqModelId) });
    if (groqModelId !== 'openai/gpt-oss-20b') {
      candidates.push({ provider: 'groq', modelId: 'openai/gpt-oss-20b', model: groq('openai/gpt-oss-20b') });
    }
  };

  if (preferred === 'groq') {
    pushGroq();
    pushGemini();
  } else {
    pushGemini();
    pushGroq();
  }

  if (candidates.length === 0) {
    throw new Error('Missing LLM API key. Set GEMINI_API_KEY or GROQ_API_KEY.');
  }
  return candidates;
}

export function getAgentModel(): ModelCandidate {
  const first = getAgentModelCandidates()[0];
  if (!first) {
    throw new Error('Missing LLM API key. Set GEMINI_API_KEY or GROQ_API_KEY.');
  }
  return first;
}

export function isProviderLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { statusCode?: number; message?: string; cause?: unknown };
  if (err.statusCode === 429 || err.statusCode === 413 || err.statusCode === 503) return true;
  if (
    typeof err.message === 'string' &&
    /\b(429|413|503)\b|rate[\s_-]?limit|quota|resource[\s_-]?exhausted|tokens per minute|\bTPM\b|request too large|upgrade to dev tier|overloaded/i.test(
      err.message,
    )
  ) {
    return true;
  }
  return err.cause ? isProviderLimitError(err.cause) : false;
}

export const isGroqLimitError = isProviderLimitError;

export function extractRetryAfterMs(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const err = error as {
    responseHeaders?: Record<string, string>;
    cause?: unknown;
  };
  if (!isProviderLimitError(error)) return null;

  const headers = err.responseHeaders;
  const retryRaw = headers?.['retry-after'] ?? headers?.['Retry-After'];
  if (retryRaw) {
    const secs = Number(retryRaw);
    if (Number.isFinite(secs) && secs >= 0) return Math.min(60_000, Math.ceil(secs * 1000));
    const dateMs = Date.parse(retryRaw);
    if (Number.isFinite(dateMs)) return Math.min(60_000, Math.max(1000, dateMs - Date.now()));
  }
  return err.cause ? extractRetryAfterMs(err.cause) ?? 5000 : 5000;
}

export function getFriendlyAgentError(error: unknown): string {
  if (isProviderLimitError(error)) {
    return 'Genie is handling a lot of requests right now. Please try again in a few seconds.';
  }
  return 'Something went wrong while contacting Genie. Please try again in a moment.';
}