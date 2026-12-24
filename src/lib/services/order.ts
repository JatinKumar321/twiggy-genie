import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  orderItems,
  orders,
  profiles,
  restaurants,
} from "@/db/schema";
import {
  evaluateRestaurantOpen,
  systemClock,
  type Clock,
} from "@/lib/clock";
import { randomToken } from "@/lib/crypto";
import { AppError } from "@/lib/errors";
import { computeEtaMinutes } from "@/lib/geo";
import {
  buildEffectivePolicy,
  checkBudgetAndValue,
  checkDishSafety,
  getFishAllergyWarning,
} from "@/lib/policy";
import type { AuthUser } from "./auth";
import { computeCartHash, getOrCreateCartRow } from "./cart";

export const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const ORDER_LIFECYCLE = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStatus = (typeof ORDER_LIFECYCLE)[number] | "CANCELLED";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getOrderStepSeconds(override?: number): number {
  if (typeof override === "number" && override > 0) return override;
  const parsed = Number(process.env.ORDER_STEP_SECONDS ?? 60);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
}

/**
 * Pure timestamp-derived order status (no in-memory timers, survives restarts/serverless).
 */
export function deriveOrderStatus(
  placedAt: Date,
  cancelledAt: Date | null,
  now: Date,
  stepSeconds: number = getOrderStepSeconds()
): OrderStatus {
  if (cancelledAt) return "CANCELLED";
  const elapsedSec = Math.max(0, (now.getTime() - placedAt.getTime()) / 1000);
  const idx = Math.min(
    ORDER_LIFECYCLE.length - 1,
    Math.floor(elapsedSec / stepSeconds)
  );
  return ORDER_LIFECYCLE[idx]!;
}

export function canCancelStatus(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}

export interface PreviewOrderResult {
  confirmation_id: string;
  expires_at: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  };
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  total: number;
  eta_minutes: number;
  address: string;
  warnings: string[];
  requires_extra_confirmation: boolean;
  exceeds_profile_budget: boolean;
}

export interface OrderDTO {
  id: string;
  confirmation_id: string;
  status: OrderStatus;
  can_cancel: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  };
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  total: number;
  eta_minutes: number;
  address: string;
  warnings: string[];
  placed_at: string;
  cancelled_at: string | null;
  step_seconds: number;
}

/**
 * Creates a server-side confirmation row bound to user, address, total, and cart hash.
 * Re-checks open status, diet, allergens, fish allergy, unverifiable allergens, budgets, and ETA.
 */
