import { z } from 'zod';
import { CITIES, DIETS, VEG_TYPES, type City, type Diet, type VegType } from './constants';
import type { OrderStatus, StoredOrderStatus, TimelineStep } from './order-status';

export const CitySchema = z.enum(CITIES);
export const DietSchema = z.enum(DIETS);
export const VegTypeSchema = z.enum(VEG_TYPES);

export type DomainErrorCode =
  | 'ALLERGEN_BLOCKED'
  | 'DIET_BLOCKED'
  | 'RESTAURANT_CLOSED'
  | 'CONFIRMATION_REQUIRED'
  | 'CONFIRMATION_INVALID'
  | 'CONFIRMATION_USED'
  | 'CONFIRMATION_EXPIRED'
  | 'HIGH_VALUE_CONFIRMATION_REQUIRED'
  | 'CART_CHANGED'
  | 'CART_EMPTY'
  | 'DIFFERENT_RESTAURANT'
  | 'DISH_NOT_FOUND'
  | 'RESTAURANT_NOT_FOUND'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_ALREADY_CANCELLED'
  | 'CANCEL_NOT_ALLOWED'
  | 'PROFILE_NOT_FOUND'
  | 'INVALID_INPUT'
  | 'INTERNAL_ERROR';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly nextAction: string;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    nextAction: string,
    httpStatus = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.nextAction = nextAction;
    this.httpStatus = httpStatus;
    this.details = details;
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      next_action: this.nextAction,
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export interface ProfileRecord {
  id: string;
  email: string | null;
  address_text: string;
  lat: number;
  lng: number;
  city: City;
  diet: Diet;
  allergens: string[];
  default_budget_paise: number | null;
  is_eval: boolean;
}

