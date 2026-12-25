import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { createGroupOrder, listHostGroupOrders } from '@/lib/domain/groups';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const CreateGroupSchema = z.object({
  title: z.string().trim().min(1).max(60).optional().default('Group Order'),
  restaurantId: z.string().trim().min(1).max(20),
});

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return unauthorizedResponse();
    const groups = await listHostGroupOrders(session.userId);
    return NextResponse.json({ groups });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session || !session.profile) return unauthorizedResponse();
    const body = CreateGroupSchema.parse(await request.json());
    const created = await createGroupOrder({
      hostProfile: session.profile,
      title: body.title,
      restaurantId: body.restaurantId,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}