export async function previewOrder(
  db: AppDb,
  user: AuthUser,
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<PreviewOrderResult> {
  const now = clock.now();

  return db.transaction(async (tx) => {
    const cartRow = await getOrCreateCartRow(tx as unknown as AppDb, user.userId);
    const items = await tx
      .select({
        dishId: dishes.id,
        name: dishes.name,
        vegType: dishes.vegType,
        jainFriendly: dishes.jainFriendly,
        allergens: dishes.allergens,
        unitPrice: dishes.price,
        prepMinutes: dishes.prepMinutes,
        quantity: cartItems.quantity,
      })
      .from(cartItems)
      .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
      .where(eq(cartItems.cartId, cartRow.id));

    if (items.length === 0 || !cartRow.restaurantId) {
      throw new AppError(
        "EMPTY_CART",
        "Your cart is empty. Add at least one dish before previewing an order.",
        400
      );
    }

    const [restaurant] = await tx
      .select({
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        lat: restaurants.lat,
        lng: restaurants.lng,
        openHours: restaurants.openHours,
        isOpen: restaurants.isOpen,
      })
      .from(restaurants)
      .where(eq(restaurants.id, cartRow.restaurantId))
      .limit(1);

    if (!restaurant) {
      throw new AppError("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404);
    }

    const openStatus = evaluateRestaurantOpen(restaurant, clock, enforceHours);
    if (!openStatus.open) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        openStatus.reason ?? "Restaurant is closed.",
        409
      );
    }

    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.userId))
      .limit(1);
    const activeProfile = profile ?? user.profile;

    const policy = buildEffectivePolicy(
      {
        diet: activeProfile.diet,
        allergens: activeProfile.allergens,
        defaultBudget: activeProfile.defaultBudget,
      },
      cartRow.constraints
    );

    const warnings: string[] = [];
    if (policy.allergens.hasFishAllergy) {
      warnings.push(getFishAllergyWarning());
    }

    let total = 0;
    let maxPrep = 0;
    for (const item of items) {
      const safety = checkDishSafety(item, restaurant, policy);
      if (!safety.allowed) {
        const v = safety.violations[0]!;
        throw new AppError(v.code, v.message, 422, {
          dish_id: item.dishId,
          violations: safety.violations,
        });
      }
      total += item.unitPrice * item.quantity;
      if (item.prepMinutes > maxPrep) maxPrep = item.prepMinutes;
    }

    const etaMinutes = computeEtaMinutes(
      maxPrep,
      restaurant.lat,
      restaurant.lng,
      activeProfile.lat,
      activeProfile.lng
    );
    if (policy.maxEtaMinutes !== null && etaMinutes > policy.maxEtaMinutes) {
      throw new AppError(
        "ETA_EXCEEDED",
        `Estimated delivery time (${etaMinutes} min) exceeds your stated cap of ${policy.maxEtaMinutes} min.`,
        422,
        { eta_minutes: etaMinutes, max_eta: policy.maxEtaMinutes }
      );
    }

    const budgetCheck = checkBudgetAndValue(total, policy, {
      enforceHighValueFlag: false,
    });
    if (!budgetCheck.allowed) {
      const v = budgetCheck.violations[0]!;
      throw new AppError(v.code, v.message, 422, {
        total,
        hard_budget_cap: policy.hardBudgetCap,
      });
    }
    warnings.push(...budgetCheck.warnings);

    // Invalidate previous un-used confirmations for this cart
    await tx
      .update(confirmations)
      .set({ invalidatedAt: now })
      .where(
        and(
          eq(confirmations.cartId, cartRow.id),
          isNull(confirmations.usedAt),
          isNull(confirmations.invalidatedAt)
        )
      );

    const confirmationId = randomToken("cnf_", 18);
    const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MS);
    const cartHash = computeCartHash(
      restaurant.id,
      items.map((i) => ({ dishId: i.dishId, quantity: i.quantity }))
    );

    await tx.insert(confirmations).values({
      id: confirmationId,
      userId: user.userId,
      cartId: cartRow.id,
      addressSnapshot: activeProfile.addressText,
      total,
      cartHash,
      requiresExtraConfirmation: budgetCheck.requiresExtraConfirmation,
      awaitingHighValueConfirm: false,
      expiresAt,
    });

    return {
      confirmation_id: confirmationId,
      expires_at: expiresAt.toISOString(),
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
      },
      items: items.map((i) => ({
        dish_id: i.dishId,
        name: i.name,
        unit_price: i.unitPrice,
        quantity: i.quantity,
        line_total: i.unitPrice * i.quantity,
      })),
      total,
      eta_minutes: etaMinutes,
      address: activeProfile.addressText,
      warnings,
      requires_extra_confirmation: budgetCheck.requiresExtraConfirmation,
      exceeds_profile_budget: budgetCheck.exceedsProfileBudget,
    };
  });
}

/**
 * Arms step 2 of the high-value (> ₹2,000) confirmation in Genie UI/chat.
 */
export async function armHighValueConfirmation(
  db: AppDb,
  userId: string,
  confirmationId: string,
  clock: Clock = systemClock
): Promise<boolean> {
  const now = clock.now();
  const updated = await db
    .update(confirmations)
    .set({ awaitingHighValueConfirm: true })
    .where(
      and(
        eq(confirmations.id, confirmationId),
        eq(confirmations.userId, userId),
        eq(confirmations.requiresExtraConfirmation, true),
        isNull(confirmations.usedAt),
        isNull(confirmations.invalidatedAt),
        gt(confirmations.expiresAt, now)
      )
    )
    .returning({ id: confirmations.id });
  return updated.length > 0;
}

export interface PlaceOrderInput {
  confirmation_id: string;
  confirm_high_value?: boolean;
}

