import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { revokeMcpToken } from "@/lib/services/auth";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser(request);
    const { id } = await context.params;
    const ok = await revokeMcpToken(getDb(), user.userId, id);
    if (!ok) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Token not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
