import { z } from 'zod';
import { CitySchema, ORDER_STATUS_SEQUENCE, VegTypeSchema } from '@/lib/domain';

const OrderStatusSchema = z.enum([...ORDER_STATUS_SEQUENCE, 'CANCELLED']);

export const SearchRestaurantsToolInput = z.object({
  city: CitySchema.optional().describe('City to search. Defaults to user profile city.'),
  cuisine: z.string().trim().min(1).max(60).optional().describe('Cuisine filter, e.g. South Indian, Chinese, Biryani.'),
  query: z.string().trim().min(1).max(80).optional().describe('Keyword matching restaurant name, cuisine, or dish name.'),
  veg_only: z.boolean().optional().describe('Only include restaurants with matching vegetarian dishes.'),
  jain_only: z.boolean().optional().describe('Only include restaurants with Jain-friendly dishes.'),
  max_price: z.number().positive().max(10000).optional().describe('Maximum dish price in INR rupees.'),
  min_rating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0 to 5).'),
  max_eta_minutes: z.number().int().positive().max(180).optional().describe('Maximum delivery ETA in minutes.'),
  min_spice: z.number().int().min(0).max(5).optional().describe('Minimum dish spice level (0 to 5).'),
  open_only: z.boolean().optional().describe('Set true to exclude closed restaurants.'),
  page: z.number().int().min(1).default(1).describe('Page number (default 1).'),
  page_size: z.number().int().min(1).max(25).default(10).describe('Results per page (default 10, max 25).'),
});

export const SearchRestaurantsToolOutput = z.object({
  city: CitySchema,
  page: z.number().int(),
  page_size: z.number().int(),
  total: z.number().int(),
  has_more: z.boolean(),
  restaurants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      city: CitySchema,
      cuisine: z.string(),
      rating: z.number(),
      price_band: z.number().int(),
      is_open: z.boolean(),
      open_hours: z.string(),
      distance_km: z.number(),
      eta_minutes: z.number().int(),
      matching_safe_dishes: z.number().int(),
    }),
  ),
});

export const GetMenuToolInput = z.object({
  restaurant_id: z.string().trim().min(1).max(20).describe('Restaurant ID from search_restaurants (e.g. R001).'),
  query: z.string().trim().min(1).max(80).optional().describe('Filter dishes by name keyword.'),
  veg_only: z.boolean().optional().describe('Only show veg dishes.'),
  jain_only: z.boolean().optional().describe('Only show Jain-friendly dishes.'),
  max_price: z.number().positive().max(10000).optional().describe('Maximum dish price in INR rupees.'),
  min_spice: z.number().int().min(0).max(5).optional().describe('Minimum spice level (0 to 5).'),
  max_spice: z.number().int().min(0).max(5).optional().describe('Maximum spice level (0 to 5).'),
  only_safe_for_user: z.boolean().optional().describe('When true, hides dishes blocked by profile diet or allergens.'),
  page: z.number().int().min(1).default(1).describe('Page number (default 1).'),
  page_size: z.number().int().min(1).max(25).default(10).describe('Items per page (default 10, max 25).'),
});

export const GetMenuToolOutput = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: CitySchema,
    cuisine: z.string(),
    rating: z.number(),
    is_open: z.boolean(),
    open_hours: z.string(),
    distance_km: z.number(),
    eta_minutes: z.number().int(),
  }),
  page: z.number().int(),
  page_size: z.number().int(),
  total: z.number().int(),
  has_more: z.boolean(),
  dishes: z.array(
    z.object({
      id: z.string(),
      restaurant_id: z.string(),
      name: z.string(),
      veg_type: VegTypeSchema.nullable(),
      jain_friendly: z.boolean().nullable(),
      spice_level: z.number().int(),
      allergens: z.array(z.string()).nullable(),
      price_paise: z.number().int(),
      price_rupees: z.number(),
      prep_minutes: z.number().int(),
      eta_minutes: z.number().int(),
      rating: z.number(),
      safe_for_user: z.boolean(),
      blocked_code: z.enum(['ALLERGEN_BLOCKED', 'DIET_BLOCKED']).nullable(),
      blocked_reason: z.string().nullable(),
    }),
  ),
});

