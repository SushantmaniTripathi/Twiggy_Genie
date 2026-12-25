import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { placeGroupOrder } from '@/lib/domain/groups';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const PlaceSchema = z.object({
  confirmationId: z.string().trim().min(1).max(200),
  confirmHighValue: z.boolean().optional().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session || !session.profile) return unauthorizedResponse();
    const { code } = await context.params;
    const body = PlaceSchema.parse(await request.json());
    const placed = await placeGroupOrder({
      code,
      hostProfile: session.profile,
      confirmationId: body.confirmationId,
      confirmHighValue: body.confirmHighValue,
    });
    return NextResponse.json(placed, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}