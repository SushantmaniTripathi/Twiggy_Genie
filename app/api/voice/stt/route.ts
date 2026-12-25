import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) return unauthorizedResponse();

  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: { code: 'VOICE_BROWSER_ONLY', message: 'Deepgram key not configured; use browser speech recognition.' } },
      { status: 501 },
    );
  }

  try {
    const contentType = request.headers.get('content-type') || 'audio/webm';
    const audioBuffer = await request.arrayBuffer();
    if (audioBuffer.byteLength === 0 || audioBuffer.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json({ error: { code: 'INVALID_AUDIO', message: 'Audio clip must be between 1 byte and 10 MB.' } }, { status: 400 });
    }

    const dgRes = await fetch('https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&language=multi', {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': contentType,
      },
      body: audioBuffer,
    });
    if (!dgRes.ok) {
      return NextResponse.json({ error: { code: 'STT_FAILED', message: 'Voice transcription temporarily unavailable.' } }, { status: 502 });
    }
    const json = (await dgRes.json()) as {
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string }> }> };
    };
    const transcript = json.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? '';
    return NextResponse.json({ transcript });
  } catch {
    return NextResponse.json({ error: { code: 'STT_FAILED', message: 'Voice transcription failed.' } }, { status: 502 });
  }
}