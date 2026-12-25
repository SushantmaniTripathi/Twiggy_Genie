import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const hasDeepgram = Boolean(process.env.DEEPGRAM_API_KEY?.trim());
  return NextResponse.json({
    provider: hasDeepgram ? 'deepgram' : 'browser',
    fallback: 'browser',
  });
}