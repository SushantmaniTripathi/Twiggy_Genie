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
  const modelId = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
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
export function isGroqLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { statusCode?: number; message?: string; cause?: unknown };
  if (err.statusCode === 429 || err.statusCode === 413) return true;
  if (
    typeof err.message === 'string' &&
    /\b(429|413)\b|rate[\s_-]?limit|tokens per minute|\bTPM\b|request too large|upgrade to dev tier/i.test(
      err.message,
    )
  ) {
    return true;
  }
  return err.cause ? isGroqLimitError(err.cause) : false;
}

export function getFriendlyAgentError(error: unknown): string {
  if (isGroqLimitError(error)) {
    return 'Genie is handling a lot of requests right now. Please try again in a few seconds.';
  }
  return 'Something went wrong while contacting Genie. Please try again in a moment.';
}
