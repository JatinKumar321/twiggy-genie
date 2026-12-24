import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { addGroupOrderItem } from "@/lib/services/group-order";
import { handleRouteError } from "@/lib/services/session-http";

const AddGroupItemSchema = z.object({
  participant_name: z.string().trim().min(1).max(40),
  dish_id: z.string().trim().min(1),
  quantity: z.number().int().min(0).max(50),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = await request.json();
    const parsed = AddGroupItemSchema.safeParse(body);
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
    const updated = await addGroupOrderItem(getDb(), code, parsed.data);
    return NextResponse.json({ group_order: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}
