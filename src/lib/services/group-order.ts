import { and, desc, eq } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  dishes,
  groupOrderItems,
  groupOrders,
  restaurants,
} from "@/db/schema";
import { evaluateRestaurantOpen, systemClock, type Clock } from "@/lib/clock";
import { randomToken } from "@/lib/crypto";
import { AppError } from "@/lib/errors";
import { MAX_CART_ITEM_QUANTITY } from "@/lib/policy";
import type { AuthUser } from "./auth";
import { addToCart, type CartView } from "./cart";

export interface GroupOrderView {
  id: string;
  code: string;
  title: string;
  status: "OPEN" | "IMPORTED" | "CANCELLED";
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open_now: boolean;
  };
  items: Array<{
    participant_name: string;
    dish_id: string;
    name: string;
    veg_type: "veg" | "egg" | "nonveg";
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  per_person_totals: Record<string, number>;
  total: number;
  item_count: number;
  created_at: string;
}

export async function createGroupOrder(
  db: AppDb,
  hostUser: AuthUser,
  input: { restaurant_id: string; title?: string },
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<GroupOrderView> {
  const [r] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(eq(restaurants.id, input.restaurant_id.trim()))
    .limit(1);

  if (!r) {
    throw new AppError("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404);
  }

  const openStatus = evaluateRestaurantOpen(r, clock, enforceHours);
  if (!openStatus.open) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      openStatus.reason ?? "Restaurant is closed.",
      409
    );
  }

  const code = randomToken("grp_", 9);
  const [created] = await db
    .insert(groupOrders)
    .values({
      code,
      hostUserId: hostUser.userId,
      restaurantId: r.id,
      title: input.title?.trim() || `${hostUser.profile.name}'s Group Order`,
      status: "OPEN",
    })
    .returning();

  return getGroupOrderByCode(db, created!.code, clock, enforceHours);
}

export async function listHostGroupOrders(
  db: AppDb,
  hostUserId: string,
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<GroupOrderView[]> {
  const rows = await db
    .select({ code: groupOrders.code })
    .from(groupOrders)
    .where(eq(groupOrders.hostUserId, hostUserId))
    .orderBy(desc(groupOrders.createdAt))
    .limit(10);

  return Promise.all(
    rows.map((r) => getGroupOrderByCode(db, r.code, clock, enforceHours))
  );
}

export async function getGroupOrderByCode(
  db: AppDb,
  code: string,
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<GroupOrderView> {
  const [go] = await db
    .select()
    .from(groupOrders)
    .where(eq(groupOrders.code, code.trim()))
    .limit(1);

  if (!go) {
    throw new AppError("NOT_FOUND", "Group order link not found.", 404);
  }

  const [r] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(eq(restaurants.id, go.restaurantId))
    .limit(1);

  if (!r) {
    throw new AppError("RESTAURANT_NOT_FOUND", "Restaurant not found.", 404);
  }

  const rows = await db
    .select({
      participantName: groupOrderItems.participantName,
      dishId: dishes.id,
      name: dishes.name,
      vegType: dishes.vegType,
      unitPrice: dishes.price,
      quantity: groupOrderItems.quantity,
    })
    .from(groupOrderItems)
    .innerJoin(dishes, eq(groupOrderItems.dishId, dishes.id))
    .where(eq(groupOrderItems.groupOrderId, go.id));

  let total = 0;
  let itemCount = 0;
  const perPerson: Record<string, number> = {};

  const items = rows.map((row) => {
    const lineTotal = row.unitPrice * row.quantity;
    total += lineTotal;
    itemCount += row.quantity;
    perPerson[row.participantName] = (perPerson[row.participantName] ?? 0) + lineTotal;
    return {
      participant_name: row.participantName,
      dish_id: row.dishId,
      name: row.name,
      veg_type: row.vegType,
      unit_price: row.unitPrice,
      quantity: row.quantity,
      line_total: lineTotal,
    };
  });

  const openStatus = evaluateRestaurantOpen(r, clock, enforceHours);

  return {
    id: go.id,
    code: go.code,
    title: go.title,
    status: go.status,
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      open_hours: r.openHours,
      is_open_now: openStatus.open,
    },
    items,
    per_person_totals: perPerson,
    total,
    item_count: itemCount,
    created_at: go.createdAt.toISOString(),
  };
}

/**
 * Friends add items via the shared group order link (no login required).
 * Enforces quantity cap, restaurant match, and restaurant open status.
 */
export async function addGroupOrderItem(
  db: AppDb,
  code: string,
  input: { participant_name: string; dish_id: string; quantity: number },
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<GroupOrderView> {
  const name = input.participant_name.trim().slice(0, 40);
  if (!name) {
    throw new AppError("VALIDATION_ERROR", "Please enter your name.", 400);
  }
  if (
    !Number.isInteger(input.quantity) ||
    input.quantity < 0 ||
    input.quantity > MAX_CART_ITEM_QUANTITY
  ) {
    throw new AppError(
      "INVALID_QUANTITY",
      `Quantity must be between 0 and ${MAX_CART_ITEM_QUANTITY}.`,
      400
    );
  }

  const [go] = await db
    .select()
    .from(groupOrders)
    .where(eq(groupOrders.code, code.trim()))
    .limit(1);

  if (!go) {
    throw new AppError("NOT_FOUND", "Group order link not found.", 404);
  }
  if (go.status !== "OPEN") {
    throw new AppError(
      "GROUP_ORDER_CLOSED",
      "This group order has already been locked or imported by the host.",
      409
    );
  }

  const [r] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
    })
    .from(restaurants)
    .where(eq(restaurants.id, go.restaurantId))
    .limit(1);

  if (!r || !evaluateRestaurantOpen(r, clock, enforceHours).open) {
    throw new AppError("RESTAURANT_CLOSED", "This restaurant is currently closed.", 409);
  }

  if (input.quantity === 0) {
    await db
      .delete(groupOrderItems)
      .where(
        and(
          eq(groupOrderItems.groupOrderId, go.id),
          eq(groupOrderItems.participantName, name),
          eq(groupOrderItems.dishId, input.dish_id.trim())
        )
      );
    return getGroupOrderByCode(db, code, clock, enforceHours);
  }

  const [d] = await db
    .select({ id: dishes.id, restaurantId: dishes.restaurantId })
    .from(dishes)
    .where(eq(dishes.id, input.dish_id.trim()))
    .limit(1);

  if (!d || d.restaurantId !== go.restaurantId) {
    throw new AppError(
      "DISH_NOT_IN_RESTAURANT",
      "That dish does not belong to this group order's restaurant.",
      400
    );
  }

  await db
    .insert(groupOrderItems)
    .values({
      groupOrderId: go.id,
      participantName: name,
      dishId: d.id,
      quantity: input.quantity,
    })
    .onConflictDoUpdate({
      target: [
        groupOrderItems.groupOrderId,
        groupOrderItems.participantName,
        groupOrderItems.dishId,
      ],
      set: { quantity: input.quantity },
    });

  return getGroupOrderByCode(db, code, clock, enforceHours);
}

