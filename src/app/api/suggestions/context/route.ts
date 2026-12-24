import { NextResponse } from "next/server";
import { getContextSuggestion } from "@/lib/services/context-suggestions";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const suggestion = await getContextSuggestion(
      user.profile.city,
      user.profile.lat,
      user.profile.lng
    );
    return NextResponse.json(suggestion);
  } catch (err) {
    return handleRouteError(err);
  }
}
