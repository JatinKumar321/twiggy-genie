import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { revokeSession } from "@/lib/services/auth";
import {
  clearSessionCookie,
  handleRouteError,
  SESSION_COOKIE_NAME,
} from "@/lib/services/session-http";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (raw) {
      await revokeSession(getDb(), raw);
    }
    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
