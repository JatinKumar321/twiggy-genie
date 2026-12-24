import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getUserPreferenceMemory } from "@/lib/services/memory";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    const memory = await getUserPreferenceMemory(getDb(), user.userId);
    return NextResponse.json(memory);
  } catch (err) {
    return handleRouteError(err);
  }
}
