import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const enableGroqTts = hasGroq && process.env.ENABLE_GROQ_TTS === 'true';
  return NextResponse.json({
    stt: hasGroq ? 'groq' : 'browser',
    tts: enableGroqTts ? 'groq' : 'browser',
    fallback: 'browser',
  });
}
