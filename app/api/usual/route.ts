import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { getDomainService, type DishRecord, type OrderRecord, type RestaurantRecord } from '@/lib/domain';
import { computeUsualFromHistory } from '@/lib/domain/usual';
import { jsonError, unauthorizedResponse } from '@/lib/http/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session || !session.profile) return unauthorizedResponse();

    const admin = getSupabaseAdmin();
    const { data: ordersData, error } = await admin
      .from('orders')
      .select('*')
      .eq('user_id', session.userId)
      .neq('status', 'CANCELLED')
      .order('placed_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(`Failed to fetch past orders: ${error.message}`);
    const orders = (ordersData ?? []) as OrderRecord[];
    if (orders.length === 0) return NextResponse.json({ usual: null });

    const restIds = [...new Set(orders.map((o) => o.restaurant_id))];
    const dishIds = [...new Set(orders.flatMap((o) => o.items_snapshot.map((i) => i.dish_id)))];

    const [{ data: rests }, { data: dishRows }] = await Promise.all([
      admin.from('restaurants').select('*').in('id', restIds),
      admin.from('dishes').select('*').in('id', dishIds),
    ]);

    const restMap = new Map((rests ?? []).map((r) => [String(r.id), r as RestaurantRecord]));
    const dishMap = new Map((dishRows ?? []).map((d) => [String(d.id), d as DishRecord]));
    const usual = computeUsualFromHistory({
      profile: session.profile,
      orders,
      restaurants: restMap,
      dishes: dishMap,
    });

    return NextResponse.json({ usual });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST() {
  try {
    const session = await getAuthenticatedSession();
    if (!session || !session.profile) return unauthorizedResponse();

    const admin = getSupabaseAdmin();
    const { data: ordersData, error } = await admin
      .from('orders')
      .select('*')
      .eq('user_id', session.userId)
      .neq('status', 'CANCELLED')
      .order('placed_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(`Failed to fetch past orders: ${error.message}`);
    const orders = (ordersData ?? []) as OrderRecord[];
    if (orders.length === 0) {
      return NextResponse.json({ error: { code: 'NO_USUAL', message: 'No past orders found yet.' } }, { status: 404 });
    }

    const restIds = [...new Set(orders.map((o) => o.restaurant_id))];
    const dishIds = [...new Set(orders.flatMap((o) => o.items_snapshot.map((i) => i.dish_id)))];
    const [{ data: rests }, { data: dishRows }] = await Promise.all([
      admin.from('restaurants').select('*').in('id', restIds),
      admin.from('dishes').select('*').in('id', dishIds),
    ]);

    const usual = computeUsualFromHistory({
      profile: session.profile,
      orders,
      restaurants: new Map((rests ?? []).map((r) => [String(r.id), r as RestaurantRecord])),
      dishes: new Map((dishRows ?? []).map((d) => [String(d.id), d as DishRecord])),
    });
    if (!usual || !usual.all_safe) {
      return NextResponse.json(
        {
          error: {
            code: 'USUAL_UNAVAILABLE',
            message: 'Your usual order is currently unavailable or no longer passes your diet/allergen guardrails.',
            next_action: 'Ask Genie for a fresh safe recommendation.',
          },
        },
        { status: 409 },
      );
    }

    const domain = getDomainService();
    let cart = null;
    for (let i = 0; i < usual.items.length; i += 1) {
      const item = usual.items[i]!;
      cart = await domain.addToCart(session.userId, {
        dishId: item.dish_id,
        quantity: item.quantity,
        replace: i === 0,
      });
    }
    return NextResponse.json({ usual, cart });
  } catch (error) {
    return jsonError(error);
  }
}