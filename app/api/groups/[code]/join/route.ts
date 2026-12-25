import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { DietSchema } from '@/lib/domain';
import { joinGroupOrder } from '@/lib/domain/groups';
import { jsonError } from '@/lib/http/errors';

export const runtime = 'nodejs';

const JoinSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const body = JoinSchema.parse(await request.json());
    const session = await getAuthenticatedSession().catch(() => null);
    const joined = await joinGroupOrder({
      code,
      displayName: body.displayName,
      diet: body.diet,
      allergens: body.allergens,
      userId: session?.userId ?? null,
    });
    return NextResponse.json(joined, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}