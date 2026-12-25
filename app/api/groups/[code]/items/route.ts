import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setGroupMemberItem } from '@/lib/domain/groups';
import { jsonError } from '@/lib/http/errors';

export const runtime = 'nodejs';

const ItemSchema = z.object({
  memberToken: z.string().trim().min(10).max(120),
  dishId: z.string().trim().min(1).max(20),
  quantity: z.number().int().min(0).max(25),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const body = ItemSchema.parse(await request.json());
    const view = await setGroupMemberItem({
      code,
      memberToken: body.memberToken,
      dishId: body.dishId,
      quantity: body.quantity,
    });
    return NextResponse.json({ group: view });
  } catch (error) {
    return jsonError(error);
  }
}