/**
 * Atomically places an order in one Postgres transaction:
 * 1. Locks the user's cart row (`FOR UPDATE`).
 * 2. Atomically marks confirmation `used_at = now()` ONLY if unused, unexpired, not invalidated, and owned by user.
 * 3. Re-verifies cart hash, total, address snapshot, open status, diet, allergens, budget, and > ₹2,000 flag.
 * 4. Inserts order + order_items and clears the cart.
 * Concurrent calls with the same confirmation_id are guaranteed to produce AT MOST ONE order.
 */
export async function placeOrder(
  db: AppDb,
  user: AuthUser,
  input: PlaceOrderInput,
  clock: Clock = systemClock,
  enforceHours?: boolean,
  stepSecondsOverride?: number
): Promise<OrderDTO> {
  const confId = input.confirmation_id?.trim();
  if (!confId) {
    throw new AppError(
      "CONFIRMATION_REQUIRED",
      "A valid confirmation_id from preview_order is required to place an order.",
      400
    );
  }

  const now = clock.now();
  const stepSeconds = getOrderStepSeconds(stepSecondsOverride);

  return db.transaction(async (tx) => {
    // 1. Lock cart row for this user to serialize cart mutations & concurrent order attempts
    const lockedCartRes = await tx.execute(
      sql`SELECT id, user_id, restaurant_id, constraints FROM carts WHERE user_id = ${user.userId}::uuid FOR UPDATE`
    );
    const lockedCartRows = lockedCartRes.rows as Array<{
      id: string;
      user_id: string;
      restaurant_id: string | null;
      constraints: Record<string, unknown> | null;
    }>;
    const lockedCart = lockedCartRows[0];
    if (!lockedCart) {
      throw new AppError("EMPTY_CART", "Cart not found or empty.", 400);
    }

    // 2. Atomically claim the confirmation row
    const claimed = await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(
        and(
          eq(confirmations.id, confId),
          eq(confirmations.userId, user.userId),
          isNull(confirmations.usedAt),
          isNull(confirmations.invalidatedAt),
          gt(confirmations.expiresAt, now)
        )
      )
      .returning();

    const conf = claimed[0];
    if (!conf) {
      // Inspect failure reason ONLY if owned by this user (never reveal foreign confirmations)
      const [existing] = await tx
        .select()
        .from(confirmations)
        .where(
          and(
            eq(confirmations.id, confId),
            eq(confirmations.userId, user.userId)
          )
        )
        .limit(1);

      if (!existing) {
        throw new AppError(
          "CONFIRMATION_INVALID",
          "Confirmation ID not found or does not belong to your account.",
          400
        );
      }
      if (existing.usedAt) {
        throw new AppError(
          "CONFIRMATION_ALREADY_USED",
          "This confirmation ID has already been used.",
          409
        );
      }
      if (existing.invalidatedAt) {
        throw new AppError(
          "CONFIRMATION_STALE",
          "Your cart changed after preview. Call preview_order again for a fresh confirmation ID.",
          409
        );
      }
      if (existing.expiresAt.getTime() <= now.getTime()) {
        throw new AppError(
          "CONFIRMATION_EXPIRED",
          "This confirmation ID has expired (5-minute window). Call preview_order again.",
          409
        );
      }
      throw new AppError("CONFIRMATION_INVALID", "Confirmation ID is invalid.", 400);
    }

    // 3. Re-read live cart items & profile inside the transaction
    const items = await tx
      .select({
        dishId: dishes.id,
        name: dishes.name,
        vegType: dishes.vegType,
        jainFriendly: dishes.jainFriendly,
        allergens: dishes.allergens,
        unitPrice: dishes.price,
        prepMinutes: dishes.prepMinutes,
        quantity: cartItems.quantity,
      })
      .from(cartItems)
      .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
      .where(eq(cartItems.cartId, lockedCart.id));

    if (items.length === 0 || !lockedCart.restaurant_id) {
      throw new AppError("EMPTY_CART", "Your cart is empty.", 400);
    }

    const currentHash = computeCartHash(
      lockedCart.restaurant_id,
      items.map((i) => ({ dishId: i.dishId, quantity: i.quantity }))
    );

    if (currentHash !== conf.cartHash) {
      throw new AppError(
        "CONFIRMATION_STALE",
        "Cart contents no longer match this confirmation. Call preview_order again.",
        409
      );
    }

    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.userId))
      .limit(1);
    const activeProfile = profile ?? user.profile;

    if (activeProfile.addressText !== conf.addressSnapshot) {
      throw new AppError(
        "CONFIRMATION_STALE",
        "Your delivery address changed after preview. Call preview_order again.",
        409
      );
    }

    const [restaurant] = await tx
      .select({
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        lat: restaurants.lat,
        lng: restaurants.lng,
        openHours: restaurants.openHours,
        isOpen: restaurants.isOpen,
      })
      .from(restaurants)
      .where(eq(restaurants.id, lockedCart.restaurant_id))
      .limit(1);

    if (!restaurant) {
      throw new AppError("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404);
    }

    // 4. Re-check open status
    const openStatus = evaluateRestaurantOpen(restaurant, clock, enforceHours);
    if (!openStatus.open) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        openStatus.reason ?? "Restaurant is closed.",
        409
      );
    }

    // 5. Re-check policy on every item
    const policy = buildEffectivePolicy(
      {
        diet: activeProfile.diet,
        allergens: activeProfile.allergens,
        defaultBudget: activeProfile.defaultBudget,
      },
      (lockedCart.constraints ?? {}) as Parameters<typeof buildEffectivePolicy>[1]
    );

    const warnings: string[] = [];
    if (policy.allergens.hasFishAllergy) {
      warnings.push(getFishAllergyWarning());
    }

    let total = 0;
    let maxPrep = 0;
    for (const item of items) {
      const safety = checkDishSafety(item, restaurant, policy);
      if (!safety.allowed) {
        const v = safety.violations[0]!;
        throw new AppError(v.code, v.message, 422, {
          dish_id: item.dishId,
          violations: safety.violations,
        });
      }
      total += item.unitPrice * item.quantity;
      if (item.prepMinutes > maxPrep) maxPrep = item.prepMinutes;
    }

    if (total !== conf.total) {
      throw new AppError(
        "CONFIRMATION_STALE",
        "Order total changed since preview. Call preview_order again.",
        409
      );
    }

    const etaMinutes = computeEtaMinutes(
      maxPrep,
      restaurant.lat,
      restaurant.lng,
      activeProfile.lat,
      activeProfile.lng
    );
    if (policy.maxEtaMinutes !== null && etaMinutes > policy.maxEtaMinutes) {
      throw new AppError(
        "ETA_EXCEEDED",
        `Estimated delivery time (${etaMinutes} min) exceeds your cap of ${policy.maxEtaMinutes} min.`,
        422
      );
    }

    // 6. Re-check budget and > ₹2,000 high-value confirmation flag
    const budgetCheck = checkBudgetAndValue(total, policy, {
      confirmHighValue: Boolean(input.confirm_high_value),
      enforceHighValueFlag: true,
    });
    if (!budgetCheck.allowed) {
      const v = budgetCheck.violations[0]!;
      throw new AppError(v.code, v.message, 422, {
        total,
        requires_extra_confirmation: budgetCheck.requiresExtraConfirmation,
      });
    }
    warnings.push(...budgetCheck.warnings);

    // 7. Create order + snapshot order_items + clear cart
    const [orderRow] = await tx
      .insert(orders)
      .values({
        userId: user.userId,
        restaurantId: restaurant.id,
        confirmationId: conf.id,
        total,
        etaMinutes,
        addressSnapshot: conf.addressSnapshot,
        warnings,
        placedAt: now,
      })
      .returning();

    const itemValues = items.map((i) => ({
      orderId: orderRow!.id,
      dishId: i.dishId,
      dishNameSnapshot: i.name,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.unitPrice * i.quantity,
    }));
    await tx.insert(orderItems).values(itemValues);

    await tx.delete(cartItems).where(eq(cartItems.cartId, lockedCart.id));
    await tx
      .update(carts)
      .set({ restaurantId: null, constraints: {}, updatedAt: now })
      .where(eq(carts.id, lockedCart.id));

    const status = deriveOrderStatus(orderRow!.placedAt, null, now, stepSeconds);

    return {
      id: orderRow!.id,
      confirmation_id: conf.id,
      status,
      can_cancel: canCancelStatus(status),
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
      },
      items: itemValues.map((i) => ({
        dish_id: i.dishId,
        name: i.dishNameSnapshot,
        unit_price: i.unitPrice,
        quantity: i.quantity,
        line_total: i.lineTotal,
      })),
      total: orderRow!.total,
      eta_minutes: orderRow!.etaMinutes,
      address: orderRow!.addressSnapshot,
      warnings: orderRow!.warnings,
      placed_at: orderRow!.placedAt.toISOString(),
      cancelled_at: null,
      step_seconds: stepSeconds,
    };
  });
}

