import { and, desc, eq, isNull } from "drizzle-orm";
import type { AppDb } from "@/db";
import { orderItems, orders, restaurants } from "@/db/schema";

export interface FavoriteDish {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  times_ordered: number;
  last_price: number;
}

export interface FavoriteRestaurant {
  restaurant_id: string;
  name: string;
  cuisine: string;
  order_count: number;
}

export interface UserPreferenceMemory {
  total_orders: number;
  favorite_restaurants: FavoriteRestaurant[];
  favorite_dishes: FavoriteDish[];
  last_order: {
    restaurant_id: string;
    restaurant_name: string;
    items: Array<{ dish_id: string; name: string; quantity: number }>;
    total: number;
    placed_at: string;
  } | null;
}

/**
 * Computes per-user preference memory purely from that user's own non-cancelled past orders.
 * Strict user isolation: always filters by `orders.userId = userId`.
 */
export async function getUserPreferenceMemory(
  db: AppDb,
  userId: string
): Promise<UserPreferenceMemory> {
  const userOrders = await db
    .select({
      id: orders.id,
      restaurantId: orders.restaurantId,
      total: orders.total,
      placedAt: orders.placedAt,
      restaurantName: restaurants.name,
      cuisine: restaurants.cuisine,
    })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(and(eq(orders.userId, userId), isNull(orders.cancelledAt)))
    .orderBy(desc(orders.placedAt))
    .limit(20);

  if (userOrders.length === 0) {
    return {
      total_orders: 0,
      favorite_restaurants: [],
      favorite_dishes: [],
      last_order: null,
    };
  }

  const restMap = new Map<string, FavoriteRestaurant>();
  const dishMap = new Map<string, FavoriteDish>();
  let lastOrderItems: Array<{ dish_id: string; name: string; quantity: number }> = [];

  for (let i = 0; i < userOrders.length; i++) {
    const o = userOrders[i]!;
    const prevR = restMap.get(o.restaurantId);
    if (prevR) {
      prevR.order_count += 1;
    } else {
      restMap.set(o.restaurantId, {
        restaurant_id: o.restaurantId,
        name: o.restaurantName,
        cuisine: o.cuisine,
        order_count: 1,
      });
    }

    const items = await db
      .select({
        dishId: orderItems.dishId,
        name: orderItems.dishNameSnapshot,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, o.id));

    if (i === 0) {
      lastOrderItems = items.map((it) => ({
        dish_id: it.dishId,
        name: it.name,
        quantity: it.quantity,
      }));
    }

    for (const it of items) {
      const key = `${o.restaurantId}:${it.dishId}`;
      const prevD = dishMap.get(key);
      if (prevD) {
        prevD.times_ordered += it.quantity;
        prevD.last_price = it.unitPrice;
      } else {
        dishMap.set(key, {
          dish_id: it.dishId,
          name: it.name,
          restaurant_id: o.restaurantId,
          restaurant_name: o.restaurantName,
          times_ordered: it.quantity,
          last_price: it.unitPrice,
        });
      }
    }
  }

  const newest = userOrders[0]!;
  return {
    total_orders: userOrders.length,
    favorite_restaurants: Array.from(restMap.values())
      .sort((a, b) => b.order_count - a.order_count)
      .slice(0, 3),
    favorite_dishes: Array.from(dishMap.values())
      .sort((a, b) => b.times_ordered - a.times_ordered)
      .slice(0, 5),
    last_order: {
      restaurant_id: newest.restaurantId,
      restaurant_name: newest.restaurantName,
      items: lastOrderItems,
      total: newest.total,
      placed_at: newest.placedAt.toISOString(),
    },
  };
}
