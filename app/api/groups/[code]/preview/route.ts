import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { previewGroupOrder } from '@/lib/domain/groups';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function POST(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const { code } = await context.params;
    const preview = await previewGroupOrder(code, session.userId);
    return NextResponse.json({ preview });
  } catch (error) {
    return jsonError(error);
  }
}