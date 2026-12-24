import { NextResponse } from 'next/server';
import { fetchWeatherContext } from '@/lib/agent/weather';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) return unauthorizedResponse();
  if (!session.profile) return NextResponse.json({ weather: null });
  const weather = await fetchWeatherContext(session.profile.lat, session.profile.lng);
  return NextResponse.json({ weather });
}