export const AddToCartToolInput = z.object({
  dish_id: z.string().trim().min(1).max(20).describe('Dish ID from get_menu (e.g. D0001).'),
  quantity: z.number().int().min(0).max(50).describe('Target quantity for this dish. Pass 0 to remove it.'),
  replace: z.boolean().optional().describe('Pass true to clear the cart when switching restaurants.'),
});

export const CartToolOutput = z.object({
  restaurant: z
    .object({
      id: z.string(),
      name: z.string(),
      city: CitySchema,
      cuisine: z.string(),
      is_open: z.boolean(),
      open_hours: z.string(),
      eta_minutes: z.number().int(),
    })
    .nullable(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unit_price_paise: z.number().int(),
      unit_price_rupees: z.number(),
      line_total_paise: z.number().int(),
      line_total_rupees: z.number(),
      veg_type: VegTypeSchema.nullable(),
      jain_friendly: z.boolean().nullable(),
      spice_level: z.number().int(),
      safe_for_user: z.boolean(),
      blocked_code: z.enum(['ALLERGEN_BLOCKED', 'DIET_BLOCKED']).nullable(),
      blocked_reason: z.string().nullable(),
    }),
  ),
  item_count: z.number().int(),
  subtotal_paise: z.number().int(),
  subtotal_rupees: z.number(),
  total_paise: z.number().int(),
  total_rupees: z.number(),
  safety_issues: z.array(
    z.object({
      dish_id: z.string(),
      code: z.string(),
      message: z.string(),
    }),
  ),
});

export const ViewCartToolInput = z.object({});

export const PreviewOrderToolInput = z.object({
  budget: z.number().positive().max(1000000).optional().describe('Optional budget override in INR rupees for this order.'),
});

export const PreviewOrderToolOutput = z.object({
  confirmation_id: z.string(),
  restaurant_id: z.string(),
  restaurant_name: z.string(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unit_price_paise: z.number().int(),
      unit_price_rupees: z.number(),
      line_total_paise: z.number().int(),
      line_total_rupees: z.number(),
    }),
  ),
  subtotal_paise: z.number().int(),
  subtotal_rupees: z.number(),
  total_paise: z.number().int(),
  total_rupees: z.number(),
  budget_paise: z.number().int().nullable(),
  budget_rupees: z.number().nullable(),
  over_budget: z.boolean(),
  requires_high_value_confirmation: z.boolean(),
  eta_minutes: z.number().int(),
  expires_at: z.string(),
  cart_hash: z.string(),
});

export const PlaceOrderToolInput = z.object({
  confirmation_id: z.string().trim().max(200).describe('Unexpired confirmation_id returned by preview_order.'),
  confirmHighValue: z.boolean().optional().describe('Required true when order total is above Rs 2,000 after explicit user confirmation.'),
});

export const OrderToolOutput = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  restaurant_name: z.string(),
  confirmation_id: z.string(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unit_price_paise: z.number().int(),
      unit_price_rupees: z.number(),
      line_total_paise: z.number().int(),
      line_total_rupees: z.number(),
    }),
  ),
  subtotal_paise: z.number().int(),
  subtotal_rupees: z.number(),
  total_paise: z.number().int(),
  total_rupees: z.number(),
  delivery_address: z.string(),
  eta_minutes: z.number().int(),
  status: OrderStatusSchema,
  can_cancel: z.boolean(),
  placed_at: z.string(),
  cancelled_at: z.string().nullable(),
  timeline: z.array(
    z.object({
      status: z.enum(ORDER_STATUS_SEQUENCE),
      reached: z.boolean(),
      reached_at: z.string(),
    }),
  ),
  events: z.array(
    z.object({
      id: z.string(),
      order_id: z.string(),
      status: OrderStatusSchema,
      note: z.string(),
      created_at: z.string(),
    }),
  ),
});

export const OrderIdToolInput = z.object({
  order_id: z.string().uuid().describe('Order UUID returned by place_order.'),
});