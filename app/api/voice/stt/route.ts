import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

function pickExtension(mime: string): string {
  const clean = mime.toLowerCase();
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  return 'webm';
}

export async function POST(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) return unauthorizedResponse();

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: { code: 'VOICE_UNCONFIGURED', message: 'Voice input is temporarily unavailable.' } },
      { status: 503 },
    );
  }

  try {
    const contentType = (request.headers.get('content-type') || 'audio/webm').split(';')[0]!.trim();
    const audioBuffer = await request.arrayBuffer();
    if (audioBuffer.byteLength === 0 || audioBuffer.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: { code: 'INVALID_AUDIO', message: 'Audio clip must be between 1 byte and 10 MB.' } },
        { status: 400 },
      );
    }

    const langParam = new URL(request.url).searchParams.get('lang')?.trim().toLowerCase();
    const ext = pickExtension(contentType);
    const model = process.env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo';

    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: contentType }), `clip.${ext}`);
    form.append('model', model);
    form.append('response_format', 'json');
    if (langParam === 'en' || langParam === 'hi') {
      form.append('language', langParam);
    }
    form.append(
      'prompt',
      'Indian food ordering in English or Hinglish: masala dosa, paneer biryani, idli sambar, veg, jain, peanuts, confirm, haan.',
    );

    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!groqRes.ok) {
      return NextResponse.json(
        { error: { code: 'STT_FAILED', message: 'Voice transcription is busy right now. Please type or retry.' } },
        { status: groqRes.status === 429 ? 429 : 502 },
      );
    }
    const json = (await groqRes.json()) as { text?: string };
    return NextResponse.json({ transcript: json.text?.trim() ?? '' });
  } catch {
    return NextResponse.json(
      { error: { code: 'STT_FAILED', message: 'Voice transcription failed. Please try again.' } },
      { status: 502 },
    );
  }
}
