import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cancelOrder, trackOrder } from "@/lib/services/order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { id } = await context.params;
    const order = await trackOrder(getDb(), user.userId, id);
    return NextResponse.json(order);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { id } = await context.params;
    const order = await cancelOrder(getDb(), user.userId, id);
    return NextResponse.json(order);
  } catch (err) {
    return handleRouteError(err);
  }
}
