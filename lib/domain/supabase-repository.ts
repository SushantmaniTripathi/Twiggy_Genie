import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CancelOrderAtomicResult,
  CartRecord,
  DishRecord,
  DomainRepository,
  McpTokenRecord,
  OrderEventRecord,
  OrderPreviewRecord,
  OrderRecord,
  PlaceOrderAtomicResult,
  ProfileRecord,
  RestaurantRecord,
} from './types';

function coerceRestaurant(row: Record<string, unknown>): RestaurantRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    city: row.city as RestaurantRecord['city'],
    cuisine: String(row.cuisine),
    description: String(row.description ?? ''),
    lat: Number(row.lat),
    lng: Number(row.lng),
    rating: Number(row.rating),
    open_hours: String(row.open_hours),
    is_open: Boolean(row.is_open),
    price_band: Number(row.price_band),
  };
}

function coerceDish(row: Record<string, unknown>): DishRecord {
  return {
    id: String(row.id),
    restaurant_id: String(row.restaurant_id),
    name: String(row.name),
    veg_type: (row.veg_type as DishRecord['veg_type']) ?? null,
    jain_friendly: typeof row.jain_friendly === 'boolean' ? row.jain_friendly : null,
    spice_level: Number(row.spice_level),
    allergens: Array.isArray(row.allergens) ? row.allergens.map(String) : null,
    price_paise: Number(row.price_paise),
    prep_minutes: Number(row.prep_minutes),
    rating: Number(row.rating),
  };
}

