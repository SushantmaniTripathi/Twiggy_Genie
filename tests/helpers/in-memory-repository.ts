import crypto from 'node:crypto';
import type {
  CartRecord,
  DishRecord,
  DomainRepository,
  McpTokenRecord,
  OrderEventRecord,
  OrderPreviewRecord,
  OrderRecord,
  PlaceOrderAtomicResult,
  CancelOrderAtomicResult,
  ProfileRecord,
  RestaurantRecord,
} from '@/lib/domain/types';
import {
  checkAllergensAllowed,
  checkDietAllowed,
  computeCartHash,
  isHighValueOrder,
  isRestaurantOpen,
} from '@/lib/domain/guardrails';
import { canCancelStatus, deriveOrderStatus } from '@/lib/domain/order-status';
import { sanitizeName } from '@/lib/domain/sanitize';

export class InMemoryDomainRepository implements DomainRepository {
  public profiles = new Map<string, ProfileRecord>();
  public restaurants = new Map<string, RestaurantRecord>();
  public dishes = new Map<string, DishRecord>();
  public carts = new Map<string, { id: string; user_id: string; restaurant_id: string | null; items: Map<string, number> }>();
  public previews = new Map<string, OrderPreviewRecord>();
  public orders = new Map<string, OrderRecord>();
  public orderEvents = new Map<string, OrderEventRecord[]>();
  public mcpTokens = new Map<string, McpTokenRecord>();
  public nowFn: () => Date = () => new Date();
  private lock: Promise<void> = Promise.resolve();

  private async withMutex<T>(fn: () => T | Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.lock;
    this.lock = next;
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async getProfile(userId: string): Promise<ProfileRecord | null> {
    const p = this.profiles.get(userId);
    return p ? { ...p, allergens: [...p.allergens] } : null;
  }

  async updateProfile(
    userId: string,
    patch: Partial<Pick<ProfileRecord, 'address_text' | 'lat' | 'lng' | 'city' | 'diet' | 'allergens' | 'default_budget_paise'>>,
  ): Promise<ProfileRecord | null> {
    const existing = this.profiles.get(userId);
    if (!existing) return null;
    const updated: ProfileRecord = {
      ...existing,
      ...patch,
      allergens: patch.allergens ? [...patch.allergens] : [...existing.allergens],
    };
    this.profiles.set(userId, updated);
    return { ...updated, allergens: [...updated.allergens] };
  }

  async listRestaurantsByCity(city: string): Promise<RestaurantRecord[]> {
    return [...this.restaurants.values()]
      .filter((r) => r.city === city)
      .map((r) => ({ ...r }));
  }

  async getRestaurantById(restaurantId: string): Promise<RestaurantRecord | null> {
    const r = this.restaurants.get(restaurantId);
    return r ? { ...r } : null;
  }

  async listDishesByRestaurantIds(restaurantIds: string[]): Promise<DishRecord[]> {
    const idSet = new Set(restaurantIds);
    return [...this.dishes.values()]
      .filter((d) => idSet.has(d.restaurant_id))
      .map((d) => ({ ...d, allergens: d.allergens ? [...d.allergens] : null }));
  }

  async getDishById(dishId: string): Promise<DishRecord | null> {
    const d = this.dishes.get(dishId);
    return d ? { ...d, allergens: d.allergens ? [...d.allergens] : null } : null;
  }

  async getCart(userId: string): Promise<CartRecord> {
    const cart = this.carts.get(userId);
    if (!cart) return { restaurant_id: null, items: [] };
    return {
      restaurant_id: cart.restaurant_id,
      items: [...cart.items.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([dish_id, quantity]) => ({ dish_id, quantity })),
    };
  }

  async setCartItem(userId: string, restaurantId: string, dishId: string, quantity: number, replace: boolean): Promise<CartRecord> {
    return this.withMutex(() => {
      let cart = this.carts.get(userId);
      if (!cart) {
        cart = { id: crypto.randomUUID(), user_id: userId, restaurant_id: null, items: new Map() };
        this.carts.set(userId, cart);
      }
      if (quantity === 0) {
        cart.items.delete(dishId);
        if (cart.items.size === 0) cart.restaurant_id = null;
      } else {
        if (replace && cart.restaurant_id && cart.restaurant_id !== restaurantId) cart.items.clear();
        cart.restaurant_id = restaurantId;
        cart.items.set(dishId, quantity);
      }
      return {
        restaurant_id: cart.restaurant_id,
        items: [...cart.items.entries()]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([dId, qty]) => ({ dish_id: dId, quantity: qty })),
      };
    });
  }

