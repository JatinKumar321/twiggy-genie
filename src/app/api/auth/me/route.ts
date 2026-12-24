import { NextResponse } from "next/server";
import { getCurrentSessionUser, handleRouteError } from "@/lib/services/session-http";

export async function GET() {
  try {
    const user = await getCurrentSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Not logged in." } },
        { status: 401 }
      );
    }
    return NextResponse.json({
      user: {
        id: user.userId,
        email: user.email,
        profile: user.profile,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
