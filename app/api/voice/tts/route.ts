import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const ALLOWED_VOICES = ['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'] as const;

const TtsSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

export async function POST(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) return unauthorizedResponse();

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || process.env.ENABLE_GROQ_TTS !== 'true') {
    return NextResponse.json(
      { error: { code: 'TTS_BROWSER_DEFAULT', message: 'Using unlimited browser speech output.' } },
      { status: 501 },
    );
  }

  let text: string;
  try {
    text = TtsSchema.parse(await request.json()).text;
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Provide non-empty text up to 1000 characters.' } },
      { status: 400 },
    );
  }

  const snippet = text.length > 400 ? text.slice(0, 400).replace(/\s+\S*$/, '') : text;
  const rawVoice = (process.env.GROQ_TTS_VOICE?.trim() || 'autumn').toLowerCase();
  const voice = (ALLOWED_VOICES as readonly string[]).includes(rawVoice) ? rawVoice : 'autumn';
  const model = process.env.GROQ_TTS_MODEL?.trim() || 'canopylabs/orpheus-v1-english';

  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, voice, input: snippet, response_format: 'wav' }),
    });
    if (!groqRes.ok) {
      return NextResponse.json(
        { error: { code: 'TTS_UNAVAILABLE', message: 'Server TTS unavailable; falling back to browser speech.' } },
        { status: groqRes.status === 429 ? 429 : 503 },
      );
    }
    const buf = await groqRes.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'TTS_FAILED', message: 'Voice synthesis failed.' } },
      { status: 502 },
    );
  }
}
