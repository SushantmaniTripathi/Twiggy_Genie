import { createGroq } from '@ai-sdk/groq';

export function getAgentModel() {
  const provider = (process.env.LLM_PROVIDER ?? 'groq').toLowerCase();
  if (provider !== 'groq') {
    throw new Error(`Unsupported LLM_PROVIDER "${provider}". Set LLM_PROVIDER=groq.`);
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error('Missing GROQ_API_KEY environment variable.');
  }
  const modelId = process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';
  const groq = createGroq({ apiKey });
  return { model: groq(modelId), modelId, provider };
}

export function extractRetryAfterMs(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const err = error as {
    statusCode?: number;
    responseHeaders?: Record<string, string>;
    cause?: unknown;
    message?: string;
  };
  const is429 =
    err.statusCode === 429 ||
    (typeof err.message === 'string' && /\b429\b|rate[\s_-]?limit/i.test(err.message));
  if (!is429) return null;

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