import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const cart = await getDomainService().viewCart(userId);
    return NextResponse.json(cart);
  } catch (error) {
    return jsonError(error);
  }
}