import { afterEach, describe, expect, it } from 'vitest';
import { getAgentModelCandidates, getFriendlyAgentError, isProviderLimitError } from '@/lib/agent/model';

const ORIGINAL_ENV = { ...process.env };

describe('agent model candidates & error masking', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('orders Gemini primary with flash + Groq fallbacks by default', () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'gem-test';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.GROQ_API_KEY = 'groq-test';
    process.env.GROQ_MODEL = 'openai/gpt-oss-120b';

    const ids = getAgentModelCandidates().map((c) => `${c.provider}:${c.modelId}`);
    expect(ids).toEqual([
      'gemini:gemini-3.5-flash-lite',
      'gemini:gemini-3.5-flash',
      'groq:openai/gpt-oss-120b',
      'groq:openai/gpt-oss-20b',
    ]);
  });

  it('reverses order when LLM_PROVIDER=groq', () => {
    process.env.LLM_PROVIDER = 'groq';
    process.env.GEMINI_API_KEY = 'gem-test';
    process.env.GROQ_API_KEY = 'groq-test';
    delete process.env.GEMINI_MODEL;
    delete process.env.GROQ_MODEL;

    const first = getAgentModelCandidates()[0];
    expect(first?.provider).toBe('groq');
    expect(first?.modelId).toBe('openai/gpt-oss-120b');
  });

  it('throws when no provider key is set', () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GROQ_API_KEY;
    expect(() => getAgentModelCandidates()).toThrow(/Missing LLM API key/);
  });

  it('detects 429/413/503/TPM/quota errors including nested causes', () => {
    expect(isProviderLimitError({ statusCode: 429 })).toBe(true);
    expect(isProviderLimitError({ statusCode: 413 })).toBe(true);
    expect(isProviderLimitError({ message: 'Limit 8000, Requested 10176 TPM' })).toBe(true);
    expect(isProviderLimitError({ message: 'RESOURCE_EXHAUSTED quota exceeded' })).toBe(true);
    expect(isProviderLimitError({ cause: { statusCode: 503 } })).toBe(true);
    expect(isProviderLimitError({ message: 'ordinary bug' })).toBe(false);
  });

  it('masks org IDs, TPM numbers, and billing URLs in friendly error', () => {
    const raw = {
      statusCode: 413,
      message: 'Request too large org_01k8tvz TPM Limit 8000 https://console.groq.com/settings/billing',
    };
    const msg = getFriendlyAgentError(raw);
    expect(msg).not.toMatch(/org_|TPM|8000|groq|billing/i);
    expect(msg).toMatch(/try again/i);
  });
});
