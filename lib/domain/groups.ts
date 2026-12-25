import crypto from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { computeEtaMinutes, haversineKm } from './eta';
import {
  checkDishSafeForProfile,
  isHighValueOrder,
  isRestaurantOpen,
  normalizeAllergens,
} from './guardrails';
import { sanitizeName } from './sanitize';
import { generateConfirmationId, hashMcpToken } from './tokens';
import { DomainError, type DishRecord, type ProfileRecord, type RestaurantRecord } from './types';
import { PREVIEW_TTL_MS, getDeliverySpeedKmh, type Diet } from './constants';

export interface GroupMemberRow {
  id: string;
  group_id: string;
  user_id: string | null;
  member_token_hash: string;
  display_name: string;
  diet: Diet;
  allergens: string[];
  is_host: boolean;
  created_at: string;
}

export interface GroupItemRow {
  id: string;
  group_id: string;
  member_id: string;
  dish_id: string;
  quantity: number;
}

export interface GroupOrderView {
  id: string;
  code: string;
  title: string;
  host_user_id: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    is_open: boolean;
    open_hours: string;
  } | null;
  status: 'OPEN' | 'ORDERED' | 'CANCELLED';
  order_id: string | null;
  confirmation_id: string | null;
  expires_at: string;
  members: Array<{
    id: string;
    display_name: string;
    diet: Diet;
    allergens: string[];
    is_host: boolean;
    subtotal_paise: number;
    subtotal_rupees: number;
    items: Array<{
      dish_id: string;
      name: string;
      quantity: number;
      unit_price_paise: number;
      unit_price_rupees: number;
      line_total_paise: number;
      line_total_rupees: number;
      safe_for_member: boolean;
      blocked_code: string | null;
    }>;
  }>;
  total_paise: number;
  total_rupees: number;
  requires_high_value_confirmation: boolean;
}

function makeCode(): string {
  return crypto.randomBytes(6).toString('base64url');
}

function makeMemberToken(): { token: string; hash: string } {
  const token = `gmem_${crypto.randomBytes(24).toString('base64url')}`;
  return { token, hash: hashMcpToken(token) };
}

