import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { createMcpToken, listMcpTokens } from "@/lib/services/auth";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";
import { CreateTokenSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const items = await listMcpTokens(getDb(), user.userId);
    return NextResponse.json({ tokens: items });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const body = await request.json().catch(() => ({}));
    const parsed = CreateTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid token label." } },
        { status: 400 }
      );
    }
    const created = await createMcpToken(getDb(), user.userId, parsed.data.label);
    return NextResponse.json(
      {
        token: created.token,
        id: created.id,
        label: created.label,
        createdAt: created.createdAt,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
