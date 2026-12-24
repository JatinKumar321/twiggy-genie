import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export async function GET() {
  try {
    const db = getDb();
    const result = await db.execute(
      sql`SELECT count(*)::int AS count FROM restaurants`
    );
    const rows = result.rows as Array<{ count: number }>;
    const count = rows[0]?.count ?? 0;

    return NextResponse.json({
      ok: true,
      restaurants: count ?? 0,
      enforce_hours:
        (process.env.ENFORCE_HOURS ?? "true").toLowerCase() !== "false",
      order_step_seconds: Number(process.env.ORDER_STEP_SECONDS ?? 60),
      llm_provider: process.env.LLM_PROVIDER ?? "google",
      llm_model: process.env.LLM_MODEL ?? "gemini-3-flash-preview",
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return NextResponse.json(
      { ok: false, error: "Database connection unavailable" },
      { status: 503 }
    );
  }
}
