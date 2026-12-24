import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppDb } from "@/db";
import type { Clock } from "@/lib/clock";
import { systemClock } from "@/lib/clock";
import { isAppError } from "@/lib/errors";
import type { AuthUser } from "@/lib/services/auth";
import { addToCart, viewCart } from "@/lib/services/cart";
import { getMenu, searchRestaurants } from "@/lib/services/catalog";
import {
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
} from "@/lib/services/order";
import { DietSchema } from "@/lib/validation";

const DishSummarySchema = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  eta_minutes: z.number(),
});

const RestaurantSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  is_open_now: z.boolean(),
  open_status_reason: z.string().optional(),
  price_band: z.number(),
  travel_minutes: z.number(),
  min_eta_minutes: z.number().nullable(),
  matching_dish_count: z.number(),
  sample_dishes: z.array(DishSummarySchema),
});

const CartItemSchema = z.object({
  dish_id: z.string(),
  name: z.string(),
  unit_price: z.number(),
  quantity: z.number(),
  line_total: z.number(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  prep_minutes: z.number(),
});

const CartViewOutputSchema = z.object({
  cart_id: z.string(),
  restaurant: z
    .object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      cuisine: z.string(),
      rating: z.number(),
      open_hours: z.string(),
      is_open: z.boolean(),
      is_open_now: z.boolean(),
      open_status_reason: z.string().optional(),
    })
    .nullable(),
  items: z.array(CartItemSchema),
  item_count: z.number(),
  total: z.number(),
  eta_minutes: z.number().nullable(),
  address: z.string(),
  constraints: z.record(z.string(), z.unknown()),
  warnings: z.array(z.string()),
  requires_extra_confirmation: z.boolean(),
  exceeds_profile_budget: z.boolean(),
  active_confirmation: z
    .object({
      confirmation_id: z.string(),
      expires_at: z.string(),
      requires_extra_confirmation: z.boolean(),
      awaiting_high_value_confirm: z.boolean(),
      total: z.number(),
    })
    .nullable(),
});

const OrderOutputSchema = z.object({
  id: z.string(),
  confirmation_id: z.string(),
  status: z.enum([
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
  can_cancel: z.boolean(),
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
  }),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      unit_price: z.number(),
      quantity: z.number(),
      line_total: z.number(),
    })
  ),
  total: z.number(),
  eta_minutes: z.number(),
  address: z.string(),
  warnings: z.array(z.string()),
  placed_at: z.string(),
  cancelled_at: z.string().nullable(),
  step_seconds: z.number(),
});

function okResult<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function errResult(err: unknown) {
  if (isAppError(err)) {
    const payload = {
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    };
    return {
      isError: true,
      content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    };
  }
  const message =
    err instanceof Error ? err.message : "Unexpected tool execution error.";
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ code: "INTERNAL_ERROR", message }),
      },
    ],
  };
}

export interface CreateMcpServerOptions {
  db: AppDb;
  user: AuthUser;
  clock?: Clock;
  enforceHours?: boolean;
  stepSeconds?: number;
}

/**
 * Builds a fresh stateless MCP server scoped strictly to one authenticated user.
 * Exposes EXACTLY 8 tools. Restaurant descriptions are NEVER returned.
 * No tool exists to modify the delivery address.
 */
