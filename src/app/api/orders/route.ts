import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { listOrders } from "@/lib/services/order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const items = await listOrders(getDb(), user.userId);
    return NextResponse.json({ orders: items });
  } catch (err) {
    return handleRouteError(err);
  }
}
