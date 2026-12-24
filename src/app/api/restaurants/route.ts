import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { searchRestaurants } from "@/lib/services/catalog";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const { searchParams } = new URL(request.url);
    const num = (k: string) => {
      const v = searchParams.get(k);
      if (v === null || v === "") return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const bool = (k: string) => {
      const v = searchParams.get(k);
      if (v === null || v === "") return undefined;
      return v === "true" || v === "1";
    };

    const result = await searchRestaurants(getDb(), user, {
      city: searchParams.get("city") ?? undefined,
      cuisine: searchParams.get("cuisine") ?? undefined,
      dish_text: searchParams.get("dish_text") ?? undefined,
      query: searchParams.get("query") ?? undefined,
      veg: bool("veg"),
      max_price: num("max_price"),
      min_rating: num("min_rating"),
      max_eta: num("max_eta"),
      open_only: bool("open_only"),
      min_spice: num("min_spice"),
      max_spice: num("max_spice"),
      limit: num("limit"),
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
