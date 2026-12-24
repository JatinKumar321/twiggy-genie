import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { connectGenieMcp } from "@/lib/agent/mcp-client";
import { armHighValueConfirmation } from "@/lib/services/order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

const ConfirmBodySchema = z.object({
  action: z.enum(["preview", "confirm"]).default("confirm"),
  confirmation_id: z.string().min(1).optional(),
  confirm_high_value: z.boolean().optional(),
});

/**
 * UI endpoint invoked ONLY when the user clicks the Preview or Confirm button.
 * Reaches commerce strictly through the exact same MCP server tools.
 */
export async function POST(request: Request) {
  let user;
  try {
    user = await requireAuthUser(request);
  } catch (err) {
    return handleRouteError(err);
  }

  const body = await request.json().catch(() => ({}));
  const parsed = ConfirmBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid confirmation request." } },
      { status: 400 }
    );
  }

  const db = getDb();
  const mcp = await connectGenieMcp({ db, user });

  try {
    if (parsed.data.action === "preview") {
      const res = await mcp.callTool("preview_order", {});
      if (res.isError) {
        return NextResponse.json({ error: res.data }, { status: 422 });
      }
      return NextResponse.json({ preview: res.data });
    }

    if (!parsed.data.confirmation_id) {
      return NextResponse.json(
        { error: { code: "CONFIRMATION_REQUIRED", message: "confirmation_id is required." } },
        { status: 400 }
      );
    }

    // Check if order is > ₹2,000 and still needs step-2 confirmation
    const cartRes = await mcp.callTool("view_cart", {});
    const cartData = cartRes.data as {
      active_confirmation?: {
        confirmation_id: string;
        requires_extra_confirmation: boolean;
        awaiting_high_value_confirm: boolean;
        total: number;
      } | null;
    };
    const conf = cartData?.active_confirmation;
    if (
      conf &&
      conf.confirmation_id === parsed.data.confirmation_id &&
      conf.requires_extra_confirmation &&
      !parsed.data.confirm_high_value
    ) {
      await armHighValueConfirmation(db, user.userId, conf.confirmation_id);
      return NextResponse.json({
        requires_high_value_confirm: true,
        confirmation_id: conf.confirmation_id,
        total: conf.total,
        message: `Order total ₹${conf.total} is above ₹2,000. Please confirm a second time to place the order.`,
      });
    }

    const res = await mcp.callTool("place_order", {
      confirmation_id: parsed.data.confirmation_id,
      ...(parsed.data.confirm_high_value ? { confirm_high_value: true } : {}),
    });
    if (res.isError) {
      return NextResponse.json({ error: res.data }, { status: 409 });
    }
    return NextResponse.json({ order: res.data });
  } finally {
    await mcp.close();
  }
}