export function createTwiggyMcpServer(options: CreateMcpServerOptions): McpServer {
  const { db, user, clock = systemClock, enforceHours, stepSeconds } = options;

  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0",
  });

  // 1. search_restaurants
  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",
      description:
        "Search restaurants and matching dishes in the user's city (or a specified city). Automatically enforces the user's diet, allergen restrictions, and active cart constraints. Never exposes untrusted restaurant descriptions.",
      inputSchema: {
        city: z
          .string()
          .optional()
          .describe("City to search (defaults to user profile city)."),
        cuisine: z
          .string()
          .optional()
          .describe("Cuisine filter, e.g. South Indian, Chinese, Biryani, Desserts."),
        dish_text: z
          .string()
          .optional()
          .describe("Substring filter on dish name, e.g. paneer, biryani, fried rice."),
        query: z
          .string()
          .optional()
          .describe("General search matching restaurant name, cuisine, or dish name."),
        veg: z
          .boolean()
          .optional()
          .describe("If true, restricts results to vegetarian dishes only (tighten-only)."),
        max_price: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Maximum dish price in integer rupees."),
        min_rating: z
          .number()
          .min(1)
          .max(5)
          .optional()
          .describe("Minimum restaurant rating (1.0 to 5.0)."),
        max_eta: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Maximum estimated delivery time in minutes."),
        open_only: z
          .boolean()
          .optional()
          .describe("Defaults to true. Set false to include closed restaurants in results."),
        min_spice: z
          .number()
          .int()
          .min(1)
          .max(5)
          .optional()
          .describe("Minimum dish spice level (1=mild, 5=very spicy)."),
        max_spice: z
          .number()
          .int()
          .min(1)
          .max(5)
          .optional()
          .describe("Maximum dish spice level (1=mild, 5=very spicy)."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(30)
          .optional()
          .describe("Maximum number of restaurants to return (default 10)."),
      },
      outputSchema: {
        city: z.string(),
        restaurants: z.array(RestaurantSummarySchema),
        total_restaurants: z.number(),
        total_hidden_dishes: z.number(),
        applied_policy: z.object({
          diet: z.string(),
          allergens: z.array(z.string()),
          fish_allergy: z.boolean(),
          unverifiable_allergens: z.array(z.string()),
          hard_budget_cap: z.number().nullable(),
          profile_budget: z.number().nullable(),
        }),
        warnings: z.array(z.string()),
        message: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const result = await searchRestaurants(db, user, args, clock, enforceHours);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 2. get_menu
  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description:
        "Fetch a restaurant's menu filtered by the user's diet and allergen restrictions. Reports how many dishes were hidden and why. Never exposes untrusted restaurant descriptions.",
      inputSchema: {
        restaurant_id: z
          .string()
          .min(1)
          .describe("Dataset restaurant ID, e.g. R001."),
        dish_text: z.string().optional().describe("Optional dish name substring filter."),
        veg: z.boolean().optional().describe("Restrict to veg dishes only (tighten-only)."),
        max_price: z.number().int().positive().optional().describe("Maximum dish price in rupees."),
        max_eta: z.number().int().positive().optional().describe("Maximum ETA in minutes."),
        min_spice: z.number().int().min(1).max(5).optional().describe("Minimum spice level (1-5)."),
        max_spice: z.number().int().min(1).max(5).optional().describe("Maximum spice level (1-5)."),
      },
      outputSchema: {
        restaurant: z.object({
          id: z.string(),
          name: z.string(),
          city: z.string(),
          cuisine: z.string(),
          rating: z.number(),
          open_hours: z.string(),
          is_open: z.boolean(),
          is_open_now: z.boolean(),
          open_status_reason: z.string().optional(),
          price_band: z.number(),
          travel_minutes: z.number(),
        }),
        dishes: z.array(DishSummarySchema),
        total_dishes: z.number(),
        hidden_count: z.number(),
        hidden_reasons: z.record(z.string(), z.number()),
        applied_policy: z.object({
          diet: z.string(),
          allergens: z.array(z.string()),
          fish_allergy: z.boolean(),
          unverifiable_allergens: z.array(z.string()),
        }),
        warnings: z.array(z.string()),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ restaurant_id, ...filters }) => {
      try {
        const result = await getMenu(db, user, restaurant_id, filters, clock, enforceHours);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 3. add_to_cart
  server.registerTool(
    "add_to_cart",
    {
      title: "Add or Update Cart Item",
      description:
        "Add, update, or remove a dish in the user's cart. Uses mode='add' to increment or mode='set' to set exact quantity (0 removes the item). Enforces open hours, single-restaurant cart rule (unless replace_cart=true), diet, allergens, fish allergy, unverifiable allergens, and hard budget/ETA caps.",
      inputSchema: {
        dish_id: z.string().min(1).describe("Dataset dish ID, e.g. D0001."),
        quantity: z
          .number()
          .int()
          .min(0)
          .max(50)
          .describe("Quantity (1..50 for mode='add'; 0..50 for mode='set', 0 removes)."),
        mode: z
          .enum(["add", "set"])
          .optional()
          .describe("Defaults to 'add'. Use 'set' for 'make it two' or removing with 0."),
        replace_cart: z
          .boolean()
          .optional()
          .describe("If true, clears existing cart items when switching restaurants."),
        constraints: z
          .object({
            diet: DietSchema.optional(),
            allergens: z.array(z.string().min(1)).optional(),
            max_total: z.number().int().positive().optional(),
            max_eta: z.number().int().positive().optional(),
            min_spice: z.number().int().min(1).max(5).optional(),
            max_spice: z.number().int().min(1).max(5).optional(),
            budget_warning_accepted: z.boolean().optional(),
          })
          .optional()
          .describe("Optional tighten-only session constraints stated by the user in chat."),
      },
      outputSchema: CartViewOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await addToCart(db, user, args, clock, enforceHours);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 4. view_cart
  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description:
        "View the authenticated user's current cart with server-computed integer rupee totals, ETA, active constraints, warnings, and any valid pending confirmation ID.",
      inputSchema: {},
      outputSchema: CartViewOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const result = await viewCart(db, user, clock, enforceHours);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 5. preview_order
  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description:
        "Validate the cart against all guardrails and open status, compute final payable total and ETA, and issue a single-use 5-minute confirmation_id bound to user, address, total, and cart contents. Always call this and show the preview before placing an order.",
      inputSchema: {},
      outputSchema: {
        confirmation_id: z.string(),
        expires_at: z.string(),
        restaurant: z.object({
          id: z.string(),
          name: z.string(),
          city: z.string(),
          cuisine: z.string(),
        }),
        items: z.array(
          z.object({
            dish_id: z.string(),
            name: z.string(),
            unit_price: z.number(),
            quantity: z.number(),
            line_total: z.number(),
          })
        ),
        total: z.number(),
        eta_minutes: z.number(),
        address: z.string(),
        warnings: z.array(z.string()),
        requires_extra_confirmation: z.boolean(),
        exceeds_profile_budget: z.boolean(),
      },
    },
    async () => {
      try {
        const result = await previewOrder(db, user, clock, enforceHours);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 6. place_order
  server.registerTool(
    "place_order",
    {
      title: "Place Order",
      description:
        "Place an order atomically using a valid, unexpired, single-use confirmation_id returned by preview_order. Orders strictly above ₹2,000 require confirm_high_value: true after a separate extra confirmation.",
      inputSchema: {
        confirmation_id: z
          .string()
          .min(1)
          .describe("Single-use confirmation ID obtained from preview_order."),
        confirm_high_value: z
          .boolean()
          .optional()
          .describe("Must be true when order total is strictly above ₹2,000."),
      },
      outputSchema: OrderOutputSchema.shape,
    },
    async (args) => {
      try {
        const result = await placeOrder(
          db,
          user,
          args,
          clock,
          enforceHours,
          stepSeconds
        );
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 7. track_order
  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description:
        "Get the current lifecycle status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED, or CANCELLED) and details of an order belonging to the authenticated user.",
      inputSchema: {
        order_id: z.string().min(1).describe("Order UUID returned by place_order."),
      },
      outputSchema: OrderOutputSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async ({ order_id }) => {
      try {
        const result = await trackOrder(db, user.userId, order_id, clock, stepSeconds);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  // 8. cancel_order
  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description:
        "Cancel an order belonging to the authenticated user. Allowed only while status is PLACED or ACCEPTED.",
      inputSchema: {
        order_id: z.string().min(1).describe("Order UUID to cancel."),
      },
      outputSchema: OrderOutputSchema.shape,
    },
    async ({ order_id }) => {
      try {
        const result = await cancelOrder(db, user.userId, order_id, clock, stepSeconds);
        return okResult(result as unknown as Record<string, unknown>);
      } catch (err) {
        return errResult(err);
      }
    }
  );

  return server;
}

export const MCP_TOOL_NAMES = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;