export function computeGroupHash(
  restaurantId: string,
  entries: Array<{ memberId: string; dishId: string; quantity: number; pricePaise: number }>,
): string {
  const sorted = [...entries].sort((a, b) => {
    if (a.memberId !== b.memberId) return a.memberId < b.memberId ? -1 : 1;
    return a.dishId < b.dishId ? -1 : a.dishId > b.dishId ? 1 : 0;
  });
  const canonical = `${restaurantId}|${sorted.map((e) => `${e.memberId}:${e.dishId}:${e.quantity}:${e.pricePaise}`).join(',')}`;
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export async function createGroupOrder(params: {
  hostProfile: ProfileRecord;
  title: string;
  restaurantId: string;
}) {
  const admin = getSupabaseAdmin();
  const { data: rest, error: restErr } = await admin
    .from('restaurants')
    .select('id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band')
    .eq('id', params.restaurantId)
    .maybeSingle();
  if (restErr) throw new Error(restErr.message);
  if (!rest) {
    throw new DomainError('RESTAURANT_NOT_FOUND', `Restaurant ${params.restaurantId} not found.`, 'Pick a valid restaurant ID.', 404);
  }
  if (!isRestaurantOpen(rest as RestaurantRecord)) {
    throw new DomainError('RESTAURANT_CLOSED', 'Cannot start a group order from a closed restaurant.', 'Choose an open restaurant.', 409);
  }

  const code = makeCode();
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const { data: group, error: gErr } = await admin
    .from('group_orders')
    .insert({
      code,
      host_user_id: params.hostProfile.id,
      title: sanitizeName(params.title || 'Group Order', 60) || 'Group Order',
      restaurant_id: rest.id,
      status: 'OPEN',
      expires_at: expiresAt,
    })
    .select('*')
    .single();
  if (gErr) throw new Error(gErr.message);

  const { token, hash } = makeMemberToken();
  const { data: member, error: mErr } = await admin
    .from('group_order_members')
    .insert({
      group_id: group.id,
      user_id: params.hostProfile.id,
      member_token_hash: hash,
      display_name: params.hostProfile.email?.split('@')[0]?.slice(0, 30) || 'Host',
      diet: params.hostProfile.diet,
      allergens: params.hostProfile.allergens,
      is_host: true,
    })
    .select('*')
    .single();
  if (mErr) throw new Error(mErr.message);

  return {
    code: String(group.code),
    groupId: String(group.id),
    memberToken: token,
    memberId: String(member.id),
    view: await getGroupOrderView(String(group.code)),
  };
}

export async function listHostGroupOrders(hostUserId: string) {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('group_orders')
    .select('id, code, title, restaurant_id, status, order_id, expires_at, created_at')
    .eq('host_user_id', hostUserId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function joinGroupOrder(params: {
  code: string;
  displayName: string;
  diet: Diet;
  allergens: string[];
  userId?: string | null;
}) {
  const admin = getSupabaseAdmin();
  const { data: group, error: gErr } = await admin
    .from('group_orders')
    .select('*')
    .eq('code', params.code)
    .maybeSingle();
  if (gErr) throw new Error(gErr.message);
  if (!group) throw new DomainError('ORDER_NOT_FOUND', 'Group order link not found.', 'Check the shared code.', 404);
  if (group.status !== 'OPEN') {
    throw new DomainError('CONFIRMATION_USED', 'This group order is already closed.', 'Ask the host for a new link.', 409);
  }

  const { token, hash } = makeMemberToken();
  const { data: member, error: mErr } = await admin
    .from('group_order_members')
    .insert({
      group_id: group.id,
      user_id: params.userId ?? null,
      member_token_hash: hash,
      display_name: sanitizeName(params.displayName, 40) || 'Guest',
      diet: params.diet,
      allergens: normalizeAllergens(params.allergens),
      is_host: false,
    })
    .select('*')
    .single();
  if (mErr) throw new Error(mErr.message);

  return {
    memberToken: token,
    memberId: String(member.id),
    view: await getGroupOrderView(params.code),
  };
}

export async function getGroupOrderView(code: string): Promise<GroupOrderView> {
  const admin = getSupabaseAdmin();
  const { data: group, error: gErr } = await admin
    .from('group_orders')
    .select('*')
    .eq('code', code)
    .maybeSingle();
  if (gErr) throw new Error(gErr.message);
  if (!group) throw new DomainError('ORDER_NOT_FOUND', 'Group order not found.', 'Check the shared link.', 404);

  const [{ data: restData }, { data: membersData }, { data: itemsData }] = await Promise.all([
    group.restaurant_id
      ? admin.from('restaurants').select('id, name, city, cuisine, is_open, open_hours').eq('id', group.restaurant_id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from('group_order_members').select('*').eq('group_id', group.id).order('created_at', { ascending: true }),
    admin.from('group_order_items').select('*').eq('group_id', group.id),
  ]);

  const members = (membersData ?? []) as GroupMemberRow[];
  const items = (itemsData ?? []) as GroupItemRow[];
  const dishIds = [...new Set(items.map((i) => i.dish_id))];
  const { data: dishesData } = dishIds.length
    ? await admin.from('dishes').select('*').in('id', dishIds)
    : { data: [] };
  const dishMap = new Map((dishesData ?? []).map((d) => [String(d.id), d as DishRecord]));

  let totalPaise = 0;
  const memberViews = members.map((m) => {
    const memberItems = items.filter((i) => i.member_id === m.id);
    let subtotalPaise = 0;
    const mappedItems = memberItems.map((entry) => {
      const dish = dishMap.get(entry.dish_id);
      if (!dish) {
        return {
          dish_id: entry.dish_id,
          name: 'Unavailable dish',
          quantity: entry.quantity,
          unit_price_paise: 0,
          unit_price_rupees: 0,
          line_total_paise: 0,
          line_total_rupees: 0,
          safe_for_member: false,
          blocked_code: 'DISH_NOT_FOUND',
        };
      }
      const safety = checkDishSafeForProfile({ diet: m.diet, allergens: m.allergens }, dish);
      const lineTotal = dish.price_paise * entry.quantity;
      subtotalPaise += lineTotal;
      return {
        dish_id: dish.id,
        name: sanitizeName(dish.name),
        quantity: entry.quantity,
        unit_price_paise: dish.price_paise,
        unit_price_rupees: Number((dish.price_paise / 100).toFixed(2)),
        line_total_paise: lineTotal,
        line_total_rupees: Number((lineTotal / 100).toFixed(2)),
        safe_for_member: safety.ok,
        blocked_code: safety.ok ? null : safety.code,
      };
    });
    totalPaise += subtotalPaise;
    return {
      id: m.id,
      display_name: sanitizeName(m.display_name, 40),
      diet: m.diet,
      allergens: m.allergens,
      is_host: m.is_host,
      subtotal_paise: subtotalPaise,
      subtotal_rupees: Number((subtotalPaise / 100).toFixed(2)),
      items: mappedItems,
    };
  });

  return {
    id: String(group.id),
    code: String(group.code),
    title: sanitizeName(String(group.title), 60),
    host_user_id: String(group.host_user_id),
    restaurant: restData
      ? {
          id: String(restData.id),
          name: sanitizeName(String(restData.name)),
          city: String(restData.city),
          cuisine: sanitizeName(String(restData.cuisine), 60),
          is_open: Boolean(restData.is_open),
          open_hours: String(restData.open_hours),
        }
      : null,
    status: group.status as GroupOrderView['status'],
    order_id: (group.order_id as string | null) ?? null,
    confirmation_id: (group.confirmation_id as string | null) ?? null,
    expires_at: String(group.expires_at),
    members: memberViews,
    total_paise: totalPaise,
    total_rupees: Number((totalPaise / 100).toFixed(2)),
    requires_high_value_confirmation: isHighValueOrder(totalPaise),
  };
}

export async function setGroupMemberItem(params: {
  code: string;
  memberToken: string;
  dishId: string;
  quantity: number;
}) {
  const admin = getSupabaseAdmin();
  const { data: group } = await admin.from('group_orders').select('*').eq('code', params.code).maybeSingle();
  if (!group) throw new DomainError('ORDER_NOT_FOUND', 'Group order not found.', 'Check the link.', 404);
  if (group.status !== 'OPEN') throw new DomainError('CONFIRMATION_USED', 'Group order is already closed.', 'No more edits allowed.', 409);

  const tokenHash = hashMcpToken(params.memberToken);
  const { data: member } = await admin
    .from('group_order_members')
    .select('*')
    .eq('group_id', group.id)
    .eq('member_token_hash', tokenHash)
    .maybeSingle();
  if (!member) throw new DomainError('CONFIRMATION_INVALID', 'Invalid member token for this group.', 'Rejoin the group link.', 401);

  if (params.quantity === 0) {
    await admin
      .from('group_order_items')
      .delete()
      .eq('group_id', group.id)
      .eq('member_id', member.id)
      .eq('dish_id', params.dishId);
    return getGroupOrderView(params.code);
  }

  const [{ data: rest }, { data: dish }] = await Promise.all([
    admin.from('restaurants').select('*').eq('id', group.restaurant_id).maybeSingle(),
    admin.from('dishes').select('*').eq('id', params.dishId).maybeSingle(),
  ]);
  if (!rest || !isRestaurantOpen(rest as RestaurantRecord)) {
    throw new DomainError('RESTAURANT_CLOSED', 'Restaurant is closed.', 'Pick another restaurant.', 409);
  }
  if (!dish || dish.restaurant_id !== group.restaurant_id) {
    throw new DomainError('DISH_NOT_FOUND', 'Dish is not on this group restaurant menu.', 'Pick a dish from the group menu.', 404);
  }

  const safety = checkDishSafeForProfile(
    { diet: member.diet as Diet, allergens: (member.allergens as string[]) ?? [] },
    dish as DishRecord,
  );
  if (!safety.ok) {
    throw new DomainError(safety.code, `${member.display_name}: ${safety.message}`, safety.nextAction, 422);
  }

  const { error } = await admin
    .from('group_order_items')
    .upsert(
      { group_id: group.id, member_id: member.id, dish_id: params.dishId, quantity: params.quantity },
      { onConflict: 'group_id,member_id,dish_id' },
    );
  if (error) throw new Error(error.message);
  return getGroupOrderView(params.code);
}

export async function previewGroupOrder(code: string, hostUserId: string) {
  const admin = getSupabaseAdmin();
  const view = await getGroupOrderView(code);
  if (view.host_user_id !== hostUserId) {
    throw new DomainError('ORDER_NOT_FOUND', 'Only the host can preview this group order.', 'Sign in as the host.', 404);
  }
  if (view.status !== 'OPEN') {
    throw new DomainError('CONFIRMATION_USED', 'Group order is already closed.', 'Create a new group order.', 409);
  }
  if (!view.restaurant || !view.restaurant.is_open) {
    throw new DomainError('RESTAURANT_CLOSED', 'This restaurant is closed.', 'Cannot order from a closed restaurant.', 409);
  }

  const entries: Array<{ memberId: string; dishId: string; quantity: number; pricePaise: number }> = [];
  const snapshot: Array<{ dish_id: string; name: string; quantity: number; unit_price_paise: number; line_total_paise: number }> = [];
  for (const m of view.members) {
    for (const item of m.items) {
      if (!item.safe_for_member) {
        throw new DomainError(
          (item.blocked_code as 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED') || 'ALLERGEN_BLOCKED',
          `${m.display_name}'s dish ${item.name} fails their safety guardrail.`,
          'Remove the unsafe item before ordering.',
          422,
        );
      }
      entries.push({ memberId: m.id, dishId: item.dish_id, quantity: item.quantity, pricePaise: item.unit_price_paise });
      snapshot.push({
        dish_id: item.dish_id,
        name: sanitizeName(`${item.name} (${m.display_name})`),
        quantity: item.quantity,
        unit_price_paise: item.unit_price_paise,
        line_total_paise: item.line_total_paise,
      });
    }
  }
  if (entries.length === 0) {
    throw new DomainError('CART_EMPTY', 'Add at least one dish to the group order first.', 'Share the link with friends.', 400);
  }

  const confirmationId = generateConfirmationId();
  const cartHash = computeGroupHash(view.restaurant.id, entries);
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS).toISOString();

  const { error: prevErr } = await admin.from('order_previews').insert({
    confirmation_id: confirmationId,
    user_id: hostUserId,
    restaurant_id: view.restaurant.id,
    cart_hash: cartHash,
    items_snapshot: snapshot,
    subtotal_paise: view.total_paise,
    total_paise: view.total_paise,
    budget_paise: null,
    over_budget: false,
    requires_high_value_confirmation: view.requires_high_value_confirmation,
    expires_at: expiresAt,
    consumed_at: null,
  });
  if (prevErr) throw new Error(prevErr.message);

  const { error: updErr } = await admin
    .from('group_orders')
    .update({ confirmation_id: confirmationId })
    .eq('id', view.id)
    .eq('host_user_id', hostUserId);
  if (updErr) throw new Error(updErr.message);

  return {
    confirmation_id: confirmationId,
    total_paise: view.total_paise,
    total_rupees: view.total_rupees,
    requires_high_value_confirmation: view.requires_high_value_confirmation,
    expires_at: expiresAt,
    split: view.members.map((m) => ({
      member_id: m.id,
      display_name: m.display_name,
      subtotal_rupees: m.subtotal_rupees,
    })),
  };
}

export async function placeGroupOrder(params: {
  code: string;
  hostProfile: ProfileRecord;
  confirmationId: string;
  confirmHighValue: boolean;
}) {
  const admin = getSupabaseAdmin();
  const view = await getGroupOrderView(params.code);
  if (view.host_user_id !== params.hostProfile.id) {
    throw new DomainError('ORDER_NOT_FOUND', 'Only the host can place this group order.', 'Sign in as the host.', 404);
  }
  let etaMinutes = 30;
  if (view.restaurant) {
    const { data: rest } = await admin.from('restaurants').select('lat, lng').eq('id', view.restaurant.id).maybeSingle();
    if (rest) {
      const dist = haversineKm(params.hostProfile.lat, params.hostProfile.lng, Number(rest.lat), Number(rest.lng));
      etaMinutes = computeEtaMinutes(20, dist, getDeliverySpeedKmh());
    }
  }
  const { data, error } = await admin.rpc('place_group_order_atomic', {
    p_group_id: view.id,
    p_host_user_id: params.hostProfile.id,
    p_confirmation_id: params.confirmationId,
    p_confirm_high_value: params.confirmHighValue,
    p_eta_minutes: etaMinutes,
  });
  if (error) throw new Error(error.message);
  const res = data as { ok: boolean; code?: string; message?: string; order_id?: string };
  if (!res.ok) {
    throw new DomainError(
      (res.code as DomainError['code']) || 'INTERNAL_ERROR',
      res.message || 'Group order failed.',
      'Refresh the group preview and try again.',
      409,
    );
  }
  return { order_id: String(res.order_id), view: await getGroupOrderView(params.code) };
}