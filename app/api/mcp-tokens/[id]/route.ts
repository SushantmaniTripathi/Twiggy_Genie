import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const IdSchema = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const { id } = await context.params;
    const tokenId = IdSchema.parse(id);
    const revoked = await getDomainService().revokeMcpToken(session.userId, tokenId);
    if (!revoked) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Token not found.', next_action: 'Refresh your token list.' } },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true, id: tokenId });
  } catch (error) {
    return jsonError(error);
  }
}