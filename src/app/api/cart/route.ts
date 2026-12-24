import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { addToCart, clearCart, viewCart } from "@/lib/services/cart";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";
import { DietSchema } from "@/lib/validation";

const CartMutateSchema = z.object({
  dish_id: z.string().trim().min(1),
  quantity: z.number().int().min(0).max(50),
  mode: z.enum(["add", "set"]).default("add"),
  replace_cart: z.boolean().optional(),
  constraints: z
    .object({
      diet: DietSchema.optional(),
      allergens: z.array(z.string().trim().min(1)).optional(),
      max_total: z.number().int().positive().optional(),
      max_eta: z.number().int().positive().optional(),
      min_spice: z.number().int().min(1).max(5).optional(),
      max_spice: z.number().int().min(1).max(5).optional(),
      budget_warning_accepted: z.boolean().optional(),
    })
    .optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const cart = await viewCart(getDb(), user);
    return NextResponse.json(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const body = await request.json();
    const parsed = CartMutateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
          },
        },
        { status: 400 }
      );
    }
    const cart = await addToCart(getDb(), user, parsed.data);
    return NextResponse.json(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const cart = await clearCart(getDb(), user);
    return NextResponse.json(cart);
  } catch (err) {
    return handleRouteError(err);
  }
}
