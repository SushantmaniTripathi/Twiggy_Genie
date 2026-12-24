import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const { id } = await context.params;
    const order = await getDomainService().trackOrder(userId, { orderId: id });
    return NextResponse.json(order);
  } catch (error) {
    return jsonError(error);
  }
}