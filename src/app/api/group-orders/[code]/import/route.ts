import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { importGroupOrderToHostCart } from "@/lib/services/group-order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

const ImportSchema = z.object({
  replace_cart: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { code } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = ImportSchema.safeParse(body);
    const result = await importGroupOrderToHostCart(
      getDb(),
      user,
      code,
      parsed.success ? parsed.data : undefined
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
