import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  createGroupOrder,
  listHostGroupOrders,
} from "@/lib/services/group-order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

const CreateGroupSchema = z.object({
  restaurant_id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(80).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const list = await listHostGroupOrders(getDb(), user.userId);
    return NextResponse.json({ group_orders: list });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const body = await request.json();
    const parsed = CreateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "restaurant_id is required." } },
        { status: 400 }
      );
    }
    const created = await createGroupOrder(getDb(), user, parsed.data);
    return NextResponse.json({ group_order: created }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
