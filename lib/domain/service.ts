import { z } from 'zod';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PREVIEW_TTL_MS,
  getDeliverySpeedKmh,
  type City,
} from './constants';
import { computeEtaMinutes, getCityCenter, haversineKm } from './eta';
import {
  checkDishSafeForProfile,
  computeCartHash,
  evaluateBudget,
  isHighValueOrder,
  isRestaurantOpen,
  normalizeAllergens,
} from './guardrails';
import {
  buildOrderTimeline,
  canCancelStatus,
  deriveOrderStatus,
  getOrderStageSeconds,
} from './order-status';
import { sanitizeName } from './sanitize';
import { generateConfirmationId, generateMcpToken, hashMcpToken } from './tokens';
import {
  CitySchema,
  DietSchema,
  DomainError,
  type CartSummary,
  type DomainErrorCode,
  type DomainRepository,
  type GetMenuResult,
  type McpTokenRecord,
  type OrderSummary,
  type PreviewOrderResult,
  type ProfileRecord,
  type SearchRestaurantsResult,
} from './types';

export const SearchRestaurantsInputSchema = z.object({
  city: CitySchema.optional(),
  cuisine: z.string().trim().min(1).max(60).optional(),
  query: z.string().trim().min(1).max(80).optional(),
  vegOnly: z.boolean().optional(),
  jainOnly: z.boolean().optional(),
  maxPricePaise: z.number().int().positive().optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxEtaMinutes: z.number().int().positive().optional(),
  minSpice: z.number().int().min(0).max(5).optional(),
  openOnly: z.boolean().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
});

export const GetMenuInputSchema = z.object({
  restaurantId: z.string().trim().min(1).max(20),
  query: z.string().trim().min(1).max(80).optional(),
  vegOnly: z.boolean().optional(),
  jainOnly: z.boolean().optional(),
  maxPricePaise: z.number().int().positive().optional(),
  minSpice: z.number().int().min(0).max(5).optional(),
  maxSpice: z.number().int().min(0).max(5).optional(),
  onlySafeForUser: z.boolean().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
});

export const AddToCartInputSchema = z.object({
  dishId: z.string().trim().min(1).max(20),
  quantity: z.number().int().min(0).max(50),
  replace: z.boolean().optional(),
});

export const PreviewOrderInputSchema = z.object({
  budgetPaise: z.number().int().positive().optional(),
});

export const PlaceOrderInputSchema = z.object({
  confirmationId: z.string().trim().max(200),
  confirmHighValue: z.boolean().optional(),
});

export const OrderIdInputSchema = z.object({
  orderId: z.string().uuid(),
});

export const UpdateProfileInputSchema = z.object({
  address_text: z.string().trim().max(240).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  city: CitySchema.optional(),
  diet: DietSchema.optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  default_budget_paise: z.number().int().positive().nullable().optional(),
});

function nextActionForCode(code: DomainErrorCode): string {
  switch (code) {
    case 'ALLERGEN_BLOCKED':
      return 'Remove the blocked dish or pick a safe alternative without your allergens.';
    case 'DIET_BLOCKED':
      return 'Pick a dish that matches the diet in your profile.';
    case 'RESTAURANT_CLOSED':
      return 'Choose an open restaurant instead.';
    case 'CONFIRMATION_REQUIRED':
      return 'Call preview_order first to get a valid confirmation_id.';
    case 'CONFIRMATION_INVALID':
      return 'Call preview_order as the current user to get a valid confirmation_id.';
    case 'CONFIRMATION_USED':
      return 'This confirmation_id was already used. Start a new cart and call preview_order.';
    case 'CONFIRMATION_EXPIRED':
      return 'Confirmation ID expired after 5 minutes. Call preview_order again.';
    case 'HIGH_VALUE_CONFIRMATION_REQUIRED':
      return 'Orders above Rs 2,000 require explicit user confirmation and confirmHighValue: true.';
    case 'CART_CHANGED':
      return 'Your cart changed since the preview. Call preview_order again.';
    case 'CART_EMPTY':
      return 'Add at least one safe dish to your cart before previewing or placing an order.';
    case 'DIFFERENT_RESTAURANT':
      return 'Keep items from one restaurant or pass replace: true to start a new cart.';
    case 'ORDER_NOT_FOUND':
      return 'Check the order ID and verify it belongs to the current user.';
    case 'ORDER_ALREADY_CANCELLED':
      return 'No action needed; this order is already cancelled.';
    case 'CANCEL_NOT_ALLOWED':
      return 'Orders can only be cancelled in PLACED or ACCEPTED stage.';
    default:
      return 'Review the error details and retry with corrected input.';
  }
}

