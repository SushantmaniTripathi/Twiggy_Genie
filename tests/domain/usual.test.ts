import { describe, expect, it } from 'vitest';
import { computeUsualFromHistory } from '@/lib/domain/usual';
import type { DishRecord, OrderRecord, ProfileRecord, RestaurantRecord } from '@/lib/domain/types';

const baseProfile: ProfileRecord = {
  id: 'u1',
  email: 'u1@example.com',
  address_text: 'Indiranagar',
  lat: 12.97,
  lng: 77.59,
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['peanut'],
  default_budget_paise: 50000,
  is_eval: false,
};

const openRest: RestaurantRecord = {
  id: 'R001',
  name: 'Dosa Corner',
  city: 'Bengaluru',
  cuisine: 'South Indian',
  description: 'safe',
  lat: 12.97,
  lng: 77.59,
  rating: 4.5,
  open_hours: '08:00-23:00',
  is_open: true,
  price_band: 2,
};

const safeDish: DishRecord = {
  id: 'D0001',
  restaurant_id: 'R001',
  name: 'Masala Dosa',
  veg_type: 'veg',
  jain_friendly: true,
  spice_level: 2,
  allergens: [],
  price_paise: 18000,
  prep_minutes: 15,
  rating: 4.6,
};

function makeOrder(id: string, dishId: string, placedAt: string, status: OrderRecord['status'] = 'PLACED'): OrderRecord {
  return {
    id,
    user_id: 'u1',
    restaurant_id: 'R001',
    restaurant_name: 'Dosa Corner',
    confirmation_id: `conf_${id}`,
    items_snapshot: [{ dish_id: dishId, name: 'Dish', quantity: 1, unit_price_paise: 18000, line_total_paise: 18000 }],
    subtotal_paise: 18000,
    total_paise: 18000,
    delivery_address: 'Indiranagar',
    delivery_lat: 12.97,
    delivery_lng: 77.59,
    eta_minutes: 25,
    status,
    placed_at: placedAt,
    cancelled_at: null,
  };
}

describe('computeUsualFromHistory (G2)', () => {
  it('returns null when no non-cancelled orders exist', () => {
    const res = computeUsualFromHistory({
      profile: baseProfile,
      orders: [makeOrder('o1', 'D0001', '2026-12-20T10:00:00Z', 'CANCELLED')],
      restaurants: new Map([['R001', openRest]]),
      dishes: new Map([['D0001', safeDish]]),
    });
    expect(res).toBeNull();
  });

  it('picks the most frequent valid order and marks it safe', () => {
    const res = computeUsualFromHistory({
      profile: baseProfile,
      orders: [
        makeOrder('o1', 'D0001', '2026-12-20T10:00:00Z'),
        makeOrder('o2', 'D0001', '2026-12-21T10:00:00Z'),
        makeOrder('o3', 'D0002', '2026-12-22T10:00:00Z'),
      ],
      restaurants: new Map([['R001', openRest]]),
      dishes: new Map([
        ['D0001', safeDish],
        ['D0002', { ...safeDish, id: 'D0002', name: 'Idli' }],
      ]),
    });
    expect(res?.items[0]?.dish_id).toBe('D0001');
    expect(res?.order_count).toBe(2);
    expect(res?.all_safe).toBe(true);
    expect(res?.total_rupees).toBe(180);
  });

  it('re-checks live allergen/diet and closed status and blocks when unsafe', () => {
    const allergenRes = computeUsualFromHistory({
      profile: baseProfile,
      orders: [makeOrder('o1', 'D0001', '2026-12-20T10:00:00Z')],
      restaurants: new Map([['R001', openRest]]),
      dishes: new Map([['D0001', { ...safeDish, allergens: ['peanut'] }]]),
    });
    expect(allergenRes?.all_safe).toBe(false);
    expect(allergenRes?.items[0]?.blocked_code).toBe('ALLERGEN_BLOCKED');

    const closedRes = computeUsualFromHistory({
      profile: baseProfile,
      orders: [makeOrder('o1', 'D0001', '2026-12-20T10:00:00Z')],
      restaurants: new Map([['R001', { ...openRest, is_open: false }]]),
      dishes: new Map([['D0001', safeDish]]),
    });
    expect(closedRes?.restaurant_open).toBe(false);
    expect(closedRes?.all_safe).toBe(false);
  });
});
