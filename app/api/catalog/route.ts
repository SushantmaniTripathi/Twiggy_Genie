import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { CITIES } from '@/lib/domain/constants';
import { getDishImagePath } from '@/lib/domain/dish-images';
import { sanitizeName } from '@/lib/domain/sanitize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const sp = new URL(request.url).searchParams;
    const cityParam = sp.get('city')?.trim() ?? '';
    const dietParam = sp.get('diet')?.trim() ?? '';
    const queryParam = sp.get('query')?.trim() ?? '';
    const restaurantParam = sp.get('restaurant')?.trim() ?? '';
    const openOnly = sp.get('openOnly') === 'true';
    const page = Math.max(1, Number.parseInt(sp.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(24, Math.max(1, Number.parseInt(sp.get('pageSize') ?? '12', 10) || 12));

    const admin = getSupabaseAdmin();
    let restQuery = admin
      .from('restaurants')
      .select('id, name, city, cuisine, rating, is_open, open_hours');
    if (restaurantParam) {
      restQuery = restQuery.eq('id', restaurantParam);
    }
    if ((CITIES as readonly string[]).includes(cityParam)) {
      restQuery = restQuery.eq('city', cityParam);
    }
    if (openOnly) {
      restQuery = restQuery.eq('is_open', true);
    }
    const { data: rests, error: restErr } = await restQuery;
    if (restErr) throw new Error(restErr.message);
    const restMap = new Map((rests ?? []).map((r) => [String(r.id), r]));
    const restIds = [...restMap.keys()];
    if (restIds.length === 0) {
      return NextResponse.json({ total: 0, page, pageSize, hasMore: false, dishes: [] });
    }

    let dishQuery = admin
      .from('dishes')
      .select('id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price_paise, rating', {
        count: 'exact',
      })
      .in('restaurant_id', restIds);

    if (dietParam === 'jain') {
      dishQuery = dishQuery.eq('veg_type', 'veg').eq('jain_friendly', true);
    } else if (dietParam === 'veg') {
      dishQuery = dishQuery.eq('veg_type', 'veg');
    } else if (dietParam === 'eggetarian') {
      dishQuery = dishQuery.in('veg_type', ['veg', 'egg']);
    } else if (dietParam === 'nonveg') {
      dishQuery = dishQuery.eq('veg_type', 'nonveg');
    }

    if (queryParam) {
      dishQuery = dishQuery.ilike('name', `%${queryParam.replace(/[%_]/g, '')}%`);
    }

    const from = (page - 1) * pageSize;
    const { data: dishes, count, error: dishErr } = await dishQuery
      .order('rating', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (dishErr) throw new Error(dishErr.message);

    const mapped = (dishes ?? []).map((d) => {
      const rest = restMap.get(String(d.restaurant_id));
      const cleanName = sanitizeName(String(d.name));
      return {
        id: String(d.id),
        name: cleanName,
        image_url: getDishImagePath(cleanName),
        restaurant_id: String(d.restaurant_id),
        restaurant_name: rest ? sanitizeName(String(rest.name)) : String(d.restaurant_id),
        city: rest ? String(rest.city) : '',
        cuisine: rest ? sanitizeName(String(rest.cuisine), 60) : '',
        restaurant_open: rest ? Boolean(rest.is_open) : false,
        veg_type: (d.veg_type as string | null) ?? null,
        jain_friendly: Boolean(d.jain_friendly),
        spice_level: Number(d.spice_level),
        allergens: Array.isArray(d.allergens) ? d.allergens.map(String) : [],
        price_rupees: Number((Number(d.price_paise) / 100).toFixed(2)),
        rating: Number(d.rating),
      };
    });

    const total = count ?? mapped.length;
    return NextResponse.json({
      total,
      page,
      pageSize,
      hasMore: from + pageSize < total,
      dishes: mapped,
    });
  } catch {
    return NextResponse.json({ error: { code: 'CATALOG_ERROR', message: 'Could not load catalog.' } }, { status: 500 });
  }
}
