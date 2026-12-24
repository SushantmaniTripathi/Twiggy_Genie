import { NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const BodySchema = z.object({
  budgetRupees: z.number().finite().positive().optional(),
});

export async function POST(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const body = BodySchema.parse(await request.json().catch(() => ({})));
    const preview = await getDomainService().previewOrder(userId, {
      budgetPaise: body.budgetRupees ? Math.round(body.budgetRupees * 100) : undefined,
    });
    return NextResponse.json(preview);
  } catch (error) {
    return jsonError(error);
  }
}