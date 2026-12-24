import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

const RestaurantRowSchema = z.object({
  id: z.string().regex(/^R\d{3,}$/),
  name: z.string().min(1).max(120),
  city: z.enum(['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']),
  cuisine: z.string().min(1).max(80),
  description: z.string().max(1000),
  lat: z.number().finite(),
  lng: z.number().finite(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().min(1).max(40),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const DishRowSchema = z.object({
  id: z.string().regex(/^D\d{4,}$/),
  restaurant_id: z.string().regex(/^R\d{3,}$/),
  name: z.string().min(1).max(120),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string().min(1)),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const dataDir = path.resolve(process.cwd(), 'data');
  const rawRestaurants = JSON.parse(fs.readFileSync(path.join(dataDir, 'restaurants.json'), 'utf8'));
  const rawDishes = JSON.parse(fs.readFileSync(path.join(dataDir, 'dishes.json'), 'utf8'));

  const restaurants = z.array(RestaurantRowSchema).parse(rawRestaurants);
  const dishes = z.array(DishRowSchema).parse(rawDishes);

  const { error: rErr } = await supabase
    .from('restaurants')
    .upsert(restaurants, { onConflict: 'id' });
  if (rErr) throw new Error(`Failed to seed restaurants: ${rErr.message}`);

  const chunkSize = 250;
  for (let i = 0; i < dishes.length; i += chunkSize) {
    const batch = dishes.slice(i, i + chunkSize).map((d) => ({
      id: d.id,
      restaurant_id: d.restaurant_id,
      name: d.name,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly,
      spice_level: d.spice_level,
      allergens: d.allergens,
      price_paise: d.price * 100,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
    }));
    const { error: dErr } = await supabase.from('dishes').upsert(batch, { onConflict: 'id' });
    if (dErr) throw new Error(`Failed to seed dishes batch ${i}: ${dErr.message}`);
  }

  console.log(`Seeded ${restaurants.length} restaurants and ${dishes.length} dishes.`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});