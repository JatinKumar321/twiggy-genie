import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getMenu } from "@/lib/services/catalog";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const num = (k: string) => {
      const v = searchParams.get(k);
      if (v === null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const result = await getMenu(getDb(), user, id, {
      dish_text: searchParams.get("dish_text") ?? undefined,
      veg: searchParams.get("veg") === "true" ? true : undefined,
      max_price: num("max_price"),
      max_eta: num("max_eta"),
      min_spice: num("min_spice"),
      max_spice: num("max_spice"),
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
