import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const TtsSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

export async function POST(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) return unauthorizedResponse();

  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: { code: 'VOICE_BROWSER_ONLY', message: 'Deepgram key not configured; use browser speech synthesis.' } },
      { status: 501 },
    );
  }

  try {
    const { text } = TtsSchema.parse(await request.json());
    const dgRes = await fetch('https://api.deepgram.com/v1/speak?model=aura-2-thalia-en', {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });
    if (!dgRes.ok) {
      return NextResponse.json({ error: { code: 'TTS_FAILED', message: 'Voice playback temporarily unavailable.' } }, { status: 502 });
    }
    const buf = await dgRes.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: { code: 'TTS_FAILED', message: 'Voice synthesis failed.' } }, { status: 502 });
  }
}