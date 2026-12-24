import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  cartItems,
  carts,
  confirmations,
  dishes,
  restaurants,
  type CartConstraints,
} from "@/db/schema";
import {
  evaluateRestaurantOpen,
  systemClock,
  type Clock,
} from "@/lib/clock";
import { sha256Hex } from "@/lib/crypto";
import { AppError } from "@/lib/errors";
import { computeEtaMinutes } from "@/lib/geo";
import {
  buildEffectivePolicy,
  checkBudgetAndValue,
  checkDishSafety,
  getFishAllergyWarning,
  MAX_CART_ITEM_QUANTITY,
  mergeTightenConstraints,
} from "@/lib/policy";
import type { AuthUser } from "./auth";

export interface CartItemView {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
}

export interface CartView {
  cart_id: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open: boolean;
    is_open_now: boolean;
    open_status_reason?: string;
  } | null;
  items: CartItemView[];
  item_count: number;
  total: number;
  eta_minutes: number | null;
  address: string;
  constraints: CartConstraints;
  warnings: string[];
  requires_extra_confirmation: boolean;
  exceeds_profile_budget: boolean;
  active_confirmation: {
    confirmation_id: string;
    expires_at: string;
    requires_extra_confirmation: boolean;
    awaiting_high_value_confirm: boolean;
    total: number;
  } | null;
}