export function createSupabaseRepository(supabase: SupabaseClient): DomainRepository {
  async function ensureCart(userId: string): Promise<{ id: string; restaurant_id: string | null }> {
    const { data: existing, error: selErr } = await supabase
      .from('carts')
      .select('id, restaurant_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (selErr) throw new Error(`Failed to load cart: ${selErr.message}`);
    if (existing) return existing as { id: string; restaurant_id: string | null };

    const { data: created, error: insErr } = await supabase
      .from('carts')
      .upsert({ user_id: userId, restaurant_id: null }, { onConflict: 'user_id' })
      .select('id, restaurant_id')
      .single();
    if (insErr) throw new Error(`Failed to create cart: ${insErr.message}`);
    return created as { id: string; restaurant_id: string | null };
  }

  return {
    async getProfile(userId: string): Promise<ProfileRecord | null> {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, address_text, lat, lng, city, diet, allergens, default_budget_paise, is_eval')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw new Error(`Failed to get profile: ${error.message}`);
      return (data as ProfileRecord | null) ?? null;
    },

    async updateProfile(userId, patch) {
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('id, email, address_text, lat, lng, city, diet, allergens, default_budget_paise, is_eval')
        .maybeSingle();
      if (error) throw new Error(`Failed to update profile: ${error.message}`);
      return (data as ProfileRecord | null) ?? null;
    },

    async listRestaurantsByCity(city: string): Promise<RestaurantRecord[]> {
      const { data, error } = await supabase
        .from('restaurants')
        .select('id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band')
        .eq('city', city);
      if (error) throw new Error(`Failed to list restaurants: ${error.message}`);
      return (data ?? []).map((row) => coerceRestaurant(row as Record<string, unknown>));
    },

    async getRestaurantById(restaurantId: string): Promise<RestaurantRecord | null> {
      const { data, error } = await supabase
        .from('restaurants')
        .select('id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band')
        .eq('id', restaurantId)
        .maybeSingle();
      if (error) throw new Error(`Failed to get restaurant: ${error.message}`);
      return data ? coerceRestaurant(data as Record<string, unknown>) : null;
    },

    async listDishesByRestaurantIds(restaurantIds: string[]): Promise<DishRecord[]> {
      if (restaurantIds.length === 0) return [];
      const { data, error } = await supabase
        .from('dishes')
        .select('id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price_paise, prep_minutes, rating')
        .in('restaurant_id', restaurantIds);
      if (error) throw new Error(`Failed to list dishes: ${error.message}`);
      return (data ?? []).map((row) => coerceDish(row as Record<string, unknown>));
    },

    async getDishById(dishId: string): Promise<DishRecord | null> {
      const { data, error } = await supabase
        .from('dishes')
        .select('id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price_paise, prep_minutes, rating')
        .eq('id', dishId)
        .maybeSingle();
      if (error) throw new Error(`Failed to get dish: ${error.message}`);
      return data ? coerceDish(data as Record<string, unknown>) : null;
    },

    async getCart(userId: string): Promise<CartRecord> {
      const { data: cart, error } = await supabase
        .from('carts')
        .select('id, restaurant_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`Failed to load cart: ${error.message}`);
      if (!cart) return { restaurant_id: null, items: [] };

      const { data: items, error: itemsErr } = await supabase
        .from('cart_items')
        .select('dish_id, quantity')
        .eq('cart_id', cart.id)
        .order('dish_id', { ascending: true });
      if (itemsErr) throw new Error(`Failed to load cart items: ${itemsErr.message}`);
      return {
        restaurant_id: (cart.restaurant_id as string | null) ?? null,
        items: (items ?? []) as Array<{ dish_id: string; quantity: number }>,
      };
    },

    async setCartItem(userId, restaurantId, dishId, quantity, replace) {
      const cart = await ensureCart(userId);
      if (quantity === 0) {
        const { error: delErr } = await supabase
          .from('cart_items')
          .delete()
          .eq('cart_id', cart.id)
          .eq('dish_id', dishId);
        if (delErr) throw new Error(`Failed to remove cart item: ${delErr.message}`);

        const { count, error: countErr } = await supabase
          .from('cart_items')
          .select('dish_id', { count: 'exact', head: true })
          .eq('cart_id', cart.id);
        if (countErr) throw new Error(`Failed to count cart items: ${countErr.message}`);
        if ((count ?? 0) === 0) {
          await supabase.from('carts').update({ restaurant_id: null }).eq('id', cart.id).eq('user_id', userId);
        }
      } else {
        if (replace && cart.restaurant_id && cart.restaurant_id !== restaurantId) {
          const { error: clearErr } = await supabase.from('cart_items').delete().eq('cart_id', cart.id);
          if (clearErr) throw new Error(`Failed to replace cart items: ${clearErr.message}`);
        }
        const { error: cartUpdErr } = await supabase
          .from('carts')
          .update({ restaurant_id: restaurantId })
          .eq('id', cart.id)
          .eq('user_id', userId);
        if (cartUpdErr) throw new Error(`Failed to update cart restaurant: ${cartUpdErr.message}`);

        const { error: upsertErr } = await supabase
          .from('cart_items')
          .upsert({ cart_id: cart.id, dish_id: dishId, quantity }, { onConflict: 'cart_id,dish_id' });
        if (upsertErr) throw new Error(`Failed to update cart item: ${upsertErr.message}`);
      }
      return this.getCart(userId);
    },

    async createOrderPreview(preview: OrderPreviewRecord): Promise<OrderPreviewRecord> {
      const { data, error } = await supabase
        .from('order_previews')
        .insert(preview)
        .select('*')
        .single();
      if (error) throw new Error(`Failed to create order preview: ${error.message}`);
      return data as OrderPreviewRecord;
    },

    async getOrderPreviewForUser(userId: string, confirmationId: string): Promise<OrderPreviewRecord | null> {
      const { data, error } = await supabase
        .from('order_previews')
        .select('*')
        .eq('confirmation_id', confirmationId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`Failed to load preview: ${error.message}`);
      return (data as OrderPreviewRecord | null) ?? null;
    },

    async listActivePreviewsForUser(userId: string): Promise<OrderPreviewRecord[]> {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('order_previews')
        .select('*')
        .eq('user_id', userId)
        .is('consumed_at', null)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Failed to list previews: ${error.message}`);
      return (data ?? []) as OrderPreviewRecord[];
    },

    async placeOrderAtomic(userId, confirmationId, confirmHighValue, etaMinutes): Promise<PlaceOrderAtomicResult> {
      const { data, error } = await supabase.rpc('place_order_atomic', {
        p_user_id: userId,
        p_confirmation_id: confirmationId,
        p_confirm_high_value: confirmHighValue,
        p_eta_minutes: etaMinutes,
      });
      if (error) throw new Error(`place_order_atomic failed: ${error.message}`);
      const payload = data as Record<string, unknown>;
      if (payload.ok === true && payload.order) {
        const o = payload.order as Record<string, unknown>;
        const order: OrderRecord = {
          id: String(o.id),
          user_id: String(o.user_id),
          restaurant_id: String(o.restaurant_id),
          restaurant_name: String(o.restaurant_name),
          confirmation_id: String(o.confirmation_id),
          items_snapshot: (o.items as OrderRecord['items_snapshot']) ?? [],
          subtotal_paise: Number(o.subtotal_paise),
          total_paise: Number(o.total_paise),
          delivery_address: String(o.delivery_address),
          delivery_lat: 0,
          delivery_lng: 0,
          eta_minutes: Number(o.eta_minutes),
          status: 'PLACED',
          placed_at: String(o.placed_at),
          cancelled_at: null,
        };
        return { ok: true, order };
      }
      return {
        ok: false,
        code: payload.code as PlaceOrderAtomicResult extends { ok: false; code: infer C } ? C : never,
        message: String(payload.message ?? 'Order placement failed.'),
        dish_id: typeof payload.dish_id === 'string' ? payload.dish_id : undefined,
      };
    },

    async getOrderForUser(userId: string, orderId: string) {
      const { data: order, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`Failed to fetch order: ${error.message}`);
      if (!order) return null;

      const { data: events, error: eventsErr } = await supabase
        .from('order_events')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true });
      if (eventsErr) throw new Error(`Failed to fetch order events: ${eventsErr.message}`);
      return {
        order: order as OrderRecord,
        events: (events ?? []) as OrderEventRecord[],
      };
    },

    async listOrdersForUser(userId: string, limit = 10): Promise<OrderRecord[]> {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .order('placed_at', { ascending: false })
        .limit(limit);
      if (error) throw new Error(`Failed to list orders: ${error.message}`);
      return (data ?? []) as OrderRecord[];
    },

    async cancelOrderAtomic(userId, orderId, stageSeconds): Promise<CancelOrderAtomicResult> {
      const { data, error } = await supabase.rpc('cancel_order_atomic', {
        p_user_id: userId,
        p_order_id: orderId,
        p_stage_seconds: stageSeconds,
      });
      if (error) throw new Error(`cancel_order_atomic failed: ${error.message}`);
      const payload = data as Record<string, unknown>;
      if (payload.ok === true) {
        return {
          ok: true,
          order_id: String(payload.order_id),
          previous_status: payload.previous_status as OrderEventRecord['status'],
          status: 'CANCELLED',
          cancelled_at: String(payload.cancelled_at),
        };
      }
      return {
        ok: false,
        code: payload.code as CancelOrderAtomicResult extends { ok: false; code: infer C } ? C : never,
        message: String(payload.message ?? 'Cancellation failed.'),
        status: payload.status as OrderEventRecord['status'] | undefined,
      };
    },

    async insertMcpToken(token): Promise<McpTokenRecord> {
      const { data, error } = await supabase
        .from('mcp_tokens')
        .insert(token)
        .select('*')
        .single();
      if (error) throw new Error(`Failed to create MCP token: ${error.message}`);
      return data as McpTokenRecord;
    },

    async findActiveMcpTokenByHash(tokenHash: string): Promise<McpTokenRecord | null> {
      const { data, error } = await supabase
        .from('mcp_tokens')
        .select('*')
        .eq('token_hash', tokenHash)
        .is('revoked_at', null)
        .maybeSingle();
      if (error) throw new Error(`Failed to validate MCP token: ${error.message}`);
      if (!data) return null;
      const rec = data as McpTokenRecord;
      if (rec.expires_at && Date.parse(rec.expires_at) <= Date.now()) return null;
      await supabase
        .from('mcp_tokens')
        .update({ last_used_at: new Date().toISOString() })
        .eq('id', rec.id);
      return rec;
    },

    async listMcpTokensForUser(userId: string): Promise<McpTokenRecord[]> {
      const { data, error } = await supabase
        .from('mcp_tokens')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw new Error(`Failed to list MCP tokens: ${error.message}`);
      return (data ?? []) as McpTokenRecord[];
    },

    async revokeMcpTokenForUser(userId: string, tokenId: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('mcp_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', tokenId)
        .eq('user_id', userId)
        .is('revoked_at', null)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(`Failed to revoke MCP token: ${error.message}`);
      return Boolean(data);
    },
  };
}