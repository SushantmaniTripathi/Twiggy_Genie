import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { PlaceOrderInputSchema, getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const orders = await getDomainService().listOrders(userId, 20);
    return NextResponse.json({ orders });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    const body = PlaceOrderInputSchema.parse(await request.json());
    const order = await getDomainService().placeOrder(userId, body);
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}