import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService, UpdateProfileInputSchema } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    return NextResponse.json({ profile: session.profile, email: session.email });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const raw = await request.json();
    const parsed = UpdateProfileInputSchema.parse(raw);
    const updated = await getDomainService().updateProfile(session.userId, parsed);
    return NextResponse.json({ profile: updated });
  } catch (error) {
    return jsonError(error);
  }
}