import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { loginUser } from "@/lib/services/auth";
import { attachSessionCookie, handleRouteError } from "@/lib/services/session-http";
import { LoginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Valid email and password are required.",
          },
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const { user, sessionToken } = await loginUser(
      db,
      parsed.data.email,
      parsed.data.password
    );

    const response = NextResponse.json({
      user: {
        id: user.userId,
        email: user.email,
        profile: user.profile,
      },
    });
    attachSessionCookie(response, sessionToken);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