export function computeCartHash(
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number }>
): string {
  const canonical = items
    .slice()
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}`)
    .join(",");
  return sha256Hex(`${restaurantId}|${canonical}`);
}

export async function getOrCreateCartRow(db: AppDb, userId: string) {
  const existing = await db
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(carts)
    .values({ userId, constraints: {} })
    .onConflictDoNothing({ target: carts.userId })
    .returning();

  if (created) return created;

  const [retry] = await db
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);
  return retry!;
}

export interface AddToCartInput {
  dish_id: string;
  quantity: number;
  mode?: "add" | "set";
  constraints?: CartConstraints;
  replace_cart?: boolean;
}

/**
 * Adds/sets/removes an item in the user's cart with full policy & open-status checks.
 * Invalidates any pending confirmation on every mutation.
 */
export async function addToCart(
  db: AppDb,
  user: AuthUser,
  input: AddToCartInput,
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<CartView> {
  const mode = input.mode ?? "add";
  if (!Number.isInteger(input.quantity)) {
    throw new AppError(
      "INVALID_QUANTITY",
      "Quantity must be a whole integer.",
      400
    );
  }
  if (mode === "add" && (input.quantity < 1 || input.quantity > MAX_CART_ITEM_QUANTITY)) {
    throw new AppError(
      "INVALID_QUANTITY",
      `Quantity must be between 1 and ${MAX_CART_ITEM_QUANTITY}.`,
      400
    );
  }
  if (mode === "set" && (input.quantity < 0 || input.quantity > MAX_CART_ITEM_QUANTITY)) {
    throw new AppError(
      "INVALID_QUANTITY",
      `Quantity must be between 0 and ${MAX_CART_ITEM_QUANTITY} (0 removes the item).`,
      400
    );
  }

  const now = clock.now();

  await db.transaction(async (tx) => {
    const cartRow = await getOrCreateCartRow(tx as unknown as AppDb, user.userId);

    // Handle removal via mode="set", quantity=0
    if (mode === "set" && input.quantity === 0) {
      await tx
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.cartId, cartRow.id),
            eq(cartItems.dishId, input.dish_id.trim())
          )
        );

      const remaining = await tx
        .select({ id: cartItems.id })
        .from(cartItems)
        .where(eq(cartItems.cartId, cartRow.id));

      await tx
        .update(carts)
        .set({
          restaurantId: remaining.length === 0 ? null : cartRow.restaurantId,
          updatedAt: now,
        })
        .where(eq(carts.id, cartRow.id));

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
      return;
    }

    // Fetch dish & restaurant (explicit projection — no description)
    const [dish] = await tx
      .select({
        id: dishes.id,
        restaurantId: dishes.restaurantId,
        name: dishes.name,
        vegType: dishes.vegType,
        jainFriendly: dishes.jainFriendly,
        spiceLevel: dishes.spiceLevel,
        allergens: dishes.allergens,
        price: dishes.price,
        prepMinutes: dishes.prepMinutes,
      })
      .from(dishes)
      .where(eq(dishes.id, input.dish_id.trim()))
      .limit(1);

    if (!dish) {
      throw new AppError(
        "DISH_NOT_FOUND",
        `Dish "${input.dish_id}" was not found.`,
        404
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
      .where(eq(restaurants.id, dish.restaurantId))
      .limit(1);

    if (!restaurant) {
      throw new AppError(
        "RESTAURANT_NOT_FOUND",
        `Restaurant "${dish.restaurantId}" was not found.`,
        404
      );
    }

    // 1. Check open status
    const openStatus = evaluateRestaurantOpen(restaurant, clock, enforceHours);
    if (!openStatus.open) {
      throw new AppError(
        "RESTAURANT_CLOSED",
        openStatus.reason ?? "Restaurant is closed.",
        409,
        { restaurant_id: restaurant.id, open_hours: restaurant.openHours, is_open: restaurant.isOpen }
      );
    }

    // 2. Tighten-only effective policy check
    const mergedConstraints = mergeTightenConstraints(
      cartRow.constraints,
      input.constraints
    );
    const policy = buildEffectivePolicy(
      {
        diet: user.profile.diet,
        allergens: user.profile.allergens,
        defaultBudget: user.profile.defaultBudget,
      },
      mergedConstraints
    );

    const safety = checkDishSafety(dish, restaurant, policy);
    if (!safety.allowed) {
      const primary = safety.violations[0]!;
      throw new AppError(primary.code, primary.message, 422, {
        dish_id: dish.id,
        violations: safety.violations,
      });
    }

    // 3. Single restaurant per cart
    const existingItems = await tx
      .select({
        id: cartItems.id,
        dishId: cartItems.dishId,
        quantity: cartItems.quantity,
      })
      .from(cartItems)
      .where(eq(cartItems.cartId, cartRow.id));

    const conflictRestaurant =
      existingItems.length > 0 &&
      cartRow.restaurantId &&
      cartRow.restaurantId !== restaurant.id;

    if (conflictRestaurant && !input.replace_cart) {
      throw new AppError(
        "CART_RESTAURANT_CONFLICT",
        `Your cart already contains items from restaurant ${cartRow.restaurantId}. Pass replace_cart: true to clear it and switch to "${restaurant.name}" (${restaurant.id}).`,
        409,
        {
          current_restaurant_id: cartRow.restaurantId,
          new_restaurant_id: restaurant.id,
        }
      );
    }

    // Compute new quantity
    let currentQty = 0;
    if (!conflictRestaurant) {
      currentQty =
        existingItems.find((i) => i.dishId === dish.id)?.quantity ?? 0;
    }
    const nextQty = mode === "add" ? currentQty + input.quantity : input.quantity;
    if (nextQty > MAX_CART_ITEM_QUANTITY) {
      throw new AppError(
        "INVALID_QUANTITY",
        `Total quantity for "${dish.name}" cannot exceed ${MAX_CART_ITEM_QUANTITY} (requested ${nextQty}).`,
        400
      );
    }

    // Compute projected cart total & ETA to enforce hard caps
    const projectedItems = conflictRestaurant
      ? [{ dishId: dish.id, quantity: nextQty }]
      : [
          ...existingItems
            .filter((i) => i.dishId !== dish.id)
            .map((i) => ({ dishId: i.dishId, quantity: i.quantity })),
          { dishId: dish.id, quantity: nextQty },
        ];

    const allCartDishes = await tx
      .select({
        id: dishes.id,
        price: dishes.price,
        prepMinutes: dishes.prepMinutes,
      })
      .from(dishes)
      .where(eq(dishes.restaurantId, restaurant.id));

    const dishPriceMap = new Map(allCartDishes.map((d) => [d.id, d]));
    let projectedTotal = 0;
    let maxPrep = 0;
    for (const pi of projectedItems) {
      const info = dishPriceMap.get(pi.dishId);
      if (!info) continue;
      projectedTotal += info.price * pi.quantity;
      if (info.prepMinutes > maxPrep) maxPrep = info.prepMinutes;
    }

    const budgetCheck = checkBudgetAndValue(projectedTotal, policy, {
      enforceHighValueFlag: false,
    });
    if (!budgetCheck.allowed) {
      const primary = budgetCheck.violations[0]!;
      throw new AppError(primary.code, primary.message, 422, {
        projected_total: projectedTotal,
        hard_budget_cap: policy.hardBudgetCap,
      });
    }

    if (policy.maxEtaMinutes !== null) {
      const eta = computeEtaMinutes(
        maxPrep,
        restaurant.lat,
        restaurant.lng,
        user.profile.lat,
        user.profile.lng
      );
      if (eta > policy.maxEtaMinutes) {
        throw new AppError(
          "ETA_EXCEEDED",
          `Estimated delivery time (${eta} min) exceeds your stated cap of ${policy.maxEtaMinutes} min.`,
          422,
          { eta_minutes: eta, max_eta: policy.maxEtaMinutes }
        );
      }
    }

    // Apply mutation
    if (conflictRestaurant && input.replace_cart) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cartRow.id));
    }

    await tx
      .insert(cartItems)
      .values({ cartId: cartRow.id, dishId: dish.id, quantity: nextQty })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { quantity: nextQty },
      });

    await tx
      .update(carts)
      .set({
        restaurantId: restaurant.id,
        constraints: mergedConstraints,
        updatedAt: now,
      })
      .where(eq(carts.id, cartRow.id));

    // Any cart change invalidates pending confirmations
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
  });

  return viewCart(db, user, clock, enforceHours);
}

export async function clearCart(
  db: AppDb,
  user: AuthUser,
  clock: Clock = systemClock
): Promise<CartView> {
  const now = clock.now();
  await db.transaction(async (tx) => {
    const cartRow = await getOrCreateCartRow(tx as unknown as AppDb, user.userId);
    await tx.delete(cartItems).where(eq(cartItems.cartId, cartRow.id));
    await tx
      .update(carts)
      .set({ restaurantId: null, constraints: {}, updatedAt: now })
      .where(eq(carts.id, cartRow.id));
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
  });
  return viewCart(db, user, clock);
}

export async function viewCart(
  db: AppDb,
  user: AuthUser,
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<CartView> {
  const now = clock.now();
  const cartRow = await getOrCreateCartRow(db, user.userId);

  const joinedItems = await db
    .select({
      dishId: dishes.id,
      name: dishes.name,
      unitPrice: dishes.price,
      quantity: cartItems.quantity,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      prepMinutes: dishes.prepMinutes,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.cartId, cartRow.id));

  let restaurantInfo: CartView["restaurant"] = null;
  let etaMinutes: number | null = null;
  const warnings: string[] = [];

  const policy = buildEffectivePolicy(
    {
      diet: user.profile.diet,
      allergens: user.profile.allergens,
      defaultBudget: user.profile.defaultBudget,
    },
    cartRow.constraints
  );

  if (policy.allergens.hasFishAllergy) {
    warnings.push(getFishAllergyWarning());
  }

  let total = 0;
  let itemCount = 0;
  let maxPrep = 0;
  const items: CartItemView[] = joinedItems.map((row) => {
    const lineTotal = row.unitPrice * row.quantity;
    total += lineTotal;
    itemCount += row.quantity;
    if (row.prepMinutes > maxPrep) maxPrep = row.prepMinutes;
    return {
      dish_id: row.dishId,
      name: row.name,
      unit_price: row.unitPrice,
      quantity: row.quantity,
      line_total: lineTotal,
      veg_type: row.vegType,
      jain_friendly: row.jainFriendly,
      spice_level: row.spiceLevel,
      allergens: row.allergens,
      prep_minutes: row.prepMinutes,
    };
  });

  if (cartRow.restaurantId && items.length > 0) {
    const [r] = await db
      .select({
        id: restaurants.id,
        name: restaurants.name,
        city: restaurants.city,
        cuisine: restaurants.cuisine,
        lat: restaurants.lat,
        lng: restaurants.lng,
        rating: restaurants.rating,
        openHours: restaurants.openHours,
        isOpen: restaurants.isOpen,
      })
      .from(restaurants)
      .where(eq(restaurants.id, cartRow.restaurantId))
      .limit(1);

    if (r) {
      const openStatus = evaluateRestaurantOpen(r, clock, enforceHours);
      restaurantInfo = {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        open_hours: r.openHours,
        is_open: r.isOpen,
        is_open_now: openStatus.open,
        ...(openStatus.reason ? { open_status_reason: openStatus.reason } : {}),
      };
      if (!openStatus.open && openStatus.reason) {
        warnings.push(openStatus.reason);
      }
      etaMinutes = computeEtaMinutes(
        maxPrep,
        r.lat,
        r.lng,
        user.profile.lat,
        user.profile.lng
      );
    }
  }

  const budgetCheck = checkBudgetAndValue(total, policy, {
    enforceHighValueFlag: false,
  });
  warnings.push(...budgetCheck.warnings);
  for (const v of budgetCheck.violations) {
    warnings.push(v.message);
  }

  // Check if a valid unexpired confirmation matches the exact current cart state
  let activeConfirmation: CartView["active_confirmation"] = null;
  if (cartRow.restaurantId && items.length > 0) {
    const cartHash = computeCartHash(
      cartRow.restaurantId,
      items.map((i) => ({ dishId: i.dish_id, quantity: i.quantity }))
    );

    const [conf] = await db
      .select()
      .from(confirmations)
      .where(
        and(
          eq(confirmations.cartId, cartRow.id),
          eq(confirmations.userId, user.userId),
          isNull(confirmations.usedAt),
          isNull(confirmations.invalidatedAt),
          gt(confirmations.expiresAt, now)
        )
      )
      .orderBy(desc(confirmations.createdAt))
      .limit(1);

    if (
      conf &&
      conf.cartHash === cartHash &&
      conf.total === total &&
      conf.addressSnapshot === user.profile.addressText
    ) {
      activeConfirmation = {
        confirmation_id: conf.id,
        expires_at: conf.expiresAt.toISOString(),
        requires_extra_confirmation: conf.requiresExtraConfirmation,
        awaiting_high_value_confirm: conf.awaitingHighValueConfirm,
        total: conf.total,
      };
    }
  }

  return {
    cart_id: cartRow.id,
    restaurant: restaurantInfo,
    items,
    item_count: itemCount,
    total,
    eta_minutes: etaMinutes,
    address: user.profile.addressText,
    constraints: cartRow.constraints,
    warnings,
    requires_extra_confirmation: budgetCheck.requiresExtraConfirmation,
    exceeds_profile_budget: budgetCheck.exceedsProfileBudget,
    active_confirmation: activeConfirmation,
  };
}
