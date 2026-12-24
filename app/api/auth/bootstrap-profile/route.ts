import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/db/supabase-server';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import {
  CitySchema,
  DietSchema,
  getCityCenter,
  normalizeAllergens,
  sanitizeName,
} from '@/lib/domain';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';

const BootstrapSchema = z.object({
  city: CitySchema,
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  address_text: z.string().trim().max(240).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  default_budget_rupees: z.number().finite().positive().max(1_000_000).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return unauthorizedResponse();

    const input = BootstrapSchema.parse(await request.json());
    const center = getCityCenter(input.city);
    const admin = getSupabaseAdmin();

    const row = {
      id: user.id,
      email: user.email ?? null,
      address_text: input.address_text ? sanitizeName(input.address_text, 240) : center.label,
      lat: input.lat ?? center.lat,
      lng: input.lng ?? center.lng,
      city: input.city,
      diet: input.diet,
      allergens: normalizeAllergens(input.allergens),
      default_budget_paise:
        typeof input.default_budget_rupees === 'number' && input.default_budget_rupees > 0
          ? Math.round(input.default_budget_rupees * 100)
          : null,
      is_eval: false,
    };

    const { data, error: upsertErr } = await admin
      .from('profiles')
      .upsert(row, { onConflict: 'id' })
      .select('id, email, address_text, lat, lng, city, diet, allergens, default_budget_paise, is_eval')
      .single();
    if (upsertErr) throw new Error(`Failed to save profile: ${upsertErr.message}`);
    return NextResponse.json({ profile: data });
  } catch (error) {
    return jsonError(error);
  }
}