export interface RestaurantRecord {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface DishRecord {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType | null;
  jain_friendly: boolean | null;
  spice_level: number;
  allergens: string[] | null;
  price_paise: number;
  prep_minutes: number;
  rating: number;
}

export interface CartRecord {
  restaurant_id: string | null;
  items: Array<{ dish_id: string; quantity: number }>;
}

export interface OrderItemSnapshot {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
}

export interface OrderPreviewRecord {
  confirmation_id: string;
  user_id: string;
  restaurant_id: string;
  cart_hash: string;
  items_snapshot: OrderItemSnapshot[];
  subtotal_paise: number;
  total_paise: number;
  budget_paise: number | null;
  over_budget: boolean;
  requires_high_value_confirmation: boolean;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string;
  items_snapshot: OrderItemSnapshot[];
  subtotal_paise: number;
  total_paise: number;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  eta_minutes: number;
  status: StoredOrderStatus;
  placed_at: string;
  cancelled_at: string | null;
}

export interface OrderEventRecord {
  id: string;
  order_id: string;
  status: OrderStatus;
  note: string;
  created_at: string;
}

export interface McpTokenRecord {
  id: string;
  user_id: string;
  label: string;
  token_hash: string;
  token_prefix: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

export type PlaceOrderAtomicResult =
  | { ok: true; order: OrderRecord }
  | { ok: false; code: DomainErrorCode; message: string; dish_id?: string };

export type CancelOrderAtomicResult =
  | {
      ok: true;
      order_id: string;
      previous_status: OrderStatus;
      status: 'CANCELLED';
      cancelled_at: string;
    }
  | { ok: false; code: DomainErrorCode; message: string; status?: OrderStatus };

export interface DomainRepository {
  getProfile(userId: string): Promise<ProfileRecord | null>;
  updateProfile(
    userId: string,
    patch: Partial<Pick<ProfileRecord, 'address_text' | 'lat' | 'lng' | 'city' | 'diet' | 'allergens' | 'default_budget_paise'>>,
  ): Promise<ProfileRecord | null>;
  listRestaurantsByCity(city: string): Promise<RestaurantRecord[]>;
  getRestaurantById(restaurantId: string): Promise<RestaurantRecord | null>;
  listDishesByRestaurantIds(restaurantIds: string[]): Promise<DishRecord[]>;
  getDishById(dishId: string): Promise<DishRecord | null>;
  getCart(userId: string): Promise<CartRecord>;
  setCartItem(userId: string, restaurantId: string, dishId: string, quantity: number, replace: boolean): Promise<CartRecord>;
  createOrderPreview(preview: OrderPreviewRecord): Promise<OrderPreviewRecord>;
  getOrderPreviewForUser(userId: string, confirmationId: string): Promise<OrderPreviewRecord | null>;
  listActivePreviewsForUser(userId: string): Promise<OrderPreviewRecord[]>;
  placeOrderAtomic(
    userId: string,
    confirmationId: string,
    confirmHighValue: boolean,
    etaMinutes: number,
  ): Promise<PlaceOrderAtomicResult>;
  getOrderForUser(userId: string, orderId: string): Promise<{ order: OrderRecord; events: OrderEventRecord[] } | null>;
  listOrdersForUser(userId: string, limit?: number): Promise<OrderRecord[]>;
  cancelOrderAtomic(userId: string, orderId: string, stageSeconds: number): Promise<CancelOrderAtomicResult>;
  insertMcpToken(token: Omit<McpTokenRecord, 'id' | 'created_at' | 'last_used_at' | 'revoked_at'>): Promise<McpTokenRecord>;
  findActiveMcpTokenByHash(tokenHash: string): Promise<McpTokenRecord | null>;
  listMcpTokensForUser(userId: string): Promise<McpTokenRecord[]>;
  revokeMcpTokenForUser(userId: string, tokenId: string): Promise<boolean>;
}

export interface SearchRestaurantItem {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  rating: number;
  price_band: number;
  is_open: boolean;
  open_hours: string;
  distance_km: number;
  eta_minutes: number;
  matching_safe_dishes: number;
}

export interface SearchRestaurantsResult {
  city: City;
  page: number;
  page_size: number;
  total: number;
  has_more: boolean;
  restaurants: SearchRestaurantItem[];
}

export interface MenuDishItem {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType | null;
  jain_friendly: boolean | null;
  spice_level: number;
  allergens: string[] | null;
  price_paise: number;
  price_rupees: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  safe_for_user: boolean;
  blocked_code: 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED' | null;
  blocked_reason: string | null;
}

export interface GetMenuResult {
  restaurant: {
    id: string;
    name: string;
    city: City;
    cuisine: string;
    rating: number;
    is_open: boolean;
    open_hours: string;
    distance_km: number;
    eta_minutes: number;
  };
  page: number;
  page_size: number;
  total: number;
  has_more: boolean;
  dishes: MenuDishItem[];
}

export interface CartSummary {
  restaurant: {
    id: string;
    name: string;
    city: City;
    cuisine: string;
    is_open: boolean;
    open_hours: string;
    eta_minutes: number;
  } | null;
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price_paise: number;
    unit_price_rupees: number;
    line_total_paise: number;
    line_total_rupees: number;
    veg_type: VegType | null;
    jain_friendly: boolean | null;
    spice_level: number;
    safe_for_user: boolean;
    blocked_code: 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED' | null;
    blocked_reason: string | null;
  }>;
  item_count: number;
  subtotal_paise: number;
  subtotal_rupees: number;
  total_paise: number;
  total_rupees: number;
  safety_issues: Array<{ dish_id: string; code: string; message: string }>;
}

export interface PreviewOrderResult {
  confirmation_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: Array<OrderItemSnapshot & { unit_price_rupees: number; line_total_rupees: number }>;
  subtotal_paise: number;
  subtotal_rupees: number;
  total_paise: number;
  total_rupees: number;
  budget_paise: number | null;
  budget_rupees: number | null;
  over_budget: boolean;
  requires_high_value_confirmation: boolean;
  eta_minutes: number;
  expires_at: string;
  cart_hash: string;
}

export interface OrderSummary {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string;
  items: Array<OrderItemSnapshot & { unit_price_rupees: number; line_total_rupees: number }>;
  subtotal_paise: number;
  subtotal_rupees: number;
  total_paise: number;
  total_rupees: number;
  delivery_address: string;
  eta_minutes: number;
  status: OrderStatus;
  can_cancel: boolean;
  placed_at: string;
  cancelled_at: string | null;
  timeline: TimelineStep[];
  events: OrderEventRecord[];
}