import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { getDomainService } from '@/lib/domain';
import { getDishImagePath } from '@/lib/domain/dish-images';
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
    const sp = new URL(request.url).searchParams;
    const result = await getDomainService().getMenu(userId, {
      restaurantId: id,
      query: sp.get('query') ?? undefined,
      vegOnly: sp.get('vegOnly') === 'true' ? true : undefined,
      jainOnly: sp.get('jainOnly') === 'true' ? true : undefined,
      maxPricePaise: sp.get('maxPrice') ? Math.round(Number(sp.get('maxPrice')) * 100) : undefined,
      minSpice: sp.get('minSpice') ? Number(sp.get('minSpice')) : undefined,
      maxSpice: sp.get('maxSpice') ? Number(sp.get('maxSpice')) : undefined,
      onlySafeForUser: sp.get('onlySafe') === 'true' ? true : undefined,
      page: sp.get('page') ? Number(sp.get('page')) : undefined,
      pageSize: sp.get('pageSize') ? Number(sp.get('pageSize')) : undefined,
    });
    return NextResponse.json({ ...result, dishes: result.dishes.map((d) => ({ ...d, image_url: getDishImagePath(d.name) })) });
  } catch (error) {
    return jsonError(error);
  }
}