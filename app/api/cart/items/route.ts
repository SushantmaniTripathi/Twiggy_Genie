import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { AddToCartInputSchema, getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const input = AddToCartInputSchema.parse(await request.json());
    const cart = await getDomainService().addToCart(userId, input);
    return NextResponse.json(cart);
  } catch (error) {
    return jsonError(error);
  }
}