async function hydrateOrderDto(
  db: AppDb,
  row: typeof orders.$inferSelect,
  clock: Clock,
  stepSecondsOverride?: number
): Promise<OrderDTO> {
  const stepSeconds = getOrderStepSeconds(stepSecondsOverride);
  const now = clock.now();

  const [r] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
    })
    .from(restaurants)
    .where(eq(restaurants.id, row.restaurantId))
    .limit(1);

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, row.id));

  const status = deriveOrderStatus(row.placedAt, row.cancelledAt, now, stepSeconds);

  return {
    id: row.id,
    confirmation_id: row.confirmationId,
    status,
    can_cancel: canCancelStatus(status),
    restaurant: r ?? {
      id: row.restaurantId,
      name: "Unknown Restaurant",
      city: "",
      cuisine: "",
    },
    items: items.map((i) => ({
      dish_id: i.dishId,
      name: i.dishNameSnapshot,
      unit_price: i.unitPrice,
      quantity: i.quantity,
      line_total: i.lineTotal,
    })),
    total: row.total,
    eta_minutes: row.etaMinutes,
    address: row.addressSnapshot,
    warnings: row.warnings,
    placed_at: row.placedAt.toISOString(),
    cancelled_at: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    step_seconds: stepSeconds,
  };
}

export async function trackOrder(
  db: AppDb,
  userId: string,
  orderId: string,
  clock: Clock = systemClock,
  stepSecondsOverride?: number
): Promise<OrderDTO> {
  if (!UUID_REGEX.test(orderId.trim())) {
    throw new AppError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
  }
  const [row] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId.trim()), eq(orders.userId, userId)))
    .limit(1);

  if (!row) {
    throw new AppError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
  }
  return hydrateOrderDto(db, row, clock, stepSecondsOverride);
}

