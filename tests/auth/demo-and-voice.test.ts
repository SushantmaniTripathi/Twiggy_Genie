import { afterEach, describe, expect, it } from 'vitest';
import { GET as voiceConfigGet } from '@/app/api/voice/config/route';
import { DEMO_PERSONAS, getDemoPersona } from '@/lib/auth/demo-personas';

const ORIGINAL_DEEPGRAM = process.env.DEEPGRAM_API_KEY;

describe('demo personas & voice config', () => {
  afterEach(() => {
    if (ORIGINAL_DEEPGRAM === undefined) delete process.env.DEEPGRAM_API_KEY;
    else process.env.DEEPGRAM_API_KEY = ORIGINAL_DEEPGRAM;
  });

  it('defines 3 unique personas with valid lookup', () => {
    expect(DEMO_PERSONAS).toHaveLength(3);
    expect(new Set(DEMO_PERSONAS.map((p) => p.id)).size).toBe(3);
    expect(getDemoPersona('jain_mum')?.diet).toBe('jain');
    expect(getDemoPersona('unknown')).toBeNull();
  });

  it('returns browser default without DEEPGRAM_API_KEY and deepgram when set', async () => {
    delete process.env.DEEPGRAM_API_KEY;
    const r1 = await voiceConfigGet();
    expect(await r1.json()).toEqual({ provider: 'browser', fallback: 'browser' });

    process.env.DEEPGRAM_API_KEY = 'dg-test';
    const r2 = await voiceConfigGet();
    expect(await r2.json()).toEqual({ provider: 'deepgram', fallback: 'browser' });
  });
});
