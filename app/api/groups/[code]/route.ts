import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { getGroupOrderView } from '@/lib/domain/groups';
import { getDishImagePath } from '@/lib/domain/dish-images';
import { sanitizeName } from '@/lib/domain/sanitize';
import { jsonError } from '@/lib/http/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const view = await getGroupOrderView(code);
    let menu: Array<{
      id: string;
      name: string;
      veg_type: string | null;
      jain_friendly: boolean | null;
      allergens: string[] | null;
      spice_level: number;
      price_rupees: number;
      image_url: string;
    }> = [];
    if (view.restaurant) {
      const admin = getSupabaseAdmin();
      const { data: dishes } = await admin
        .from('dishes')
        .select('id, name, veg_type, jain_friendly, allergens, spice_level, price_paise')
        .eq('restaurant_id', view.restaurant.id)
        .order('rating', { ascending: false })
        .limit(25);
      menu = (dishes ?? []).map((d) => ({
        id: String(d.id),
        name: sanitizeName(String(d.name)),
        veg_type: (d.veg_type as string | null) ?? null,
        jain_friendly: typeof d.jain_friendly === 'boolean' ? d.jain_friendly : null,
        allergens: Array.isArray(d.allergens) ? d.allergens.map(String) : null,
        spice_level: Number(d.spice_level),
        price_rupees: Number((Number(d.price_paise) / 100).toFixed(2)),
        image_url: getDishImagePath(String(d.name)),
      }));
    }
    return NextResponse.json({ group: view, menu });
  } catch (error) {
    return jsonError(error);
  }
}