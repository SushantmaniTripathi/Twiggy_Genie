import type { McpServer } from '@modelcontextprotocol/server';
import { DomainError, type createDomainService } from '@/lib/domain';
import { getUserIdFromContext } from './auth';
import {
  AddToCartToolInput,
  CartToolOutput,
  GetMenuToolInput,
  GetMenuToolOutput,
  OrderIdToolInput,
  OrderToolOutput,
  PlaceOrderToolInput,
  PreviewOrderToolInput,
  PreviewOrderToolOutput,
  SearchRestaurantsToolInput,
  SearchRestaurantsToolOutput,
  ViewCartToolInput,
} from './schemas';

type DomainService = ReturnType<typeof createDomainService>;

function toSuccess<T>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

function toError(err: unknown) {
  if (err instanceof DomainError) {
    const payload = err.toJSON();
    return {
      isError: true as const,
      content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
      structuredContent: payload,
    };
  }
  const fallback = {
    code: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : 'Unexpected tool error.',
    next_action: 'Retry with valid inputs.',
  };
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: JSON.stringify(fallback) }],
    structuredContent: fallback,
  };
}

export function registerTwiggyTools(server: McpServer, getDomain: () => DomainService) {
  server.registerTool(
    'search_restaurants',
    {
      title: 'Search Restaurants',
      description:
        'Search restaurants in the user city with cuisine, veg/jain, price (INR), rating, ETA, spice, and open filters. Results are paginated (default 10) and exclude untrusted restaurant descriptions.',
      inputSchema: SearchRestaurantsToolInput,
      outputSchema: SearchRestaurantsToolOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const result = await getDomain().searchRestaurants(userId, {
          city: args.city,
          cuisine: args.cuisine,
          query: args.query,
          vegOnly: args.veg_only,
          jainOnly: args.jain_only,
          maxPricePaise: args.max_price !== undefined ? Math.round(args.max_price * 100) : undefined,
          minRating: args.min_rating,
          maxEtaMinutes: args.max_eta_minutes,
          minSpice: args.min_spice,
          openOnly: args.open_only,
          page: args.page,
          pageSize: args.page_size,
        });
        return toSuccess(result);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'get_menu',
    {
      title: 'Get Restaurant Menu',
      description:
        'Get paginated menu dishes for a restaurant ID (e.g. R001). Each dish includes safe_for_user and blocked_code for the current user profile. Untrusted descriptions are omitted.',
      inputSchema: GetMenuToolInput,
      outputSchema: GetMenuToolOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const result = await getDomain().getMenu(userId, {
          restaurantId: args.restaurant_id,
          query: args.query,
          vegOnly: args.veg_only,
          jainOnly: args.jain_only,
          maxPricePaise: args.max_price !== undefined ? Math.round(args.max_price * 100) : undefined,
          minSpice: args.min_spice,
          maxSpice: args.max_spice,
          onlySafeForUser: args.only_safe_for_user,
          page: args.page,
          pageSize: args.page_size,
        });
        return toSuccess(result);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'add_to_cart',
    {
      title: 'Add or Update Cart Item',
      description:
        'Set the exact quantity of a dish in the user cart (quantity 0 removes it). Enforces closed-restaurant, single-restaurant (use replace: true to switch), diet, and allergen guardrails in code.',
      inputSchema: AddToCartToolInput,
      outputSchema: CartToolOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const cart = await getDomain().addToCart(userId, {
          dishId: args.dish_id,
          quantity: args.quantity,
          replace: args.replace,
        });
        return toSuccess(cart);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'view_cart',
    {
      title: 'View Cart',
      description: 'Return the current user cart items, totals, ETA, and any live safety issues if profile or menu changed.',
      inputSchema: ViewCartToolInput,
      outputSchema: CartToolOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (_args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const cart = await getDomain().viewCart(userId);
        return toSuccess(cart);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'preview_order',
    {
      title: 'Preview Order',
      description:
        'Re-check restaurant open status, diet, allergens, budget, and Rs 2,000 high-value threshold. Stores and returns a single-use confirmation_id bound to user, cart hash, and total (expires in 5 minutes).',
      inputSchema: PreviewOrderToolInput,
      outputSchema: PreviewOrderToolOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const preview = await getDomain().previewOrder(userId, {
          budgetPaise: args.budget !== undefined ? Math.round(args.budget * 100) : undefined,
        });
        return toSuccess(preview);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'place_order',
    {
      title: 'Place Order',
      description:
        'Atomically consume a valid, unexpired confirmation_id from preview_order and place the order. Re-checks open status, diet, allergens, cart hash, and confirmHighValue: true for orders above Rs 2,000.',
      inputSchema: PlaceOrderToolInput,
      outputSchema: OrderToolOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const order = await getDomain().placeOrder(userId, {
          confirmationId: args.confirmation_id,
          confirmHighValue: args.confirmHighValue,
        });
        return toSuccess(order);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'track_order',
    {
      title: 'Track Order',
      description: 'Fetch an order belonging to the current user with its derived lifecycle status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED, or CANCELLED) and timeline.',
      inputSchema: OrderIdToolInput,
      outputSchema: OrderToolOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const order = await getDomain().trackOrder(userId, { orderId: args.order_id });
        return toSuccess(order);
      } catch (err) {
        return toError(err);
      }
    },
  );

  server.registerTool(
    'cancel_order',
    {
      title: 'Cancel Order',
      description: 'Cancel an order belonging to the current user. Only allowed while the derived status is PLACED or ACCEPTED.',
      inputSchema: OrderIdToolInput,
      outputSchema: OrderToolOutput,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args, ctx) => {
      try {
        const userId = getUserIdFromContext(ctx);
        const order = await getDomain().cancelOrder(userId, { orderId: args.order_id });
        return toSuccess(order);
      } catch (err) {
        return toError(err);
      }
    },
  );
}