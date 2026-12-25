import { checkDishSafeForProfile, isRestaurantOpen } from './guardrails';
import { sanitizeName } from './sanitize';
import type { DishRecord, OrderRecord, ProfileRecord, RestaurantRecord } from './types';

export interface UsualSuggestion {
  restaurant_id: string;
  restaurant_name: string;
  restaurant_open: boolean;
  order_count: number;
  last_ordered_at: string;
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price_rupees: number;
    safe_for_user: boolean;
    blocked_code: string | null;
  }>;
  total_rupees: number;
  all_safe: boolean;
}

export function computeUsualFromHistory(params: {
  profile: ProfileRecord;
  orders: OrderRecord[];
  restaurants: Map<string, RestaurantRecord>;
  dishes: Map<string, DishRecord>;
}): UsualSuggestion | null {
  const { profile, orders, restaurants, dishes } = params;
  const completed = orders.filter((o) => o.status !== 'CANCELLED');
  if (completed.length === 0) return null;

  const bySignature = new Map<string, { count: number; latest: OrderRecord }>();
  for (const order of completed) {
    const sig =
      order.restaurant_id +
      '|' +
      [...order.items_snapshot]
        .sort((a, b) => (a.dish_id < b.dish_id ? -1 : a.dish_id > b.dish_id ? 1 : 0))
        .map((i) => `${i.dish_id}:${i.quantity}`)
        .join(',');
    const prev = bySignature.get(sig);
    if (!prev) {
      bySignature.set(sig, { count: 1, latest: order });
    } else {
      prev.count += 1;
      if (Date.parse(order.placed_at) > Date.parse(prev.latest.placed_at)) {
        prev.latest = order;
      }
    }
  }

  const best = [...bySignature.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return Date.parse(b.latest.placed_at) - Date.parse(a.latest.placed_at);
  })[0];
  if (!best) return null;

  const rest = restaurants.get(best.latest.restaurant_id);
  const restOpen = rest ? isRestaurantOpen(rest) : false;

  let totalPaise = 0;
  let allSafe = restOpen;
  const items = best.latest.items_snapshot.map((snap) => {
    const dish = dishes.get(snap.dish_id);
    if (!dish) {
      allSafe = false;
      return {
        dish_id: snap.dish_id,
        name: sanitizeName(snap.name),
        quantity: snap.quantity,
        unit_price_rupees: Number((snap.unit_price_paise / 100).toFixed(2)),
        safe_for_user: false,
        blocked_code: 'DISH_NOT_FOUND',
      };
    }
    const safety = checkDishSafeForProfile(profile, dish);
    if (!safety.ok) allSafe = false;
    totalPaise += dish.price_paise * snap.quantity;
    return {
      dish_id: dish.id,
      name: sanitizeName(dish.name),
      quantity: snap.quantity,
      unit_price_rupees: Number((dish.price_paise / 100).toFixed(2)),
      safe_for_user: safety.ok,
      blocked_code: safety.ok ? null : safety.code,
    };
  });

  return {
    restaurant_id: best.latest.restaurant_id,
    restaurant_name: sanitizeName(rest?.name ?? best.latest.restaurant_name),
    restaurant_open: restOpen,
    order_count: best.count,
    last_ordered_at: best.latest.placed_at,
    items,
    total_rupees: Number((totalPaise / 100).toFixed(2)),
    all_safe: allSafe,
  };
}