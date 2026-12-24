import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createEvalUserWithToken } from "@/lib/services/auth";
import { handleRouteError } from "@/lib/services/session-http";
import { EvalTokenRequestSchema } from "@/lib/validation";

/**
 * Required evaluation contract (no login):
 * POST /api/eval/token
 * Body: { "diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500 }
 * Returns: { "token": "..." }
 */
export async function POST(request: Request) {
  try {
    const maxPerMin = Number(process.env.EVAL_TOKEN_RATE_LIMIT_PER_MIN ?? 120);
    const ip = getClientIp(request);
    const rl = checkRateLimit(
      `eval_token:${ip}`,
      Number.isFinite(maxPerMin) && maxPerMin > 0 ? maxPerMin : 120,
      60_000
    );

    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Too many eval token requests. Please retry shortly.",
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))),
          },
        }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request body must be valid JSON.",
          },
        },
        { status: 400 }
      );
    }

    const parsed = EvalTokenRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues
              .map((i) => `${i.path.join(".")}: ${i.message}`)
              .join("; "),
          },
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = await createEvalUserWithToken(db, parsed.data);

    return NextResponse.json(
      { token: created.token },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