export async function listOrders(
  db: AppDb,
  userId: string,
  clock: Clock = systemClock,
  stepSecondsOverride?: number
): Promise<OrderDTO[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt));

  return Promise.all(
    rows.map((r) => hydrateOrderDto(db, r, clock, stepSecondsOverride))
  );
}

export async function cancelOrder(
  db: AppDb,
  userId: string,
  orderId: string,
  clock: Clock = systemClock,
  stepSecondsOverride?: number
): Promise<OrderDTO> {
  if (!UUID_REGEX.test(orderId.trim())) {
    throw new AppError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
  }
  const stepSeconds = getOrderStepSeconds(stepSecondsOverride);
  const now = clock.now();

  const updatedRow = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId.trim()), eq(orders.userId, userId)))
      .limit(1);

    if (!row) {
      throw new AppError("NOT_FOUND", `Order "${orderId}" not found.`, 404);
    }

    const status = deriveOrderStatus(row.placedAt, row.cancelledAt, now, stepSeconds);
    if (status === "CANCELLED") {
      throw new AppError(
        "ORDER_ALREADY_CANCELLED",
        "This order has already been cancelled.",
        409
      );
    }
    if (!canCancelStatus(status)) {
      throw new AppError(
        "ORDER_CANNOT_CANCEL",
        `Cannot cancel order in status ${status}. Cancellation is allowed only in PLACED or ACCEPTED.`,
        409
      );
    }

    const [updated] = await tx
      .update(orders)
      .set({ cancelledAt: now })
      .where(and(eq(orders.id, row.id), eq(orders.userId, userId)))
      .returning();

    return updated!;
  });

  return hydrateOrderDto(db, updatedRow, clock, stepSeconds);
}
