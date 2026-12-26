import { afterEach, describe, expect, it } from 'vitest';
import { GET as voiceConfigGet } from '@/app/api/voice/config/route';
import { DEMO_PERSONAS, getDemoPersona } from '@/lib/auth/demo-personas';

const ORIGINAL_GROQ = process.env.GROQ_API_KEY;
const ORIGINAL_TTS = process.env.ENABLE_GROQ_TTS;

describe('demo personas & hybrid never-limit voice config', () => {
  afterEach(() => {
    if (ORIGINAL_GROQ === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = ORIGINAL_GROQ;
    if (ORIGINAL_TTS === undefined) delete process.env.ENABLE_GROQ_TTS;
    else process.env.ENABLE_GROQ_TTS = ORIGINAL_TTS;
  });

  it('defines 3 unique personas with valid lookup', () => {
    expect(DEMO_PERSONAS).toHaveLength(3);
    expect(new Set(DEMO_PERSONAS.map((p) => p.id)).size).toBe(3);
    expect(getDemoPersona('jain_mum')?.diet).toBe('jain');
    expect(getDemoPersona('unknown')).toBeNull();
  });

  it('defaults to unlimited browser voice without GROQ_API_KEY and enables Groq STT with unlimited browser TTS when key set', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.ENABLE_GROQ_TTS;
    const r1 = await voiceConfigGet();
    expect(await r1.json()).toEqual({ stt: 'browser', tts: 'browser', fallback: 'browser' });

    process.env.GROQ_API_KEY = 'gsk_test';
    const r2 = await voiceConfigGet();
    expect(await r2.json()).toEqual({ stt: 'groq', tts: 'browser', fallback: 'browser' });

    process.env.ENABLE_GROQ_TTS = 'true';
    const r3 = await voiceConfigGet();
    expect(await r3.json()).toEqual({ stt: 'groq', tts: 'groq', fallback: 'browser' });
  });
});
