import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { CITIES } from '@/lib/domain/constants';
import { sanitizeName } from '@/lib/domain/sanitize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const sp = new URL(request.url).searchParams;
    const cityParam = sp.get('city')?.trim() ?? '';
    const cuisineParam = sp.get('cuisine')?.trim() ?? '';
    const queryParam = sp.get('query')?.trim().toLowerCase() ?? '';
    const openOnly = sp.get('openOnly') === 'true';

    const admin = getSupabaseAdmin();
    let q = admin
      .from('restaurants')
      .select('id, name, city, cuisine, rating, open_hours, is_open, price_band')
      .order('rating', { ascending: false })
      .order('id', { ascending: true });
    if ((CITIES as readonly string[]).includes(cityParam)) q = q.eq('city', cityParam);
    if (cuisineParam) q = q.eq('cuisine', cuisineParam);
    if (openOnly) q = q.eq('is_open', true);

    const { data, error } = await q;
    if (error) throw new Error(error.message);

    const restaurants = (data ?? [])
      .map((r) => ({
        id: String(r.id),
        name: sanitizeName(String(r.name)),
        city: String(r.city),
        cuisine: sanitizeName(String(r.cuisine), 60),
        rating: Number(r.rating),
        open_hours: String(r.open_hours),
        is_open: Boolean(r.is_open),
        price_band: Number(r.price_band),
      }))
      .filter((r) => (!queryParam ? true : r.name.toLowerCase().includes(queryParam) || r.cuisine.toLowerCase().includes(queryParam)));

    return NextResponse.json({ total: restaurants.length, restaurants });
  } catch {
    return NextResponse.json({ error: { code: 'DIRECTORY_ERROR', message: 'Could not load restaurants.' } }, { status: 500 });
  }
}
