import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { dishes } from "@/db/schema";
import { getGroupOrderByCode } from "@/lib/services/group-order";
import { handleRouteError } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const db = getDb();
    const groupOrder = await getGroupOrderByCode(db, code);
    const menu = await db
      .select({
        id: dishes.id,
        name: dishes.name,
        veg_type: dishes.vegType,
        jain_friendly: dishes.jainFriendly,
        spice_level: dishes.spiceLevel,
        allergens: dishes.allergens,
        price: dishes.price,
        rating: dishes.rating,
      })
      .from(dishes)
      .where(eq(dishes.restaurantId, groupOrder.restaurant.id));

    return NextResponse.json({ group_order: groupOrder, menu });
  } catch (err) {
    return handleRouteError(err);
  }
}
