import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { signupUser } from "@/lib/services/auth";
import { attachSessionCookie, handleRouteError } from "@/lib/services/session-http";
import { SignupSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = SignupSchema.safeParse(body);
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

    const db = getDb();
    const { user, sessionToken } = await signupUser(db, parsed.data);

    const response = NextResponse.json(
      {
        user: {
          id: user.userId,
          email: user.email,
          profile: user.profile,
        },
      },
      { status: 201 }
    );
    attachSessionCookie(response, sessionToken);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
