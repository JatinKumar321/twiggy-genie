import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  getAuthUserFromBearerToken,
  getAuthUserFromSessionToken,
  SESSION_TTL_MS,
  type AuthUser,
} from "./auth";
import { AppError, isAppError } from "@/lib/errors";

export const SESSION_COOKIE_NAME = "twiggy_session";

export function isCookieSecure(): boolean {
  if (process.env.COOKIE_SECURE !== undefined) {
    return process.env.COOKIE_SECURE.toLowerCase() === "true";
  }
  return process.env.NODE_ENV === "production";
}

export function attachSessionCookie(response: NextResponse, rawToken: string): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isCookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  const db = getDb();
  return getAuthUserFromSessionToken(db, raw);
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1]!.trim() : null;
}

export async function getAuthUserFromRequest(
  request: Request
): Promise<AuthUser | null> {
  const bearer = extractBearerToken(request);
  const db = getDb();
  if (bearer) {
    return getAuthUserFromBearerToken(db, bearer);
  }
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAuthUserFromSessionToken(db, raw);
}

export async function requireAuthUser(request: Request): Promise<AuthUser> {
  const user = await getAuthUserFromRequest(request);
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Authentication required.", 401);
  }
  return user;
}

export function handleRouteError(err: unknown): NextResponse {
  if (isAppError(err)) {
    return NextResponse.json(err.toJSON(), { status: err.status });
  }
  if (err instanceof Error && err.name === "ZodError") {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: err.message } },
      { status: 400 }
    );
  }
  console.error("Unhandled route error:", err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal server error." } },
    { status: 500 }
  );
}
