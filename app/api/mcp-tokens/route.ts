import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const CreateTokenSchema = z.object({
  label: z.string().trim().min(1).max(40).optional().default('default'),
  ttl_seconds: z.number().int().positive().max(365 * 24 * 3600).optional(),
});

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const tokens = await getDomainService().listMcpTokens(session.userId);
    return NextResponse.json({ tokens });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const body = CreateTokenSchema.parse(await request.json().catch(() => ({})));
    const created = await getDomainService().createMcpToken(
      session.userId,
      body.label,
      body.ttl_seconds,
    );
    return NextResponse.json({ token: created.token, record: created.record }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}