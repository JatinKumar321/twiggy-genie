import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { updateUserProfile } from "@/lib/services/auth";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";
import { UpdateProfileSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    return NextResponse.json({ profile: user.profile });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const body = await request.json();
    const parsed = UpdateProfileSchema.safeParse(body);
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
    const profile = await updateUserProfile(getDb(), user.userId, parsed.data);
    return NextResponse.json({ profile });
  } catch (err) {
    return handleRouteError(err);
  }
}