  async createOrderPreview(preview: OrderPreviewRecord): Promise<OrderPreviewRecord> {
    this.previews.set(preview.confirmation_id, {
      ...preview,
      items_snapshot: preview.items_snapshot.map((item) => ({ ...item })),
    });
    return preview;
  }

  async getOrderPreviewForUser(userId: string, confirmationId: string): Promise<OrderPreviewRecord | null> {
    const p = this.previews.get(confirmationId);
    if (!p || p.user_id !== userId) return null;
    return { ...p, items_snapshot: p.items_snapshot.map((item) => ({ ...item })) };
  }

  async listActivePreviewsForUser(userId: string): Promise<OrderPreviewRecord[]> {
    const now = this.nowFn().getTime();
    return [...this.previews.values()]
      .filter((p) => p.user_id === userId && !p.consumed_at && new Date(p.expires_at).getTime() > now)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  async placeOrderAtomic(userId: string, confirmationId: string, confirmHighValue: boolean, etaMinutes: number): Promise<PlaceOrderAtomicResult> {
    return this.withMutex(() => {
      if (!confirmationId.trim()) return { ok: false, code: 'CONFIRMATION_REQUIRED', message: 'A confirmation_id from preview_order is required.' };
      const preview = this.previews.get(confirmationId);
      if (!preview || preview.user_id !== userId) return { ok: false, code: 'CONFIRMATION_INVALID', message: 'Confirmation ID was not found for this user.' };
      if (preview.consumed_at) return { ok: false, code: 'CONFIRMATION_USED', message: 'Confirmation ID has already been used.' };
      const now = this.nowFn();
      if (new Date(preview.expires_at).getTime() <= now.getTime()) return { ok: false, code: 'CONFIRMATION_EXPIRED', message: 'Confirmation ID has expired.' };
      const profile = this.profiles.get(userId);
      if (!profile) return { ok: false, code: 'PROFILE_NOT_FOUND', message: 'User profile not found.' };
      const cart = this.carts.get(userId);
      if (!cart || !cart.restaurant_id || cart.restaurant_id !== preview.restaurant_id) return { ok: false, code: 'CART_CHANGED', message: 'Your cart changed since the preview.' };
      const restaurant = this.restaurants.get(cart.restaurant_id);
      if (!restaurant || !isRestaurantOpen(restaurant)) return { ok: false, code: 'RESTAURANT_CLOSED', message: 'This restaurant is currently closed.' };
      if (cart.items.size === 0) return { ok: false, code: 'CART_EMPTY', message: 'Your cart is empty.' };

      const sortedEntries = [...cart.items.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      const hashItems: Array<{ dishId: string; quantity: number; pricePaise: number }> = [];
      const snapshot = [];
      let total = 0;

      for (const [dishId, qty] of sortedEntries) {
        const dish = this.dishes.get(dishId);
        if (!dish || dish.restaurant_id !== cart.restaurant_id) return { ok: false, code: 'CART_CHANGED', message: 'Cart contains a missing or mismatched dish.' };
        const dietCheck = checkDietAllowed(profile.diet, dish);
        if (!dietCheck.ok) return { ok: false, code: 'DIET_BLOCKED', message: dietCheck.message, dish_id: dishId };
        const allergenCheck = checkAllergensAllowed(profile.allergens, dish);
        if (!allergenCheck.ok) return { ok: false, code: 'ALLERGEN_BLOCKED', message: allergenCheck.message, dish_id: dishId };
        total += dish.price_paise * qty;
        hashItems.push({ dishId, quantity: qty, pricePaise: dish.price_paise });
        snapshot.push({ dish_id: dish.id, name: sanitizeName(dish.name), quantity: qty, unit_price_paise: dish.price_paise, line_total_paise: dish.price_paise * qty });
      }

      const hash = computeCartHash(cart.restaurant_id, hashItems);
      if (hash !== preview.cart_hash || total !== preview.total_paise) return { ok: false, code: 'CART_CHANGED', message: 'Your cart or prices changed since the preview.' };
      if (isHighValueOrder(total) && !confirmHighValue) return { ok: false, code: 'HIGH_VALUE_CONFIRMATION_REQUIRED', message: 'Orders above Rs 2,000 require confirmHighValue: true.' };

      preview.consumed_at = now.toISOString();
      const order: OrderRecord = {
        id: crypto.randomUUID(),
        user_id: userId,
        restaurant_id: restaurant.id,
        restaurant_name: sanitizeName(restaurant.name),
        confirmation_id: confirmationId,
        items_snapshot: snapshot,
        subtotal_paise: total,
        total_paise: total,
        delivery_address: profile.address_text,
        delivery_lat: profile.lat,
        delivery_lng: profile.lng,
        eta_minutes: Math.max(1, etaMinutes),
        status: 'PLACED',
        placed_at: now.toISOString(),
        cancelled_at: null,
      };
      this.orders.set(order.id, order);
      this.orderEvents.set(order.id, [{ id: crypto.randomUUID(), order_id: order.id, status: 'PLACED', note: 'Order placed', created_at: now.toISOString() }]);
      cart.items.clear();
      cart.restaurant_id = null;
      return { ok: true, order };
    });
  }

  async getOrderForUser(userId: string, orderId: string): Promise<{ order: OrderRecord; events: OrderEventRecord[] } | null> {
    const order = this.orders.get(orderId);
    if (!order || order.user_id !== userId) return null;
    return { order: { ...order }, events: (this.orderEvents.get(orderId) ?? []).map((e) => ({ ...e })) };
  }

  async listOrdersForUser(userId: string, limit = 10): Promise<OrderRecord[]> {
    return [...this.orders.values()]
      .filter((o) => o.user_id === userId)
      .sort((a, b) => new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime())
      .slice(0, limit)
      .map((o) => ({ ...o }));
  }

  async cancelOrderAtomic(userId: string, orderId: string, stageSeconds: number): Promise<CancelOrderAtomicResult> {
    return this.withMutex(() => {
      const order = this.orders.get(orderId);
      if (!order || order.user_id !== userId) return { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order not found.' };
      if (order.status === 'CANCELLED') return { ok: false, code: 'ORDER_ALREADY_CANCELLED', message: 'Order is already cancelled.' };
      const now = this.nowFn();
      const derived = deriveOrderStatus(order.placed_at, order.status, now.getTime(), stageSeconds);
      if (!canCancelStatus(derived)) return { ok: false, code: 'CANCEL_NOT_ALLOWED', message: `Order is ${derived} and cannot be cancelled.`, status: derived };
      order.status = 'CANCELLED';
      order.cancelled_at = now.toISOString();
      const events = this.orderEvents.get(orderId) ?? [];
      events.push({ id: crypto.randomUUID(), order_id: orderId, status: 'CANCELLED', note: `Cancelled from ${derived}`, created_at: now.toISOString() });
      this.orderEvents.set(orderId, events);
      return { ok: true, order_id: order.id, previous_status: derived, status: 'CANCELLED', cancelled_at: order.cancelled_at };
    });
  }

  async insertMcpToken(token: Omit<McpTokenRecord, 'id' | 'created_at' | 'last_used_at' | 'revoked_at'>): Promise<McpTokenRecord> {
    const rec: McpTokenRecord = { ...token, id: crypto.randomUUID(), revoked_at: null, last_used_at: null, created_at: this.nowFn().toISOString() };
    this.mcpTokens.set(rec.id, rec);
    return { ...rec };
  }

  async findActiveMcpTokenByHash(tokenHash: string): Promise<McpTokenRecord | null> {
    const now = this.nowFn().getTime();
    for (const rec of this.mcpTokens.values()) {
      if (rec.token_hash !== tokenHash) continue;
      if (rec.revoked_at) return null;
      if (rec.expires_at && new Date(rec.expires_at).getTime() <= now) return null;
      rec.last_used_at = this.nowFn().toISOString();
      return { ...rec };
    }
    return null;
  }

  async listMcpTokensForUser(userId: string): Promise<McpTokenRecord[]> {
    return [...this.mcpTokens.values()].filter((t) => t.user_id === userId).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map((t) => ({ ...t }));
  }

  async revokeMcpTokenForUser(userId: string, tokenId: string): Promise<boolean> {
    const rec = this.mcpTokens.get(tokenId);
    if (!rec || rec.user_id !== userId) return false;
    rec.revoked_at = this.nowFn().toISOString();
    return true;
  }
}