import { NextResponse } from 'next/server';
import { resolveRequestUserId } from '@/lib/auth/resolve-request-user';
import { CitySchema, getDomainService } from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const userId = await resolveRequestUserId(request);
    if (!userId) return unauthorizedResponse();

    const sp = new URL(request.url).searchParams;
    const cityParam = sp.get('city');
    const result = await getDomainService().searchRestaurants(userId, {
      city: cityParam ? CitySchema.parse(cityParam) : undefined,
      cuisine: sp.get('cuisine') ?? undefined,
      query: sp.get('query') ?? undefined,
      vegOnly: sp.get('vegOnly') === 'true' ? true : undefined,
      jainOnly: sp.get('jainOnly') === 'true' ? true : undefined,
      maxPricePaise: sp.get('maxPrice') ? Math.round(Number(sp.get('maxPrice')) * 100) : undefined,
      minRating: sp.get('minRating') ? Number(sp.get('minRating')) : undefined,
      maxEtaMinutes: sp.get('maxEta') ? Number(sp.get('maxEta')) : undefined,
      minSpice: sp.get('minSpice') ? Number(sp.get('minSpice')) : undefined,
      openOnly: sp.get('openOnly') === 'true' ? true : undefined,
      page: sp.get('page') ? Number(sp.get('page')) : undefined,
      pageSize: sp.get('pageSize') ? Number(sp.get('pageSize')) : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}