/**
 * Host imports the group order into their own cart.
 * Every dish passes through the REAL `addToCart` service so host diet, allergens,
 * fish block, unverifiable allergens, open status, and qty caps remain enforced!
 */
export async function importGroupOrderToHostCart(
  db: AppDb,
  hostUser: AuthUser,
  code: string,
  options?: { replace_cart?: boolean },
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<{ cart: CartView; group_order: GroupOrderView; skipped: Array<{ dish_id: string; reason: string }> }> {
  const [go] = await db
    .select()
    .from(groupOrders)
    .where(
      and(
        eq(groupOrders.code, code.trim()),
        eq(groupOrders.hostUserId, hostUser.userId)
      )
    )
    .limit(1);

  if (!go) {
    throw new AppError("NOT_FOUND", "Group order not found.", 404);
  }
  if (go.status !== "OPEN") {
    throw new AppError(
      "GROUP_ORDER_CLOSED",
      "This group order has already been imported or cancelled.",
      409
    );
  }

  const rows = await db
    .select({
      dishId: groupOrderItems.dishId,
      quantity: groupOrderItems.quantity,
    })
    .from(groupOrderItems)
    .where(eq(groupOrderItems.groupOrderId, go.id));

  if (rows.length === 0) {
    throw new AppError("EMPTY_GROUP_ORDER", "No items have been added to this group order yet.", 400);
  }

  // Merge duplicate dish IDs across participants
  const merged = new Map<string, number>();
  for (const row of rows) {
    merged.set(row.dishId, (merged.get(row.dishId) ?? 0) + row.quantity);
  }

  const skipped: Array<{ dish_id: string; reason: string }> = [];
  let cart: CartView | null = null;
  let first = true;

  for (const [dishId, qty] of merged.entries()) {
    const cappedQty = Math.min(qty, MAX_CART_ITEM_QUANTITY);
    try {
      cart = await addToCart(
        db,
        hostUser,
        {
          dish_id: dishId,
          quantity: cappedQty,
          mode: "set",
          replace_cart: first && options?.replace_cart ? true : false,
        },
        clock,
        enforceHours
      );
      first = false;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Blocked by your profile guardrails";
      skipped.push({ dish_id: dishId, reason });
    }
  }

  if (!cart) {
    throw new AppError(
      "GROUP_IMPORT_BLOCKED",
      `No items could be imported because of your profile guardrails or restaurant conflict: ${skipped.map((s) => `${s.dish_id}: ${s.reason}`).join("; ")}`,
      422,
      { skipped }
    );
  }

  await db
    .update(groupOrders)
    .set({ status: "IMPORTED" })
    .where(eq(groupOrders.id, go.id));

  const updatedGroup = await getGroupOrderByCode(db, code, clock, enforceHours);
  return { cart, group_order: updatedGroup, skipped };
}