function rupees(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

function toOrderSummary(
  order: Awaited<ReturnType<DomainRepository['getOrderForUser']>> extends infer T
    ? T extends { order: infer O }
      ? O
      : never
    : never,
  events: Awaited<ReturnType<DomainRepository['getOrderForUser']>> extends infer T
    ? T extends { events: infer E }
      ? E
      : never
    : never,
  nowMs: number,
  stageSeconds: number,
): OrderSummary {
  const status = deriveOrderStatus(order.placed_at, order.status, nowMs, stageSeconds);
  return {
    id: order.id,
    restaurant_id: order.restaurant_id,
    restaurant_name: sanitizeName(order.restaurant_name),
    confirmation_id: order.confirmation_id,
    items: order.items_snapshot.map((item) => ({
      ...item,
      name: sanitizeName(item.name),
      unit_price_rupees: rupees(item.unit_price_paise),
      line_total_rupees: rupees(item.line_total_paise),
    })),
    subtotal_paise: order.subtotal_paise,
    subtotal_rupees: rupees(order.subtotal_paise),
    total_paise: order.total_paise,
    total_rupees: rupees(order.total_paise),
    delivery_address: sanitizeName(order.delivery_address, 240),
    eta_minutes: order.eta_minutes,
    status,
    can_cancel: canCancelStatus(status),
    placed_at: order.placed_at,
    cancelled_at: order.cancelled_at,
    timeline: buildOrderTimeline(order.placed_at, order.status, nowMs, stageSeconds),
    events,
  };
}

export interface DomainServiceOptions {
  now?: () => Date;
  stageSeconds?: number;
  deliverySpeedKmh?: number;
}

export function createDomainService(repo: DomainRepository, options: DomainServiceOptions = {}) {
  const now = options.now ?? (() => new Date());
  const stageSeconds = () => options.stageSeconds ?? getOrderStageSeconds();
  const speedKmh = () => options.deliverySpeedKmh ?? getDeliverySpeedKmh();

  async function requireProfile(userId: string): Promise<ProfileRecord> {
    const profile = await repo.getProfile(userId);
    if (!profile) {
      throw new DomainError('PROFILE_NOT_FOUND', 'User profile not found.', 'Complete your profile setup first.', 404);
    }
    return profile;
  }

  async function searchRestaurants(
    userId: string,
    rawInput: z.input<typeof SearchRestaurantsInputSchema>,
  ): Promise<SearchRestaurantsResult> {
    const input = SearchRestaurantsInputSchema.parse(rawInput);
    const profile = await requireProfile(userId);
    const city: City = input.city ?? profile.city;
    const restaurants = await repo.listRestaurantsByCity(city);
    const dishes = await repo.listDishesByRestaurantIds(restaurants.map((r) => r.id));

    const dishesByRestaurant = new Map<string, typeof dishes>();
    for (const dish of dishes) {
      const list = dishesByRestaurant.get(dish.restaurant_id);
      if (list) list.push(dish);
      else dishesByRestaurant.set(dish.restaurant_id, [dish]);
    }

    const cuisineNeedle = input.cuisine?.toLowerCase();
    const queryNeedle = input.query?.toLowerCase();
    const needsDishFilter =
      input.vegOnly === true ||
      input.jainOnly === true ||
      input.maxPricePaise !== undefined ||
      input.maxEtaMinutes !== undefined ||
      input.minSpice !== undefined;

    const matched = [];
    for (const rest of restaurants) {
      const isOpen = isRestaurantOpen(rest);
      if (input.openOnly && !isOpen) continue;
      if (input.minRating !== undefined && rest.rating < input.minRating) continue;
      const safeRestName = sanitizeName(rest.name);
      const safeCuisine = sanitizeName(rest.cuisine, 60);
      if (cuisineNeedle && !safeCuisine.toLowerCase().includes(cuisineNeedle)) continue;

      const distanceKm = haversineKm(profile.lat, profile.lng, rest.lat, rest.lng);
      const restDishes = dishesByRestaurant.get(rest.id) ?? [];

      const safeDishes = restDishes.filter((d) => {
        if (!checkDishSafeForProfile(profile, d).ok) return false;
        if (input.vegOnly && d.veg_type !== 'veg') return false;
        if (input.jainOnly && (d.veg_type !== 'veg' || d.jain_friendly !== true)) return false;
        if (input.maxPricePaise !== undefined && d.price_paise > input.maxPricePaise) return false;
        if (input.minSpice !== undefined && d.spice_level < input.minSpice) return false;
        const dishEta = computeEtaMinutes(d.prep_minutes, distanceKm, speedKmh());
        if (input.maxEtaMinutes !== undefined && dishEta > input.maxEtaMinutes) return false;
        return true;
      });

      if (queryNeedle) {
        const matchesRest =
          safeRestName.toLowerCase().includes(queryNeedle) ||
          safeCuisine.toLowerCase().includes(queryNeedle);
        const matchesDish = safeDishes.some((d) => sanitizeName(d.name).toLowerCase().includes(queryNeedle));
        if (!matchesRest && !matchesDish) continue;
      }

      if (needsDishFilter && safeDishes.length === 0) continue;

      const minPrep =
        safeDishes.length > 0
          ? Math.min(...safeDishes.map((d) => d.prep_minutes))
          : restDishes.length > 0
            ? Math.min(...restDishes.map((d) => d.prep_minutes))
            : 20;
      const etaMinutes = computeEtaMinutes(minPrep, distanceKm, speedKmh());

      matched.push({
        id: rest.id,
        name: safeRestName,
        city: rest.city,
        cuisine: safeCuisine,
        rating: Number(rest.rating),
        price_band: rest.price_band,
        is_open: isOpen,
        open_hours: rest.open_hours,
        distance_km: distanceKm,
        eta_minutes: etaMinutes,
        matching_safe_dishes: safeDishes.length,
      });
    }

    matched.sort((a, b) => {
      if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.eta_minutes - b.eta_minutes;
    });

    const page = input.page ?? 1;
    const pageSize = input.pageSize ?? DEFAULT_PAGE_SIZE;
    const offset = (page - 1) * pageSize;
    const paged = matched.slice(offset, offset + pageSize);

    return {
      city,
      page,
      page_size: pageSize,
      total: matched.length,
      has_more: offset + pageSize < matched.length,
      restaurants: paged,
    };
  }

  async function getMenu(
    userId: string,
    rawInput: z.input<typeof GetMenuInputSchema>,
  ): Promise<GetMenuResult> {
    const input = GetMenuInputSchema.parse(rawInput);
    const profile = await requireProfile(userId);
    const rest = await repo.getRestaurantById(input.restaurantId);
    if (!rest) {
      throw new DomainError(
        'RESTAURANT_NOT_FOUND',
        `Restaurant ${input.restaurantId} was not found.`,
        'Call search_restaurants to get valid restaurant IDs.',
        404,
      );
    }

    const distanceKm = haversineKm(profile.lat, profile.lng, rest.lat, rest.lng);
    const allDishes = await repo.listDishesByRestaurantIds([rest.id]);
    const queryNeedle = input.query?.toLowerCase();

    const mapped = allDishes
      .map((d) => {
        const safety = checkDishSafeForProfile(profile, d);
        return {
          id: d.id,
          restaurant_id: d.restaurant_id,
          name: sanitizeName(d.name),
          veg_type: d.veg_type,
          jain_friendly: d.jain_friendly,
          spice_level: d.spice_level,
          allergens: d.allergens ? [...d.allergens] : null,
          price_paise: d.price_paise,
          price_rupees: rupees(d.price_paise),
          prep_minutes: d.prep_minutes,
          eta_minutes: computeEtaMinutes(d.prep_minutes, distanceKm, speedKmh()),
          rating: Number(d.rating),
          safe_for_user: safety.ok,
          blocked_code: safety.ok ? null : safety.code,
          blocked_reason: safety.ok ? null : safety.message,
        };
      })
      .filter((d) => {
        if (input.onlySafeForUser && !d.safe_for_user) return false;
        if (input.vegOnly && d.veg_type !== 'veg') return false;
        if (input.jainOnly && (d.veg_type !== 'veg' || d.jain_friendly !== true)) return false;
        if (input.maxPricePaise !== undefined && d.price_paise > input.maxPricePaise) return false;
        if (input.minSpice !== undefined && d.spice_level < input.minSpice) return false;
        if (input.maxSpice !== undefined && d.spice_level > input.maxSpice) return false;
        if (queryNeedle && !d.name.toLowerCase().includes(queryNeedle)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.safe_for_user !== b.safe_for_user) return a.safe_for_user ? -1 : 1;
        if (b.rating !== a.rating) return b.rating - a.rating;
        return a.price_paise - b.price_paise;
      });

    const minPrep =
      allDishes.length > 0 ? Math.min(...allDishes.map((d) => d.prep_minutes)) : 20;
    const page = input.page ?? 1;
    const pageSize = input.pageSize ?? DEFAULT_PAGE_SIZE;
    const offset = (page - 1) * pageSize;

    return {
      restaurant: {
        id: rest.id,
        name: sanitizeName(rest.name),
        city: rest.city,
        cuisine: sanitizeName(rest.cuisine, 60),
        rating: Number(rest.rating),
        is_open: isRestaurantOpen(rest),
        open_hours: rest.open_hours,
        distance_km: distanceKm,
        eta_minutes: computeEtaMinutes(minPrep, distanceKm, speedKmh()),
      },
      page,
      page_size: pageSize,
      total: mapped.length,
      has_more: offset + pageSize < mapped.length,
      dishes: mapped.slice(offset, offset + pageSize),
    };
  }

  async function viewCart(userId: string): Promise<CartSummary> {
    const profile = await requireProfile(userId);
    const cart = await repo.getCart(userId);
    if (!cart.restaurant_id || cart.items.length === 0) {
      return {
        restaurant: null,
        items: [],
        item_count: 0,
        subtotal_paise: 0,
        subtotal_rupees: 0,
        total_paise: 0,
        total_rupees: 0,
        safety_issues: [],
      };
    }

    const rest = await repo.getRestaurantById(cart.restaurant_id);
    if (!rest) {
      return {
        restaurant: null,
        items: [],
        item_count: 0,
        subtotal_paise: 0,
        subtotal_rupees: 0,
        total_paise: 0,
        total_rupees: 0,
        safety_issues: [],
      };
    }

    const dishes = await repo.listDishesByRestaurantIds([rest.id]);
    const dishMap = new Map(dishes.map((d) => [d.id, d]));
    const distanceKm = haversineKm(profile.lat, profile.lng, rest.lat, rest.lng);

    const items: CartSummary['items'] = [];
    const safetyIssues: CartSummary['safety_issues'] = [];
    let subtotalPaise = 0;
    let itemCount = 0;
    let maxPrep = 10;

    for (const entry of cart.items) {
      const dish = dishMap.get(entry.dish_id);
      if (!dish) continue;
      const safety = checkDishSafeForProfile(profile, dish);
      if (!safety.ok) {
        safetyIssues.push({ dish_id: dish.id, code: safety.code, message: safety.message });
      }
      const lineTotal = dish.price_paise * entry.quantity;
      subtotalPaise += lineTotal;
      itemCount += entry.quantity;
      if (dish.prep_minutes > maxPrep) maxPrep = dish.prep_minutes;

      items.push({
        dish_id: dish.id,
        name: sanitizeName(dish.name),
        quantity: entry.quantity,
        unit_price_paise: dish.price_paise,
        unit_price_rupees: rupees(dish.price_paise),
        line_total_paise: lineTotal,
        line_total_rupees: rupees(lineTotal),
        veg_type: dish.veg_type,
        jain_friendly: dish.jain_friendly,
        spice_level: dish.spice_level,
        safe_for_user: safety.ok,
        blocked_code: safety.ok ? null : safety.code,
        blocked_reason: safety.ok ? null : safety.message,
      });
    }

    return {
      restaurant: {
        id: rest.id,
        name: sanitizeName(rest.name),
        city: rest.city,
        cuisine: sanitizeName(rest.cuisine, 60),
        is_open: isRestaurantOpen(rest),
        open_hours: rest.open_hours,
        eta_minutes: computeEtaMinutes(maxPrep, distanceKm, speedKmh()),
      },
      items,
      item_count: itemCount,
      subtotal_paise: subtotalPaise,
      subtotal_rupees: rupees(subtotalPaise),
      total_paise: subtotalPaise,
      total_rupees: rupees(subtotalPaise),
      safety_issues: safetyIssues,
    };
  }

  async function addToCart(
    userId: string,
    rawInput: z.input<typeof AddToCartInputSchema>,
  ): Promise<CartSummary> {
    const input = AddToCartInputSchema.parse(rawInput);
    const profile = await requireProfile(userId);
    const dish = await repo.getDishById(input.dishId);
    if (!dish) {
      throw new DomainError(
        'DISH_NOT_FOUND',
        `Dish ${input.dishId} was not found.`,
        'Call get_menu to get valid dish IDs.',
        404,
      );
    }

    if (input.quantity === 0) {
      await repo.setCartItem(userId, dish.restaurant_id, dish.id, 0, false);
      return viewCart(userId);
    }

    const rest = await repo.getRestaurantById(dish.restaurant_id);
    if (!rest || !isRestaurantOpen(rest)) {
      throw new DomainError(
        'RESTAURANT_CLOSED',
        `Restaurant ${dish.restaurant_id} is currently closed and cannot accept items.`,
        nextActionForCode('RESTAURANT_CLOSED'),
        409,
      );
    }

    const safety = checkDishSafeForProfile(profile, dish);
    if (!safety.ok) {
      throw new DomainError(safety.code, safety.message, safety.nextAction, 422, {
        dish_id: dish.id,
      });
    }

    const existingCart = await repo.getCart(userId);
    if (
      existingCart.restaurant_id &&
      existingCart.restaurant_id !== dish.restaurant_id &&
      existingCart.items.length > 0 &&
      !input.replace
    ) {
      throw new DomainError(
        'DIFFERENT_RESTAURANT',
        `Your cart already has items from ${existingCart.restaurant_id}.`,
        nextActionForCode('DIFFERENT_RESTAURANT'),
        409,
        { current_restaurant_id: existingCart.restaurant_id, new_restaurant_id: dish.restaurant_id },
      );
    }

    await repo.setCartItem(userId, dish.restaurant_id, dish.id, input.quantity, input.replace === true);
    return viewCart(userId);
  }

  async function previewOrder(
    userId: string,
    rawInput: z.input<typeof PreviewOrderInputSchema> = {},
  ): Promise<PreviewOrderResult> {
    const input = PreviewOrderInputSchema.parse(rawInput);
    const profile = await requireProfile(userId);
    const cart = await repo.getCart(userId);

    if (!cart.restaurant_id || cart.items.length === 0) {
      throw new DomainError('CART_EMPTY', 'Your cart is empty.', nextActionForCode('CART_EMPTY'), 400);
    }

    const rest = await repo.getRestaurantById(cart.restaurant_id);
    if (!rest || !isRestaurantOpen(rest)) {
      throw new DomainError(
        'RESTAURANT_CLOSED',
        `Restaurant ${cart.restaurant_id} is currently closed and cannot accept orders.`,
        nextActionForCode('RESTAURANT_CLOSED'),
        409,
      );
    }

    const dishes = await repo.listDishesByRestaurantIds([rest.id]);
    const dishMap = new Map(dishes.map((d) => [d.id, d]));

    const hashItems: Array<{ dishId: string; quantity: number; pricePaise: number }> = [];
    const snapshot = [];
    let totalPaise = 0;
    let maxPrep = 10;

    for (const entry of cart.items) {
      const dish = dishMap.get(entry.dish_id);
      if (!dish || dish.restaurant_id !== rest.id) {
        throw new DomainError('CART_CHANGED', 'A dish in your cart is no longer available.', nextActionForCode('CART_CHANGED'), 409);
      }
      const safety = checkDishSafeForProfile(profile, dish);
      if (!safety.ok) {
        throw new DomainError(safety.code, safety.message, safety.nextAction, 422, { dish_id: dish.id });
      }
      const lineTotal = dish.price_paise * entry.quantity;
      totalPaise += lineTotal;
      if (dish.prep_minutes > maxPrep) maxPrep = dish.prep_minutes;
      hashItems.push({ dishId: dish.id, quantity: entry.quantity, pricePaise: dish.price_paise });
      snapshot.push({
        dish_id: dish.id,
        name: sanitizeName(dish.name),
        quantity: entry.quantity,
        unit_price_paise: dish.price_paise,
        line_total_paise: lineTotal,
      });
    }

    const distanceKm = haversineKm(profile.lat, profile.lng, rest.lat, rest.lng);
    const etaMinutes = computeEtaMinutes(maxPrep, distanceKm, speedKmh());
    const cartHash = computeCartHash(rest.id, hashItems);
    const { budgetPaise, overBudget } = evaluateBudget(
      totalPaise,
      input.budgetPaise,
      profile.default_budget_paise,
    );
    const requiresHighValue = isHighValueOrder(totalPaise);
    const currentDate = now();
    const expiresAt = new Date(currentDate.getTime() + PREVIEW_TTL_MS).toISOString();
    const confirmationId = generateConfirmationId();

    await repo.createOrderPreview({
      confirmation_id: confirmationId,
      user_id: userId,
      restaurant_id: rest.id,
      cart_hash: cartHash,
      items_snapshot: snapshot,
      subtotal_paise: totalPaise,
      total_paise: totalPaise,
      budget_paise: budgetPaise,
      over_budget: overBudget,
      requires_high_value_confirmation: requiresHighValue,
      expires_at: expiresAt,
      consumed_at: null,
      created_at: currentDate.toISOString(),
    });

    return {
      confirmation_id: confirmationId,
      restaurant_id: rest.id,
      restaurant_name: sanitizeName(rest.name),
      items: snapshot.map((item) => ({
        ...item,
        unit_price_rupees: rupees(item.unit_price_paise),
        line_total_rupees: rupees(item.line_total_paise),
      })),
      subtotal_paise: totalPaise,
      subtotal_rupees: rupees(totalPaise),
      total_paise: totalPaise,
      total_rupees: rupees(totalPaise),
      budget_paise: budgetPaise,
      budget_rupees: budgetPaise !== null ? rupees(budgetPaise) : null,
      over_budget: overBudget,
      requires_high_value_confirmation: requiresHighValue,
      eta_minutes: etaMinutes,
      expires_at: expiresAt,
      cart_hash: cartHash,
    };
  }

  async function placeOrder(
    userId: string,
    rawInput: z.input<typeof PlaceOrderInputSchema>,
  ): Promise<OrderSummary> {
    const input = PlaceOrderInputSchema.parse(rawInput);
    if (!input.confirmationId.trim()) {
      throw new DomainError(
        'CONFIRMATION_REQUIRED',
        'A confirmation_id from preview_order is required before placing an order.',
        nextActionForCode('CONFIRMATION_REQUIRED'),
        400,
      );
    }

    const profile = await requireProfile(userId);
    const preview = await repo.getOrderPreviewForUser(userId, input.confirmationId);
    let etaMinutes = 30;
    if (preview) {
      const rest = await repo.getRestaurantById(preview.restaurant_id);
      if (rest) {
        const distanceKm = haversineKm(profile.lat, profile.lng, rest.lat, rest.lng);
        const dishes = await repo.listDishesByRestaurantIds([rest.id]);
        const dishMap = new Map(dishes.map((d) => [d.id, d]));
        const maxPrep = preview.items_snapshot.reduce(
          (acc, item) => Math.max(acc, dishMap.get(item.dish_id)?.prep_minutes ?? 15),
          10,
        );
        etaMinutes = computeEtaMinutes(maxPrep, distanceKm, speedKmh());
      }
    }

    const result = await repo.placeOrderAtomic(
      userId,
      input.confirmationId,
      input.confirmHighValue === true,
      etaMinutes,
    );

    if (!result.ok) {
      const status =
        result.code === 'ALLERGEN_BLOCKED' || result.code === 'DIET_BLOCKED'
          ? 422
          : result.code === 'CONFIRMATION_INVALID'
            ? 404
            : 409;
      throw new DomainError(
        result.code,
        result.message,
        nextActionForCode(result.code),
        status,
        result.dish_id ? { dish_id: result.dish_id } : undefined,
      );
    }

    return toOrderSummary(
      result.order,
      [
        {
          id: `placed-${result.order.id}`,
          order_id: result.order.id,
          status: 'PLACED',
          note: 'Order placed',
          created_at: result.order.placed_at,
        },
      ],
      now().getTime(),
      stageSeconds(),
    );
  }

  async function trackOrder(
    userId: string,
    rawInput: z.input<typeof OrderIdInputSchema>,
  ): Promise<OrderSummary> {
    const input = OrderIdInputSchema.parse(rawInput);
    const found = await repo.getOrderForUser(userId, input.orderId);
    if (!found) {
      throw new DomainError(
        'ORDER_NOT_FOUND',
        'Order not found.',
        nextActionForCode('ORDER_NOT_FOUND'),
        404,
      );
    }
    return toOrderSummary(found.order, found.events, now().getTime(), stageSeconds());
  }

  async function cancelOrder(
    userId: string,
    rawInput: z.input<typeof OrderIdInputSchema>,
  ): Promise<OrderSummary> {
    const input = OrderIdInputSchema.parse(rawInput);
    const result = await repo.cancelOrderAtomic(userId, input.orderId, stageSeconds());
    if (!result.ok) {
      const httpStatus = result.code === 'ORDER_NOT_FOUND' ? 404 : 409;
      throw new DomainError(result.code, result.message, nextActionForCode(result.code), httpStatus);
    }
    const found = await repo.getOrderForUser(userId, input.orderId);
    if (!found) {
      throw new DomainError('ORDER_NOT_FOUND', 'Order not found.', nextActionForCode('ORDER_NOT_FOUND'), 404);
    }
    return toOrderSummary(found.order, found.events, now().getTime(), stageSeconds());
  }

  async function listOrders(userId: string, limit = 10): Promise<OrderSummary[]> {
    const rows = await repo.listOrdersForUser(userId, limit);
    const currentMs = now().getTime();
    const step = stageSeconds();
    return rows.map((order) => toOrderSummary(order, [], currentMs, step));
  }

  async function updateProfile(
    userId: string,
    rawInput: z.input<typeof UpdateProfileInputSchema>,
  ): Promise<ProfileRecord> {
    const input = UpdateProfileInputSchema.parse(rawInput);
    const existing = await requireProfile(userId);
    const nextCity = input.city ?? existing.city;
    const center = getCityCenter(nextCity);
    const patch: Partial<ProfileRecord> = {};
    if (input.address_text !== undefined) patch.address_text = sanitizeName(input.address_text, 240);
    if (input.city !== undefined) patch.city = input.city;
    if (input.lat !== undefined) patch.lat = input.lat;
    else if (input.city !== undefined && input.city !== existing.city && input.lng === undefined) patch.lat = center.lat;
    if (input.lng !== undefined) patch.lng = input.lng;
    else if (input.city !== undefined && input.city !== existing.city && input.lat === undefined) patch.lng = center.lng;
    if (input.diet !== undefined) patch.diet = input.diet;
    if (input.allergens !== undefined) patch.allergens = normalizeAllergens(input.allergens);
    if (input.default_budget_paise !== undefined) patch.default_budget_paise = input.default_budget_paise;

    const updated = await repo.updateProfile(userId, patch);
    if (!updated) {
      throw new DomainError('PROFILE_NOT_FOUND', 'User profile not found.', 'Complete profile setup first.', 404);
    }
    return updated;
  }

  async function createMcpToken(
    userId: string,
    label: string,
    ttlSeconds?: number,
  ): Promise<{ token: string; record: Omit<McpTokenRecord, 'token_hash'> }> {
    await requireProfile(userId);
    const { token, tokenHash, tokenPrefix } = generateMcpToken();
    const expiresAt =
      typeof ttlSeconds === 'number' && ttlSeconds > 0
        ? new Date(now().getTime() + ttlSeconds * 1000).toISOString()
        : null;
    const record = await repo.insertMcpToken({
      user_id: userId,
      label: sanitizeName(label || 'default', 40) || 'default',
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      expires_at: expiresAt,
    });
    const { token_hash: _omitted, ...safeRecord } = record;
    void _omitted;
    return { token, record: safeRecord };
  }

  async function listMcpTokens(userId: string): Promise<Array<Omit<McpTokenRecord, 'token_hash'>>> {
    const records = await repo.listMcpTokensForUser(userId);
    return records.map(({ token_hash: _omitted, ...rest }) => {
      void _omitted;
      return rest;
    });
  }

  async function revokeMcpToken(userId: string, tokenId: string): Promise<boolean> {
    return repo.revokeMcpTokenForUser(userId, tokenId);
  }

  async function resolveUserByBearerToken(
    rawToken: string,
  ): Promise<{ profile: ProfileRecord; tokenId: string } | null> {
    const trimmed = rawToken.trim();
    if (!trimmed) return null;
    const tokenHash = hashMcpToken(trimmed);
    const tokenRecord = await repo.findActiveMcpTokenByHash(tokenHash);
    if (!tokenRecord) return null;
    const profile = await repo.getProfile(tokenRecord.user_id);
    if (!profile) return null;
    return { profile, tokenId: tokenRecord.id };
  }

  async function listActivePreviews(userId: string) {
    return repo.listActivePreviewsForUser(userId);
  }

  return {
    getProfile: requireProfile,
    updateProfile,
    searchRestaurants,
    getMenu,
    viewCart,
    addToCart,
    previewOrder,
    placeOrder,
    trackOrder,
    cancelOrder,
    listOrders,
    getDishById: (dishId: string) => repo.getDishById(dishId),
    listActivePreviews,
    createMcpToken,
    listMcpTokens,
    revokeMcpToken,
    resolveUserByBearerToken,
  };
}